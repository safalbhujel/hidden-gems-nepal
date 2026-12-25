'use server'

import { revalidatePath, updateTag } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { encodePhoto, maxUploadBytes, videoExtension } from '@/lib/security/upload'
import { requireAdmin } from '@/lib/operations/access'
import { getView, isSection, statuses } from '@/lib/operations/catalog'
import { STAFF_REFERENCE_TAG } from '@/lib/operations/reference-options'
import { HERO_SLIDES_TAG } from '@/lib/queries/hero-slides'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { getExtraCommentsForPlace } from '@/lib/supabase/interactions'
import { NEPAL_AVATAR_PRESETS } from '@/lib/constants/avatars'
import { isHttpUrl } from '@/lib/utils/geo'

export type MutationState = { success?: string; error?: string }
const uuid = z.uuid()
const name = z.string().trim().min(1).max(150)
const slug = z.string().min(1).max(150).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
const text = (max: number) => z.string().trim().max(max).nullable()
const webUrl = z.string().refine(isHttpUrl).nullable()
const label = text(150)
const kind = z.enum(['places','categories','tags','provinces','districts','place_images','profiles'])
const details = {
  places: z.object({
    name, slug, description: z.string().min(1).max(6000), why_special: text(3000), category_id: uuid.nullable(),
    district_id: uuid.nullable(), difficulty: label, budget: label, best_time: label, best_season: label,
    travel_tips: text(3000), map_url: text(2048), hidden_score: z.coerce.number().int().min(0).max(100).nullable(),
    latitude: z.coerce.number().min(-90).max(90).nullable(), longitude: z.coerce.number().min(-180).max(180).nullable(),
  }).refine((fields) => (fields.latitude === null) === (fields.longitude === null), 'Enter both coordinates.'),
  categories: z.object({ name, slug, description: text(3000), icon: label, is_active: z.boolean() }),
  tags: z.object({ name, slug, is_active: z.boolean() }),
  provinces: z.object({ name, slug }),
  districts: z.object({ name, slug, province_id: uuid }),
  place_images: z.object({ place_id: uuid,
    image_url: z.string().refine((value) => isHttpUrl(value) || /^\/hero\/[a-z0-9-]+\.(webp|avif|jpe?g|png)$/i.test(value)),
    sort_order: z.coerce.number().int().min(0).max(1000),
  }),
  profiles: z.object({ username: z.string().trim().min(2).max(50).regex(/^[a-zA-Z0-9_.-]+$/), full_name: label, bio: text(1500),
    avatar_url: z.string().refine((value) => isHttpUrl(value) || NEPAL_AVATAR_PRESETS.some(({ id, url }) => value === id || value === url)).nullable(),
  }),
}

const intent = z.object({
  section: z.string().max(30),
  operation: z.enum(['update','create','delete','moderate','suspend','restore','restore-place','attach','detach','video','upload-photo','upload-video','set-cover']),
  ids: z.array(uuid).max(50),
})

const confirmation = new Set(['delete', 'suspend', 'restore'])
const revisionSchema = z.tuple([uuid, z.iso.datetime({ offset: true })])
const photoUpload = z.file().min(1).max(maxUploadBytes).mime(['image/jpeg', 'image/png', 'image/webp'])
const videoUpload = z.file().min(1).max(maxUploadBytes).mime(['video/mp4', 'video/webm'])

export async function operate(_previous: MutationState, form: FormData): Promise<MutationState> {
  const result = await mutate(form)
  const section = form.get('section')
  if (result.success && form.get('operation') === 'restore-place') redirect(`/admin/places/${form.get('id')}`)
  if (result.success && form.get('operation') === 'delete' && form.get('return_to_list') === 'true' && typeof section === 'string' && isSection(section)) {
    if (section === 'places') redirect(`/admin/deleted-places?moved=${form.get('id')}`)
    const place = uuid.safeParse(form.get('place_id'))
    if (section === 'media' && place.success) redirect(`/admin/places/${place.data}#place-photos`)
    if ((section === 'comments' || section === 'reviews') && place.success) redirect(`/admin/${section}?place=${place.data}`)
    const bucket = z.enum(['place-images', 'place-videos', 'profile-avatars']).safeParse(form.get('bucket'))
    if (section === 'storage' && bucket.success) redirect(`/admin/storage?bucket=${bucket.data}`)
    redirect(`/admin/${section}`)
  }
  return result
}

async function mutate(form: FormData): Promise<MutationState> {
  try {
    const { supabase, userId } = await requireAdmin()
    const parsed = intent.safeParse({ section: form.get('section'), operation: form.get('operation'), ids: form.getAll('id') })
    if (!parsed.success || !isSection(parsed.data.section)) return { error: 'Check the selected operation and records.' }
    const { section, operation, ids } = parsed.data
    if (confirmation.has(operation) && form.get('confirm') !== 'on') return { error: 'Confirm the change to continue.' }
    const view = getView(section)

    if (section === 'places' && operation === 'set-cover') {
      const photo = uuid.safeParse(form.get('photo_id'))
      if (ids.length !== 1 || !photo.success) return { error: 'Select a gallery photo.' }
      const { data, error } = await supabase.rpc('ops_mutate', { p_resource: 'place_images', p_action: 'set-cover', p_ids: [ids[0], photo.data], p_fields: {} })
      if (error) return { error: 'The cover could not be changed. Refresh the gallery and try again.' }
      if (data) revalidateContent('place_images')
      return { success: data ? 'Cover photo updated.' : 'This photo is already the cover.' }
    }

    if (section === 'places' && (operation === 'upload-photo' || operation === 'upload-video')) {
      if (ids.length !== 1) return { error: 'Select a destination for the upload.' }
      const photo = operation === 'upload-photo'
      const file = (photo ? photoUpload : videoUpload).safeParse(form.get('upload'))
      if (!file.success) return { error: photo ? 'Choose a JPEG, PNG, or WebP up to 3.5 MB.' : 'Choose an MP4 or WebM up to 3.5 MB.' }
      const { data: place } = await supabase.from('places').select('id,submitted_by').eq('id', ids[0]).is('deleted_at', null).maybeSingle()
      if (!place || !uuid.safeParse(place.submitted_by).success) return { error: 'The destination needs a valid submission owner.' }

      const extension = photo ? 'webp' : await videoExtension(file.data)
      const bytes = photo ? await encodePhoto(file.data) : file.data
      if (!extension || !bytes) return { error: 'The file could not be read as the selected media type.' }
      const bucket = photo ? 'place-images' : 'place-videos'
      const folder = photo ? `${place.submitted_by}/${place.id}` : String(place.submitted_by)
      const path = `${folder}/${crypto.randomUUID()}.${extension}`
      const audit = await supabase.rpc('ops_external_audit', { p_event: 'asset.upload.requested', p_target: place.id })
      if (audit.error) return { error: 'The upload request could not be recorded.' }
      const service = createSupabaseAdminClient()
      const storage = service.storage.from(bucket)
      const uploaded = await storage.upload(path, bytes, { contentType: photo ? 'image/webp' : file.data.type })
      if (uploaded.error) {
        await service.rpc('ops_finish_external', { p_request: audit.data, p_success: false })
        return { error: 'The file could not be uploaded.' }
      }
      const url = storage.getPublicUrl(path).data.publicUrl
      const attached = await supabase.rpc('ops_mutate', photo ? {
        p_resource: 'place_images', p_action: 'create', p_ids: [],
        p_fields: { place_id: place.id, image_url: url, sort_order: 1000 },
      } : { p_resource: 'places', p_action: 'update', p_ids: [place.id], p_fields: { video_url: url } })
      if (attached.error || attached.data !== 1) {
        // Storage can clean up unattached uploads if the database result is uncertain.
        await service.rpc('ops_finish_external', { p_request: audit.data, p_success: false })
        return { error: 'The upload could not be attached. Check the destination and storage before retrying.' }
      }
      const receipt = await service.rpc('ops_finish_external', { p_request: audit.data, p_success: true })
      revalidateContent(photo ? 'place_images' : 'places')
      if (receipt.error) return { error: 'The file was attached. Its storage outcome could not be added to the audit log.' }
      return { success: photo ? 'Photo added to the gallery.' : 'Destination video replaced.' }
    }

    if (section === 'storage' && operation === 'delete') {
      if (ids.length !== 1) return { error: 'Select one unused upload.' }
      const check = await supabase.rpc('ops_begin_asset_delete', { p_id: ids[0] }).maybeSingle<{ bucket: string; object_path: string; audit_id: number }>()
      if (check.error || !check.data) return { error: 'This file is referenced, too recent, or has already been removed.' }
      const { bucket, object_path, audit_id } = check.data
      const service = createSupabaseAdminClient()
      const result = await service.storage.from(bucket).remove([object_path])
      const removed = !result.error && Boolean(result.data?.length)
      const receipt = await service.rpc('ops_finish_external', { p_request: audit_id, p_success: removed })
      revalidatePath('/admin/storage')
      if (receipt.error) return { error: 'The storage result could not be added to the audit log. Check the file list before retrying.' }
      return removed ? { success: 'Unused file removed.' } : { error: 'The file could not be removed.' }
    }

    if (section === 'users' && (operation === 'suspend' || operation === 'restore')) {
      if (ids.length !== 1 || ids[0] === userId) return { error: 'Choose a different account.' }
      const audit = await supabase.rpc('ops_external_audit', { p_event: `${operation}.requested`, p_target: ids[0] })
      if (audit.error) return { error: 'Account access could not be changed.' }
      const service = createSupabaseAdminClient()
      const result = await service.auth.admin.updateUserById(ids[0], { ban_duration: operation === 'suspend' ? '876000h' : 'none' })
      const receipt = await service.rpc('ops_finish_external', { p_request: audit.data, p_success: !result.error })
      revalidatePath('/admin', 'layout')
      if (receipt.error) return { error: 'The auth result could not be added to the audit log. Check account status before retrying.' }
      if (result.error) return { error: 'Account access could not be changed.' }
      return { success: 'Account access updated.' }
    }

    if (section === 'comments' && operation === 'delete') {
      const placeId = uuid.safeParse(form.get('place_id'))
      if (ids.length !== 1 || !placeId.success) return { error: 'Select one comment.' }
      const comments = await getExtraCommentsForPlace(placeId.data)
      if (!comments.some(({ id }) => id === ids[0])) return { error: 'The comment is no longer available.' }
      const result = await supabase.rpc('ops_remove_comment', { p_place: placeId.data, p_comment: ids[0] })
      if (result.error) return { error: 'The comment could not be removed.' }
      revalidateContent('comments')
      return { success: 'Comment removed.' }
    }

    let resource = view.table
    let action: string = operation
    let fields: Record<string, unknown> = {}
    if (operation === 'create' || operation === 'update') {
      const table = kind.safeParse(view.table)
      if (!table.success || !view.fields || (operation === 'create' ? !view.create || ids.length !== 0 : ids.length !== 1)) {
        return { error: 'This operation is unavailable for that record.' }
      }
      const values = Object.fromEntries(view.fields.map(({ name: field, type }) => {
        const value = form.get(field)
        return [field, type === 'checkbox' ? value === 'on' : typeof value === 'string' && value.trim() ? value.trim() : null]
      }))
      const raw = details[table.data].safeParse(values)
      if (!raw.success) return { error: `Check ${raw.error.issues[0]?.path[0]?.toString().replaceAll('_', ' ') ?? 'the form fields'} and try again.` }
      const { latitude, longitude, ...stored } = raw.data as Record<string, unknown>
      fields = stored
      if (typeof latitude === 'number' && typeof longitude === 'number') fields.location = `POINT(${longitude} ${latitude})`
      if (table.data === 'places' && operation === 'update' && latitude === null && longitude === null) fields.location = null
    } else if (operation === 'moderate' && section === 'places') {
      const status = z.enum(statuses).safeParse(form.get('status'))
      if (!ids.length || !status.success) return { error: 'Select destinations and a publication status.' }
      const submitted = z.array(z.string().max(100)).max(50).safeParse(form.getAll('revision'))
      if (!submitted.success) return { error: 'Refresh to load the current destination details.' }
      const revisions: Record<string, string> = {}
      for (const entry of submitted.data) {
        const parsedRevision = revisionSchema.safeParse(entry.split('|'))
        if (parsedRevision.success && ids.includes(parsedRevision.data[0])) {
          revisions[parsedRevision.data[0]] = parsedRevision.data[1]
        }
      }
      if (ids.some((id) => !revisions[id])) return { error: 'Refresh to load the current destination details.' }
      fields.status = status.data
      fields.revisions = revisions
    } else if (operation === 'video' && section === 'places') {
      const raw = form.get('video_url')
      const video = webUrl.safeParse(typeof raw === 'string' && raw.trim() ? raw.trim() : null)
      if (ids.length !== 1 || !video.success) return { error: 'Enter a valid video URL or clear the existing video.' }
      if (video.data === null && form.get('confirm') !== 'on') return { error: 'Confirm that you want to clear the video sources.' }
      action = 'update'
      fields.video_url = video.data
    } else if ((operation === 'attach' || operation === 'detach') && section === 'places') {
      const tagId = uuid.safeParse(form.get('tag_id'))
      if (ids.length !== 1 || !tagId.success) return { error: 'Select a destination and tag.' }
      resource = 'place_tags'
      ids.push(tagId.data)
    } else if (operation === 'restore-place' && section === 'deleted-places') {
      const deletedAt = z.iso.datetime({ offset: true }).safeParse(form.get('deleted_at'))
      if (ids.length !== 1 || !deletedAt.success) return { error: 'Refresh the Deleted bin and select a place to restore.' }
      action = 'restore'
      fields.deleted_at = deletedAt.data
    } else if (operation === 'delete' && ['places', 'reviews', 'media', 'categories', 'tags', 'districts', 'provinces'].includes(section)) {
      if (ids.length !== 1) return { error: 'Select one record to delete.' }
    } else {
      return { error: 'This operation is unavailable.' }
    }

    const { data, error } = await supabase.rpc('ops_mutate', { p_resource: resource, p_action: action, p_ids: ids, p_fields: fields })
    if (error) {
      if (error.code === '40001') return { error: 'A destination changed after you opened it. Refresh and review it again.' }
      if (error.code === '23503') return { error: 'This record is still referenced by another record.' }
      if (error.code === '23505') return { error: 'A record with these details already exists.' }
      return { error: 'The change was rejected.' }
    }
    if (resource === 'places' && (action === 'delete' || action === 'restore')) {
      if (!data) return { error: 'This place changed. Refresh the page and try again.' }
      revalidateContent(resource)
      return { success: action === 'delete' ? 'Place moved to the Deleted bin.' : 'Place restored.' }
    }
    revalidateContent(resource)
    return { success: data ? 'Change saved.' : 'No records needed updating.' }
  } catch {
    return { error: 'Staff access or the requested operation is unavailable.' }
  }
}

function revalidateContent(resource: string) {
  if (resource === 'categories') updateTag('categories')
  if (resource === 'districts' || resource === 'provinces') updateTag('districts')
  if (['categories', 'districts', 'provinces', 'tags'].includes(resource)) updateTag(STAFF_REFERENCE_TAG)
  if (['places', 'place_images', 'districts', 'provinces'].includes(resource)) updateTag(HERO_SLIDES_TAG)
  revalidatePath('/admin', 'layout')
  revalidatePath('/')
  revalidatePath('/explore')
  revalidatePath('/profile')
  revalidatePath('/places/[slug]', 'page')
  revalidatePath('/explorers/[id]', 'page')
}

import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { z } from 'zod'
import { AdminPhoto } from '@/components/operations/AdminPhoto'
import { OperationForm } from '@/components/operations/OperationForm'
import { PlaceRecord, type PlaceAdminRecord } from '@/components/operations/PlaceRecord'
import { RecordEditor } from '@/components/operations/RecordEditor'
import { AdminPreviewLink } from '@/components/operations/RecordLinks'
import { UserAvatar } from '@/components/ui/user-avatar'
import { resolveUserAvatar } from '@/lib/constants/avatars'
import { requireAdminPage } from '@/lib/operations/access'
import { getView, isSection, type Section } from '@/lib/operations/catalog'
import { recordFields, recordHref, recordLabel, recordValue, type AdminRecord } from '@/lib/operations/records'
import { getRecordOptions } from '@/lib/operations/reference-options'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { getExtraCommentsForPlace } from '@/lib/supabase/interactions'
import { isHttpUrl } from '@/lib/utils/geo'
import { placeMediaUrl } from '@/lib/utils/place-media'

type Staff = Awaited<ReturnType<typeof requireAdminPage>>
const placeFields = [
  ...recordFields('places'), 'location', 'created_at', 'show_pending_details', 'submitted_by', 'video_url', 'deleted_at',
  'categories(name)', 'districts(name, provinces(name))', 'publisher:profiles!places_submitted_by_fkey(id,username,full_name)',
  'place_images(id,image_url,sort_order,created_at)', 'place_tags(tag_id,tags(name))',
].join(',')
const removable = new Set<Section>(['reviews', 'comments', 'media', 'categories', 'districts', 'provinces', 'tags', 'storage'])
const contextSchema = z.object({
  place: z.uuid().optional().catch(undefined),
  object: z.string().max(250).optional().catch(undefined),
  bucket: z.enum(['place-images', 'place-videos', 'profile-avatars']).catch('place-images'),
})
type RecordContext = z.infer<typeof contextSchema>

async function readRecord(staff: Staff, section: Section, id: string, context: RecordContext): Promise<AdminRecord | null> {
  const { supabase } = staff
  if (section === 'comments') {
    if (!context.place) return null
    const place = await supabase.from('places').select('id').eq('id', context.place).maybeSingle()
    if (!place.data) return null
    const comment = (await getExtraCommentsForPlace(context.place)).find((item) => item.id === id)
    return comment ? { ...comment, place_id: context.place } : null
  }
  if (section === 'storage') {
    if (!context.object) return null
    const { data, error } = await supabase.rpc('ops_storage_directory', { p_bucket: context.bucket, p_search: context.object.slice(-100), p_offset: 0 })
    if (error) throw error
    return (data as AdminRecord[] | null)?.find((asset) => asset.id === id && asset.name === context.object) ?? null
  }
  if (section === 'users' || section === 'profiles') {
    const [profile, account] = await Promise.all([
      supabase.rpc('ops_profile_directory', { p_search: '', p_offset: 0, p_id: id }),
      section === 'users' ? createSupabaseAdminClient().auth.admin.getUserById(id) : null,
    ])
    if (profile.error) throw profile.error
    const row = (profile.data as AdminRecord[] | null)?.[0]
    if (section === 'profiles') return row ?? null
    if (account?.error && account.error.status !== 404) throw account.error
    const user = account?.data?.user
    return user ? { id, email: user.email, username: row?.username, full_name: row?.full_name, created_at: user.created_at,
      banned_until: user.banned_until, suspended: Boolean(user.banned_until && Date.parse(user.banned_until) > Date.now()), admin: id === staff.userId } : null
  }
  const fields = [...recordFields(section)]
  if (section === 'audit') fields.push('request_id')
  if (section === 'reviews') fields.push('user_id')
  const { data, error } = await supabase.from(getView(section).table)
    .select(section === 'places' ? placeFields : fields.join(',')).eq('id', id).maybeSingle()
  if (error) throw error
  return data as AdminRecord | null
}

function RecordInformation({ row, section }: { row: AdminRecord; section: Section }) {
  const fields = ['id', ...getView(section).columns]
  if (section === 'comments') fields.push('place_id', 'user_id')
  if (section === 'reviews') fields.push('user_id')
  if (section === 'audit') fields.push('request_id')
  if (section === 'storage') fields.push('removable')
  return <dl className="ops-facts">{fields.map((field) => {
    const value = row[field]
    const reference = field === 'place_id' ? 'places' : field === 'province_id' ? 'provinces' :
      field === 'actor_id' || field === 'user_id' ? 'profiles' : field === 'request_id' ? 'audit' : null
    const link = reference && (typeof value === 'string' || typeof value === 'number') ? recordHref(reference, value) : null
    return <div key={field} className={field === 'comment' || field === 'bio' ? 'ops-fact-wide' : undefined}>
      <dt>{recordLabel(field)}</dt>
      <dd>{link ? <Link className="ops-link" href={link} prefetch={false}>{recordValue(value)}</Link> : recordValue(value)}</dd>
    </div>
  })}</dl>
}

export default async function RecordPage({ params, searchParams }: {
  params: Promise<{ section: string; record: string }>; searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const staff = await requireAdminPage()
  const { section, record } = await params
  if (!isSection(section) || section === 'deleted-places') notFound()
  const view = getView(section)
  const context = contextSchema.parse(await searchParams)
  const back = context.place && (section === 'comments' || section === 'media' || section === 'reviews') ? `/admin/${section}?place=${context.place}` :
    section === 'storage' ? `/admin/storage?bucket=${context.bucket}` : `/admin/${section}`
  const breadcrumb = <Link href={back} prefetch={false} className="ops-link ops-record-back"><ArrowLeft size={16} aria-hidden="true" /> {view.title}</Link>

  if (record === 'new') {
    if (!view.create) notFound()
    const [options, place, order] = await Promise.all([
      getRecordOptions(section),
      section === 'media' && context.place ? staff.supabase.from('places').select('id,name').eq('id', context.place).maybeSingle() : null,
      section === 'media' && context.place ? staff.supabase.from('place_images').select('sort_order').eq('place_id', context.place).order('sort_order', { ascending: false, nullsFirst: false }).limit(1).maybeSingle() : null,
    ])
    if (section === 'media' && context.place && !place?.data) notFound()
    const initial = place?.data ? { place_id: place.data.id, sort_order: String(Math.min(1000, (order?.data?.sort_order ?? 0) + 1)) } : undefined
    return <>
      {breadcrumb}
      <header className="ops-heading"><div><h1>{section === 'places' ? 'Add place' : section === 'media' ? 'Link photo' : 'Add record'}</h1>
        {place?.data && <p>Gallery for <Link href={recordHref('places', place.data.id)} className="ops-link">{place.data.name}</Link></p>}
      </div></header>
      <section className="ops-panel ops-record-section ops-editor-panel" aria-label="New record details">
        {section === 'places' && <p>New places appear in the homepage feed marked Pending verification.</p>}
        <RecordEditor section={section} options={options} initial={initial} />
      </section>
    </>
  }

  if (section === 'audit' ? !/^\d{1,18}$/.test(record) : !z.uuid().safeParse(record).success) notFound()
  const [row, options] = await Promise.all([readRecord(staff, section, record, context), getRecordOptions(section)])
  if (!row) notFound()
  if (section === 'places') return <>
    {row.deleted_at ? <Link href="/admin/deleted-places" prefetch={false} className="ops-link ops-record-back"><ArrowLeft size={16} aria-hidden="true" /> Deleted bin</Link> : breadcrumb}
    <PlaceRecord place={row as PlaceAdminRecord} options={options} />
  </>

  const title = section === 'media' ? 'Gallery photo' : section === 'reviews' ? 'Visitor review' : section === 'comments' ? 'Visitor comment' :
    section === 'audit' ? `Audit entry ${record}` : String(row[view.key] || view.title)
  const photo = section === 'media' && typeof row.image_url === 'string' && typeof row.place_id === 'string'
    ? { placeId: row.place_id, imageUrl: row.image_url, preview: placeMediaUrl(row.place_id, row.image_url) } : null
  const placeId = typeof row.place_id === 'string' ? row.place_id : undefined
  return <>
    {breadcrumb}
    <header className="ops-heading ops-record-heading">
      <div><h1>{title}</h1>{section === 'audit' && <p>{recordValue(row.action)} · {recordValue(row.resource)}</p>}</div>
      <div className="ops-record-actions">
        {section === 'profiles' && <AdminPreviewLink href={`/explorers/${row.id}`} className="ops-button ops-secondary">View public profile</AdminPreviewLink>}
        {section === 'profiles' && <Link className="ops-button ops-secondary" href={recordHref('users', row.id)}>Open account</Link>}
        {section === 'users' && <Link className="ops-button ops-secondary" href={recordHref('profiles', row.id)}>Open profile</Link>}
        {placeId && <Link className="ops-button ops-secondary" href={recordHref('places', placeId)}>Open place</Link>}
        {photo && (isHttpUrl(photo.preview) || /^\/(?![/\\])/.test(photo.preview)) && <AdminPreviewLink href={photo.preview} className="ops-button ops-secondary">Open original photo</AdminPreviewLink>}
      </div>
    </header>
    {photo && <div className="ops-record-image" aria-label="Photo preview">
      <AdminPhoto placeId={photo.placeId} photos={[{ id: row.id, image_url: photo.imageUrl, sort_order: 0 }]} name="Gallery photo" sizes="(max-width: 800px) 92vw, 780px" />
    </div>}
    <section className="ops-panel ops-record-section" aria-labelledby="record-information">
      <div className="ops-panel-heading"><h2 id="record-information">Details</h2>
        {section === 'profiles' && <UserAvatar src={resolveUserAvatar(typeof row.avatar_url === 'string' ? row.avatar_url : null).avatarUrl} className="size-12" loading="eager" />}
      </div>
      <RecordInformation row={row} section={section} />
    </section>
    {view.fields && <section className="ops-panel ops-record-section" aria-labelledby="record-editor">
      <h2 id="record-editor">Edit record</h2><RecordEditor section={section} row={row} options={options} />
    </section>}
    {photo && <section className="ops-panel ops-record-section" aria-labelledby="record-cover">
      <h2 id="record-cover">Gallery cover</h2>
      <OperationForm section="places" id={photo.placeId} operation="set-cover" label="Set as cover"><input type="hidden" name="photo_id" value={row.id} /></OperationForm>
    </section>}
    {section === 'users' && row.id !== staff.userId && !row.admin && <section className="ops-panel ops-record-section ops-risk-section" aria-labelledby="record-access">
      <h2 id="record-access">Account access</h2>
      {row.suspended === true
        ? <OperationForm section="users" id={row.id} operation="restore" label="Restore account" confirm />
        : <OperationForm section="users" id={row.id} operation="suspend" label="Suspend account" confirm />}
    </section>}
    {removable.has(section) && (section !== 'storage' || row.removable === true) && <section className="ops-panel ops-record-section ops-risk-section" aria-labelledby="record-remove">
      <h2 id="record-remove">Remove record</h2>
      <OperationForm section={section} operation="delete" id={row.id} label={section === 'media' ? 'Remove gallery reference' : section === 'storage' ? 'Delete unused file' : 'Delete record'} confirm returnToList>
        {placeId && <input type="hidden" name="place_id" value={placeId} />}
        {section === 'storage' && <input type="hidden" name="bucket" value={context.bucket} />}
      </OperationForm>
    </section>}
  </>
}

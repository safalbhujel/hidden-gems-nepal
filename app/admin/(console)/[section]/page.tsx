import Link from 'next/link'
import { notFound } from 'next/navigation'
import { ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { z } from 'zod'
import { OperationForm } from '@/components/operations/OperationForm'
import { ManagementDrawer } from '@/components/operations/ManagementDrawer'
import { requireAdminPage } from '@/lib/operations/access'
import { getView, isSection, statuses, type Section } from '@/lib/operations/catalog'
import { getStaffReferenceOptions } from '@/lib/operations/reference-options'
import { getExtraCommentsForPlace } from '@/lib/supabase/interactions'
import { parsePostgisPoint } from '@/lib/utils/geo'
import { parseMediaSources } from '@/lib/utils/media'
import { placeMediaUrl } from '@/lib/utils/place-media'

type Row = Record<string, unknown> & { id: string }
type Option = { id: string; name: string }
type Options = Record<string, Option[]>
const PAGE_SIZE = 25
const buckets = { 'place-images': 'Place photos', 'place-videos': 'Place videos', 'profile-avatars': 'Profile photos' } as const
const querySchema = z.object({
  q: z.string().trim().max(100).catch(''),
  status: z.enum(statuses).optional().catch(undefined),
  id: z.uuid().optional().catch(undefined),
  place: z.uuid().optional().catch(undefined),
  bucket: z.enum(['place-images', 'place-videos', 'profile-avatars']).catch('place-images'),
  page: z.coerce.number().int().min(1).max(2000).catch(1),
})
const labels: Record<string, string> = { place_id: 'Destination ID', province_id: 'Province ID', average_rating: 'Rating', review_count: 'Reviews', admin: 'Site owner', fields: 'Changed fields', changed_fields: 'Changed fields', sort_order: 'Order', banned_until: 'Suspended until', is_active: 'Active', image_url: 'Photo', created_at: 'Created', updated_at: 'Updated', actor_id: 'Staff ID' }

function display(value: unknown) {
  if (value == null || value === '') return '—'
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (Array.isArray(value)) return value.length ? value.join(', ') : '—'
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)) {
    return new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kathmandu' })
  }
  return String(value)
}

function reviewRevision(row: Row) {
  return `${row.id}|${row.updated_at ?? row.created_at ?? '1970-01-01T00:00:00Z'}`
}

function Editor({ section, row, options }: { section: Section; row?: Row; options: Options }) {
  const view = getView(section)
  const coords = row?.location ? parsePostgisPoint(row.location) : null
  return <OperationForm section={section} operation={row ? 'update' : 'create'} id={row?.id} label={row ? 'Save changes' : 'Create record'}>
    <div className="ops-fields">{view.fields?.map((field) => {
      const value = field.name === 'latitude' ? coords?.lat : field.name === 'longitude' ? coords?.lng : row?.[field.name]
      const initial = value === null || value === undefined ? '' : String(value)
      const choices = options[field.name]
      if (field.type === 'checkbox') return <label key={field.name} className="ops-check"><input name={field.name} type="checkbox" defaultChecked={row ? value === true : true} /> {field.label}</label>
      return <label key={field.name} className={field.type === 'area' ? 'ops-wide' : undefined}>{field.label}
        {field.type === 'area' ? <textarea name={field.name} defaultValue={initial} required={field.required} maxLength={6000} rows={3} /> :
          choices ? <select name={field.name} required={field.required} defaultValue={initial}><option value="">Select {field.label.toLowerCase()}</option>
            {initial && !choices.some(({ id }) => id === initial) && <option value={initial}>{initial}</option>}
            {choices.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select> :
          <input name={field.name} type={field.type ?? 'text'} step={field.type === 'number' ? 'any' : undefined} defaultValue={initial} maxLength={2048} required={field.required} />}
      </label>
    })}</div>
  </OperationForm>
}

function RowTools({ section, row, options, currentUser, commentPlace }: { section: Section; row: Row; options: Options; currentUser: string; commentPlace?: string }) {
  const view = getView(section)
  const removable = ['places', 'reviews', 'comments', 'media', 'categories', 'tags', 'districts', 'provinces'].includes(section)
  if (section === 'audit' || (section === 'users' && (row.id === currentUser || row.admin))) return null
  if (section === 'storage' && !row.removable) return <span>{row.referenced ? 'In use' : 'Recent upload'}</span>
  const title = section === 'media' ? 'Gallery photo' : String(row[view.key] ?? row.id).slice(0, 110)
  return <ManagementDrawer title={title}>
    <div className="ops-row-content">
      {section === 'places' && <>
        <Link className="ops-link" href={`/admin/comments?place=${row.id}`}>Moderate comments</Link>
        <h3>Publication &amp; tags</h3>
        <div className="ops-row-forms">
          <OperationForm section={section} id={row.id} label="Set status" operation="moderate">
            <input type="hidden" name="revision" value={reviewRevision(row)} />
            <label>Publication status<select name="status" defaultValue={String(row.status)}>{statuses.map((status) => <option key={status}>{status}</option>)}</select></label>
          </OperationForm>
          <OperationForm section={section} id={row.id} label="Update tags">
            <label>Tag<select name="tag_id" required><option value="">Select a tag</option>{options.tag_id?.map((tag) => <option key={tag.id} value={tag.id}>{tag.name}</option>)}</select></label>
            <label>Change<select name="operation"><option value="attach">Attach</option><option value="detach">Remove</option></select></label>
          </OperationForm>
        </div>
      </>}
      {view.fields && <>
        <h3>Details</h3>
        <Editor section={section} row={row} options={options} />
      </>}
      {section === 'places' && <>
        <h3>Photos &amp; video</h3>
        <div className="ops-row-forms">
          <OperationForm section={section} id={row.id} label="Save video" operation="video">
            {parseMediaSources(String(row.video_url ?? '')).map(({ url }, index) => <Link href={placeMediaUrl(row.id, url)} className="ops-link" key={url}>Preview video {index + 1}</Link>)}
            <label>Replacement video URL<input name="video_url" type="url" maxLength={2048} placeholder="Leave empty to clear" /></label>
          </OperationForm>
          <OperationForm section={section} id={row.id} label="Upload photo" operation="upload-photo">
            <label>Gallery photo up to 3.5 MB<input name="upload" type="file" accept="image/jpeg,image/png,image/webp" required /></label>
          </OperationForm>
          <OperationForm section={section} id={row.id} label="Replace with upload" operation="upload-video">
            <label>MP4 or WebM up to 3.5 MB<input name="upload" type="file" accept="video/mp4,video/webm" required /></label>
          </OperationForm>
        </div>
      </>}
      {section === 'users' && <OperationForm section={section} id={row.id}
        operation={row.banned_until && new Date(String(row.banned_until)) > new Date() ? 'restore' : 'suspend'}
        label={row.banned_until && new Date(String(row.banned_until)) > new Date() ? 'Restore account' : 'Suspend account'} confirm />}
      {removable && <OperationForm section={section} id={row.id} operation="delete" label={section === 'media' ? 'Remove gallery reference' : 'Delete record'} confirm>
        {commentPlace && <input type="hidden" name="place_id" value={commentPlace} />}
      </OperationForm>}
      {section === 'storage' && <OperationForm section={section} id={row.id} operation="delete" label="Delete unused file" confirm />}
    </div>
  </ManagementDrawer>
}

export default async function ResourcePage({ params, searchParams }: {
  params: Promise<{ section: string }>; searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { supabase, userId } = await requireAdminPage()
  const { section } = await params
  if (!isSection(section)) notFound()
  const view = getView(section)
  const query = querySchema.parse({ page: 1, q: '', bucket: 'place-images', ...await searchParams })
  const offset = (query.page - 1) * PAGE_SIZE
  const options: Options = {}
  const requested = new Set(view.fields?.map((field) => field.name))
  if (section === 'places') requested.add('tag_id')
  const optionTables = { category_id: 'categories', district_id: 'districts', province_id: 'provinces', tag_id: 'tags' } as const
  await Promise.all(Object.entries(optionTables).filter(([key]) => requested.has(key)).map(async ([key, table]) => {
    const data = await getStaffReferenceOptions(table).catch(() => null)
    if (data) options[key] = data
  }))

  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (key !== 'page' && (key !== 'bucket' || section === 'storage') && value) search.set(key, String(value))
  }
  const href = (page: number) => {
    const next = new URLSearchParams(search)
    next.set('page', String(page))
    return `/admin/${section}?${next}`
  }

  let data: unknown[] | null = null
  let loadFailed = false
  if (section === 'users') {
    const result = await supabase.rpc('ops_user_directory', { p_search: query.q, p_offset: offset })
    data = result.data
    loadFailed = Boolean(result.error)
  } else if (section === 'profiles') {
    const result = await supabase.rpc('ops_profile_directory', { p_search: query.q, p_offset: offset, p_id: query.id ?? null })
    data = result.data
    loadFailed = Boolean(result.error)
  } else if (section === 'storage') {
    const result = await supabase.rpc('ops_storage_directory', { p_bucket: query.bucket, p_search: query.q, p_offset: offset })
    data = result.data
    loadFailed = Boolean(result.error)
  } else if (section === 'comments') {
    if (query.place) {
      const place = await supabase.from('places').select('id').eq('id', query.place).maybeSingle()
      if (place.data) data = (await getExtraCommentsForPlace(query.place)).slice(offset, offset + PAGE_SIZE + 1)
      else loadFailed = true
    } else data = []
  } else {
    const fields = new Set(['id', ...view.columns, ...(view.fields?.map(({ name }) => name) ?? [])])
    if (section === 'places') {
      fields.delete('latitude')
      fields.delete('longitude')
      fields.add('location')
      fields.add('video_url')
      fields.add('submitted_by')
      fields.add('created_at')
    }
    let request = supabase.from(view.table).select([...fields].join(','))
    if (query.id) request = request.eq('id', query.id)
    if (section === 'places' && query.status) request = request.eq('status', query.status)
    if (view.searchable && query.q) {
      const pattern = query.q.replace(/[\\%_*]/g, ' ').trim()
      if (pattern) request = request.ilike(view.searchable, `%${pattern}%`)
    }
    if (section === 'places') request = request.order('updated_at', { ascending: false, nullsFirst: false })
    if (section === 'audit') request = request.order('created_at', { ascending: false })
    const result = await request.order('id').range(offset, offset + PAGE_SIZE)
    data = result.data
    loadFailed = Boolean(result.error)
  }
  const rows = (data ?? []) as Row[]

  return <>
    <header className="ops-heading"><div><h1>{view.title}</h1><p>{view.description}</p></div></header>
    <div className="ops-toolbar">
      <form className="ops-filters" method="get">
        {view.searchable || section === 'users' ? <label><span className="sr-only">Search {view.title}</span><Search size={16} aria-hidden="true" /><input name="q" defaultValue={query.q} placeholder={`Search ${view.title.toLowerCase()}`} maxLength={100} /></label> : null}
        {section === 'places' && <select aria-label="Publication status" name="status" defaultValue={query.status ?? ''}><option value="">All statuses</option>{statuses.map((status) => <option key={status}>{status}</option>)}</select>}
        {section === 'comments' && <input name="place" aria-label="Destination ID" placeholder="Destination ID" defaultValue={query.place} required />}
        {section === 'storage' && <select aria-label="Storage bucket" name="bucket" defaultValue={query.bucket}>{Object.entries(buckets).map(([bucket, label]) => <option key={bucket} value={bucket}>{label}</option>)}</select>}
        {view.searchable || ['users', 'places', 'comments'].includes(section) ? <button className="ops-button ops-secondary">Apply filters</button> : null}
        {query.id && <Link href={`/admin/${section}`} className="ops-link">Show all</Link>}
      </form>
      {view.create && <ManagementDrawer title={`Add record to ${view.title.toLowerCase()}`} create><Editor section={section} options={options} /></ManagementDrawer>}
    </div>
    {section === 'places' && rows.length > 0 && <OperationForm section={section} operation="moderate" formId="place-batch" label="Update selected" className="ops-batch">
      {rows.slice(0, PAGE_SIZE).map((row) => <input type="hidden" name="revision" value={reviewRevision(row)} key={row.id} />)}
      <label className="sr-only" htmlFor="batch-status">New status</label><select id="batch-status" name="status">{statuses.map((status) => <option key={status}>{status}</option>)}</select>
    </OperationForm>}
    {loadFailed ? <div className="ops-panel" role="alert">Could not load these records.</div> : !rows.length ? <div className="ops-panel">{section === 'comments' && !query.place ? 'Open a destination in Places to moderate its comments, or enter its ID.' : 'No records match these filters.'}</div> :
      <div className="ops-records"><table className="ops-table"><thead><tr>
        {section === 'places' && <th scope="col"><span className="sr-only">Select destination</span></th>}
        {view.columns.map((column) => <th scope="col" key={column}>{labels[column] ?? column.replaceAll('_', ' ')}</th>)}
        {section !== 'audit' && <th scope="col"><span className="sr-only">Manage</span></th>}
      </tr></thead><tbody>{rows.slice(0, PAGE_SIZE).map((row) => <tr key={row.id}>
        {section === 'places' && <td data-label="Select"><input type="checkbox" name="id" form="place-batch" value={row.id} aria-label={`Select ${row.name}`} /></td>}
        {view.columns.map((column) => <td key={column} data-label={labels[column] ?? column.replaceAll('_', ' ')}>
          {column === 'status' ? <span className={`ops-status ${String(row.status).toLowerCase()}`}>{display(row[column])}</span> :
           column === 'image_url' && typeof row.image_url === 'string' && /^https?:\/\//i.test(row.image_url) ? <Link className="ops-link" href={placeMediaUrl(String(row.place_id), row.image_url)}>Preview</Link> :
           display(row[column])}
        </td>)}
        {section !== 'audit' && <td><RowTools section={section} row={row} currentUser={userId} options={options} commentPlace={query.place} /></td>}
      </tr>)}</tbody></table></div>}
    {(query.page > 1 || rows.length > PAGE_SIZE) && <nav className="ops-pagination" aria-label="Records pages">
      {query.page > 1 ? <Link href={href(query.page - 1)} className="ops-link"><ChevronLeft size={16} /> Previous</Link> : <span />}
      <span>Page {query.page}</span>
      {rows.length > PAGE_SIZE && query.page < 2000 ? <Link href={href(query.page + 1)} className="ops-link">Next <ChevronRight size={16} /></Link> : <span />}
    </nav>}
  </>
}

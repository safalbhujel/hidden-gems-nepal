import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { ArrowRight, ChevronLeft, ChevronRight, Plus, Search } from 'lucide-react'
import { z } from 'zod'
import { AdminPhoto, type AdminGalleryPhoto } from '@/components/operations/AdminPhoto'
import { OperationForm } from '@/components/operations/OperationForm'
import { requireAdminPage } from '@/lib/operations/access'
import { getView, isSection, statuses, type Section } from '@/lib/operations/catalog'
import { assetBuckets, recordHref, recordLabel, recordValue, reviewRevision, type AdminRecord } from '@/lib/operations/records'
import { getStaffReferenceOptions } from '@/lib/operations/reference-options'
import { getExtraCommentsForPlace } from '@/lib/supabase/interactions'
import { placeSearchFilter } from '@/lib/utils/place-search'

const PAGE_SIZE = 25
const sortOptions = { updated: 'Last updated', newest: 'Newest first', name: 'Name A–Z', rating: 'Highest rating' } as const
const sortColumns = { updated: 'updated_at', newest: 'created_at', name: 'name', rating: 'average_rating' } as const
const querySchema = z.object({
  q: z.string().trim().max(100).catch(''), id: z.uuid().optional().catch(undefined),
  place: z.uuid().optional().catch(undefined), district: z.uuid().optional().catch(undefined),
  status: z.enum(statuses).optional().catch(undefined), bucket: z.enum(Object.keys(assetBuckets) as Array<keyof typeof assetBuckets>).catch('place-images'),
  sort: z.enum(['updated', 'newest', 'name', 'rating']).catch('updated'), page: z.coerce.number().int().min(1).max(2000).catch(1),
})

type PlaceSummary = AdminRecord & {
  name: string; description?: string; districts?: { name: string }; categories?: { name: string };
  publisher?: { username?: string; full_name?: string }; place_images?: AdminGalleryPhoto[]; photo_count?: { count: number }[];
}

function Cell({ section, column, row, href }: { section: Section; column: string; row: AdminRecord; href: string }) {
  if (column === 'name' && section === 'places') {
    const place = row as PlaceSummary
    return <Link href={href} prefetch={false} className="ops-place-summary">
      <span className="ops-place-thumbnail"><AdminPhoto placeId={row.id} photos={place.place_images ?? []} name={place.name} sizes="96px" /></span>
      <span className="ops-place-summary-copy">
        <strong>{place.name}</strong>
        <span>{[place.districts?.name, place.categories?.name, `${place.photo_count?.[0]?.count ?? 0} photos`].filter(Boolean).join(' · ')}</span>
        {place.publisher && <span>Shared by {place.publisher.full_name || place.publisher.username}</span>}
        {place.description && <span className="line-clamp-1">{place.description}</span>}
      </span>
    </Link>
  }
  if (column === 'status') return <span className={`ops-status ${String(row.status).toLowerCase()}`}>{recordValue(row.status)}</span>
  if (column === 'place_id' && typeof row.place_id === 'string') {
    const place = row.places as { name?: string } | null
    return <Link className="ops-link" href={recordHref('places', row.place_id)} prefetch={false}>{place?.name ?? row.place_id}</Link>
  }
  if (column === 'image_url' && typeof row.image_url === 'string' && typeof row.place_id === 'string') {
    return <Link href={href} prefetch={false} aria-label="Open photo details" className="ops-place-thumbnail">
      <AdminPhoto placeId={row.place_id} photos={[{ id: row.id, image_url: row.image_url, sort_order: 0 }]} name="Gallery photo" sizes="96px" />
    </Link>
  }
  if (getView(section).key === column) return <Link className="ops-link ops-record-name line-clamp-2" href={href} prefetch={false}>
    {row[column] ? recordValue(row[column]) : 'Open record'}
  </Link>
  return <span className={column === 'bio' ? 'line-clamp-2' : undefined}>{recordValue(row[column])}</span>
}

export default async function ResourcePage({ params, searchParams }: {
  params: Promise<{ section: string }>; searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const { supabase } = await requireAdminPage()
  const { section } = await params
  if (!isSection(section)) notFound()
  const view = getView(section)
  const query = querySchema.parse(await searchParams)
  if (section === 'places' && query.id) redirect(recordHref('places', query.id))
  const offset = (query.page - 1) * PAGE_SIZE
  const filters = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (key !== 'page' && (key !== 'bucket' || section === 'storage') && (key !== 'sort' || section === 'places') && value) filters.set(key, String(value))
  }
  const pageHref = (page: number) => {
    const next = new URLSearchParams(filters)
    next.set('page', String(page))
    return `/admin/${section}?${next}`
  }
  const districtOptions = section === 'places' ? getStaffReferenceOptions('districts').catch(() => []) : Promise.resolve([])

  let data: unknown[] | null = null
  let loadFailed = false
  if (section === 'users' || section === 'profiles' || section === 'storage') {
    const result = section === 'users' ? await supabase.rpc('ops_user_directory', { p_search: query.q, p_offset: offset }) :
      section === 'profiles' ? await supabase.rpc('ops_profile_directory', { p_search: query.q, p_offset: offset, p_id: query.id ?? null }) :
      await supabase.rpc('ops_storage_directory', { p_bucket: query.bucket, p_search: query.q, p_offset: offset })
    data = result.data
    loadFailed = Boolean(result.error)
  } else if (section === 'comments') {
    if (query.place) {
      const place = await supabase.from('places').select('id').eq('id', query.place).maybeSingle()
      if (place.data) data = (await getExtraCommentsForPlace(query.place)).slice(offset, offset + PAGE_SIZE + 1)
      else loadFailed = true
    } else data = []
  } else {
    const fields = ['id', ...view.columns]
    if (section === 'places') fields.push('created_at', 'description', 'districts(name)', 'categories(name)', 'publisher:profiles!places_submitted_by_fkey(username,full_name)', 'place_images(id,image_url,sort_order)', 'photo_count:place_images(count)')
    if (section === 'media' || section === 'reviews') fields.push('places(name)')
    let request = supabase.from(view.table).select(fields.join(','))
    if (query.id) request = request.eq('id', query.id)
    if ((section === 'media' || section === 'reviews') && query.place) request = request.eq('place_id', query.place)
    if (section === 'places') {
      if (query.status) request = request.eq('status', query.status)
      if (query.district) request = request.eq('district_id', query.district)
      if (query.q) request = request.or(placeSearchFilter(query.q))
      request = request.order(sortColumns[query.sort], { ascending: query.sort === 'name', nullsFirst: false })
        .order('sort_order', { referencedTable: 'place_images', ascending: true, nullsFirst: true })
        .order('id', { referencedTable: 'place_images', ascending: true })
        .limit(1, { referencedTable: 'place_images' })
    } else if (view.searchable && query.q) {
      const pattern = query.q.replace(/[\\%_*]/g, ' ').trim()
      if (pattern) request = request.ilike(view.searchable, `%${pattern}%`)
    }
    if (section === 'audit') request = request.order('created_at', { ascending: false })
    const result = await request.order('id').range(offset, offset + PAGE_SIZE)
    data = result.data
    loadFailed = Boolean(result.error)
  }
  const rows = (data ?? []) as AdminRecord[]
  const visibleRows = rows.slice(0, PAGE_SIZE)
  const districts = await districtOptions
  const hasFilters = Boolean(view.searchable || section === 'users' || section === 'comments' || section === 'storage' || query.place || query.id)
  const createLabel = section === 'places' ? 'Add place' : section === 'media' ? 'Link photo' : 'Add record'
  return <>
    <header className="ops-heading"><div><h1>{view.title}</h1><p>{view.description}</p></div></header>
    {(hasFilters || view.create) && <div className="ops-toolbar">
      {hasFilters && <form className="ops-filters" method="get">
        {view.searchable || section === 'users' ? <label><span className="sr-only">Search {view.title}</span><Search size={16} aria-hidden="true" /><input name="q" defaultValue={query.q} placeholder={section === 'places' ? 'Search name or description' : `Search ${view.title.toLowerCase()}`} maxLength={100} /></label> : null}
        {section === 'places' && <>
          <select aria-label="Publication status" name="status" defaultValue={query.status ?? ''}><option value="">All statuses</option>{statuses.map((status) => <option key={status}>{status}</option>)}</select>
          <select aria-label="District" name="district" defaultValue={query.district ?? ''}><option value="">All districts</option>{districts.map(({ id, name }) => <option value={id} key={id}>{name}</option>)}</select>
          <select aria-label="Sort places" name="sort" defaultValue={query.sort}>{Object.entries(sortOptions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
        </>}
        {section === 'comments' && <input name="place" aria-label="Destination ID" placeholder="Destination ID" defaultValue={query.place} required />}
        {section === 'storage' && <select aria-label="Storage bucket" name="bucket" defaultValue={query.bucket}>{Object.entries(assetBuckets).map(([bucket, label]) => <option key={bucket} value={bucket}>{label}</option>)}</select>}
        {(section === 'media' || section === 'reviews') && query.place && <input name="place" type="hidden" value={query.place} />}
        {(view.searchable || ['users', 'comments', 'storage'].includes(section)) && <button className="ops-button ops-secondary">Apply filters</button>}
        {query.place && <Link href={recordHref('places', query.place)} className="ops-link">Open place</Link>}
        {(query.id || query.place || query.q || query.status || query.district || query.sort !== 'updated') && <Link href={`/admin/${section}`} className="ops-link">Clear filters</Link>}
      </form>}
      {view.create && <Link href={recordHref(section, 'new', section === 'media' && query.place ? { place: query.place } : undefined)} className="ops-button"><Plus size={16} aria-hidden="true" />{createLabel}</Link>}
    </div>}
    {section === 'places' && visibleRows.length > 0 && <OperationForm section={section} operation="moderate" formId="place-batch" label="Update selected" className="ops-batch">
      {visibleRows.map((row) => <input type="hidden" name="revision" value={reviewRevision(row)} key={row.id} />)}
      <label htmlFor="batch-status">Bulk status</label><select id="batch-status" name="status" required defaultValue=""><option value="" disabled>Choose status</option>{statuses.map((status) => <option key={status}>{status}</option>)}</select>
    </OperationForm>}
    {loadFailed ? <div className="ops-panel" role="alert">Could not load these records.</div> : !rows.length ? <div className="ops-panel">{section === 'comments' && !query.place ? 'Open a place to moderate its comments, or enter its ID.' : 'No records match these filters.'}</div> :
      <div className="ops-records"><table className="ops-table"><thead><tr>
        {section === 'places' && <th scope="col"><span className="sr-only">Select place</span></th>}
        {view.columns.map((column) => <th scope="col" key={column}>{recordLabel(column)}</th>)}
        <th scope="col"><span className="sr-only">Open record</span></th>
      </tr></thead><tbody>{visibleRows.map((row) => {
        const context = section === 'comments' && query.place ? { place: query.place } : section === 'storage' && typeof row.name === 'string' ? { bucket: query.bucket, object: row.name } : undefined
        const href = recordHref(section, row.id, context as Record<string, string> | undefined)
        return <tr key={row.id}>
          {section === 'places' && <td data-label="Select"><input type="checkbox" name="id" form="place-batch" value={row.id} aria-label={`Select ${row.name}`} /></td>}
          {view.columns.map((column) => <td key={column} data-label={recordLabel(column)}><Cell section={section} column={column} row={row} href={href} /></td>)}
          <td><Link href={href} prefetch={false} className="ops-button ops-secondary ops-manage">Open <ArrowRight size={14} aria-hidden="true" /></Link></td>
        </tr>
      })}</tbody></table></div>}
    {(query.page > 1 || rows.length > PAGE_SIZE) && <nav className="ops-pagination" aria-label="Records pages">
      {query.page > 1 ? <Link href={pageHref(query.page - 1)} className="ops-link"><ChevronLeft size={16} /> Previous</Link> : <span />}
      <span>Page {query.page}</span>
      {rows.length > PAGE_SIZE && query.page < 2000 ? <Link href={pageHref(query.page + 1)} className="ops-link">Next <ChevronRight size={16} /></Link> : <span />}
    </nav>}
  </>
}

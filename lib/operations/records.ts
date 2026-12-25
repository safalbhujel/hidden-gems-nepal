import { getView, type Section } from './catalog'

export type AdminRecord = Record<string, unknown> & { id: string }
export type AdminOptions = Record<string, { id: string; name: string }[]>

export const assetBuckets = { 'place-images': 'Place photos', 'place-videos': 'Place videos', 'profile-avatars': 'Profile photos' } as const

const labels: Record<string, string> = {
  place_id: 'Place', province_id: 'Province', category_id: 'Category', district_id: 'District',
  average_rating: 'Rating', review_count: 'Reviews', admin: 'Site owner', changed_fields: 'Changed fields',
  sort_order: 'Display order', banned_until: 'Suspended until', is_active: 'Active', image_url: 'Photo',
  created_at: 'Created', updated_at: 'Updated', actor_id: 'Staff account', request_id: 'Request number',
  deleted_at: 'Deleted',
  target_ids: 'Affected records', submitted_by: 'Submitted by', map_url: 'Address or map link', user_id: 'Account',
}

export function recordLabel(field: string) {
  return labels[field] ?? field.replaceAll('_', ' ')
}

export function recordValue(value: unknown) {
  if (value == null || value === '') return '—'
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (Array.isArray(value)) return value.length ? value.join(', ') : '—'
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value))) {
    return new Date(value).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kathmandu' })
  }
  return String(value)
}

export function recordHref(section: Section, id: string | number, context?: Record<string, string>) {
  const query = context && new URLSearchParams(context).toString()
  return `/admin/${section}/${encodeURIComponent(String(id))}${query ? `?${query}` : ''}`
}

export function recordFields(section: Section) {
  const view = getView(section)
  return [...new Set(['id', ...view.columns, ...(view.fields?.map(({ name }) => name) ?? [])])]
    .filter((field) => field !== 'latitude' && field !== 'longitude')
}

export function reviewRevision(row: AdminRecord) {
  return `${row.id}|${row.updated_at ?? row.created_at ?? '1970-01-01T00:00:00Z'}`
}

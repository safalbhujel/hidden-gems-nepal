import 'server-only'
import { unstable_cache } from 'next/cache'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'
import { getView, type Section } from './catalog'
import type { AdminOptions } from './records'

type ReferenceTable = 'categories' | 'districts' | 'provinces' | 'tags'

export const STAFF_REFERENCE_TAG = 'staff-reference-options'

// The staff page verifies the current session before requesting these lists.
export const getStaffReferenceOptions = unstable_cache(async (table: ReferenceTable) => {
  const { data, error } = await createSupabaseAdminClient().from(table)
    .select('id,name').order('name').limit(500)

  if (error) throw new Error(`Could not load ${table}`, { cause: error })
  return data ?? []
}, ['hgn-staff-reference-options'], { revalidate: 3600, tags: [STAFF_REFERENCE_TAG] })

export async function getRecordOptions(section: Section): Promise<AdminOptions> {
  const requested = new Set(getView(section).fields?.map(({ name }) => name))
  if (section === 'places') requested.add('tag_id')
  const tables = { category_id: 'categories', district_id: 'districts', province_id: 'provinces', tag_id: 'tags' } as const
  const entries = await Promise.all(Object.entries(tables).filter(([key]) => requested.has(key)).map(async ([key, table]) =>
    [key, await getStaffReferenceOptions(table).catch(() => null)] as const))
  return Object.fromEntries(entries.flatMap(([field, options]) => options ? [[field, options] as const] : []))
}

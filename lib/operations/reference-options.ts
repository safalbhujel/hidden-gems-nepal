import 'server-only'
import { unstable_cache } from 'next/cache'
import { createSupabaseAdminClient } from '@/lib/supabase/admin'

type ReferenceTable = 'categories' | 'districts' | 'provinces' | 'tags'

export const STAFF_REFERENCE_TAG = 'staff-reference-options'

// The staff page verifies the current session before requesting these lists.
export const getStaffReferenceOptions = unstable_cache(async (table: ReferenceTable) => {
  const { data, error } = await createSupabaseAdminClient().from(table)
    .select('id,name').order('name').limit(500)

  if (error) throw new Error(`Could not load ${table}`, { cause: error })
  return data ?? []
}, ['hgn-staff-reference-options'], { revalidate: 3600, tags: [STAFF_REFERENCE_TAG] })

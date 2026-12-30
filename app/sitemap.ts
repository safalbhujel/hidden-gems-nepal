// Anonymous, read-only sitemap. Never inherit visitor privileges or expose shared pending previews.
import type { MetadataRoute } from 'next'
import { createClient } from '@supabase/supabase-js'
import { getSupabasePublicConfig } from '@/lib/supabase/public-config'
import { origin, placePath } from '@/lib/seo'

export const dynamic = 'force-dynamic'

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { url, key } = getSupabasePublicConfig()
  const db = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }) },
  })
  const entries: MetadataRoute.Sitemap = ['/', '/explore', '/explore?view=map', '/faq'].map(path => ({ url: origin + path }))
  let after: string | undefined
  for (;;) {
    const query = db.from('places').select('id,slug,updated_at')
      .eq('status', 'APPROVED').is('deleted_at', null).order('id').limit(500)
    if (after) query.gt('id', after)
    const { data, error } = await query
    if (error) throw new Error('Unable to read approved sitemap entries')
    if (!data.length) return entries
    for (const row of data) {
      if (!row.slug || row.slug === '.' || row.slug === '..') continue
      entries.push({ url: origin + placePath(row.slug), lastModified: row.updated_at || undefined })
    }
    after = data[data.length - 1].id
  }
}

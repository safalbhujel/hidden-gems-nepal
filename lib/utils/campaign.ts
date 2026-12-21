export const CONSENT_COOKIE = 'hgn_consent'
export const ATTRIBUTION_KEY = 'hgn_campaign'

const campaignFields = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_id', 'utm_term', 'utm_content'] as const
export type Campaign = Partial<Record<(typeof campaignFields)[number], string>>

export function readCampaign(get: (field: string) => unknown): Campaign {
  const campaign: Campaign = {}
  for (const field of campaignFields) {
    const value = get(field)
    if (typeof value !== 'string') continue
    const label = value.trim().slice(0, 100)
    if (/^[\p{L}\p{N} _.-]+$/u.test(label)) campaign[field] = label
  }
  return campaign
}

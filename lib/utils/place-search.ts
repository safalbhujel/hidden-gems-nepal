export function placeSearchFilter(term: string) {
  // PostgREST's grouped filters require quoting values that contain punctuation.
  const pattern = JSON.stringify(`%${term.trim().replace(/\s+/g, ' ')}%`)
  return `name.ilike.${pattern},description.ilike.${pattern}`
}

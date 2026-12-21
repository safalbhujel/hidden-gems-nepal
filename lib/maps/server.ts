import 'server-only'

export function getMapboxPublicToken() {
  const token = (process.env.MAPBOX_PUBLIC_TOKEN ?? process.env.NEXT_PUBLIC_MAPBOX_TOKEN)?.trim()
  return token?.startsWith('pk.') ? token : undefined
}

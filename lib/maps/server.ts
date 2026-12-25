import 'server-only'

export function getMapboxPublicToken() {
  return [process.env.MAPBOX_PUBLIC_TOKEN?.trim(), process.env.NEXT_PUBLIC_MAPBOX_TOKEN?.trim()]
    .find((token) => token?.startsWith('pk.'))
}

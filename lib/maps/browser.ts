import mapboxgl from 'mapbox-gl'
import { recoverFromElevationError } from '@/lib/constants/maps'

export type MapLoadStatus = 'loading' | 'ready' | 'fallback'

export function createMapboxMap(options: mapboxgl.MapOptions) {
  if (!options.accessToken || !mapboxgl.supported()) return null
  try {
    return new mapboxgl.Map(options)
  } catch {
    return null
  }
}

export function watchMapLoad(map: mapboxgl.Map, setStatus: (status: MapLoadStatus) => void) {
  let loaded = false
  let usingFallback = false
  const fallback = () => {
    if (usingFallback) return
    usingFallback = true
    window.clearTimeout(timeout)
    setStatus('fallback')
  }
  const timeout = window.setTimeout(fallback, 8000)
  const ready = () => {
    window.clearTimeout(timeout)
    if (usingFallback) return
    loaded = true
    setStatus('ready')
  }
  const reportError = ({ error }: mapboxgl.ErrorEvent) => {
    if (!error || !('status' in error)) return
    const status = Number(error.status)
    if ('url' in error && typeof error.url === 'string' && recoverFromElevationError(map, error.url, status)) return
    if (!loaded && ([401, 403, 404, 429].includes(status) || status >= 500)) fallback()
  }
  map.once('load', ready)
  map.on('error', reportError)
  map.on('webglcontextlost', fallback)
  return () => {
    window.clearTimeout(timeout)
    map.off('load', ready)
    map.off('error', reportError)
    map.off('webglcontextlost', fallback)
  }
}

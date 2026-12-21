import mapboxgl from 'mapbox-gl'
import { recoverFromElevationError } from '@/lib/constants/maps'

export type MapLoadStatus = 'loading' | 'ready' | 'unavailable'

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
  const timeout = window.setTimeout(() => setStatus('unavailable'), 20000)
  const ready = () => {
    window.clearTimeout(timeout)
    loaded = true
    setStatus('ready')
  }
  const reportError = ({ error }: mapboxgl.ErrorEvent) => {
    if (!error || !('status' in error)) return
    const status = Number(error.status)
    if ('url' in error && typeof error.url === 'string' && recoverFromElevationError(map, error.url, status)) return
    if (!loaded && [401, 403, 429].includes(status)) {
      window.clearTimeout(timeout)
      setStatus('unavailable')
    }
  }
  map.once('load', ready)
  map.on('error', reportError)
  return () => {
    window.clearTimeout(timeout)
    map.off('load', ready)
    map.off('error', reportError)
  }
}

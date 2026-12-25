'use client'

import { useCallback, useRef, useState, type RefObject } from 'react'
import type mapboxgl from 'mapbox-gl'
import { MAP_CONFIG, SATELLITE_IMAGERY_ORIGIN, setupEnhancedMap } from '@/lib/constants/maps'

export const MAP_LAYERS = {
  outdoors: { label: 'Terrain', style: MAP_CONFIG.outdoorsStyle },
  satellite: { label: 'Satellite', style: MAP_CONFIG.satelliteStyle },
  dark: { label: 'Dark map', style: MAP_CONFIG.darkStyle },
} as const

export type MapLayer = keyof typeof MAP_LAYERS
const styleOptions = { diff: false, localFontFamily: undefined, localIdeographFontFamily: 'sans-serif' }

function matchesLayerError(error: mapboxgl.ErrorEvent['error'], layer: MapLayer) {
  if (!error || !('url' in error) || typeof error.url !== 'string' || !('status' in error)) return false
  const status = Number(error.status)
  if (![401, 403, 404, 429].includes(status) && !(status >= 500)) return false
  const stylePath = MAP_LAYERS[layer].style.replace('mapbox://styles/', '/styles/v1/')
  return error.url.includes(stylePath) || (layer === 'satellite' && error.url.startsWith(`${SATELLITE_IMAGERY_ORIGIN}/`))
}

export function useMapLayers(mapRef: RefObject<mapboxgl.Map | null>, onUnavailable: (status: 'fallback') => void) {
  const requestedLayer = useRef<MapLayer>('outdoors')
  const lastReadyLayer = useRef<MapLayer | null>(null)
  const restoring = useRef(false)
  const retryRequestedLayer = useRef(false)
  const switchTimer = useRef<number | undefined>(undefined)
  const [activeLayer, setActiveLayer] = useState<MapLayer>('outdoors')
  const [message, setMessage] = useState('')

  const restoreLayer = useCallback((map: mapboxgl.Map, failedLayer: MapLayer) => {
    window.clearTimeout(switchTimer.current)
    if (restoring.current) {
      onUnavailable('fallback')
      return
    }
    const fallback = lastReadyLayer.current === failedLayer ? 'outdoors' : lastReadyLayer.current
    if (!fallback || fallback === failedLayer) {
      retryRequestedLayer.current = true
      setMessage(`${MAP_LAYERS[failedLayer].label} could not load. Choose a map layer to retry.`)
      return
    }
    restoring.current = true
    requestedLayer.current = fallback
    setActiveLayer(fallback)
    setMessage(`${MAP_LAYERS[failedLayer].label} could not load. Returning to ${MAP_LAYERS[fallback].label}.`)
    switchTimer.current = window.setTimeout(() => onUnavailable('fallback'), 8000)
    try {
      map.setStyle(MAP_LAYERS[fallback].style, styleOptions)
    } catch {
      onUnavailable('fallback')
    }
  }, [onUnavailable])

  const selectLayer = useCallback((layer: MapLayer) => {
    const map = mapRef.current
    if (!map || (layer === requestedLayer.current && !retryRequestedLayer.current)) return
    window.clearTimeout(switchTimer.current)
    restoring.current = false
    retryRequestedLayer.current = false
    requestedLayer.current = layer
    setActiveLayer(layer)
    setMessage(`Loading ${MAP_LAYERS[layer].label}…`)
    try {
      switchTimer.current = window.setTimeout(() => restoreLayer(map, layer), 12000)
      map.setStyle(MAP_LAYERS[layer].style, styleOptions)
    } catch {
      restoreLayer(map, layer)
    }
  }, [mapRef, restoreLayer])

  const bindLayers = useCallback((map: mapboxgl.Map) => {
    const styleLoaded = () => {
      window.clearTimeout(switchTimer.current)
      lastReadyLayer.current = requestedLayer.current
      retryRequestedLayer.current = false
      setupEnhancedMap(map)
      if (restoring.current) {
        setMessage((previous) => previous.replace('Returning to ', 'Showing '))
      } else {
        setMessage('')
      }
      restoring.current = false
    }
    const styleError = ({ error }: mapboxgl.ErrorEvent) => {
      if (lastReadyLayer.current && matchesLayerError(error, requestedLayer.current)) {
        restoreLayer(map, requestedLayer.current)
      }
    }
    map.on('style.load', styleLoaded)
    map.on('error', styleError)
    return () => {
      window.clearTimeout(switchTimer.current)
      lastReadyLayer.current = null
      restoring.current = false
      retryRequestedLayer.current = false
      map.off('style.load', styleLoaded)
      map.off('error', styleError)
    }
  }, [restoreLayer])

  return { activeLayer, requestedLayer, message, selectLayer, bindLayers }
}

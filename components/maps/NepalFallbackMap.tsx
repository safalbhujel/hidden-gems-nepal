'use client'

import { useEffect, useRef, useState, type RefObject } from 'react'
import type { Map as LeafletMap } from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { isWithinNepal, NEPAL_BOUNDS, NEPAL_CENTER } from '@/lib/constants/maps'

type MapPoint = {
  slug: string
  name: string
  latitude: number
  longitude: number
  status?: string
}

type MapPosition = {
  lat: number
  lng: number
}

interface NepalFallbackMapProps {
  mapRef?: RefObject<LeafletMap | null>
  points?: MapPoint[]
  selectedSlug?: string
  position?: MapPosition
  positionLabel?: string
  center?: MapPosition
  zoom?: number
  interactive?: boolean
  onSelect?: (slug: string | null) => void
  onPick?: (lng: number, lat: number) => void
}

const bounds: [[number, number], [number, number]] = [
  [NEPAL_BOUNDS[0][1], NEPAL_BOUNDS[0][0]],
  [NEPAL_BOUNDS[1][1], NEPAL_BOUNDS[1][0]],
]
const boundaryCredit = '<a href="https://data.humdata.org/dataset/cod-ab-npl">Nepal boundary: Survey Department of Nepal, UN RCO and OCHA</a> · <a href="https://creativecommons.org/licenses/by/3.0/igo/">CC BY 3.0 IGO</a>'
const emptyPoints: MapPoint[] = []

export function NepalFallbackMap({
  mapRef, points = emptyPoints, selectedSlug, position, positionLabel = 'Pinned location',
  center, zoom, interactive = true, onSelect, onPick,
}: NepalFallbackMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [renderer, setRenderer] = useState<{ map: LeafletMap; leaflet: typeof import('leaflet') }>()
  const longitude = center?.lng
  const latitude = center?.lat
  const positionLng = position?.lng
  const positionLat = position?.lat

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const boundaryRequest = new AbortController()
    let instance: LeafletMap | undefined
    let resize: ResizeObserver | undefined

    async function openMap() {
      const leaflet = await import('leaflet')
      if (boundaryRequest.signal.aborted || !container) return
      const map = leaflet.map(container, {
        zoomControl: false, scrollWheelZoom: false, minZoom: 5, maxZoom: 18,
        maxBounds: leaflet.latLngBounds(bounds).pad(0.25),
        dragging: interactive, touchZoom: interactive, doubleClickZoom: interactive, keyboard: interactive,
      })
      instance = map
      map.setView([NEPAL_CENTER[1], NEPAL_CENTER[0]], 6)
      if (interactive) leaflet.control.zoom({ position: 'bottomright' }).addTo(map)
      map.attributionControl.setPrefix(false)
      leaflet.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
        maxZoom: 18, noWrap: true,
      }).addTo(map)

      resize = new ResizeObserver(() => map.invalidateSize({ pan: false }))
      resize.observe(container)
      if (mapRef) mapRef.current = map
      setRenderer({ map, leaflet })

      const response = await fetch('/maps/nepal-boundary.geojson', { signal: boundaryRequest.signal })
      if (!response.ok || boundaryRequest.signal.aborted) return
      const boundary: Parameters<typeof leaflet.geoJSON>[0] = await response.json()
      if (boundaryRequest.signal.aborted) return
      leaflet.geoJSON(boundary, {
        attribution: boundaryCredit, interactive: false,
        style: { color: '#d86500', weight: 2.5, fillColor: '#d8ac64', fillOpacity: 0.22 },
      }).addTo(map)
    }

    void openMap().catch((error) => {
      if (!boundaryRequest.signal.aborted) console.error('The fallback map could not finish loading.', error)
    })
    return () => {
      boundaryRequest.abort()
      resize?.disconnect()
      if (mapRef && mapRef.current === instance) mapRef.current = null
      instance?.remove()
    }
  }, [interactive, mapRef])

  useEffect(() => {
    if (!renderer) return
    const { leaflet, map } = renderer
    if (latitude !== undefined && longitude !== undefined) {
      map.setView([latitude, longitude], zoom ?? 13, { animate: false })
      return
    }
    const extent = points.length
      ? leaflet.latLngBounds(points.map(({ latitude, longitude }) => [latitude, longitude]))
      : bounds
    map.fitBounds(extent, { animate: false, maxZoom: 12, padding: [38, 55] })
  }, [latitude, longitude, points, renderer, zoom])

  useEffect(() => {
    if (!renderer) return
    const { leaflet, map } = renderer
    const markers = leaflet.layerGroup().addTo(map)
    for (const point of points) {
      const active = point.slug === selectedSlug
      const className = `nepal-fallback-pin${active ? ' is-active' : ''}${point.status === 'PENDING' ? ' is-pending' : ''}`
      const marker = leaflet.marker([point.latitude, point.longitude], {
        icon: leaflet.divIcon({ className, iconSize: [26, 26], iconAnchor: [13, 13] }),
        title: point.name, keyboard: Boolean(onSelect), bubblingMouseEvents: false,
      }).on('click', () => onSelect?.(point.slug)).addTo(markers)
      if (onSelect) {
        marker.getElement()?.setAttribute('aria-label', point.name)
        marker.getElement()?.setAttribute('aria-pressed', String(active))
      }
    }
    return () => { markers.remove() }
  }, [onSelect, points, renderer, selectedSlug])

  useEffect(() => {
    if (!renderer) return
    const { leaflet, map } = renderer
    const click = ({ latlng }: import('leaflet').LeafletMouseEvent) => {
      if (onPick) onPick(latlng.lng, latlng.lat)
      else onSelect?.(null)
    }
    map.on('click', click)
    const marker = positionLat === undefined || positionLng === undefined ? null : leaflet.marker([positionLat, positionLng], {
      title: positionLabel, keyboard: false, draggable: Boolean(onPick),
      icon: leaflet.divIcon({ className: 'nepal-fallback-pin is-active', iconSize: [26, 26], iconAnchor: [13, 13] }),
    }).addTo(map)
    marker?.on('dragend', () => {
      const { lat, lng } = marker.getLatLng()
      if (!isWithinNepal(lng, lat) && positionLat !== undefined && positionLng !== undefined) marker.setLatLng([positionLat, positionLng])
      onPick?.(lng, lat)
    })
    return () => {
      map.off('click', click)
      marker?.remove()
    }
  }, [onPick, onSelect, positionLabel, positionLat, positionLng, renderer])

  return <div className="nepal-fallback-map absolute inset-0 isolate" data-map-provider="fallback" role="group" aria-label="Map of Nepal" ref={containerRef} />
}

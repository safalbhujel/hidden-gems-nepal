'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { NEPAL_BOUNDS, NEPAL_CENTER, MAP_CONFIG, setupEnhancedMap } from '@/lib/constants/maps';
import { createMapboxMap, watchMapLoad, type MapLoadStatus } from '@/lib/maps/browser';
import { NepalFallbackMap } from './NepalFallbackMap';

export interface NepalMapProps {
  className?: string;
  center?: [number, number];
  zoom?: number;
  interactive?: boolean;
  mapboxToken?: string;
  onMapLoaded?: (map: mapboxgl.Map) => void;
  children?: React.ReactNode;
}

export function NepalMap({
  className = 'h-[500px] w-full',
  center = NEPAL_CENTER,
  zoom = MAP_CONFIG.defaultZoom,
  interactive = true,
  mapboxToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN,
  onMapLoaded,
  children,
}: NepalMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const [mapStatus, setMapStatus] = useState<MapLoadStatus>(mapboxToken?.startsWith('pk.') ? 'loading' : 'fallback');
  const usingFallback = mapStatus === 'fallback';
  const [longitude, latitude] = center;
  const reportMap = useEffectEvent((map: mapboxgl.Map) => onMapLoaded?.(map));

  useEffect(() => {
    if (!mapContainerRef.current || usingFallback) return;

    const map = createMapboxMap({
      accessToken: mapboxToken,
      container: mapContainerRef.current,
      style: MAP_CONFIG.style,
      center: [longitude, latitude],
      zoom,
      minZoom: MAP_CONFIG.minZoom,
      maxZoom: MAP_CONFIG.maxZoom,
      maxBounds: NEPAL_BOUNDS,
      pitch: MAP_CONFIG.camera.pitch,
      bearing: MAP_CONFIG.camera.bearing,
      interactive,
    });
    if (!map) {
      const frame = window.requestAnimationFrame(() => setMapStatus('fallback'));
      return () => window.cancelAnimationFrame(frame);
    }
    const stopWatching = watchMapLoad(map, setMapStatus);

    if (interactive) {
      map.addControl(new mapboxgl.NavigationControl({ showCompass: true, visualizePitch: true }), 'top-right');
    }

    map.on('style.load', () => {
      setupEnhancedMap(map);
    });

    map.once('load', () => reportMap(map));

    return () => {
      stopWatching();
      map.remove();
    };
  }, [interactive, latitude, longitude, mapboxToken, usingFallback, zoom]);

  return (
    <div className={`relative overflow-hidden rounded-2xl border border-border bg-muted/20 ${className}`}>
      {usingFallback ? <NepalFallbackMap center={{ lat: latitude, lng: longitude }} zoom={zoom} interactive={interactive} /> :
        <div ref={mapContainerRef} className="h-full w-full" />}
      {children}
    </div>
  );
}

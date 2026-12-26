'use client';

import { useEffect, useRef, useState, useCallback, useMemo, useId, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import mapboxgl from 'mapbox-gl';
import type { Map as LeafletMap } from 'leaflet';
import 'mapbox-gl/dist/mapbox-gl.css';
import Link from 'next/link';
import Image from 'next/image';
import {
  Navigation,
  Star,
  ExternalLink,
  X,
  Compass,
  Loader2,
  Mountain,
  Layers,
  Moon,
  Satellite,
  Maximize2,
  Gem,
  Search,
  MapPin,
  ChevronRight,
  Crosshair,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import {
  NEPAL_BOUNDS,
  NEPAL_CENTER,
  MAP_CONFIG,
  CAMERA_PRESETS,
  isWithinNepal,
} from '@/lib/constants/maps';
import type { PlaceMapPin } from '@/lib/types/places';
import { Button } from '@/components/ui/button';
import { CategoryIcon } from '@/components/icons/CategoryIcon';
import { GoogleMapsIcon } from '@/components/places/GoogleMapsIcon';
import { buildGoogleMapsDirectionsUrl } from '@/lib/utils/geo';
import { canOptimizePlaceImage } from '@/lib/utils/media';
import { parseCoordinates } from '@/lib/services/geocoding';
import { createMapboxMap, watchMapLoad, type MapLoadStatus } from '@/lib/maps/browser';
import { MAP_LAYERS, useMapLayers } from '@/lib/maps/layers';
import { NepalFallbackMap } from './NepalFallbackMap';

interface ExploreMapProps {
  places: PlaceMapPin[];
  mapboxToken?: string;
  className?: string;
  initialSelectedSlug?: string;
}

const QUICK_FILTERS = [
  { label: 'Waterfalls', query: 'waterfall' },
  { label: 'Viewpoints', query: 'view' },
  { label: 'Pokhara', query: 'kaski' },
  { label: 'Mustang', query: 'mustang' },
  { label: 'Kathmandu', query: 'kathmandu' },
  { label: 'Everest Region', query: 'solukhumbu' },
];

function PlaceThumbnail({ place, size }: { place: PlaceMapPin; size: number }) {
  const src = place.cover_image_url?.trim();
  return (
    <>
      <div className="grid h-full w-full place-items-center bg-primary/10 text-primary">
        <CategoryIcon {...place.category} className="size-1/3" />
      </div>
      {src && (
        <Image
          key={src}
          src={src}
          loading="lazy"
          decoding="async"
          alt=""
          fill
          unoptimized={!canOptimizePlaceImage(src)}
          sizes={`${size}px`}
          className="object-cover"
          onError={(event) => { event.currentTarget.style.visibility = 'hidden'; }}
        />
      )}
    </>
  );
}

function previewOffset(map: mapboxgl.Map): [number, number] {
  const { clientWidth, clientHeight } = map.getContainer();
  return clientWidth < 600 ? [0, -Math.min(72, clientHeight * 0.15)] : [0, 0];
}

export function ExploreMap({
  places,
  mapboxToken,
  className = 'h-[620px] w-full',
  initialSelectedSlug,
}: ExploreMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const fallbackMapRef = useRef<LeafletMap | null>(null);
  const markersRef = useRef(new Map<string, mapboxgl.Marker>());
  const userLocationMarker = useRef<mapboxgl.Marker | null>(null);
  const previewId = useId();
  const searchPanelId = useId();
  const [mapStatus, setMapStatus] = useState<MapLoadStatus>(mapboxToken ? 'loading' : 'fallback');
  const [fallbackPosition, setFallbackPosition] = useState<{ lat: number; lng: number }>();
  const usingFallback = mapStatus === 'fallback';

  // Search dialogue state & refs
  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const [selectedSlug, setSelectedSlug] = useState(initialSelectedSlug);
  const [isLocating, setIsLocating] = useState(false);
  const [locationMessage, setLocationMessage] = useState('');
  const { activeLayer, requestedLayer, message: layerMessage, selectLayer, bindLayers } = useMapLayers(mapRef, setMapStatus);
  const [activePreset, setActivePreset] = useState<keyof typeof CAMERA_PRESETS | null>(null);

  const activePlace = places.find((place) => place.slug === selectedSlug);

  // Direct coordinate detection from search input
  const detectedCoords = useMemo(() => {
    return parseCoordinates(searchQuery);
  }, [searchQuery]);

  // Filtered places matching the search query
  const filteredPlaces = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return [];
    return places.filter((p) => {
      const matchName = p.name.toLowerCase().includes(q);
      const matchDistrict = p.district?.name.toLowerCase().includes(q) || p.district?.slug.includes(q);
      const matchCategory = p.category?.name.toLowerCase().includes(q) || p.category?.slug.includes(q);
      return matchName || matchDistrict || matchCategory;
    });
  }, [places, searchQuery]);

  // Top 3 rated places for quick discovery when search is empty
  const topRatedPlaces = useMemo(() => {
    return [...places]
      .sort((a, b) => b.average_rating - a.average_rating)
      .slice(0, 3);
  }, [places]);

  const handleSelectPlace = useCallback(
    (place: PlaceMapPin | null) => {
      setSelectedSlug(place?.slug);

      if (place) {
        setIsSearchOpen(false);
        setActivePreset(null);
        setLocationMessage('');
        const fallbackMap = fallbackMapRef.current;
        fallbackMap?.setView([place.latitude, place.longitude], Math.max(fallbackMap.getZoom(), 12));
        const map = mapRef.current;
        map?.easeTo({
          center: [place.longitude, place.latitude],
          zoom: Math.max(map.getZoom(), 12),
          offset: previewOffset(map),
          duration: MAP_CONFIG.animation.easeDuration,
        });
      }
    },
    []
  );

  const handleFallbackSelection = useCallback((slug: string | null) => {
    handleSelectPlace(places.find((place) => place.slug === slug) ?? null);
    setIsSearchOpen(false);
  }, [handleSelectPlace, places]);

  // Smooth cinematic flight to a selected gem
  const handleFlyToPlace = useCallback(
    (place: PlaceMapPin) => {
      setIsSearchOpen(false);
      setSearchQuery(place.name);
      setSelectedSlug(place.slug);
      setActivePreset(null);
      setLocationMessage('');

      fallbackMapRef.current?.setView([place.latitude, place.longitude], 14);
      const map = mapRef.current;
      if (!map) return;
      map.flyTo({
        center: [place.longitude, place.latitude],
        zoom: 14.5,
        offset: previewOffset(map),
        pitch: 50,
        bearing: -15,
        speed: 1.25,
        curve: 1.4,
      });
    },
    []
  );

  // Smooth cinematic flight to direct coordinates
  const handleFlyToCoords = useCallback((coords: { lat: number; lng: number }) => {
    setIsSearchOpen(false);
    if (!isWithinNepal(coords.lng, coords.lat)) {
      setLocationMessage('Enter coordinates within Nepal to move the map.');
      return;
    }
    setLocationMessage('');
    setActivePreset(null);
    setSelectedSlug(undefined);
    setSearchQuery(`${coords.lat.toFixed(5)}° N, ${coords.lng.toFixed(5)}° E`);
    fallbackMapRef.current?.setView([coords.lat, coords.lng], 14);
    mapRef.current?.flyTo({
      center: [coords.lng, coords.lat],
      zoom: 14.5,
      pitch: 50,
      bearing: -15,
      speed: 1.25,
      curve: 1.4,
    });
  }, []);

  // Zoom map to fit all matching places from search query
  const handleFitAllMatches = useCallback(() => {
    if (!filteredPlaces.length) return;
    setIsSearchOpen(false);

    if (filteredPlaces.length === 1) {
      handleFlyToPlace(filteredPlaces[0]);
      return;
    }

    setSelectedSlug(undefined);
    setActivePreset(null);
    if (fallbackMapRef.current) {
      fallbackMapRef.current.fitBounds(filteredPlaces.map(({ latitude, longitude }) => [latitude, longitude]), { padding: [45, 65], maxZoom: 13 });
      return;
    }

    const bounds = new mapboxgl.LngLatBounds();
    filteredPlaces.forEach((p) => bounds.extend([p.longitude, p.latitude]));
    mapRef.current?.fitBounds(bounds, {
      padding: { top: 100, bottom: 120, left: 60, right: 60 },
      maxZoom: 13,
      duration: 1200,
    });
  }, [filteredPlaces, handleFlyToPlace]);

  // Click outside listener to dismiss search dropdown
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setIsSearchOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (mapStatus === 'loading' || e.defaultPrevented || e.isComposing) return;
      const target = e.target;
      const typing = target instanceof Element && target.closest('input, textarea, select, [contenteditable="true"]');
      if (
        (e.key === 'k' && (e.metaKey || e.ctrlKey)) ||
        (e.key === '/' && !typing)
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
        setIsSearchOpen(true);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mapStatus]);

  function handleSearchKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape') {
      setIsSearchOpen(false);
      return;
    }
    if (!isSearchOpen) return;

    const results = searchQuery.trim() ? filteredPlaces : topRatedPlaces;
    if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && results.length) {
      event.preventDefault();
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      const index = (highlightedIndex + results.length + direction) % results.length;
      setHighlightedIndex(index);
      searchContainerRef.current?.querySelector(`[data-result-index="${index}"]`)?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (detectedCoords) handleFlyToCoords(detectedCoords);
      else if (results[highlightedIndex]) handleFlyToPlace(results[highlightedIndex]);
    }
  }

  // Initialize Mapbox map
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || !mapboxToken || usingFallback) return;

    const map = createMapboxMap({
      accessToken: mapboxToken,
      container,
      style: MAP_LAYERS[requestedLayer.current].style,
      center: NEPAL_CENTER,
      zoom: MAP_CONFIG.defaultZoom,
      minZoom: MAP_CONFIG.minZoom,
      maxZoom: MAP_CONFIG.maxZoom,
      maxBounds: NEPAL_BOUNDS,
      pitch: MAP_CONFIG.camera.pitch,
      bearing: MAP_CONFIG.camera.bearing,
      attributionControl: false,
    });
    if (!map) {
      const frame = window.requestAnimationFrame(() => setMapStatus('fallback'));
      return () => window.cancelAnimationFrame(frame);
    }
    mapRef.current = map;

    map.addControl(
      new mapboxgl.NavigationControl({ showCompass: true, visualizePitch: true }),
      { position: 'top-right', offset: { y: 64 } }
    );
    map.addControl(new mapboxgl.AttributionControl({ compact: true }), 'bottom-right');

    const stopWatching = watchMapLoad(map, setMapStatus);
    const stopLayers = bindLayers(map);

    // Close preview card and search dropdown when clicking map canvas
    map.on('click', (e) => {
      const target = e.originalEvent.target as HTMLElement | null;
      if (target && !target.closest('.custom-marker-node')) {
        handleSelectPlace(null);
        setIsSearchOpen(false);
      }
    });

    map.on('movestart', (event) => {
      if (event.originalEvent instanceof Event) setActivePreset(null);
    });

    return () => {
      stopWatching();
      stopLayers();
      userLocationMarker.current?.remove();
      userLocationMarker.current = null;
      map.remove();
      container.replaceChildren();
      mapRef.current = null;
    };
  }, [handleSelectPlace, bindLayers, mapboxToken, requestedLayer, usingFallback]);

  useEffect(() => {
    const map = mapRef.current;
    if (mapStatus !== 'ready' || !map) return;

    const markers = new Map<string, mapboxgl.Marker>();
    for (const place of places) {
      const markerButton = document.createElement('button');
      markerButton.type = 'button';
      markerButton.className = 'custom-marker-node explore-map-marker';
      markerButton.dataset.pending = String(place.status === 'PENDING');
      const pendingLabel = place.status === 'PENDING' ? ', in review' : '';
      markerButton.setAttribute('aria-label', `${place.name}, hidden score ${place.hidden_score.toFixed(1)}${pendingLabel}`);
      markerButton.setAttribute('role', 'button');
      markerButton.addEventListener('click', (event) => {
        event.stopPropagation();
        handleSelectPlace(place);
      });

      const marker = new mapboxgl.Marker({ element: markerButton, anchor: 'bottom', occludedOpacity: 1 })
        .setLngLat([place.longitude, place.latitude])
        .addTo(map);
      markers.set(place.slug, marker);
    }
    markersRef.current = markers;

    const target = places.find((place) => place.slug === initialSelectedSlug);
    if (target) {
      map.easeTo({
        center: [target.longitude, target.latitude],
        offset: previewOffset(map),
        zoom: 14,
        pitch: 45,
        duration: 0,
      });
    } else if (places.length > 0) {
      const bounds = new mapboxgl.LngLatBounds();
      places.forEach((place) => bounds.extend([place.longitude, place.latitude]));
      map.fitBounds(bounds, { padding: 64, maxZoom: 12, duration: 0 });
    }

    return () => {
      markers.forEach((marker) => marker.remove());
      markers.clear();
    };
  }, [places, handleSelectPlace, initialSelectedSlug, mapStatus]);

  useEffect(() => {
    for (const [slug, marker] of markersRef.current) {
      const element = marker.getElement();
      element.setAttribute('aria-pressed', String(slug === selectedSlug));
      if (slug === selectedSlug) element.setAttribute('aria-controls', previewId);
      else element.removeAttribute('aria-controls');
    }
  }, [mapStatus, places, previewId, selectedSlug]);

  // "Near Me" GPS Action
  const handleFindNearMe = () => {
    if (!mapRef.current && !fallbackMapRef.current) return;
    if (!navigator.geolocation) {
      setLocationMessage('Location is unavailable in this browser.');
      return;
    }
    setLocationMessage('');
    setIsLocating(true);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        const { longitude, latitude } = pos.coords;

        if (!isWithinNepal(longitude, latitude)) {
          setLocationMessage('Your current location appears to be outside Nepal.');
          return;
        }

        setIsSearchOpen(false);
        setActivePreset(null);
        setSelectedSlug(undefined);
        if (fallbackMapRef.current) {
          setFallbackPosition({ lat: latitude, lng: longitude });
          fallbackMapRef.current.setView([latitude, longitude], 13);
          return;
        }
        const map = mapRef.current;
        if (!map) return;
        if (!userLocationMarker.current) {
          const element = document.createElement('div');
          element.className = 'explore-user-location';
          element.setAttribute('role', 'img');
          element.setAttribute('aria-label', 'Your current location');
          userLocationMarker.current = new mapboxgl.Marker({ element, anchor: 'center', occludedOpacity: 1 });
        }
        userLocationMarker.current.setLngLat([longitude, latitude]).addTo(map);
        map.flyTo({
          center: [longitude, latitude],
          zoom: 13,
          speed: MAP_CONFIG.animation.flyToSpeed,
        });
      },
      (err) => {
        setIsLocating(false);
        setLocationMessage(err.code === err.PERMISSION_DENIED
          ? 'Allow location access in your browser to use Near Me.'
          : 'Your location could not be found. Try again.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  // Camera Presets Controller
  const handleCameraPreset = (presetKey: 'overview' | 'cinematic' | 'mountain') => {
    const map = mapRef.current;
    if (!map) return;
    setSelectedSlug(undefined);
    setIsSearchOpen(false);
    setLocationMessage('');
    setActivePreset(presetKey);
    const preset = CAMERA_PRESETS[presetKey];

    map.flyTo({
      ...preset,
      duration: 500,
      essential: false,
    });
  };

  const initialFallbackPlace = usingFallback ? places.find(({ slug }) => slug === initialSelectedSlug) : undefined;

  return (
    <div data-map-status={mapStatus} className={`explore-map relative flex flex-col overflow-hidden rounded-xl border border-border bg-muted/20 ${className}`}>
      {/* ── Floating Map Top Controls Overlay (Z-Index 30) ────────────────── */}
      <div className="map-interaction pointer-events-none absolute inset-x-0 top-2 z-30 px-2 sm:top-3 sm:px-4">
        {/* Row 1: Spacious Search Dialogue Bar + Quick Actions (Desktop & Mobile) */}
        <div className="flex items-center justify-between gap-2 sm:gap-2.5">
          {/* Left: Expansive Place Search Bar */}
          <div className="flex items-center gap-2 flex-1 max-w-full lg:max-w-3xl xl:max-w-4xl">
            {/* Search Dialogue Box */}
            <div
              ref={searchContainerRef}
              className="pointer-events-auto relative min-w-0 flex-1"
              onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setIsSearchOpen(false); }}
            >
              {/* Search Trigger Bar */}
              <div
                className={`group relative flex h-10 w-full items-center rounded-xl border bg-background/95 shadow-[0_8px_25px_rgba(0,0,0,0.10)] backdrop-blur-xl transition-colors duration-200 sm:h-11 sm:rounded-2xl dark:bg-background/90 ${
                  isSearchOpen
                    ? 'border-[#FF8500] ring-2 ring-[#FF8500]/25'
                    : 'border-border/80 hover:border-border'
                }`}
              >
                <div className="pl-3.5 pr-1.5 text-muted-foreground group-focus-within:text-[#FF8500] transition-colors">
                  <Search className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                </div>

                <input
                  ref={searchInputRef}
                  type="text"
                  aria-label="Search the map"
                  aria-controls={isSearchOpen ? searchPanelId : undefined}
                  autoComplete="off"
                  enterKeyHint="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setHighlightedIndex(0);
                    if (!isSearchOpen) setIsSearchOpen(true);
                  }}
                  onFocus={() => setIsSearchOpen(true)}
                  onClick={() => setIsSearchOpen(true)}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Search gems or coordinates"
                  className="min-w-0 w-full bg-transparent pr-2 text-base sm:text-sm font-medium text-foreground placeholder:text-muted-foreground/60 focus:outline-none"
                />

                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setHighlightedIndex(0);
                      searchInputRef.current?.focus();
                    }}
                    className="mr-2.5 rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
                    aria-label="Clear map search"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <div className="mr-3 hidden sm:flex items-center gap-1">
                    <kbd className="rounded-md border border-border/70 bg-muted/70 px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground">
                      ⌘K
                    </kbd>
                  </div>
                )}
              </div>

              {/* ── Floating Search Dialogue Panel ───────────────────────────── */}
              {isSearchOpen && (
                <div id={searchPanelId} className="absolute top-full left-0 -right-12 mt-2 z-50 max-h-72 overflow-auto rounded-2xl border border-border/80 bg-background/98 dark:bg-background/95 backdrop-blur-2xl shadow-[0_20px_50px_rgba(0,0,0,0.25)] motion-safe:animate-in motion-safe:fade-in-0 duration-150 sm:right-0">
                  {/* Exact GPS Coordinate Detection Highlight Card */}
                  {detectedCoords && (
                    <div className="p-3 border-b border-[#FF8500]/30 bg-[#FF8500]/10">
                      <button
                        type="button"
                        onClick={() => handleFlyToCoords(detectedCoords)}
                        className="w-full flex items-center justify-between gap-3 p-3 rounded-xl bg-background/95 hover:bg-background border border-[#FF8500]/30 transition-colors text-left group cursor-pointer shadow-xs"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                            <Crosshair className="h-4 w-4" />
                          </div>
                          <div className="truncate">
                            <div className="flex items-center gap-2">
                              <span className="text-xs sm:text-sm font-bold text-foreground">
                                Exact Coordinates Detected
                              </span>
                              <span className="rounded-md bg-[#FF8500]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#FF8500]">
                                Direct Jump
                              </span>
                            </div>
                            <p className="text-xs text-muted-foreground font-mono mt-0.5">
                              {detectedCoords.lat.toFixed(5)}° N, {detectedCoords.lng.toFixed(5)}° E
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 text-xs font-bold text-[#FF8500] shrink-0">
                          <span>Fly Here</span>
                          <ChevronRight className="h-4 w-4" />
                        </div>
                      </button>
                    </div>
                  )}

                  {/* Quick Query Pills when search input is empty */}
                  {!searchQuery.trim() ? (
                    <div className="p-3.5 space-y-3.5">
                      <p className="text-xs text-muted-foreground">{places.length} {places.length === 1 ? 'place' : 'places'} on the map</p>

                      {/* Filter chips */}
                      <div className="flex flex-wrap gap-1.5">
                        {QUICK_FILTERS.map((filter) => (
                          <button
                            key={filter.label}
                            type="button"
                            onClick={() => {
                              setSearchQuery(filter.query);
                              setHighlightedIndex(0);
                            }}
                            className="rounded-full border border-border/80 bg-muted/40 hover:bg-primary/10 hover:border-primary/40 hover:text-primary px-3 py-1 text-xs font-semibold text-foreground/80 transition-colors"
                          >
                            {filter.label}
                          </button>
                        ))}
                      </div>

                      {/* Highest Rated Highlights */}
                      {topRatedPlaces.length > 0 && (
                        <div className="space-y-1.5 pt-2 border-t border-border/60">
                          <p className="text-xs font-semibold text-muted-foreground">
                            Top-rated places
                          </p>
                          <div className="space-y-1">
                            {topRatedPlaces.map((place, idx) => (
                              <button
                                key={place.id}
                                type="button"
                                data-result-index={idx}
                                onClick={() => handleFlyToPlace(place)}
                                className={`flex w-full items-center justify-between gap-2.5 rounded-xl p-2 text-left cursor-pointer transition-colors ${
                                  highlightedIndex === idx
                                    ? 'bg-muted text-foreground'
                                    : 'hover:bg-muted/60 text-foreground/90'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-lg bg-muted border border-border/60">
                                    <PlaceThumbnail place={place} size={36} />
                                  </div>
                                  <div className="truncate">
                                    <p className="truncate text-xs font-bold">{place.name}</p>
                                    <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                                      <span>{place.district?.name}</span>
                                      {place.category && <span>· {place.category.name}</span>}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex items-center gap-1 text-[11px] font-semibold text-amber-500 shrink-0">
                                  <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                                  <span>{place.average_rating > 0 ? place.average_rating.toFixed(1) : 'New'}</span>
                                </div>
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    /* Results List when query is active */
                    <div className="max-h-[320px] flex flex-col">
                      {/* Results Header */}
                      <div className="flex items-center justify-between px-3.5 py-2 border-b border-border/60 text-[11px] font-semibold text-muted-foreground bg-muted/20">
                        <span>
                          {filteredPlaces.length === 0
                            ? 'No matches found'
                            : `Found ${filteredPlaces.length} ${
                                filteredPlaces.length === 1 ? 'gem' : 'gems'
                              }`}
                        </span>

                        {filteredPlaces.length > 1 && (
                          <button
                            type="button"
                            onClick={handleFitAllMatches}
                            className="text-[11px] font-bold text-primary hover:underline"
                          >
                            Fit all on map
                          </button>
                        )}
                      </div>

                      {filteredPlaces.length === 0 ? (
                        <div className="py-8 px-4 text-center">
                          <Compass className="h-7 w-7 text-muted-foreground/30 mx-auto mb-2" strokeWidth={1.5} />
                          <p className="text-xs font-bold text-foreground">
                            No places match &ldquo;{searchQuery}&rdquo;
                          </p>
                          <p className="text-[11px] text-muted-foreground mt-1 max-w-xs mx-auto">
                            Try searching by district name (e.g. Kaski, Mustang, Ilam) or category (e.g. Waterfall, Trail).
                          </p>
                        </div>
                      ) : (
                        <div className="overflow-y-auto divide-y divide-border/40 py-1">
                          {filteredPlaces.map((place, idx) => (
                            <button
                              key={place.id}
                              type="button"
                              data-result-index={idx}
                              onClick={() => handleFlyToPlace(place)}
                              className={`group flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left cursor-pointer transition-colors ${
                                highlightedIndex === idx
                                  ? 'bg-muted text-foreground'
                                  : 'hover:bg-muted/60 text-foreground/90'
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                {/* Thumbnail + Score */}
                                <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-muted border border-border/60">
                                  <PlaceThumbnail place={place} size={44} />
                                  <div className="absolute bottom-0.5 right-0.5 flex items-center gap-0.5 rounded-sm bg-black/80 px-1 text-[9px] font-bold text-[#FF8500]">
                                    <Gem className="h-2 w-2" />
                                    <span>{place.hidden_score.toFixed(1)}</span>
                                  </div>
                                </div>

                                {/* Place Details */}
                                <div className="truncate">
                                  <p className="truncate text-xs sm:text-sm font-bold text-foreground group-hover:text-primary transition-colors">
                                    {place.name}
                                  </p>
                                  <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground mt-0.5">
                                    <span className="flex items-center gap-1">
                                      <MapPin className="h-3 w-3 text-primary shrink-0" />
                                      <span className="font-medium text-foreground/80">{place.district?.name}</span>
                                    </span>
                                    {place.category && (
                                      <>
                                        <span>·</span>
                                        <span>{place.category.name}</span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* Fly to indicator */}
                              <div className="flex items-center gap-2 shrink-0">
                                <div className="flex items-center gap-1 text-xs font-semibold text-amber-500">
                                  <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                                  <span>{place.average_rating > 0 ? place.average_rating.toFixed(1) : 'New'}</span>
                                </div>

                                <div className="rounded-lg p-1 text-muted-foreground group-hover:text-primary group-hover:bg-primary/10 transition-colors">
                                  <ChevronRight className="h-4 w-4" />
                                </div>
                              </div>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Dialogue Footer */}
                  <div className="hidden border-t border-border/60 bg-muted/30 px-3.5 py-1.5 text-[10px] text-muted-foreground sm:block">
                    ↑↓ to navigate · Enter to go · Esc to close
                  </div>
                </div>
              )}
            </div>

          </div>

          {/* Desktop Right Controls: Near Me & Gems Count (Visible on sm+) */}
          <div className="pointer-events-auto flex items-center gap-2.5 shrink-0">
            {/* Near Me Button */}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleFindNearMe}
              disabled={isLocating}
              aria-label="Near Me"
              className="size-10 cursor-pointer rounded-xl border border-border/80 bg-background/95 text-foreground shadow-sm backdrop-blur-xl transition-colors hover:bg-background active:scale-[0.98] sm:h-11 sm:w-auto sm:rounded-2xl sm:px-3.5"
            >
              {isLocating ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#FF8500]" />
              ) : (
                <Navigation className="h-4 w-4 text-[#FF8500]" />
              )}
              <span className="hidden text-xs font-semibold sm:inline">Near Me</span>
            </Button>

            {/* Gem Count Pill */}
            <div className="hidden items-center shrink-0 h-11 px-3.5 rounded-2xl border border-border/80 bg-background/95 text-xs font-semibold text-foreground shadow-sm backdrop-blur-xl sm:flex">
              <span className="text-[#FF8500] font-bold mr-1">{places.length}</span> {places.length === 1 ? 'gem' : 'gems'}
            </div>
          </div>
        </div>
      </div>

      {/* ── Map Container ────────────────────────────────────────────────────── */}
      {usingFallback ? (
        <NepalFallbackMap mapRef={fallbackMapRef} points={places} selectedSlug={selectedSlug} onSelect={handleFallbackSelection}
          position={fallbackPosition} positionLabel="Your current location"
          center={initialFallbackPlace ? { lat: initialFallbackPlace.latitude, lng: initialFallbackPlace.longitude } : undefined} zoom={14} />
      ) : <div ref={mapContainerRef} inert={mapStatus !== 'ready'} className="h-full w-full" />}

      {mapStatus === 'loading' && (
        <div className="absolute inset-0 grid place-items-center bg-muted p-6 text-center text-sm text-muted-foreground" role="status">
          Loading interactive map…
        </div>
      )}

      {(locationMessage || (!usingFallback && layerMessage)) && (
        <div role="status" className="map-interaction absolute top-14 right-14 left-2 z-30 rounded-lg border bg-card px-3 py-2 text-sm sm:top-17 sm:right-auto sm:left-3">
          {locationMessage || layerMessage}
        </div>
      )}

      {/* ── Floating Map Tools Dock: Layers & Camera Views (Z-Index 20) ────── */}
      {!usingFallback && <div className="map-interaction pointer-events-none absolute bottom-6 left-2 right-12 z-20 flex flex-wrap items-center gap-1 sm:inset-x-4 sm:bottom-9 sm:gap-2">
        {/* Style Layer Toggle (Terrain vs Satellite) */}
        <div role="group" aria-label="Map layers" className="map-tools-group">
          <button
            type="button"
            onClick={() => selectLayer('outdoors')}
            aria-pressed={activeLayer === 'outdoors'}
            title="Topographic Terrain with 3D Elevation"
            className={`map-tool-button ${
              activeLayer === 'outdoors'
                ? 'bg-foreground text-background shadow-xs font-bold'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Layers aria-hidden="true" className="size-3.5" />
            <span>Terrain</span>
          </button>
          <button
            type="button"
            onClick={() => selectLayer('satellite')}
            aria-pressed={activeLayer === 'satellite'}
            title="Photorealistic Satellite Imagery"
            className={`map-tool-button ${
              activeLayer === 'satellite'
                ? 'bg-foreground text-background shadow-xs font-bold'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Satellite aria-hidden="true" className="size-3.5" />
            <span>Satellite</span>
          </button>
          <button
            type="button"
            onClick={() => selectLayer('dark')}
            aria-pressed={activeLayer === 'dark'}
            className={`map-tool-button ${activeLayer === 'dark' ? 'bg-foreground text-background shadow-xs font-bold' : 'text-muted-foreground hover:text-foreground'}`}
          >
            <Moon aria-hidden="true" className="size-3.5" />
            <span>Dark<span className="max-sm:sr-only"> map</span></span>
          </button>
        </div>

        {/* Camera Views (Flat / 3D Tilt / Himalayas) */}
        <div role="group" aria-label="Map camera views" className="map-tools-group">
          <button
            type="button"
            onClick={() => handleCameraPreset('overview')}
            aria-pressed={activePreset === 'overview'}
            title="Full 2D Flat Overview of Nepal"
            className={`map-tool-button ${
              activePreset === 'overview'
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Maximize2 aria-hidden="true" className="size-3.5" />
            <span>Flat</span>
          </button>

          <button
            type="button"
            onClick={() => handleCameraPreset('cinematic')}
            aria-pressed={activePreset === 'cinematic'}
            title="3D Cinematic Slanted Perspective"
            className={`map-tool-button ${
              activePreset === 'cinematic'
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Compass aria-hidden="true" className="size-3.5" />
            <span>3D Tilt</span>
          </button>

          <button
            type="button"
            onClick={() => handleCameraPreset('mountain')}
            aria-pressed={activePreset === 'mountain'}
            title="High Himalayas Dramatic View"
            className={`map-tool-button ${
              activePreset === 'mountain'
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Mountain aria-hidden="true" className="size-3.5" />
            <span>Himalayas</span>
          </button>
        </div>
      </div>}

      {/* ── Instagram / Story Style Floating Place Card ──────────────────────── */}
      {mapStatus !== 'loading' && activePlace && (
        <div id={previewId} className={`absolute inset-x-3 z-30 sm:left-auto sm:w-[380px] motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 duration-200 ease-ui-out ${usingFallback ? 'bottom-13 right-16' : 'bottom-29 sm:bottom-24 sm:right-4'}`}>
          <div className="relative grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2.5 gap-y-2 overflow-hidden rounded-2xl border border-border/80 bg-background/95 p-3 text-foreground shadow-[0_20px_40px_-15px_rgba(0,0,0,0.15)] backdrop-blur-xl sm:gap-x-3.5 sm:p-3.5">
            {/* Close Button */}
            <button
              type="button"
              aria-label="Close place preview"
              onClick={() => handleSelectPlace(null)}
              className="absolute right-1 top-1 z-10 grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            >
              <X className="h-4 w-4" />
            </button>

            {/* Thumbnail */}
            <div className="relative size-16 overflow-hidden rounded-xl bg-muted border border-border/60 sm:row-span-2 sm:size-24">
              <PlaceThumbnail place={activePlace} size={96} />
              {/* Hidden Score Badge */}
              <div className="absolute bottom-1.5 left-1.5 flex items-center gap-1 rounded-md bg-black/80 px-1.5 py-0.5 text-[10px] font-extrabold text-[#FF8500] border border-[#FF8500]/40 backdrop-blur-xs">
                <Gem className="h-2.5 w-2.5" />
                <span>{activePlace.hidden_score.toFixed(1)}</span>
              </div>
            </div>

            {/* Info */}
            <div className="min-w-0 pr-6">
              <h4 className="line-clamp-2 text-sm font-bold text-foreground tracking-tight">
                {activePlace.name}
              </h4>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                {activePlace.district && (
                  <span className="text-xs text-muted-foreground">
                    {activePlace.district.name}
                  </span>
                )}
                {activePlace.status === 'APPROVED' ? (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/10 px-1.5 py-0.5 text-[9px] font-bold text-emerald-500 border border-emerald-500/20">
                    <CheckCircle2 className="h-2.5 w-2.5" />
                    <span>Verified</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/10 px-1.5 py-0.5 text-[9px] font-bold text-amber-500 border border-amber-500/25">
                    <Clock className="h-2.5 w-2.5" />
                    <span>Pending Review</span>
                  </span>
                )}
                {activePlace.category && (
                  <span className="text-[10px] text-muted-foreground">• {activePlace.category.name}</span>
                )}
              </div>
            </div>

            <div className="col-span-2 flex flex-wrap items-center justify-between gap-1.5 border-t border-border/60 pt-2 sm:col-span-1">
              <div className="flex items-center gap-1 text-xs text-amber-500 font-semibold">
                <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                <span>{activePlace.average_rating > 0 ? activePlace.average_rating.toFixed(1) : 'New'}</span>
                <span className="text-[10px] text-muted-foreground">({activePlace.review_count})</span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <a
                  href={buildGoogleMapsDirectionsUrl(activePlace.latitude, activePlace.longitude)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-9 items-center gap-1 rounded-xl border border-border bg-card hover:border-primary px-2.5 text-[11px] font-semibold text-foreground transition-colors"
                  title="Get Directions on Google Maps"
                >
                  <GoogleMapsIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>Directions</span>
                </a>

                <Link
                  href={`/places/${activePlace.slug}`}
                  className="inline-flex min-h-9 items-center gap-1 rounded-xl bg-primary hover:bg-primary/90 px-3 text-xs font-bold text-primary-foreground active:scale-[0.98] transition-colors"
                >
                  <span>Uncover</span>
                  <ExternalLink className="h-3 w-3" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

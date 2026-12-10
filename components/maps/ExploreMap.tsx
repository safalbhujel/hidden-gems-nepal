'use client';

import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import mapboxgl from 'mapbox-gl';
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
  setupEnhancedMap,
} from '@/lib/constants/maps';
import type { PlaceMapPin } from '@/lib/types/places';
import { Button } from '@/components/ui/button';
import { CategoryIcon } from '@/components/icons/CategoryIcon';
import { GoogleMapsIcon } from '@/components/places/GoogleMapsIcon';
import { buildGoogleMapsDirectionsUrl } from '@/lib/utils/geo';
import { parseCoordinates } from '@/lib/services/geocoding';

interface ExploreMapProps {
  places: PlaceMapPin[];
  className?: string;
  initialSelectedSlug?: string;
}

const QUICK_FILTERS = [
  { label: 'Waterfalls', query: 'waterfall' },
  { label: 'Viewpoints', query: 'viewpoint' },
  { label: 'Pokhara', query: 'kaski' },
  { label: 'Mustang', query: 'mustang' },
  { label: 'Kathmandu', query: 'kathmandu' },
  { label: 'Everest Region', query: 'solukhumbu' },
];

export function ExploreMap({
  places,
  className = 'h-[620px] w-full',
  initialSelectedSlug,
}: ExploreMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<mapboxgl.Map | null>(null);
  const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
  const [mapStatus, setMapStatus] = useState<'loading' | 'ready' | 'unavailable'>(
    () => token && mapboxgl.supported() ? 'loading' : 'unavailable'
  );

  // Search dialogue state & refs
  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  const [selectedSlug, setSelectedSlug] = useState(initialSelectedSlug);
  const [isLocating, setIsLocating] = useState(false);
  const [locationMessage, setLocationMessage] = useState('');
  const [activePreset, setActivePreset] = useState<'overview' | 'cinematic' | 'mountain'>('overview');
  const [activeLayer, setActiveLayer] = useState<'outdoors' | 'satellite'>('satellite');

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
      const matchDistrict = p.district?.name.toLowerCase().includes(q);
      const matchCategory = p.category?.name.toLowerCase().includes(q);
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

      if (place && mapRef.current) {
        mapRef.current.easeTo({
          center: [place.longitude, place.latitude],
          zoom: Math.max(mapRef.current.getZoom(), 12),
          duration: MAP_CONFIG.animation.easeDuration,
        });
      }
    },
    []
  );

  // Smooth cinematic flight to a selected gem
  const handleFlyToPlace = useCallback(
    (place: PlaceMapPin) => {
      setIsSearchOpen(false);
      setSearchQuery(place.name);
      setSelectedSlug(place.slug);

      mapRef.current?.flyTo({
        center: [place.longitude, place.latitude],
        zoom: 14.5,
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
    setSearchQuery(`${coords.lat.toFixed(5)}° N, ${coords.lng.toFixed(5)}° E`);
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
    if (!mapRef.current || filteredPlaces.length === 0) return;
    setIsSearchOpen(false);

    if (filteredPlaces.length === 1) {
      handleFlyToPlace(filteredPlaces[0]);
      return;
    }

    const bounds = new mapboxgl.LngLatBounds();
    filteredPlaces.forEach((p) => bounds.extend([p.longitude, p.latitude]));
    mapRef.current.fitBounds(bounds, {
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

  // Keyboard shortcut listener (Cmd+K / Ctrl+K / '/' to focus search, arrows to navigate)
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      // Focus search shortcut
      if (
        (e.key === 'k' && (e.metaKey || e.ctrlKey)) ||
        (e.key === '/' && document.activeElement?.tagName !== 'INPUT')
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
        setIsSearchOpen(true);
        return;
      }

      if (!isSearchOpen) return;

      // Escape to close
      if (e.key === 'Escape') {
        setIsSearchOpen(false);
        searchInputRef.current?.blur();
        return;
      }

      const currentList = searchQuery.trim() ? filteredPlaces : topRatedPlaces;

      // Arrow navigation
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setHighlightedIndex((prev) => (prev + 1) % Math.max(1, currentList.length));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setHighlightedIndex((prev) =>
          prev <= 0 ? currentList.length - 1 : prev - 1
        );
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (detectedCoords) {
          handleFlyToCoords(detectedCoords);
          return;
        }
        if (currentList[highlightedIndex]) {
          handleFlyToPlace(currentList[highlightedIndex]);
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    isSearchOpen,
    searchQuery,
    filteredPlaces,
    topRatedPlaces,
    highlightedIndex,
    handleFlyToPlace,
    detectedCoords,
    handleFlyToCoords,
  ]);

  // Initialize Mapbox map
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || !token || !mapboxgl.supported()) return;

    const map = new mapboxgl.Map({
      accessToken: token,
      container,
      style: MAP_CONFIG.satelliteStyle,
      center: NEPAL_CENTER,
      zoom: MAP_CONFIG.defaultZoom,
      minZoom: MAP_CONFIG.minZoom,
      maxZoom: MAP_CONFIG.maxZoom,
      maxBounds: NEPAL_BOUNDS,
      pitch: MAP_CONFIG.camera.pitch,
      bearing: MAP_CONFIG.camera.bearing,
      cooperativeGestures: true,
      attributionControl: false,
    });

    map.addControl(
      new mapboxgl.NavigationControl({ showCompass: true, visualizePitch: true }),
      'top-right'
    );
    map.addControl(new mapboxgl.AttributionControl({ compact: true }), 'bottom-right');

    map.on('style.load', () => {
      setupEnhancedMap(map);
    });

    const loadTimeout = window.setTimeout(() => setMapStatus('unavailable'), 15000);
    map.once('load', () => {
      window.clearTimeout(loadTimeout);
      mapRef.current = map;
      setMapStatus('ready');
    });
    map.on('error', ({ error }) => {
      if (!mapRef.current && 'status' in error && (error.status === 401 || error.status === 403)) {
        setMapStatus('unavailable');
      }
    });

    // Close preview card and search dropdown when clicking map canvas
    map.on('click', (e) => {
      const target = e.originalEvent.target as HTMLElement | null;
      if (target && !target.closest('.custom-marker-node')) {
        handleSelectPlace(null);
        setIsSearchOpen(false);
      }
    });

    return () => {
      window.clearTimeout(loadTimeout);
      map.remove();
      container.replaceChildren();
      mapRef.current = null;
    };
  }, [handleSelectPlace, token]);

  useEffect(() => {
    const map = mapRef.current;
    if (mapStatus !== 'ready' || !map) return;

    const markers = places.map((place) => {
      const markerButton = document.createElement('button');
      markerButton.type = 'button';
      markerButton.className = 'custom-marker-node explore-map-marker';
      markerButton.dataset.pending = String(place.status === 'PENDING');
      markerButton.textContent = place.hidden_score.toFixed(1);
      markerButton.setAttribute('aria-label', place.name + ', hidden score ' + markerButton.textContent);
      markerButton.setAttribute('role', 'button');
      markerButton.addEventListener('click', (event) => {
        event.stopPropagation();
        handleSelectPlace(place);
      });

      return new mapboxgl.Marker({ element: markerButton, anchor: 'bottom' })
        .setLngLat([place.longitude, place.latitude])
        .addTo(map);
    });

    const target = places.find((place) => place.slug === initialSelectedSlug);
    if (target) {
      map.jumpTo({ center: [target.longitude, target.latitude], zoom: 14, pitch: 45 });
    } else if (places.length > 0) {
      const bounds = new mapboxgl.LngLatBounds();
      places.forEach((place) => bounds.extend([place.longitude, place.latitude]));
      map.fitBounds(bounds, { padding: 64, maxZoom: 12, duration: 0 });
    }

    return () => markers.forEach((marker) => marker.remove());
  }, [places, handleSelectPlace, initialSelectedSlug, mapStatus]);


  // "Near Me" GPS Action
  const handleFindNearMe = () => {
    if (!mapRef.current) return;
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

        mapRef.current?.flyTo({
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
    if (!mapRef.current) return;
    setActivePreset(presetKey);
    const preset = CAMERA_PRESETS[presetKey];

    mapRef.current.flyTo({
      center: preset.center,
      zoom: preset.zoom,
      pitch: preset.pitch,
      bearing: preset.bearing,
      speed: MAP_CONFIG.animation.flyToSpeed,
    });
  };

  // Layer Style Switcher
  const handleToggleLayer = (layer: 'outdoors' | 'satellite') => {
    if (!mapRef.current || layer === activeLayer) return;
    setActiveLayer(layer);
    const styleUrl = layer === 'satellite' ? MAP_CONFIG.satelliteStyle : MAP_CONFIG.outdoorsStyle;
    mapRef.current.setStyle(styleUrl);
  };

  return (
    <div data-map-status={mapStatus} className={`relative flex flex-col overflow-hidden rounded-xl border border-border bg-muted/20 ${className}`}>
      {/* ── Floating Map Top Controls Overlay (Z-Index 30) ────────────────── */}
      <div className="map-interaction pointer-events-none absolute inset-x-0 top-3 z-30 px-3 sm:px-4">
        {/* Row 1: Spacious Search Dialogue Bar + Quick Actions (Desktop & Mobile) */}
        <div className="flex items-center justify-between gap-2.5">
          {/* Left: Expansive Place Search Bar */}
          <div className="flex items-center gap-2 flex-1 max-w-full lg:max-w-3xl xl:max-w-4xl">
            {/* Search Dialogue Box */}
            <div ref={searchContainerRef} className="pointer-events-auto relative flex-1">
              {/* Search Trigger Bar */}
              <div
                className={`group relative flex items-center h-11 w-full rounded-2xl border transition-colors duration-200 bg-background/95 dark:bg-background/90 backdrop-blur-xl shadow-[0_8px_25px_rgba(0,0,0,0.10)] ${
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
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setHighlightedIndex(0);
                    if (!isSearchOpen) setIsSearchOpen(true);
                  }}
                  onFocus={() => setIsSearchOpen(true)}
                  placeholder="Search gems, districts, or vibes..."
                  className="w-full bg-transparent pr-2 text-xs sm:text-sm font-medium text-foreground placeholder:text-muted-foreground/60 focus:outline-none"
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
                    title="Clear query"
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
                <div className="absolute top-full left-0 right-0 mt-2 z-50 overflow-hidden rounded-2xl border border-border/80 bg-background/98 dark:bg-background/95 backdrop-blur-2xl shadow-[0_20px_50px_rgba(0,0,0,0.25)] animate-in fade-in-0 zoom-in-95 duration-150">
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
                      <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        <span>Local Spot</span>
                        <span className="text-[10px] font-normal lowercase">{places.length} gems mapped</span>
                      </div>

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
                          <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                            Top Rated Across Nepal
                          </p>
                          <div className="space-y-1">
                            {topRatedPlaces.map((place, idx) => (
                              <div
                                key={place.id}
                                onClick={() => handleFlyToPlace(place)}
                                className={`flex items-center justify-between gap-2.5 rounded-xl p-2 cursor-pointer transition-colors ${
                                  highlightedIndex === idx
                                    ? 'bg-muted text-foreground'
                                    : 'hover:bg-muted/60 text-foreground/90'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-lg bg-muted border border-border/60">
                                    {place.cover_image_url ? (
                                      <Image
                                        src={place.cover_image_url}
                                        alt={place.name}
                                        fill
                                        className="object-cover"
                                        sizes="36px"
                                      />
                                    ) : (
                                      <div className="flex h-full w-full items-center justify-center text-primary">
                                        <CategoryIcon slug={place.category?.slug} name={place.category?.name} className="h-4 w-4" />
                                      </div>
                                    )}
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
                              </div>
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
                            <div
                              key={place.id}
                              onClick={() => handleFlyToPlace(place)}
                              className={`group flex items-center justify-between gap-3 px-3.5 py-2.5 cursor-pointer transition-colors ${
                                highlightedIndex === idx
                                  ? 'bg-muted text-foreground'
                                  : 'hover:bg-muted/60 text-foreground/90'
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                {/* Thumbnail + Score */}
                                <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-muted border border-border/60">
                                  {place.cover_image_url ? (
                                    <Image
                                      src={place.cover_image_url}
                                      alt={place.name}
                                      fill
                                      className="object-cover"
                                      sizes="44px"
                                    />
                                  ) : (
                                    <div className="flex h-full w-full items-center justify-center text-primary">
                                      <CategoryIcon slug={place.category?.slug} name={place.category?.name} className="h-5 w-5" />
                                    </div>
                                  )}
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
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Dialogue Footer */}
                  <div className="flex items-center justify-between border-t border-border/60 bg-muted/30 px-3.5 py-1.5 text-[10px] text-muted-foreground">
                    <span className="hidden sm:inline">↑↓ to navigate · Enter to fly to · Esc to close</span>
                    <span className="sm:hidden">Tap to fly to coordinates</span>
                    <span className="font-medium text-primary">Live PostGIS</span>
                  </div>
                </div>
              )}
            </div>

          </div>

          {/* Desktop Right Controls: Near Me & Gems Count (Visible on sm+) */}
          <div className="pointer-events-auto hidden sm:flex items-center gap-2.5 shrink-0 pr-12">
            {/* Near Me Button */}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleFindNearMe}
              disabled={isLocating}
              className="h-11 px-3.5 rounded-2xl border border-border/80 bg-background/95 hover:bg-background text-foreground shadow-sm backdrop-blur-xl transition-colors active:scale-[0.98] cursor-pointer"
            >
              {isLocating ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#FF8500]" />
              ) : (
                <Navigation className="h-4 w-4 text-[#FF8500]" />
              )}
              <span className="text-xs font-semibold">Near Me</span>
            </Button>

            {/* Gem Count Pill */}
            <div className="flex items-center shrink-0 h-11 px-3.5 rounded-2xl border border-border/80 bg-background/95 text-xs font-semibold text-foreground shadow-sm backdrop-blur-xl">
              <span className="text-[#FF8500] font-bold mr-1">{places.length}</span> {places.length === 1 ? 'gem' : 'gems'}
            </div>
          </div>
        </div>
      </div>

      {/* ── Map Container ────────────────────────────────────────────────────── */}
      <div ref={mapContainerRef} inert={mapStatus !== 'ready'} className="h-full w-full" />

      {mapStatus !== 'ready' && (
        <div className="absolute inset-0 grid place-items-center bg-muted p-6 text-center text-sm text-muted-foreground" role="status">
          {mapStatus === 'loading' ? 'Loading interactive map…' : 'The map is unavailable. Switch to Grid to browse places.'}
        </div>
      )}

      {locationMessage && (
        <div role="status" className="map-interaction absolute inset-x-3 top-17 z-30 rounded-lg border bg-card px-3 py-2 text-sm sm:right-auto">
          {locationMessage}
        </div>
      )}

      {/* ── Floating Map Tools Dock: Layers & Camera Views (Z-Index 20) ────── */}
      <div className="map-interaction pointer-events-auto absolute bottom-9 left-3.5 sm:left-4 z-20 flex items-center gap-2 overflow-x-auto no-scrollbar max-w-[calc(100%-1.75rem)]">
        {/* Style Layer Toggle (Terrain vs Satellite) */}
        <div className="flex items-center h-10 rounded-2xl border border-border/80 bg-background/95 dark:bg-background/90 p-1 shadow-md backdrop-blur-xl shrink-0">
          <button
            type="button"
            onClick={() => handleToggleLayer('outdoors')}
            title="Topographic Terrain with 3D Elevation"
            className={`flex items-center gap-1.5 rounded-xl h-8 px-2.5 sm:px-3 text-xs font-semibold transition-colors cursor-pointer ${
              activeLayer === 'outdoors'
                ? 'bg-foreground text-background shadow-xs font-bold'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Terrain</span>
          </button>
          <button
            type="button"
            onClick={() => handleToggleLayer('satellite')}
            title="Photorealistic Satellite Imagery"
            className={`flex items-center gap-1.5 rounded-xl h-8 px-2.5 sm:px-3 text-xs font-semibold transition-colors cursor-pointer ${
              activeLayer === 'satellite'
                ? 'bg-foreground text-background shadow-xs font-bold'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Satellite className="h-3.5 w-3.5" />
            <span>Satellite</span>
          </button>
        </div>

        {/* Camera Views (Flat / 3D Tilt / Himalayas) */}
        <div className="flex items-center h-10 rounded-2xl border border-border/80 bg-background/95 dark:bg-background/90 p-1 shadow-md backdrop-blur-xl shrink-0">
          <button
            type="button"
            onClick={() => handleCameraPreset('overview')}
            title="Full 2D Flat Overview of Nepal"
            className={`flex items-center gap-1.5 rounded-xl h-8 px-2.5 sm:px-3 text-xs font-semibold transition-colors cursor-pointer ${
              activePreset === 'overview'
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span>Flat</span>
          </button>

          <button
            type="button"
            onClick={() => handleCameraPreset('cinematic')}
            title="3D Cinematic Slanted Perspective"
            className={`flex items-center gap-1.5 rounded-xl h-8 px-2.5 sm:px-3 text-xs font-semibold transition-colors cursor-pointer ${
              activePreset === 'cinematic'
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Compass className="h-3.5 w-3.5" />
            <span>3D Tilt</span>
          </button>

          <button
            type="button"
            onClick={() => handleCameraPreset('mountain')}
            title="High Himalayas Dramatic View"
            className={`flex items-center gap-1.5 rounded-xl h-8 px-2.5 sm:px-3 text-xs font-semibold transition-colors cursor-pointer ${
              activePreset === 'mountain'
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <Mountain className="h-3.5 w-3.5" />
            <span>Himalayas</span>
          </button>
        </div>
      </div>

      {/* ── Instagram / Story Style Floating Place Card ──────────────────────── */}
      {mapStatus === 'ready' && activePlace && (
        <div className="absolute bottom-22 left-4 right-4 z-30 sm:left-auto sm:right-4 sm:w-[380px] motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 duration-200 ease-ui-out">
          <div className="relative flex gap-3.5 overflow-hidden rounded-2xl border border-border/80 bg-background/95 p-3.5 text-foreground shadow-[0_20px_40px_-15px_rgba(0,0,0,0.15)] backdrop-blur-xl">
            {/* Close Button */}
            <button
              type="button"
              aria-label="Close place preview"
              onClick={() => handleSelectPlace(null)}
              className="absolute right-2.5 top-2.5 z-10 rounded-full bg-muted/80 p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            >
              <X className="h-4 w-4" />
            </button>

            {/* Thumbnail */}
            <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-muted border border-border/60">
              {activePlace.cover_image_url ? (
                <Image
                  src={activePlace.cover_image_url}
                  alt={activePlace.name}
                  fill
                  className="object-cover"
                  sizes="96px"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-[#FF8500]/10 text-[#FF8500]">
                  <Compass className="h-8 w-8" />
                </div>
              )}
              {/* Hidden Score Badge */}
              <div className="absolute bottom-1.5 left-1.5 flex items-center gap-1 rounded-md bg-black/80 px-1.5 py-0.5 text-[10px] font-extrabold text-[#FF8500] border border-[#FF8500]/40 backdrop-blur-xs">
                <Gem className="h-2.5 w-2.5" />
                <span>{activePlace.hidden_score.toFixed(1)}</span>
              </div>
            </div>

            {/* Info */}
            <div className="flex flex-1 flex-col justify-between overflow-hidden pr-4">
              <div>
                <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                  {activePlace.district && (
                    <span className="text-[10px] font-bold text-[#FF8500] uppercase tracking-wider">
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
                <h4 className="line-clamp-1 text-sm font-bold text-foreground tracking-tight">
                  {activePlace.name}
                </h4>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-border/60 mt-2 gap-1.5">
                <div className="flex items-center gap-1 text-xs text-amber-500 font-semibold">
                  <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                  <span>{activePlace.average_rating > 0 ? activePlace.average_rating.toFixed(1) : 'New'}</span>
                  <span className="text-[10px] text-muted-foreground">({activePlace.review_count})</span>
                </div>

                <div className="flex items-center gap-1.5">
                  <a
                    href={buildGoogleMapsDirectionsUrl(activePlace.latitude, activePlace.longitude)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-xl border border-border bg-card hover:border-primary px-2.5 py-1.5 text-[11px] font-semibold text-foreground transition-colors"
                    title="Get Directions on Google Maps"
                  >
                    <GoogleMapsIcon className="h-3.5 w-3.5 shrink-0" />
                    <span>Directions</span>
                  </a>

                  <Link
                    href={`/places/${activePlace.slug}`}
                    className="inline-flex items-center gap-1 rounded-xl bg-[#FF8500] hover:bg-[#e07500] px-3 py-1.5 text-xs font-bold text-white shadow-[0_4px_12px_rgba(255,133,0,0.3)] active:scale-[0.98] transition-colors"
                  >
                    <span>Uncover</span>
                    <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import {
  AdvancedMarker,
  APILoadingStatus,
  APIProvider,
  Map as GoogleMap,
  Pin,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
  type MapMouseEvent,
} from '@vis.gl/react-google-maps';
import { Compass, Layers, MapPin, Navigation, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { KARACHI_ZONES, type KarachiZoneConfig, type KarachiZoneId } from '../types/game';

interface LiveKarachiPlace {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
}

interface KarachiMapInnerProps {
  selectedZone: KarachiZoneConfig;
  mapType: 'hybrid' | 'roadmap';
  playerX?: number;
  playerZ?: number;
  onSelectZone: (zoneId: KarachiZoneId) => void;
  onDeployAtZone: (zoneId: KarachiZoneId, customLandmark?: string) => void;
  compact?: boolean;
}

function KarachiMapInner({
  selectedZone,
  mapType,
  playerX,
  playerZ,
  onSelectZone,
  onDeployAtZone,
  compact = false,
}: KarachiMapInnerProps) {
  const map = useMap();
  const placesLib = useMapsLibrary('places');
  const loadingStatus = useApiLoadingStatus();

  const [places, setPlaces] = useState<LiveKarachiPlace[]>([]);
  const [selectedPlace, setSelectedPlace] = useState<LiveKarachiPlace | null>(null);
  const [clickedPin, setClickedPin] = useState<{ lat: number; lng: number } | null>(null);
  const [placesError, setPlacesError] = useState<string | null>(null);
  const [loadingPlaces, setLoadingPlaces] = useState(false);

  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{ key: string; promise: Promise<LiveKarachiPlace[]> } | null>(null);

  // Project live 3D vehicle position onto the active real-world Sindh / Peshawar Google Map
  const livePlayerCoords = useMemo(() => {
    if (typeof playerX !== 'number' || typeof playerZ !== 'number') return null;
    return {
      lat: selectedZone.center.lat - (playerZ - selectedZone.spawnZ) * 0.00016,
      lng: selectedZone.center.lng + (playerX - selectedZone.spawnX) * 0.00018,
    };
  }, [
    playerX,
    playerZ,
    selectedZone.center.lat,
    selectedZone.center.lng,
    selectedZone.spawnX,
    selectedZone.spawnZ,
  ]);

  // Smoothly pan & zoom the Google Map whenever the selected sector changes
  useEffect(() => {
    if (!map) return;
    map.panTo(selectedZone.center);
    map.setZoom(selectedZone.zoom);
    setClickedPin(null);
  }, [map, selectedZone.id, selectedZone.center.lat, selectedZone.center.lng, selectedZone.zoom]);

  // Fetch live places via modern Places API (New) with strict deduplication
  useEffect(() => {
    if (!placesLib) return;
    const requestKey = `${selectedZone.id}:${selectedZone.searchQuery}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    setLoadingPlaces(true);
    setPlacesError(null);

    const runQuery = async (): Promise<LiveKarachiPlace[]> => {
      const { Place } = placesLib;
      const response = await Place.searchByText({
        textQuery: selectedZone.searchQuery,
        fields: ['id', 'displayName', 'formattedAddress', 'location'],
        locationBias: {
          center: { lat: selectedZone.center.lat, lng: selectedZone.center.lng },
          radius: selectedZone.id === 'whole_karachi' ? 14000 : 4000,
        },
        maxResultCount: 6,
      });

      const list: LiveKarachiPlace[] = [];
      for (const p of response.places ?? []) {
        const loc = p.location;
        if (!loc) continue;
        list.push({
          id: p.id || `${loc.lat()},${loc.lng()}`,
          name: p.displayName || 'Sindh / Peshawar Landmark',
          address: p.formattedAddress || selectedZone.name,
          lat: loc.lat(),
          lng: loc.lng(),
        });
      }
      return list;
    };

    let activePromise: Promise<LiveKarachiPlace[]>;
    if (inFlightRef.current && inFlightRef.current.key === requestKey) {
      activePromise = inFlightRef.current.promise;
    } else {
      activePromise = runQuery();
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    activePromise
      .then((list) => {
        if (cancelled) return;
        lastFetchedKeyRef.current = requestKey;
        setPlaces(list);
        setSelectedPlace(list[0] ?? null);
        setLoadingPlaces(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        lastFetchedKeyRef.current = requestKey;
        const msg = err instanceof Error ? err.message : String(err ?? '');
        if (/429|RESOURCE_EXHAUSTED|OVER_QUERY_LIMIT|QUOTA/i.test(msg)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setPlacesError('Live landmarks temporarily unavailable — sector deploy still active.');
        setLoadingPlaces(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    placesLib,
    selectedZone.id,
    selectedZone.name,
    selectedZone.searchQuery,
    selectedZone.center.lat,
    selectedZone.center.lng,
  ]);

  // Clicking anywhere on Google Maps drops a custom pin and auto-selects the nearest Karachi / Peshawar zone
  const handleMapClick = (e: MapMouseEvent) => {
    const latLng = e.detail.latLng;
    if (!latLng) return;
    setClickedPin({ lat: latLng.lat, lng: latLng.lng });

    let nearest = selectedZone;
    let bestD = Infinity;
    for (const z of KARACHI_ZONES) {
      if (z.id === 'whole_karachi') continue;
      const d = Math.hypot(latLng.lat - z.center.lat, latLng.lng - z.center.lng);
      if (d < bestD) {
        bestD = d;
        nearest = z;
      }
    }
    setSelectedPlace({
      id: `custom-${latLng.lat.toFixed(4)}-${latLng.lng.toFixed(4)}`,
      name: `Custom Drop · ${nearest.shortName}`,
      address: `${latLng.lat.toFixed(4)}°N, ${latLng.lng.toFixed(4)}°E`,
      lat: latLng.lat,
      lng: latLng.lng,
    });
    if (nearest.id !== selectedZone.id) {
      onSelectZone(nearest.id);
    }
  };

  const apiFailed =
    loadingStatus === APILoadingStatus.FAILED || loadingStatus === APILoadingStatus.AUTH_FAILURE;

  return (
    <div className="flex flex-col gap-2.5">
      <div
        className={`relative w-full overflow-hidden rounded-xl border border-white/15 bg-[#090d16] ${
          compact ? 'h-52 sm:h-60' : 'h-72 sm:h-96'
        }`}
      >
        {apiFailed ? (
          <div className="flex h-full w-full flex-col items-center justify-center p-4 text-center text-xs text-slate-300">
            <Compass className="mb-2 h-6 w-6 text-amber-400" />
            <p className="font-semibold text-white">Google Maps preview unavailable right now.</p>
            <p className="mt-1 text-slate-400">
              Select any Sindh or Peshawar sector above to deploy straight into that 3D district.
            </p>
            <button
              type="button"
              onClick={() => onDeployAtZone(selectedZone.id, selectedZone.shortName)}
              className="mt-3 flex min-h-[36px] items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-emerald-500"
            >
              <Navigation className="h-3.5 w-3.5" />
              Deploy to {selectedZone.shortName}
            </button>
          </div>
        ) : (
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={selectedZone.center}
            defaultZoom={selectedZone.zoom}
            mapTypeId={mapType}
            gestureHandling="greedy"
            disableDefaultUI
            zoomControl
            onClick={handleMapClick}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            style={{ width: '100%', height: '100%' }}
          >
            {/* Interactive Sindh & Peshawar sector pins */}
            {KARACHI_ZONES.filter((z) => z.id !== 'whole_karachi').map((zone) => {
              const isSelected = selectedZone.id === zone.id;
              return (
                <AdvancedMarker
                  key={zone.id}
                  position={zone.center}
                  title={zone.name}
                  onClick={() => onSelectZone(zone.id)}
                >
                  <Pin
                    background={isSelected ? '#fbbf24' : zone.accent}
                    borderColor="#090d16"
                    glyphColor="#ffffff"
                    scale={isSelected ? 1.25 : 0.95}
                  />
                </AdvancedMarker>
              );
            })}

            {/* Live Google Places API (New) landmark pins */}
            {places.map((pl) => (
              <AdvancedMarker
                key={pl.id}
                position={{ lat: pl.lat, lng: pl.lng }}
                title={pl.name}
                onClick={() => setSelectedPlace(pl)}
              >
                <Pin
                  background={selectedPlace?.id === pl.id ? '#10b981' : '#f59e0b'}
                  borderColor="#0b0f19"
                  glyphColor="#0b0f19"
                  scale={selectedPlace?.id === pl.id ? 1.1 : 0.8}
                />
              </AdvancedMarker>
            ))}

            {/* Custom clicked drop pin */}
            {clickedPin && (
              <AdvancedMarker position={clickedPin} title="Selected Drop Point">
                <Pin background="#ec4899" borderColor="#ffffff" glyphColor="#ffffff" scale={1.15} />
              </AdvancedMarker>
            )}

            {/* Player live 3D GPS position synced onto the real Google Map */}
            {livePlayerCoords && (
              <AdvancedMarker position={livePlayerCoords} title="Your Live 3D Vehicle Position">
                <div className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-sky-500 text-[10px] font-bold text-white shadow-lg">
                  YOU
                </div>
              </AdvancedMarker>
            )}
          </GoogleMap>
        )}

        {/* Always-available quick-deploy action bar synced with selected zone or live place */}
        {!apiFailed && (
          <div className="absolute bottom-2.5 left-2.5 right-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/15 bg-[#0b0f19]/95 px-3 py-2 text-xs">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 font-semibold text-white">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                <span className="truncate">
                  {selectedPlace ? selectedPlace.name : selectedZone.name}
                </span>
              </div>
              <p className="truncate text-[11px] text-slate-400">
                {selectedPlace
                  ? selectedPlace.address
                  : 'Click anywhere on Google Maps or press Deploy to drive here in 3D'}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onDeployAtZone(selectedZone.id, selectedPlace?.name || selectedZone.shortName)
              }
              className="flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500 whitespace-nowrap"
            >
              <Navigation className="h-3.5 w-3.5" />
              Deploy Here
            </button>
          </div>
        )}
      </div>

      {/* Live status row */}
      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
        <span>
          {loadingPlaces
            ? 'Loading live places from Google Maps...'
            : placesError
              ? placesError
              : places.length > 0
                ? `${places.length} live landmarks loaded · Click map or pin to deploy`
                : 'Click a sector or anywhere on Google Maps to drop into 3D'}
        </span>
        <span className="font-mono-num text-emerald-400">
          {selectedZone.center.lat.toFixed(4)}°N, {selectedZone.center.lng.toFixed(4)}°E
        </span>
      </div>
    </div>
  );
}

interface KarachiGoogleMapProps {
  selectedZoneId: KarachiZoneId;
  playerX?: number;
  playerZ?: number;
  onSelectZone: (zoneId: KarachiZoneId) => void;
  onDeployAtZone: (zoneId: KarachiZoneId, customLandmark?: string) => void;
  compact?: boolean;
  onClose?: () => void;
}

export function KarachiGoogleMap({
  selectedZoneId,
  playerX,
  playerZ,
  onSelectZone,
  onDeployAtZone,
  compact = false,
  onClose,
}: KarachiGoogleMapProps) {
  const [mapType, setMapType] = useState<'hybrid' | 'roadmap'>('hybrid');
  const buildKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
  const [apiKey, setApiKey] = useState<string>(buildKey);
  const [resolvingKey, setResolvingKey] = useState<boolean>(!buildKey);

  // Runtime fallback: fetch provisioned browser key from server if injected at Cloud Run runtime
  useEffect(() => {
    if (buildKey) return;
    let active = true;
    fetch('/api/maps-config')
      .then((r) => (r.ok ? r.json() : { apiKey: '' }))
      .then((data: { apiKey?: string }) => {
        if (!active) return;
        if (data.apiKey) setApiKey(data.apiKey);
        setResolvingKey(false);
      })
      .catch(() => {
        if (active) setResolvingKey(false);
      });
    return () => {
      active = false;
    };
  }, [buildKey]);

  const selectedZone =
    KARACHI_ZONES.find((z) => z.id === selectedZoneId) ?? KARACHI_ZONES[0];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-bold tracking-wide text-amber-300 sm:text-base">
            SINDH &amp; PESHAWAR LIVE GOOGLE MAPS / EARTH SELECTOR
          </h3>
          <p className="text-[11px] text-slate-400">
            Select Whole Karachi or tap any sector or point on Google Maps to deploy straight into
            the 3D streets.
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMapType((m) => (m === 'hybrid' ? 'roadmap' : 'hybrid'))}
            className="flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#141a2b] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-[#1f2942] whitespace-nowrap"
          >
            <Layers className="h-3.5 w-3.5 text-sky-400" />
            {mapType === 'hybrid' ? 'Earth Satellite' : 'Street Map'}
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Karachi Map"
              className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-white/15 bg-[#141a2b] text-slate-300 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Zone selector strip: Whole Karachi + Sindh & Peshawar districts */}
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {KARACHI_ZONES.map((zone) => {
          const active = zone.id === selectedZone.id;
          return (
            <button
              key={zone.id}
              type="button"
              onClick={() => onSelectZone(zone.id)}
              className={`min-h-[36px] rounded-lg border px-2.5 py-1.5 text-left text-xs font-semibold transition-colors ${
                active
                  ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                  : 'border-white/10 bg-[#141928] text-slate-300 hover:border-white/25 hover:text-white'
              }`}
            >
              <span className="block truncate">{zone.shortName}</span>
            </button>
          );
        })}
      </div>

      {resolvingKey ? (
        <div className="flex h-48 items-center justify-center rounded-xl border border-white/10 bg-[#090d16] text-xs text-slate-400">
          Connecting to Google Maps...
        </div>
      ) : apiKey ? (
        <APIProvider
          apiKey={apiKey}
          language="en"
          region="PK"
          libraries={['marker', 'places']}
        >
          <KarachiMapInner
            selectedZone={selectedZone}
            mapType={mapType}
            playerX={playerX}
            playerZ={playerZ}
            onSelectZone={onSelectZone}
            onDeployAtZone={onDeployAtZone}
            compact={compact}
          />
        </APIProvider>
      ) : (
        <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-amber-500/30 bg-[#141928] p-4 text-xs text-slate-300 sm:flex-row sm:items-center">
          <div>
            <p className="font-semibold text-amber-200">
              Google Maps API key not yet active in this environment.
            </p>
            <p className="mt-1 text-slate-400">
              Connect your Google Cloud project in AI Studio&apos;s Google Maps Settings for full
              live satellite tiles—or deploy directly into any 3D sector now.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onDeployAtZone(selectedZone.id, selectedZone.shortName)}
            className="flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-emerald-500 whitespace-nowrap"
          >
            <Navigation className="h-3.5 w-3.5" />
            Deploy to {selectedZone.shortName}
          </button>
        </div>
      )}
    </div>
  );
}

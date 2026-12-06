import { useCallback, useState } from 'react';
import {
  AdvancedMarker,
  Map as GoogleMap,
  MapMouseEvent,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { LocateFixed, MapPin, Search } from 'lucide-react';
import { useAutocompleteSuggestions } from '../../hooks/useAutocompleteSuggestions';

interface AddressPickerMapProps {
  initialLat?: number;
  initialLng?: number;
  initialAddress?: string;
  onLocationSelected: (loc: {
    formattedAddress: string;
    lat: number;
    lng: number;
    placeId?: string;
  }) => void;
}

const DEFAULT_CENTER = { lat: 23.7604, lng: 88.9476 };

export function AddressPickerMap({
  initialLat,
  initialLng,
  initialAddress,
  onLocationSelected,
}: AddressPickerMapProps) {
  const placesLib = useMapsLibrary('places');
  const [searchText, setSearchText] = useState(initialAddress ?? '');
  const [pin, setPin] = useState<google.maps.LatLngLiteral>({
    lat: initialLat ?? DEFAULT_CENTER.lat,
    lng: initialLng ?? DEFAULT_CENTER.lng,
  });
  const [center, setCenter] = useState<google.maps.LatLngLiteral>({
    lat: initialLat ?? DEFAULT_CENTER.lat,
    lng: initialLng ?? DEFAULT_CENTER.lng,
  });
  const [locating, setLocating] = useState(false);

  const { suggestions, isLoading, error, retry, resetSession } =
    useAutocompleteSuggestions(searchText);

  const handleSelectSuggestion = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;
      const place = suggestion.placePrediction.toPlace();
      try {
        await place.fetchFields({
          fields: ['location', 'formattedAddress', 'displayName', 'id'],
        });
        if (place.location) {
          const nextPin = {
            lat: place.location.lat(),
            lng: place.location.lng(),
          };
          const addr =
            place.formattedAddress ||
            place.displayName ||
            suggestion.placePrediction.text.text;
          setPin(nextPin);
          setCenter(nextPin);
          setSearchText(addr);
          onLocationSelected({
            formattedAddress: addr,
            lat: nextPin.lat,
            lng: nextPin.lng,
            placeId: place.id,
          });
        }
        resetSession();
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        console.error('Place detail fetch failed:', err);
      }
    },
    [placesLib, onLocationSelected, resetSession]
  );

  const handleMapClick = useCallback(
    (e: MapMouseEvent) => {
      if (!e.detail.latLng) return;
      const next = { lat: e.detail.latLng.lat, lng: e.detail.latLng.lng };
      setPin(next);
      const fallbackLabel =
        searchText.trim().length >= 3
          ? searchText.trim()
          : `Pinned location (${next.lat.toFixed(5)}, ${next.lng.toFixed(5)})`;
      onLocationSelected({
        formattedAddress: fallbackLabel,
        lat: next.lat,
        lng: next.lng,
      });
    },
    [onLocationSelected, searchText]
  );

  const handleUseCurrentLocation = useCallback(() => {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setPin(next);
        setCenter(next);
        const label = `GPS Location (${next.lat.toFixed(5)}, ${next.lng.toFixed(5)})`;
        setSearchText(label);
        onLocationSelected({
          formattedAddress: label,
          lat: next.lat,
          lng: next.lng,
        });
        setLocating(false);
      },
      () => {
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }, [onLocationSelected]);

  return (
    <div className="space-y-3">
      <div className="relative">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search street address or landmark..."
              className="w-full min-h-[44px] pl-10 pr-4 bg-white border border-[#F0DCDC] rounded-xl text-sm text-[#171717] placeholder:text-[#777777] focus:outline-none focus:ring-2 focus:ring-[#E9232E]/25 focus:border-[#E9232E]"
            />
          </div>
          <button
            type="button"
            onClick={handleUseCurrentLocation}
            disabled={locating}
            className="min-h-[44px] px-3.5 inline-flex items-center gap-1.5 bg-[#FFF8F8] border border-[#F0DCDC] hover:bg-[#F0DCDC]/40 text-[#171717] rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-60"
          >
            <LocateFixed className="w-4 h-4 text-[#E9232E]" />
            {locating ? 'Locating...' : 'Current Location'}
          </button>
        </div>

        {isLoading && (
          <p className="mt-1.5 text-xs text-slate-500">Searching addresses...</p>
        )}
        {error && (
          <div className="mt-1.5 text-xs text-red-600 flex items-center gap-2">
            <span>Address lookup unavailable.</span>
            <button type="button" onClick={retry} className="underline font-medium cursor-pointer">
              Retry
            </button>
          </div>
        )}
        {suggestions.length > 0 && (
          <ul className="absolute z-30 left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-lg max-h-56 overflow-y-auto divide-y divide-slate-100">
            {suggestions.map((s) => {
              const pred = s.placePrediction;
              if (!pred) return null;
              return (
                <li key={pred.placeId || pred.text.text}>
                  <button
                    type="button"
                    onClick={() => void handleSelectSuggestion(s)}
                    className="w-full text-left px-3.5 py-2.5 text-sm text-slate-800 hover:bg-orange-50 flex items-start gap-2.5 transition-colors cursor-pointer"
                  >
                    <MapPin className="w-4 h-4 text-orange-600 mt-0.5 shrink-0" />
                    <span className="leading-snug">{pred.text.text}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="h-60 w-full rounded-2xl overflow-hidden border border-[#F0DCDC] bg-[#FFF8F8] relative">
        <GoogleMap
          mapId="DEMO_MAP_ID"
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          center={center}
          defaultZoom={14}
          gestureHandling="greedy"
          disableDefaultUI
          onCameraChanged={(ev) => setCenter(ev.detail.center)}
          onClick={handleMapClick}
          className="w-full h-full"
        >
          <AdvancedMarker position={pin} title="Delivery Dropoff Pin">
            <div className="w-9 h-9 rounded-full bg-[#E9232E] text-white shadow-md border-2 border-white flex items-center justify-center">
              <MapPin className="w-4 h-4" />
            </div>
          </AdvancedMarker>
        </GoogleMap>
      </div>
      <p className="text-xs text-slate-500">
        Tap anywhere on the map or search above to refine your exact dropoff pin.
      </p>
    </div>
  );
}

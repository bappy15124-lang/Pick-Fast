import { useMemo, useState } from 'react';
import { AdvancedMarker, Map as GoogleMap } from '@vis.gl/react-google-maps';
import { Bike, Home, Store } from 'lucide-react';
import { RouteRenderer } from './RouteRenderer';

interface LiveTrackingMapProps {
  restaurant: { lat: number; lng: number; name: string };
  dropoff: { lat: number; lng: number; address: string };
  riderLocation?: { lat: number; lng: number; etaMinutes?: number } | null;
  heightClass?: string;
}

export function LiveTrackingMap({
  restaurant,
  dropoff,
  riderLocation,
  heightClass = 'h-72 sm:h-80',
}: LiveTrackingMapProps) {
  const [routeSummary, setRouteSummary] = useState<{
    distanceText: string;
    durationText: string;
  } | null>(null);

  const routeOrigin = useMemo(
    () =>
      riderLocation
        ? { lat: riderLocation.lat, lng: riderLocation.lng }
        : { lat: restaurant.lat, lng: restaurant.lng },
    [riderLocation, restaurant.lat, restaurant.lng]
  );

  const routeDestination = useMemo(
    () => ({ lat: dropoff.lat, lng: dropoff.lng }),
    [dropoff.lat, dropoff.lng]
  );

  const center = useMemo(
    () =>
      riderLocation ?? {
        lat: (restaurant.lat + dropoff.lat) / 2,
        lng: (restaurant.lng + dropoff.lng) / 2,
      },
    [riderLocation, restaurant.lat, restaurant.lng, dropoff.lat, dropoff.lng]
  );

  return (
    <div className="space-y-2.5">
      <div className={`${heightClass} w-full rounded-2xl overflow-hidden border border-[#F0DCDC] bg-[#FFF8F8] relative`}>
        <GoogleMap
          mapId="DEMO_MAP_ID"
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          defaultCenter={center}
          defaultZoom={13}
          gestureHandling="greedy"
          disableDefaultUI
          className="w-full h-full"
        >
          <AdvancedMarker position={{ lat: restaurant.lat, lng: restaurant.lng }} title={restaurant.name}>
            <div className="flex flex-col items-center">
              <div className="w-9 h-9 rounded-full bg-[#171717] text-white border-2 border-white shadow-md flex items-center justify-center">
                <Store className="w-4 h-4" />
              </div>
              <span className="mt-1 px-2 py-0.5 rounded bg-white/95 text-[11px] font-semibold text-[#171717] shadow-sm border border-[#F0DCDC] whitespace-nowrap">
                {restaurant.name}
              </span>
            </div>
          </AdvancedMarker>

          <AdvancedMarker position={{ lat: dropoff.lat, lng: dropoff.lng }} title={dropoff.address}>
            <div className="flex flex-col items-center">
              <div className="w-9 h-9 rounded-full bg-[#16A34A] text-white border-2 border-white shadow-md flex items-center justify-center">
                <Home className="w-4 h-4" />
              </div>
              <span className="mt-1 px-2 py-0.5 rounded bg-white/95 text-[11px] font-semibold text-[#171717] shadow-sm border border-[#F0DCDC] whitespace-nowrap">
                Dropoff
              </span>
            </div>
          </AdvancedMarker>

          {riderLocation && (
            <AdvancedMarker position={{ lat: riderLocation.lat, lng: riderLocation.lng }} title="PICE FAST Rider">
              <div className="flex flex-col items-center">
                <div className="w-10 h-10 rounded-full bg-[#E9232E] text-white border-2 border-white shadow-lg flex items-center justify-center">
                  <Bike className="w-5 h-5" />
                </div>
                <span className="mt-1 px-2 py-0.5 rounded bg-[#E9232E] text-[11px] font-semibold text-white shadow-sm whitespace-nowrap">
                  Rider{riderLocation.etaMinutes ? ` · ${riderLocation.etaMinutes}m` : ''}
                </span>
              </div>
            </AdvancedMarker>
          )}

          <RouteRenderer
            origin={routeOrigin}
            destination={routeDestination}
            travelMode="DRIVING"
            onRouteComputed={({ distanceMeters, durationMillis }) => {
              if (!distanceMeters && !durationMillis) return;
              const km = distanceMeters ? `${(distanceMeters / 1000).toFixed(1)} km` : '';
              const mins = durationMillis ? `${Math.max(1, Math.round(durationMillis / 60000))} min` : '';
              setRouteSummary({ distanceText: km, durationText: mins });
            }}
          />
        </GoogleMap>
      </div>

      {routeSummary && (
        <div className="flex items-center justify-between text-xs text-slate-600 px-1">
          <span>Active Route · {riderLocation ? 'Rider to Dropoff' : 'Restaurant to Dropoff'}</span>
          <span className="font-mono-nums font-medium text-slate-900">
            {[routeSummary.distanceText, routeSummary.durationText].filter(Boolean).join(' · ')}
          </span>
        </div>
      )}
    </div>
  );
}

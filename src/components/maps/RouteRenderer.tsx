import { useEffect, useRef } from 'react';
import { useMap, useMapsLibrary } from '@vis.gl/react-google-maps';

type ComputeRoutesPromise = ReturnType<typeof google.maps.routes.Route.computeRoutes>;

interface RouteMetrics {
  distanceMeters?: number;
  durationMillis?: number;
}

interface RouteRendererProps {
  origin: google.maps.LatLngLiteral;
  destination: google.maps.LatLngLiteral;
  travelMode?: google.maps.TravelModeString;
  strokeColor?: string;
  onRouteComputed?: (metrics: RouteMetrics) => void;
}

export const RouteRenderer = ({
  origin,
  destination,
  travelMode = 'DRIVING',
  strokeColor = '#E9232E',
  onRouteComputed,
}: RouteRendererProps) => {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{ key: string; promise: ComputeRoutesPromise } | null>(null);
  const onRouteComputedRef = useRef(onRouteComputed);

  useEffect(() => {
    onRouteComputedRef.current = onRouteComputed;
  });

  const originLat = Number(origin.lat.toFixed(4));
  const originLng = Number(origin.lng.toFixed(4));
  const destLat = Number(destination.lat.toFixed(4));
  const destLng = Number(destination.lng.toFixed(4));

  useEffect(() => {
    if (!routesLib || !map) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      return;
    }

    const requestKey = `${originLat},${originLng}->${destLat},${destLng}:${travelMode}`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    const reusesInFlight = inFlightRef.current?.key === requestKey;
    let activePromise: ComputeRoutesPromise;

    if (reusesInFlight && inFlightRef.current) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: { lat: originLat, lng: originLng },
        destination: { lat: destLat, lng: destLng },
        travelMode,
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      };

      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        if (!routes || routes.length === 0) return;

        const route = routes[0];
        const newPolylines = route.createPolylines();
        newPolylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor,
            strokeOpacity: 0.9,
            strokeWeight: 5,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (route.viewport) {
          map.fitBounds(route.viewport, 48);
        }

        if (onRouteComputedRef.current) {
          onRouteComputedRef.current({
            distanceMeters: route.distanceMeters ?? undefined,
            durationMillis: route.durationMillis ?? undefined,
          });
        }
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        const msg = error instanceof Error ? error.message : String(error);
        if (
          msg.includes('RESOURCE_EXHAUSTED') ||
          msg.includes('OVER_QUERY_LIMIT') ||
          msg.includes('429')
        ) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        console.error('Route computation failed:', error);
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, originLat, originLng, destLat, destLng, travelMode, strokeColor]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
};

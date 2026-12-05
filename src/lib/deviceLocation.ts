import { ActivityDeviceType, ActivityLocationStatus } from '@/lib/types';

export interface CapturedLocationResult {
  ok: boolean;
  latitude: number | null;
  longitude: number | null;
  accuracyMeters: number | null;
  locationLabel: string;
  locationStatus: ActivityLocationStatus;
  errorMessage?: string;
}

/**
 * Detect whether the current browser session is Mobile, Tablet, or Desktop.
 * Handles phones, iPads (including desktop-mode iPadOS), Android tablets, and responsive touch viewports.
 */
export function detectDeviceType(): ActivityDeviceType {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return 'DESKTOP';
  }

  const ua = (navigator.userAgent || '').toLowerCase();
  const maxTouch = typeof navigator.maxTouchPoints === 'number' ? navigator.maxTouchPoints : 0;
  const width = window.innerWidth || screen.width || 1280;

  const isTabletUA =
    /ipad|tablet|playbook|silk|(android(?!.*mobi))/i.test(ua) ||
    (/macintosh/i.test(ua) && maxTouch > 1);
  if (isTabletUA) return 'TABLET';

  const isMobileUA = /mobi|iphone|ipod|android.*mobile|blackberry|windows phone/i.test(ua);
  if (isMobileUA) return 'MOBILE';

  // Responsive viewport fallback so narrow mobile/tablet screens also enforce mobile policies
  if (width <= 640) return 'MOBILE';
  if (width <= 1024 && maxTouch > 0) return 'TABLET';

  return 'DESKTOP';
}

export function isMobileOrTabletDevice(deviceType?: ActivityDeviceType): boolean {
  const detected = deviceType || detectDeviceType();
  return detected === 'MOBILE' || detected === 'TABLET';
}

/**
 * Capture high-accuracy GPS coordinates from browser Geolocation API.
 * Attempts quick reverse-geocode for human-readable area name while always keeping coordinates reliable.
 */
export async function captureCurrentLocation(options?: {
  timeoutMs?: number;
}): Promise<CapturedLocationResult> {
  if (typeof window === 'undefined' || !('geolocation' in navigator)) {
    return {
      ok: false,
      latitude: null,
      longitude: null,
      accuracyMeters: null,
      locationLabel: 'Geolocation not supported by this browser',
      locationStatus: 'UNAVAILABLE',
      errorMessage: 'Geolocation is not supported by your browser. Please use a location-enabled browser.',
    };
  }

  const timeoutMs = options?.timeoutMs ?? 10000;

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = Number(position.coords.latitude.toFixed(6));
        const lng = Number(position.coords.longitude.toFixed(6));
        const acc = Math.round(position.coords.accuracy || 0);
        let label = `${lat.toFixed(5)}, ${lng.toFixed(5)} (±${acc}m)`;

        // Non-blocking quick reverse geocode so location reads nicely in Super Admin reports
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 2200);
          const geoRes = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`,
            { signal: controller.signal, headers: { Accept: 'application/json' } }
          );
          clearTimeout(timer);
          if (geoRes.ok) {
            const geoData = await geoRes.json();
            const addr = geoData?.address || {};
            const area =
              addr.suburb ||
              addr.neighbourhood ||
              addr.city_district ||
              addr.city ||
              addr.town ||
              addr.village ||
              addr.state;
            const country = addr.country_code ? String(addr.country_code).toUpperCase() : '';
            if (area) {
              label = `${area}${country ? ', ' + country : ''} (${lat.toFixed(4)}, ${lng.toFixed(4)} ±${acc}m)`;
            }
          }
        } catch {
          // Offline / blocked reverse lookup safely falls back to exact lat/lng label
        }

        resolve({
          ok: true,
          latitude: lat,
          longitude: lng,
          accuracyMeters: acc,
          locationLabel: label,
          locationStatus: 'CAPTURED',
        });
      },
      (err) => {
        const isDenied = err.code === err.PERMISSION_DENIED;
        resolve({
          ok: false,
          latitude: null,
          longitude: null,
          accuracyMeters: null,
          locationLabel: isDenied ? 'Location access denied by user' : 'Location signal unavailable',
          locationStatus: isDenied ? 'DENIED' : 'UNAVAILABLE',
          errorMessage: isDenied
            ? 'Location permission was denied. Please enable Location access in browser settings and retry.'
            : 'Unable to determine your current GPS location. Please enable device location services and retry.',
        });
      },
      {
        enableHighAccuracy: true,
        timeout: timeoutMs,
        maximumAge: 15000,
      }
    );
  });
}

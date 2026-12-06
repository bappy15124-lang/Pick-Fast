import blueprint from '../../firebase-blueprint.json';

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const BD_PHONE_PATTERN = /^(?:\+?880|0)?1[3-9]\d{8}$/;

export function isValidDocumentId(id: string): boolean {
  return id.length >= 1 && id.length <= 128 && ID_PATTERN.test(id);
}

export function isValidBangladeshPhone(phone: string): boolean {
  const cleaned = phone.replace(/[\s()-]/g, '');
  return BD_PHONE_PATTERN.test(cleaned);
}

export function normalizeBangladeshPhone(phone: string): string {
  const cleaned = phone.replace(/[\s()-]/g, '');
  if (cleaned.startsWith('+880')) return cleaned;
  if (cleaned.startsWith('880')) return `+${cleaned}`;
  if (cleaned.startsWith('01')) return `+88${cleaned}`;
  return phone.trim();
}

export function clampString(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function getEntityMaxLength(entityName: string, propName: string, fallback: number): number {
  const entities = blueprint.entities as Record<
    string,
    { properties?: Record<string, { maxLength?: number }> }
  >;
  return entities[entityName]?.properties?.[propName]?.maxLength ?? fallback;
}

export function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

export function formatCurrency(value: number): string {
  const rounded = roundCurrency(value);
  const formatted = rounded.toLocaleString('en-US', {
    minimumFractionDigits: rounded % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `৳ ${formatted}`;
}

export function formatDhakaDateTime(ts: unknown): string {
  if (!ts || typeof ts !== 'object' || !('toDate' in ts)) return '';
  try {
    return (ts as { toDate: () => Date }).toDate().toLocaleString('en-US', {
      timeZone: 'Asia/Dhaka',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function formatDhakaTime(ts: unknown): string {
  if (!ts || typeof ts !== 'object' || !('toDate' in ts)) return '';
  try {
    return (ts as { toDate: () => Date }).toDate().toLocaleTimeString('en-US', {
      timeZone: 'Asia/Dhaka',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function generateSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

export function calculateHaversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}

export function estimateRideMinutes(distanceKm: number): number {
  return Math.max(5, Math.round((distanceKm / 18) * 60 + 5));
}

export function calculateRiderOrderPayout(order: {
  deliveryFee: number;
  restaurantLat: number;
  restaurantLng: number;
  deliveryLat: number;
  deliveryLng: number;
}): number {
  const distKm = calculateHaversineKm(
    order.restaurantLat,
    order.restaurantLng,
    order.deliveryLat,
    order.deliveryLng
  );
  const raw = 50 + Math.max(0, order.deliveryFee) + Math.round(distKm * 10);
  return roundCurrency(Math.min(4500, Math.max(60, raw)));
}

export function extractDate(ts: unknown): Date | null {
  if (!ts) return null;
  if (ts instanceof Date) return ts;
  if (typeof ts === 'object' && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    try {
      return (ts as { toDate: () => Date }).toDate();
    } catch {
      return null;
    }
  }
  return null;
}

export function getDhakaDateKey(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Dhaka',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function isSameDhakaDay(ts: unknown): boolean {
  const d = extractDate(ts);
  if (!d) return false;
  return getDhakaDateKey(d) === getDhakaDateKey(new Date());
}

export function isWithinDhakaDays(ts: unknown, days: number): boolean {
  const d = extractDate(ts);
  if (!d) return false;
  const diffMs = Date.now() - d.getTime();
  return diffMs >= 0 && diffMs <= days * 24 * 60 * 60 * 1000;
}


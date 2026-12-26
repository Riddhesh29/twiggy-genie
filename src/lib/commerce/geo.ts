import { APP_CONFIG } from "@/lib/config";

const EARTH_RADIUS_KM = 6371;

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const raw = EARTH_RADIUS_KM * c;
  return Math.round(raw * 100) / 100;
}

export interface EtaBreakdown {
  distanceKm: number;
  prepTimeMinutes: number;
  travelTimeMinutes: number;
  etaMinutes: number;
}

/**
 * ETA = prepTimeMinutes + dispatchBuffer + ceil((distanceKm / speedKmh) * 60)
 */
export function computeEtaBreakdown(
  userLat: number,
  userLng: number,
  restLat: number,
  restLng: number,
  prepTimeMinutes: number
): EtaBreakdown {
  const distanceKm = haversineDistanceKm(userLat, userLng, restLat, restLng);
  // Apply slight urban road factor (1.28x straight-line distance) for realistic city ETA
  const roadDistanceKm = distanceKm * 1.28;
  const rawTravelMin = (roadDistanceKm / APP_CONFIG.deliverySpeedKmh) * 60;
  const travelTimeMinutes = Math.max(
    4,
    Math.ceil(rawTravelMin) + APP_CONFIG.deliveryDispatchBufferMin
  );
  const etaMinutes = Math.max(10, Math.round(prepTimeMinutes) + travelTimeMinutes);

  return {
    distanceKm,
    prepTimeMinutes: Math.round(prepTimeMinutes),
    travelTimeMinutes,
    etaMinutes
  };
}

/**
 * Distance-based delivery fee in integer paise.
 */
export function computeDeliveryFeePaise(baseFeePaise: number, distanceKm: number): number {
  const perKmPaise = 700; // ₹7/km beyond first 2 km
  const extraKm = Math.max(0, Math.ceil(distanceKm - 2));
  return Math.max(0, baseFeePaise + extraKm * perKmPaise);
}

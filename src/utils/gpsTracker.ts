// Mesure réelle d'une course au GPS : distance cumulée, sans le bruit du capteur ni les vitesses impossibles.

import type { OutdoorDiscipline } from '../types/dek';

/** Vitesse maximale crédible (km/h), voir ARCHITECTURE_DEK_FITNESS.md : au-delà, la distance ne compte pas. */
export const MAX_SPEED_KMH: Record<OutdoorDiscipline, number> = { course: 24, marche: 11, velo: 55 };
/** Allure minimale (km/h) pour atteindre un checkpoint à temps en Survie. */
export const MIN_SPEED_KMH: Record<OutdoorDiscipline, number> = { course: 6, marche: 3, velo: 12 };

/** Positions trop imprécises ignorées (mètres). */
export const MAX_ACCURACY_M = 35;
/** Déplacement minimal pour compter : le GPS « bouge » de quelques mètres même à l'arrêt. */
const MIN_STEP_M = 8;
/** Au-delà de ce silence (écran éteint, application en arrière-plan), le trajet manquant n'est pas compté. */
const MAX_GAP_MS = 30_000;

export interface GpsFix {
  lat: number;
  lng: number;
  /** précision annoncée par le téléphone (m) */
  accuracy: number;
  /** horodatage (ms) */
  t: number;
}

export interface GpsState {
  /** dernier point retenu */
  anchor: GpsFix | null;
  /** heure de la dernière position reçue et assez précise */
  lastSeen: number;
}

export type GpsStatus = 'ok' | 'still' | 'weak' | 'too_fast' | 'gap';

export const GPS_START: GpsState = { anchor: null, lastSeen: 0 };

export function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Ajoute une position ; `added` est la distance (m) qui compte pour la mission. */
export function addFix(
  state: GpsState,
  fix: GpsFix,
  maxSpeedKmh: number,
): { state: GpsState; added: number; status: GpsStatus } {
  if (!(fix.accuracy <= MAX_ACCURACY_M)) return { state, added: 0, status: 'weak' };
  const { anchor, lastSeen } = state;
  const restart = { anchor: fix, lastSeen: fix.t };
  const keep = { anchor, lastSeen: fix.t };
  if (!anchor) return { state: restart, added: 0, status: 'ok' };

  const meters = distanceM(anchor, fix);
  const threshold = Math.max(MIN_STEP_M, fix.accuracy * 0.5, anchor.accuracy * 0.5);
  if (meters < threshold) return { state: keep, added: 0, status: 'still' };
  if (fix.t - lastSeen > MAX_GAP_MS) return { state: restart, added: 0, status: 'gap' };

  const seconds = (fix.t - anchor.t) / 1000;
  if (seconds <= 0) return { state: keep, added: 0, status: 'still' };
  if ((meters / seconds) * 3.6 > maxSpeedKmh) return { state: restart, added: 0, status: 'too_fast' };
  return { state: restart, added: meters, status: 'ok' };
}

import type { RoutePoint } from '../../contracts.ts';
import { isValidLngLat } from './markerCoords.ts';

/** A route candidate that is not selected, drawn grey on the map with a time pill (MapProps.altRoutes). */
export interface AltRoute {
  id: string;
  label: string;
  polyline: readonly RoutePoint[];
  timeMin: number;
}

/** One time pill: where it sits (the line's midpoint by length) and what it says. */
export interface AltRoutePill {
  id: string;
  lngLat: [number, number];
  text: string;
  /** Screen reader label, e.g. '최소 계단 경로 29분'. */
  label: string;
}

/**
 * Pill text: a whole number of minutes ('29분'). Less than one minute (0 included) reads '1분 미만'; a fraction rounds up
 * like the route cards (1.2 → '2분'). Negative or non-finite times give null (no pill).
 */
export function altRoutePillText(timeMin: number): string | null {
  if (!Number.isFinite(timeMin) || timeMin < 0) return null;
  if (timeMin < 1) return '1분 미만';
  return `${Math.ceil(timeMin)}분`;
}

/** Ground distance between two points in metres (equirectangular; campus-scale lines only). */
function metres(a: RoutePoint, b: RoutePoint): number {
  const rad = Math.PI / 180;
  const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.hypot(x, y) * 6_371_000;
}

/**
 * The point halfway along the line by length (interpolated inside the segment that crosses half). A line of zero length
 * gives its first point. Null when the line has fewer than 2 points or any point is not a valid coordinate.
 */
export function polylineMidpoint(points: readonly RoutePoint[]): [number, number] | null {
  if (points.length < 2 || points.some((p) => !isValidLngLat(p.lng, p.lat))) return null;
  const lengths = points.slice(1).map((p, i) => metres(points[i]!, p));
  const total = lengths.reduce((sum, d) => sum + d, 0);
  if (total === 0) return [points[0]!.lng, points[0]!.lat];
  let left = total / 2;
  for (let i = 0; i < lengths.length; i += 1) {
    const d = lengths[i]!;
    if (left <= d && d > 0) {
      const a = points[i]!, b = points[i + 1]!, k = left / d;
      return [a.lng + (b.lng - a.lng) * k, a.lat + (b.lat - a.lat) * k];
    }
    left -= d;
  }
  const last = points[points.length - 1]!;
  return [last.lng, last.lat];
}

/** Pills for the grey candidate lines. Lines that cannot be drawn (empty, < 2 points, bad coordinates) or bad times are skipped. */
export function altRoutePills(routes: readonly AltRoute[]): AltRoutePill[] {
  const pills: AltRoutePill[] = [];
  for (const route of routes) {
    const lngLat = polylineMidpoint(route.polyline);
    const text = altRoutePillText(route.timeMin);
    if (!lngLat || !text) continue;
    pills.push({ id: route.id, lngLat, text, label: `${route.label} ${text}` });
  }
  return pills;
}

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
 * The point at `fraction` (0 = start, 1 = end) along the line by length, interpolated inside the segment that crosses it.
 * The fraction is clamped to 0~1. A line of zero length gives its first point. Null when the line has fewer than 2 points,
 * any point is not a valid coordinate, or the fraction is not a finite number.
 */
export function polylinePointAt(points: readonly RoutePoint[], fraction: number): [number, number] | null {
  if (!Number.isFinite(fraction) || points.length < 2 || points.some((p) => !isValidLngLat(p.lng, p.lat))) return null;
  const lengths = points.slice(1).map((p, i) => metres(points[i]!, p));
  const total = lengths.reduce((sum, d) => sum + d, 0);
  if (total === 0) return [points[0]!.lng, points[0]!.lat];
  let left = total * Math.min(1, Math.max(0, fraction));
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

/** The point halfway along the line by length (polylinePointAt at 0.5). Null for lines that cannot be drawn. */
export function polylineMidpoint(points: readonly RoutePoint[]): [number, number] | null {
  return polylinePointAt(points, 0.5);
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

/** 선택 경로 말풍선이 회색 후보 말풍선과 이 거리(m) 안이면 겹친다고 보고 다른 자리를 찾는다. */
export const PILL_CLEARANCE_M = 28;
/** 선택 경로 말풍선 후보 자리(길이 비율): 가운데부터, 그다음 가운데 양옆으로 번갈아. */
const ROUTE_PILL_FRACTIONS = [0.5, 0.38, 0.62, 0.3, 0.7] as const;

/**
 * 선택된(파란) 경로의 시간 말풍선. 문구는 회색 후보와 같은 altRoutePillText. 자리는 ROUTE_PILL_FRACTIONS 순서로 보며
 * `avoid`(회색 후보 말풍선 좌표들)와 PILL_CLEARANCE_M 이상 떨어진 첫 지점, 다 가까우면 그중 가장 먼 지점.
 * 선이 그릴 수 없거나 시간이 음수·비유한이면 null.
 */
export function routePill(polyline: readonly RoutePoint[], timeMin: number, label: string, avoid: readonly [number, number][] = []): AltRoutePill | null {
  const text = altRoutePillText(timeMin);
  if (!text) return null;
  let best: [number, number] | null = null;
  let bestGap = -1;
  for (const fraction of ROUTE_PILL_FRACTIONS) {
    const at = polylinePointAt(polyline, fraction);
    if (!at) return null;
    const gap = avoid.reduce((min, [lng, lat]) => Math.min(min, metres({ lng: at[0], lat: at[1] }, { lng, lat })), Number.POSITIVE_INFINITY);
    if (gap >= PILL_CLEARANCE_M) return { id: 'route', lngLat: at, text, label: `${label} ${text}` };
    if (gap > bestGap) { best = at; bestGap = gap; }
  }
  return best && { id: 'route', lngLat: best, text, label: `${label} ${text}` };
}

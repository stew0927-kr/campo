// "건물 외곽선 그리기" and "건물 선택" tools (SPEC §8).
import { addBuilding, footOnLine, type EditBuilding, type EditState, type Position } from '@campo/core';
import type { PlanResult } from './plan.ts';

export interface BuildingFormValue {
  name: string;
  code: string;
  levels: number[];
  groundLevels: number[];
}

/** The 건물 tool's plan: the drawn outline (closed here when the pen left it open) becomes a building. */
export function planAddBuilding(ring: readonly Position[], form: BuildingFormValue): PlanResult {
  const code = form.code.trim();
  const name = form.name.trim();
  if (ring.length < 3) return { error: '외곽선은 점이 세 개 이상 필요합니다.' };
  const first = ring[0]!;
  const last = ring[ring.length - 1]!;
  const closed: Position[] = first[0] === last[0] && first[1] === last[1] ? ring.map(([x, y]): Position => [x, y]) : [...ring, first].map(([x, y]): Position => [x, y]);
  return {
    annotation: `건물 "${name}" 추가`,
    steps: [() => addBuilding({ polygon: [closed], code, name, levels: form.levels, ground_levels: form.groundLevels })],
  };
}

/**
 * "1-4", "1~4", "-2~3", "-1, 1, 2" → sorted levels. 0 is never a level (SPEC §3);
 * a range that crosses it skips it ("-1~2" → -1, 1, 2).
 */
export function parseLevels(text: string): { levels: number[] } | { error: string } {
  const levels = new Set<number>();
  const tokens = text.split(/[\s,]+/).filter(Boolean);
  if (tokens.length === 0) return { error: '층을 하나 이상 입력해 주세요.' };
  for (const token of tokens) {
    const range = /^(-?\d+)\s*~\s*(-?\d+)$/.exec(token) ?? /^(\d+)-(\d+)$/.exec(token);
    const single = /^-?\d+$/.exec(token);
    if (range) {
      const [a, b] = [Number(range[1]), Number(range[2])];
      for (let l = Math.min(a, b); l <= Math.max(a, b); l++) if (l !== 0) levels.add(l);
    } else if (single) {
      const l = Number(token);
      if (l === 0) return { error: '0층은 쓰지 않습니다. 지하 1층은 -1, 1층은 1입니다.' };
      levels.add(l);
    } else {
      return { error: `"${token}"을 층으로 읽을 수 없습니다. 예: 1-4, -1~3, 1,2,4` };
    }
  }
  return { levels: [...levels].sort((a, b) => a - b) };
}

/** A click on the wall of the building being edited still belongs to it (about a wall's thickness), metres. */
export const ACTIVE_EDGE_TOLERANCE_M = 0.5;

/**
 * The building at `position`. The selected building (`activeBuildingId`: the one whose floor is shown, or whose floor
 * picker is open) wins when its outline contains the point, even where another outline overlaps it. Otherwise the
 * smallest outline containing the point. Otherwise the selected building again when the point is within
 * `ACTIVE_EDGE_TOLERANCE_M` of its outline (a click right on its wall). Otherwise none.
 */
export function buildingAt(
  state: Pick<EditState, 'buildings'>,
  position: Position,
  activeBuildingId: string | null = null,
): EditBuilding | undefined {
  // `buildings` is keyed by code; the id ("bldg_<code>") is what the scope and the selection hold.
  const active = activeBuildingId === null ? undefined : Object.values(state.buildings).find((b) => b.id === activeBuildingId);
  const activeRing = active?.polygon[0] ?? [];
  if (active && pointInRing(position, activeRing)) return active;
  let best: { b: EditBuilding; area: number } | undefined;
  for (const b of Object.values(state.buildings)) {
    const ring = b.polygon[0] ?? [];
    if (!pointInRing(position, ring)) continue;
    const area = Math.abs(ringArea(ring));
    if (!best || area < best.area) best = { b, area };
  }
  if (best) return best.b;
  if (active && activeRing.length >= 2 && footOnLine([...activeRing, activeRing[0]!], position).pointDistance <= ACTIVE_EDGE_TOLERANCE_M) return active;
  return undefined;
}

export function pointInRing([x, y]: Position, ring: readonly Position[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!;
    const [xj, yj] = ring[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

export function ringArea(ring: readonly Position[]): number {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += (ring[j]![0] + ring[i]![0]) * (ring[j]![1] - ring[i]![1]);
  return a / 2;
}

// 경로 후보 다중화(R3). 가중치 세트(route/weights.ts)마다 한 번씩 탐색해 서로 다른 후보를 모은다.
//
// 규칙:
// - WEIGHT_SET_LIST 순서(fastest → no_stairs → elevator_first → wide_road)로 계산한다. include가 있으면 그 세트만, 같은 순서로.
// - 같은 길(edgeIds가 같아 signature가 같은 길)은 처음 나온 것만 남긴다. 그래서 폭 데이터가 없으면 wide_road가
//   fastest에 합쳐진다. elevator_first('오르막 적은 길')가 no_stairs와 같은 길이면 '계단 없는 길'만 남는다.
//   후보는 최대 MAX_ROUTE_OPTIONS개(4 — 세트 수와 같아 지금은 잘리지 않는다. 카드는 가로 스크롤이라 4장도 들어간다).
// - 길을 찾지 못한 세트는 options에서 빠지고 misses에 그 메시지를 남긴다(no_stairs는 폴백하지 않는다).
// - 후보가 1개면 1개 그대로 돌려준다(화면이 "한 가지 경로만 제공"으로 처리한다).
import type { CampusGraph } from '../graph.ts';
import { findRoute, type Route } from '../route.ts';
import { WEIGHT_SET_LIST, type WeightSetId } from './weights.ts';

/** 한 번에 돌려주는 후보 수의 상한. */
export const MAX_ROUTE_OPTIONS = 4;

export interface RouteOption {
  id: WeightSetId;
  label: string;
  route: Route;
  /** routeSignature(route): 같은 길이면 같은 값. */
  signature: string;
}

export interface RouteOptionsResult {
  options: RouteOption[];
  misses: { id: WeightSetId; message: string }[];
}

/** edgeIds를 '>'로 이은 문자열의 FNV-1a 32bit 해시(16진수 8자리). */
export function routeSignature(route: Pick<Route, 'edgeIds'>): string {
  const text = route.edgeIds.join('>');
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/** fromId → toId의 후보 경로들. 세트 순서대로, signature 중복 없이, 최대 MAX_ROUTE_OPTIONS개. */
export function findRouteOptions(
  g: CampusGraph,
  fromId: string,
  toId: string,
  include?: readonly WeightSetId[],
): RouteOptionsResult {
  const options: RouteOption[] = [];
  const misses: RouteOptionsResult['misses'] = [];
  const seen = new Set<string>();
  for (const set of WEIGHT_SET_LIST) {
    if (include && !include.includes(set.id)) continue;
    if (options.length >= MAX_ROUTE_OPTIONS) break;
    const result = findRoute(g, fromId, toId, set.profile, set);
    if (!result.found) {
      misses.push({ id: set.id, message: result.message });
      continue;
    }
    const signature = routeSignature(result);
    if (seen.has(signature)) continue;
    seen.add(signature);
    options.push({ id: set.id, label: set.label, route: result, signature });
  }
  return { options, misses };
}

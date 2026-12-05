// 경로 후보(R3): 한 출발·도착에 대해 가중치 세트(가장 빠른 길·계단 없는 길·큰길 위주)마다 길을 찾아 서로 다른 후보를 모은다.
// 화면과 상관없는 순수 함수. useCampusRouteOptions가 이 함수를 useMemo로 감싼다.
//
// 규칙:
// - 코어 findRouteOptions는 지점 id끼리만 받으므로, 지도에서 고른 점(point)도 받을 수 있게 앱 쪽에서 세트마다
//   computeRoute를 돌린다(WEIGHT_SET_LIST 순서, 최대 MAX_ROUTE_OPTIONS개 — 코어와 같은 규칙).
// - 중복 제거는 화면에 그려지는 모양으로 한다: 경로선 좌표(소수 5자리 반올림)와 지나는 지점 id가 같으면 같은 길이다.
//   같은 signature는 처음 나온 것만 남긴다.
// - 길을 찾지 못한 세트는 조용히 뺀다. 전부 못 찾으면 첫 실패 메시지를 message로 준다.
import { MAX_ROUTE_OPTIONS, WEIGHT_SET_LIST, type WeightSetId } from '@campo/core';
import type { CampusRuntime } from '../campus/types.ts';
import type { CampusRouteRequest, CampusRouteView } from '../contracts.ts';
import { computeRoute } from './routeEngine.ts';

export interface RouteOptionView {
  id: WeightSetId;
  label: string;
  route: CampusRouteView;
  /** routeSignatureOf(route): 화면(경로선) 기준으로 같은 길이면 같은 값. */
  signature: string;
  /** 후보 카드에 쓰는 한 줄(예: '계단 0곳 · 경사 완만'). */
  diffLine: string;
}

export interface RouteOptionsState {
  status: 'idle' | 'ok' | 'not-found' | 'error';
  /** ok면 1개 이상, signature 중복 없음. 그 밖에는 빈 배열. */
  options: RouteOptionView[];
  /** 후보가 하나뿐이면 true(화면은 "한 가지 경로만 제공"으로 보여 준다). */
  single: boolean;
  message: string | null;
}

/** FNV-1a 32bit 해시(16진수 8자리). */
function fnv1a(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/** 경로선 좌표(소수 5자리 반올림, 약 1m)와 지나는 지점 id로 만든 해시. 화면에 같은 선으로 그려지는 길이면 같은 값이다. */
export function routeSignatureOf(view: CampusRouteView): string {
  const line = view.polyline.map((p) => `${p.lng.toFixed(5)},${p.lat.toFixed(5)}`).join(';');
  return fnv1a(`${line}|${view.nodeIds.join('>')}`);
}

/** 경로의 경사 표기: 급경사가 하나라도 있으면 '급경사', 주의 경사가 있으면 '경사 보통', 아니면 '경사 완만'. */
function slopeWord(view: CampusRouteView): '급경사' | '경사 보통' | '경사 완만' {
  if (view.slopeWarnings.some((w) => w.gradeClass === 'steep')) return '급경사';
  if (view.slopeWarnings.some((w) => w.gradeClass === 'caution')) return '경사 보통';
  return '경사 완만';
}

/** 후보끼리 차이를 보여 주는 한 줄: '계단 n곳 · 급경사 / 경사 보통 / 경사 완만'. */
export function routeDiffLine(view: CampusRouteView): string {
  return `계단 ${view.stairsCount}곳 · ${slopeWord(view)}`;
}

/**
 * 출발·도착으로 후보 경로들을 찾는다(요청의 mode는 쓰지 않는다 — 세트마다 자기 프로파일을 쓴다).
 * - 출발·도착 중 하나라도 없으면 idle, 캠퍼스가 없으면 error.
 * - 세트 순서대로, 같은 길은 하나로, 최대 MAX_ROUTE_OPTIONS개.
 */
export function computeRouteOptions(runtime: CampusRuntime | null, request: CampusRouteRequest | null): RouteOptionsState {
  if (request === null || request.from === null || request.to === null) {
    return { status: 'idle', options: [], single: false, message: null };
  }
  if (runtime === null) {
    return { status: 'error', options: [], single: false, message: '캠퍼스 데이터를 아직 읽지 못했습니다.' };
  }
  const options: RouteOptionView[] = [];
  const seen = new Set<string>();
  let firstMiss: { status: 'not-found' | 'error'; message: string | null } | null = null;
  for (const weights of WEIGHT_SET_LIST) {
    if (options.length >= MAX_ROUTE_OPTIONS) break;
    const state = computeRoute(runtime, request, weights);
    if (state.status !== 'ok' || state.route === null) {
      if (state.status === 'not-found' || state.status === 'error') firstMiss ??= { status: state.status, message: state.message };
      continue;
    }
    const signature = routeSignatureOf(state.route);
    if (seen.has(signature)) continue;
    seen.add(signature);
    options.push({ id: weights.id, label: weights.label, route: state.route, signature, diffLine: routeDiffLine(state.route) });
  }
  if (options.length === 0) {
    return { status: firstMiss?.status ?? 'not-found', options, single: false, message: firstMiss?.message ?? null };
  }
  return { status: 'ok', options, single: options.length === 1, message: null };
}

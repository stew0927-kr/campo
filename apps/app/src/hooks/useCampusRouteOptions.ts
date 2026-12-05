// useCampusRouteOptions: 출발·도착이 정해지면 후보 경로들(가장 빠른 길·계단 없는 길·큰길 위주, 같은 길은 하나로)을 돌려준다.
// useCampusRoute와 같이 요청의 내용 키가 바뀔 때만 다시 계산한다(인라인 요청 객체여도 내용이 같으면 같은 결과 객체).
import { useMemo } from 'react';
import type { CampusRuntime } from '../campus/types.ts';
import type { CampusRouteRequest } from '../contracts.ts';
import { computeRouteOptions, type RouteOptionsState } from '../route/routeOptions.ts';
import { routeRequestKey } from './memoKeys.ts';

/**
 * @param runtime useCampusData().runtime이 준 캠퍼스(없으면 null)
 * @param request 출발·도착. from이나 to가 null이면 idle을 돌려준다. mode는 쓰지 않는다(세트마다 자기 프로파일).
 */
export function useCampusRouteOptions(runtime: CampusRuntime | null, request: CampusRouteRequest | null): RouteOptionsState {
  const key = routeRequestKey(request);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => computeRouteOptions(runtime, request), [runtime, key]);
}

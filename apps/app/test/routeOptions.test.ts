// 경로 후보 계층(R3 Task 4): 세트마다 computeRoute를 돌려 같은 길은 하나로 합치고, 후보 카드 한 줄과 경로선 해시를 만든다.
import { describe, expect, it } from 'vitest';
import { loadBundledCampus } from '../src/campus/loadBundledCampus.ts';
import type { CampusRouteView } from '../src/contracts.ts';
import { computeRouteOptions, routeDiffLine, routeSignatureOf } from '../src/route/routeOptions.ts';
import { META, bundleFrom, edgeFeature, nodeFeature } from './helpers.ts';

/** n1 → n2: 짧은 계단 한 구간, 또는 n3·n4를 도는 평지 길(계단 없음). */
const stairsOrDetour = () =>
  loadBundledCampus(
    bundleFrom(META, [
      nodeFeature('n1', 127.0, 37.0),
      nodeFeature('n2', 127.0005, 37.0),
      nodeFeature('n3', 127.0, 37.0003),
      nodeFeature('n4', 127.0005, 37.0003),
      edgeFeature('e_steps', 'n1', 'n2', [[127.0, 37.0], [127.0005, 37.0]], { highway: 'steps', step_free: false }),
      edgeFeature('e_a', 'n1', 'n3', [[127.0, 37.0], [127.0, 37.0003]]),
      edgeFeature('e_b', 'n3', 'n4', [[127.0, 37.0003], [127.0005, 37.0003]]),
      edgeFeature('e_c', 'n4', 'n2', [[127.0005, 37.0003], [127.0005, 37.0]]),
    ]),
  );

/** n1 → n2: 길이 하나뿐(급경사 평지 길). */
const singlePath = () =>
  loadBundledCampus(
    bundleFrom(META, [
      nodeFeature('n1', 127.0, 37.0),
      nodeFeature('n2', 127.0, 37.0005),
      edgeFeature('e_only', 'n1', 'n2', [[127.0, 37.0], [127.0, 37.0005]], { grade_pct: 12.6, elev_sigma_m: 0.2 }),
    ]),
  );

const nodeRequest = { from: { kind: 'node' as const, nodeId: 'n1' }, to: { kind: 'node' as const, nodeId: 'n2' } };

describe('computeRouteOptions', () => {
  it('계단 길과 계단 없는 길을 서로 다른 후보로 주고, 같은 길을 내는 세트(폭 데이터 없는 큰길 위주)는 하나로 합친다', async () => {
    const runtime = await stairsOrDetour();
    const state = computeRouteOptions(runtime, nodeRequest);

    expect(state.status).toBe('ok');
    expect(state.message).toBeNull();
    expect(state.options.map((o) => o.id)).toEqual(['fastest', 'no_stairs']);
    expect(state.single).toBe(false);
    const [fastest, noStairs] = state.options;
    expect(fastest!.label).toBe('가장 빠른 길');
    expect(fastest!.route.nodeIds).toEqual(['n1', 'n2']);
    expect(noStairs!.label).toBe('계단 없는 길');
    expect(noStairs!.route.nodeIds).toEqual(['n1', 'n3', 'n4', 'n2']);
    expect(new Set(state.options.map((o) => o.signature)).size).toBe(state.options.length);
  });

  it('지도에서 고른 점(point) 끝에도 후보를 만든다', async () => {
    const runtime = await stairsOrDetour();
    const state = computeRouteOptions(runtime, { from: { kind: 'point', lat: 37.0, lng: 127.00001 }, to: { kind: 'point', lat: 37.0, lng: 127.00049 } });

    expect(state.status).toBe('ok');
    expect(state.options.length).toBeGreaterThanOrEqual(1);
    expect(new Set(state.options.map((o) => o.signature)).size).toBe(state.options.length);
  });

  it('길이 하나뿐이면 후보 1개와 single=true', async () => {
    const runtime = await singlePath();
    const state = computeRouteOptions(runtime, nodeRequest);

    expect(state.status).toBe('ok');
    expect(state.options).toHaveLength(1);
    expect(state.options[0]!.id).toBe('fastest');
    expect(state.single).toBe(true);
  });

  it('출발·도착이 없으면 idle, 캠퍼스가 없으면 error, 모든 세트가 실패하면 첫 실패 메시지', async () => {
    expect(computeRouteOptions(null, { from: null, to: null })).toEqual({ status: 'idle', options: [], single: false, message: null });
    expect(computeRouteOptions(null, nodeRequest).status).toBe('error');

    const runtime = await stairsOrDetour();
    const missing = computeRouteOptions(runtime, { from: { kind: 'node', nodeId: 'nope' }, to: { kind: 'node', nodeId: 'n2' } });
    expect(missing.status).toBe('not-found');
    expect(missing.options).toEqual([]);
    expect(missing.message).toBe('고른 지점을 캠퍼스 데이터에서 찾지 못했습니다.');
  });
});

describe('routeDiffLine', () => {
  it('계단 수와 경사 정도(급경사/경사 보통/경사 완만)를 한 줄로 준다', async () => {
    const options = computeRouteOptions(await stairsOrDetour(), nodeRequest).options;
    expect(options[0]!.diffLine).toBe('계단 1곳 · 경사 완만');
    expect(options[1]!.diffLine).toBe('계단 0곳 · 경사 완만');

    const steep = computeRouteOptions(await singlePath(), nodeRequest).options[0]!;
    expect(steep.diffLine).toBe('계단 0곳 · 급경사');
    expect(routeDiffLine({ ...steep.route, slopeWarnings: [{ ...steep.route.slopeWarnings[0]!, gradeClass: 'caution' }] })).toBe('계단 0곳 · 경사 보통');
  });
});

describe('routeSignatureOf', () => {
  const view = (polyline: CampusRouteView['polyline'], nodeIds: string[]) => ({ polyline, nodeIds }) as CampusRouteView;

  it('경로선 좌표를 소수 5자리로 반올림해 같은 선이면 같은 값, 선이나 지점이 다르면 다른 값', () => {
    const base = routeSignatureOf(view([{ lat: 37.0, lng: 127.0 }, { lat: 37.0005, lng: 127.0 }], ['a', 'b']));
    expect(base).toMatch(/^[0-9a-f]{8}$/);
    // 소수 6자리 아래 차이(약 0.1m)는 같은 선으로 본다.
    expect(routeSignatureOf(view([{ lat: 37.000001, lng: 127.000001 }, { lat: 37.0005, lng: 127.0 }], ['a', 'b']))).toBe(base);
    expect(routeSignatureOf(view([{ lat: 37.0, lng: 127.0 }, { lat: 37.0006, lng: 127.0 }], ['a', 'b']))).not.toBe(base);
    expect(routeSignatureOf(view([{ lat: 37.0, lng: 127.0 }, { lat: 37.0005, lng: 127.0 }], ['a', 'c']))).not.toBe(base);
  });
});

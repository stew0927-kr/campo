// 「오르막 적은 길」 후보(2026-12-12, 코어 elevator_first 가중치 세트): 언덕 위 건물 합성 번들에서
// 완만한 야외 오르막 대신 1층으로 들어가 엘리베이터로 2층에 오르는 길이 별도 후보 카드로 뜨는지 본다.
// RouteChoices는 routeOptionCards.test.ts와 같은 방식(react-native를 div로 바꾸고 renderToStaticMarkup)으로 그린다.
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
vi.mock('../src/ui/festivalIcon.ts', () => ({ FESTIVAL_ICON_OFF: { uri: 'festival-test-icon' } }));
vi.mock('expo-image', () => ({ Image: () => null }));
vi.mock('react', async () => {
  const { createRequire } = await import('node:module');
  return createRequire(new URL('../../../package.json', import.meta.url))('react');
});
vi.mock('react-native', async () => {
  const { createElement } = await import('react');
  const box = ({ children, accessibilityLabel }: { children?: ReactNode; accessibilityLabel?: string }) => createElement('div', { 'data-label': accessibilityLabel }, children);
  return {
    View: box, Text: box, ScrollView: box, KeyboardAvoidingView: box,
    Pressable: ({ children, accessibilityLabel }: { children?: ReactNode; accessibilityLabel?: string }) => createElement('div', { 'data-label': accessibilityLabel }, children),
    TextInput: () => null, FlatList: () => null,
    useWindowDimensions: () => ({ width: 390, height: 844, fontScale: 1, scale: 1 }),
    ActivityIndicator: box, StyleSheet: { create: (value: unknown) => value }, Platform: { OS: 'android' },
    Animated: { View: box, Value: class { constructor(public v: number) {} setValue(v: number) { this.v = v; } }, spring: () => ({ start: () => undefined }) },
    PanResponder: { create: () => ({ panHandlers: {} }) },
  };
});
import { ELEVATOR_BOARD_SEC } from '@campo/core';
import { RouteChoices } from '../src/features/map/MapChrome.tsx';
import { loadBundledCampus } from '../src/campus/loadBundledCampus.ts';
import { computeRouteOptions, type RouteOptionsState } from '../src/route/routeOptions.ts';
import { META, bundleFrom, edgeFeature, nodeFeature } from './helpers.ts';

/** 미터 좌표(x 동쪽, y 북쪽) → [lng, lat]. */
const p = (x: number, y: number): [number, number] => [127.0 + x / 88_800, 37.0 + y / 111_000];
const at = { G: p(0, 0), T: p(40, 0), D1: p(20, -10), H1: p(40, -10), S: p(45, -10), H2: p(50, 0) };

/**
 * G → H2(언덕 위 건물 2층 복도) 두 길:
 *  ① G → T 40 m 야외 오르막(1.9 m, 약 4.75 % — 완만) → 2층 출입문 → H2
 *  ② G → D1 평지 → 1층 출입문 → H1 → 엘리베이터 1층 → 2층 → H2
 */
const hillBuilding = () =>
  loadBundledCampus(
    bundleFrom(META, [
      nodeFeature('G', ...at.G),
      nodeFeature('T', ...at.T),
      nodeFeature('D1', ...at.D1),
      nodeFeature('H1', ...at.H1, { node_type: 'corridor' }),
      nodeFeature('S1', ...at.S, { node_type: 'elevator_stop', elevator_id: 'EV1' }),
      nodeFeature('S2', ...at.S, { node_type: 'elevator_stop', elevator_id: 'EV1' }),
      nodeFeature('H2', ...at.H2, { node_type: 'corridor' }),
      edgeFeature('e_hill', 'G', 'T', [at.G, at.T], { elev_diff_m: 1.9 }),
      edgeFeature('e_door2', 'T', 'H2', [at.T, at.H2], { edge_type: 'portal', flat_exact: true }),
      edgeFeature('e_flat', 'G', 'D1', [at.G, at.D1], { flat_exact: true }),
      edgeFeature('e_door1', 'D1', 'H1', [at.D1, at.H1], { edge_type: 'portal', flat_exact: true }),
      edgeFeature('e_to_lift', 'H1', 'S1', [at.H1, at.S], { highway: 'corridor', edge_type: 'indoor' }),
      edgeFeature('e_lift', 'S1', 'S2', [at.S, at.S], { highway: 'elevator', edge_type: 'indoor' }),
      edgeFeature('e_from_lift', 'S2', 'H2', [at.S, at.H2], { highway: 'corridor', edge_type: 'indoor' }),
    ]),
  );

const request = { from: { kind: 'node' as const, nodeId: 'G' }, to: { kind: 'node' as const, nodeId: 'H2' } };
const render = (state: RouteOptionsState) => renderToStaticMarkup(createElement(RouteChoices, {
  state, wheelchair: false, selectedId: null, custom: false, mode: 'shortest',
  onSelect: () => undefined, onMode: () => undefined, onWheelchairOff: () => undefined,
}));

describe('오르막 적은 길 후보', () => {
  it('완만한 야외 오르막 대신 엘리베이터로 오르는 길이 별도 후보 카드로 뜨고, 40초 대기는 시간에 그대로 남는다', async () => {
    const runtime = await hillBuilding();
    const state = computeRouteOptions(runtime, request);

    expect(state.status).toBe('ok');
    // 계단이 없어 no_stairs는 가장 빠른 길(오르막)과 같은 길 → 합쳐진다. 오르막 적은 길만 다른 길이다.
    expect(state.options.map((o) => o.id)).toEqual(['fastest', 'elevator_first']);
    const [fastest, low] = state.options;
    expect(fastest!.route.nodeIds).toEqual(['G', 'T', 'H2']);
    expect(low!.label).toBe('오르막 적은 길');
    expect(low!.route.nodeIds).toEqual(['G', 'D1', 'H1', 'S1', 'S2', 'H2']);
    expect(low!.route.timeSec).toBeGreaterThan(fastest!.route.timeSec + ELEVATOR_BOARD_SEC / 2);

    const html = render(state);
    expect(html).toContain('data-label="경로 후보 오르막 적은 길,');
    expect(html.split('data-label="경로 후보 ').length - 1).toBe(2);
    // 카드 이름은 이동 방식 칩('엘리베이터 우선')과 겹치지 않는다.
    expect(html).not.toContain('data-label="경로 후보 엘리베이터 우선');
  });
});

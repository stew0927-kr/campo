// R3 3-2 실데이터 회귀: 실제 데이터(data/campuses/hanyang-seoul)에서 만든 번들로 "후보 수만큼만 카드가 뜬다(5개 고정 금지)"를 고정한다.
// 번들은 다른 테스트처럼 helpers.ts의 bundleOf로 데이터 디렉터리에서 직접 만든다. 고른 장소 이름이 데이터에서 사라지면
// 조용히 넘어가지 않고 실패한다 — 데이터가 바뀐 것을 알 수 있게.
// RouteChoices는 routeOptionCards.test.ts와 같은 방식(react-native를 div로 바꾸고 renderToStaticMarkup)으로 그린다.
import { fileURLToPath } from 'node:url';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { WEIGHT_SET_LIST } from '@campo/core';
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
import { ROUTE_SINGLE_TEXT, RouteChoices } from '../src/features/map/MapChrome.tsx';
import { loadBundledCampus } from '../src/campus/loadBundledCampus.ts';
import type { BundledCampus, CampusRuntime } from '../src/campus/types.ts';
import type { CampusPlace, CampusRouteRequest } from '../src/contracts.ts';
import { computeRoute } from '../src/route/routeEngine.ts';
import { computeRouteOptions, routeSignatureOf, type RouteOptionsState } from '../src/route/routeOptions.ts';
import { bundleOf } from './helpers.ts';

const REAL_DIR = fileURLToPath(new URL('../../../data/campuses/hanyang-seoul', import.meta.url));
const CARD = 'data-label="경로 후보 ';
const count = (html: string, needle: string) => html.split(needle).length - 1;

let bundle: BundledCampus;
let runtime: CampusRuntime;

beforeAll(async () => {
  bundle = await bundleOf(REAL_DIR, 'hanyang-seoul');
  runtime = loadBundledCampus(bundle);
});

/**
 * 건물 이름 + 장소 이름(+층)으로 실제 장소를 고른다. 못 찾으면 실패(데이터가 바뀐 것).
 * `doors`는 그 강의실의 문 수: 제1공학관 4층 강의실은 앞문·뒷문 두 개라 이름이 같은 장소가 둘이다. 그때는 places 순서
 * (이름, 그다음 id)로 첫 문을 쓴다 — id가 데이터에 고정이라 매번 같은 문이다.
 */
function placeIn(buildingName: string, placeName: string, level: number, doors = 1): CampusPlace {
  const building = runtime.buildings.find((b) => b.name === buildingName);
  expect(building, `건물 「${buildingName}」을 데이터에서 찾지 못했습니다`).toBeDefined();
  const hits = runtime.places.filter((p) => p.buildingId === building!.id && p.name === placeName && p.level === level);
  expect(hits.map((p) => p.id), `「${buildingName} ${level}층 ${placeName}」이 데이터에 ${doors}곳 있어야 합니다`).toHaveLength(doors);
  return hits[0]!;
}
const between = (from: CampusPlace, to: CampusPlace): CampusRouteRequest =>
  ({ from: { kind: 'node', nodeId: from.id }, to: { kind: 'node', nodeId: to.id } });
const render = (state: RouteOptionsState) => renderToStaticMarkup(createElement(RouteChoices, {
  state, wheelchair: false, selectedId: null, custom: false, mode: 'shortest',
  onSelect: () => undefined, onMode: () => undefined, onWheelchairOff: () => undefined,
}));
/** 세트마다 따로 길을 찾아 서로 다른 경로선(signature)의 수를 센다 — computeRouteOptions의 중복 제거와 독립적인 기대값. */
function distinctRouteCount(request: CampusRouteRequest): number {
  const signatures = new Set<string>();
  for (const weights of WEIGHT_SET_LIST) {
    const state = computeRoute(runtime, request, weights);
    if (state.status === 'ok' && state.route !== null) signatures.add(routeSignatureOf(state.route));
  }
  return signatures.size;
}

describe('실제 데이터에서 만든 번들(hanyang-seoul)', () => {
  it('번들은 한양대 서울캠퍼스이고, edge에 폭(width_m)·조명(lit) 필드가 없다(그래서 큰길 위주는 가장 빠른 길과 합쳐진다)', () => {
    expect(bundle.campus).toBe('hanyang-seoul');
    const text = bundle.files.map((f) => f.text).join('\n');
    expect(text).not.toContain('"width_m"');
    expect(text).not.toContain('"lit"');
  });
});

describe('제1공학관 401호(4층) → 공업센터 303호 강의실(3층): 실제로 갈리는 후보 2개 = 카드 2장', () => {
  let state: RouteOptionsState;
  let request: CampusRouteRequest;
  beforeAll(() => {
    request = between(placeIn('제1공학관', '401호', 4, 2), placeIn('공업센터', '303호 강의실', 3));
    state = computeRouteOptions(runtime, request);
  });

  it('후보는 2~3개이고 signature가 서로 다르다', () => {
    expect(state.status).toBe('ok');
    expect(state.options.length).toBeGreaterThanOrEqual(2);
    expect(state.options.length).toBeLessThanOrEqual(3);
    const signatures = state.options.map((o) => o.signature);
    expect(new Set(signatures).size).toBe(signatures.length);
    expect(state.single).toBe(false);
  });

  it('갈리는 길은 계단 길·계단 없는 길 두 개뿐이라 후보도 정확히 2개(큰길 위주는 폭 데이터가 없어 가장 빠른 길과 합쳐짐)', () => {
    expect(distinctRouteCount(request)).toBe(2);
    expect(state.options).toHaveLength(2);
    expect(state.options.map((o) => o.id)).toEqual(['fastest', 'no_stairs']);
    const [fastest, noStairs] = state.options;
    expect(fastest!.route.stairsCount).toBeGreaterThan(0);
    expect(noStairs!.route.stairsCount).toBe(0);
  });

  it('RouteChoices 카드 수 = 후보 수(5개 고정 아님), 선택 카드는 1장, 옛 5버튼 그리드 없이 접힌 「세부 선택」만', () => {
    const html = render(state);
    expect(count(html, CARD)).toBe(state.options.length);
    expect(count(html, CARD)).not.toBe(5);
    expect(count(html, ', 선택됨"')).toBe(1);
    expect(html).toContain(`${CARD}가장 빠른 길, `);
    expect(html).not.toContain(ROUTE_SINGLE_TEXT);
    // 옛 5버튼 그리드(ModeChips·modeGrid)와 그 버튼 이름이 없다. 세부 선택은 기본 접힘.
    expect(html).not.toContain('ModeChips');
    expect(html).not.toContain('modeGrid');
    expect(html).not.toContain('data-label="이동 방식"');
    expect(html).not.toContain('계단 최소');
    expect(html).not.toContain('엘리베이터 우선');
    expect(count(html, 'data-label="세부 선택"')).toBe(1);
    expect(html).not.toContain('세부 선택 접기');
  });
});

describe('공업센터 303호 강의실 → 304호 강의실(같은 3층 복도): 실제로 후보가 1개뿐', () => {
  it('세트 넷(2026-12-12 오르막 적은 길 추가)이 모두 같은 길이라 후보 1개 → 카드 0장 + 「현재는 한 가지 경로만 제공합니다」 한 줄', () => {
    const request = between(placeIn('공업센터', '303호 강의실', 3), placeIn('공업센터', '304호 강의실', 3));
    const state = computeRouteOptions(runtime, request);
    expect(state.status).toBe('ok');
    expect(distinctRouteCount(request)).toBe(1);
    expect(state.options).toHaveLength(1);
    expect(state.single).toBe(true);
    const html = render(state);
    expect(count(html, CARD)).toBe(0);
    expect(count(html, ROUTE_SINGLE_TEXT)).toBe(1);
    expect(html).not.toContain('세부 선택');
  });
});

// 2026-12-12 오르막 적은 길(elevator_first) 후보: 실데이터 스캔(건물·층마다 장소 하나, 240쌍) 중 32쌍에서 따로 갈렸다.
// 갈리는 이유는 실데이터에서는 계단 → 엘리베이터다(가장 빠른 길과 같은 12.5% 경사 한 곳은 둘 다 지난다 — 그 경사를
// 피하는 계단 없는 길은 급경사 다섯 곳을 도는 먼 길이다).
describe('제2공학관 202호 강의실(2층) → 제1공학관 401호(4층): 오르막 적은 길이 세 번째 카드로 뜬다', () => {
  it('가장 빠른 길·계단 없는 길·오르막 적은 길 3개, 오르막 적은 길은 엘리베이터를 타고 계단이 가장 빠른 길보다 적다', () => {
    const request = between(placeIn('제2공학관', '202호 강의실', 2), placeIn('제1공학관', '401호', 4, 2));
    const state = computeRouteOptions(runtime, request);
    expect(state.status).toBe('ok');
    expect(state.options.map((o) => o.id)).toEqual(['fastest', 'no_stairs', 'elevator_first']);
    expect(distinctRouteCount(request)).toBe(3);
    const fastest = state.options[0]!;
    const low = state.options[2]!;
    expect(low.label).toBe('오르막 적은 길');
    expect(low.route.stairsCount).toBeLessThan(fastest.route.stairsCount);
    expect(low.route.floorChanges.map((f) => f.kind)).toContain('elevator');
    const html = render(state);
    expect(count(html, CARD)).toBe(3);
    expect(html).toContain(`${CARD}오르막 적은 길,`);
  });
});

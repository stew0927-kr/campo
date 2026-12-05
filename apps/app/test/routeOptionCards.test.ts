// R3 Task 5(a): 경로 결과 시트의 후보 카드 · 한 가지 경로 안내 · 휠체어 필터 · 접힌 「세부 선택」.
// appScreens.test.ts와 같은 방식(react-native를 div로 바꾸고 renderToStaticMarkup, 누를 수 있는 것은 pressHandlers에 모은다).
import { readFileSync } from 'node:fs';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
const pressHandlers = vi.hoisted(() => new Map<string, () => void>());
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
    Pressable: ({ children, accessibilityLabel, onPress }: { children?: ReactNode; accessibilityLabel?: string; onPress?: () => void }) => {
      if (onPress && accessibilityLabel) pressHandlers.set(accessibilityLabel, onPress);
      return createElement('div', { 'data-label': accessibilityLabel }, children);
    },
    TextInput: () => null, FlatList: () => null,
    useWindowDimensions: () => ({ width: 390, height: 844, fontScale: 1, scale: 1 }),
    ActivityIndicator: box, StyleSheet: { create: (value: unknown) => value }, Platform: { OS: 'android' },
    Animated: { View: box, Value: class { constructor(public v: number) {} setValue(v: number) { this.v = v; } }, spring: () => ({ start: () => undefined }) },
    PanResponder: { create: () => ({ panHandlers: {} }) },
  };
});
import { ROUTE_SINGLE_TEXT, ROUTE_WHEELCHAIR_NONE_TEXT, ROUTE_WHEELCHAIR_ONE_TEXT, RouteChoices } from '../src/features/map/MapChrome.tsx';
import type { RouteOptionView, RouteOptionsState } from '../src/route/routeOptions.ts';
import type { CampusRouteView } from '../src/contracts.ts';
import type { WeightSetId } from '@campo/core';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const option = (id: WeightSetId, label: string, timeSec: number, distanceM: number, diffLine: string): RouteOptionView =>
  ({ id, label, route: { timeSec, distanceM } as CampusRouteView, signature: id, diffLine });
const FAST = option('fastest', '가장 빠른 길', 600, 712, '계단 2곳 · 경사 보통');
const FLAT = option('no_stairs', '계단 없는 길', 780, 905, '계단 0곳 · 경사 완만');
const WIDE = option('wide_road', '큰길 위주', 690, 820, '계단 1곳 · 경사 완만');
const ok = (options: RouteOptionView[]): RouteOptionsState => ({ status: 'ok', options, single: options.length === 1, message: null });
const CARD = 'data-label="경로 후보 ';
const count = (html: string, needle: string) => html.split(needle).length - 1;

function render(state: RouteOptionsState, extra: Partial<{ wheelchair: boolean; selectedId: WeightSetId | null; custom: boolean; onSelect: (id: WeightSetId) => void; onWheelchairOff: () => void }> = {}) {
  return renderToStaticMarkup(createElement(RouteChoices, {
    state, wheelchair: extra.wheelchair ?? false, selectedId: extra.selectedId ?? null, custom: extra.custom ?? false, mode: 'shortest',
    onSelect: extra.onSelect ?? (() => undefined), onMode: () => undefined, onWheelchairOff: extra.onWheelchairOff ?? (() => undefined),
  }));
}

beforeEach(() => pressHandlers.clear());

describe('(가) 후보 카드 수와 한 가지 경로 안내', () => {
  it('후보가 2개면 카드가 정확히 2장이고, 한 가지 경로 안내는 없다', () => {
    const html = render(ok([FAST, FLAT]));
    expect(count(html, CARD)).toBe(2);
    expect(html).not.toContain(ROUTE_SINGLE_TEXT);
    // 카드: 이름 · 큰 숫자 분 · 거리 · 차이 한 줄. 첫 후보가 기본 선택.
    expect(html).toContain('data-label="경로 후보 가장 빠른 길, 10분, 712m, 계단 2곳 · 경사 보통, 선택됨"');
    expect(html).toContain('data-label="경로 후보 계단 없는 길, 13분, 905m, 계단 0곳 · 경사 완만"');
  });
  it('후보가 1개면 카드 없이 「현재는 한 가지 경로만 제공합니다」 한 줄만(세부 선택도 없다)', () => {
    const html = render(ok([FAST]));
    expect(count(html, CARD)).toBe(0);
    expect(html).toContain('현재는 한 가지 경로만 제공합니다');
    expect(html).not.toContain('세부 선택');
  });
  it('카드를 누르면 그 후보 id로 고른다, 고른 카드만 「선택됨」', () => {
    const onSelect = vi.fn();
    const html = render(ok([FAST, FLAT, WIDE]), { selectedId: 'wide_road', onSelect });
    expect(count(html, CARD)).toBe(3);
    expect(count(html, ', 선택됨"')).toBe(1);
    expect(html).toContain('큰길 위주, 12분, 820m, 계단 1곳 · 경사 완만, 선택됨');
    pressHandlers.get('경로 후보 계단 없는 길, 13분, 905m, 계단 0곳 · 경사 완만')!();
    expect(onSelect).toHaveBeenCalledWith('no_stairs');
  });
});

describe('휠체어 필터', () => {
  it('켜서 후보가 1개만 남으면 카드 없이 「휠체어 경로」 한 줄 + 「해제」, 한 가지 경로 안내는 없다', () => {
    const onWheelchairOff = vi.fn();
    const html = render(ok([FAST, FLAT, WIDE]), { wheelchair: true, onWheelchairOff });
    expect(count(html, CARD)).toBe(0);
    expect(html).toContain(ROUTE_WHEELCHAIR_ONE_TEXT);
    expect(html).toContain('해제');
    expect(html).not.toContain(ROUTE_SINGLE_TEXT);
    expect(html).not.toContain(ROUTE_WHEELCHAIR_NONE_TEXT);
    expect(html).not.toContain('세부 선택');
    pressHandlers.get('휠체어 경로 해제')!();
    expect(onWheelchairOff).toHaveBeenCalledTimes(1);
  });
  it('후보 1개 + 휠체어 꺼짐이면 지금처럼 한 가지 경로 안내만', () => {
    const html = render(ok([FLAT]));
    expect(html).toContain(ROUTE_SINGLE_TEXT);
    expect(html).not.toContain(ROUTE_WHEELCHAIR_ONE_TEXT);
    expect(html).not.toContain('해제');
    expect(pressHandlers.has('휠체어 경로 해제')).toBe(false);
  });
  it('계단 없는 길 후보가 없으면 「휠체어 경로를 찾지 못했습니다」 한 줄', () => {
    const html = render(ok([FAST, WIDE]), { wheelchair: true });
    expect(count(html, CARD)).toBe(0);
    expect(html).toContain(ROUTE_WHEELCHAIR_NONE_TEXT);
    expect(html).not.toContain(ROUTE_SINGLE_TEXT);
    expect(html).not.toContain('해제');
  });
});

describe('(나) 다섯 이동 방식은 「세부 선택」 뒤로 접혀 있다', () => {
  it('경로 결과 화면 HTML에 「계단 최소」「엘리베이터 우선」이 없고 「세부 선택」 버튼만 있다', () => {
    const html = render(ok([FAST, FLAT]));
    expect(html).not.toContain('계단 최소');
    expect(html).not.toContain('엘리베이터 우선');
    expect(html).toContain('data-label="세부 선택"');
    expect(pressHandlers.has('세부 선택')).toBe(true);
  });
  it('계획 화면(후보 없음)도 같은 규칙: 카드 없이 접힌 세부 선택만', () => {
    const html = render({ status: 'idle', options: [], single: false, message: null });
    expect(count(html, CARD)).toBe(0);
    expect(html).not.toContain('계단 최소');
    expect(html).toContain('data-label="세부 선택"');
  });
  it('세부 선택에서 고른 상태(custom)면 펼쳐 둔 채 그 방식이 선택이고 카드는 고른 것이 없다', () => {
    const html = render(ok([FAST, FLAT]), { custom: true });
    expect(html).toContain('엘리베이터 우선');
    expect(count(html, ', 선택됨"')).toBe(0);
  });
  it('MapScreen의 경로·계획 시트는 RouteChoices를 쓰고 ModeChips(5버튼 그리드)는 남아 있지 않다', () => {
    const screen = read('../src/features/map/MapScreen.tsx');
    expect(screen).not.toContain('ModeChips');
    expect(count(screen, '<RouteChoices ')).toBe(2);
    expect(screen).toContain('useCampusRouteOptions(data.runtime, restroom ? null : request)');
  });
});

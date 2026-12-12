// 축제 지도 게이트 강조·회색 잔상·선택 핀·장소 점·`축제` 칩 아이콘.
// 실제 오버레이(data/campuses/hanyang-seoul-festival)와 축제 지도 보행 지점(일반 지도 + 오버레이 nodes/edges)으로 확인한다. RN·MapLibre는 import하지 않는다.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseFestivalOverlay } from '@campo/core';
import {
  DIM_LIGHTEN, DIM_SATURATION, dimColor, festivalNodeFor, festivalOverlayFrame, gateIdForNodes, gateIdForQueueName, gateIdForRoute, hidesSelectedPin,
} from '../src/features/festival/overlay.ts';
import { festivalOutdoorText } from './helpers.ts';
import { DIM_OPACITY, DIM_WIDTH_FACTOR, festivalLayerPaints } from '../src/features/map/festivalLayers.ts';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const overlay = parseFestivalOverlay(JSON.parse(read('../../../data/campuses/hanyang-seoul-festival/festival-overlay.json'))).overlay!;
const OUTDOOR = JSON.parse(festivalOutdoorText()) as {
  features: { id: string; geometry: { type: string; coordinates: number[] }; properties: { building_id?: string | null; name?: string } }[];
};
const nodes = new Map(OUTDOOR.features.filter((f) => f.geometry.type === 'Point').map((f) => [f.id, f] as const));
const nameOf = (id: string) => nodes.get(id)?.properties.name ?? null;

const BOOTH_NAME = '말랑하냥 : 수제 슬라임 공방';
const GATE_C_NODE = 'n_out_es2qym';
const QUEUE_PURPLE_START = 'n_out_gbebq7';

describe('부스로 길찾기할 때 게이트를 고른 것으로 오판하지 않는다', () => {
  // 부스에는 지도 지점이 없어 가장 가까운 바깥 보행 지점으로 길을 찾는다(festivalNodeFor). 저장소 그래프에서는 n_out_55bcp5,
  // 실기기(원격 축제 번들)에서는 GATE C 지점(n_out_es2qym)이 걸렸다. 옛 판정은 그 지점 id만 보고 GATE C를 골랐다.
  const snapped = festivalNodeFor(overlay, nodes, { nodeId: null, name: BOOTH_NAME, searchTerm: BOOTH_NAME })!;

  it('대신 찾은 지점이 게이트 지점이면 옛 판정(gateIdForNodes)은 GATE C를 고른다 — 원인 재현', () => {
    expect(snapped).toMatch(/^n_out_/);
    expect(gateIdForNodes(overlay, [GATE_C_NODE])).toBe('gate-c');
  });

  it('부스가 도착지(출발지 제1공학관)면 selectedGateId는 null — 저장소 그래프의 지점이든 GATE C 지점이든', () => {
    const from = { id: 'n_out_somewhere', name: '제1공학관' };
    for (const id of [snapped, GATE_C_NODE]) {
      const to = { id, name: BOOTH_NAME };
      expect(gateIdForRoute(overlay, [to, from])).toBeNull();
      expect(gateIdForRoute(overlay, [from, to])).toBeNull();
      const frame = festivalOverlayFrame(overlay, gateIdForRoute(overlay, [to, from]));
      expect(frame.gates.every((gate) => !gate.dim)).toBe(true);
      expect(frame.collection.features.every((f) => f.properties.dim === 0)).toBe(true);
    }
  });

  it('부스가 출발지여도, 무대로 길찾기해도 null', () => {
    expect(gateIdForRoute(overlay, [{ id: 'n_out_x', name: '제2공학관' }, { id: GATE_C_NODE, name: BOOTH_NAME }])).toBeNull();
    const stage = festivalNodeFor(overlay, nodes, { nodeId: null, name: '메인 무대(노천극장)', searchTerm: '노천극장' });
    expect(gateIdForRoute(overlay, [{ id: stage, name: '메인 무대(노천극장)' }, null])).toBeNull();
  });

  it('게이트·대기열 지점 자체면 그 게이트', () => {
    // 지도에서 게이트 점을 고르거나 게이트 카드의 출발·도착(chooseGate): 지점 이름은 데이터 그대로("프렌드존 GateC").
    expect(gateIdForRoute(overlay, [{ id: GATE_C_NODE, name: nameOf(GATE_C_NODE) }, { id: 'n_out_x', name: '제1공학관' }])).toBe('gate-c');
    expect(gateIdForRoute(overlay, [{ id: 'n_out_okpk39', name: nameOf('n_out_okpk39') }])).toBe('gate-a');
    expect(gateIdForRoute(overlay, [{ id: 'n_out_j0ij6x', name: nameOf('n_out_j0ij6x') }])).toBe('gate-b');
    // 대기열 동선: 대기열 시작 지점 → 게이트.
    expect(gateIdForRoute(overlay, [{ id: GATE_C_NODE, name: '보라 대기열' }, { id: QUEUE_PURPLE_START, name: nameOf(QUEUE_PURPLE_START) }])).toBe('gate-c');
    expect(gateIdForRoute(overlay, [null, { id: QUEUE_PURPLE_START, name: nameOf(QUEUE_PURPLE_START) }])).toBe('gate-c');
    // 지점이 없는 게이트(좌표 장소): 이름으로.
    expect(gateIdForRoute(overlay, [{ id: 'point:127.04,37.55', name: '한양존 GATE A' }])).toBe('gate-a');
    expect(gateIdForRoute(overlay, [{ id: 'point:127.04,37.55', name: 'GATE C' }])).toBe('gate-c');
  });

  it('대기열 이름으로 게이트를 찾는다', () => {
    expect(gateIdForQueueName(overlay, '보라 대기열')).toBe('gate-c');
    expect(gateIdForQueueName(overlay, '노랑 대기열')).toBe('gate-a');
    expect(gateIdForQueueName(overlay, '백남학술정보관·제1공학관 쪽 대기열')).toBe('gate-b');
    expect(gateIdForQueueName(overlay, '프렌즈존 GATE C 대기열')).toBe('gate-c');
    expect(gateIdForQueueName(overlay, '제1공학관')).toBeNull();
    expect(gateIdForQueueName(null, '보라 대기열')).toBeNull();
  });

  it('일반 장소·빈 값은 null', () => {
    expect(gateIdForRoute(overlay, [{ id: 'n_out_x', name: '본관' }, { id: 'n_out_y', name: '제1공학관' }])).toBeNull();
    expect(gateIdForRoute(overlay, [null, undefined])).toBeNull();
    expect(gateIdForRoute(null, [{ id: GATE_C_NODE, name: 'GATE C' }])).toBeNull();
  });

  it('MapScreen은 지점 id만 보는 옛 판정 대신 gateIdForRoute를 쓰고, 대신 찾은 부스 목적지에는 부스 이름을 붙인다', () => {
    const screen = read('../src/features/map/MapScreen.tsx');
    expect(screen).toContain('gateFocus ?? gateIdForRoute(overlayDrawn, [to, from])');
    expect(screen).not.toContain('gateIdForNodes(overlayDrawn');
    expect(screen).toContain("setTo(snapped ? { ...resolved.place, name: target.name } : resolved.place)");
  });
});

describe('게이트를 고를 때 선택 핀을 감춘다', () => {
  it('게이트를 눌렀거나 게이트·대기열 지점을 고르면 감추고, 다른 장소는 그대로', () => {
    expect(hidesSelectedPin(overlay, 'gate-b', null)).toBe(true);
    expect(hidesSelectedPin(overlay, null, 'n_out_j0ij6x')).toBe(true);
    expect(hidesSelectedPin(overlay, null, QUEUE_PURPLE_START)).toBe(true);
    expect(hidesSelectedPin(overlay, null, 'n_out_somewhere')).toBe(false);
    expect(hidesSelectedPin(overlay, null, null)).toBe(false);
    // 축제 지도가 꺼져 있으면(오버레이 없음) 핀 동작은 원래대로.
    expect(hidesSelectedPin(null, 'gate-b', 'n_out_j0ij6x')).toBe(false);
  });

  it('지도는 hideSelectedPin일 때 선택 핀을 그리지 않는다', () => {
    const map = read('../src/features/map/CampusMap.tsx');
    expect(map).toContain('{selected && !hideSelectedPin && visible(selected)');
    expect(read('../src/features/map/MapScreen.tsx')).toContain('hideSelectedPin={hideSelectedPin}');
  });
});

describe('고르지 않은 게이트는 거의 회색 잔상', () => {
  const sat = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    return max === 0 ? 0 : (max - min) / max;
  };

  it('채도 비율은 0.05~0.08, 결과 색은 거의 무채색', () => {
    expect(DIM_SATURATION).toBeGreaterThanOrEqual(0.05);
    expect(DIM_SATURATION).toBeLessThanOrEqual(0.08);
    expect(DIM_LIGHTEN).toBeGreaterThan(0);
    for (const gate of overlay.gates) expect(sat(dimColor(gate.color))).toBeLessThan(0.08);
  });

  it('dim 불투명도·폭은 예전(0.14/0.3/0.32/0.3/0.34/0.45, 0.7배)보다 낮다', () => {
    expect(DIM_OPACITY.boothFill).toBeLessThan(0.14);
    expect(DIM_OPACITY.boothLine).toBeLessThan(0.3);
    expect(DIM_OPACITY.queueLine).toBeLessThan(0.32);
    expect(DIM_OPACITY.queueGap).toBeLessThan(0.3);
    expect(DIM_OPACITY.queueDot).toBeLessThan(0.34);
    expect(DIM_OPACITY.gate).toBeLessThan(0.45);
    expect(DIM_WIDTH_FACTOR[2]).toBeLessThan(0.7);
    const paints = festivalLayerPaints(37.556);
    expect(paints.gate['circle-stroke-opacity']).toEqual(['case', ['==', ['get', 'dim'], 1], DIM_OPACITY.gateStroke, 1]);
  });

  it('게이트 이름표의 dim 모양도 회색', () => {
    const map = read('../src/features/map/CampusMap.tsx');
    expect(map).toContain('gateLabelDim: { backgroundColor: t.color.labelDimBg, borderColor: t.color.border, elevation: 0 }');
    expect(map).toContain("gateTextDim: { color: t.color.disabled, fontWeight: '600' }");
  });
});

describe('야외 장소 점과 `축제` 칩', () => {
  it('야외 장소 점은 반지름 3.75(흰 테두리 1.5), 누르는 영역은 44×44 그대로', () => {
    const map = read('../src/features/map/CampusMap.tsx');
    expect(map).toContain('const PLACE_DOT_OUTDOOR_RADIUS = 3.75;');
    expect(map).toContain("placeDotOutdoor: { 'circle-radius': PLACE_DOT_OUTDOOR_RADIUS, 'circle-color': t.color.sage, 'circle-stroke-color': 'white', 'circle-stroke-width': 1.5 }");
    expect(map).toContain('const PLACE_DOT_HITBOX = { top: 22, right: 22, bottom: 22, left: 22 };');
    expect(map).toContain('<GeoJSONSource id="app-places" data={dots} onPress={onPlaceDot} hitbox={PLACE_DOT_HITBOX}>');
    // 실내 점은 그대로.
    expect(map).toContain("placeDotIndoor: { 'circle-radius': 3.5, 'circle-color': t.color.faint, 'circle-stroke-color': 'white', 'circle-stroke-width': 1.5 }");
  });

  it('`축제` 칩 배지는 "축" 글자 대신 탭바와 같은 폭죽 아이콘을 칠해 쓰고, 스위치 접근성은 그대로', () => {
    const chrome = read('../src/features/map/MapChrome.tsx');
    const chip = chrome.slice(chrome.indexOf('export function FestivalChip'), chrome.indexOf('/** 홈 위쪽의 빠른 칩 줄'));
    expect(chip).not.toContain('>축<');
    expect(chip).toContain('source={FESTIVAL_ICON_OFF}');
    expect(chip).toContain('tintColor={on ? FESTIVAL_GLYPH_ON : FESTIVAL_GLYPH_OFF}');
    expect(chip).toContain('accessibilityRole="switch" accessibilityLabel="축제 지도"');
    expect(chip).toContain('accessibilityState={{ checked: on }}');
    expect(chrome).toContain("import { FESTIVAL_ICON_OFF } from '../../ui/festivalIcon.ts'");
    const tabBar = read('../src/ui/TabBar.tsx');
    expect(tabBar).toContain("import { FESTIVAL_ICON_OFF } from './festivalIcon.ts'");
    expect(tabBar).toContain('off: FESTIVAL_ICON_OFF');
    expect(read('../src/ui/festivalIcon.ts')).toContain("require('../../assets/tabs/festival_inactive.png')");
  });
});

// 외곽선이 겹치는 두 건물: 고른 건물(보고 있는 층의 건물, 또는 층 선택을 연 건물)이 맞히기에서 이기고 위에 그려진다.
import { describe, expect, it } from 'vitest';
import { addBuilding, createHistory, emptyState, metres, type EditState, type Position } from '@campo/core';
import { ACTIVE_EDGE_TOLERANCE_M, buildingAt } from '../src/model/building.ts';
import { defaultLevel, OUTDOOR, scopeAt, type Scope } from '../src/model/scope.ts';
import { toDisplayGeoJSON } from '../src/map/layers.ts';

const rect = (x0: number, y0: number, x1: number, y1: number): Position[][] => [[[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]];

// A is the larger one, so the old rule (smallest wins) picks B in the overlap.
const A_POLY = rect(0.0, 0.0, 0.0006, 0.0004);
const B_POLY = rect(0.0004, 0.0002, 0.0008, 0.0005);

const OVERLAP: Position = [0.0005, 0.0003];
const ONLY_A: Position = [0.0001, 0.0001];
const ONLY_B: Position = [0.0007, 0.00045];

function twoBuildings(order: 'AB' | 'BA' = 'AB'): EditState {
  const h = createHistory(emptyState());
  const a = addBuilding({ code: 'A', name: '가동', levels: [1, 2, 3], polygon: A_POLY });
  const b = addBuilding({ code: 'B', name: '나동', levels: [-1, 1, 2], polygon: B_POLY });
  for (const act of order === 'AB' ? [a, b] : [b, a]) h.perform(act);
  expect(Object.keys(h.current().buildings)).toHaveLength(2);
  return h.current();
}

describe('buildingAt: 고른 건물이 먼저', () => {
  it('겹친 곳에서는 고른 건물이 이긴다 (객체 순서·넓이와 상관없이)', () => {
    for (const order of ['AB', 'BA'] as const) {
      const st = twoBuildings(order);
      expect(Object.keys(st.buildings)).toEqual(order === 'AB' ? ['A', 'B'] : ['B', 'A']);
      expect(buildingAt(st, OVERLAP, 'bldg_B')?.id).toBe('bldg_B');
      expect(buildingAt(st, OVERLAP, 'bldg_A')?.id).toBe('bldg_A'); // A is larger and, in 'BA', later
    }
  });

  it('고른 건물 밖, 다른 건물 안을 누르면 그 다른 건물이다', () => {
    const st = twoBuildings();
    expect(buildingAt(st, ONLY_B, 'bldg_A')?.id).toBe('bldg_B');
    expect(buildingAt(st, ONLY_A, 'bldg_B')?.id).toBe('bldg_A');
  });

  it('고른 건물 안에서만 겹치지 않는 곳은 고른 건물이다', () => {
    const st = twoBuildings();
    expect(buildingAt(st, ONLY_A, 'bldg_A')?.id).toBe('bldg_A');
    expect(buildingAt(st, ONLY_B, 'bldg_B')?.id).toBe('bldg_B');
  });

  it('고른 건물이 없으면 예전 규칙: 겹친 곳에서는 작은 외곽선', () => {
    for (const order of ['AB', 'BA'] as const) {
      const st = twoBuildings(order);
      expect(buildingAt(st, OVERLAP)?.id).toBe('bldg_B');
      expect(buildingAt(st, OVERLAP, null)?.id).toBe('bldg_B');
    }
  });

  it('없는 건물 id를 넘기면 예전 규칙과 같다', () => {
    const st = twoBuildings();
    expect(buildingAt(st, OVERLAP, 'bldg_NOPE')?.id).toBe('bldg_B');
    expect(buildingAt(st, [-0.000001, 0.0001], 'bldg_NOPE')).toBeUndefined();
  });

  it('고른 건물 벽 바로 바깥(0.5 m 안)은 그 건물, 멀리(3 m)는 없음', () => {
    const st = twoBuildings();
    const wall: Position = [0, 0.0001]; // on A's west wall
    const near: Position = [-0.0000018, 0.0001];
    const far: Position = [-0.000027, 0.0001];
    const dNear = metres(wall, near);
    const dFar = metres(wall, far);
    expect(dNear).toBeGreaterThan(0.1);
    expect(dNear).toBeLessThan(ACTIVE_EDGE_TOLERANCE_M);
    expect(dFar).toBeGreaterThan(2.5);
    expect(buildingAt(st, near, 'bldg_A')?.id).toBe('bldg_A');
    expect(buildingAt(st, far, 'bldg_A')).toBeUndefined();
    // The tolerance is only for the selected building.
    expect(buildingAt(st, near)).toBeUndefined();
    expect(buildingAt(st, near, 'bldg_B')).toBeUndefined();
  });
});

describe('scopeAt: 보고 있는 층의 건물이 먼저', () => {
  it('겹친 곳을 찍으면 보고 있는 그 층, B만 있는 곳은 B의 기본 층, O 키는 바깥', () => {
    const st = twoBuildings();
    const shown: Scope = { kind: 'building', buildingId: 'bldg_A', level: 2 };
    expect(scopeAt(st, OVERLAP, shown)).toEqual(shown);
    expect(scopeAt(st, ONLY_B, shown)).toEqual({ kind: 'building', buildingId: 'bldg_B', level: defaultLevel(st.buildings['B']!) });
    expect(scopeAt(st, OVERLAP, shown, true)).toEqual(OUTDOOR);
  });

  it('바깥을 보면서 층 선택을 연 건물(activeBuildingId)도 겹친 곳에서 이긴다', () => {
    const st = twoBuildings();
    expect(scopeAt(st, OVERLAP, OUTDOOR)).toEqual({ kind: 'building', buildingId: 'bldg_B', level: defaultLevel(st.buildings['B']!) });
    expect(scopeAt(st, OVERLAP, OUTDOOR, false, 'bldg_A')).toEqual({ kind: 'building', buildingId: 'bldg_A', level: defaultLevel(st.buildings['A']!) });
    expect(scopeAt(st, OVERLAP, OUTDOOR, true, 'bldg_A')).toEqual(OUTDOOR);
  });
});

describe('toDisplayGeoJSON: 보고 있는 층의 건물을 맨 위에 그린다', () => {
  it('건물 feature 중 마지막이 보고 있는 건물이고 selected다', () => {
    for (const order of ['AB', 'BA'] as const) {
      const st = twoBuildings(order);
      const fc = toDisplayGeoJSON(st, { kind: 'building', buildingId: 'bldg_A', level: 1 });
      const buildings = fc.features.filter((f) => f.properties?.['kind'] === 'building');
      expect(buildings).toHaveLength(2);
      const last = buildings[buildings.length - 1]!;
      expect(last.id).toBe('bldg_A');
      expect(last.properties?.['selected']).toBe(true);
      expect(buildings[0]!.properties?.['selected']).toBe(false);
    }
  });

  it('바깥을 볼 때는 순서를 바꾸지 않는다', () => {
    const st = twoBuildings('BA');
    const fc = toDisplayGeoJSON(st, OUTDOOR);
    expect(fc.features.filter((f) => f.properties?.['kind'] === 'building').map((f) => f.id)).toEqual(['bldg_B', 'bldg_A']);
  });
});

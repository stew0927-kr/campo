// elevator_first('오르막 적은 길', 2026-12-12): 야외 오르막의 오른 높이에 탐색 비용을 매겨, 엘리베이터 대기 40초가
// 그대로 시간에 남아도 건물 안 엘리베이터로 고도를 올리는 길을 고르는지 본다.
import { describe, expect, it } from 'vitest';
import {
  ELEVATOR_ALIGHT_SEC,
  ELEVATOR_BOARD_SEC,
  ELEVATOR_HOP_SEC,
  ELEVATOR_UPHILL_SEC_PER_M_RISE,
  GRADE_PENALTY_SEC_PER_M,
  PROFILES,
  buildGraph,
  findRoute,
  penaltySec,
  uphillRiseM,
  uphillRisePenaltySec,
  type CampusGraph,
  type Route,
} from '../../src/index.ts';
import { findRouteOptions } from '../../src/route/alternatives.ts';
import { building, campus, edge, node } from '../routing/fixtures/audit.ts';

const OUT = { node_type: 'outdoor' };
const FOOT = { highway: 'footway', edge_type: 'outdoor' };
const FLAT = { ...FOOT, flat_exact: true };

// 언덕 위 건물 H동. 아래 길(G)에서 2층 복도(H2)로 가는 두 길:
//   ① 야외 램프 G → T(40 m, 오르막 elev_diff_m) → 2층 정문(portal) → H2
//   ② 평지 G → D1 → 1층 정문(portal) → H1 → 엘리베이터 1층 → 2층 → H2
const G = 'n_out_G';
const T = 'n_out_T';
const D1 = 'n_out_D1';
const H1 = 'n_H_1_hall';
const H2 = 'n_H_2_hall';
const S1 = 'n_H_elev_L1';
const S2 = 'n_H_elev_L2';
const RAMP = 'e_out_G__out_T';
/** A gentle (≤ GRADE_GENTLE_MAX_PCT) climb over the 40 m ramp. */
const GENTLE_M = 1.9;
const LIFT = 'e_H_elev_L1__H_elev_L2';

function hillBuilding(ramp: { highway?: string; elevDiffM: number }) {
  return campus([
    building('bldg_H', 'H동', 'H', [1, 2]),
    node(G, [0, 0], OUT),
    node(T, [40, 0], OUT),
    node(D1, [20, -10], OUT),
    node(H1, [40, -10], { node_type: 'corridor', building_id: 'bldg_H', level: 1 }),
    node(S1, [45, -10], { node_type: 'elevator_stop', elevator_id: 'H-EV1', building_id: 'bldg_H', level: 1 }),
    node(S2, [45, -10], { node_type: 'elevator_stop', elevator_id: 'H-EV1', building_id: 'bldg_H', level: 2 }),
    node(H2, [50, 0], { node_type: 'corridor', building_id: 'bldg_H', level: 2 }),
    edge(RAMP, G, T, { ...FOOT, highway: ramp.highway ?? 'footway', elev_diff_m: ramp.elevDiffM }),
    edge('e_portal_T__H_2_hall', T, H2, { highway: 'footway', edge_type: 'portal', flat_exact: true }),
    edge('e_out_G__out_D1', G, D1, FLAT),
    edge('e_portal_D1__H_1_hall', D1, H1, { highway: 'footway', edge_type: 'portal', flat_exact: true }),
    edge('e_H_1_hall__H_elev_L1', H1, S1),
    edge(LIFT, S1, S2, { highway: 'elevator', step_free: true, level_from: 1, level_to: 2 }),
    edge('e_H_elev_L2__H_2_hall', S2, H2),
  ]);
}

const found = (g: CampusGraph, profile: Parameters<typeof findRoute>[3]): Route => {
  const r = findRoute(g, G, H2, profile);
  if (!r.found) throw new Error(r.message);
  return r;
};

/** Is graph link from → to one step of the route (consecutive campus nodes)? */
const stepOf = (r: Route, from: string | number, to: string | number): boolean => {
  const i = r.nodes.indexOf(String(from));
  return i >= 0 && r.nodes[i + 1] === String(to);
};

describe('uphill rise penalty (costs.ts)', () => {
  it('elevator_first pays per metre climbed, gentle uphill too; downhill and other profiles pay nothing', () => {
    expect(ELEVATOR_BOARD_SEC).toBe(40);
    expect(uphillRiseM({ gradePct: 4, lengthM: 50 })).toBeCloseTo(2, 12);
    expect(uphillRiseM({ gradePct: -4, lengthM: 50 })).toBe(0);
    expect(uphillRisePenaltySec({ gradePct: 3, lengthM: 100 }, 'elevator_first')).toBeCloseTo(ELEVATOR_UPHILL_SEC_PER_M_RISE * 3, 9);
    expect(uphillRisePenaltySec({ gradePct: -9, lengthM: 40 }, 'elevator_first')).toBe(0);
    for (const p of PROFILES.filter((x) => x !== 'elevator_first')) {
      expect(uphillRisePenaltySec({ gradePct: 9, lengthM: 40 }, p), p).toBe(0);
    }
    const footway = { highway: 'footway' as const, step_free: true };
    // A gentle (≤ 5 %) climb has no class penalty, but elevator_first still pays for the height.
    expect(penaltySec(footway, 'elevator_first', { gradePct: 4, lengthM: 50 })).toBeCloseTo(ELEVATOR_UPHILL_SEC_PER_M_RISE * 2, 9);
    expect(penaltySec(footway, 'shortest', { gradePct: 4, lengthM: 50 })).toBe(0);
    expect(penaltySec(footway, 'step_free', { gradePct: 4, lengthM: 50 })).toBe(0);
    expect(penaltySec(footway, 'wheelchair', { gradePct: 4, lengthM: 50 })).toBe(0);
    expect(penaltySec(footway, 'elevator_first', { gradePct: -4, lengthM: 50 })).toBe(0);
    // Steep: class penalty + rise penalty.
    expect(penaltySec(footway, 'elevator_first', { gradePct: 9, lengthM: 40 }))
      .toBeCloseTo(GRADE_PENALTY_SEC_PER_M.elevator_first.steep * 40 + ELEVATOR_UPHILL_SEC_PER_M_RISE * 3.6, 9);
  });

  it('is linear: splitting a link does not change the total penalty', () => {
    const footway = { highway: 'footway' as const, step_free: true };
    for (const gradePct of [3, 6, 9, -7]) {
      const whole = penaltySec(footway, 'elevator_first', { gradePct, lengthM: 60 });
      const parts = penaltySec(footway, 'elevator_first', { gradePct, lengthM: 25 }) + penaltySec(footway, 'elevator_first', { gradePct, lengthM: 35 });
      expect(parts, `${gradePct} %`).toBeCloseTo(whole, 9);
    }
  });

  it('the lift wait is not discounted: board link time and cost are ELEVATOR_BOARD_SEC for every profile', () => {
    const g = buildGraph(hillBuilding({ elevDiffM: 3.6 }));
    let boards = 0;
    g.graph.forEachLink((l) => {
      if (l.data.kind !== 'board') return;
      boards++;
      expect(l.data.timeSec).toBe(ELEVATOR_BOARD_SEC);
      for (const p of PROFILES) expect(l.data.cost[p]).toBe(ELEVATOR_BOARD_SEC);
    });
    expect(boards).toBe(2);
  });
});

describe('elevator_first on a hill: up in the lift, not up the slope', () => {
  it('a 9 % outdoor ramp: shortest climbs it, elevator_first rides the lift and the 40 s wait stays in timeSec', () => {
    const g = buildGraph(hillBuilding({ highway: 'ramp', elevDiffM: 3.6 }));
    const short = found(g, 'shortest');
    expect(short.edgeIds[0]).toBe(RAMP);
    expect(short.slopeSegments.map((s) => s.gradeClass)).toEqual(['steep']);

    const lift = found(g, 'elevator_first');
    expect(lift.edgeIds).toContain(LIFT);
    expect(lift.edgeIds).not.toContain(RAMP);
    expect(lift.stairsCount).toBe(0);
    expect(lift.escalatorCount).toBe(0);
    expect(lift.slopeSegments).toEqual([]);
    // No outdoor link on the way climbs at all.
    g.graph.forEachLink((l) => {
      if (l.data.kind !== 'walk' || !lift.edgeIds.includes(l.data.edge.id)) return;
      if (!stepOf(lift, l.fromId, l.toId)) return;
      expect(l.data.gradePct ?? 0).toBeLessThanOrEqual(0);
    });
    // Honest time: walking + 40 s wait + 4 s ride + 3 s getting out; slower than the ramp, but cheaper to search.
    let walkSec = 0;
    g.graph.forEachLink((l) => {
      if (l.data.kind !== 'walk' || !lift.edgeIds.includes(l.data.edge.id)) return;
      if (stepOf(lift, l.fromId, l.toId)) walkSec += l.data.timeSec;
    });
    // Route.timeSec is rounded to 0.1 s.
    expect(lift.timeSec).toBeCloseTo(walkSec + ELEVATOR_BOARD_SEC + ELEVATOR_HOP_SEC + ELEVATOR_ALIGHT_SEC, 1);
    expect(lift.timeSec).toBeGreaterThan(short.timeSec);
    // The lift way has nothing to penalise: its cost is its time, 40 s wait included.
    expect(lift.cost).toBeCloseTo(lift.timeSec, 1);
  });

  it('a gentle 4.75 % climb (no class penalty) is still worth the lift for elevator_first, not for step_free', () => {
    // 40 m at about 4.75 % = 1.9 m up (2 m would be 5.0003 % over the geodesic length: already 'caution').
    const g = buildGraph(hillBuilding({ elevDiffM: GENTLE_M }));
    expect(found(g, 'shortest').edgeIds[0]).toBe(RAMP);
    expect(found(g, 'step_free').edgeIds[0]).toBe(RAMP);
    expect(found(g, 'shortest').slopeSegments).toEqual([]); // gentle: no class penalty for anyone
    expect(found(g, 'elevator_first').edgeIds).toContain(LIFT);
  });

  it('going down the hill: no rise, so elevator_first walks down like everyone else', () => {
    const g = buildGraph(hillBuilding({ elevDiffM: GENTLE_M }));
    const r = findRoute(g, H2, G, 'elevator_first');
    expect(r.found && r.edgeIds.at(-1)).toBe(RAMP);
  });
});

describe('findRouteOptions with elevator_first (오르막 적은 길)', () => {
  it('offered as its own card when it differs from fastest and no_stairs', () => {
    const g = buildGraph(hillBuilding({ elevDiffM: GENTLE_M }));
    const { options, misses } = findRouteOptions(g, G, H2);
    expect(options.map((o) => o.id)).toEqual(['fastest', 'elevator_first']);
    // no_stairs took the same gentle slope as fastest: merged away. elevator_first is the lift.
    const low = options.find((o) => o.id === 'elevator_first')!;
    expect(low.label).toBe('오르막 적은 길');
    expect(low.route.edgeIds).toContain(LIFT);
    expect(misses).toEqual([]);
  });

  it('merged into 계단 없는 길 when it gives the same way as no_stairs', () => {
    // 9 %: step_free also goes round by the lift, so elevator_first adds nothing.
    const g = buildGraph(hillBuilding({ highway: 'ramp', elevDiffM: 3.6 }));
    const { options } = findRouteOptions(g, G, H2);
    expect(options.map((o) => o.id)).toEqual(['fastest', 'no_stairs']);
    expect(options[1]!.label).toBe('계단 없는 길');
    expect(options[1]!.route.edgeIds).toContain(LIFT);
  });
});

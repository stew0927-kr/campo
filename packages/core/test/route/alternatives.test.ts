// 경로 후보 다중화(route/alternatives.ts): 가중치 세트별 탐색, signature 중복 제거, 후보 1개.
import { describe, expect, it } from 'vitest';
import { buildGraph } from '../../src/graph.ts';
import { findRouteOptions, routeSignature } from '../../src/route/alternatives.ts';
import { campus, edge, node, tower7, TOWER } from '../routing/fixtures/audit.ts';

const outdoor = { node_type: 'outdoor' };
const footway = { highway: 'footway', edge_type: 'outdoor' };

/** A → B two ways: a short straight path (N) and a longer bend (W). Widths only when given. */
function twoWays(widths: { narrow?: number; wide?: number } = {}) {
  const w = (m: number | undefined) => (m === undefined ? {} : { width_m: m });
  return buildGraph(
    campus([
      node('A', [0, 0], outdoor),
      node('N', [50, 0], outdoor),
      node('W', [50, 30], outdoor),
      node('B', [100, 0], outdoor),
      edge('e_A_N', 'A', 'N', { ...footway, ...w(widths.narrow) }),
      edge('e_N_B', 'N', 'B', { ...footway, ...w(widths.narrow) }),
      edge('e_A_W', 'A', 'W', { ...footway, ...w(widths.wide) }),
      edge('e_W_B', 'W', 'B', { ...footway, ...w(widths.wide) }),
    ]),
  );
}

describe('findRouteOptions', () => {
  it('stairs vs elevator: fastest and no_stairs differ and both are offered', () => {
    const g = buildGraph(tower7());
    const { options, misses } = findRouteOptions(g, TOWER.hall(1), TOWER.hall(3));
    const ids = options.map((o) => o.id);
    expect(ids).toContain('fastest');
    expect(ids).toContain('no_stairs');
    const fastest = options.find((o) => o.id === 'fastest')!;
    const noStairs = options.find((o) => o.id === 'no_stairs')!;
    expect(fastest.route.stairsCount).toBeGreaterThan(0);
    expect(noStairs.route.stairsCount).toBe(0);
    expect(fastest.signature).not.toBe(noStairs.signature);
    expect(fastest.signature).toBe(routeSignature(fastest.route));
    expect(misses).toEqual([]);
  });

  it('two sets that give the same way share a signature and are merged', () => {
    const g = buildGraph(tower7());
    // No width_m anywhere: wide_road finds exactly fastest's way, so it is dropped.
    const { options } = findRouteOptions(g, TOWER.hall(1), TOWER.hall(3), ['fastest', 'wide_road']);
    expect(options.map((o) => o.id)).toEqual(['fastest']);
    const all = findRouteOptions(g, TOWER.hall(1), TOWER.hall(3)).options;
    expect(new Set(all.map((o) => o.signature)).size).toBe(all.length);
    expect(all.map((o) => o.id)).not.toContain('wide_road');
  });

  it('only wide_road takes the wide way when width_m is there; without widths it equals fastest', () => {
    const withWidth = findRouteOptions(twoWays({ narrow: 1.5, wide: 5 }), 'A', 'B');
    const fastest = withWidth.options.find((o) => o.id === 'fastest')!;
    const wide = withWidth.options.find((o) => o.id === 'wide_road')!;
    expect(fastest.route.edgeIds).toEqual(['e_A_N', 'e_N_B']);
    expect(wide.route.edgeIds).toEqual(['e_A_W', 'e_W_B']);

    const noWidth = findRouteOptions(twoWays(), 'A', 'B');
    expect(noWidth.options.map((o) => o.id)).not.toContain('wide_road');
    expect(noWidth.options[0]!.route.edgeIds).toEqual(['e_A_N', 'e_N_B']);
  });

  it('a graph with one way gives one option', () => {
    const g = buildGraph(
      campus([node('A', [0, 0], outdoor), node('B', [40, 0], outdoor), edge('e_A_B', 'A', 'B', footway)]),
    );
    const { options, misses } = findRouteOptions(g, 'A', 'B');
    expect(options.length).toBe(1);
    expect(options[0]!.id).toBe('fastest');
    expect(misses).toEqual([]);
  });
});

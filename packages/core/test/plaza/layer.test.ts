// Outdoor layer (야외 층위, `layer`): plazas, points and outdoor ways join automatically (plaza clusters, plaza joins,
// plaza contacts, W17) only within one layer; missing means 0. Explicit points and edges between layers are untouched.
import { describe, expect, it } from 'vitest';
import {
  WARNING_CODES as W,
  addPlaza,
  buildGraph,
  emptyState,
  isValidFeature,
  layerOf,
  plazaAt,
  plazaClusters,
  plazaContacts,
  plazaJoins,
  setProps,
  validateCampus,
  type CampusGraph,
  type JoinEdge,
  type JoinNode,
  type LoadedCampus,
  type Position,
} from '../../src/index.ts';
import { fixtureState } from '../edit/helpers.ts';
import { P, rect } from './helpers.ts';

type Feature = Record<string, unknown>;
const meta = { id: 't', schema_version: '0.2', name: 't', center: [127.0001, 37.0001], bbox: [126.99, 36.99, 127.01, 37.01] };

function node(id: string, x: number, y: number, extra: Record<string, unknown> = {}): Feature {
  return {
    type: 'Feature', id, geometry: { type: 'Point', coordinates: P(x, y) },
    properties: { kind: 'node', node_type: 'outdoor', building_id: null, level: null, source: 't', rev: 1, ...extra },
  };
}
function edge(id: string, from: string, to: string, line: Position[], extra: Record<string, unknown> = {}): Feature {
  return {
    type: 'Feature', id, geometry: { type: 'LineString', coordinates: line },
    properties: { kind: 'edge', highway: 'footway', edge_type: 'outdoor', from, to, bidirectional: true, step_free: true, source: 't', rev: 1, ...extra },
  };
}
function plaza(id: string, coordinates: Position[][], extra: Record<string, unknown> = {}): Feature {
  return { type: 'Feature', id, geometry: { type: 'Polygon', coordinates }, properties: { kind: 'plaza', source: 't', rev: 1, ...extra } };
}
function campus(...features: Feature[]): LoadedCampus {
  return { meta, features: features.map((feature) => ({ file: 'outdoor.geojson', feature })), fileErrors: [] };
}
function graphOf(...features: Feature[]): CampusGraph {
  return buildGraph(campus(...features), { overrides: [], calibration: {}, now: new Date('2026-11-17T00:00:00Z') });
}

const SQUARE = rect(0, 0, 20, 20);

describe('layerOf', () => {
  it('reads layer, 0 when missing; indoor points and indoor / portal edges are always 0; a bridge reads its layer', () => {
    expect(layerOf(undefined)).toBe(0);
    expect(layerOf(null)).toBe(0);
    expect(layerOf({})).toBe(0);
    expect(layerOf({ layer: -2 })).toBe(-2);
    expect(layerOf({ layer: 1, building_id: null })).toBe(1);
    expect(layerOf({ layer: 1, building_id: 'A' })).toBe(0);
    expect(layerOf({ layer: 1, edge_type: 'indoor' })).toBe(0);
    expect(layerOf({ layer: 1, edge_type: 'portal' })).toBe(0);
    expect(layerOf({ layer: 1, edge_type: 'outdoor' })).toBe(1);
    expect(layerOf({ layer: 1, edge_type: 'bridge' })).toBe(1);
  });
});

describe('plazaClusters by layer (test 1)', () => {
  it('two identical rings on layers 1 and 0 are two clusters', () => {
    expect(plazaClusters([{ id: 'a', polygon: [SQUARE], layer: 1 }, { id: 'b', polygon: [SQUARE], layer: 0 }])).toEqual([['a'], ['b']]);
  });
  it('the same layer is one cluster; no layer on either is one cluster (default 0)', () => {
    expect(plazaClusters([{ id: 'a', polygon: [SQUARE], layer: 1 }, { id: 'b', polygon: [SQUARE], layer: 1 }])).toEqual([['a', 'b']]);
    expect(plazaClusters([{ id: 'a', polygon: [SQUARE] }, { id: 'b', polygon: [SQUARE] }])).toEqual([['a', 'b']]);
    expect(plazaClusters([{ id: 'a', polygon: [SQUARE] }, { id: 'b', polygon: [SQUARE], layer: 0 }])).toEqual([['a', 'b']]);
  });
  it('a chain links only through its own layer: a—c on layer 0 stay apart when the bridge plaza b is on layer 1', () => {
    const list = [
      { id: 'a', polygon: [rect(0, 0, 10, 10)] },
      { id: 'b', polygon: [rect(10, 0, 20, 10)], layer: 1 },
      { id: 'c', polygon: [rect(20, 0, 30, 10)] },
    ];
    expect(plazaClusters(list)).toEqual([['a'], ['b'], ['c']]);
    expect(plazaClusters(list.map((p) => ({ ...p, layer: 0 })))).toEqual([['a', 'b', 'c']]);
  });
});

describe('plazaJoins by layer (test 2)', () => {
  // A point on the plaza, a point 0.2 m outside its boundary, and a way crossing it (ends ea / eb outside).
  const nodes = (layer?: number): JoinNode[] => [
    { id: 'n_on', coord: P(5, 5), outdoor: true, ...(layer === undefined ? {} : { layer }) },
    { id: 'n_rim', coord: P(20.2, 5), outdoor: true, ...(layer === undefined ? {} : { layer }) },
    { id: 'ea', coord: P(-5, 10), outdoor: true, ...(layer === undefined ? {} : { layer }) },
    { id: 'eb', coord: P(25, 10), outdoor: true, ...(layer === undefined ? {} : { layer }) },
  ];
  const edges = (layer?: number): JoinEdge[] => [{ from: 'ea', to: 'eb', line: [P(-5, 10), P(25, 10)], ...(layer === undefined ? {} : { layer }) }];

  it('a layer-1 plaza joins none of the layer-0 points and ways under it', () => {
    expect(plazaJoins([{ id: 'roof', polygon: [SQUARE], layer: 1 }], nodes(0), edges(0))).toEqual([]);
    expect(plazaJoins([{ id: 'roof', polygon: [SQUARE], layer: 1 }], nodes(), edges())).toEqual([]);
  });
  it('the same layer joins them all', () => {
    expect(plazaJoins([{ id: 'roof', polygon: [SQUARE], layer: 1 }], nodes(1), edges(1))).toEqual([['ea', 'eb', 'n_on', 'n_rim']]);
    expect(plazaJoins([{ id: 'p', polygon: [SQUARE] }], nodes(), edges())).toEqual([['ea', 'eb', 'n_on', 'n_rim']]);
    expect(plazaJoins([{ id: 'p', polygon: [SQUARE], layer: 0 }], nodes(), edges(0))).toEqual([['ea', 'eb', 'n_on', 'n_rim']]);
  });
  it('mixed layers: each point and way goes only to the plaza of its own layer', () => {
    const mixed: JoinNode[] = [
      { id: 'g1', coord: P(4, 4), outdoor: true },
      { id: 'g2', coord: P(16, 16), outdoor: true },
      { id: 'r1', coord: P(6, 6), outdoor: true, layer: 1 },
      { id: 'r2', coord: P(14, 14), outdoor: true, layer: 1 },
    ];
    expect(plazaJoins(
      [{ id: 'ground', polygon: [SQUARE] }, { id: 'roof', polygon: [SQUARE], layer: 1 }], mixed, [],
    )).toEqual([['g1', 'g2'], ['r1', 'r2']]);
  });
});

describe('plaza contacts by layer (routing)', () => {
  it('a layer-1 plaza has no contact at the layer-0 point on it; a layer-1 point is one', () => {
    const g = graphOf(
      plaza('roof', [SQUARE], { layer: 1 }),
      node('n0', 5, 5), node('n0b', 30, 5), edge('e0', 'n0', 'n0b', [P(5, 5), P(30, 5)]),
      node('n1', 15, 15, { layer: 1 }), node('n1b', 15, 30, { layer: 1 }), edge('e1', 'n1', 'n1b', [P(15, 15), P(15, 30)], { layer: 1 }),
    );
    const ids = plazaContacts(g, 'roof').map((c) => (c.kind === 'node' ? c.nodeId : c.edgeId));
    expect(ids).toContain('n1');
    expect(ids).not.toContain('n0');
    expect(ids).not.toContain('e0');
  });
});

describe('plazaAt decision rule (test 5)', () => {
  const inside = P(10, 10);
  it('layer 0 wins over layer 1 though its id comes later', () => {
    const g = graphOf(plaza('a_roof', [SQUARE], { layer: 1 }), plaza('b_ground', [SQUARE]));
    expect(plazaAt(g, inside)).toMatchObject({ hit: 'solid', plaza: { id: 'b_ground' } });
  });
  it('without layer 0: the smaller |layer| wins, then the smaller layer, then id', () => {
    expect(plazaAt(graphOf(plaza('a', [SQUARE], { layer: 2 }), plaza('b', [SQUARE], { layer: -1 })), inside))
      .toMatchObject({ plaza: { id: 'b' } });
    expect(plazaAt(graphOf(plaza('a', [SQUARE], { layer: 1 }), plaza('b', [SQUARE], { layer: -1 })), inside))
      .toMatchObject({ plaza: { id: 'b' } });
    expect(plazaAt(graphOf(plaza('a', [SQUARE], { layer: 1 }), plaza('b', [SQUARE], { layer: 1 })), inside))
      .toMatchObject({ plaza: { id: 'a' } });
  });
  it('exact solid > within tolerance > hole still holds inside the layer order', () => {
    // Only the layer-1 plaza holds the point exactly; the layer-0 one is 0.2 m away: exact solid first.
    const g = graphOf(plaza('ground', [rect(0, 0, 9.8, 20)]), plaza('roof', [SQUARE], { layer: 1 }));
    expect(plazaAt(g, inside)).toMatchObject({ hit: 'solid', plaza: { id: 'roof' } });
    // A point in the layer-0 plaza's hole that the layer-1 plaza covers is on the layer-1 plaza.
    const h = graphOf(plaza('ground', [SQUARE, rect(5, 5, 15, 15, false)]), plaza('roof', [rect(8, 8, 12, 12)], { layer: 1 }));
    expect(plazaAt(h, inside)).toMatchObject({ hit: 'solid', plaza: { id: 'roof' } });
  });
});

describe('default compatibility and schema (test 6)', () => {
  it('the schema takes an integer layer from -100 to 100 on plazas, nodes and edges', () => {
    for (const layer of [-100, -2, 0, 1, 100]) {
      expect(isValidFeature(plaza('p', [SQUARE], { layer }))).toBe(true);
      expect(isValidFeature(node('n', 0, 0, { layer }))).toBe(true);
      expect(isValidFeature(edge('e', 'a', 'b', [P(0, 0), P(1, 0)], { layer }))).toBe(true);
    }
    for (const layer of [1.5, 101, -101, '1', null]) {
      expect(isValidFeature(plaza('p', [SQUARE], { layer }))).toBe(false);
      expect(isValidFeature(node('n', 0, 0, { layer }))).toBe(false);
      expect(isValidFeature(edge('e', 'a', 'b', [P(0, 0), P(1, 0)], { layer }))).toBe(false);
    }
  });
  it('data without layer behaves as layer 0 everywhere', () => {
    const none = graphOf(plaza('p', [SQUARE]), node('n', 5, 5), node('m', 30, 5), edge('e', 'n', 'm', [P(5, 5), P(30, 5)]));
    const zero = graphOf(plaza('p', [SQUARE], { layer: 0 }), node('n', 5, 5, { layer: 0 }), node('m', 30, 5, { layer: 0 }),
      edge('e', 'n', 'm', [P(5, 5), P(30, 5)], { layer: 0 }));
    expect(plazaContacts(none, 'p')).toEqual(plazaContacts(zero, 'p'));
    expect(plazaContacts(none, 'p').map((c) => (c.kind === 'node' ? c.nodeId : c.edgeId))).toEqual(['n', 'e']);
  });
  it('W17: only a point or way of the plaza\'s own layer counts as touching it', () => {
    const warned = (...f: Feature[]) => validateCampus(campus(...f), { now: new Date('2026-11-17T00:00:00Z') })
      .warnings.filter((w) => w.code === W.plazaNoContact).map((w) => w.featureId);
    expect(warned(plaza('roof', [SQUARE], { layer: 1 }), node('n', 5, 5))).toEqual(['roof']);
    expect(warned(plaza('roof', [SQUARE], { layer: 1 }), node('n', 5, 5, { layer: 1 }))).toEqual([]);
    expect(warned(plaza('roof', [SQUARE], { layer: 1 }), node('a', -5, 10), node('b', 25, 10),
      edge('e', 'a', 'b', [P(-5, 10), P(25, 10)]))).toEqual(['roof']);
    expect(warned(plaza('roof', [SQUARE], { layer: 1 }), node('a', -5, 10, { layer: 1 }), node('b', 25, 10, { layer: 1 }),
      edge('e', 'a', 'b', [P(-5, 10), P(25, 10)], { layer: 1 }))).toEqual([]);
    // A layer-1 plaza overlapping a reached layer-0 plaza is not linked to it: still warned.
    expect(warned(plaza('ground', [SQUARE]), plaza('roof', [rect(5, 5, 30, 30)], { layer: 1 }), node('n', 2, 2))).toEqual(['roof']);
    expect(warned(plaza('ground', [SQUARE]), plaza('roof', [rect(5, 5, 30, 30)]), node('n', 2, 2))).toEqual([]);
  });
});

describe('setProps layer (test 7)', () => {
  it('sets and removes layer on a node and an edge', async () => {
    const s = await fixtureState();
    const set = setProps(['n_out_0001', 'e_out_0001__out_0002'], { layer: -2 });
    expect(set.disabled(s)).toBe(false);
    const a = set.apply(s);
    expect(a.nodes['n_out_0001']!.props.layer).toBe(-2);
    expect(a.edges['e_out_0001__out_0002']!.props.layer).toBe(-2);
    const b = setProps(['n_out_0001', 'e_out_0001__out_0002'], { layer: undefined }).apply(a);
    expect('layer' in b.nodes['n_out_0001']!.props).toBe(false);
    expect('layer' in b.edges['e_out_0001__out_0002']!.props).toBe(false);
  });
  it('sets layer on a plaza; null or undefined removes it', () => {
    const s = addPlaza({ id: 'plaza_a', polygon: [SQUARE], props: { kind: 'plaza', source: 'editor' } }).apply(emptyState());
    const a = setProps(['plaza_a'], { layer: 1 }).apply(s);
    expect(a.plazas['plaza_a']!.props).toMatchObject({ layer: 1, rev: 2 });
    expect('layer' in setProps(['plaza_a'], { layer: null }).apply(a).plazas['plaza_a']!.props).toBe(false);
    expect('layer' in setProps(['plaza_a'], { layer: undefined }).apply(a).plazas['plaza_a']!.props).toBe(false);
  });
  it('refuses a non-integer or out-of-range layer, and null on a node or edge, in Korean', async () => {
    const s = await fixtureState();
    const message = '레이어는 -100~100 사이의 정수여야 합니다.';
    for (const layer of [1.5, 101, -101, Number.NaN, Number.POSITIVE_INFINITY, '1', true]) {
      expect(setProps(['n_out_0001'], { layer }).disabled(s)).toBe(message);
      expect(setProps(['e_out_0001__out_0002'], { layer }).disabled(s)).toBe(message);
    }
    expect(setProps(['n_out_0001'], { layer: null }).disabled(s)).toBe(message);
    const p = addPlaza({ id: 'plaza_a', polygon: [SQUARE], props: { kind: 'plaza', source: 'editor' } }).apply(emptyState());
    expect(setProps(['plaza_a'], { layer: 2.5 }).disabled(p)).toBe(message);
    expect(setProps(['plaza_a'], { layer: 100 }).disabled(p)).toBe(false);
  });
});

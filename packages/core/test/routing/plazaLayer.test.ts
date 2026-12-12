// Outdoor layer (야외 층위) in routing: a roof plaza (layer 1, 노천카페 지붕) over a ground plaza (layer 0, 노천극장) is not
// joined to the ground plaza or to the ground paths under it by XY alone — no vertical drop through the roof. A stair
// drawn between the layers (an explicit edge) still joins them.
import { describe, expect, it } from 'vitest';
import {
  buildGraph,
  findRoute,
  findRouteBetween,
  linkedPlazas,
  plazaContacts,
  plazaTransferLinks,
  type CampusGraph,
  type LoadedCampus,
  type PointRoute,
  type PointRouteResult,
  type Position,
} from '../../src/index.ts';
import { P, rect } from '../plaza/helpers.ts';

type Feature = Record<string, unknown>;
const pos = new Map<string, [number, number]>();

function node(id: string, x: number, y: number, extra: Record<string, unknown> = {}): Feature {
  pos.set(id, [x, y]);
  return {
    type: 'Feature', id, geometry: { type: 'Point', coordinates: P(x, y) },
    properties: { kind: 'node', node_type: 'outdoor', building_id: null, level: null, source: 't', rev: 1, ...extra },
  };
}
function edge(id: string, from: string, to: string, extra: Record<string, unknown> = {}): Feature {
  const [a, b] = [pos.get(from)!, pos.get(to)!];
  return {
    type: 'Feature', id, geometry: { type: 'LineString', coordinates: [P(...a), P(...b)] },
    properties: { kind: 'edge', highway: 'footway', edge_type: 'outdoor', from, to, bidirectional: true, step_free: true, source: 't', rev: 1, ...extra },
  };
}
function plaza(id: string, coordinates: Position[][], extra: Record<string, unknown> = {}): Feature {
  return { type: 'Feature', id, geometry: { type: 'Polygon', coordinates }, properties: { kind: 'plaza', source: 't', rev: 1, ...extra } };
}
function graphOf(...features: Feature[]): CampusGraph {
  const campus: LoadedCampus = { meta: undefined, features: features.map((feature) => ({ file: 'outdoor.geojson', feature })), fileErrors: [] };
  return buildGraph(campus, { overrides: [], calibration: {}, now: new Date('2026-11-17T00:00:00Z') });
}
function found(r: PointRouteResult): PointRoute {
  if (!r.found) throw new Error(`no route: ${r.message}`);
  return r as PointRoute;
}
const contactIds = (g: CampusGraph, plazaId: string) => plazaContacts(g, plazaId).map((c) => (c.kind === 'node' ? c.nodeId : c.edgeId)).sort();

// Ground plaza A (0..40 × 0..20, layer 0) and the café roof B (10..30 × 5..15, layer 1) right over it.
// nDoor (layer 0) stands on A; the ground path e runs from nDoor under B's whole width (x 10..30) out past A to nFar.
// On the roof: nRoof — nRoof2 (layer 1), a short path on B. nRoof sits exactly over e in XY.
function scene(...extra: Feature[]): CampusGraph {
  return graphOf(
    plaza('A', [rect(0, 0, 40, 20)]),
    plaza('B', [rect(10, 5, 30, 15)], { layer: 1 }),
    node('nDoor', 5, 10), node('nFar', 50, 10), edge('e', 'nDoor', 'nFar'),
    node('nRoof', 20, 10, { layer: 1 }), node('nRoof2', 25, 12, { layer: 1 }), edge('roof', 'nRoof', 'nRoof2', { layer: 1 }),
    ...extra,
  );
}
const ROOF_POINT = { plaza: { plazaId: 'B', point: P(15, 12) } };
const GROUND = new Set(['nDoor', 'nFar']);
const ROOF = new Set(['nRoof', 'nRoof2', 'nTop']);

describe('no vertical drop through a roof plaza (test 3)', () => {
  it('A and B are not linked plazas', () => {
    const g = scene();
    expect(linkedPlazas(g, 'A')).toEqual(['A']);
    expect(linkedPlazas(g, 'B')).toEqual(['B']);
  });

  it('B meets only the roof points; A only the ground point and path', () => {
    const g = scene();
    expect(contactIds(g, 'B')).toEqual(['nRoof', 'nRoof2']);
    expect(contactIds(g, 'A')).toEqual(['e', 'nDoor']);
  });

  it('no plaza transfer crosses B with a ground node, and none joins the ground to the roof', () => {
    const links = plazaTransferLinks(scene());
    const crossings = links.map((l) => l.data.crossing());
    // B's own crossings join roof points only.
    const overB = crossings.filter((c) => c.plazaId === 'B' || c.plazaIds?.includes('B'));
    expect(overB.length).toBeGreaterThan(0);
    for (const c of overB) {
      expect(ROOF.has(c.fromNodeId) && ROOF.has(c.toNodeId)).toBe(true);
      expect(c.plazaIds ?? [c.plazaId]).toEqual(['B']);
    }
    // No crossing spans A and B, and no link joins a ground node to a roof node.
    expect(crossings.filter((c) => (c.plazaIds ?? [c.plazaId]).includes('A') && (c.plazaIds ?? [c.plazaId]).includes('B'))).toEqual([]);
    expect(links.filter((l) => (GROUND.has(l.from) && ROOF.has(l.to)) || (ROOF.has(l.from) && GROUND.has(l.to)))).toEqual([]);
  });

  it('a route from a point on B to nDoor is not found', () => {
    const g = scene();
    expect(findRouteBetween(g, ROOF_POINT, { nodeId: 'nDoor' }, 'shortest').found).toBe(false);
    expect(findRoute(g, 'nRoof', 'nDoor', 'shortest').found).toBe(false);
  });
});

describe('an explicit stair between the layers still joins them (test 4)', () => {
  // nTop (layer 1) on B's south edge; a flight of outdoor steps from nTop down to nDoor.
  const withStairs = () => scene(
    node('nTop', 20, 5, { layer: 1 }),
    edge('stairs', 'nTop', 'nDoor', { highway: 'steps', step_free: false, incline: 'down' }),
  );

  it('nTop is a contact of B, not of A', () => {
    const g = withStairs();
    expect(contactIds(g, 'B')).toEqual(['nRoof', 'nRoof2', 'nTop']);
    expect(contactIds(g, 'A')).toEqual(['e', 'nDoor']);
  });

  it('a point on B reaches nDoor over B and down the stairs', () => {
    const r = found(findRouteBetween(withStairs(), ROOF_POINT, { nodeId: 'nDoor' }, 'shortest'));
    expect(r.startPlaza!.contact).toEqual({ kind: 'node', nodeId: 'nTop' });
    expect(r.nodes).toEqual(['nTop', 'nDoor']);
    expect(r.edgeIds).toEqual(['stairs']);
  });

  it('a roof point reaches the ground path beyond: stairs, then e', () => {
    const r = found(findRouteBetween(withStairs(), ROOF_POINT, { nodeId: 'nFar' }, 'shortest'));
    expect(r.edgeIds).toEqual(['stairs', 'e']);
  });
});

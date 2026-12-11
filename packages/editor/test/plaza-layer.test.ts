// 레이어 (outdoor layer) in the editor: the plaza panel's text → setProps patch, the point / way patch (ops.ts propsPatch),
// and the map properties and layers that tell a plaza or way on another layer apart.
import { describe, expect, it } from 'vitest';
import { addPlaza, emptyState, type EditState } from '@campo/core';
import { layerApplies, propsPatch } from '../src/model/ops.ts';
import { PLAZA_LAYER_ERROR, parsePlazaLayer, planPlazaEdit } from '../src/model/plaza.ts';
import { isError, type Plan } from '../src/model/plan.ts';
import type { AnyProps } from '../src/model/session.ts';
import { DATA_LAYERS, EDGES_LAYERED_LAYER, PLAZA_LINE_ELEVATED_LAYER, toDisplayGeoJSON } from '../src/map/layers.ts';
import { fixtureSession } from './fixture.ts';

const SQUARE: [number, number][] = [[127, 37], [127.0002, 37], [127.0002, 37.0002], [127, 37.0002], [127, 37]];

function withPlaza(layer?: number): EditState {
  return addPlaza({ id: 'plaza_a', polygon: [SQUARE], props: { kind: 'plaza', source: 'editor', name: '광장', ...(layer === undefined ? {} : { layer }) } })
    .apply(emptyState());
}

/** Run a plan's steps on `state`. */
function run(state: EditState, plan: Plan): EditState {
  let s = state;
  for (const step of plan.steps) {
    const action = step(s);
    if (action) {
      expect(action.disabled(s)).toBe(false);
      s = action.apply(s);
    }
  }
  return s;
}

describe('parsePlazaLayer', () => {
  it('empty is 0; integers are read with their sign', () => {
    expect(parsePlazaLayer('')).toBe(0);
    expect(parsePlazaLayer('  ')).toBe(0);
    expect(parsePlazaLayer('1')).toBe(1);
    expect(parsePlazaLayer(' -2 ')).toBe(-2);
    expect(parsePlazaLayer('+3')).toBe(3);
    expect(parsePlazaLayer('-0')).toBe(0);
    expect(parsePlazaLayer('100')).toBe(100);
    expect(parsePlazaLayer('-100')).toBe(-100);
  });
  it('refuses non-integers and values outside -100..100 with the Korean message', () => {
    for (const t of ['1.5', 'abc', '101', '-101', '1e1', '0x1', '1 2']) {
      expect(parsePlazaLayer(t)).toEqual({ error: PLAZA_LAYER_ERROR });
    }
    expect(PLAZA_LAYER_ERROR).toBe('레이어는 -100~100 사이의 정수로 적어 주세요. 비우면 0입니다.');
  });
});

describe('planPlazaEdit layer', () => {
  it('1 writes { layer: 1 }; back to 0 removes the key; the same value again is no change', () => {
    const s = withPlaza();
    const set = planPlazaEdit(s, 'plaza_a', { layer: '1' });
    if (isError(set)) throw new Error(set.error);
    expect(set.annotation).toBe("평지 '광장' 레이어 바꾸기");
    const a = run(s, set);
    expect(a.plazas['plaza_a']!.props.layer).toBe(1);

    expect(planPlazaEdit(a, 'plaza_a', { layer: '1' })).toEqual({ error: '바뀐 내용이 없습니다.' });

    const back = planPlazaEdit(a, 'plaza_a', { layer: '0' });
    if (isError(back)) throw new Error(back.error);
    const b = run(a, back);
    expect('layer' in b.plazas['plaza_a']!.props).toBe(false);
    // Empty text is 0 too, which a plaza without the key already has.
    expect(planPlazaEdit(b, 'plaza_a', { layer: '' })).toEqual({ error: '바뀐 내용이 없습니다.' });
  });
  it('a bad value is the parse error, nothing is planned', () => {
    expect(planPlazaEdit(withPlaza(), 'plaza_a', { layer: '1.5' })).toEqual({ error: PLAZA_LAYER_ERROR });
  });
  it('0 on a plaza that stored layer 0 explicitly is no change', () => {
    expect(planPlazaEdit(withPlaza(0), 'plaza_a', { layer: '0' })).toEqual({ error: '바뀐 내용이 없습니다.' });
  });
});

describe('propsPatch layer (points and ways)', () => {
  const node = (extra: Record<string, unknown> = {}) => ({
    kind: 'node', node_type: 'outdoor', building_id: null, level: null, source: 'estimate', rev: 1, ...extra,
  }) as unknown as AnyProps;
  const edge = (extra: Record<string, unknown> = {}) => ({
    kind: 'edge', highway: 'footway', edge_type: 'outdoor', from: 'a', to: 'b', bidirectional: true, step_free: true, source: 'estimate', rev: 1, ...extra,
  }) as unknown as AnyProps;

  it('puts layer on a point and a way', () => {
    expect(propsPatch(node(), { layer: 2 })).toEqual({ layer: 2 });
    expect(propsPatch(edge(), { layer: -1 })).toEqual({ layer: -1 });
  });
  it('0 or null removes the key (undefined in the patch); nothing when it is already absent or equal', () => {
    expect(propsPatch(node({ layer: 2 }), { layer: 0 })).toEqual({ layer: undefined });
    expect(propsPatch(edge({ layer: 2 }), { layer: null })).toEqual({ layer: undefined });
    expect(propsPatch(node(), { layer: 0 })).toBeNull();
    expect(propsPatch(edge(), { layer: null })).toBeNull();
    expect(propsPatch(edge({ layer: 3 }), { layer: 3 })).toBeNull();
  });
  it('the field shows on outdoor points and outdoor ways only', () => {
    expect(layerApplies(node())).toBe(true);
    expect(layerApplies(node({ node_type: 'corridor', building_id: 'A', level: 1 }))).toBe(false);
    expect(layerApplies(edge())).toBe(true);
    expect(layerApplies(edge({ highway: 'steps' }))).toBe(true);
    expect(layerApplies(edge({ edge_type: 'bridge', highway: 'corridor' }))).toBe(true);
    expect(layerApplies(edge({ edge_type: 'indoor', highway: 'corridor' }))).toBe(false);
    expect(layerApplies(edge({ edge_type: 'portal' }))).toBe(false);
    expect(layerApplies(edge({ edge_type: 'indoor', highway: 'elevator' }))).toBe(false);
  });
});

describe('layer on the map', () => {
  it('plaza features carry layer and elevated; edge features carry layer', () => {
    const fc = toDisplayGeoJSON(withPlaza(-1), { kind: 'outdoor' });
    expect(fc.features.find((f) => f.id === 'plaza_a')!.properties).toMatchObject({ layer: -1, elevated: true });
    expect(toDisplayGeoJSON(withPlaza(), { kind: 'outdoor' }).features.find((f) => f.id === 'plaza_a')!.properties)
      .toMatchObject({ layer: 0, elevated: false });
    const state = fixtureSession().history.current();
    const edges = toDisplayGeoJSON(state, { kind: 'outdoor' }).features.filter((f) => f.properties!['kind'] === 'edge');
    expect(edges.length).toBeGreaterThan(0);
    for (const f of edges) expect(f.properties!['layer']).toBe(0);
  });

  it('layer 0 keeps its layers as they were; other layers get dashed siblings right after them', () => {
    const byId = new Map(DATA_LAYERS.map((l) => [l.id, l as unknown as { filter: unknown; paint: Record<string, unknown> }]));
    const ids = DATA_LAYERS.map((l) => l.id);
    const line = byId.get('campo-plaza-line')!;
    const lineUp = byId.get(PLAZA_LINE_ELEVATED_LAYER)!;
    expect(line.paint['line-dasharray']).toBeUndefined();
    expect(lineUp.paint['line-dasharray']).toEqual([2, 1.5]);
    expect({ ...lineUp.paint, 'line-dasharray': undefined }).toEqual({ ...line.paint, 'line-dasharray': undefined });
    expect(ids.indexOf(PLAZA_LINE_ELEVATED_LAYER)).toBe(ids.indexOf('campo-plaza-line') + 1);

    const edges = byId.get('campo-edges')!;
    const edgesUp = byId.get(EDGES_LAYERED_LAYER)!;
    expect(edges.paint).toEqual({ 'line-color': edgesUp.paint['line-color'], 'line-width': 4, 'line-opacity': edgesUp.paint['line-opacity'], 'line-offset': edgesUp.paint['line-offset'] });
    expect(edgesUp.paint['line-dasharray']).toEqual([3, 2]);
    expect(ids.indexOf(EDGES_LAYERED_LAYER)).toBe(ids.indexOf('campo-edges') + 1);

    // The plaza fill: elevated is fainter only in the default branch (0.12 → 0.06).
    expect(byId.get('campo-plaza-fill')!.paint['fill-opacity'])
      .toEqual(['case', ['get', 'highlight'], 0.45, ['==', ['get', 'emphasis'], 1], 0.3, ['case', ['==', ['get', 'elevated'], true], 0.06, 0.12]]);
  });
});

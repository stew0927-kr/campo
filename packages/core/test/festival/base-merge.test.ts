// mergeFestivalCampus: 일반 지도(base) 위에 축제 오버레이의 그래프 추가분만 합친다.
import { describe, expect, it } from 'vitest';
import { FESTIVAL_OVERLAY_FILE, mergeFestivalCampus } from '../../src/festival/base.ts';
import type { LoadedFile } from '../../src/types.ts';

const OPTIONS = { campusId: 'hanyang-seoul-festival', name: '한양대학교 서울캠퍼스 (축제)' };

const campus = { id: 'hanyang-seoul', schema_version: '0.2', name: '한양대학교 서울캠퍼스', center: [127.045, 37.5572], bbox: [127.0395, 37.553, 127.0505, 37.5615] };
const baseNode = { type: 'Feature', id: 'n_base', geometry: { type: 'Point', coordinates: [127.045, 37.556] }, properties: { kind: 'node', node_type: 'outdoor', building_id: null, level: null, source: 'survey', rev: 3 } };
const baseFiles: LoadedFile[] = [
  { path: 'buildings/b1/building.geojson', text: '{"type":"FeatureCollection","features":[]}' },
  { path: 'campus.json', text: JSON.stringify(campus) },
  { path: 'connections.geojson', text: '{"type":"FeatureCollection","features":[]}' },
  { path: 'outdoor.geojson', text: JSON.stringify({ type: 'FeatureCollection', features: [baseNode] }) },
];

const overlay = {
  format: 'campo-festival-overlay/1',
  campus_id: 'hanyang-seoul-festival',
  gates: [], queues: [], booths: [],
  nodes: [
    { id: 'n_gate', position: [127.0450335540001, 37.556354432943905], name: '한양존 GateA', node_type: 'poi' },
    { id: 'n_plain', position: [127.0451, 37.5564] },
  ],
  edges: [{ id: 'e_gate', from: 'n_gate', to: 'n_base', coordinates: [[127.0450335540001, 37.556354432943905], [127.045, 37.556]] }],
};

function outdoorOf(files: readonly LoadedFile[]): { features: { id: string; geometry: unknown; properties: Record<string, unknown> }[] } {
  return JSON.parse(files.find((f) => f.path === 'outdoor.geojson')!.text);
}

describe('mergeFestivalCampus', () => {
  it('base outdoor.geojson에 nodes/edges를 Feature로 덧붙인다(속성 기본값 포함)', () => {
    const result = mergeFestivalCampus(baseFiles, JSON.stringify(overlay), OPTIONS);
    expect(result.problems).toEqual([]);
    const features = outdoorOf(result.files).features;
    expect(features.map((f) => f.id)).toEqual(['n_base', 'n_gate', 'n_plain', 'e_gate']);
    expect(features[1]).toEqual({
      type: 'Feature', id: 'n_gate',
      geometry: { type: 'Point', coordinates: [127.0450335540001, 37.556354432943905] },
      properties: { kind: 'node', node_type: 'poi', building_id: null, level: null, name: '한양존 GateA', source: 'estimate', rev: 1 },
    });
    // node_type이 없으면 poi, 이름이 없으면 name 속성을 두지 않는다.
    expect(features[2]!.properties).toEqual({ kind: 'node', node_type: 'poi', building_id: null, level: null, source: 'estimate', rev: 1 });
    expect(features[3]).toEqual({
      type: 'Feature', id: 'e_gate',
      geometry: { type: 'LineString', coordinates: [[127.0450335540001, 37.556354432943905], [127.045, 37.556]] },
      properties: { kind: 'edge', highway: 'footway', step_free: null, edge_type: 'outdoor', from: 'n_gate', to: 'n_base', bidirectional: true, source: 'estimate', rev: 1 },
    });
  });

  it('campus.json은 base 값에 id/name만 바꾸고, 파일 순서는 base 순서 + 오버레이 맨 뒤다', () => {
    const result = mergeFestivalCampus(baseFiles, JSON.stringify(overlay), OPTIONS);
    expect(result.files.map((f) => f.path)).toEqual([
      'buildings/b1/building.geojson', 'campus.json', 'connections.geojson', 'outdoor.geojson', FESTIVAL_OVERLAY_FILE,
    ]);
    const meta = JSON.parse(result.files[1]!.text);
    expect(meta).toEqual({ ...campus, id: 'hanyang-seoul-festival', name: '한양대학교 서울캠퍼스 (축제)' });
    expect(result.files[4]!.text).toBe(JSON.stringify(overlay));
    // base 파일 배열은 건드리지 않는다.
    expect(JSON.parse(baseFiles[1]!.text).id).toBe('hanyang-seoul');
  });

  it('base에 같은 id가 있으면 base가 이기고 problems에 남긴다', () => {
    const clash = { ...overlay, nodes: [{ id: 'n_base', position: [0, 0] }, ...overlay.nodes] };
    const result = mergeFestivalCampus(baseFiles, JSON.stringify(clash), OPTIONS);
    const features = outdoorOf(result.files).features;
    expect(features.filter((f) => f.id === 'n_base')).toHaveLength(1);
    expect(features.find((f) => f.id === 'n_base')!.properties['source']).toBe('survey');
    expect(result.problems).toEqual(['축제 지점 "n_base"는 일반 지도에 이미 있어 일반 지도 것을 씁니다.']);
  });

  it('오버레이가 없으면 base만(이름만 축제) 돌려준다', () => {
    const result = mergeFestivalCampus(baseFiles, null, OPTIONS);
    expect(result.problems).toEqual([]);
    expect(result.files.map((f) => f.path)).not.toContain(FESTIVAL_OVERLAY_FILE);
    expect(outdoorOf(result.files).features).toHaveLength(1);
    expect(JSON.parse(result.files[1]!.text).id).toBe('hanyang-seoul-festival');
  });

  it('깨진 JSON이면 던지지 않고 base만 + 한국어 문제', () => {
    const result = mergeFestivalCampus(baseFiles, '{not json', OPTIONS);
    expect(result.files.map((f) => f.path)).not.toContain(FESTIVAL_OVERLAY_FILE);
    expect(outdoorOf(result.files).features).toHaveLength(1);
    expect(result.problems).toHaveLength(1);
    expect(result.problems[0]).toContain('festival-overlay.json을 읽지 못해');
  });

  it('outdoor.geojson이 없거나 features가 배열이 아니면 base를 그대로 두고 사유를 남긴다', () => {
    const noOutdoor = mergeFestivalCampus(baseFiles.filter((f) => f.path !== 'outdoor.geojson'), JSON.stringify(overlay), OPTIONS);
    expect(noOutdoor.problems).toEqual(['일반 지도에 outdoor.geojson이 없어 축제 지점·구간을 합치지 못했습니다.']);
    expect(noOutdoor.files.at(-1)!.path).toBe(FESTIVAL_OVERLAY_FILE);
    const bad = baseFiles.map((f) => (f.path === 'outdoor.geojson' ? { ...f, text: '{"type":"FeatureCollection"}' } : f));
    const badResult = mergeFestivalCampus(bad, JSON.stringify(overlay), OPTIONS);
    expect(badResult.problems[0]).toContain('features 배열이 없어');
    expect(badResult.files.find((f) => f.path === 'outdoor.geojson')!.text).toBe('{"type":"FeatureCollection"}');
  });

  it('base에 섞여 들어온 오버레이 파일은 버리고 축제 오버레이만 맨 뒤에 둔다', () => {
    const withStale = [...baseFiles, { path: FESTIVAL_OVERLAY_FILE, text: '{"stale":true}' }];
    const result = mergeFestivalCampus(withStale, JSON.stringify(overlay), OPTIONS);
    expect(result.files.filter((f) => f.path === FESTIVAL_OVERLAY_FILE)).toEqual([{ path: FESTIVAL_OVERLAY_FILE, text: JSON.stringify(overlay) }]);
  });
});

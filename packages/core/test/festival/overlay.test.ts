// 축제 오버레이 파일: 스키마·뜻 검사, 지도 Feature 변환, 저장 형식, 그리고 실제 축제 지도와의 정합.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  formatFestivalOverlay,
  overlayProblems,
  overlaySummary,
  overlayToFeatures,
  parseFestivalOverlay,
  queueEndpoints,
  queueLengthM,
  queuePolyline,
  boothAreaM2,
  normalizeOverlay,
} from '../../src/festival/overlay.ts';
import { FESTIVAL_OVERLAY_FORMAT, type FestivalOverlay } from '../../src/festival/types.ts';
import { mergeFestivalCampus } from '../../src/festival/base.ts';
import distance from '@turf/distance';

const DATA = new URL('../../../../data/campuses/hanyang-seoul-festival/', import.meta.url);
const BASE = new URL('../../../../data/campuses/hanyang-seoul/', import.meta.url);
const read = (name: string): string => readFileSync(new URL(name, DATA), 'utf8');
const readBase = (name: string): string => readFileSync(new URL(name, BASE), 'utf8');
const overlayText = read('festival-overlay.json');
const overlayJson = JSON.parse(overlayText) as unknown;
type Outdoor = { features: { id: string; geometry: { type: string; coordinates: unknown }; properties: Record<string, unknown> }[] };
const baseOutdoor = JSON.parse(readBase('outdoor.geojson')) as Outdoor;
// 축제 지도 = 일반 지도 최신 + 오버레이의 nodes/edges. 축제 폴더에는 지도 파일이 없다.
const merged = mergeFestivalCampus(
  [{ path: 'campus.json', text: readBase('campus.json') }, { path: 'outdoor.geojson', text: readBase('outdoor.geojson') }],
  overlayText,
  { campusId: 'hanyang-seoul-festival', name: '한양대학교 서울캠퍼스 (축제)' },
);
const outdoor = JSON.parse(merged.files.find((f) => f.path === 'outdoor.geojson')!.text) as Outdoor;

function feature(id: string): (typeof outdoor)['features'][number] {
  const found = outdoor.features.find((f) => f.id === id);
  if (!found) throw new Error(`no feature ${id}`);
  return found;
}

function gatePosition(overlay: FestivalOverlay, gateId: string): [number, number] {
  const gate = overlay.gates.find((g) => g.id === gateId);
  if (!gate?.position) throw new Error(`gate ${gateId} has no position`);
  return gate.position;
}

describe('축제 오버레이 파일(data/campuses/hanyang-seoul-festival/festival-overlay.json)', () => {
  const parsed = parseFestivalOverlay(overlayJson);

  it('스키마와 뜻 검사를 통과한다', () => {
    expect(parsed.problems).toEqual([]);
    expect(parsed.overlay?.format).toBe(FESTIVAL_OVERLAY_FORMAT);
    expect(parsed.overlay?.campus_id).toBe('hanyang-seoul-festival');
  });

  it('게이트 3곳이 각각 다른 색을 갖고, 대기열은 그 게이트 색으로 그린다', () => {
    const overlay = parsed.overlay!;
    expect(overlay.gates.map((g) => g.label)).toEqual(['GATE A', 'GATE B', 'GATE C']);
    expect(new Set(overlay.gates.map((g) => g.color.toUpperCase())).size).toBe(3);
    for (const queue of overlay.queues) {
      const gate = overlay.gates.find((g) => g.id === queue.gate_id)!;
      expect(queue.color.toUpperCase()).toBe(gate.color.toUpperCase());
    }
  });

  it('대기열 끝은 게이트 지점, 시작은 그린 대기열 시작 지점에 붙어 있다', () => {
    const overlay = parsed.overlay!;
    expect(overlay.queues).toHaveLength(3);
    for (const queue of overlay.queues) {
      const ends = queueEndpoints(queue)!;
      const gate = gatePosition(overlay, queue.gate_id);
      expect(distance(ends.end, gate, { units: 'meters' }), queue.id).toBeLessThan(0.5);
      if (queue.from_node_id) {
        const node = feature(queue.from_node_id);
        expect(distance(ends.start, node.geometry.coordinates as [number, number], { units: 'meters' }), queue.id).toBeLessThan(0.5);
      }
      expect(queueLengthM(queue), queue.id).toBeGreaterThan(50);
    }
    // 안내 이미지의 색 이름은 그대로 남긴다.
    expect(overlay.queues.map((q) => q.color_name)).toEqual(['주황', '노랑', '보라']);
  });

  it('축제 폴더에는 campus.json 스텁과 오버레이만 있고, 축제 전용 지점 6·구간 6은 오버레이 nodes/edges에 있다', () => {
    expect(merged.problems).toEqual([]);
    expect(() => read('outdoor.geojson')).toThrow();
    expect(() => read('connections.geojson')).toThrow();
    const overlay = parsed.overlay!;
    expect(overlay.nodes?.map((n) => n.id)).toEqual([
      'n_out_5bi5v6', 'n_out_es2qym', 'n_out_etkix7', 'n_out_gbebq7', 'n_out_j0ij6x', 'n_out_okpk39',
    ]);
    expect(overlay.edges?.map((e) => e.id)).toEqual(['e_out_fstga', 'e_out_fstgb', 'e_out_fstgc', 'e_out_fstsa', 'e_out_fstsb', 'e_out_fstsc']);
    // 좌표 정밀도는 원래 지도 값 그대로다(자르지 않는다).
    expect(overlay.nodes?.find((n) => n.id === 'n_out_okpk39')?.position).toEqual([127.0450335540001, 37.556354432943905]);
    // 오버레이의 nodes/edges는 지도에 그리지 않는다(표시는 게이트·대기열·부스만).
    expect(overlayToFeatures(overlay).features.some((f) => f.id.startsWith('n_out_') || f.id.startsWith('e_out_'))).toBe(false);
    // 축제 지도의 그래프는 일반 지도 전부 + 축제 12개다.
    expect(outdoor.features).toHaveLength(baseOutdoor.features.length + 12);
  });

  it('대기열 줄은 보행 그래프의 구간이 아니다(그린 대기열 전용 구간·지점은 지도에서 빠졌다)', () => {
    const baseIds = new Set(baseOutdoor.features.map((f) => f.id));
    const added = outdoor.features.filter((f) => !baseIds.has(f.id));
    // 축제 지도에 더한 것은 게이트·대기열 시작 지점 6곳과, 그 지점을 보행망에 잇는 짧은 연결 구간 6개뿐이다.
    expect(added.filter((f) => f.properties['kind'] === 'node').map((f) => f.id).sort()).toEqual([
      'n_out_5bi5v6', 'n_out_es2qym', 'n_out_etkix7', 'n_out_gbebq7', 'n_out_j0ij6x', 'n_out_okpk39',
    ]);
    const addedEdges = added.filter((f) => f.properties['kind'] === 'edge');
    expect(addedEdges).toHaveLength(6);
    for (const edge of addedEdges) {
      const from = edge.properties['from'] as string;
      const to = edge.properties['to'] as string;
      // 연결 구간의 한쪽 끝은 축제 지점, 다른 쪽은 원래 지도의 지점이다.
      const festivalEnd = [from, to].filter((id) => !baseIds.has(id));
      expect(festivalEnd).toHaveLength(1);
      expect(baseIds.has(festivalEnd[0] === from ? to : from)).toBe(true);
    }
    // 대기열 구간을 그리려고 만들었던 중간 지점·구간은 남아 있지 않다.
    for (const removed of ['n_out_jnk36o', 'n_out_79pw2x_drawn', 'e_out_6cw0ij', 'e_out_mln7f4']) {
      expect(outdoor.features.some((f) => f.id === removed), removed).toBe(false);
    }
  });

  it('대기열마다 이어 붙인 선을 하나의 점 목록으로 되돌릴 수 있다', () => {
    const overlay = parsed.overlay!;
    for (const queue of overlay.queues) {
      const line = queuePolyline(queue);
      expect(line.length).toBeGreaterThan(2);
      const summary = overlaySummary({ ...overlay, queues: [queue] });
      expect(summary.queueLengthM).toBeGreaterThan(50);
      expect(summary.gates).toBe(3);
    }
  });

  it('부스 블록은 실기기 확인용 예시 1개(말랑하냥, 애지문·사자상 앞)와 한마당 주점 13칸이다', () => {
    const booths = parsed.overlay!.booths;
    expect(booths).toHaveLength(14);
    expect(booths.find((b) => b.id === 'booth-mallang-slime')).toMatchObject({ name: '말랑하냥 : 수제 슬라임 공방', gate_id: 'gate-c' });
    // 한마당 주점: 같은 천막 자리를 날마다 다른 팀이 쓰므로 이름에 두 날(1일차·2일차 번호와 팀)을 함께 적는다(날짜별 이름은 표에).
    // 분류는 experience다 — 이 데이터에서는 체험 부스(말랑하냥)와 학생 주점 부스 모두 experience로 둔다(food는 먹거리 판매 부스용).
    const pubs = booths.filter((b) => b.id.startsWith('booth-hanmadang-'));
    expect(pubs).toHaveLength(13);
    expect(pubs.every((b) => b.zone === '한마당 주점' && b.category === 'experience' &&/^1일차 \d+\. .+ · 2일차 (?:\d+\. .+|휴무)$/.test(b.name ?? ''))).toBe(true);
    expect(parsed.overlay?.places?.map((p) => p.label)).toEqual(['메인 무대(노천극장)']);
  });
});

describe('오버레이 → 지도 Feature', () => {
  const overlay = parseFestivalOverlay(overlayJson).overlay!;
  const features = overlayToFeatures(overlay);

  it('게이트는 점, 대기열은 실선·점선 선, 점선 끝은 점으로 나온다', () => {
    const gates = features.features.filter((f) => f.properties.layer === 'festival-gate');
    expect(gates).toHaveLength(3);
    expect(gates.every((f) => f.geometry.type === 'Point')).toBe(true);
    const lines = features.features.filter((f) => f.properties.layer === 'festival-queue-line');
    expect(lines).toHaveLength(3);
    expect(lines.every((f) => f.geometry.type === 'LineString')).toBe(true);
    expect(lines.every((f) => (f.properties.width_m ?? 0) > 0)).toBe(true);
    // 부스 블록(말랑하냥 + 한마당 주점 13칸)은 모두 닫힌 폴리곤 면으로 나온다.
    const booths = features.features.filter((f) => f.properties.layer === 'festival-booth');
    expect(booths).toHaveLength(14);
    expect(booths.every((f) => f.geometry.type === 'Polygon')).toBe(true);
    expect(booths.some((f) => f.properties.booth_id === 'booth-mallang-slime')).toBe(true);
    // 지금 자료에는 끊긴 구간이 없어 점선·점은 없다.
    expect(features.features.filter((f) => f.properties.layer === 'festival-queue-gap')).toHaveLength(0);
  });

  it('점선 구간은 점(dot)과 점선(gap) Feature를 함께 만든다', () => {
    const withGap: FestivalOverlay = {
      ...overlay,
      queues: [{
        ...overlay.queues[0]!,
        segments: [
          { type: 'line', coordinates: overlay.queues[0]!.segments[0]!.coordinates.slice(0, 2) },
          { type: 'dashed_gap', coordinates: [[127.045, 37.556], [127.0451, 37.5561]], dot_radius_m: 1.2, note: '공사 구간' },
          { type: 'line', coordinates: [[127.0451, 37.5561], [127.0452, 37.5562]] },
        ],
      }],
    };
    const result = overlayToFeatures(withGap).features;
    const gap = result.filter((f) => f.properties.layer === 'festival-queue-gap');
    const dots = result.filter((f) => f.properties.layer === 'festival-queue-dot');
    expect(gap).toHaveLength(1);
    expect(gap[0]!.properties.dash_m).toBeGreaterThan(0);
    expect(gap[0]!.properties.gap_m).toBeGreaterThan(0);
    expect(dots).toHaveLength(2);
    expect(dots[0]!.properties.dot_radius_m).toBe(1.2);
    expect(dots.every((f) => f.geometry.type === 'Point')).toBe(true);
  });
});

describe('오버레이 뜻 검사', () => {
  const valid = parseFestivalOverlay(overlayJson).overlay!;

  it('게이트 id·색이 겹치면 알린다', () => {
    const duplicate = { ...valid, gates: [...valid.gates, { ...valid.gates[0]! }] };
    expect(overlayProblems(duplicate).join('\n')).toContain('중복');
    const sameColor = { ...valid, gates: valid.gates.map((g, i) => ({ ...g, color: i === 0 ? '#FACC15' : i === 1 ? '#facc15' : g.color })) };
    expect(overlayProblems(sameColor).join('\n')).toContain('색이 같습니다');
  });

  it('없는 게이트를 가리키거나 색이 다르면 알린다', () => {
    const badGate = { ...valid, queues: [{ ...valid.queues[0]!, gate_id: 'gate-x' }] };
    expect(overlayProblems(badGate).join('\n')).toContain('없는 게이트');
    const badColor = { ...valid, queues: [{ ...valid.queues[0]!, color: '#000000' }] };
    expect(overlayProblems(badColor).join('\n')).toContain('색');
  });

  it('닫히지 않은 부스 폴리곤과 넓이 0을 알린다', () => {
    const square: FestivalOverlay['booths'][number] = {
      id: 'booth-001',
      polygon: [[127.045, 37.556], [127.0451, 37.556], [127.0451, 37.5561], [127.045, 37.5561]],
    };
    expect(overlayProblems({ ...valid, booths: [square] }).join('\n')).toContain('닫히지 않았습니다');
    const closed = { ...square, polygon: [...square.polygon, square.polygon[0]!] };
    expect(overlayProblems({ ...valid, booths: [closed] })).toEqual([]);
    expect(boothAreaM2(closed.polygon)).toBeGreaterThan(50);
  });

  it('스키마가 어긋난 파일은 overlay 없이 문제를 돌려준다', () => {
    const result = parseFestivalOverlay({ format: FESTIVAL_OVERLAY_FORMAT, campus_id: 'x', gates: [], queues: [], booths: [] , extra: 1 });
    expect(result.overlay).toBeNull();
    expect(result.problems.length).toBeGreaterThan(0);
    const lineWithDot = parseFestivalOverlay({ ...valid, queues: [{ ...valid.queues[0]!, segments: [{ type: 'line', coordinates: valid.queues[0]!.segments[0]!.coordinates, dot_radius_m: 1 }] }] });
    expect(lineWithDot.overlay).toBeNull();
  });
});

describe('오버레이 nodes/edges 뜻 검사', () => {
  const valid = parseFestivalOverlay(overlayJson).overlay!;

  it('nodes/edges가 없는 파일은 정상이다', () => {
    const { nodes: _n, edges: _e, ...rest } = valid;
    expect(overlayProblems(rest)).toEqual([]);
  });

  it('지점·구간 id 중복, 구간 id와 지점 id 겹침, 시작=끝을 알린다', () => {
    const nodes = valid.nodes!;
    const edges = valid.edges!;
    expect(overlayProblems({ ...valid, nodes: [...nodes, nodes[0]!] }).join('\n')).toContain('지점(nodes) id "n_out_5bi5v6"가 중복');
    expect(overlayProblems({ ...valid, edges: [...edges, edges[0]!] }).join('\n')).toContain('구간(edges) id "e_out_fstga"가 중복');
    expect(overlayProblems({ ...valid, edges: [...edges, { ...edges[0]!, id: 'n_out_5bi5v6' }] }).join('\n')).toContain('지점(nodes) id와 같습니다');
    expect(overlayProblems({ ...valid, edges: [{ ...edges[0]!, to: edges[0]!.from }] }).join('\n')).toContain('시작과 끝이 같은 지점');
  });

  it('스키마는 지점 id 모양과 구간 좌표 2개 이상을 요구한다', () => {
    expect(parseFestivalOverlay({ ...valid, nodes: [{ id: 'bad id', position: [127, 37] }] }).overlay).toBeNull();
    expect(parseFestivalOverlay({ ...valid, edges: [{ id: 'e1', from: 'a', to: 'b', coordinates: [[127, 37]] }] }).overlay).toBeNull();
  });

  it('저장 형식은 nodes/edges를 id 순으로 두고 좌표 자릿수를 자르지 않는다', () => {
    const text = formatFestivalOverlay(valid);
    const reread = parseFestivalOverlay(JSON.parse(text)).overlay!;
    expect(reread.nodes).toEqual(valid.nodes);
    expect(reread.edges).toEqual(valid.edges);
    expect(text).toContain('"position": [127.0450335540001,37.556354432943905]');
    const { nodes: _n, edges: _e, ...rest } = valid;
    expect(formatFestivalOverlay(rest)).not.toContain('"nodes"');
  });
});

describe('저장 형식', () => {
  it('id 순으로 정렬하고 좌표를 한 줄에 두며, 다시 읽어도 같다', () => {
    const overlay = parseFestivalOverlay(overlayJson).overlay!;
    const text = formatFestivalOverlay(overlay);
    expect(text.endsWith('\n')).toBe(true);
    const reread = parseFestivalOverlay(JSON.parse(text));
    expect(reread.problems).toEqual([]);
    expect(reread.overlay).toEqual(normalizeOverlay(overlay));
    // 좌표 배열은 줄을 나누지 않는다(사람이 읽고 diff를 보기 쉽게).
    expect(text).toContain('"position": [127.0450336,37.5563544]');
    expect(text).not.toContain('[\n        127.04');
    const ids = normalizeOverlay(overlay).queues.map((q) => q.id);
    expect(ids).toEqual([...ids].sort());
  });
});

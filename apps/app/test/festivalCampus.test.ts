// 축제 탭 전용 지도 분리: 일반 지도·길찾기 탭은 hanyang-seoul, 축제 부스·게이트·동선은 hanyang-seoul-festival.
// RN·MapLibre 컴포넌트는 import하지 않는다(소스 문자열과 순수 모듈로 확인).
import { readFileSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { CAMPUS_ID, FESTIVAL_CAMPUS_ID, NOTICE, createCampusMapReader, festivalCampusDataWithFallback, type CampusMapReader } from '../src/campus/remote.ts';
import { campusIdOf, campusScopeOf } from '../src/campus/scope.ts';
import { loadBundledCampus } from '../src/campus/loadBundledCampus.ts';
import { connectionFromValues } from '../src/features/content/connection.ts';
import { essayDestination, eventDestination, stageDestination, stallDestination } from '../src/features/content/destinations.ts';
import { DEMO_CONTENT } from '../src/features/content/mock.ts';
import { flowDestination, gateDestination, guideFlowDestination } from '../src/features/festival/flow.ts';
import { festivalGuide } from '../src/features/festival/guide.ts';
import { stallPlaces } from '../src/features/festival/boothPlaces.ts';
import { computeRoute } from '../src/route/routeEngine.ts';
import { placeDestination, planIntent, type Destination } from '../src/state/model.ts';
import { META, bundleFrom, bundleOf, nodeFeature } from './helpers.ts';

const source = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const BASE_DIR = fileURLToPath(new URL('../../../data/campuses/hanyang-seoul', import.meta.url));
const FESTIVAL_DIR = fileURLToPath(new URL('../../../data/campuses/hanyang-seoul-festival', import.meta.url));
const BOOTH_MAP = source('../src/features/festival/BoothMap.tsx');
const SCREEN = source('../src/features/map/MapScreen.tsx');
const BUNDLE_HOOK = source('../src/hooks/useCampusBundle.ts');
const FESTIVAL_HOOK = source('../src/hooks/useFestivalCampus.ts');

/** 캠퍼스 폴더의 모든 파일(경로 → 본문). */
async function filesOf(dir: string): Promise<Map<string, string>> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  const files = new Map<string, string>();
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const path = relative(dir, join(entry.parentPath, entry.name)).split(sep).join('/');
    files.set(path, await readFile(join(entry.parentPath, entry.name), 'utf8'));
  }
  return files;
}

// 축제 지도에만 찍은 지점: 한양존 GateA·GateB, 프렌즈존 GateC 와 그 대기열 시작 지점(지도 편집기에서 사용자가 등록).
const GATE_NODES = { 'gate-a': 'n_out_okpk39', 'gate-b': 'n_out_j0ij6x', 'gate-c': 'n_out_es2qym' } as const;
const QUEUE_NODES = { 'queue-orange': 'n_out_5bi5v6', 'queue-yellow': 'n_out_etkix7', 'queue-purple': 'n_out_gbebq7' } as const;
const FESTIVAL_NODE_IDS = [...Object.values(GATE_NODES), ...Object.values(QUEUE_NODES)];

interface GeoJsonFeature { id?: string; properties?: Record<string, unknown> }
const featuresOf = (text: string): GeoJsonFeature[] => (JSON.parse(text) as { features: GeoJsonFeature[] }).features;

const stall = { ...DEMO_CONTENT.stalls[0]!, nodeId: 'n_festival_stall' };

describe('축제 전용 지도 데이터(data/campuses/hanyang-seoul-festival)', () => {
  it('일반 지도를 그대로 복사하고 campus.json·축제용 outdoor.geojson·축제 오버레이만 더 있다', async () => {
    const base = await filesOf(BASE_DIR);
    const festival = await filesOf(FESTIVAL_DIR);
    // 축제 지도에는 표시 전용 오버레이 파일(festival-overlay.json)이 하나 더 있다.
    expect([...festival.keys()].sort()).toEqual([...[...base.keys()], 'festival-overlay.json'].sort());
    for (const [path, text] of base) {
      if (path === 'campus.json' || path === 'outdoor.geojson') continue;
      expect(festival.get(path), path).toBe(text);
    }
    const meta = JSON.parse(festival.get('campus.json')!) as { id: string; name: string; schema_version: string };
    expect(meta.id).toBe(FESTIVAL_CAMPUS_ID);
    expect(meta.name).toBe('한양대학교 서울캠퍼스 (축제)');
    expect(meta.schema_version).toBe('0.2');
    // outdoor.geojson은 일반 지도의 피처를 그대로 두고 게이트·대기열 지점과 그 지점을 잇는 연결 구간만 더한다.
    const baseOutdoor = new Map(featuresOf(base.get('outdoor.geojson')!).map((feature) => [feature.id, feature]));
    const festivalOutdoor = new Map(featuresOf(festival.get('outdoor.geojson')!).map((feature) => [feature.id, feature]));
    for (const [id, feature] of baseOutdoor) expect(festivalOutdoor.get(id), id).toEqual(feature);
    const added = [...festivalOutdoor.keys()].filter((id) => !baseOutdoor.has(id));
    for (const id of FESTIVAL_NODE_IDS) expect(added, id).toContain(id);
    // 대기열 줄은 보행 그래프가 아니라 오버레이 파일에 있고, 그 게이트 지점을 가리킨다.
    const overlay = JSON.parse(festival.get('festival-overlay.json')!) as { format: string; campus_id: string; gates: { id: string; node_id: string }[] };
    expect(overlay.format).toBe('campo-festival-overlay/1');
    expect(overlay.campus_id).toBe(FESTIVAL_CAMPUS_ID);
    expect(Object.fromEntries(overlay.gates.map((gate) => [gate.id, gate.node_id]))).toEqual(GATE_NODES);
  });

  it('앱이 읽는 모양(번들)에서도 일반 지도 지점을 그대로 두고 축제 지점을 더한다', async () => {
    const base = loadBundledCampus(await bundleOf(BASE_DIR, CAMPUS_ID));
    const festival = loadBundledCampus(await bundleOf(FESTIVAL_DIR, FESTIVAL_CAMPUS_ID));
    expect(festival.info.id).toBe(FESTIVAL_CAMPUS_ID);
    expect(festival.info.name).toBe('한양대학교 서울캠퍼스 (축제)');
    expect(festival.counts.buildings).toBe(base.counts.buildings);
    // 지점 id는 일반 지도의 것을 모두 갖고, 축제 지도에만 찍은 게이트·대기열 지점이 더 있다.
    for (const [id, node] of base.graph.nodes) expect(festival.graph.nodes.get(id), id).toEqual(node);
    const addedNodes = [...festival.graph.nodes.keys()].filter((id) => !base.graph.nodes.has(id));
    expect(addedNodes.length).toBeGreaterThan(0);
    for (const id of FESTIVAL_NODE_IDS) {
      expect(addedNodes, id).toContain(id);
      expect(base.graph.nodes.has(id), id).toBe(false);
    }
  });
});

describe('축제 게이트·대기열 지점 연결', () => {
  it('축제 데이터의 게이트 3곳과 대기열 3곳이 등록한 지점 id를 들고 있다', () => {
    const guide = festivalGuide(DEMO_CONTENT.festivals[0]);
    expect(Object.fromEntries(guide.gates.map((gate) => [gate.id, gate.nodeId]))).toEqual(GATE_NODES);
    const queues = guide.flows.filter((flow) => flow.kind === 'queue');
    expect(Object.fromEntries(queues.map((flow) => [flow.id, [flow.fromNodeId, flow.nodeId]])))
      .toEqual({ 'queue-orange': ['n_out_5bi5v6', 'n_out_j0ij6x'], 'queue-yellow': ['n_out_etkix7', 'n_out_okpk39'], 'queue-purple': ['n_out_gbebq7', 'n_out_es2qym'] });
    // 대기열의 도착지는 그 존의 게이트다.
    for (const [queueId, gateId] of [['queue-orange', 'gate-b'], ['queue-yellow', 'gate-a'], ['queue-purple', 'gate-c']] as const) {
      expect(queues.find((flow) => flow.id === queueId)?.nodeId).toBe(GATE_NODES[gateId]);
      expect(guide.gates.find((gate) => gate.id === gateId)?.nodeId).toBe(GATE_NODES[gateId]);
    }
  });

  it('게이트를 누르면 축제 지도에서 그 지점이 선택된다(일반 지도에는 없는 지점이다)', async () => {
    const festival = loadBundledCampus(await bundleOf(FESTIVAL_DIR, FESTIVAL_CAMPUS_ID));
    const base = loadBundledCampus(await bundleOf(BASE_DIR, CAMPUS_ID));
    const guide = festivalGuide(DEMO_CONTENT.festivals[0]);
    for (const gate of guide.gates) {
      const target = gateDestination(gate);
      expect(target.nodeId).toBe(GATE_NODES[gate.id as keyof typeof GATE_NODES]);
      const plan = planIntent(festival, target);
      expect(plan.destination.kind, gate.id).toBe('selected');
      expect(plan.destination.kind === 'selected' && plan.destination.place.id).toBe(target.nodeId);
      expect(planIntent(base, target).destination.kind, gate.id).toBe('search');
    }
  });

  it('대기열을 누르면 대기열 시작 지점에서 그 게이트까지 축제 지도로 길을 찾는다', async () => {
    const festival = loadBundledCampus(await bundleOf(FESTIVAL_DIR, FESTIVAL_CAMPUS_ID));
    const guide = festivalGuide(DEMO_CONTENT.festivals[0]);
    for (const flow of guide.flows.filter((item) => item.kind === 'queue')) {
      const target = guideFlowDestination(flow);
      expect(target.fromNodeId).toBe(QUEUE_NODES[flow.id as keyof typeof QUEUE_NODES]);
      const plan = planIntent(festival, target);
      expect(plan.destination.kind, flow.id).toBe('selected');
      expect(plan.start?.id, flow.id).toBe(target.fromNodeId);
      expect(plan.missingFlow, flow.id).toBe(false);
      const state = computeRoute(festival, { from: { kind: 'node', nodeId: target.fromNodeId! }, to: { kind: 'node', nodeId: target.nodeId! }, mode: 'shortest' });
      expect(state.status, flow.id).toBe('ok');
      expect(state.route!.nodeIds[0], flow.id).toBe(target.fromNodeId);
      expect(state.route!.nodeIds[state.route!.nodeIds.length - 1], flow.id).toBe(target.nodeId);
      expect(state.route!.timeSec, flow.id).toBeGreaterThan(0);
    }
  });
});

describe('어느 지도를 쓰는가', () => {
  it('일반 지도·길찾기는 hanyang-seoul', () => {
    expect(CAMPUS_ID).toBe('hanyang-seoul');
    expect(FESTIVAL_CAMPUS_ID).toBe('hanyang-seoul-festival');
    expect(campusIdOf('base')).toBe(CAMPUS_ID);
    expect(campusIdOf('festival')).toBe(FESTIVAL_CAMPUS_ID);
    const essay = essayDestination(DEMO_CONTENT.essays[0]!);
    const event = eventDestination(DEMO_CONTENT.events[0]!);
    const place = placeDestination({ id: 'n_out_0001', name: '정문', nodeType: 'poi', buildingId: null, level: null, lat: 37.557, lng: 127.045 });
    for (const target of [essay, event, place]) {
      expect(campusScopeOf(target)).toBe('base');
      expect(campusScopeOf(target).valueOf()).not.toBe('festival');
    }
  });

  it('축제 탭의 부스·무대·게이트·동선 목적지만 hanyang-seoul-festival', () => {
    const target = stallDestination(stall);
    expect(campusScopeOf(target)).toBe('festival');
    expect(campusScopeOf(stageDestination(DEMO_CONTENT.performances[0]!))).toBe('festival');
    expect(campusScopeOf(gateDestination({ id: 'g1', label: 'GATE A' }))).toBe('festival');
    expect(campusScopeOf(guideFlowDestination({ id: 'f1', kind: 'enter', title: '입장' }))).toBe('festival');
    for (const flow of ['enter', 'queue', 'exit'] as const) expect(campusScopeOf(flowDestination(stall, flow))).toBe('festival');
    // campus가 없는 예전 모양의 목적지는 일반 지도다.
    const legacy: Destination = { key: 'x', name: 'x', searchTerm: 'x', nodeId: null, kind: 'place', demo: false };
    expect(campusScopeOf(legacy)).toBe('base');
  });

  it('축제 지도에서만 있는 게이트 지점은 축제 지도로 찾고, 일반 지도에서는 찾지 못한다', () => {
    const base = loadBundledCampus(bundleFrom(META, [nodeFeature('n_out_0001', 127.045, 37.557)]));
    const festivalMeta = { ...META, id: FESTIVAL_CAMPUS_ID };
    const festival = loadBundledCampus(bundleFrom(festivalMeta, [nodeFeature('n_out_0001', 127.045, 37.557), nodeFeature('n_festival_gate_a', 127.046, 37.5575)]));
    const gate = gateDestination({ id: 'g1', label: 'GATE A', nodeId: 'n_festival_gate_a', nearBy: '역사관' });
    const onFestival = planIntent(festival, gate);
    expect(onFestival.destination.kind).toBe('selected');
    expect(onFestival.destination.kind === 'selected' && onFestival.destination.place.id).toBe('n_festival_gate_a');
    // 일반 지도에는 그 지점이 없으므로 조용히 다른 장소를 고르지 않고 검색으로 넘긴다.
    const onBase = planIntent(base, gate);
    expect(onBase.destination.kind).toBe('search');
  });

  it('부스 지도는 축제 지도 지점만 찍는다(부스가 가리키는 지점이 그 지도에 없으면 그리지 않는다)', () => {
    const festival = loadBundledCampus(bundleFrom({ ...META, id: FESTIVAL_CAMPUS_ID }, [
      nodeFeature('n_festival_stall', 127.045, 37.557, { node_type: 'poi', name: '부스 4' }),
      nodeFeature('n_other', 127.046, 37.557, { node_type: 'poi', name: '다른 지점' }),
    ]));
    expect(stallPlaces(festival, [stall]).map((place) => place.id)).toEqual(['n_festival_stall']);
    expect(stallPlaces(festival, [{ ...stall, nodeId: null }])).toEqual([]);
  });
});

describe('앱 연결', () => {
  it('지도 화면은 서버 지도를 앱을 켤 때 한 번만 받는다(새로고침 Hook·버튼 없음)', () => {
    // 시트의 「지도 새로고침」을 없애면서 새로고침 상태 Hook도 부르지 않는다(조건부 Hook 호출이 생길 여지도 없다).
    expect(SCREEN).not.toContain('useCampusRefreshing');
    expect(SCREEN).not.toContain('useFestivalCampusRefreshing');
  });

  it('부스 지도와 지도 화면이 축제 전용 지도 훅을 쓴다', () => {
    expect(BOOTH_MAP).toContain('useFestivalCampus()');
    expect(BOOTH_MAP).toContain('stallPlaces(campus, stalls)');
    expect(SCREEN).toContain('useFestivalCampus()');
    expect(SCREEN).toContain('campusScopeOf(target)');
    expect(FESTIVAL_HOOK).toContain('bundledFestivalCampus');
    expect(BUNDLE_HOOK).toContain('createCampusBundleStore(FESTIVAL_CAMPUS_ID, () => APP_CONNECTION.readCampusFestival)');
    // 일반 지도 훅은 그대로 hanyang-seoul을 쓴다.
    expect(BUNDLE_HOOK).toContain('createCampusBundleStore(CAMPUS_ID, () => APP_CONNECTION.readCampus)');
    expect(source('../src/hooks/useCampusData.ts')).toContain('bundledCampus');
  });

  it('축제 지도는 서버에 없어도 안내하지 않고, 서버 지도가 깨졌으면 알린다', async () => {
    const bundled = loadBundledCampus(bundleFrom({ ...META, id: FESTIVAL_CAMPUS_ID }, [nodeFeature('n_out_0001', 127.045, 37.557)]));
    // 서버에 축제 지도가 아직 없음(빈 답): 앱 번들로 정상 동작, "받지 못했다"는 안내 없음.
    const missing = festivalCampusDataWithFallback({ bundle: null, source: 'bundled', message: NOTICE.failed }, bundleFrom({ ...META, id: FESTIVAL_CAMPUS_ID }, [nodeFeature('n_out_0001', 127.045, 37.557)]));
    expect(missing.status).toBe('ready');
    expect(missing.issues).not.toContain(NOTICE.failed);
    expect(missing.counts).toEqual(bundled.counts);
    expect(festivalCampusDataWithFallback({ bundle: null, source: 'bundled', message: NOTICE.noConnection }, bundleFrom(META, [])).issues).not.toContain(NOTICE.noConnection);
    // 서버에 축제 지도가 있는데 읽을 수 없음: 그 사실은 알린다.
    const broken = festivalCampusDataWithFallback({ bundle: { campus: FESTIVAL_CAMPUS_ID, files: [{ path: 'campus.json', text: '{"id": ' }] }, source: 'server', message: null }, bundleFrom({ ...META, id: FESTIVAL_CAMPUS_ID }, [nodeFeature('n_out_0001', 127.045, 37.557)]));
    expect(broken.issues[0]).toBe(NOTICE.unreadable);
  });

  it('서버 축제 지도는 campus_id = hanyang-seoul-festival로 읽는다', async () => {
    const calls: URL[] = [];
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      calls.push(new URL(String(input)));
      return new Response(JSON.stringify([{ path: 'campus.json', text: `{"id":"${FESTIVAL_CAMPUS_ID}"}` }]));
    }) as unknown as typeof fetch;
    const conn = connectionFromValues('https://example.supabase.co', 'sb_publishable_test_only', fetcher);
    const read = conn.readCampusFestival as CampusMapReader;
    expect(read).not.toBeNull();
    const files = await read();
    expect(files).toEqual([{ path: 'campus.json', text: `{"id":"${FESTIVAL_CAMPUS_ID}"}` }]);
    expect(calls[0]!.searchParams.get('campus_id')).toBe(`eq.${FESTIVAL_CAMPUS_ID}`);
    // 연결 정보가 없으면 둘 다 없다(앱 번들 지도).
    const none = connectionFromValues(undefined, undefined, fetcher);
    expect(none.readCampus).toBeNull();
    expect(none.readCampusFestival).toBeNull();
    // 같은 reader가 일반 지도도 campus_id = hanyang-seoul로 읽는다(서로 섞이지 않는다).
    const baseCalls: URL[] = [];
    const baseReader = createCampusMapReader({ url: 'https://example.supabase.co', publicKey: 'sb_publishable_test_only' }, (async (input: RequestInfo | URL) => {
      baseCalls.push(new URL(String(input)));
      return new Response(JSON.stringify([{ path: 'campus.json', text: '{"id":"hanyang-seoul"}' }]));
    }) as unknown as typeof fetch);
    await baseReader();
    expect(baseCalls[0]!.searchParams.get('campus_id')).toBe('eq.hanyang-seoul');
  });
});

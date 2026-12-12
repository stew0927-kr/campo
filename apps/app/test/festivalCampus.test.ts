// 축제 탭 전용 지도 분리: 일반 지도·길찾기 탭은 hanyang-seoul, 축제 부스·게이트·동선은 hanyang-seoul-festival.
// 축제 지도는 복제본이 아니라 일반 지도 최신 + festival-overlay.json의 nodes/edges를 합친 것이다(mergeFestivalCampus).
// RN·MapLibre 컴포넌트는 import하지 않는다(소스 문자열과 순수 모듈로 확인).
import { readFileSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { CAMPUS_ID, FESTIVAL_CAMPUS_ID, FESTIVAL_NAME, NOTICE, createCampusMapReader, createFestivalCampusMapReader, festivalCampusDataWithFallback, type CampusMapReader } from '../src/campus/remote.ts';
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
import { mergeFestivalCampus } from '@campo/core';
import { META, bundleFrom, bundleOf, festivalBundleOf, nodeFeature } from './helpers.ts';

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
  it('축제 폴더는 campus.json 스텁 + festival-overlay.json만 갖고, 지도 데이터는 복제하지 않는다', async () => {
    const base = await filesOf(BASE_DIR);
    const festival = await filesOf(FESTIVAL_DIR);
    expect([...festival.keys()].sort()).toEqual(['campus.json', 'festival-overlay.json']);
    // 정체성 스텁: id·name만 축제용이고 center/bbox는 일반 지도와 같다(지도는 항상 일반 지도 campus.json을 읽는다).
    const meta = JSON.parse(festival.get('campus.json')!) as { id: string; name: string; schema_version: string; center: unknown; bbox: unknown };
    const baseMeta = JSON.parse(base.get('campus.json')!) as { center: unknown; bbox: unknown };
    expect(meta.id).toBe(FESTIVAL_CAMPUS_ID);
    expect(meta.name).toBe(FESTIVAL_NAME);
    expect(meta.schema_version).toBe('0.2');
    expect(meta.center).toEqual(baseMeta.center);
    expect(meta.bbox).toEqual(baseMeta.bbox);
    // 게이트·대기열 지점과 그 연결 구간은 오버레이의 nodes/edges에 있고, 일반 지도에는 없다.
    const overlay = JSON.parse(festival.get('festival-overlay.json')!) as {
      format: string; campus_id: string; gates: { id: string; node_id: string }[];
      nodes: { id: string }[]; edges: { id: string; from: string; to: string }[];
    };
    expect(overlay.format).toBe('campo-festival-overlay/1');
    expect(overlay.campus_id).toBe(FESTIVAL_CAMPUS_ID);
    expect(Object.fromEntries(overlay.gates.map((gate) => [gate.id, gate.node_id]))).toEqual(GATE_NODES);
    expect(overlay.nodes.map((node) => node.id).sort()).toEqual([...FESTIVAL_NODE_IDS].sort());
    expect(overlay.edges).toHaveLength(6);
    const baseOutdoor = new Map(featuresOf(base.get('outdoor.geojson')!).map((feature) => [feature.id, feature]));
    for (const id of FESTIVAL_NODE_IDS) expect(baseOutdoor.has(id), id).toBe(false);
    // 연결 구간의 다른 쪽 끝은 일반 지도에 이미 있는 지점이다.
    for (const edge of overlay.edges) {
      expect(FESTIVAL_NODE_IDS, edge.id).toContain(edge.from);
      expect(baseOutdoor.has(edge.to), edge.id).toBe(true);
    }
  });

  it('앱이 읽는 모양(합친 번들)에서도 일반 지도 지점을 그대로 두고 축제 지점을 더한다', async () => {
    const base = loadBundledCampus(await bundleOf(BASE_DIR, CAMPUS_ID));
    const overlayText = (await filesOf(FESTIVAL_DIR)).get('festival-overlay.json')!;
    const merged = mergeFestivalCampus((await bundleOf(BASE_DIR, CAMPUS_ID)).files, overlayText, { campusId: FESTIVAL_CAMPUS_ID, name: FESTIVAL_NAME });
    expect(merged.problems).toEqual([]);
    const festival = loadBundledCampus({ campus: FESTIVAL_CAMPUS_ID, files: merged.files });
    expect(festival.info.id).toBe(FESTIVAL_CAMPUS_ID);
    expect(festival.info.name).toBe('한양대학교 서울캠퍼스 (축제)');
    expect(festival.counts.buildings).toBe(base.counts.buildings);
    // 지점 id는 일반 지도의 것을 모두 갖고, 축제 지도에만 찍은 게이트·대기열 지점 6곳이 더 있다.
    for (const [id, node] of base.graph.nodes) expect(festival.graph.nodes.get(id), id).toEqual(node);
    const addedNodes = [...festival.graph.nodes.keys()].filter((id) => !base.graph.nodes.has(id));
    expect(addedNodes.sort()).toEqual([...FESTIVAL_NODE_IDS].sort());
    for (const id of FESTIVAL_NODE_IDS) expect(base.graph.nodes.has(id), id).toBe(false);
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
    const festival = loadBundledCampus(await festivalBundleOf());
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
    const festival = loadBundledCampus(await festivalBundleOf());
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
    // 오프라인·폴백 축제 지도는 앱 번들 일반 지도 + 축제 오버레이 번들을 합친다.
    expect(FESTIVAL_HOOK).toContain('bundledFestivalCampus');
    expect(FESTIVAL_HOOK).toContain('bundledCampus');
    expect(FESTIVAL_HOOK).toContain('mergeFestivalCampus(');
    // 서버 축제 지도는 일반 지도 + 오버레이를 합치는 reader로 읽는다.
    expect(source('../src/features/content/connection.ts')).toContain('readCampusFestival: createFestivalCampusMapReader(config, fetcher)');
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

  it('축제 reader는 base(hanyang-seoul) 최신 + festival-overlay.json 행을 합쳐 읽는다', async () => {
    const baseFiles = (await bundleOf(BASE_DIR, CAMPUS_ID)).files;
    const overlayText = (await filesOf(FESTIVAL_DIR)).get('festival-overlay.json')!;
    const calls: URL[] = [];
    const fetcher = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      calls.push(url);
      if (url.searchParams.get('campus_id') === `eq.${CAMPUS_ID}`) return new Response(JSON.stringify(baseFiles));
      return new Response(JSON.stringify([{ path: 'festival-overlay.json', text: overlayText }]));
    }) as unknown as typeof fetch;
    const conn = connectionFromValues('https://example.supabase.co', 'sb_publishable_test_only', fetcher);
    const read = conn.readCampusFestival as CampusMapReader;
    expect(read).not.toBeNull();
    const files = await read();
    // 쿼리는 2번: 일반 지도 전체, 그리고 축제 캠퍼스의 오버레이 한 행.
    expect(calls).toHaveLength(2);
    expect(calls[0]!.searchParams.get('campus_id')).toBe(`eq.${CAMPUS_ID}`);
    expect(calls[0]!.searchParams.get('path')).toBeNull();
    expect(calls[1]!.searchParams.get('campus_id')).toBe(`eq.${FESTIVAL_CAMPUS_ID}`);
    expect(calls[1]!.searchParams.get('path')).toBe('eq.festival-overlay.json');
    // 합친 결과: 일반 지도 건물 그대로 + 축제 지점, 오버레이는 맨 뒤.
    expect(files.at(-1)).toEqual({ path: 'festival-overlay.json', text: overlayText });
    const festival = loadBundledCampus({ campus: FESTIVAL_CAMPUS_ID, files });
    const base = loadBundledCampus({ campus: CAMPUS_ID, files: baseFiles });
    expect(festival.info.id).toBe(FESTIVAL_CAMPUS_ID);
    expect(festival.counts.buildings).toBe(base.counts.buildings);
    for (const id of FESTIVAL_NODE_IDS) expect(festival.graph.nodes.has(id), id).toBe(true);

    // 오버레이 행이 없거나 읽지 못해도 일반 지도만으로 정상(던지지 않는다).
    for (const overlayResponse of [() => new Response('[]'), () => new Response('oops', { status: 500 })]) {
      const reader = createFestivalCampusMapReader({ url: 'https://example.supabase.co', publicKey: 'sb_publishable_test_only' }, (async (input: RequestInfo | URL) => {
        const url = new URL(String(input));
        return url.searchParams.get('campus_id') === `eq.${CAMPUS_ID}` ? new Response(JSON.stringify(baseFiles)) : overlayResponse();
      }) as unknown as typeof fetch);
      const onlyBase = await reader();
      expect(onlyBase.some((file) => file.path === 'festival-overlay.json')).toBe(false);
      expect(JSON.parse(onlyBase.find((file) => file.path === 'campus.json')!.text).id).toBe(FESTIVAL_CAMPUS_ID);
    }
    // 일반 지도를 못 읽으면 던진다(loadRemoteCampus가 앱 번들로 폴백한다).
    const failing = createFestivalCampusMapReader({ url: 'https://example.supabase.co', publicKey: 'sb_publishable_test_only' }, (async () => new Response('[]')) as unknown as typeof fetch);
    await expect(failing()).rejects.toThrow();

    // 연결 정보가 없으면 둘 다 없다(앱 번들 지도).
    const none = connectionFromValues(undefined, undefined, fetcher);
    expect(none.readCampus).toBeNull();
    expect(none.readCampusFestival).toBeNull();
    // 일반 지도 reader는 campus_id = hanyang-seoul만 읽는다(서로 섞이지 않는다).
    const baseCalls: URL[] = [];
    const baseReader = createCampusMapReader({ url: 'https://example.supabase.co', publicKey: 'sb_publishable_test_only' }, (async (input: RequestInfo | URL) => {
      baseCalls.push(new URL(String(input)));
      return new Response(JSON.stringify([{ path: 'campus.json', text: '{"id":"hanyang-seoul"}' }]));
    }) as unknown as typeof fetch);
    await baseReader();
    expect(baseCalls[0]!.searchParams.get('campus_id')).toBe('eq.hanyang-seoul');
  });
});

// Phase 3: 앱의 축제 오버레이(게이트 색·대기열 줄·부스 블록) 표시와 검색 분리.
// RN·MapLibre 컴포넌트는 import하지 않는다(순수 모듈과 소스 문자열로 확인).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import type { FestivalOverlay } from '@campo/core';
import { loadBundledCampus } from '../src/campus/loadBundledCampus.ts';
import { CAMPUS_ID, FESTIVAL_CAMPUS_ID } from '../src/campus/remote.ts';
import { FESTIVAL_OVERLAY_SHOW_DRAFT, FESTIVAL_SEARCH_ENABLED } from '../src/features/festival/config.ts';
import {
  DIM_LIGHTEN, DIM_SATURATION, EMPTY_OVERLAY_STATE, FESTIVAL_OVERLAY_PATH, OVERLAY_NOTICES, dimColor, drawnOverlay,
  festivalOnlyPlaceIds, festivalOverlayFrame, festivalSearchExclusions, gateIdForNodes, overlayNotice, readFestivalOverlay,
  type FestivalOverlayFrame,
} from '../src/features/festival/overlay.ts';
import { DIM_WIDTH_FACTOR, FESTIVAL_FILTERS, QUEUE_GAP_DASH, festivalLayerPaints, metersPerPixel, zoomValue } from '../src/features/map/festivalLayers.ts';
import { searchPlaces } from '../src/features/map/model.ts';
import type { BundledCampus } from '../src/campus/types.ts';
import { bundleOf, festivalBundleOf } from './helpers.ts';

const source = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const FESTIVAL_DIR = fileURLToPath(new URL('../../../data/campuses/hanyang-seoul-festival', import.meta.url));
const BASE_DIR = fileURLToPath(new URL('../../../data/campuses/hanyang-seoul', import.meta.url));
const MAP_SCREEN = source('../src/features/map/MapScreen.tsx');
const CAMPUS_MAP = source('../src/features/map/CampusMap.tsx');
const BUNDLER = readFileSync(new URL('../scripts/bundle-campus.mjs', import.meta.url), 'utf8');
const REPO_OVERLAY_TEXT = readFileSync(`${FESTIVAL_DIR}/${FESTIVAL_OVERLAY_PATH}`, 'utf8');
const REPO_OVERLAY = JSON.parse(REPO_OVERLAY_TEXT) as FestivalOverlay;
/** 앱 축제 오버레이 번들과 같은 모양(bundle-campus.mjs가 만드는 assets/campus-festival.generated.json): 오버레이 한 파일. */
const overlayOnlyBundle = (): BundledCampus => ({ campus: FESTIVAL_CAMPUS_ID, files: [{ path: FESTIVAL_OVERLAY_PATH, text: REPO_OVERLAY_TEXT }] });

/** 인라인 오버레이 파일 하나를 담은 번들. */
const withOverlay = (overlay: unknown, campus = FESTIVAL_CAMPUS_ID): BundledCampus => ({
  campus,
  files: [
    { path: 'campus.json', text: JSON.stringify({ id: campus, center: [127.0, 37.0] }) },
    { path: FESTIVAL_OVERLAY_PATH, text: typeof overlay === 'string' ? overlay : JSON.stringify(overlay) },
  ],
});

/** 끊긴 곳(dashed_gap)·부스 블록이 있는 작은 오버레이. */
const OVERLAY: FestivalOverlay = {
  format: 'campo-festival-overlay/1',
  campus_id: FESTIVAL_CAMPUS_ID,
  gates: [
    { id: 'gate-a', label: 'GATE A', zone: '한양존', color: '#FACC15', node_id: 'n_gate_a', position: [127.0, 37.0] },
    { id: 'gate-b', label: 'GATE B', zone: '한양존', color: '#F97316', node_id: 'n_gate_b', position: [127.001, 37.0] },
  ],
  queues: [
    {
      id: 'queue-a', gate_id: 'gate-a', label: '역사관 쪽 대기열', color_name: '노랑', color: '#FACC15', width_m: 3,
      from_node_id: 'n_queue_a', to_node_id: 'n_gate_a',
      segments: [
        { type: 'line', coordinates: [[127.0, 37.001], [127.0, 36.9995]] },
        { type: 'dashed_gap', coordinates: [[127.0, 36.9995], [127.0, 36.9998]], dash_m: 1.5, gap_m: 1.2, dot_radius_m: 0.8, note: '공사 구간' },
      ],
    },
    {
      id: 'queue-b', gate_id: 'gate-b', label: '제1공학관 쪽 대기열', color_name: '주황', color: '#F97316',
      segments: [{ type: 'line', coordinates: [[127.001, 37.001], [127.001, 37.0]] }],
    },
  ],
  booths: [
    { id: 'booth-a', name: '부스 A', category: 'goods', gate_id: 'gate-b', color: '#0EA5E9', polygon: [[127.001, 37.0004], [127.0008, 37.0004], [127.0008, 37.0005], [127.001, 37.0004]] },
    { id: 'booth-b', name: '부스 B', category: 'food', polygon: [[127.0, 37.0004], [127.0002, 37.0004], [127.0002, 37.0005], [127.0, 37.0004]] },
  ],
};

const featuresOf = (frame: FestivalOverlayFrame, layer: string) => frame.collection.features.filter((f) => f.properties.layer === layer);
const satOf = (hex: string) => {
  const value = parseInt(hex.slice(1), 16);
  const r = (value >> 16) & 255, g = (value >> 8) & 255, b = value & 255;
  return Math.max(r, g, b) - Math.min(r, g, b);
};

describe('축제 오버레이 번들·서버 연결', () => {
  it('번들 스크립트: 일반 지도 번들에는 오버레이가 없고, 축제 번들은 festival-overlay.json 한 파일이다', () => {
    expect(BUNDLER).toContain("const OVERLAY_FILE = 'festival-overlay.json';");
    // 일반 지도 번들: campus.json + *.geojson만(오버레이 제외).
    expect(BUNDLER).toContain("const wanted = (path) => path === 'campus.json' || path.endsWith('.geojson');");
    // 축제 번들: 오버레이 파일 하나만.
    expect(BUNDLER).toContain('const files = [{ path: OVERLAY_FILE, text }];');
    expect(BUNDLER).toContain('campus === FESTIVAL_CAMPUS ? bundleFestival() : bundle(campus)');
    expect(FESTIVAL_OVERLAY_PATH).toBe('festival-overlay.json');
  });

  it('앱이 읽는 축제 지도(일반 지도 + 오버레이)에는 오버레이가 들어 있고, 지도 데이터로는 읽지 않는다(오류 안내 없음)', async () => {
    const bundle = await festivalBundleOf();
    expect(bundle.files.map((file) => file.path)).toContain(FESTIVAL_OVERLAY_PATH);
    const runtime = loadBundledCampus(bundle);
    expect(runtime.info.id).toBe(FESTIVAL_CAMPUS_ID);
    expect(runtime.issues.filter((line) => line.includes(FESTIVAL_OVERLAY_PATH))).toEqual([]);
    // 일반 지도 번들에는 오버레이가 없다.
    expect((await bundleOf(BASE_DIR, CAMPUS_ID)).files.map((file) => file.path)).not.toContain(FESTIVAL_OVERLAY_PATH);
  });

  it('서버 오버레이가 있으면 그것을, 없으면 앱 번들 것을 쓴다', async () => {
    const bundled = overlayOnlyBundle();
    // 서버에 없다: 번들 오버레이.
    const fallback = readFestivalOverlay({ campus: FESTIVAL_CAMPUS_ID, files: [{ path: 'campus.json', text: '{}' }] }, bundled);
    expect(fallback.source).toBe('bundled');
    expect(fallback.overlay?.gates.map((gate) => gate.id)).toEqual(['gate-a', 'gate-b', 'gate-c']);
    // 서버에 있다: 서버 것(게이트 하나짜리)을 쓴다.
    const server = readFestivalOverlay(withOverlay(OVERLAY), bundled);
    expect(server.source).toBe('server');
    expect(server.overlay?.gates.map((gate) => gate.id)).toEqual(['gate-a', 'gate-b']);
    // 양쪽 다 없다.
    expect(readFestivalOverlay(null, null)).toEqual(EMPTY_OVERLAY_STATE);
  });

  it('읽을 수 없거나 스키마에 맞지 않는 오버레이는 그리지 않고 이유를 남긴다', () => {
    const broken = readFestivalOverlay(withOverlay('{"format": '), null);
    expect(broken.overlay).toBeNull();
    expect(broken.problems[0]).toContain('JSON');
    // 게이트 색이 겹치는 오버레이는 뜻 검사에서 막힌다.
    const duplicateColor = { ...OVERLAY, gates: [OVERLAY.gates[0]!, { ...OVERLAY.gates[1]!, color: '#FACC15' }] };
    const invalid = readFestivalOverlay(withOverlay(duplicateColor), null);
    expect(invalid.overlay).toBeNull();
    expect(invalid.problems.join(' ')).toContain('색이 같습니다');
  });

  it('초안(draft: true)은 설정에 따라 그리고, 시트에 확인 전 문구를 띄우지 않는다', async () => {
    const bundled = overlayOnlyBundle();
    const state = readFestivalOverlay(null, bundled);
    expect(state.draft).toBe(true);
    expect(drawnOverlay(state, true)?.gates).toHaveLength(3);
    expect(drawnOverlay(state, false)).toBeNull();
    expect(FESTIVAL_OVERLAY_SHOW_DRAFT).toBe(true);
    expect(overlayNotice(state)).toBeNull();
    expect(Object.values(OVERLAY_NOTICES).join(' ')).not.toContain('초안');
    expect(overlayNotice({ overlay: null, draft: false, source: 'none', problems: ['x'] })).toBe(OVERLAY_NOTICES.unreadable);
    expect(overlayNotice(EMPTY_OVERLAY_STATE)).toBe(OVERLAY_NOTICES.missing);
    expect(overlayNotice({ overlay: OVERLAY, draft: false, source: 'server', problems: [] })).toBeNull();
  });
});

describe('게이트별 색과 선택 강조', () => {
  it('게이트 색을 그대로 쓰고, 고르지 않은 게이트는 저채도 색으로 바꾼다', () => {
    const frame = festivalOverlayFrame(OVERLAY, 'gate-a');
    expect(frame.gates.map((gate) => [gate.id, gate.color])).toEqual([['gate-a', '#FACC15'], ['gate-b', '#F97316']]);
    const gateA = frame.gates.find((gate) => gate.id === 'gate-a')!;
    const gateB = frame.gates.find((gate) => gate.id === 'gate-b')!;
    expect(gateA.dim).toBe(false);
    expect(gateB.dim).toBe(true);
    expect(gateA.colorDim).toBe(dimColor('#FACC15'));
    expect(gateB.colorDim).toBe(dimColor('#F97316'));
    // 저채도 색은 원색보다 채도가 낮고, 게이트끼리는 여전히 다르다.
    for (const gate of [gateA, gateB]) {
      expect(satOf(gate.colorDim)).toBeLessThan(satOf(gate.color));
      expect(gate.colorDim).not.toBe(gate.color);
    }
    expect(gateA.colorDim).not.toBe(gateB.colorDim);
    expect(dimColor('#FACC15')).toBe(dimColor('#facc15'));
    expect(dimColor('rgba(0,0,0,0.4)')).toBe('rgba(0,0,0,0.4)');
    expect(DIM_SATURATION).toBeLessThan(1);
    expect(DIM_LIGHTEN).toBeGreaterThan(0);
  });

  it('고른 게이트의 줄만 dim: 0, 다른 게이트의 줄·블록은 dim: 1', () => {
    const frame = festivalOverlayFrame(OVERLAY, 'gate-a');
    for (const feature of frame.collection.features) {
      const gateId = feature.properties.gate_id;
      const expected = gateId !== undefined && gateId !== 'gate-a' ? 1 : 0;
      expect([feature.id, feature.properties.dim]).toEqual([feature.id, expected]);
      expect(feature.properties.color_dim).toBe(dimColor(feature.properties.color));
    }
    // 게이트 B의 대기열과 부스는 저채도, 게이트 C가 없는 부스(전체 공용)는 선명하다.
    expect(featuresOf(frame, 'festival-queue-line').map((f) => [f.properties.gate_id, f.properties.dim]))
      .toEqual([['gate-a', 0], ['gate-b', 1]]);
    expect(featuresOf(frame, 'festival-booth').map((f) => [f.properties.booth_id, f.properties.dim]))
      .toEqual([['booth-a', 1], ['booth-b', 0]]);
  });

  it('아무 게이트도 고르지 않은 전체 보기에서는 모두 선명하다', () => {
    const frame = festivalOverlayFrame(OVERLAY, null);
    expect(frame.selectedGateId).toBeNull();
    expect(frame.collection.features.every((f) => f.properties.dim === 0)).toBe(true);
    expect(frame.gates.every((gate) => !gate.dim)).toBe(true);
    // 없는 게이트 id는 전체 보기로 되돌린다.
    expect(festivalOverlayFrame(OVERLAY, 'gate-zzz').selectedGateId).toBeNull();
    expect(festivalOverlayFrame(null, 'gate-a').collection.features).toEqual([]);
  });

  it('line은 실선 구간, dashed_gap은 점선 구간과 점으로 그린다', () => {
    const frame = festivalOverlayFrame(OVERLAY, null);
    const solid = featuresOf(frame, 'festival-queue-line');
    const gaps = featuresOf(frame, 'festival-queue-gap');
    const dots = featuresOf(frame, 'festival-queue-dot');
    expect(solid).toHaveLength(2);
    expect(gaps).toHaveLength(1);
    expect(gaps[0]!.properties).toMatchObject({ queue_id: 'queue-a', dash_m: 1.5, gap_m: 1.2, dot_radius_m: 0.8 });
    // 끊긴 구간의 두 끝에 작은 점을 찍는다.
    expect(dots).toHaveLength(2);
    expect(dots.map((dot) => dot.properties.dot_radius_m)).toEqual([0.8, 0.8]);
    // 실선은 폭(m)을 들고 있다.
    expect(solid.find((f) => f.properties.queue_id === 'queue-a')!.properties.width_m).toBe(3);
    // 부스는 닫힌 폴리곤이다.
    const booth = featuresOf(frame, 'festival-booth')[0]!;
    expect(booth.geometry.type).toBe('Polygon');
    const ring = (booth.geometry as { coordinates: number[][][] }).coordinates[0]!;
    expect(ring[0]).toEqual(ring[ring.length - 1]);
  });

  it('게이트·대기열 목록에 안내 이미지의 색 이름과 줄 길이를 담는다', () => {
    const frame = festivalOverlayFrame(OVERLAY, 'gate-b');
    expect(frame.selected?.id).toBe('gate-b');
    const queue = frame.queues.find((item) => item.id === 'queue-a')!;
    expect(queue.colorName).toBe('노랑');
    expect(queue.label).toBe('역사관 쪽 대기열');
    expect(queue.dim).toBe(true);
    expect(queue.lengthM).toBeGreaterThan(0);
    expect(frame.gates.find((gate) => gate.id === 'gate-a')!.queue?.id).toBe('queue-a');
    // 실제 축제 자료도 게이트 3곳·대기열 3줄을 그대로 읽는다.
    const real = festivalOverlayFrame(REPO_OVERLAY, null);
    expect(real.gates.map((gate) => gate.label)).toEqual(['GATE A', 'GATE B', 'GATE C']);
    expect(real.queues.map((queue) => [queue.id, queue.colorName])).toEqual([['queue-orange', '주황'], ['queue-yellow', '노랑'], ['queue-purple', '보라']]);
  });

  it('경로의 지점 id로 그 게이트를 찾는다(게이트 지점·대기열 시작 지점)', () => {
    expect(gateIdForNodes(OVERLAY, ['n_gate_a'])).toBe('gate-a');
    expect(gateIdForNodes(OVERLAY, ['n_queue_a'])).toBe('gate-a');
    expect(gateIdForNodes(OVERLAY, [null, 'n_gate_b'])).toBe('gate-b');
    expect(gateIdForNodes(OVERLAY, ['n_unknown'])).toBeNull();
    expect(gateIdForNodes(null, ['n_gate_a'])).toBeNull();
  });
});

describe('지도 탭 검색 분리', () => {
  it('축제 전용 지점을 축제 시즌 스위치로 검색에서 감춘다(지금 기본은 꺼짐)', async () => {
    const festival = loadBundledCampus(await festivalBundleOf());
    const base = loadBundledCampus(await bundleOf(BASE_DIR, CAMPUS_ID));
    expect(FESTIVAL_SEARCH_ENABLED).toBe(false);
    const ids = festivalOnlyPlaceIds(REPO_OVERLAY);
    expect([...ids].sort()).toEqual(['n_out_5bi5v6', 'n_out_es2qym', 'n_out_etkix7', 'n_out_gbebq7', 'n_out_j0ij6x', 'n_out_okpk39'].sort());
    // 축제 시즌이 꺼져 있으면 게이트·대기열 시작 지점은 검색되지 않는다.
    const excluded = festivalSearchExclusions(REPO_OVERLAY);
    expect(excluded).not.toBeNull();
    expect(searchPlaces(festival.places, festival.buildings, 'GateA', { excludeIds: excluded })).toEqual([]);
    // 켜면 축제 지도에서 찾을 수 있다(게이트 지점과 그 대기열 시작 지점이 이름에 함께 걸린다).
    expect(festivalSearchExclusions(REPO_OVERLAY, true)).toBeNull();
    expect(searchPlaces(festival.places, festival.buildings, 'GateA').map((place) => place.id)).toEqual(['n_out_okpk39', 'n_out_etkix7']);
    // 일반 지도에는 그 지점이 애초에 없다(평소 지도 검색은 그대로).
    expect(searchPlaces(base.places, base.buildings, 'Gate').map((place) => place.id)).toEqual([]);
    // 같은 이름의 일반 장소는 감추지 않는다.
    const ordinary = festival.places.find((place) => !ids.has(place.id))!;
    const normal = searchPlaces(festival.places, festival.buildings, ordinary.name, { excludeIds: excluded });
    expect(normal.some((place) => place.id === ordinary.id)).toBe(true);
    expect(normal.every((place) => !ids.has(place.id))).toBe(true);
  });

  it('지도 화면은 축제 시즌 스위치의 감춤 목록을 검색에 넘기고, 오버레이는 `축제` 토글이 켜졌을 때만 그린다', () => {
    expect(MAP_SCREEN).toContain('festivalSearchExclusions(festivalLive ? overlayDrawn : null)');
    expect(MAP_SCREEN).toContain('searchPlaces(data.places, data.buildings, query, { excludeIds: searchExclusions })');
    // `축제` 토글: 앱을 켤 때는 꺼져 있고(useState(false)), 켜져 있을 때만 축제 지도·오버레이를 쓴다.
    expect(MAP_SCREEN).toContain('const [festivalOn, setFestivalOn] = useState(false);');
    expect(MAP_SCREEN).toContain('const festivalLive = demo === \'none\' && festivalOn;');
    expect(MAP_SCREEN).toContain('<FestivalChip on={festivalOn} onPress={toggleFestival} />');
    expect(MAP_SCREEN).toContain('const overlayDrawn = drawnOverlay(overlayState);');
    expect(MAP_SCREEN).toContain('festival={festivalView}');
    expect(MAP_SCREEN).toContain('onFestivalGate={tapGate}');
    expect(MAP_SCREEN).toContain('useFestivalOverlay()');
    // 초안·읽기 실패 안내를 화면에 남긴다.
    expect(MAP_SCREEN).toContain('const festivalStatus = festivalLive ? overlayNotice(overlayState) : null;');
    expect(MAP_SCREEN).toContain('{festivalStatus && <StatusLine>{festivalStatus}</StatusLine>}');
    // 축제 지도 위의 게이트는 게이트 카드에서 `chooseGate`로 골라 축제 지도를 유지한다(`choose`는 일반 지도로 돌린다).
    expect(MAP_SCREEN).toContain('function chooseGate(');
    expect(MAP_SCREEN).toContain('setFestivalOn(true);');
  });
});

describe('지도 레이어(색·점선·폭)', () => {
  it('미터 폭은 배율에 따라 화면 픽셀로 바뀌고, zoom은 맨 바깥 interpolate 입력에만 쓴다', () => {
    const lat = 37.556;
    const width = zoomValue(lat, (px) => ['*', ['get', 'width_m'], px, DIM_WIDTH_FACTOR]);
    expect(width[0]).toBe('interpolate');
    expect(width[2]).toEqual(['zoom']);
    expect(JSON.stringify(width).match(/\["zoom"\]/g)).toHaveLength(1);
    const stops = width.slice(3) as unknown[];
    const index = stops.indexOf(18);
    expect(index).toBeGreaterThan(0);
    expect(stops[index + 1]).toEqual(['*', ['get', 'width_m'], 1 / metersPerPixel(lat, 18), DIM_WIDTH_FACTOR]);
    // 3 m 줄은 18배율에서 3 * (1px가 몇 m인가의 역수) 픽셀이다(이 위도에서 1px ≈ 0.237 m).
    expect(1 / metersPerPixel(lat, 18)).toBeCloseTo(4.22, 1);
  });

  it('레이어는 게이트 색·저채도 색·dim 불투명도를 쓰고, 끊긴 곳은 점선 무늬로 그린다', () => {
    const paints = festivalLayerPaints(37.556);
    for (const paint of [paints.boothFill, paints.boothLine, paints.queueLine, paints.queueGap, paints.queueDot, paints.gate]) {
      expect(JSON.stringify(paint)).toContain('"color_dim"');
      expect(JSON.stringify(paint)).toContain('"dim"');
    }
    expect(paints.queueGap['line-dasharray']).toEqual(QUEUE_GAP_DASH);
    expect(QUEUE_GAP_DASH[0]).toBeGreaterThan(0);
    expect(FESTIVAL_FILTERS.queueLine).toEqual(['==', ['get', 'layer'], 'festival-queue-line']);
    expect(FESTIVAL_FILTERS.queueGap).toEqual(['==', ['get', 'layer'], 'festival-queue-gap']);
    expect(FESTIVAL_FILTERS.queueDot).toEqual(['==', ['get', 'layer'], 'festival-queue-dot']);
    expect(FESTIVAL_FILTERS.booth).toEqual(['==', ['get', 'layer'], 'festival-booth']);
    expect(FESTIVAL_FILTERS.gate).toEqual(['==', ['get', 'layer'], 'festival-gate']);
    // 고른 줄은 불투명(0.9), 나머지는 회색 잔상(0.26) — 줄이 한눈에 구분된다.
    expect(JSON.stringify(paints.queueLine)).toContain('0.9');
    expect(JSON.stringify(paints.queueLine)).toContain('0.26');
  });

  it('지도 스타일 조각으로 유효하다(배율 식·dim 식 포함, MapLibre가 레이어를 받아들인다)', () => {
    const paints = festivalLayerPaints(37.556);
    const frame = festivalOverlayFrame(OVERLAY, 'gate-a');
    const style = {
      version: 8 as const,
      sources: { 'app-festival': { type: 'geojson' as const, data: frame.collection } },
      layers: [
        { id: 'app-festival-booth', type: 'fill', source: 'app-festival', filter: FESTIVAL_FILTERS.booth, paint: paints.boothFill },
        { id: 'app-festival-booth-line', type: 'line', source: 'app-festival', filter: FESTIVAL_FILTERS.booth, layout: { 'line-join': 'round' }, paint: paints.boothLine },
        { id: 'app-festival-queue-line', type: 'line', source: 'app-festival', filter: FESTIVAL_FILTERS.queueLine, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: paints.queueLine },
        { id: 'app-festival-queue-gap', type: 'line', source: 'app-festival', filter: FESTIVAL_FILTERS.queueGap, layout: { 'line-join': 'round' }, paint: paints.queueGap },
        { id: 'app-festival-queue-dot', type: 'circle', source: 'app-festival', filter: FESTIVAL_FILTERS.queueDot, paint: paints.queueDot },
        { id: 'app-festival-gate', type: 'circle', source: 'app-festival', filter: FESTIVAL_FILTERS.gate, paint: paints.gate },
      ],
    };
    // `hitbox`·`onPress`는 앱이 MapLibre RN에만 넘기는 값이라 스타일에는 없다.
    expect(validateStyleMin(style as never).map((error) => error.message)).toEqual([]);
  });

  it('지도 컴포넌트는 오버레이를 늘 마운트하고(비어 있을 때 빈 모음) 게이트 이름표·누르기를 붙인다', () => {
    expect(CAMPUS_MAP).toContain('id="app-festival"');
    expect(CAMPUS_MAP).toContain('NO_FESTIVAL_FEATURES');
    for (const layer of ['app-festival-booth', 'app-festival-queue-line', 'app-festival-queue-gap', 'app-festival-queue-dot', 'app-festival-gate']) {
      expect(CAMPUS_MAP).toContain(`id="${layer}"`);
    }
    expect(CAMPUS_MAP).toContain('festivalOverlayFrame(festival?.overlay ?? null, festival?.selectedGateId ?? null, festival?.focusBoothIds)');
    expect(CAMPUS_MAP).toContain('onFestivalGate?.(gateId)');
    expect(CAMPUS_MAP).toContain('id={`festival-gate:${gate.id}`}');
    expect(CAMPUS_MAP).toContain('gate.dim ? gate.colorDim : gate.color');
  });
});

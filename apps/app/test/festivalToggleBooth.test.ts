// 메인 지도 `축제` 토글·레이어 순서·게이트 강조, 축제 장소 이름 → 지도 지점, 부스 날짜별 정보(boothInfo.ts).
// RN·MapLibre 컴포넌트는 import하지 않는다(순수 모듈과 소스 문자열로 확인).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { FestivalOverlay } from '@campo/core';
import {
  festivalNodeFor, festivalOverlayFrame, gateIdForName, gateIdForNodes, gateIdForRoute, nearestOutdoorNodeId,
} from '../src/features/festival/overlay.ts';
import {
  boothBlocks, boothDayChips, boothEntriesFromRows, boothHeader, boothInfoForDay, boothSheetModel, defaultBoothDay, festivalForBooth, localDateKey,
} from '../src/features/festival/boothInfo.ts';
import { publishedContent } from '../src/features/content/published.ts';
import { withBoothEntries } from '../src/features/content/useAppContent.ts';
import type { ContentData, Festival, FestivalBoothEntry, FestivalDay } from '../src/features/content/types.ts';

const source = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const MAP_SCREEN = source('../src/features/map/MapScreen.tsx');
const CAMPUS_MAP = source('../src/features/map/CampusMap.tsx');

const OVERLAY: FestivalOverlay = {
  format: 'campo-festival-overlay/1',
  campus_id: 'hanyang-seoul-festival',
  gates: [
    { id: 'gate-a', label: 'GATE A', zone: '한양존', color: '#FACC15', node_id: 'n_gate_a', position: [127.0, 37.0] },
    { id: 'gate-b', label: 'GATE B', zone: '한양존', color: '#F97316', node_id: null, position: [127.001, 37.0] },
  ],
  queues: [
    { id: 'queue-a', gate_id: 'gate-a', color: '#FACC15', from_node_id: 'n_queue_a', to_node_id: 'n_gate_a', segments: [{ type: 'line', coordinates: [[127.0, 37.001], [127.0, 37.0]] }] },
    { id: 'queue-b', gate_id: 'gate-b', color: '#F97316', segments: [{ type: 'line', coordinates: [[127.001, 37.001], [127.001, 37.0]] }] },
  ],
  booths: [
    { id: 'booth-1', name: '축구 유니폼', number: 12, zone: '한마당', gate_id: 'gate-a', polygon: [[127.0, 37.0004], [127.0002, 37.0004], [127.0002, 37.0005], [127.0, 37.0005], [127.0, 37.0004]] },
    { id: 'booth-2', polygon: [[127.001, 37.0004], [127.0012, 37.0004], [127.0012, 37.0005], [127.001, 37.0004]] },
  ],
  places: [{ id: 'main-stage', label: '메인 무대(노천극장)', aliases: ['노천극장'], kind: 'stage', node_id: null, position: [127.0005, 37.002] }],
};

type Node = { geometry: { coordinates: number[] }; properties: { building_id?: string | null } };
const NODES = new Map<string, Node>([
  ['n_gate_a', { geometry: { coordinates: [127.0, 37.0] }, properties: {} }],
  ['n_stage_out', { geometry: { coordinates: [127.0005, 37.00205] }, properties: {} }],
  ['n_stage_in', { geometry: { coordinates: [127.0005, 37.002] }, properties: { building_id: 'b_hall' } }],
  ['n_far', { geometry: { coordinates: [127.01, 37.01] }, properties: {} }],
]);

describe('메인 지도 `축제` 토글', () => {
  it('앱을 켤 때는 꺼져 있고, 칩으로 켜고 끈다', () => {
    expect(MAP_SCREEN).toContain('const [festivalOn, setFestivalOn] = useState(false);');
    expect(MAP_SCREEN).toContain('<FestivalChip on={festivalOn} onPress={toggleFestival} />');
    expect(MAP_SCREEN).toContain('function toggleFestival()');
  });

  it('축제 탭에서 들어온 길찾기(무대·부스·게이트·대기열)는 토글을 켜고 바로 길찾기를 시작한다', () => {
    const effect = MAP_SCREEN.slice(MAP_SCREEN.indexOf('const target = intent.destination;'), MAP_SCREEN.indexOf("dispatch({ type: 'consumed', sequence: intent.sequence })"));
    expect(effect).toContain("const festivalScope = campusScopeOf(target) === 'festival';");
    expect(effect).toContain('const runtime = (festivalScope ? festivalCampus : base).runtime;');
    expect(effect).toContain('setFestivalOn(festivalScope);');
    expect(effect).toContain('festivalNodeFor(');
    expect(effect).toContain('requestFor(');
  });

  it('부스 블록을 누르면 부스 시트를 연다', () => {
    expect(MAP_SCREEN).toContain('onFestivalBooth={tapBooth}');
    expect(MAP_SCREEN).toContain('<BoothSheet boothId={boothFocus}');
    expect(CAMPUS_MAP).toContain('festivalPressTarget(event.nativeEvent.features[0]?.properties)');
  });
});

describe('축제 오버레이 레이어 순서(건물·길·경로선 위)', () => {
  const at = (id: string) => CAMPUS_MAP.indexOf(`id="${id}"`);
  it('축제 소스는 3D·실내 바탕과 경로·안내선 뒤에 놓이고 건물 이름·장소 점보다 앞에 놓인다', () => {
    expect(at('app-festival')).toBeGreaterThan(at('app-3d-links'));
    expect(at('app-festival')).toBeGreaterThan(at('app-route'));
    expect(at('app-festival')).toBeGreaterThan(at('app-nav-step'));
    expect(at('app-festival')).toBeLessThan(at('app-places'));
  });

  it('건물·길·경로·안내 레이어는 조건부로 마운트하지 않고 늘 마운트한다(나중에 마운트된 레이어가 위로 올라가 경로선·축제 줄을 덮지 않게)', () => {
    for (const id of ['app-outdoor-plazas', 'app-outdoor-ways', 'app-mapped-buildings', 'app-marked-building', 'app-3d-outlines', 'app-alt-routes', 'app-route-connectors',
      'app-route', 'app-route-highlight', 'app-indoor', 'app-nav-step', 'app-festival', 'app-building-names', 'app-places']) {
      const line = CAMPUS_MAP.split('\n').find((l) => l.includes(`<GeoJSONSource id="${id}"`))!;
      expect([id, line.trimStart().startsWith('<GeoJSONSource')]).toEqual([id, true]);
    }
    // 순서는 JSX 순서 그대로: 바닥(길·건물) → 경로·안내선 → 축제 → 건물 이름 → 장소 점.
    expect(at('app-outdoor-plazas')).toBeLessThan(at('app-mapped-buildings'));
    expect(at('app-mapped-buildings')).toBeLessThan(at('app-route'));
    expect(at('app-alt-routes')).toBeLessThan(at('app-route-connectors'));
    expect(at('app-route')).toBeLessThan(at('app-route-highlight'));
    expect(at('app-route-highlight')).toBeLessThan(at('app-nav-step'));
    expect(at('app-building-names')).toBeGreaterThan(at('app-festival'));
    // beforeId는 줌 단계마다 생기고 없어지는 건물 이름 레이어만 쓴다(늘 마운트된 장소 점 아래).
    expect(CAMPUS_MAP.match(/beforeId=/g)).toHaveLength(1);
    expect(CAMPUS_MAP).toContain('beforeId={NAMES_BELOW}');
    expect(CAMPUS_MAP).toContain("export const NAMES_BELOW = 'app-place-dots';");
    expect(CAMPUS_MAP).not.toContain('FESTIVAL_BOTTOM');
  });
});

describe('게이트 길찾기 중 강조(고른 게이트만 진하게)', () => {
  it('게이트·대기열 지점으로 그 게이트를 찾고, 프레임은 다른 게이트 줄만 dim', () => {
    expect(gateIdForNodes(OVERLAY, ['n_gate_a'])).toBe('gate-a');
    expect(gateIdForNodes(OVERLAY, ['n_queue_a'])).toBe('gate-a');
    const frame = festivalOverlayFrame(OVERLAY, 'gate-a');
    const dims = frame.collection.features.filter((f) => f.properties.layer === 'festival-queue-line').map((f) => [f.properties.queue_id, f.properties.dim]);
    expect(dims).toEqual([['queue-a', 0], ['queue-b', 1]]);
  });

  it('지도 지점이 없는 게이트(좌표 장소로 길찾기)도 이름으로 찾는다', () => {
    expect(gateIdForNodes(OVERLAY, ['pt:127.001,37'])).toBeNull();
    expect(gateIdForName(OVERLAY, ['한양존 GATE B'])).toBe('gate-b');
    expect(gateIdForName(OVERLAY, ['GATE B'])).toBe('gate-b');
    expect(gateIdForName(OVERLAY, ['메인 무대'])).toBeNull();
    // 지도 화면은 gateIdForRoute로 판정한다(이름 → 게이트·대기열, 그다음 지점 id; 부스·무대 이름이면 보지 않는다).
    expect(gateIdForRoute(OVERLAY, [{ id: 'pt:127.001,37', name: '한양존 GATE B' }])).toBe('gate-b');
    expect(MAP_SCREEN).toContain('gateIdForRoute(overlayDrawn, [to, from])');
  });
});

describe('축제 장소 이름 → 축제 지도 지점("검색 결과 없음" 막기)', () => {
  it('가장 가까운 바깥 지점(건물 안 지점·먼 지점 제외)', () => {
    expect(nearestOutdoorNodeId(NODES, [127.0005, 37.002])).toBe('n_stage_out');
    expect(nearestOutdoorNodeId(NODES, [128, 38])).toBeNull();
    expect(nearestOutdoorNodeId(null, [127, 37])).toBeNull();
  });

  it('메인 무대(노천극장) → 축제 장소 → 가까운 보행 지점', () => {
    expect(festivalNodeFor(OVERLAY, NODES, { nodeId: null, name: '메인 무대(노천극장)', searchTerm: '메인 무대(노천극장)' })).toBe('n_stage_out');
    expect(festivalNodeFor(OVERLAY, NODES, { nodeId: null, name: '공연', searchTerm: '노천극장' })).toBe('n_stage_out');
  });

  it('지점이 있으면 그대로, 게이트 이름이면 게이트 지점, 모르면 null', () => {
    expect(festivalNodeFor(OVERLAY, NODES, { nodeId: 'n_far', name: 'x', searchTerm: 'x' })).toBe('n_far');
    expect(festivalNodeFor(OVERLAY, NODES, { nodeId: 'n_missing', name: 'GATE A', searchTerm: '' })).toBe('n_gate_a');
    expect(festivalNodeFor(OVERLAY, NODES, { nodeId: null, name: '없는 곳', searchTerm: '없는 곳' })).toBeNull();
  });
});

/* ---------- 부스 날짜별 정보 ---------- */

const FESTIVAL: Festival = { id: 'f1', name: '2026 대동제', startsOn: '2026-05-20', endsOn: '2026-05-22', summary: null, isPublished: true };
const DAYS: FestivalDay[] = [
  { id: 'd2', festivalId: 'f1', dayDate: '2026-05-21', opensAt: null, closesAt: null, sortOrder: 2 },
  { id: 'd1', festivalId: 'f1', dayDate: '2026-05-20', opensAt: null, closesAt: null, sortOrder: 1 },
  { id: 'd3', festivalId: 'f1', dayDate: '2026-05-22', opensAt: null, closesAt: null, sortOrder: 3 },
];
const entry = (over: Partial<FestivalBoothEntry>): FestivalBoothEntry => ({ id: Math.random().toString(36), festivalId: 'f1', boothKey: 'booth-1', dayId: null, closed: false, title: null, body: [], isPublished: true, ...over });

describe('부스 날짜별 정보', () => {
  const chips = boothDayChips(FESTIVAL, DAYS);

  it('날짜 칩은 날짜 순서로 1일차·2일차·3일차', () => {
    expect(chips.map((c) => [c.dayId, c.label])).toEqual([['d1', '1일차'], ['d2', '2일차'], ['d3', '3일차']]);
  });

  it('처음 날짜는 오늘(축제 기간), 아니면 1일차', () => {
    expect(defaultBoothDay(chips, '2026-05-21')).toBe('d2');
    expect(defaultBoothDay(chips, '2026-12-03')).toBe('d1');
    expect(defaultBoothDay([], '2026-05-21')).toBeNull();
    expect(localDateKey(new Date(2026, 4, 9))).toBe('2026-05-09');
  });

  it('기본값은 모든 날에 같이 쓰고, 날짜 줄은 그날만 덮어쓰거나 닫는다', () => {
    const entries = [
      entry({ title: '축구 유니폼 판매', body: [{ type: 'text', text: '기본 소개' }] }),
      entry({ dayId: 'd2', title: '2일차 한정 사인회' }),
      entry({ dayId: 'd3', closed: true }),
    ];
    const d1 = boothInfoForDay(entries, 'f1', 'booth-1', 'd1', chips)!;
    expect([d1.title, d1.closed, d1.hasDetail]).toEqual(['축구 유니폼 판매', false, true]);
    const d2 = boothInfoForDay(entries, 'f1', 'booth-1', 'd2', chips)!;
    expect(d2.title).toBe('2일차 한정 사인회');
    expect(d2.body).toEqual([{ type: 'text', text: '기본 소개' }]); // 상세가 비어 있으면 기본 상세
    const d3 = boothInfoForDay(entries, 'f1', 'booth-1', 'd3', chips)!;
    expect([d3.closed, d3.hasDetail]).toEqual([true, false]);
    expect(d1.openDays).toEqual(['1일차', '2일차']);
    expect(d1.openDaysText).toBe('1일차·2일차 운영합니다');
  });

  it('기본값 없이 날짜 줄만 있으면 그날만 운영', () => {
    const entries = [entry({ dayId: 'd2', title: '하루만' })];
    expect(boothInfoForDay(entries, 'f1', 'booth-1', 'd1', chips)!.closed).toBe(true);
    expect(boothInfoForDay(entries, 'f1', 'booth-1', 'd2', chips)!.openDaysText).toBe('2일차 운영합니다');
  });

  it('모든 날 운영이면 "모두", 정보가 없으면 null, 상세가 없으면 ▾ 없음', () => {
    const all = boothInfoForDay([entry({ title: '늘' })], 'f1', 'booth-1', 'd1', chips)!;
    expect(all.openDaysText).toBe('1일차·2일차·3일차 모두 운영합니다');
    expect(all.hasDetail).toBe(false);
    expect(boothInfoForDay([entry({ title: '늘' })], 'f1', 'booth-2', 'd1', chips)).toBeNull();
  });

  it('서버 줄 읽기: 모양이 틀린 줄·블록은 버리고 사진은 https만', () => {
    const rows = boothEntriesFromRows([
      { id: 'e1', festival_id: 'f1', booth_key: 'booth-1', day_id: null, closed: false, title: '제목', is_published: true,
        body: [{ type: 'text', text: '문단' }, { type: 'image', url: 'https://x.supabase.co/a.webp', width: 1280, height: 960 }, { type: 'image', url: 'http://evil/a.png' }, { type: 'video' }, 'x'] },
      { id: 'e2', festival_id: 'f1', booth_key: '', day_id: null },
      { id: 'e3', festival_id: 'f1', booth_key: 'b', day_id: 7 },
      null,
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.body).toEqual([{ type: 'text', text: '문단' }, { type: 'image', url: 'https://x.supabase.co/a.webp', width: 1280, height: 960, caption: null }]);
    expect(boothBlocks('nope')).toEqual([]);
  });

  it('축제 고르기: 그 부스 정보가 있는 축제 → 오늘을 포함하는 축제 → 다가오는 축제', () => {
    const other: Festival = { ...FESTIVAL, id: 'f0', startsOn: '2025-05-20', endsOn: '2025-05-22' };
    expect(festivalForBooth({ festivals: [other, FESTIVAL], boothEntries: [entry({})] }, 'booth-1', '2026-12-03')?.id).toBe('f1');
    expect(festivalForBooth({ festivals: [other, FESTIVAL], boothEntries: [] }, 'booth-1', '2026-01-01')?.id).toBe('f1');
    expect(festivalForBooth({ festivals: [], boothEntries: [] }, 'booth-1', '2026-01-01')).toBeNull();
    const model = boothSheetModel({ festivals: [FESTIVAL], days: DAYS, boothEntries: [] }, 'booth-1', '2026-05-22');
    expect([model.festival?.id, model.chips.length, model.defaultDayId]).toEqual(['f1', 3, 'd3']);
    expect(boothSheetModel(null, 'booth-1', '2026-05-22')).toEqual({ festival: null, chips: [], defaultDayId: null });
  });

  it('부스 이름·위치 문구', () => {
    expect(boothHeader(OVERLAY, 'booth-1')).toEqual({ name: '축구 유니폼', location: '한마당 · 12번 · GATE A 근처' });
    expect(boothHeader(OVERLAY, 'booth-2')).toEqual({ name: '부스', location: '지도에 표시된 자리' });
    expect(boothHeader(OVERLAY, 'nope')).toBeNull();
  });

  it('공개된 축제의 공개 줄만 남긴다(부스 정보가 없으면 키도 없다)', () => {
    const base: ContentData = { essays: [], festivals: [FESTIVAL, { ...FESTIVAL, id: 'hidden', isPublished: false }], days: DAYS, stalls: [], performances: [], events: [] };
    expect('boothEntries' in publishedContent(base)).toBe(false);
    const out = withBoothEntries(base, [entry({}), entry({ isPublished: false }), entry({ festivalId: 'hidden' })])!;
    expect(out.boothEntries).toHaveLength(1);
    expect(withBoothEntries(null, [entry({})])).toBeNull();
  });
});

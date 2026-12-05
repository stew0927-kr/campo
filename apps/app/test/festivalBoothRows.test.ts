// 축제 탭 「부스」: 서버 festival_stalls(지도 지점 없음) 대신 지도 탭과 같은 축제 오버레이 블록 + 날짜별 정보(festival_booth_entries)로
// 목록·곳 수·구역 칩·상세·길찾기 목적지를 만든다(src/features/festival/boothRows.ts). 지도 미니 맵의 블록 강조(festivalOverlayFrame)도 함께 본다.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseFestivalOverlay, polygonCenter, type FestivalOverlay } from '@campo/core';
import { loadBundledCampus } from '../src/campus/loadBundledCampus.ts';
import { FESTIVAL_CAMPUS_ID } from '../src/campus/remote.ts';
import { contentFromRows } from '../src/features/content/rows.ts';
import { withBoothEntries } from '../src/features/content/useAppContent.ts';
import { DEMO_CONTENT } from '../src/features/content/mock.ts';
import type { ContentData } from '../src/features/content/types.ts';
import { boothEntriesFromRows } from '../src/features/festival/boothInfo.ts';
import {
  boothCategory, boothDestination, boothDetailModel, boothNodeId, boothRowsForDay, boothZones, categoryChipLabel, filterBoothRows, isFiltered, openRows,
  boothZoneLabel, parseBoothDayName, zoneChipLabel,
} from '../src/features/festival/boothRows.ts';
import { festivalInlinePoints, festivalOverlayFrame, nearestOutdoorNodeId } from '../src/features/festival/overlay.ts';
import { routeBounds } from '../src/features/map/model.ts';
import { bundleOf } from './helpers.ts';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const OVERLAY = parseFestivalOverlay(JSON.parse(read('../../../data/campuses/hanyang-seoul-festival/festival-overlay.json'))).overlay as FestivalOverlay;
const ROWS = JSON.parse(read('./fixtures/hanmadangBoothRows.json')) as { festivals: never[]; festival_days: never[]; festival_booth_entries: unknown[] };
const FESTIVAL_DIR = fileURLToPath(new URL('../../../data/campuses/hanyang-seoul-festival', import.meta.url));

/** 서버 날짜별 표가 비어 있는 경우: 예시 콘텐츠(2026 오름, 10/1·10/2)만. */
const EMPTY_TABLE = { overlay: OVERLAY, festival: DEMO_CONTENT.festivals[0], days: DEMO_CONTENT.days, entries: [] };
/** supabase/examples/festival_hanmadang_pubs.sql을 실행한 뒤 서버에서 읽은 줄. */
const SERVER = withBoothEntries(contentFromRows({
  essay_sessions: [], festivals: ROWS.festivals, festival_days: ROWS.festival_days, festival_performances: [], festival_stalls: [], school_events: [],
}), boothEntriesFromRows(ROWS.festival_booth_entries)) as ContentData;
const WITH_TABLE = { overlay: OVERLAY, festival: SERVER.festivals.find((f) => f.name.startsWith('예시 축제'))!, days: SERVER.days, entries: SERVER.boothEntries };
const dayOf = (input: { festival: { id: string } | undefined; days: ContentData['days'] }, n: number) =>
  input.days.filter((d) => d.festivalId === input.festival?.id).sort((a, b) => a.dayDate.localeCompare(b.dayDate))[n - 1]!.id;

describe('오버레이 합친 이름 → 날짜별 조각', () => {
  it('「N일차 번호. 이름」과 「N일차 휴무」를 나눈다', () => {
    expect(parseBoothDayName('1일차 11. 20학번이즈백 · 2일차 9. 20학번이즈백')).toEqual([
      { day: 1, number: 11, name: '20학번이즈백', closed: false }, { day: 2, number: 9, name: '20학번이즈백', closed: false }]);
    expect(parseBoothDayName("1일차 5. RUNNERS' HY · 2일차 5. 15ers")[0]).toEqual({ day: 1, number: 5, name: "RUNNERS' HY", closed: false });
    expect(parseBoothDayName('1일차 7. 15ers · 2일차 휴무')[1]).toEqual({ day: 2, number: null, name: null, closed: true });
  });
  it('날짜가 없는 이름(예시 부스)은 조각이 없다', () => {
    expect(parseBoothDayName('말랑하냥 : 수제 슬라임 공방')).toEqual([]);
    expect(parseBoothDayName(null)).toEqual([]);
  });
});

describe('서버 날짜별 표가 비어 있어도 한마당 주점 13칸이 보인다(오버레이 이름 폴백)', () => {
  const day1 = boothRowsForDay({ ...EMPTY_TABLE, dayId: dayOf(EMPTY_TABLE, 1) });
  const day2 = boothRowsForDay({ ...EMPTY_TABLE, dayId: dayOf(EMPTY_TABLE, 2) });
  it('1일차 13곳(번호 1~13 순서, 번호는 이름에서 뗀다)', () => {
    expect(openRows(day1)).toHaveLength(13);
    expect(day1.every((row) => row.boothKey.startsWith('booth-hanmadang-'))).toBe(true);
    expect(day1.map((row) => row.mapNumber)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
    expect(day1[0]).toMatchObject({ boothKey: 'booth-hanmadang-b1', name: '오렌지볼', category: '부스', zone: '한마당 주점', closed: false });
    expect(day1.find((row) => row.boothKey === 'booth-hanmadang-a2')).toMatchObject({ name: 'HVC 주점', mapNumber: 12 });
    expect(day1.some((row) => /^\d+\./.test(row.name) || row.name.includes('일차'))).toBe(false);
  });
  it('2일차 11곳 + 휴무 2칸(d1·e3)은 목록 끝에 「휴무」로, 곳 수·칩 개수에는 넣지 않는다', () => {
    expect(day2).toHaveLength(13);
    expect(openRows(day2)).toHaveLength(11);
    expect(day2.slice(-2).map((row) => [row.boothKey, row.closed, row.mapNumber])).toEqual([['booth-hanmadang-d1', true, null], ['booth-hanmadang-e3', true, null]]);
    // 휴무 칸 이름은 구역(「한마당 주점」 두 줄)이 아니라 그 자리의 다른 날 이름.
    expect(day2.slice(-2).map((row) => row.name)).toEqual(['15ers 자리', 'Magic-i 자리']);
    expect(new Set(day2.map((row) => row.name)).size).toBe(day2.length);
    expect(day2.find((row) => row.boothKey === 'booth-hanmadang-a1')).toMatchObject({ name: '20학번이즈백', mapNumber: 9 });
    expect(zoneChipLabel(day2, '전체')).toBe('전체 (11)');
    expect(zoneChipLabel(day2, '한마당 주점')).toBe('한마당 (11)');
  });
  it('구역 칩: 「전체 (13)」, 「한마당 (13)」(한마당 주점 → 한마당). 날짜 정보가 없는 예시 부스(말랑하냥)는 줄이 없다', () => {
    expect(boothZones(day1)).toEqual(['한마당 주점']);
    expect(['전체', ...boothZones(day1)].map((zone) => zoneChipLabel(day1, zone))).toEqual(['전체 (13)', '한마당 (13)']);
    expect(boothZoneLabel('한마당 주점')).toBe('한마당');
    expect(boothZoneLabel('애지문·사자상 앞')).toBe('애지문·사자상 앞');
    expect(day1.some((row) => row.boothKey === 'booth-mallang-slime')).toBe(false);
  });
  it('축제·날짜·오버레이가 없으면 빈 목록', () => {
    expect(boothRowsForDay({ ...EMPTY_TABLE, overlay: null, dayId: dayOf(EMPTY_TABLE, 1) })).toEqual([]);
    expect(boothRowsForDay({ ...EMPTY_TABLE, festival: undefined, dayId: dayOf(EMPTY_TABLE, 1) })).toEqual([]);
    expect(boothRowsForDay({ ...EMPTY_TABLE, dayId: 'no-such-day' })).toEqual([]);
  });
});

describe('분류 칩 이름(categoryChipLabel): 그날 운영하는 곳 수', () => {
  const CATS = ['주점', '부스', '공연', '편의'] as const;
  it('「전체」에는 수를 붙이지 않는다(구역 칩 「전체 (13)」과 이름이 겹치지 않게)', () => {
    const day1 = boothRowsForDay({ ...EMPTY_TABLE, dayId: dayOf(EMPTY_TABLE, 1) });
    expect(categoryChipLabel(day1, '전체')).toBe('전체');
    expect(categoryChipLabel([], '전체')).toBe('전체');
    expect(zoneChipLabel(day1, '전체')).not.toBe(categoryChipLabel(day1, '전체'));
  });
  // 라벨 함수는 0곳에도 「이름 (0)」을 만든다. 0곳 칩을 화면에서 숨기는 규칙은 boothCategoryChips(test/boothLabels.test.ts).
  it('분류마다 「이름 (곳 수)」(라벨 함수는 0곳도 만든다). 네 분류의 합은 그날 운영하는 곳 수(휴무 제외)', () => {
    for (const n of [1, 2]) {
      const rows = boothRowsForDay({ ...EMPTY_TABLE, dayId: dayOf(EMPTY_TABLE, n) });
      const counts = CATS.map((cat) => Number(/^.+ \((\d+)\)$/.exec(categoryChipLabel(rows, cat))![1]));
      CATS.forEach((cat, i) => expect(categoryChipLabel(rows, cat)).toBe(`${cat} (${counts[i]})`));
      expect(counts.reduce((a, b) => a + b, 0)).toBe(openRows(rows).length);
    }
    expect(CATS.map((cat) => categoryChipLabel([], cat))).toEqual(['주점 (0)', '부스 (0)', '공연 (0)', '편의 (0)']);
  });
  it('휴무 줄은 세지 않는다', () => {
    const day2 = boothRowsForDay({ ...EMPTY_TABLE, dayId: dayOf(EMPTY_TABLE, 2) });
    const closed = day2.filter((row) => row.closed);
    expect(closed.length).toBe(2);
    const onlyClosed = closed.map((row) => ({ ...row, category: '주점' as const }));
    expect(categoryChipLabel(onlyClosed, '주점')).toBe('주점 (0)');
    expect(categoryChipLabel([...onlyClosed, { ...onlyClosed[0]!, id: 'open', closed: false }], '주점')).toBe('주점 (1)');
  });
});

describe('서버 날짜별 정보가 있으면 그 제목·휴무가 먼저다', () => {
  it('지도 탭 부스 시트와 같은 이름: 1일차 13곳 · 2일차 11곳', () => {
    const day1 = boothRowsForDay({ ...WITH_TABLE, dayId: dayOf(WITH_TABLE, 1) });
    const day2 = boothRowsForDay({ ...WITH_TABLE, dayId: dayOf(WITH_TABLE, 2) });
    expect(openRows(day1)).toHaveLength(13);
    expect(openRows(day2)).toHaveLength(11);
    expect(day2.filter((row) => row.closed).map((row) => row.boothKey).sort()).toEqual(['booth-hanmadang-d1', 'booth-hanmadang-e3']);
    expect(day1.find((row) => row.boothKey === 'booth-hanmadang-c4')?.name).toBe("RUNNERS' HY");
    expect(day2.find((row) => row.boothKey === 'booth-hanmadang-c4')?.name).toBe('15ers');
  });
  it('서버 제목이 이름을 덮어쓰고(번호는 떼고), 서버가 휴무라 하면 오버레이와 달라도 휴무다', () => {
    const festival = WITH_TABLE.festival;
    const day1Id = dayOf(WITH_TABLE, 1);
    const entries = [
      { id: 'x', festivalId: festival.id, boothKey: 'booth-hanmadang-b1', dayId: day1Id, closed: false, title: '1. 새 이름', body: [{ type: 'text' as const, text: '소개' }], isPublished: true },
      { id: 'y', festivalId: festival.id, boothKey: 'booth-hanmadang-c1', dayId: day1Id, closed: true, title: null, body: [], isPublished: true },
    ];
    const rows = boothRowsForDay({ ...WITH_TABLE, entries, dayId: day1Id });
    expect(rows.find((row) => row.boothKey === 'booth-hanmadang-b1')).toMatchObject({ name: '새 이름', mapNumber: 1, hasDetail: true });
    expect(rows.find((row) => row.boothKey === 'booth-hanmadang-c1')).toMatchObject({ closed: true, mapNumber: null, name: 'Magic-i 자리' });
    expect(openRows(rows)).toHaveLength(12);
  });
  it('예시 부스(말랑하냥)는 서버에 날짜별 줄이 있을 때만 목록에 들어온다', () => {
    const festival = WITH_TABLE.festival;
    const entries = [...(WITH_TABLE.entries ?? []), { id: 'm', festivalId: festival.id, boothKey: 'booth-mallang-slime', dayId: null, closed: false, title: '말랑하냥 : 수제 슬라임 공방', body: [], isPublished: true }];
    const rows = boothRowsForDay({ ...WITH_TABLE, entries, dayId: dayOf(WITH_TABLE, 1) });
    expect(rows.find((row) => row.boothKey === 'booth-mallang-slime')).toMatchObject({ category: '부스', zone: '애지문·사자상 앞', mapNumber: 1 });
    expect(boothZones(rows)).toEqual(['한마당 주점', '애지문·사자상 앞']);
  });
});

describe('분류·검색·필터', () => {
  const day1 = boothRowsForDay({ ...EMPTY_TABLE, dayId: dayOf(EMPTY_TABLE, 1) });
  it('오버레이 종류 → 탭 분류', () => {
    expect(boothCategory('food')).toBe('주점');
    expect(boothCategory('experience')).toBe('부스');
    expect(boothCategory('stage')).toBe('공연');
    expect(boothCategory('info')).toBe('편의');
    expect(boothCategory('emergency')).toBe('편의');
    expect(boothCategory(undefined)).toBe('부스');
  });
  it('분류·구역·검색어(이름·구역 짧은 이름·번호)로 거른다', () => {
    // 한마당 13칸은 오버레이 category가 experience로 고쳐져(2026-12-05) 모두 '부스'다. 진짜 먹거리 부스가 생기면 food→'주점'이다.
    expect(filterBoothRows(day1, { category: '부스' })).toHaveLength(13);
    expect(filterBoothRows(day1, { category: '주점' })).toHaveLength(0);
    expect(filterBoothRows(day1, { category: '공연' })).toHaveLength(0);
    expect(filterBoothRows(day1, { zone: '한마당 주점' })).toHaveLength(13);
    expect(filterBoothRows(day1, { query: 'hvc' }).map((row) => row.name)).toEqual(['HVC 주점']);
    expect(filterBoothRows(day1, { query: '한마당' })).toHaveLength(13);
    expect(filterBoothRows(day1, { query: '12번' }).map((row) => row.name)).toEqual(['HVC 주점']);
    expect(isFiltered({})).toBe(false);
    expect(isFiltered({ query: '  ' })).toBe(false);
    expect(isFiltered({ zone: '한마당 주점' })).toBe(true);
  });
});

describe('길찾기·즐겨찾기 목적지', () => {
  it('블록 가운데에서 가장 가까운 실외 보행 지점을 nodeId로 쓴다(실제 축제 지도 그래프)', async () => {
    const campus = loadBundledCampus(await bundleOf(FESTIVAL_DIR, FESTIVAL_CAMPUS_ID));
    const nodes = campus.graph.nodes;
    const rows = boothRowsForDay({ ...EMPTY_TABLE, dayId: dayOf(EMPTY_TABLE, 1), nodes });
    expect(rows.every((row) => row.nodeId !== null && nodes.has(row.nodeId))).toBe(true);
    for (const row of rows) {
      expect(row.nodeId).toBe(nearestOutdoorNodeId(nodes, row.center));
      expect(nodes.get(row.nodeId!)!.properties.building_id ?? null).toBeNull();
    }
    const a2 = OVERLAY.booths.find((booth) => booth.id === 'booth-hanmadang-a2')!;
    expect(boothNodeId(OVERLAY, 'booth-hanmadang-a2', nodes)).toBe(nearestOutdoorNodeId(nodes, polygonCenter(a2.polygon)));
    expect(boothNodeId(OVERLAY, 'nope', nodes)).toBeNull();
  });
  it("Destination: campus 'festival', kind 'stall', key `booth:<booth_key>`(날짜와 상관없이 같은 즐겨찾기)", () => {
    const destination = boothDestination({ boothKey: 'booth-hanmadang-a2', name: 'HVC 주점', nodeId: 'n_out_1', zone: '한마당 주점' }, false);
    expect(destination).toEqual({ key: 'booth:booth-hanmadang-a2', name: 'HVC 주점', searchTerm: 'booth-hanmadang-a2', nodeId: 'n_out_1', kind: 'stall', demo: false, campus: 'festival', locationLabel: '한마당 주점' });
    expect(boothDestination({ boothKey: 'b', name: 'B', nodeId: null, zone: null }).key).toBe('booth:b');
  });
});

describe('부스 상세(지도 탭 부스 시트와 같은 날짜 칩·운영일·본문)', () => {
  it('오버레이 이름 폴백: 날짜 칩 1일차·2일차, 운영일, 휴무 날', () => {
    const d1 = dayOf(EMPTY_TABLE, 1);
    const d2 = dayOf(EMPTY_TABLE, 2);
    const open = boothDetailModel(EMPTY_TABLE, 'booth-hanmadang-a2', d2)!;
    expect(open.chips.map((chip) => chip.label)).toEqual(['1일차', '2일차']);
    expect(open).toMatchObject({ dayId: d2, title: 'HVC 주점', sub: '한마당 주점', closed: false, openDaysText: '1일차·2일차 모두 운영합니다', mapNumber: 10, location: '한마당 주점' });
    const closed = boothDetailModel(EMPTY_TABLE, 'booth-hanmadang-d1', d2)!;
    expect(closed).toMatchObject({ title: '이날은 운영하지 않습니다', sub: '15ers 자리', closed: true, openDaysText: '1일차 운영합니다', mapNumber: null });
    expect(boothDetailModel(EMPTY_TABLE, 'booth-hanmadang-d1', d1)).toMatchObject({ title: '15ers', closed: false, mapNumber: 7 });
    // 모르는 날이면 첫째 날, 모르는 부스면 null.
    expect(boothDetailModel(EMPTY_TABLE, 'booth-hanmadang-a2', 'nope')?.dayId).toBe(d1);
    expect(boothDetailModel(EMPTY_TABLE, 'nope', d1)).toBeNull();
  });
  it('서버 본문(글·사진)이 있으면 그날 본문을 보인다', () => {
    const festival = WITH_TABLE.festival;
    const d1 = dayOf(WITH_TABLE, 1);
    const body = [{ type: 'text' as const, text: '하이볼과 안주' }, { type: 'image' as const, url: 'https://example.org/a.webp', width: 4, height: 3, caption: null }];
    const entries = [...(WITH_TABLE.entries ?? []).filter((e) => !(e.boothKey === 'booth-hanmadang-a2' && e.dayId === d1)),
      { id: 'z', festivalId: festival.id, boothKey: 'booth-hanmadang-a2', dayId: d1, closed: false, title: 'HVC 주점', body, isPublished: true }];
    expect(boothDetailModel({ ...WITH_TABLE, entries }, 'booth-hanmadang-a2', d1)?.body).toEqual(body);
  });
});

describe('미니 지도 블록 강조(festivalOverlayFrame의 focusBoothIds)', () => {
  const booths = (frame: ReturnType<typeof festivalOverlayFrame>) => frame.collection.features.filter((f) => f.properties.layer === 'festival-booth');
  it('고른 블록만 선명하고 다른 블록·게이트·대기열은 저채도', () => {
    const frame = festivalOverlayFrame(OVERLAY, null, ['booth-hanmadang-a2']);
    expect(booths(frame).filter((f) => f.properties.dim === 0).map((f) => f.properties.booth_id)).toEqual(['booth-hanmadang-a2']);
    expect(frame.collection.features.filter((f) => f.properties.layer !== 'festival-booth').every((f) => f.properties.dim === 1)).toBe(true);
    expect(frame.gates.every((gate) => gate.dim)).toBe(true);
  });
  it('focus가 없거나 비면 지금처럼(전체 선명)', () => {
    expect(booths(festivalOverlayFrame(OVERLAY, null)).every((f) => f.properties.dim === 0)).toBe(true);
    expect(booths(festivalOverlayFrame(OVERLAY, null, [])).every((f) => f.properties.dim === 0)).toBe(true);
  });
});

describe('미니 지도 카메라(CampusMap inlineBounds = routeBounds(places + festivalInlinePoints))', () => {
  const span = (b: [number, number, number, number] | null) => (b ? (b[2] - b[0]) * (b[3] - b[1]) : 0);
  const inside = (b: [number, number, number, number] | null, points: { lng: number; lat: number }[]) =>
    !!b && points.every((p) => p.lng >= b[0] && p.lng <= b[2] && p.lat >= b[1] && p.lat <= b[3]);
  const corners = (id: string) => OVERLAY.booths.find((booth) => booth.id === id)!.polygon.map(([lng, lat]) => ({ lng: lng!, lat: lat! }));
  const whole = routeBounds(festivalInlinePoints(OVERLAY, null));
  it('focus가 없으면 전체 배치(모든 블록 + 게이트)에 맞춘다', () => {
    const points = festivalInlinePoints(OVERLAY, null);
    expect(points.length).toBe(OVERLAY.booths.reduce((n, booth) => n + booth.polygon.length, 0) + OVERLAY.gates.filter((gate) => gate.position).length);
    expect(festivalInlinePoints(OVERLAY, [])).toEqual(points);
    OVERLAY.booths.forEach((booth) => expect(inside(whole, corners(booth.id))).toBe(true));
  });
  it('상세(한 부스): 그 블록 꼭짓점만 → 전체보다 훨씬 좁은 영역으로 확대', () => {
    const points = festivalInlinePoints(OVERLAY, ['booth-hanmadang-a2']);
    expect(points).toEqual(corners('booth-hanmadang-a2'));
    const one = routeBounds(points);
    expect(inside(one, corners('booth-hanmadang-a2'))).toBe(true);
    expect(span(one)).toBeLessThan(span(whole) / 2);
  });
  it('거른 목록: 거른 블록들에만 맞추고 다른 블록·게이트는 넣지 않는다', () => {
    const ids = ['booth-hanmadang-a2', 'booth-hanmadang-d1'];
    const points = festivalInlinePoints(OVERLAY, ids);
    expect(points).toEqual([...corners('booth-hanmadang-a2'), ...corners('booth-hanmadang-d1')]);
    expect(inside(routeBounds(points), points)).toBe(true);
  });
  it('focus가 어느 블록과도 맞지 않으면 전체 배치로 돌아간다(빈 bounds로 카메라가 멈추지 않게)', () => {
    expect(festivalInlinePoints(OVERLAY, ['no-such-booth'])).toEqual(festivalInlinePoints(OVERLAY, null));
    expect(festivalInlinePoints(null, ['booth-hanmadang-a2'])).toEqual([]);
  });
  it('CampusMap은 이 함수로 inlineBounds를 만든다(places는 그대로 더한다)', () => {
    const map = read('../src/features/map/CampusMap.tsx');
    expect(map).toContain('return routeBounds([...places, ...festivalInlinePoints(festival?.overlay, festival?.focusBoothIds)]);');
    expect(map).toContain('}, [inline, places, festival?.overlay, festival?.focusBoothIds]);');
  });
});

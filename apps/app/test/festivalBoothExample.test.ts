// 예시 부스 「말랑하냥 : 수제 슬라임 공방」: 축제 오버레이 파일(data/…/festival-overlay.json)의 블록 → 지도 탭 → 부스 시트 모델.
// 서버 줄은 supabase/examples/festival_booth_mallang.sql을 0001~0009 위에서 실행하고 anon 역할로 읽은 그대로다
// (test/fixtures/mallangBoothRows.json). RN·MapLibre는 import하지 않는다(화면 렌더링은 test/uiHarness의 boothSheet 시나리오).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { boothAreaM2, boothRingClosed, overlayProblems, parseFestivalOverlay } from '@campo/core';
import { festivalNodeFor, festivalOverlayFrame } from '../src/features/festival/overlay.ts';
import { boothEntriesFromRows, boothHeader, boothInfoForDay, boothSheetModel } from '../src/features/festival/boothInfo.ts';
import { festivalPressTarget } from '../src/features/map/festivalLayers.ts';
import { contentFromRows } from '../src/features/content/rows.ts';
import { withBoothEntries } from '../src/features/content/useAppContent.ts';
import { festivalOutdoorText } from './helpers.ts';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const OVERLAY_TEXT = read('../../../data/campuses/hanyang-seoul-festival/festival-overlay.json');
const SQL = read('../../../supabase/examples/festival_booth_mallang.sql');
const ROWS = JSON.parse(read('./fixtures/mallangBoothRows.json')) as {
  festivals: never[]; festival_days: never[]; festival_booth_entries: unknown[];
};
// 축제 지도 보행 지점 = 일반 지도 outdoor.geojson + 오버레이 nodes/edges(앱이 합치는 것과 같다).
const OUTDOOR = JSON.parse(festivalOutdoorText()) as {
  features: { id: string; geometry: { type: string; coordinates: number[] }; properties: { building_id?: string | null } }[];
};

const BOOTH = 'booth-mallang-slime';
const NAME = '말랑하냥 : 수제 슬라임 공방';
const parsed = parseFestivalOverlay(JSON.parse(OVERLAY_TEXT));
const overlay = parsed.overlay!;

describe('축제 오버레이 파일의 예시 부스·장소', () => {
  it('파일은 검사를 통과하고 애지문·사자상 앞에 말랑하냥 부스 블록이 있다', () => {
    expect(parsed.problems).toEqual([]);
    expect(overlayProblems(overlay)).toEqual([]);
    const booth = overlay.booths.find((b) => b.id === BOOTH)!;
    expect(booth).toMatchObject({ name: NAME, zone: '애지문·사자상 앞', category: 'experience', gate_id: 'gate-c' });
    expect(boothRingClosed(booth.polygon)).toBe(true);
    // 부스 한 칸 크기(4 m × 3 m 안팎).
    expect(boothAreaM2(booth.polygon)).toBeGreaterThan(8);
    expect(boothAreaM2(booth.polygon)).toBeLessThan(20);
  });

  it('SQL 예시의 booth_key와 오버레이 부스 id가 같다', () => {
    expect(SQL).toContain(`v_booth constant text := '${BOOTH}';`);
    expect(SQL).toContain(`'${NAME}'`);
  });

  it('메인 무대(노천극장) 장소가 있고, 이름으로 가까운 바깥 보행 지점을 찾는다', () => {
    expect(overlay.places?.find((p) => p.id === 'stage-main')).toMatchObject({ label: '메인 무대(노천극장)', kind: 'stage' });
    const nodes = new Map(OUTDOOR.features.filter((f) => f.geometry.type === 'Point').map((f) => [f.id, f] as const));
    expect(festivalNodeFor(overlay, nodes, { nodeId: null, name: '메인 무대(노천극장)', searchTerm: '노천극장' })).toMatch(/^n_out_/);
  });

  it('지도에서 부스 블록을 누르면(게이트가 붙은 부스여도) 게이트가 아니라 그 부스를 연다', () => {
    const frame = festivalOverlayFrame(overlay, null);
    const feature = frame.collection.features.find((f) => f.properties.layer === 'festival-booth' && f.properties.booth_id === BOOTH)!;
    expect(feature.properties.gate_id).toBe('gate-c');
    expect(festivalPressTarget(feature.properties as unknown as Record<string, unknown>)).toEqual({ kind: 'booth', id: BOOTH });
    const queue = frame.collection.features.find((f) => f.properties.layer === 'festival-queue-line')!;
    expect(festivalPressTarget(queue.properties as unknown as Record<string, unknown>)?.kind).toBe('gate');
    expect(festivalPressTarget({})).toBeNull();
    expect(boothHeader(overlay, BOOTH)).toEqual({ name: NAME, location: '애지문·사자상 앞 · 1번 · GATE C 근처' });
  });
});

describe('SQL 예시를 실행한 뒤 앱 부스 시트', () => {
  const entries = boothEntriesFromRows(ROWS.festival_booth_entries);
  const content = withBoothEntries(contentFromRows({ essay_sessions: [], festivals: ROWS.festivals, festival_days: ROWS.festival_days, festival_performances: [], festival_stalls: [], school_events: [] }), entries)!;
  const today = '2026-12-03';
  const model = boothSheetModel(content, BOOTH, today);

  it('줄 2개(기본값·2일차)가 모두 읽히고, 공개 축제에 붙는다', () => {
    expect(entries.map((e) => [e.dayId === null ? 'base' : 'day', e.title])).toEqual([['base', NAME], ['day', '말랑하냥 : 반짝이 슬라임 데이']]);
    expect(content.boothEntries).toHaveLength(2);
    expect(model.festival?.name).toBe('시연용 축제');
    expect(model.chips.map((c) => c.label)).toEqual(['1일차', '2일차']);
    expect(model.defaultDayId).toBe(model.chips[0]!.dayId);
  });

  it('1일차: 제목이 뜨고 ▾ 상세(글 3문단 + 사진 2장, https)가 있다', () => {
    const info = boothInfoForDay(content.boothEntries!, model.festival!.id, BOOTH, model.chips[0]!.dayId, model.chips)!;
    expect(info.title).toBe(NAME);
    expect(info.closed).toBe(false);
    expect(info.hasDetail).toBe(true);
    expect(info.body.map((b) => b.type)).toEqual(['text', 'text', 'image', 'text', 'image']);
    const images = info.body.filter((b) => b.type === 'image');
    expect(images.map((b) => b.url)).toEqual([
      'https://example-ref.supabase.co/storage/v1/object/public/festival-booth-photos/examples/mallang-slime-1.webp',
      'https://example-ref.supabase.co/storage/v1/object/public/festival-booth-photos/examples/mallang-slime-2.webp',
    ]);
    expect(images.map((b) => [b.width, b.height])).toEqual([[1280, 960], [960, 1280]]);
    expect(info.openDaysText).toBe('1일차·2일차 모두 운영합니다');
  });

  it('2일차: 그날만 제목·상세를 덮어쓴다', () => {
    const info = boothInfoForDay(content.boothEntries!, model.festival!.id, BOOTH, model.chips[1]!.dayId, model.chips)!;
    expect(info.title).toBe('말랑하냥 : 반짝이 슬라임 데이');
    expect(info.body).toHaveLength(1);
    expect(info.hasDetail).toBe(true);
  });
});

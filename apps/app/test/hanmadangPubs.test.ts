// 한마당 주점 부스 블록: 축제 오버레이(festival-overlay.json)의 천막 13칸 → 건물과 겹치지 않는지 · 날짜별 이름
// (supabase/examples/festival_hanmadang_pubs.sql)이 블록과 맞물리는지 확인한다.
// 배치표 원본: hyu_festival 인스타그램 「한마당 주점」 DAY 1(10/1) 13팀 · DAY 2(10/2) 11팀.
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Position } from '@campo/core';
import { boothAreaM2, boothRect, boothRingClosed, localFrame, overlayProblems, parseFestivalOverlay } from '@campo/core';
import { boothEntriesFromRows, boothHeader, boothInfoForDay, boothSheetModel } from '../src/features/festival/boothInfo.ts';
import { contentFromRows } from '../src/features/content/rows.ts';
import { withBoothEntries } from '../src/features/content/useAppContent.ts';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const OVERLAY_TEXT = read('../../../data/campuses/hanyang-seoul-festival/festival-overlay.json');
const SQL = read('../../../supabase/examples/festival_hanmadang_pubs.sql');
const ROWS = JSON.parse(read('./fixtures/hanmadangBoothRows.json')) as {
  festivals: never[]; festival_days: never[]; festival_booth_entries: unknown[];
};

const BUILDINGS = readdirSync(new URL('../../../data/campuses/hanyang-seoul-festival/buildings', import.meta.url))
  .map((dir) => {
    const file = JSON.parse(read(`../../../data/campuses/hanyang-seoul-festival/buildings/${dir}/building.geojson`)) as {
      features: { properties: { name: string }; geometry: { coordinates: Position[][] } }[];
    };
    return { name: file.features[0]!.properties.name, ring: file.features[0]!.geometry.coordinates[0]! };
  });

const parsed = parseFestivalOverlay(JSON.parse(OVERLAY_TEXT));
const overlay = parsed.overlay!;
const PUBS = overlay.booths.filter((booth) => booth.id.startsWith('booth-hanmadang-'));
const ZONE = '한마당 주점';

/** 지도 편집기의 광장 폴리곤(outdoor.geojson의 kind=plaza). */
const PLAZAS = (JSON.parse(read('../../../data/campuses/hanyang-seoul-festival/outdoor.geojson')) as {
  features: { properties: { kind?: string }; geometry: { coordinates: Position[][] } }[];
}).features
  .filter((feature) => feature.properties.kind === 'plaza')
  .map((feature) => feature.geometry.coordinates[0]!);

/** 배치표 1일차(10/1) 표 그대로(배치표 번호 = 줄 순서, 1번부터). 제목에는 번호를 붙이지 않는다. */
const DAY1: [string, string][] = [
  ['booth-hanmadang-b1', '오렌지볼'],
  ['booth-hanmadang-c1', '하나클랑'],
  ['booth-hanmadang-c2', '한배짱'],
  ['booth-hanmadang-c3', '그리아미'],
  ['booth-hanmadang-c4', "RUNNERS' HY"],
  ['booth-hanmadang-c5', 'TIME'],
  ['booth-hanmadang-d1', '15ers'],
  ['booth-hanmadang-e1', '애국한양풍물패연합'],
  ['booth-hanmadang-e2', 'SHOWDOWN'],
  ['booth-hanmadang-e3', 'Magic-i'],
  ['booth-hanmadang-a1', '20학번이즈백'],
  ['booth-hanmadang-a2', 'HVC 주점'],
  ['booth-hanmadang-a3', '시끄러운 밤'],
];
/** 배치표 2일차(10/2) 표 그대로(배치표 번호 = 줄 순서, 1번부터). */
const DAY2: [string, string][] = [
  ['booth-hanmadang-b1', 'TIME'],
  ['booth-hanmadang-c1', 'Magic-i'],
  ['booth-hanmadang-c2', '애국한양풍물패연합'],
  ['booth-hanmadang-c3', '불교학생회'],
  ['booth-hanmadang-c4', '15ers'],
  ['booth-hanmadang-c5', '하나클랑'],
  ['booth-hanmadang-e1', '그리아미'],
  ['booth-hanmadang-e2', '한토막'],
  ['booth-hanmadang-a1', '20학번이즈백'],
  ['booth-hanmadang-a2', 'HVC 주점'],
  ['booth-hanmadang-a3', '시끄러운 밤'],
];

/* ---------- 국소 미터 평면(등각)에서 겹침 검사 ---------- */
type XY = [number, number];
const frame = localFrame([127.0442, 37.5569]);
const toXY = (ring: readonly Position[]): XY[] => ring.map((p) => frame.toXY(p));

function pointInRing(p: XY, ring: readonly XY[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!;
    const [xj, yj] = ring[j]!;
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const cross = (o: XY, a: XY, b: XY) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

function segmentsCross(a: XY, b: XY, c: XY, d: XY): boolean {
  const d1 = cross(c, d, a), d2 = cross(c, d, b), d3 = cross(a, b, c), d4 = cross(a, b, d);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

const edges = (ring: readonly XY[]) => ring.map((p, i) => [p, ring[(i + 1) % ring.length]!] as const);

/** 두 링이 겹치는가(한쪽 꼭짓점이 다른 쪽 안이거나, 변이 서로 지난다). */
function ringsOverlap(a: readonly XY[], b: readonly XY[]): boolean {
  if (a.some((p) => pointInRing(p, b)) || b.some((p) => pointInRing(p, a))) return true;
  for (const [a1, a2] of edges(a)) for (const [b1, b2] of edges(b)) if (segmentsCross(a1, a2, b1, b2)) return true;
  return false;
}

function pointSegment(p: XY, a: XY, b: XY): number {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/** 링 a의 꼭짓점에서 링 b의 변까지 가장 짧은 거리(m). 한쪽이 다른 쪽 안에 있어도 그대로 잰다. */
function ringToRingDistance(a: readonly XY[], b: readonly XY[]): number {
  return Math.min(...a.map((p) => Math.min(...edges(b).map(([c, d]) => pointSegment(p, c, d)))));
}

/** 두 링 사이의 가장 짧은 거리(m). 겹치면 0. */
function ringGap(a: readonly XY[], b: readonly XY[]): number {
  if (ringsOverlap(a, b)) return 0;
  let min = Infinity;
  for (const p of a) for (const [c, d] of edges(b)) min = Math.min(min, pointSegment(p, c, d));
  for (const p of b) for (const [c, d] of edges(a)) min = Math.min(min, pointSegment(p, c, d));
  return min;
}

/* ---------- 오버레이 ---------- */

describe('한마당 주점 부스 블록(축제 오버레이)', () => {
  it('파일 검사를 통과하고, 있던 게이트·대기열·예시 부스·무대는 그대로다', () => {
    expect(parsed.problems).toEqual([]);
    expect(overlayProblems(overlay)).toEqual([]);
    expect(overlay.gates.map((g) => g.id)).toEqual(['gate-a', 'gate-b', 'gate-c']);
    expect(overlay.queues).toHaveLength(3);
    expect(overlay.booths.find((b) => b.id === 'booth-mallang-slime')).toMatchObject({ name: '말랑하냥 : 수제 슬라임 공방', color: '#EC4899' });
    expect(overlay.places?.find((p) => p.id === 'stage-main')).toMatchObject({ label: '메인 무대(노천극장)', kind: 'stage' });
  });

  it('한마당 주점 천막 13칸: 같은 구역·같은 색·5 m × 3 m, 닫힌 폴리곤', () => {
    expect(PUBS).toHaveLength(13);
    expect(PUBS.map((b) => b.id).sort()).toEqual([...DAY1.map(([id]) => id)].sort());
    for (const booth of PUBS) {
      expect(booth).toMatchObject({ zone: ZONE, category: 'experience', color: '#A16207' });
      expect(boothRingClosed(booth.polygon)).toBe(true);
      const rect = boothRect(booth.polygon)!;
      expect(Math.min(rect.widthM, rect.depthM)).toBeCloseTo(3, 1);
      expect(Math.max(rect.widthM, rect.depthM)).toBeCloseTo(5, 1);
      expect(boothAreaM2(booth.polygon)).toBeCloseTo(15, 0);
    }
  });

  it('이름표에 1일차·2일차 번호와 주점 이름이 함께 있고, 앱 부스 시트는 번호를 떼고 보인다', () => {
    // 편집기 「부스」 목록은 이 이름을 그대로 쓴다(다 다르게 보여 어느 칸인지 알 수 있다). 번호 = 배치표 줄 순서.
    const number = (rows: [string, string][], id: string) => rows.findIndex(([key]) => key === id) + 1;
    const day2 = new Map(DAY2);
    for (const [id, title] of DAY1) {
      const booth = PUBS.find((b) => b.id === id);
      const second = day2.has(id) ? `${number(DAY2, id)}. ${day2.get(id)}` : '휴무';
      expect(booth?.name, id).toBe(`1일차 ${number(DAY1, id)}. ${title} · 2일차 ${second}`);
      // 앱 부스 시트 머리(boothHeader)는 날짜마다 다른 번호를 떼고 보인다.
      expect(boothHeader(overlay, id)?.name, id).toBe(`1일차 ${title} · 2일차 ${day2.get(id) ?? '휴무'}`);
    }
    expect(new Set(PUBS.map((b) => b.name)).size).toBe(PUBS.length);
  });

  it('어떤 천막도 건물과 겹치지 않고, 건물 벽에서 1 m 넘게 떨어져 있다', () => {
    for (const booth of PUBS) {
      const ring = toXY(booth.polygon);
      for (const building of BUILDINGS) {
        const wall = toXY(building.ring);
        expect(ringsOverlap(ring, wall), `${booth.id} ↔ ${building.name}`).toBe(false);
        expect(ringGap(ring, wall), `${booth.id} ↔ ${building.name}`).toBeGreaterThan(1);
      }
    }
  });

  it('천막끼리 겹치지 않고 0.5 m 넘게 떨어져 있다', () => {
    for (let i = 0; i < PUBS.length; i++) {
      for (let j = i + 1; j < PUBS.length; j++) {
        const gap = ringGap(toXY(PUBS[i]!.polygon), toXY(PUBS[j]!.polygon));
        expect(gap, `${PUBS[i]!.id} ↔ ${PUBS[j]!.id}`).toBeGreaterThan(0.5);
      }
    }
  });

  it('모든 천막이 한마당 광장 폴리곤 안에 선다(7번은 우체국 위 포장 길)', () => {
    // 한마당 광장은 OSM 「한마당」 표지 노드(127.043576, 37.557101)가 들어 있는 폴리곤 하나다.
    const at = toXY([[127.043576, 37.557101]])[0]!;
    const hanmadang = PLAZAS.filter((ring) => pointInRing(at, toXY(ring)));
    expect(hanmadang).toHaveLength(1);
    const plaza = toXY(hanmadang[0]!);
    for (const booth of PUBS) {
      const ring = toXY(booth.polygon);
      if (booth.id === 'booth-hanmadang-d1') {
        // 7번은 광장 밖(우체국 위·88계단 서쪽 끝 아래)의 포장 길에 서고, 광장 가장자리에서 3 m 안이다.
        expect(ring.some((p) => pointInRing(p, plaza)), booth.id).toBe(false);
        expect(ringToRingDistance(ring, plaza), booth.id).toBeLessThan(3);
        continue;
      }
      for (const p of ring) expect(pointInRing(p, plaza), `${booth.id} 꼭짓점 (${p[0].toFixed(1)}, ${p[1].toFixed(1)})`).toBe(true);
      expect(ringToRingDistance(ring, plaza), booth.id).toBeGreaterThan(0.5); // 광장 가장자리에서 0.5 m 넘게 안쪽
    }
  });

  it('배치표 그대로: 11→13은 왼쪽 위에서 오른쪽 아래로, 2·3·4 / 6·5는 오른쪽 위로, 8·9·10은 세로로', () => {
    const center = (id: string): XY => {
      const ring = toXY(overlay.booths.find((b) => b.id === id)!.polygon);
      return [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length];
    };
    const angle = (id: string): number => boothRect(overlay.booths.find((b) => b.id === id)!.polygon)!.angleDeg;
    const [a1, a2, a3] = ['booth-hanmadang-a1', 'booth-hanmadang-a2', 'booth-hanmadang-a3'].map(center);
    const b1 = center('booth-hanmadang-b1');
    const [c1, c2, c3, c4, c5] = ['c1', 'c2', 'c3', 'c4', 'c5'].map((k) => center(`booth-hanmadang-${k}`));
    const d1 = center('booth-hanmadang-d1');
    const [e1, e2, e3] = ['booth-hanmadang-e1', 'booth-hanmadang-e2', 'booth-hanmadang-e3'].map(center);

    // 왼쪽 비스듬한 줄(11·12·13 = 2일차 9·10·11): 11번이 왼쪽 위, 13번이 오른쪽 아래. 긴 변은 줄을 따라간다.
    expect(a2![0]).toBeGreaterThan(a1![0]);
    expect(a2![1]).toBeLessThan(a1![1]);
    expect(a3![0]).toBeGreaterThan(a2![0]);
    expect(a3![1]).toBeLessThan(a2![1]);
    for (const k of ['a1', 'a2', 'a3']) {
      expect(angle(`booth-hanmadang-${k}`)).toBeLessThan(-35); // \ 방향(남동으로 내려간다)
    }
    // 1번은 11번 오른쪽 위에 나란히.
    expect(b1![0]).toBeGreaterThan(a1![0]);
    expect(b1![1]).toBeGreaterThan(a1![1]);
    expect(angle('booth-hanmadang-b1')).toBeLessThan(-35);

    // 가운데 6칸: 2는 3의 북서쪽, 4는 3의 북동쪽, 6은 3의 남동쪽, 5는 6의 북동쪽. 긴 변은 / 방향.
    expect(c1![0]).toBeLessThan(c2![0]);
    expect(c1![1]).toBeGreaterThan(c2![1]);
    expect(c3![0]).toBeGreaterThan(c2![0]);
    expect(c3![1]).toBeGreaterThan(c2![1]);
    expect(c5![0]).toBeGreaterThan(c2![0]);
    expect(c5![1]).toBeLessThan(c2![1]);
    expect(c4![0]).toBeGreaterThan(c5![0]);
    expect(c4![1]).toBeGreaterThan(c5![1]);
    for (const k of ['c1', 'c2', 'c3', 'c4', 'c5']) {
      expect(angle(`booth-hanmadang-${k}`)).toBeGreaterThan(20); // / 방향(북동으로 올라간다)
    }

    // 7번(d1)은 우체국 바로 위, 88계단 서쪽 끝 아래. 6칸 무리보다 남동쪽에 홀로 선다.
    expect(d1![0]).toBeGreaterThan(c4![0]);
    expect(d1![1]).toBeLessThan(c5![1]);

    // 아래 세로 줄(8·9·10 = 2일차 7·8): 학생복지관 서쪽 길, 8번이 맨 위.
    const welfare = BUILDINGS.find((b) => b.name === '학생복지관')!;
    const welfareRing = toXY(welfare.ring);
    for (const id of ['booth-hanmadang-e1', 'booth-hanmadang-e2', 'booth-hanmadang-e3']) {
      expect(center(id)[0]).toBeLessThan(Math.min(...welfareRing.map((p) => p[0])));
      expect(Math.abs(angle(id))).toBeGreaterThan(80); // 세로
    }
    expect(e1![1]).toBeGreaterThan(e2![1]);
    expect(e2![1]).toBeGreaterThan(e3![1]);
  });
});

/* ---------- 날짜별 이름(SQL 예시) ---------- */

describe('날짜별 이름(supabase/examples/festival_hanmadang_pubs.sql)', () => {
  const rows = [...SQL.matchAll(/^\s*\('(booth-hanmadang-[a-z0-9]+)', '([^']*(?:''[^']*)*)'\)/gm)].map((m) => [m[1]!, m[2]!.replaceAll("''", "'")] as const);

  it('블록 id는 모두 오버레이에 있고, 1일차 13줄·2일차 11줄·2일차 쉬는 자리 2줄을 넣는다', () => {
    const ids = new Set(PUBS.map((b) => b.id));
    for (const [id] of rows) expect(ids.has(id), id).toBe(true);
    const day1 = rows.slice(0, 13).map(([, title]) => title);
    const day2 = rows.slice(13, 24).map(([, title]) => title);
    expect(day1).toEqual(DAY1.map(([, title]) => title));
    expect(day2).toEqual(DAY2.map(([, title]) => title));
    // 2일차에 쓰지 않는 두 자리가 closed 줄로 들어간다.
    const unused = [...SQL.matchAll(/\('(booth-hanmadang-[a-z0-9]+)'\)/g)].map((m) => m[1]!);
    // 2일차에 쓰지 않는 자리 = 1일차에만 있는 자리(d1·e3). 이름 줄과 쉬는 날 줄이 같은 자리를 가리키면 안 된다.
    const day2Ids = new Set(DAY2.map(([id]) => id));
    expect(unused.sort()).toEqual(DAY1.map(([id]) => id).filter((id) => !day2Ids.has(id)).sort());
    expect(SQL).toContain('v_day2, true, null');
  });

  it('제목에 「번호. 」를 붙이지 않고, 줄 옆 주석의 배치표 번호는 1번부터 빈 번호 없이 이어진다', () => {
    for (const [, title] of rows) expect(title, title).not.toMatch(/^\s*\d+\.\s*/);
    const numbers = [...SQL.matchAll(/^\s*\('booth-hanmadang-[a-z0-9]+', '.*-- 배치표 (\d+)번$/gm)].map((m) => Number(m[1]));
    expect(numbers).toEqual([...DAY1.map((_, i) => i + 1), ...DAY2.map((_, i) => i + 1)]);
  });

  it('이미 실행된 DB 정리용 SQL은 제목 앞 번호만 regexp_replace로 뗀다', () => {
    const CLEANUP = read('../../../supabase/examples/festival_booth_titles_strip_numbers.sql');
    expect(CLEANUP).toContain("update public.festival_booth_entries");
    expect(CLEANUP).toContain("regexp_replace(title, '^\\s*\\d+\\.\\s*', '')");
  });

  it('같은 자리를 두 날이 함께 쓰면 다른 팀이 들어오고, 상세 글은 지어내지 않는다', () => {
    expect(new Set(DAY1.map(([, title]) => title)).size).toBe(13);
    expect(new Set(DAY2.map(([, title]) => title)).size).toBe(11);
    const first = new Map(DAY1);
    // 배치표에서 이 세 팀만 이틀 모두 같은 자리(비스듬한 줄)에 선다. 나머지는 날마다 다른 팀이 들어온다.
    const stays = ['booth-hanmadang-a1', 'booth-hanmadang-a2', 'booth-hanmadang-a3'];
    for (const [id, title] of DAY2) {
      const other = first.get(id);
      if (!other) continue;
      if (stays.includes(id)) expect(other, id).toBe(title);
      else expect(other, id).not.toBe(title);
    }
    // 상세 글(본문 블록)은 넣지 않는다 — 안내 이미지에 없는 내용을 지어내지 않는다.
    expect(SQL).not.toMatch(/'type', 'text'/);
    expect(SQL).toContain("booth_key like 'booth-hanmadang-%'");
  });
});

/* ---------- 서버에서 읽은 줄 → 앱 부스 시트 ---------- */

describe('SQL 예시를 실행한 뒤 앱 부스 시트(1일차·2일차 칩)', () => {
  const entries = boothEntriesFromRows(ROWS.festival_booth_entries);
  const content = withBoothEntries(contentFromRows({
    essay_sessions: [], festivals: ROWS.festivals, festival_days: ROWS.festival_days,
    festival_performances: [], festival_stalls: [], school_events: [],
  }), entries)!;
  const model = boothSheetModel(content, 'booth-hanmadang-a1', '2026-10-01');
  const info = (boothKey: string, dayIndex: number) =>
    boothInfoForDay(content.boothEntries!, model.festival!.id, boothKey, model.chips[dayIndex]!.dayId, model.chips)!;

  it('줄 26개(1일차 13 · 2일차 13)가 읽히고 날짜 칩은 1일차·2일차다', () => {
    expect(entries).toHaveLength(26);
    expect(model.festival?.name).toBe('예시 축제(한마당 주점 확인용)');
    expect(model.chips.map((chip) => [chip.label, chip.date])).toEqual([['1일차', '2026-10-01'], ['2일차', '2026-10-02']]);
  });

  it('블록을 눌러 1일차·2일차 칩을 바꾸면 제목이 배치표대로 바뀐다', () => {
    expect(info('booth-hanmadang-a1', 0).title).toBe('20학번이즈백');
    expect(info('booth-hanmadang-a1', 1).title).toBe('20학번이즈백');
    expect(info('booth-hanmadang-b1', 0).title).toBe('오렌지볼');
    expect(info('booth-hanmadang-b1', 1).title).toBe('TIME');
    expect(info('booth-hanmadang-a1', 0).openDaysText).toBe('1일차·2일차 모두 운영합니다');
    expect(info('booth-hanmadang-a1', 0).hasDetail).toBe(false);
  });

  it('2일차에 쓰지 않는 자리(d1·e3)는 그날 「운영하지 않음」이다', () => {
    for (const key of ['booth-hanmadang-d1', 'booth-hanmadang-e3']) {
      expect(info(key, 0).closed, key).toBe(false);
      expect(info(key, 1).closed, key).toBe(true);
      expect(info(key, 0).openDaysText, key).toBe('1일차 운영합니다');
    }
  });
});

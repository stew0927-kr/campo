// 축제 탭 부스: 구역·분류를 칩과 카드 배지가 같은 이름으로 부른다(boothZoneLabel·boothCategoryLabel),
// 그날 0곳인 분류 칩은 그리지 않는다(boothCategoryChips). 실제 오버레이(festival-overlay.json)는 14칸 모두 experience → 「부스」.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseFestivalOverlay, type FestivalOverlay } from '@campo/core';
import { DEMO_CONTENT } from '../src/features/content/mock.ts';
import type { ContentData } from '../src/features/content/types.ts';
import {
  boothCategoryChips, boothCategoryLabel, boothRowsForDay, boothZoneLabel, boothZones, categoryChipLabel, openRows, zoneChipLabel, type BoothRow,
} from '../src/features/festival/boothRows.ts';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const OVERLAY = parseFestivalOverlay(JSON.parse(read('../../../data/campuses/hanyang-seoul-festival/festival-overlay.json'))).overlay as FestivalOverlay;
const festival = DEMO_CONTENT.festivals[0]!;
const dayIds = DEMO_CONTENT.days.filter((d) => d.festivalId === festival.id).sort((a, b) => a.dayDate.localeCompare(b.dayDate)).map((d) => d.id);
/** 말랑하냥(날짜 없는 예시 부스)도 그날 줄에 넣어 구역 두 개(한마당 주점·애지문·사자상 앞)를 함께 본다. */
const entries: ContentData['boothEntries'] = [{ id: 'm', festivalId: festival.id, boothKey: 'booth-mallang-slime', dayId: null, closed: false, title: '말랑하냥 : 수제 슬라임 공방', body: [], isPublished: true }];
const rowsFor = (dayId: string) => boothRowsForDay({ overlay: OVERLAY, festival, days: DEMO_CONTENT.days, entries, dayId });

const stripCount = (label: string) => label.replace(/ \(\d+\)$/, '');
/** FestivalScreen BoothRowCard와 같은 배지 계산. */
const zoneBadge = (row: BoothRow) => (row.zone ? boothZoneLabel(row.zone) : null);
const categoryBadge = (row: BoothRow) => boothCategoryLabel(row.category);

describe.each(dayIds.map((id, i) => [`${i + 1}일차`, id] as const))('%s: 칩 이름 = 카드 배지 이름', (_, dayId) => {
  const rows = rowsFor(dayId);
  it('실제 데이터로 운영 줄이 있다(한마당 + 말랑하냥)', () => {
    expect(openRows(rows).length).toBeGreaterThan(1);
    expect([...boothZones(rows)].sort()).toEqual(['애지문·사자상 앞', '한마당 주점'].sort());
  });
  it('(a) 구역 칩 라벨에서 「 (n)」을 떼면 그 구역 부스 카드의 구역 배지와 같다', () => {
    for (const row of openRows(rows)) {
      expect(stripCount(zoneChipLabel(rows, row.zone!))).toBe(zoneBadge(row));
    }
    expect(openRows(rows).some((row) => zoneBadge(row) === '한마당')).toBe(true);
    expect(rows.some((row) => zoneBadge(row) === '한마당 주점')).toBe(false);
  });
  it('(b) 분류 칩 라벨에서 「 (n)」을 떼면 카드의 분류 배지와 같다', () => {
    for (const row of openRows(rows)) {
      expect(stripCount(categoryChipLabel(rows, row.category))).toBe(categoryBadge(row));
    }
  });
  it('(c) 그날 0곳인 분류 칩은 그리지 않는다: 실제 데이터에서는 「전체」·「부스」만', () => {
    const chips = boothCategoryChips(rows);
    expect(chips).toEqual(['전체', '부스']);
    expect(chips.map((c) => categoryChipLabel(rows, c)).some((label) => / \(0\)$/.test(label))).toBe(false);
    expect(chips.map((c) => categoryChipLabel(rows, c))).not.toContain('주점 (0)');
  });
});

describe('boothCategoryChips: 0곳 칩 숨김 규칙', () => {
  const rows = rowsFor(dayIds[0]!);
  it('「전체」는 늘 남고, 휴무 줄은 세지 않는다', () => {
    expect(boothCategoryChips([])).toEqual(['전체']);
    const closedPub = { ...rows[0]!, id: 'x', category: '주점' as const, closed: true };
    expect(boothCategoryChips([closedPub])).toEqual(['전체']);
    expect(boothCategoryChips([closedPub, { ...closedPub, id: 'y', closed: false }, rows[0]!])).toEqual(['전체', '주점', '부스']);
  });
});

describe('FestivalScreen은 표시 이름 함수만 쓴다', () => {
  const screen = read('../src/features/festival/FestivalScreen.tsx');
  it('분류 칩은 boothCategoryChips로 그리고, 카드 배지는 boothZoneLabel·boothCategoryLabel을 쓴다', () => {
    expect(screen).toContain('const categories = boothCategoryChips(dayRows);');
    expect(screen).toContain('values={categories} value={currentCategory}');
    // Flat redesign: one grey meta line 「부스 · 한마당」 instead of two badges, built from the same label helpers.
    expect(screen).toContain('boothZoneLabel(row.zone)');
    expect(screen).toContain('boothCategoryLabel(row.category)');
    expect(screen).not.toContain('label={row.zone}');
    expect(screen).not.toContain('한마당 주점');
  });
  it('날짜를 바꿔 고른 분류가 0곳이 되면 구역처럼 「전체」로 되돌린다', () => {
    expect(screen).toContain("if (!boothCategoryChips(nextRows).includes(category)) setCategory('전체');");
  });
});

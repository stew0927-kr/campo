// PR #82 round 4: festival/event category chips filter the real rows and carry a count; selection is shown without a ✓ glyph.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEMO_CONTENT } from '../src/features/content/mock.ts';
import { selectEvents } from '../src/features/content/selectors.ts';
import { categoryChipLabel, filterBoothRows, type BoothRow } from '../src/features/festival/boothRows.ts';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const row = (id: string, category: BoothRow['category'], zone: string | null, closed = false, name = id): BoothRow => ({
  id: `${id}:d1`, boothKey: id, dayId: 'd1', name, mapNumber: null, category, zone, closed, center: null, nodeId: null, color: null, hasDetail: false, order: 0,
});
const rows = [
  row('a', '주점', '한마당 주점'), row('b', '주점', '한마당 주점'), row('c', '주점', '한마당 주점', true),
  row('d', '부스', '애지문 앞'), row('e', '편의', '애지문 앞', false, '물품 보관소'),
];

describe('festival category chips', () => {
  it('count open booths of the day per category (closed slots are not counted)', () => {
    expect(categoryChipLabel(rows, '전체')).toBe('전체 (4)');
    expect(categoryChipLabel(rows, '주점')).toBe('주점 (2)');
    expect(categoryChipLabel(rows, '부스')).toBe('부스 (1)');
    expect(categoryChipLabel(rows, '공연')).toBe('공연 (0)');
  });
  it('keep the current zone and search, and the count equals what the list then shows', () => {
    expect(categoryChipLabel(rows, '전체', { zone: '애지문 앞' })).toBe('전체 (2)');
    expect(categoryChipLabel(rows, '주점', { zone: '애지문 앞' })).toBe('주점 (0)');
    expect(categoryChipLabel(rows, '편의', { query: '보관' })).toBe('편의 (1)');
    for (const category of ['전체', '주점', '부스', '공연', '편의'] as const) {
      const shown = filterBoothRows(rows, { category }).filter((r) => !r.closed).length;
      expect(categoryChipLabel(rows, category)).toBe(`${category} (${shown})`);
    }
  });
  it('filtering by a category really changes the list', () => {
    expect(filterBoothRows(rows, { category: '주점' }).map((r) => r.boothKey)).toEqual(['a', 'b', 'c']);
    expect(filterBoothRows(rows, { category: '편의' }).map((r) => r.boothKey)).toEqual(['e']);
  });
});

describe('event category chips', () => {
  it('count = events the chip shows for the current period and search', () => {
    const all = selectEvents(DEMO_CONTENT, '전체', '');
    const byCategory = ['입학', '설명회', '강연', '행사', '공지'] as const;
    expect(byCategory.reduce((sum, c) => sum + selectEvents(DEMO_CONTENT, c, '').length, 0)).toBe(all.length);
    const events = read('../src/features/events/EventsScreen.tsx');
    expect(events).toContain('`${item} (${selectEvents(data, item, query, period).length})`');
  });
});

describe('selected state without ✓', () => {
  it('no ✓ glyph on chips, segments or day choices; real checkboxes keep theirs', () => {
    for (const file of ['../src/features/festival/FestivalScreen.tsx', '../src/features/festival/FestivalViewSwitch.tsx', '../src/features/events/EventsScreen.tsx', '../src/features/essay/EssayScreen.tsx']) {
      expect(read(file)).not.toMatch(/[✓✔]/);
    }
    expect(read('../src/ui/kit.tsx')).toContain("<Text style={s.boxMark}>{on ? '✓' : ''}</Text>");
    expect(read('../src/features/essay/EssayChecklist.tsx')).toContain("{on ? '✓' : ''}");
  });
});

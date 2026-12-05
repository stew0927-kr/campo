import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EVENT_CATEGORIES, eventCategoryChipLabel, eventCategoryChipLabels } from '../src/features/events/eventCategories.ts';
import { selectEvents } from '../src/features/content/selectors.ts';
import { DEMO_CONTENT } from '../src/features/content/mock.ts';
import { TRAVEL_MODES } from '../src/features/map/model.ts';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('행사 분류 칩 이름(eventCategoryChipLabel): 「이름 (수)」', () => {
  const rows = [{ category: '입학' }, { category: '입학' }, { category: '공지' }] as const;
  it('분류마다 수를 붙이고 0건도 보인다', () => {
    expect(eventCategoryChipLabel(rows, '입학')).toBe('입학 (2)');
    expect(eventCategoryChipLabel(rows, '공지')).toBe('공지 (1)');
    expect(eventCategoryChipLabel(rows, '강연')).toBe('강연 (0)');
    expect(eventCategoryChipLabel([], '입학')).toBe('입학 (0)');
  });
  it('「전체」는 넘겨받은 행사 전부를 센다(분류별 수의 합)', () => {
    expect(eventCategoryChipLabel(rows, '전체')).toBe('전체 (3)');
    const labels = eventCategoryChipLabels(DEMO_CONTENT.events);
    expect(Object.keys(labels)).toEqual([...EVENT_CATEGORIES]);
    const sum = EVENT_CATEGORIES.filter((c) => c !== '전체').reduce((n, c) => n + Number(/\((\d+)\)$/.exec(labels[c])![1]), 0);
    expect(labels['전체']).toBe(`전체 (${DEMO_CONTENT.events.length})`);
    expect(sum).toBe(DEMO_CONTENT.events.length);
  });
  it('칩의 수는 그 칩을 눌렀을 때 보이는 행사 수와 같다(기간·검색어 반영)', () => {
    const now = Date.parse('2026-11-20T12:00:00+09:00');
    for (const period of ['전체', '다가오는 행사'] as const) for (const query of ['', '가상']) {
      const base = selectEvents(DEMO_CONTENT, '전체', query, period, now);
      for (const category of EVENT_CATEGORIES) {
        expect(eventCategoryChipLabel(base, category)).toBe(`${category} (${selectEvents(DEMO_CONTENT, category, query, period, now).length})`);
      }
    }
  });
  it('행사 화면이 이 이름을 칩에 쓴다', () => {
    const screen = read('../src/features/events/EventsScreen.tsx');
    expect(screen).toContain('labels={categoryLabels}');
    expect(screen).toContain("eventCategoryChipLabels(selectEvents(data, '전체', query, period))");
  });
});

describe('이동 방식 다섯 개(TRAVEL_MODES)는 고정 그리드가 아니라 「세부 선택」 뒤로 접힌다(R3)', () => {
  it('modeGridRows·ModeChips 그리드가 코드에서 사라지고, 다섯 방식은 세부 선택이 그대로 쓴다', () => {
    const model = read('../src/features/map/model.ts');
    const chrome = read('../src/features/map/MapChrome.tsx');
    expect(model).not.toContain('modeGridRows');
    expect(chrome).not.toContain('modeGridRows');
    expect(chrome).not.toContain('function ModeChips');
    expect(TRAVEL_MODES.map((m) => m.label)).toEqual(['가장 빠른 길', '계단 없는 길', '계단 최소', '휠체어', '엘리베이터 우선']);
    expect(chrome).toContain('TRAVEL_MODES.map');
  });
});

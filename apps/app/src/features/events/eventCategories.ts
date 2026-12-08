// 행사 탭 분류 칩의 이름을 만드는 순수 모듈. React를 쓰지 않는다(Node 테스트: test/eventCategories.test.ts).
// 축제 탭 categoryChipLabel(festival/boothRows.ts)과 같은 「이름 (수)」 형태다.
import type { EventCategory, SchoolEvent } from '../content/types.ts';

export const EVENT_CATEGORIES = ['전체', '입학', '설명회', '강연', '행사', '공지'] as const satisfies readonly ('전체' | EventCategory)[];
export type EventCategoryFilter = (typeof EVENT_CATEGORIES)[number];

/**
 * 분류 칩 이름: 「입학 (2)」, 「전체 (7)」. `events`는 분류만 빼고 지금 조건(기간·검색어)으로 거른 목록이라,
 * 칩의 수는 그 칩을 눌렀을 때 보일 행사 수와 같다. (행사 탭에는 구역 칩이 없어 「전체」에도 수를 붙인다.)
 */
export function eventCategoryChipLabel(events: readonly Pick<SchoolEvent, 'category'>[], category: EventCategoryFilter): string {
  const count = category === '전체' ? events.length : events.filter((row) => row.category === category).length;
  return `${category} (${count})`;
}

/** 칩마다 이름을 한 번에 만든다(Chips의 labels로 넘긴다). */
export function eventCategoryChipLabels(events: readonly Pick<SchoolEvent, 'category'>[]): Record<EventCategoryFilter, string> {
  return Object.fromEntries(EVENT_CATEGORIES.map((item) => [item, eventCategoryChipLabel(events, item)])) as Record<EventCategoryFilter, string>;
}

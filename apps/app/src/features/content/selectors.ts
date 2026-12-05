import type { ContentData, EventCategory, SchoolEvent, StallCategory } from './types.ts';
const normalize = (value: string) => value.normalize('NFKC').toLocaleLowerCase('ko').trim();
export function matchesQuery(query: string, values: readonly (string | null | undefined)[]): boolean {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  const text = normalize(values.filter((value): value is string => typeof value === 'string').join(' '));
  return words.every((word) => text.includes(word));
}
export function selectEssays(data: ContentData, date: string, query: string) {
  return data.essays.filter((row) => row.examDate === date && matchesQuery(query, [row.trackLabel, row.buildingCode, row.roomLabel]))
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt) || a.sortOrder - b.sortOrder);
}
export function selectStalls(data: ContentData, dayId: string | undefined, category: '전체' | StallCategory, query: string) {
  return data.stalls.filter((row) => row.dayId === dayId && (category === '전체' || category === row.category) && matchesQuery(query, [row.name, row.category, row.areaLabel, row.buildingCode, row.description]))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name, 'ko'));
}
/**
 * 행사가 끝나는 시각(ms). 하루 종일 행사는 끝 날짜(없으면 시작 날짜)의 한국 시간 하루 끝,
 * 시간 행사는 끝 시각(없으면 시작 시각). 진행 중인 행사(여러 날·하루 종일)를 「지난 행사」로 보내지 않기 위해 쓴다.
 * 상세 화면의 진행 상태(eventStatus)와 같은 기준이다.
 */
export function eventEndsAt(event: Pick<SchoolEvent, 'startsAt' | 'endsAt' | 'allDay'>): number {
  const start = Date.parse(event.startsAt);
  const end = event.endsAt ? Date.parse(event.endsAt) : NaN;
  if (event.allDay) {
    const lastDay = new Date((Number.isFinite(end) ? end : start) + 9 * 3600_000).toISOString().slice(0, 10);
    return Date.parse(`${lastDay}T00:00:00+09:00`) + 86_400_000 - 1;
  }
  return Number.isFinite(end) ? end : start;
}
export function selectEvents(data: ContentData, category: '전체' | EventCategory, query: string, period: '전체' | '다가오는 행사' = '전체', now = Date.now()) {
  // 다가오는 행사 = 아직 끝나지 않은 행사(시작 전 + 진행 중).
  return data.events.filter((row) => (period === '전체' || eventEndsAt(row) >= now) && (category === '전체' || row.category === category) && matchesQuery(query, [row.title, row.placeLabel, row.host]))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || Date.parse(a.startsAt) - Date.parse(b.startsAt));
}

export function eventSections(events: ContentData['events'], now = Date.now()) {
  // Calendar boundaries are Korea dates, independent of the host's timezone.
  const today = new Date(now + 9 * 3600_000).toISOString().slice(0, 10);
  const dayStart = Date.parse(`${today}T00:00:00+09:00`);
  const sections = ['고정 공지', '이번 주', '이번 달', '이후 행사', '지난 행사'].map((title) => ({ title, data: [] as ContentData['events'] }));
  for (const event of events) {
    const start = Date.parse(event.startsAt);
    const koreaDate = new Date(start + 9 * 3600_000).toISOString().slice(0, 10);
    // 지난 행사 = 오늘 이전에 끝난 행사. 어제 시작해 아직 진행 중인 행사는 이번 주에 둔다.
    const index = event.pinned ? 0 : eventEndsAt(event) < dayStart ? 4 : start < dayStart + 7 * 86400_000 ? 1 : koreaDate.slice(0, 7) === today.slice(0, 7) ? 2 : 3;
    sections[index]!.data.push(event);
  }
  return sections.filter((section) => section.data.length > 0);
}

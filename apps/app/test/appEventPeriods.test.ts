import { describe, expect, it, vi } from 'vitest';
import { eventSections, selectEvents } from '../src/features/content/selectors.ts';
import { eventStatus, eventTiming } from '../src/features/events/eventTime.ts';
import { DEMO_CONTENT } from '../src/features/content/mock.ts';
import { openPublicLink, publicLink } from '../src/ui/external.ts';
const now = Date.parse('2026-11-20T12:00:00+09:00');
describe('event periods and source links', () => {
  it('combines upcoming, category and text without changing the source', () => {
    // 'past'는 끝 시각도 지난 행사로 둔다(복사한 원본의 끝 시각 11/26을 물려받으면 진행 중인 행사가 된다).
    const data = { ...DEMO_CONTENT, events: [DEMO_CONTENT.events[1]!, { ...DEMO_CONTENT.events[1]!, id: 'past', startsAt: '2026-11-19T12:00:00+09:00', endsAt: '2026-11-19T13:30:00+09:00' }] };
    expect(selectEvents(data, '강연', '학술팀', '다가오는 행사', now).map((x) => x.id)).toEqual(['demo-event-2']);
    expect(selectEvents(data, '강연', '학술팀', '전체', now)).toHaveLength(2);
    expect(selectEvents(data, '입학', '학술팀', '다가오는 행사', now)).toEqual([]);
    expect(data.events).toHaveLength(2);
  });
  it('groups pinned, next seven days, current month, future and past using Korea dates', () => {
    const row = DEMO_CONTENT.events[1]!;
    const events = [
      { ...row, id: 'past', startsAt: '2026-11-18T22:00:00+09:00', endsAt: '2026-11-18T23:00:00+09:00' },
      { ...row, id: 'week', startsAt: '2026-11-22T11:00:00+09:00' },
      { ...row, id: 'month', startsAt: '2026-11-29T11:00:00+09:00' },
      { ...row, id: 'future', startsAt: '2026-12-20T11:00:00+09:00' },
      { ...row, id: 'pinned', pinned: true, startsAt: '2026-11-22T11:00:00+09:00' },
    ];
    expect(eventSections(events, now).map((s) => [s.title, s.data[0]?.id])).toEqual([['고정 공지', 'pinned'], ['이번 주', 'week'], ['이번 달', 'month'], ['이후 행사', 'future'], ['지난 행사', 'past']]);
  });
  it('allows empty upcoming results and recovers the full demo without moving its dates', () => {
    expect(selectEvents(DEMO_CONTENT, '전체', '', '다가오는 행사', Date.parse('2027-01-01T00:00:00+09:00'))).toEqual([]);
    expect(selectEvents(DEMO_CONTENT, '전체', '', '전체', Date.parse('2027-01-01T00:00:00+09:00'))).toHaveLength(7);
    expect(DEMO_CONTENT.events.some((x) => x.category === '공지' && x.pinned)).toBe(true);
  });
  it('formats Seoul midnight, overnight events and all-day dates without manufactured times', () => {
    const row = { ...DEMO_CONTENT.events[1]!, startsAt: '2026-11-25T15:00:00Z', endsAt: '2026-11-27T01:30:00+09:00' };
    expect(eventTiming(row)).toBe('2026-11-26 00:00 시작 · 2026-11-27 01:30 종료 (한국시간)');
    expect(eventTiming({ ...row, allDay: true })).toBe('2026-11-26 ~ 2026-11-27 · 종일 (한국시간)');
    expect(eventTiming({ ...row, endsAt: null })).toContain('종료 미정');
    expect(eventStatus({ ...row, endsAt: null }, Date.parse('2026-11-28T00:00:00+09:00'))).toBe('시작 시각 경과');
    expect(eventStatus({ ...row, pinned: true }, Date.parse('2026-11-28T00:00:00+09:00'))).toBeNull();
  });
  it('keeps ongoing multi-day and all-day events out of the past and in upcoming until they end', () => {
    const row = DEMO_CONTENT.events[1]!;
    const events = [
      // 어제 시작해 모레 끝나는 행사: 진행 중 → 다가오는 행사에 남고 이번 주에 묶인다.
      { ...row, id: 'ongoing', startsAt: '2026-11-19T10:00:00+09:00', endsAt: '2026-11-22T18:00:00+09:00' },
      // 오늘 하루 종일(끝 시각 없음): 오늘이 끝날 때까지 다가오는 행사.
      { ...row, id: 'today-all-day', allDay: true, startsAt: '2026-11-20T00:00:00+09:00', endsAt: null },
      // 여러 날 하루 종일(11/18~11/21): 진행 중.
      { ...row, id: 'all-day-range', allDay: true, startsAt: '2026-11-18T00:00:00+09:00', endsAt: '2026-11-21T00:00:00+09:00' },
      // 어젯밤 끝난 행사, 어제 하루 종일이었던 행사: 지난 행사.
      { ...row, id: 'ended', startsAt: '2026-11-19T18:00:00+09:00', endsAt: '2026-11-19T21:00:00+09:00' },
      { ...row, id: 'yesterday-all-day', allDay: true, startsAt: '2026-11-19T00:00:00+09:00', endsAt: null },
      // 오늘 오전에 시작했고 끝 시각이 없는 시간 행사: 이번 주에는 남지만 다가오는 행사(아직 끝나지 않은 행사)에는 넣지 않는다.
      { ...row, id: 'started-no-end', startsAt: '2026-11-20T09:00:00+09:00', endsAt: null },
    ];
    const data = { ...DEMO_CONTENT, events };
    expect(selectEvents(data, '전체', '', '다가오는 행사', now).map((x) => x.id)).toEqual(['all-day-range', 'ongoing', 'today-all-day']);
    expect(eventSections(events, now).map((s) => [s.title, s.data.map((x) => x.id)])).toEqual([
      ['이번 주', ['ongoing', 'today-all-day', 'all-day-range', 'started-no-end']],
      ['지난 행사', ['ended', 'yesterday-all-day']],
    ]);
    // 상세 화면의 진행 상태와 같은 기준.
    expect(eventStatus(events[0]!, now)).toBe('진행 중');
    expect(eventStatus(events[2]!, now)).toBe('진행 중');
    expect(eventStatus(events[3]!, now)).toBe('종료');
    // 오늘 하루 종일 행사는 오늘 23:59까지 다가오는 행사, 다음 날 0시부터는 아니다.
    expect(selectEvents(data, '전체', '', '다가오는 행사', Date.parse('2026-11-20T23:59:00+09:00')).map((x) => x.id)).toContain('today-all-day');
    expect(selectEvents(data, '전체', '', '다가오는 행사', Date.parse('2026-11-21T00:00:00+09:00')).map((x) => x.id)).not.toContain('today-all-day');
  });
  it('opens valid external source URLs and reports failure without inventing an URL', async () => {
    const open = vi.fn(async (_url: string) => undefined);
    expect(await openPublicLink('https://example.test/source', open)).toBeNull();
    expect(open).toHaveBeenCalledWith('https://example.test/source');
    expect(await openPublicLink(null, open)).toContain('없습니다');
    expect(await openPublicLink('https://example.test/source', async () => { throw Error('offline'); })).toContain('열지 못했습니다');
    for (const url of ['javascript:alert(1)', 'http://example.test', 'https://user:password@example.test', 'bad']) expect(publicLink(url)).toBeNull();
    expect(open).toHaveBeenCalledTimes(1);
  });
});

// 축제 탭이 보여 줄 축제·처음 고를 날: 서버 줄의 id 순서가 아니라 날짜로 고르고, 지도 탭 부스 시트와 같은 규칙을 쓴다.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { defaultFestivalDay, festivalForBooth, festivalForDate } from '../src/features/festival/boothInfo.ts';
import { festivalEnded, heroPending } from '../src/features/festival/guide.ts';
import type { Festival } from '../src/features/content/types.ts';

const SCREEN = readFileSync(new URL('../src/features/festival/FestivalScreen.tsx', import.meta.url), 'utf8');
const fest = (id: string, startsOn: string, endsOn: string): Festival => ({ id, name: id, startsOn, endsOn, summary: null, isPublished: true });
// id 순서와 날짜 순서를 일부러 엇갈리게 둔다(서버는 id 순으로 보낸다).
const PAST = fest('00000000-0000-4000-8000-000000000001', '2026-10-01', '2026-10-02');
const NOW = fest('7a000000-0000-4000-8000-000000000002', '2026-12-04', '2026-12-06');
const NEXT = fest('ffffffff-0000-4000-8000-000000000003', '2027-05-20', '2027-05-22');
const LATER = fest('3c000000-0000-4000-8000-000000000004', '2027-09-01', '2027-09-02');

describe('festivalForDate: 오늘을 포함하는 축제 → 앞으로 가장 가까운 축제 → 첫 축제', () => {
  it('진행 중인 축제가 있으면 id가 뒤여도 그 축제', () => {
    expect(festivalForDate([PAST, NEXT, NOW, LATER], '2026-12-05')).toBe(NOW);
    expect(festivalForDate([PAST, NEXT, NOW, LATER], '2026-12-04')).toBe(NOW);
    expect(festivalForDate([PAST, NEXT, NOW, LATER], '2026-12-06')).toBe(NOW);
  });
  it('진행 중이 없으면 앞으로 가장 가까운 축제(끝난 축제의 id가 앞이어도)', () => {
    expect(festivalForDate([PAST, LATER, NEXT], '2026-12-10')).toBe(NEXT);
  });
  it('모두 끝났으면 시작일이 가장 이른 축제(부스 시트와 같은 마지막 규칙), 없으면 null', () => {
    expect(festivalForDate([NEXT, PAST], '2028-01-01')).toBe(PAST);
    expect(festivalForDate([], '2026-12-05')).toBeNull();
  });
  it('부스 시트는 그 부스 정보가 있는 축제를 먼저 보고, 없으면 같은 날짜 규칙', () => {
    const entry = { id: 'e', festivalId: PAST.id, boothKey: 'booth-1', dayId: null, closed: false, title: null, body: [], isPublished: true };
    expect(festivalForBooth({ festivals: [PAST, NOW], boothEntries: [entry] }, 'booth-1', '2026-12-05')).toBe(PAST);
    expect(festivalForBooth({ festivals: [PAST, NOW], boothEntries: [entry] }, 'booth-2', '2026-12-05')).toBe(NOW);
    expect(festivalForBooth({ festivals: [PAST, NOW], boothEntries: [] }, 'booth-1', '2026-12-05'))
      .toBe(festivalForDate([PAST, NOW], '2026-12-05'));
  });
});

describe('defaultFestivalDay: 오늘이 축제 날짜면 그날, 아니면 1일차', () => {
  const days = [{ id: 'd1', dayDate: '2026-12-04' }, { id: 'd2', dayDate: '2026-12-05' }, { id: 'd3', dayDate: '2026-12-06' }];
  it('축제 기간 중에는 오늘', () => expect(defaultFestivalDay(days, '2026-12-05')?.id).toBe('d2'));
  it('기간 밖이면 1일차, 날짜가 없으면 없음', () => {
    expect(defaultFestivalDay(days, '2026-11-30')?.id).toBe('d1');
    expect(defaultFestivalDay([], '2026-12-05')).toBeUndefined();
  });
});

describe('끝난 축제의 위쪽 숫자 칸', () => {
  it('끝 날짜 다음 날(한국 날짜)부터 끝난 축제', () => {
    expect(festivalEnded(PAST, Date.parse('2026-10-02T23:59:00+09:00'))).toBe(false);
    expect(festivalEnded(PAST, Date.parse('2026-10-03T00:00:00+09:00'))).toBe(true);
    expect(festivalEnded(undefined)).toBe(false);
  });
  it('값이 없을 때: 끝난 축제는 「정보 없음」, 아니면 「공지 전」', () => {
    expect(heroPending(true)).toBe('정보 없음');
    expect(heroPending(false)).toBe('공지 전');
  });
});

describe('축제 탭 화면은 같은 규칙을 쓴다', () => {
  it('첫 축제(id 순)를 그대로 쓰지 않는다', () => {
    expect(SCREEN).not.toContain('data.festivals[0]');
    expect(SCREEN).toContain('const festival = festivalForDate(data.festivals, today) ?? undefined;');
    expect(SCREEN).toContain('const firstDay = defaultFestivalDay(days, today);');
    expect(SCREEN).toContain("useState(initialDayId ?? firstDay?.id ?? '')");
    expect(SCREEN).toContain('const currentDay = days.find((d) => d.id === dayId) ?? firstDay;');
  });
  it('끝난 축제의 빈 숫자 칸은 heroPending을 쓴다', () => {
    expect(SCREEN).toContain('festivalClock(firstShow) : heroEmpty}');
    expect(SCREEN).toContain('value={hours ?? heroEmpty}');
    expect(SCREEN).toContain('{ended && <Badge label="종료된 일정" />}');
  });
});

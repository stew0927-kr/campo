// 논술 시각 표시: 서버(Postgres time)는 `09:30:00`으로 보내고, 화면에는 `09:30`만 보인다.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkInTimeline, essayClock } from '../src/features/essay/time.ts';

const ESSAY = readFileSync(new URL('../src/features/essay/EssayScreen.tsx', import.meta.url), 'utf8');

describe('논술 시각: 서버 형식의 초(:00)를 떼고 보인다', () => {
  it('서버 형식 09:30:00 → 09:30, 예시 형식 09:30은 그대로, 초가 있으면 그대로', () => {
    expect(essayClock('09:30:00')).toBe('09:30');
    expect(essayClock('17:00:00')).toBe('17:00');
    expect(essayClock('09:30')).toBe('09:30');
    expect(essayClock('09:30:30')).toBe('09:30:30');
  });
  it('입실 동선 시각은 두 형식에서 같다', () => {
    expect(checkInTimeline('2026-12-12', '09:00:00', 20 * 60)).toEqual(checkInTimeline('2026-12-12', '09:00', 20 * 60));
  });
  it('논술 화면은 시험 시간·입실 마감을 받은 값 그대로 쓰지 않는다(목록·상세·요약·안내 문장)', () => {
    for (const raw of ['{exam.startsAt}', '{exam.endsAt}', '{exam.checkInBy}', '${exam.checkInBy}', "firstCheckIn ?? '공지 전'"]) expect(ESSAY).not.toContain(raw);
    expect(ESSAY.match(/essayClock\(exam\.startsAt\)/g)).toHaveLength(2);
    expect(ESSAY.match(/essayClock\(exam\.endsAt\)/g)).toHaveLength(2);
    expect(ESSAY).toContain("입실 마감 {exam.checkInBy ? essayClock(exam.checkInBy) : '미정'}");
    expect(ESSAY).toContain("{hasSchedule && exam.checkInBy ? essayClock(exam.checkInBy) : '공지 확인'}");
    expect(ESSAY).toContain("${essayClock(exam.checkInBy ?? '')} 이후에는 입실이 제한될 수 있습니다.");
    expect(ESSAY).toContain("firstCheckIn ? essayClock(firstCheckIn) : '공지 전'");
  });
});

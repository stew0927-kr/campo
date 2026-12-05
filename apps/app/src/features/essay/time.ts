/**
 * 서버(Postgres time)는 시각을 `09:30:00`으로 보낸다. 화면에는 `09:30`만 보인다(초가 00이 아니면 그대로 둔다).
 * 예시 데이터처럼 이미 `09:30`이면 그대로다. 축제 탭의 festivalClock과 같은 규칙이다.
 */
export function essayClock(value: string): string {
  return value.replace(/^(\d{2}:\d{2}):00$/, '$1');
}
export function seoulTime(iso: string): string {
  return new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso));
}
export function checkInSchedule(date: string, checkInBy: string | null, travelSec: number | null) {
  if (!checkInBy) return '입실 마감 시각이 아직 없습니다. 학교 공지를 확인해 주세요.';
  const deadline = new Date(`${date}T${checkInBy.length === 5 ? `${checkInBy}:00` : checkInBy}+09:00`).getTime();
  if (!Number.isFinite(deadline)) return '입실 시각을 확인해 주세요.';
  const arrival = deadline - 30 * 60_000;
  const format = (time: number) => seoulTime(new Date(time).toISOString());
  const depart = travelSec !== null && Number.isFinite(travelSec) && travelSec >= 0
    ? arrival - travelSec * 1000 : null;
  return {
    arrival: format(arrival),
    room: format(deadline - 10 * 60_000),
    deadline: format(deadline),
    departure: depart !== null && Number.isFinite(new Date(depart).getTime()) ? format(depart) : null,
  };
}
export function checkInTimeline(date: string, checkInBy: string | null, travelSec: number | null, demo = true): string[] {
  const schedule = checkInSchedule(date, checkInBy, travelSec);
  if (typeof schedule === 'string') return [schedule];
  return [
    schedule.departure
      ? `${schedule.departure} 출발 권장 시각입니다. 선택한 출발지에서 계산한 예상 시간이며 여유를 더 두세요.`
      : '길찾기를 완료하면 선택한 출발지 기준 예상 이동 시간을 반영할 수 있습니다. 현재는 출발 시각을 추정하지 않습니다.',
    `${schedule.arrival}까지 건물 도착을 목표로 해 주세요. (마감 30분 전)`,
    `${schedule.room}까지 고사실·준비물을 확인해 주세요. (마감 10분 전)`,
    `${schedule.deadline} ${demo ? '입실 마감 예시입니다.' : '입실 마감입니다. 공식 공지를 확인해 주세요.'}`,
  ];
}

// 축제 탭 위쪽 색 띠 설정과 "지금 공연 중" 계산. React를 import하지 않는다(Node 테스트용).
import type { BandTone } from '../../ui/kit.tsx';

/**
 * 축제 탭 색 띠. 'blue' = 한양 남색 띠(지금 적용, 2026-12-09 컬러 개선안 ①). 'night' = 밤하늘 남색 + 라임(개선안 ⑥):
 * 지금 공연 중인 시간대를 라임으로 강조하고 띠 오른쪽에 LIVE 표시를 띄운다. 값만 바꾸면 전환된다.
 */
export const FESTIVAL_BAND: BandTone = 'blue';

/** Whether the band style shows the live ("지금 공연 중") highlight. Only the night style does. */
export function showsLive(tone: BandTone): boolean { return tone === 'night'; }

/**
 * Index of the timetable slot playing at `nowMs`, or -1. A slot runs from its start until the next slot starts; the last
 * slot ends at its latest `endsAt`, or at `closesAt` (the day's closing time) when no row has one. Slots must be sorted.
 */
export function liveSlotIndex(
  slots: readonly { startsAt: string; rows: readonly { endsAt: string | null }[] }[],
  nowMs: number,
  closesAt?: string | null,
): number {
  for (let index = 0; index < slots.length; index += 1) {
    const start = Date.parse(slots[index]!.startsAt);
    const next = slots[index + 1];
    const ends = slots[index]!.rows.map((row) => row.endsAt).filter((value): value is string => !!value).map(Date.parse);
    const end = next ? Date.parse(next.startsAt) : ends.length ? Math.max(...ends) : closesAt ? Date.parse(closesAt) : NaN;
    if (Number.isFinite(start) && Number.isFinite(end) && nowMs >= start && nowMs < end) return index;
  }
  return -1;
}

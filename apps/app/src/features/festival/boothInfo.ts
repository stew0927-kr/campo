// 지도 부스 블록을 눌렀을 때 아래 시트에 보이는 날짜별 정보(제목·운영일·상세 글과 사진)를 고르는 순수 함수들.
// 서버 표: supabase/migrations/0009_festival_booth_entries.sql. React를 import하지 않는다(Node 테스트: test/boothInfo.test.ts).
//
// 규칙
// - dayId가 null인 줄 = 축제 모든 날짜에 같이 쓰는 기본값.
// - 날짜가 있는 줄 = 그날만 덮어씀. closed면 그날은 운영하지 않음. 제목·상세가 비어 있으면 기본값을 쓴다.
// - 첫 화면의 날짜는 오늘(축제 기간 안일 때), 아니면 1일차.
import type { BoothBlock, ContentData, Festival, FestivalBoothEntry, FestivalDay } from '../content/types.ts';
import { boothDisplayName } from './boothName.ts';

export interface BoothDayChip { dayId: string; label: string; date: string }

export interface BoothDayInfo {
  festivalId: string;
  dayId: string;
  /** 그날 운영하지 않으면 true(제목·상세는 비어 있다). */
  closed: boolean;
  title: string | null;
  body: BoothBlock[];
  /** 펼칠 상세(글이나 사진)가 있으면 true. 없으면 ▾ 버튼을 보이지 않는다. */
  hasDetail: boolean;
  /** 운영하는 날의 칩 이름들(예: ['1일차', '3일차']). */
  openDays: string[];
  /** 화면에 그대로 쓰는 운영일 문구. */
  openDaysText: string;
}

const isObject = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value : null);
const size = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null);

/** 상세 블록 목록을 검사해 모양이 맞는 것만 남긴다. 사진 주소는 https만 받는다. */
export function boothBlocks(value: unknown): BoothBlock[] {
  if (!Array.isArray(value)) return [];
  const out: BoothBlock[] = [];
  for (const block of value) {
    if (!isObject(block)) continue;
    if (block['type'] === 'text') {
      const t = text(block['text']);
      if (t) out.push({ type: 'text', text: t });
    } else if (block['type'] === 'image') {
      const url = text(block['url']);
      if (!url || !/^https:\/\//i.test(url)) continue;
      out.push({ type: 'image', url, width: size(block['width']), height: size(block['height']), caption: text(block['caption']) });
    }
  }
  return out;
}

/** 서버 줄(snake_case)을 앱 타입으로. 모양이 틀린 줄은 버린다(다른 부스·콘텐츠는 그대로 보이게). */
export function boothEntriesFromRows(rows: unknown[]): FestivalBoothEntry[] {
  const out: FestivalBoothEntry[] = [];
  for (const row of rows) {
    if (!isObject(row)) continue;
    const id = text(row['id']);
    const festivalId = text(row['festival_id']);
    const boothKey = text(row['booth_key']);
    if (!id || !festivalId || !boothKey) continue;
    const dayId = row['day_id'] === null || row['day_id'] === undefined ? null : text(row['day_id']);
    if (row['day_id'] !== null && row['day_id'] !== undefined && !dayId) continue;
    out.push({
      id, festivalId, boothKey, dayId,
      closed: row['closed'] === true,
      title: text(row['title']),
      body: boothBlocks(row['body']),
      isPublished: row['is_published'] !== false,
    });
  }
  return out;
}

/** 축제 날짜 칩(1일차·2일차…). 날짜 순서대로. */
export function boothDayChips(festival: Festival, days: FestivalDay[]): BoothDayChip[] {
  return days
    .filter((day) => day.festivalId === festival.id)
    .sort((a, b) => a.dayDate.localeCompare(b.dayDate) || a.sortOrder - b.sortOrder)
    .map((day, index) => ({ dayId: day.id, label: `${index + 1}일차`, date: day.dayDate }));
}

/** 기기 시간대의 오늘 날짜(YYYY-MM-DD). */
export function localDateKey(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** 처음 고를 날: 오늘이 축제 날짜면 그날, 아니면 1일차. */
export function defaultBoothDay(chips: BoothDayChip[], today: string): string | null {
  return (chips.find((chip) => chip.date === today) ?? chips[0])?.dayId ?? null;
}

/**
 * 날짜로 고르는 축제: 오늘을 포함하는 축제 → 앞으로 가장 가까운 축제 → 시작일이 가장 이른 축제.
 * 축제 탭과 지도 탭 부스 시트가 같은 규칙을 쓴다(공개 축제가 여럿이어도 두 탭이 같은 축제를 보인다).
 */
export function festivalForDate<T extends Pick<Festival, 'startsOn' | 'endsOn'>>(festivals: readonly T[], today: string): T | null {
  const sorted = [...festivals].sort((a, b) => a.startsOn.localeCompare(b.startsOn));
  return sorted.find((f) => f.startsOn <= today && today <= f.endsOn) ?? sorted.find((f) => f.startsOn >= today) ?? sorted[0] ?? null;
}

/** 축제 탭이 처음 고를 날: 오늘이 축제 날짜면 그날, 아니면 1일차(부스 시트의 defaultBoothDay와 같은 규칙). */
export function defaultFestivalDay<T extends { dayDate: string }>(days: readonly T[], today: string): T | undefined {
  return days.find((day) => day.dayDate === today) ?? days[0];
}

/** 부스 정보를 보여 줄 축제: 그 부스 정보가 있는 축제 → 오늘을 포함하는 축제 → 가장 가까운 앞으로의 축제 → 첫 축제. */
export function festivalForBooth(data: Pick<ContentData, 'festivals' | 'boothEntries'>, boothKey: string, today: string): Festival | null {
  const withEntry = data.festivals.filter((f) => (data.boothEntries ?? []).some((e) => e.festivalId === f.id && e.boothKey === boothKey));
  return festivalForDate(withEntry.length > 0 ? withEntry : data.festivals, today);
}

interface Effective { closed: boolean; title: string | null; body: BoothBlock[] }

function effectiveFor(entries: FestivalBoothEntry[], dayId: string): Effective | null {
  const base = entries.find((e) => e.dayId === null) ?? null;
  const day = entries.find((e) => e.dayId === dayId) ?? null;
  if (day?.closed) return { closed: true, title: null, body: [] };
  if (!base && !day) return null;
  return { closed: false, title: day?.title ?? base?.title ?? null, body: day && day.body.length > 0 ? day.body : base?.body ?? [] };
}

export function openDaysText(open: string[], chips: BoothDayChip[]): string {
  if (open.length === 0) return '운영하는 날이 없습니다';
  if (chips.length > 1 && open.length === chips.length) return `${open.join('·')} 모두 운영합니다`;
  return `${open.join('·')} 운영합니다`;
}

/** 고른 날의 부스 정보. 이 부스에 등록된 정보가 하나도 없으면 null(이름·위치만 보인다). */
export function boothInfoForDay(entriesAll: FestivalBoothEntry[], festivalId: string, boothKey: string, dayId: string, chips: BoothDayChip[]): BoothDayInfo | null {
  const entries = entriesAll.filter((e) => e.festivalId === festivalId && e.boothKey === boothKey);
  if (entries.length === 0) return null;
  const open = chips.filter((chip) => { const eff = effectiveFor(entries, chip.dayId); return eff !== null && !eff.closed; }).map((chip) => chip.label);
  const eff = effectiveFor(entries, dayId) ?? { closed: true, title: null, body: [] };
  return {
    festivalId, dayId, closed: eff.closed, title: eff.title, body: eff.body,
    hasDetail: !eff.closed && eff.body.length > 0,
    openDays: open, openDaysText: openDaysText(open, chips),
  };
}

/** 부스 시트에 쓰는 이름과 위치 문구(오버레이에서). 이름이 없으면 번호, 그것도 없으면 '부스'. */
export function boothHeader(overlay: { booths: { id: string; name?: string | null; number?: number | null; zone?: string | null; gate_id?: string | null }[]; gates: { id: string; label: string; zone?: string | null }[] } | null, boothId: string): { name: string; location: string } | null {
  const booth = overlay?.booths.find((b) => b.id === boothId);
  if (!booth) return null;
  const name = boothDisplayName(booth.name) || (booth.number != null ? `${booth.number}번 부스` : '부스');
  const gate = booth.gate_id ? overlay!.gates.find((g) => g.id === booth.gate_id) : undefined;
  const zone = booth.zone?.trim() || gate?.zone?.trim() || null;
  const location = [zone, booth.number != null && booth.name?.trim() ? `${booth.number}번` : null, gate ? `${gate.label} 근처` : null].filter(Boolean).join(' · ') || '지도에 표시된 자리';
  return { name, location };
}

/** 부스 시트가 보여 줄 모든 것: 날짜 칩, 처음 고를 날, 축제. 축제 콘텐츠가 없으면 칩 없이 이름·위치만. */
export function boothSheetModel(data: Pick<ContentData, 'festivals' | 'days' | 'boothEntries'> | null, boothKey: string, today: string): { festival: Festival | null; chips: BoothDayChip[]; defaultDayId: string | null } {
  const festival = data ? festivalForBooth(data, boothKey, today) : null;
  const chips = festival && data ? boothDayChips(festival, data.days) : [];
  return { festival, chips, defaultDayId: defaultBoothDay(chips, today) };
}

/**
 * 부스 시트 머리: 큰 제목과(필요할 때만) 그 아래 작은 부스 이름. 날짜 제목의 「번호. 」는 떼고 보인다(boothDisplayName).
 * 쉬는 날이면 제목은 「이날은 운영하지 않습니다」, 아래에 부스 이름. 날짜 제목이 부스 이름과 같으면 아래 줄은 없다.
 */
export function boothSheetTitles(info: Pick<BoothDayInfo, 'closed' | 'title'> | null, name: string): { title: string; sub: string | null } {
  const label = boothDisplayName(name);
  if (info?.closed) return { title: '이날은 운영하지 않습니다', sub: label };
  const title = boothDisplayName(info?.title ?? null);
  if (!title) return { title: label, sub: null };
  return { title, sub: title !== label ? label : null };
}

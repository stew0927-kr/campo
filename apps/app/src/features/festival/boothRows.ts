// 축제 탭 「부스」의 목록·개수·구역 칩·상세를 만드는 순수 모듈. React를 import하지 않는다(Node 테스트: test/festivalBoothRows.test.ts).
//
// 왜 따로 있나: 서버 festival_stalls 줄에는 지도 지점(node_id)이 없어 축제 탭이 0곳으로 보였다. 지도에 실제로 그려진 부스는
// 축제 오버레이(festival-overlay.json)의 블록뿐이므로, 축제 탭도 지도 탭과 같은 블록 + 날짜별 정보(festival_booth_entries)로 만든다.
//
// 규칙
// - 날짜(1일차·2일차…)는 축제 날짜 순서(boothDayChips)다. 오버레이 이름의 「N일차」와 같은 번호를 쓴다.
// - 그날 이름: 서버 날짜별 제목(boothInfoForDay) → 없으면 오버레이 이름의 「N일차 번호. 이름」 → 둘 다 없으면 그날 줄이 없다.
//   서버 표가 비어 있어도 오버레이 이름만으로 한마당 주점 13칸이 보인다. 「번호. 」는 이름에서 떼고 mapNumber로만 보인다.
// - 휴무(서버 closed 또는 오버레이 「N일차 휴무」): 목록 끝에 「휴무」로 보이고, 곳 수·칩 개수에는 넣지 않는다.
//   이름은 그 자리의 다른 날 이름으로 「15ers 자리」(같은 구역 이름 두 줄이 남지 않게).
// - 길찾기 지점: 블록 가운데에서 가장 가까운 실외 보행 지점(nearestOutdoorNodeId).
import { polygonCenter, type FestivalBooth, type FestivalOverlay } from '@campo/core';
import type { Destination } from '../../state/model.ts';
import type { BoothBlock, ContentData, Festival, FestivalBoothEntry, StallCategory } from '../content/types.ts';
import { boothDayChips, boothHeader, boothInfoForDay, openDaysText, type BoothDayChip } from './boothInfo.ts';
import { boothDisplayName } from './boothName.ts';
import { nearestOutdoorNodeId } from './overlay.ts';

/** 오버레이 이름 안의 한 날짜 조각: 「1일차 11. 20학번이즈백」, 「2일차 휴무」. */
export interface BoothDaySegment { day: number; number: number | null; name: string | null; closed: boolean }

const SEGMENT = /^(\d+)\s*일차\s+(.+)$/;
const NUMBERED = /^(\d+)\.\s*(.+)$/;

/** 「1일차 11. 20학번이즈백 · 2일차 휴무」 → 날짜 조각들. 날짜 조각이 하나도 없는 이름이면 빈 배열. */
export function parseBoothDayName(name: string | null | undefined): BoothDaySegment[] {
  if (typeof name !== 'string') return [];
  const out: BoothDaySegment[] = [];
  for (const part of name.split(/\s+·\s+/)) {
    const match = SEGMENT.exec(part.trim());
    if (!match) continue;
    const day = Number(match[1]);
    const rest = match[2]!.trim();
    if (rest === '휴무') { out.push({ day, number: null, name: null, closed: true }); continue; }
    const numbered = NUMBERED.exec(rest);
    out.push(numbered
      ? { day, number: Number(numbered[1]), name: numbered[2]!.trim(), closed: false }
      : { day, number: null, name: rest, closed: false });
  }
  return out;
}

/** 오버레이 부스 종류 → 축제 탭 분류(주점/부스/공연/편의). */
const CATEGORY: Record<NonNullable<FestivalBooth['category']>, StallCategory> = {
  food: '주점', goods: '부스', game: '부스', experience: '부스', other: '부스', stage: '공연', info: '편의', emergency: '편의',
};
export function boothCategory(category: FestivalBooth['category'] | null | undefined): StallCategory {
  return category ? CATEGORY[category] ?? '부스' : '부스';
}

/**
 * 구역 표시 이름: 「한마당 주점」 → 「한마당」. 다른 구역은 그대로(줄이면 빈 값이 되면 원문).
 * 구역 칩·부스 카드 배지·구역 제목이 모두 이 함수만 쓴다 — 같은 구역을 두 이름으로 부르지 않게.
 */
export function boothZoneLabel(zone: string): string {
  const short = zone.replace(/\s*주점$/, '').trim();
  return short || zone;
}

/** 분류 표시 이름(주점·부스·공연·편의). 분류 칩과 부스 카드 배지가 같은 함수를 쓴다. */
export function boothCategoryLabel(category: StallCategory): string {
  return category;
}

/** 부스 분류 칩 순서. */
export const BOOTH_CATEGORIES = ['전체', '주점', '부스', '공연', '편의'] as const satisfies readonly ('전체' | StallCategory)[];

/** 축제 탭 부스 목록의 한 줄(부스 블록 × 고른 날). */
export interface BoothRow {
  /** 목록 키: `${boothKey}:${dayId}`. */
  id: string;
  /** 오버레이 booth id = festival_booth_entries.booth_key. */
  boothKey: string;
  dayId: string;
  /** 그날 이름(「번호. 」를 뗀 것). 휴무면 다른 날 이름으로 「15ers 자리」(없으면 블록의 기본 이름). */
  name: string;
  /** 그날 배치표 번호(숫자 타일). 없으면 null. */
  mapNumber: number | null;
  category: StallCategory;
  zone: string | null;
  closed: boolean;
  /** 블록 가운데 [lng, lat]. */
  center: [number, number] | null;
  /** 길찾기 지점(블록 가운데에서 가장 가까운 실외 보행 지점). 그래프가 없거나 멀면 null. */
  nodeId: string | null;
  color: string | null;
  /** 그날 펼쳐 읽을 상세(글·사진)가 있는가. */
  hasDetail: boolean;
  /** 오버레이 안의 순서(같은 번호끼리의 순서). */
  order: number;
}

type Nodes = Parameters<typeof nearestOutdoorNodeId>[0];

export interface BoothRowsInput {
  overlay: Pick<FestivalOverlay, 'booths' | 'gates'> | null;
  festival: Festival | null | undefined;
  days: ContentData['days'];
  entries: readonly FestivalBoothEntry[] | null | undefined;
  dayId: string | null | undefined;
  nodes?: Nodes;
}

function centerOf(booth: FestivalBooth): [number, number] | null {
  if (!booth.polygon || booth.polygon.length === 0) return null;
  const [lng, lat] = polygonCenter(booth.polygon);
  return Number.isFinite(lng) && Number.isFinite(lat) ? [lng!, lat!] : null;
}

/** 블록의 기본 이름(날짜가 없을 때): 날짜 조각이 있는 합친 이름이면 구역, 아니면 「번호. 」를 뗀 이름. */
function baseName(booth: FestivalBooth): string {
  if (parseBoothDayName(booth.name).length > 0) return booth.zone?.trim() || '부스';
  return boothDisplayName(booth.name) || (booth.number != null ? `${booth.number}번 부스` : booth.zone?.trim() || '부스');
}

/** 한 날짜(chips 순서 index)에 운영할 때의 이름. 운영하지 않거나 이름이 없으면 null. */
function openNameOnDay(booth: FestivalBooth, festival: Festival | null | undefined, entries: readonly FestivalBoothEntry[], chips: BoothDayChip[], index: number): string | null {
  const chip = chips[index];
  if (!chip) return null;
  const segment = parseBoothDayName(booth.name).find((item) => item.day === index + 1) ?? null;
  const info = festival ? boothInfoForDay([...entries], festival.id, booth.id, chip.dayId, chips) : null;
  if (info?.closed) return segment?.name ?? null;
  return (info ? boothDisplayName(info.title) : '') || segment?.name || null;
}

/**
 * 휴무 날의 이름: 그 자리를 다른 날 쓰는 부스 이름으로 「15ers 자리」. 같은 구역의 휴무 칸이 둘 이상이어도 목록 끝에 같은 이름
 * (「한마당 주점」) 두 줄이 남지 않게 한다. 다른 날(날짜 순) 중 처음 운영하는 날의 이름 → 없으면 기본 이름.
 */
function closedName(booth: FestivalBooth, festival: Festival | null | undefined, entries: readonly FestivalBoothEntry[], chips: BoothDayChip[], index: number): string {
  const other = chips.map((_, i) => i).filter((i) => i !== index).map((i) => openNameOnDay(booth, festival, entries, chips, i)).find((name) => name !== null) ?? null;
  return other ? `${other} 자리` : baseName(booth);
}

/** 그날의 이름·휴무·상세. 그날 보일 것이 없으면 null(목록에 넣지 않는다). */
function dayState(booth: FestivalBooth, festival: Festival | null | undefined, entries: readonly FestivalBoothEntry[], chips: BoothDayChip[], dayId: string):
  { closed: boolean; name: string; number: number | null; hasDetail: boolean; body: BoothBlock[] } | null {
  const index = chips.findIndex((chip) => chip.dayId === dayId);
  if (index < 0) return null;
  const segment = parseBoothDayName(booth.name).find((item) => item.day === index + 1) ?? null;
  const info = festival ? boothInfoForDay([...entries], festival.id, booth.id, dayId, chips) : null;
  const base = baseName(booth);
  if (info) {
    if (info.closed) return { closed: true, name: closedName(booth, festival, entries, chips, index), number: null, hasDetail: false, body: [] };
    return { closed: false, name: boothDisplayName(info.title) || segment?.name || base, number: segment?.number ?? booth.number ?? null, hasDetail: info.hasDetail, body: info.body };
  }
  if (!segment) return null;
  if (segment.closed) return { closed: true, name: closedName(booth, festival, entries, chips, index), number: null, hasDetail: false, body: [] };
  return { closed: false, name: segment.name ?? base, number: segment.number ?? booth.number ?? null, hasDetail: false, body: [] };
}

/** 그날 부스 줄 전부(운영 → 번호 순, 번호 없는 줄은 오버레이 순서 / 휴무는 끝). */
export function boothRowsForDay({ overlay, festival, days, entries, dayId, nodes }: BoothRowsInput): BoothRow[] {
  if (!overlay || !festival || !dayId) return [];
  const chips = boothDayChips(festival, days);
  const rows: BoothRow[] = [];
  overlay.booths.forEach((booth, order) => {
    const state = dayState(booth, festival, entries ?? [], chips, dayId);
    if (!state) return;
    const center = centerOf(booth);
    rows.push({
      id: `${booth.id}:${dayId}`, boothKey: booth.id, dayId, name: state.name, mapNumber: state.number,
      category: boothCategory(booth.category), zone: booth.zone?.trim() || null, closed: state.closed, center,
      nodeId: center ? nearestOutdoorNodeId(nodes, center) : null, color: booth.color ?? null, hasDetail: state.hasDetail, order,
    });
  });
  const rank = (row: BoothRow) => row.mapNumber ?? Number.MAX_SAFE_INTEGER;
  return rows.sort((a, b) => Number(a.closed) - Number(b.closed) || rank(a) - rank(b) || a.order - b.order);
}

/** 운영하는 줄(곳 수·칩 개수에 들어가는 줄). */
export const openRows = (rows: readonly BoothRow[]): BoothRow[] => rows.filter((row) => !row.closed);

/** 그날 운영하는 부스의 구역(처음 나온 순서). */
export function boothZones(rows: readonly BoothRow[]): string[] {
  return [...new Set(openRows(rows).map((row) => row.zone).filter((zone): zone is string => zone !== null))];
}

export const inZone = (row: BoothRow, zone: string): boolean => zone === '전체' || row.zone === zone;

/** 구역 칩 이름: 「전체 (13)」, 「한마당 (13)」. 운영하는 부스만 센다. */
export function zoneChipLabel(rows: readonly BoothRow[], zone: string): string {
  const count = openRows(rows).filter((row) => inZone(row, zone)).length;
  return `${zone === '전체' ? '전체' : boothZoneLabel(zone)} (${count})`;
}

/**
 * 분류 칩 이름: 「주점 (13)」, 「부스 (0)」. 그날 운영하는 부스만 센다.
 * 「전체」에는 수를 붙이지 않는다 — 구역 칩 「전체 (13)」과 이름이 겹치지 않게(화면 읽기·하네스에서 같은 이름 두 개).
 */
export function categoryChipLabel(rows: readonly BoothRow[], category: '전체' | StallCategory): string {
  if (category === '전체') return '전체';
  return `${boothCategoryLabel(category)} (${openRows(rows).filter((row) => row.category === category).length})`;
}

/**
 * 화면에 그리는 분류 칩: 「전체」 + 그날 운영(휴무 제외)하는 부스가 1곳 이상인 분류(BOOTH_CATEGORIES 순서).
 * 0곳인 분류 칩은 숨긴다 — 실제 데이터처럼 모든 부스가 「부스」면 「주점 (0)」 칩이 카드 배지와 다른 이름으로 보이지 않게.
 */
export function boothCategoryChips(rows: readonly BoothRow[]): ('전체' | StallCategory)[] {
  const open = openRows(rows);
  return BOOTH_CATEGORIES.filter((category) => category === '전체' || open.some((row) => row.category === category));
}

const fold = (value: string) => value.toLocaleLowerCase('ko-KR').replace(/\s+/g, '');

/** 분류·구역·검색어로 거른 줄. 검색은 이름·분류·구역(짧은 이름 포함)에서 찾는다. */
export function filterBoothRows(rows: readonly BoothRow[], { category = '전체', zone = '전체', query = '' }: { category?: '전체' | StallCategory; zone?: string; query?: string }): BoothRow[] {
  const q = fold(query);
  return rows.filter((row) => (category === '전체' || row.category === category) && inZone(row, zone)
    && (!q || [row.name, row.category, row.zone, row.zone ? boothZoneLabel(row.zone) : null, row.mapNumber != null ? `${row.mapNumber}번` : null]
      .some((value) => typeof value === 'string' && fold(value).includes(q))));
}

/** 목록·미니 지도에서 「전체 배치도」가 아닌가(분류·구역·검색어 중 하나라도 걸려 있다). */
export const isFiltered = ({ category = '전체', zone = '전체', query = '' }: { category?: string; zone?: string; query?: string }): boolean =>
  category !== '전체' || zone !== '전체' || query.trim() !== '';

/**
 * 부스 길찾기·즐겨찾기 목적지. key는 날짜와 상관없이 `booth:<booth_key>`(즐겨찾기가 날마다 갈리지 않게).
 * 검색어는 booth_key: 지점이 없으면 지도 화면이 오버레이에서 그 블록을 찾아 가장 가까운 보행 지점으로 간다(festivalNodeFor).
 */
export function boothDestination(row: Pick<BoothRow, 'boothKey' | 'name' | 'nodeId' | 'zone'>, demo = true): Destination {
  return { key: `booth:${row.boothKey}`, name: row.name, searchTerm: row.boothKey, nodeId: row.nodeId, kind: 'stall', demo, campus: 'festival',
    ...(row.zone ? { locationLabel: row.zone } : {}) };
}

/** 축제 탭 부스 상세: 날짜 칩·고른 날의 제목·운영일·본문. 지도 탭 BoothSheet와 같은 흐름. */
export interface BoothDetailModel {
  chips: BoothDayChip[];
  dayId: string | null;
  title: string;
  sub: string | null;
  closed: boolean;
  openDaysText: string;
  body: BoothBlock[];
  location: string;
  mapNumber: number | null;
}

export function boothDetailModel(
  { overlay, festival, days, entries }: Omit<BoothRowsInput, 'dayId' | 'nodes'>,
  boothKey: string,
  dayId: string | null,
): BoothDetailModel | null {
  const booth = overlay?.booths.find((item) => item.id === boothKey);
  if (!booth) return null;
  const head = boothHeader(overlay, boothKey);
  const location = head?.location ?? '지도에 표시된 자리';
  const base = baseName(booth);
  const chips = festival ? boothDayChips(festival, days) : [];
  const picked = chips.some((chip) => chip.dayId === dayId) ? dayId : chips[0]?.dayId ?? null;
  const all = entries ?? [];
  const open = chips.filter((chip) => { const state = dayState(booth, festival, all, chips, chip.dayId); return state !== null && !state.closed; }).map((chip) => chip.label);
  const state = picked ? dayState(booth, festival, all, chips, picked) : null;
  const closed = state === null || state.closed;
  return {
    chips, dayId: picked,
    title: closed ? '이날은 운영하지 않습니다' : state.name,
    // 휴무 날 sub는 목록 카드와 같은 「15ers 자리」(그날 줄이 아예 없으면 기본 이름).
    sub: closed ? state?.name ?? base : base !== state.name ? base : null,
    closed,
    openDaysText: chips.length === 0 ? '축제 일정이 아직 없습니다' : openDaysText(open, chips),
    body: state?.body ?? [],
    location,
    mapNumber: closed ? null : state.number,
  };
}

/** 블록 하나의 길찾기 지점(그날과 상관없이 같은 자리). */
export function boothNodeId(overlay: Pick<FestivalOverlay, 'booths'> | null, boothKey: string, nodes: Nodes): string | null {
  const booth = overlay?.booths.find((item) => item.id === boothKey);
  const center = booth ? centerOf(booth) : null;
  return center ? nearestOutdoorNodeId(nodes, center) : null;
}

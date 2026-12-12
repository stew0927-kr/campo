// 축제 화면의 「부스 날짜별 정보」: 축제 지도 부스 블록(오버레이 booth id)에 날짜별 제목·블로그형 상세를 붙인다.
// 표: supabase/migrations/0009_festival_booth_entries.sql. 순수 함수만(React·Supabase 없음) — test/boothEntries.test.ts.
//
// 규칙(앱 apps/app/src/features/festival/boothInfo.ts와 같다)
// - 기본값 줄(day_id = null): 모든 날에 같이 쓴다.
// - 날짜 줄: 'override'면 그날만 제목·상세를 덮어쓰고, 'closed'면 그날은 운영하지 않는다. 'same'이면 날짜 줄을 두지 않는다.

import { FESTIVAL_CAMPUS_ID } from './campusFiles.ts';

/** 지도 부스를 그린 축제 지도(campus_map_files의 campus_id, campusFiles.ts와 같은 값)와 오버레이 파일. */
export const FESTIVAL_MAP_CAMPUS_ID = FESTIVAL_CAMPUS_ID;
export const OVERLAY_PATH = 'festival-overlay.json';
export const BOOTH_TABLE = 'festival_booth_entries';
export const BOOTH_PHOTO_BUCKET = 'festival-booth-photos';
/** 상세 사진: 긴 변 1600px WebP(2 MB 아래로 줄인다). */
export const BOOTH_PHOTO = { size: 1600, quality: 0.82 } as const;
export const TITLE_MAX = 120;

export type BoothBlock =
  | { type: 'text'; text: string }
  | { type: 'image'; url: string; width?: number | null; height?: number | null; caption?: string | null };

export interface BoothEntryRow {
  id: string;
  festival_id: string;
  booth_key: string;
  day_id: string | null;
  closed: boolean;
  title: string | null;
  body: BoothBlock[];
  is_published: boolean;
}

export interface OverlayBooth { id: string; label: string; zone: string | null }

const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);

/** 축제 오버레이 파일 글에서 부스 목록(번호 → 이름 순). 읽을 수 없으면 빈 목록. */
export function boothsFromOverlayText(text: string | null | undefined): OverlayBooth[] {
  if (!text) return [];
  let data: unknown;
  try { data = JSON.parse(text); } catch { return []; }
  if (!isObject(data) || !Array.isArray(data['booths'])) return [];
  const out: OverlayBooth[] = [];
  for (const b of data['booths']) {
    if (!isObject(b) || typeof b['id'] !== 'string' || !b['id']) continue;
    const name = typeof b['name'] === 'string' && b['name'].trim() ? b['name'].trim() : null;
    const num = typeof b['number'] === 'number' ? b['number'] : null;
    const label = [num !== null ? `${num}번` : null, name].filter(Boolean).join(' ') || b['id'];
    out.push({ id: b['id'], label, zone: typeof b['zone'] === 'string' && b['zone'].trim() ? b['zone'].trim() : null });
  }
  const numOf = (b: OverlayBooth) => { const m = /^(\d+)번/.exec(b.label); return m ? Number(m[1]) : Infinity; };
  return out.sort((a, b) => numOf(a) - numOf(b) || a.label.localeCompare(b.label, 'ko') || a.id.localeCompare(b.id));
}

/** 서버 body(jsonb)를 블록 배열로. 모양이 틀린 블록은 버린다. */
export function blocksOf(value: unknown): BoothBlock[] {
  if (!Array.isArray(value)) return [];
  const out: BoothBlock[] = [];
  for (const b of value) {
    if (!isObject(b)) continue;
    if (b['type'] === 'text' && typeof b['text'] === 'string') out.push({ type: 'text', text: b['text'] });
    else if (b['type'] === 'image' && typeof b['url'] === 'string' && b['url']) {
      out.push({ type: 'image', url: b['url'], width: typeof b['width'] === 'number' ? b['width'] : null, height: typeof b['height'] === 'number' ? b['height'] : null, caption: typeof b['caption'] === 'string' ? b['caption'] : null });
    }
  }
  return out;
}

/** 저장할 블록: 빈 글 문단은 빼고 앞뒤 공백을 다듬는다. */
export function cleanBlocks(blocks: BoothBlock[]): BoothBlock[] {
  const out: BoothBlock[] = [];
  for (const b of blocks) {
    if (b.type === 'text') { const text = b.text.trim(); if (text) out.push({ type: 'text', text }); }
    else out.push({ type: 'image', url: b.url, width: b.width ?? null, height: b.height ?? null, caption: b.caption?.trim() ? b.caption.trim() : null });
  }
  return out;
}

export function moveBlock<T>(list: T[], index: number, delta: -1 | 1): T[] {
  const to = index + delta;
  if (index < 0 || index >= list.length || to < 0 || to >= list.length) return list;
  const next = [...list];
  [next[index], next[to]] = [next[to]!, next[index]!];
  return next;
}

export const removeAt = <T>(list: T[], index: number): T[] => list.filter((_, i) => i !== index);

/* ---------- 편집 상태 ↔ 서버 줄 ---------- */

export type DayMode = 'same' | 'override' | 'closed';
export interface EntryDraft { title: string; body: BoothBlock[] }
export interface BoothDraft {
  boothKey: string;
  published: boolean;
  base: EntryDraft;
  days: Record<string, { mode: DayMode } & EntryDraft>;
}

const emptyDraft = (): EntryDraft => ({ title: '', body: [] });

/** 서버 줄들 → 한 부스의 편집 상태. 날짜 줄이 없으면 'same'. */
export function draftFromRows(rows: BoothEntryRow[], boothKey: string, dayIds: string[]): BoothDraft {
  const mine = rows.filter((r) => r.booth_key === boothKey);
  const base = mine.find((r) => r.day_id === null);
  const days: BoothDraft['days'] = {};
  for (const dayId of dayIds) {
    const row = mine.find((r) => r.day_id === dayId);
    days[dayId] = row
      ? { mode: row.closed ? 'closed' : 'override', title: row.title ?? '', body: row.closed ? [] : row.body }
      : { mode: 'same', ...emptyDraft() };
  }
  return { boothKey, published: mine.length > 0 ? mine.some((r) => r.is_published) : true, base: base ? { title: base.title ?? '', body: base.body } : emptyDraft(), days };
}

export interface SavePlan {
  insert: Omit<BoothEntryRow, 'id'>[];
  update: BoothEntryRow[];
  remove: string[];
}

const hasContent = (d: EntryDraft) => d.title.trim() !== '' || cleanBlocks(d.body).length > 0;

/**
 * 편집 상태를 서버에 쓸 일로 바꾼다. 있는 줄은 id로 고치고, 없는 줄은 넣고, 필요 없어진 줄(기본값이 비었거나 'same'인 날)은 지운다.
 * 축제에 속하지 않는 날짜 줄은 손대지 않는다.
 */
export function planSave(festivalId: string, draft: BoothDraft, existing: BoothEntryRow[]): SavePlan {
  const mine = existing.filter((r) => r.festival_id === festivalId && r.booth_key === draft.boothKey);
  const plan: SavePlan = { insert: [], update: [], remove: [] };
  const put = (dayId: string | null, closed: boolean, d: EntryDraft) => {
    const row = { festival_id: festivalId, booth_key: draft.boothKey, day_id: dayId, closed, title: closed ? null : d.title.trim() || null, body: closed ? [] : cleanBlocks(d.body), is_published: draft.published };
    const old = mine.find((r) => r.day_id === dayId);
    if (old) plan.update.push({ ...row, id: old.id });
    else plan.insert.push(row);
  };
  const drop = (dayId: string | null) => { const old = mine.find((r) => r.day_id === dayId); if (old) plan.remove.push(old.id); };
  if (hasContent(draft.base)) put(null, false, draft.base); else drop(null);
  for (const [dayId, day] of Object.entries(draft.days)) {
    if (day.mode === 'closed') put(dayId, true, day);
    else if (day.mode === 'override' && hasContent(day)) put(dayId, false, day);
    else drop(dayId);
  }
  return plan;
}

/** 저장 전에 보여 줄 확인 문구. 비어 있으면 문제 없음. */
export function draftWarnings(draft: BoothDraft, dayLabels: Record<string, string>): string[] {
  const out: string[] = [];
  if (draft.base.title.length > TITLE_MAX) out.push(`기본 제목이 ${TITLE_MAX}자를 넘습니다.`);
  const days = Object.entries(draft.days);
  if (!hasContent(draft.base) && days.every(([, d]) => d.mode !== 'override' || !hasContent(d))) out.push('제목이나 상세가 없어 앱에는 부스 이름·위치만 보입니다.');
  for (const [dayId, d] of days) {
    const label = dayLabels[dayId] ?? dayId;
    if (d.mode === 'override' && !hasContent(d)) out.push(`${label}: 덮어쓸 내용이 없어 기본값을 그대로 씁니다.`);
    if (d.title.length > TITLE_MAX) out.push(`${label}: 제목이 ${TITLE_MAX}자를 넘습니다.`);
  }
  if (days.length > 0 && days.every(([, d]) => d.mode === 'closed')) out.push('모든 날을 운영하지 않음으로 두었습니다.');
  return out;
}

/** 날짜 칩 이름: 날짜 순서로 1일차·2일차… */
export function dayLabels(days: { id: string; day_date: string; sort_order?: number }[]): { id: string; label: string; date: string }[] {
  return [...days]
    .sort((a, b) => a.day_date.localeCompare(b.day_date) || (a.sort_order ?? 0) - (b.sort_order ?? 0))
    .map((d, i) => ({ id: d.id, label: `${i + 1}일차`, date: d.day_date }));
}

/** 상세 사진 저장 경로: <축제 id>/<부스 id>/<내용 지문>.webp (같은 사진은 같은 경로). */
export function boothPhotoPath(festivalId: string, boothKey: string, hash: string): string {
  return `${festivalId}/${boothKey}/${hash.slice(0, 20)}.webp`;
}

/** 부스 목록 옆에 보이는 상태: 정보 없음 / 기본값 / 날짜별 n일. */
export function boothStatus(rows: BoothEntryRow[], boothKey: string): string {
  const mine = rows.filter((r) => r.booth_key === boothKey);
  if (mine.length === 0) return '정보 없음';
  const base = mine.some((r) => r.day_id === null);
  const days = mine.filter((r) => r.day_id !== null).length;
  const pub = mine.some((r) => r.is_published) ? '' : ' · 비공개';
  return `${base ? '기본값' : '기본값 없음'}${days > 0 ? ` · 날짜별 ${days}일` : ''}${pub}`;
}

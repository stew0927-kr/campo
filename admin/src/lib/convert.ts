// Form value <-> database value. Pure functions (tested in test/convert.test.ts).
// Form inputs are always strings or booleans; the database wants null for "empty", arrays for jsonb lists,
// and timestamps with an explicit Korean time zone.

export type FieldType = 'text' | 'textarea' | 'date' | 'time' | 'datetime' | 'number' | 'boolean' | 'select' | 'lines' | 'publish' | 'option' | 'json';

/** Choices for an 'option' field, read from another table that the admin can edit (e.g. essay_tracks.label). */
export interface OptionSource {
  table: string;
  column: string;
  /** Typing a new value is allowed; it is added to the option table when the row is saved. */
  allowCustom: boolean;
}

export interface FieldDef {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  options?: readonly string[];
  hint?: string;
  /** Value for a new row. */
  initial?: string | boolean;
  /** For type 'option'. */
  optionsFrom?: OptionSource;
}

export type FormValue = string | boolean;
export type FormState = Record<string, FormValue>;
export type Row = Record<string, unknown>;

const KST = 'Asia/Seoul';

/** 을/를 by the last syllable's final consonant; 을(를) when the word does not end in Hangul. */
export function eulReul(word: string): string {
  const last = word.trim().slice(-1);
  const code = last.charCodeAt(0) - 0xac00;
  if (Number.isNaN(code) || code < 0 || code > 11171) return `${word}을(를)`;
  return `${word}${code % 28 === 0 ? '를' : '을'}`;
}

/** "2026-12-02T05:00:00+00:00" -> "2026-12-02T14:00" (Korean time, for <input type="datetime-local">). */
export function isoToKstInput(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: KST, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
}

/** "2026-12-02T14:00" (typed as Korean time) -> "2026-12-02T14:00:00+09:00". */
export const kstInputToIso = (v: string): string => `${v}:00+09:00`;

/** Database row -> form state, for every field. Missing values become the field's empty form value. */
export function rowToForm(fields: readonly FieldDef[], row: Row | null): FormState {
  const form: FormState = {};
  for (const f of fields) {
    const v = row ? row[f.key] : undefined;
    if (v === undefined || v === null) {
      form[f.key] = row === null && f.initial !== undefined ? f.initial : f.type === 'boolean' || f.type === 'publish' ? false : '';
      continue;
    }
    switch (f.type) {
      case 'boolean':
      case 'publish': form[f.key] = v === true; break;
      case 'time': form[f.key] = String(v).slice(0, 5); break;
      case 'datetime': form[f.key] = isoToKstInput(String(v)); break;
      case 'lines': form[f.key] = Array.isArray(v) ? v.map(String).join('\n') : ''; break;
      // jsonb 객체(festivals.guide): 사람이 고칠 수 있게 두 칸 들여쓰기로 보인다.
      case 'json': form[f.key] = JSON.stringify(v, null, 2); break;
      default: form[f.key] = String(v);
    }
  }
  return form;
}

export interface Converted {
  values: Row;
  /** Korean messages; empty when the form can be saved. */
  errors: string[];
}

/**
 * 'json' 칸의 글 -> JSON 객체. 객체가 아니면(배열·글자·숫자) 또는 JSON 문법이 틀리면 고칠 곳을 알려 주는 한국어 문장.
 * 축제 안내(festivals.guide)는 { … }로 감싼 객체여야 한다(0010의 festival_guide_is_object).
 */
export function parseJsonObject(text: string): Record<string, unknown> | string {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (e) {
    const where = e instanceof SyntaxError ? e.message.match(/position (\d+)/)?.[1] : undefined;
    return `JSON 형식이 올바르지 않습니다${where ? `(${Number(where) + 1}번째 글자 근처)` : ''}. 따옴표·쉼표·괄호를 확인해 주세요.`;
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return '{ }로 감싼 JSON 객체로 입력해 주세요.';
  return value as Record<string, unknown>;
}

/** Form state -> values to insert/update. Required fields are checked here. */
export function formToRow(fields: readonly FieldDef[], form: FormState): Converted {
  const values: Row = {};
  const errors: string[] = [];
  for (const f of fields) {
    const raw = form[f.key];
    if (f.type === 'boolean' || f.type === 'publish') {
      values[f.key] = raw === true;
      continue;
    }
    const s = typeof raw === 'string' ? raw.trim() : '';
    if (s === '') {
      if (f.required) errors.push(`${eulReul(f.label)} 입력해 주세요.`);
      values[f.key] = f.type === 'lines' ? [] : f.type === 'number' ? 0 : null;
      continue;
    }
    switch (f.type) {
      case 'number': {
        const n = Number(s);
        if (!Number.isInteger(n)) errors.push(`${f.label}은(는) 정수로 입력해 주세요.`);
        values[f.key] = Number.isInteger(n) ? n : 0;
        break;
      }
      case 'datetime': values[f.key] = kstInputToIso(s); break;
      case 'lines': values[f.key] = s.split('\n').map((l) => l.trim()).filter((l) => l !== ''); break;
      case 'json': {
        const parsed = parseJsonObject(s);
        if (typeof parsed === 'string') errors.push(`${f.label}: ${parsed}`);
        values[f.key] = typeof parsed === 'string' ? null : parsed;
        break;
      }
      case 'select':
        if (f.options && !f.options.includes(s)) errors.push(`${f.label}: 목록에 있는 값을 골라 주세요.`);
        values[f.key] = s;
        break;
      default: values[f.key] = s;
    }
  }
  return { values, errors };
}

/** Short text for a list cell. */
export function cellText(field: FieldDef, value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (field.type === 'time') return String(value).slice(0, 5);
  if (field.type === 'datetime') return isoToKstInput(String(value)).replace('T', ' ');
  if (field.type === 'boolean') return value === true ? '예' : '아니요';
  if (field.type === 'publish') return value === true ? '공개 중' : '숨김';
  if (field.type === 'lines') return Array.isArray(value) ? `${value.length}개` : '—';
  if (field.type === 'json') return typeof value === 'object' ? '입력됨' : '—';
  return String(value);
}

interface DbError {
  code?: string;
  message?: string;
  details?: string | null;
}

/** Supabase/Postgres error -> Korean sentence a non-developer can act on. */
export function koreanError(e: DbError | null | undefined): string {
  if (!e) return '알 수 없는 오류가 났습니다.';
  const msg = e.message ?? '';
  // Messages written in Korean by our own SQL (save_campus_map in 0006): show them as they are.
  if (e.code === 'PT409' || e.code === '22023') return msg;
  if (e.code === '42501' || /row-level security|permission denied/i.test(msg)) return '권한이 없습니다. 관리자 계정으로 로그인했는지 확인해 주세요.';
  // 관리자 웹이 서버보다 새로울 때(예: 0010의 festivals.guide 칸이 아직 없음).
  if (e.code === 'PGRST204' || e.code === '42703') return `서버 표에 아직 없는 칸입니다. supabase/migrations의 최신 마이그레이션(예: 0010_festival_guide.sql)을 SQL Editor에서 실행했는지 확인해 주세요. ${msg}`;
  if (e.code === '23514') return `입력값이 규칙에 맞지 않습니다(예: 끝나는 시각이 시작보다 빠름). ${msg}`;
  if (e.code === '23505') return '이미 같은 값이 있습니다(예: 같은 축제에 같은 날짜, 같은 이름의 계열).';
  if (e.code === '23001' || (e.code === '23503' && /still referenced|RESTRICT/i.test(msg))) return '이 값을 쓰고 있는 항목이 있어 지울 수 없습니다. 그 항목들을 먼저 다른 값으로 바꿔 주세요.';
  if (e.code === '23503') return '목록에 없는 값입니다. 목록에서 고르거나, 목록에 먼저 추가해 주세요.';
  if (e.code === '23502') return `꼭 필요한 칸이 비어 있습니다. ${msg}`;
  if (e.code === '22007' || e.code === '22008' || e.code === '22P02') return '날짜·시간·숫자 형식이 올바르지 않습니다.';
  if (/Invalid login credentials/i.test(msg)) return '이메일 또는 비밀번호가 틀렸습니다.';
  if (/Failed to fetch|NetworkError|fetch failed/i.test(msg)) return '서버에 연결하지 못했습니다. 인터넷 연결과 .env.local의 주소를 확인해 주세요.';
  return msg || '알 수 없는 오류가 났습니다.';
}

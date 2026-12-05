// 축제 안내(festivals.guide, 0010) 칸: JSON 객체를 글로 고치고, 틀리면 저장하지 않는다.
import { describe, expect, it } from 'vitest';
import { cellText, formToRow, koreanError, parseJsonObject, rowToForm } from '../src/lib/convert.ts';
import { festivals } from '../src/tables.ts';

const GUIDE = { notices: [{ id: 'bus', tone: 'traffic', title: '17시 이후 버스 회차 지점 변경', dayIds: [] }], prohibitedItems: ['유리병'] };
const ROW = { name: '2026 애국한양응원제 : 오름', starts_on: '2026-10-01', ends_on: '2026-10-02', summary: null, guide: GUIDE, is_published: true };

describe('축제 화면의 축제 안내(JSON) 칸', () => {
  it('축제 칸 목록에 있고 소개 다음, 공개 앞에 온다', () => {
    const keys = festivals.fields.map((f) => f.key);
    expect(keys).toEqual(['name', 'starts_on', 'ends_on', 'summary', 'guide', 'is_published']);
    expect(festivals.fields.find((f) => f.key === 'guide')?.type).toBe('json');
  });
  it('저장된 안내는 두 칸 들여쓴 JSON으로 보이고, 그대로 저장하면 같은 객체', () => {
    const form = rowToForm(festivals.fields, ROW);
    expect(form['guide']).toBe(JSON.stringify(GUIDE, null, 2));
    const back = formToRow(festivals.fields, form);
    expect(back.errors).toEqual([]);
    expect(back.values['guide']).toEqual(GUIDE);
  });
  it('비우면 null(앱은 지금처럼 보인다), 새 축제도 빈 칸에서 시작', () => {
    expect(rowToForm(festivals.fields, null)['guide']).toBe('');
    const back = formToRow(festivals.fields, { ...rowToForm(festivals.fields, ROW), guide: '   ' });
    expect(back.errors).toEqual([]);
    expect(back.values['guide']).toBeNull();
  });
  it('JSON 문법이 틀리거나 객체가 아니면 저장하지 않고 고칠 곳을 한국어로 알린다', () => {
    const broken = formToRow(festivals.fields, { ...rowToForm(festivals.fields, ROW), guide: '{ "notices": [ }' });
    expect(broken.errors).toHaveLength(1);
    expect(broken.errors[0]).toMatch(/^축제 안내\(JSON\): JSON 형식이 올바르지 않습니다/);
    expect(parseJsonObject('[1, 2]')).toBe('{ }로 감싼 JSON 객체로 입력해 주세요.');
    expect(parseJsonObject('"글"')).toBe('{ }로 감싼 JSON 객체로 입력해 주세요.');
    expect(parseJsonObject('null')).toBe('{ }로 감싼 JSON 객체로 입력해 주세요.');
    expect(parseJsonObject('{"a": 1}')).toEqual({ a: 1 });
  });
  it('목록 칸에는 입력 여부만', () => {
    const field = festivals.fields.find((f) => f.key === 'guide')!;
    expect(cellText(field, GUIDE)).toBe('입력됨');
    expect(cellText(field, null)).toBe('—');
  });
  it('서버에 0010이 없을 때의 오류(PGRST204·42703)는 마이그레이션을 실행하라고 알린다', () => {
    expect(koreanError({ code: 'PGRST204', message: "Could not find the 'guide' column of 'festivals' in the schema cache" })).toMatch(/0010_festival_guide\.sql/);
    expect(koreanError({ code: '42703', message: 'column "guide" does not exist' })).toMatch(/최신 마이그레이션/);
  });
});

// 축제 안내(festivals.guide, 0010): 서버 칸 이름·형식이 앱의 Festival.guide와 맞고,
// 예시 SQL(festival_guide_orum.sql)의 안내가 앱 예시 데이터의 오름 공식 안내와 같다(날짜 id만 서버 것으로 바뀜).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEMO_CONTENT } from '../src/features/content/mock.ts';
import { festivalGuide } from '../src/features/festival/guide.ts';

const root = new URL('../../../', import.meta.url);
const MIGRATION = readFileSync(new URL('supabase/migrations/0010_festival_guide.sql', root), 'utf8');
const EXAMPLE = readFileSync(new URL('supabase/examples/festival_guide_orum.sql', root), 'utf8');
const ORUM = DEMO_CONTENT.festivals[0]!;

describe('0010 festivals.guide', () => {
  it('jsonb 객체 칸(guide)을 더하고, 객체가 아니면 받지 않는다', () => {
    expect(MIGRATION).toContain('alter table public.festivals add column if not exists guide jsonb;');
    expect(MIGRATION).toContain("check (guide is null or jsonb_typeof(guide) = 'object')");
  });
});

describe('예시 SQL의 오름 안내', () => {
  const body = EXAMPLE.split('$campo_guide$')[1]!;
  it('앱 예시 데이터의 안내와 같고, 날짜 id 자리만 비워 둔다', () => {
    expect(body).toContain('"__DAY1__"');
    expect(body).not.toContain('orum-day');
    const restored = JSON.parse(body.replaceAll('"__DAY1__"', '"orum-day-1"').replaceAll('"__DAY2__"', '"orum-day-2"'));
    expect(restored).toEqual(ORUM.guide);
  });
  it('서버 날짜 id로 바꾼 안내도 앱이 버리는 부분 없이 읽는다(공지는 그 축제의 날짜에 보인다)', () => {
    const server = JSON.parse(body.replaceAll('"__DAY1__"', '"day-uuid-1"').replaceAll('"__DAY2__"', '"day-uuid-2"'));
    const demo = festivalGuide(ORUM);
    const read = festivalGuide({ guide: server });
    expect(read.notices).toHaveLength(demo.notices.length);
    expect(read.notices[0]!.dayIds).toEqual(['day-uuid-1', 'day-uuid-2']);
    expect({ ...read, notices: [] }).toEqual({ ...demo, notices: [] });
  });
});

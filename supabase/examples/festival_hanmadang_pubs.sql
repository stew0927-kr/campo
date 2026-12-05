-- 예시: 축제 지도 부스 「한마당 주점」 13칸의 날짜별 이름·번호(festival_booth_entries)
--
-- 마이그레이션이 아니다. 0009_festival_booth_entries.sql을 실행한 뒤, 지도(축제 오버레이)의 한마당 주점 블록을
-- 눌렀을 때 1일차·2일차 이름이 제대로 바뀌는지 확인하려고 SQL Editor에서 손으로 한 번 실행한다.
-- 여러 번 실행해도 같은 결과다(같은 줄을 덮어쓴다).
--
-- 블록 자체는 data/campuses/hanyang-seoul-festival/festival-overlay.json에 있다:
--   booth-hanmadang-a1..a3  한마당 잔디광장 동쪽 길의 비스듬한 줄
--   booth-hanmadang-b1      그 줄 옆 한 칸
--   booth-hanmadang-c1..c5  우체국 앞 광장의 두 줄
--   booth-hanmadang-d1      광장 동쪽 한 칸
--   booth-hanmadang-e1..e3  학생복지관 서쪽 길의 한 줄
-- 같은 천막 자리를 날마다 다른 팀이 쓰므로, 블록 이름은 「한마당 주점」 하나로 두고
-- 날짜별 이름·번호는 이 표의 day_id 줄로 넣는다(앱 부스 시트의 1일차·2일차 칩).
--
-- 출처: hyu_festival 인스타그램 「한마당 주점」 배치표 DAY 1(2026-10-01)·DAY 2(2026-10-02).
--       1일차 13팀, 2일차 11팀. 2일차에 쓰지 않는 두 자리(d1·e3)는 closed 줄로 남긴다.
--
-- 하는 일
-- 1. 축제를 고른다: 이름에 「애국한양응원제」 또는 「오름」이 있는 공개 축제 → 2026-10-01~10-02 공개 축제
--    → 둘 다 없으면 2026-10-01~10-02 「예시 축제(한마당 주점 확인용)」를 만든다.
-- 2. 1일차·2일차 날짜를 고른다(없으면 첫째 날·둘째 날).
-- 3. 부스·날짜마다 한 줄: 제목은 안내 이미지의 팀 이름만 넣는다(「번호. 」는 붙이지 않는다 — 번호가 날짜마다 달라
--    지도 라벨·부스 시트에서 혼란스럽다. 각 줄 옆 주석의 번호는 배치표의 번호다). 상세(body)는 넣지 않는다(지어내지 않는다).
--
-- 이 파일의 예전 판(제목이 「12. HVC 주점」처럼 번호로 시작)을 이미 실행했다면 festival_booth_titles_strip_numbers.sql로
-- 번호만 떼거나, 이 파일을 한 번 더 실행한다(같은 줄을 덮어쓴다).
--
-- 되돌리기(이 파일이 넣은 줄 지우기):
--   delete from public.festival_booth_entries where booth_key like 'booth-hanmadang-%';
--   delete from public.festivals where id = '00000000-0000-4000-8000-000000000902';  -- 이 파일이 만든 예시 축제만

do $$
declare
  v_festival uuid;
  v_day1 uuid;
  v_day2 uuid;
begin
  select f.id into v_festival
  from public.festivals f
  where f.is_published and (f.name like '%애국한양응원제%' or f.name like '%오름%')
  order by (current_date between f.starts_on and f.ends_on) desc, f.starts_on
  limit 1;

  if v_festival is null then
    select f.id into v_festival
    from public.festivals f
    where f.is_published and f.starts_on = date '2026-10-01' and f.ends_on = date '2026-10-02'
    limit 1;
  end if;

  if v_festival is null then
    v_festival := '00000000-0000-4000-8000-000000000902';
    insert into public.festivals (id, name, starts_on, ends_on, summary, is_published)
    values (v_festival, '예시 축제(한마당 주점 확인용)', date '2026-10-01', date '2026-10-02',
            '한마당 주점 부스의 날짜별 이름을 확인하는 예시 축제입니다. 확인이 끝나면 지워 주세요.', true)
    on conflict (id) do nothing;
    insert into public.festival_days (id, festival_id, day_date, opens_at, closes_at, sort_order)
    values
      ('00000000-0000-4000-8000-000000000921', v_festival, date '2026-10-01', '10:00', '20:00', 1),
      ('00000000-0000-4000-8000-000000000922', v_festival, date '2026-10-02', '10:00', '20:00', 2)
    on conflict (id) do nothing;
  end if;

  select d.id into v_day1 from public.festival_days d
  where d.festival_id = v_festival and d.day_date = date '2026-10-01' limit 1;
  if v_day1 is null then
    select d.id into v_day1 from public.festival_days d
    where d.festival_id = v_festival order by d.day_date, d.sort_order offset 0 limit 1;
  end if;

  select d.id into v_day2 from public.festival_days d
  where d.festival_id = v_festival and d.day_date = date '2026-10-02' limit 1;
  if v_day2 is null then
    select d.id into v_day2 from public.festival_days d
    where d.festival_id = v_festival order by d.day_date, d.sort_order offset 1 limit 1;
  end if;

  -- 1일차(2026-10-01): 13팀
  insert into public.festival_booth_entries (festival_id, booth_key, day_id, closed, title, body, is_published)
  select v_festival, s.booth_key, v_day1, false, s.title, '[]'::jsonb, true
  from (values
    ('booth-hanmadang-b1', '오렌지볼'),  -- 배치표 1번
    ('booth-hanmadang-c1', '하나클랑'),  -- 배치표 2번
    ('booth-hanmadang-c2', '한배짱'),  -- 배치표 3번
    ('booth-hanmadang-c3', '그리아미'),  -- 배치표 4번
    ('booth-hanmadang-c4', 'RUNNERS'' HY'),  -- 배치표 5번
    ('booth-hanmadang-c5', 'TIME'),  -- 배치표 6번
    ('booth-hanmadang-d1', '15ers'),  -- 배치표 7번
    ('booth-hanmadang-e1', '애국한양풍물패연합'),  -- 배치표 8번
    ('booth-hanmadang-e2', 'SHOWDOWN'),  -- 배치표 9번
    ('booth-hanmadang-e3', 'Magic-i'),  -- 배치표 10번
    ('booth-hanmadang-a1', '20학번이즈백'),  -- 배치표 11번
    ('booth-hanmadang-a2', 'HVC 주점'),  -- 배치표 12번
    ('booth-hanmadang-a3', '시끄러운 밤')  -- 배치표 13번
  ) as s(booth_key, title)
  where v_day1 is not null
  on conflict (festival_id, booth_key, coalesce(day_id, '00000000-0000-0000-0000-000000000000'::uuid))
  do update set closed = excluded.closed, title = excluded.title, body = excluded.body, is_published = excluded.is_published;

  -- 2일차(2026-10-02): 11팀
  insert into public.festival_booth_entries (festival_id, booth_key, day_id, closed, title, body, is_published)
  select v_festival, s.booth_key, v_day2, false, s.title, '[]'::jsonb, true
  from (values
    ('booth-hanmadang-b1', 'TIME'),  -- 배치표 1번
    ('booth-hanmadang-c1', 'Magic-i'),  -- 배치표 2번
    ('booth-hanmadang-c2', '애국한양풍물패연합'),  -- 배치표 3번
    ('booth-hanmadang-c3', '불교학생회'),  -- 배치표 4번
    ('booth-hanmadang-c4', '15ers'),  -- 배치표 5번
    ('booth-hanmadang-c5', '하나클랑'),  -- 배치표 6번
    ('booth-hanmadang-e1', '그리아미'),  -- 배치표 7번
    ('booth-hanmadang-e2', '한토막'),  -- 배치표 8번
    ('booth-hanmadang-a1', '20학번이즈백'),  -- 배치표 9번
    ('booth-hanmadang-a2', 'HVC 주점'),  -- 배치표 10번
    ('booth-hanmadang-a3', '시끄러운 밤')  -- 배치표 11번
  ) as s(booth_key, title)
  where v_day2 is not null
  on conflict (festival_id, booth_key, coalesce(day_id, '00000000-0000-0000-0000-000000000000'::uuid))
  do update set closed = excluded.closed, title = excluded.title, body = excluded.body, is_published = excluded.is_published;

  -- 2일차에 쓰지 않는 두 자리(1일차 7번·10번). 부스 시트가 「이날은 운영하지 않습니다」로 안내한다.
  insert into public.festival_booth_entries (festival_id, booth_key, day_id, closed, title, body, is_published)
  select v_festival, s.booth_key, v_day2, true, null, '[]'::jsonb, true
  from (values ('booth-hanmadang-d1'), ('booth-hanmadang-e3')) as s(booth_key)
  where v_day2 is not null
  on conflict (festival_id, booth_key, coalesce(day_id, '00000000-0000-0000-0000-000000000000'::uuid))
  do update set closed = excluded.closed, title = excluded.title, body = excluded.body, is_published = excluded.is_published;

  raise notice '한마당 주점: 축제 %, 1일차 %, 2일차 % (1일차 13줄, 2일차 11줄 + 쉬는 자리 2줄)',
    v_festival, coalesce(v_day1::text, '없음'), coalesce(v_day2::text, '없음');
end $$;

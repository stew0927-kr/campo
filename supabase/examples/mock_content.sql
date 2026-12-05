-- 캠포 모의(시연용) 콘텐츠 v2: 조원이 넣은 정보를 먼저 두고, 빈 곳만 채운다.
-- Supabase SQL Editor에 통째로 붙여 넣고 Run. 여러 번 실행해도 결과가 같다. 끝에 "무엇을 했는지" 표가 나온다.
--
-- 조원 정보 = 아래 둘을 뺀 모든 줄
--   (가) 처음 넣은 시연용 데이터(0003) 중 손대지 않은 줄: 이름이 「시연용 …」 그대로인 줄
--   (나) 이 파일이 넣는 모의 데이터(id가 ffffffff-ffff-4fff-9fff-… / 예전 파일의 00000000-0000-4000-9000-…)
-- 조원 줄은 지우거나 숨기거나 덮어쓰지 않는다. 비어 있는(null) 지점 id만, 건물·호수가 지도와 정확히 맞을 때 채운다.
--
-- 종류별 규칙
--   논술·학교행사: 조원 줄이 하나라도 있으면 모의 줄을 넣지 않고, 조원 줄의 빈 지점 id만 채운다.
--                  하나도 없으면 실제 지도 강의실로 배정한 모의 줄을 넣는다.
--   축제: 조원 축제가 하나라도 있으면(예시 SQL로 만든 축제 포함) 아무것도 넣지 않고, 전에 넣었던 모의 축제는 지운다.
--         없을 때만 모의 축제(12/17~18)를 넣는다. 나중에 조원이 축제를 넣으면 이 파일을 다시 실행해 모의 축제를 지운다
--         (앱 축제 탭은 날짜로 축제를 고르므로, 앞으로의 날짜인 모의 축제가 조원의 지난 축제보다 먼저 보일 수 있다).
--         부스 상세(지도 부스 블록)는 넣지 않는다.
--   시연용 데이터(가)는 숨긴다(지우지 않음). 공개된 「시연용 축제」가 조원 축제 대신 축제 탭에 보이지 않게 하기 위해서다.
--   예전 모의 파일을 이미 실행했다면: 그 파일이 넣은 줄은 지우고, 그 파일이 숨긴 조원 줄(손댄 시연용 줄, 예시 축제)은 다시 공개한다.
--
-- 되돌리기(이 파일이 넣은 모의 줄만 지우기. 조원 줄과 채운 지점 id는 그대로):
--   delete from public.essay_sessions where id::text like 'ffffffff-ffff-4fff-9fff-%';
--   delete from public.school_events  where id::text like 'ffffffff-ffff-4fff-9fff-%';
--   delete from public.festivals      where id::text like 'ffffffff-ffff-4fff-9fff-%';  -- 날짜·부스·공연도 같이 지워짐

drop table if exists pg_temp.campo_log;
create temp table campo_log (step serial, 종류 text, 결과 text);

-- 실제 지도(main의 data/campuses/hanyang-seoul)에 있는 강의실 문·출입구 지점
drop table if exists pg_temp.campo_rooms;
create temp table campo_rooms (building text, room text, node text);
insert into campo_rooms values
  ('공업센터','301','n_OSMw187181242_3_door_crkodz'), ('공업센터','302','n_OSMw187181242_3_door_vyaxcw'),
  ('공업센터','303','n_OSMw187181242_3_door_08oajg'), ('공업센터','304','n_OSMw187181242_3_door_a8all2'),
  ('공업센터','306','n_OSMw187181242_3_door_h9nwfc'), ('공업센터','307','n_OSMw187181242_3_door_c3gfe6'),
  ('공업센터','310','n_OSMw187181242_3_door_h849xl'), ('공업센터','311','n_OSMw187181242_3_door_vcnt8b'),
  ('공업센터','314','n_OSMw187181242_3_door_mahsg1'), ('공업센터','315','n_OSMw187181242_3_door_14rhp0'),
  ('제2공학관','202','n_OSMw187181264_2_door_ta4e2d'), ('제2공학관','203','n_OSMw187181264_2_door_ycy7xb'),
  ('제2공학관','204','n_OSMw187181264_2_door_4y9nsz'), ('제2공학관','205','n_OSMw187181264_2_door_d4jbip'),
  ('제2공학관','206','n_OSMw187181264_2_door_mx5fw6'), ('제2공학관','207','n_OSMw187181264_2_door_967bp2'),
  ('제2공학관','208','n_OSMw187181264_2_door_g42ifp'), ('제2공학관','209','n_OSMw187181264_2_door_i2e0c8'),
  ('제2공학관','210','n_OSMw187181264_2_door_o35laj'),
  ('제2공학관','301','n_OSMw187181264_3_door_o49e7s'), ('제2공학관','302','n_OSMw187181264_3_door_yvub26'),
  ('제2공학관','303','n_OSMw187181264_3_door_49puwn'), ('제2공학관','304','n_OSMw187181264_3_door_ycwszm'),
  ('제2공학관','305','n_OSMw187181264_3_door_ujhs8g'), ('제2공학관','306','n_OSMw187181264_3_door_9q9o37'),
  ('제2공학관','307','n_OSMw187181264_3_door_edkv5p'), ('제2공학관','308','n_OSMw187181264_3_door_cl9dyb'),
  ('제2공학관','309','n_OSMw187181264_3_door_uklk8e'), ('제2공학관','310','n_OSMw187181264_3_door_d2f3yc'),
  ('제2공학관','311','n_OSMw187181264_3_door_5c1rt8'), ('제2공학관','312','n_OSMw187181264_3_door_tf73ix'),
  ('제2공학관','313','n_OSMw187181264_3_door_nwfxj9'),
  ('제1공학관','401','n_OSMw187181237_4_door_jtr5zo'), ('제1공학관','402','n_OSMw187181237_4_door_m8x1gs'),
  ('제1공학관','403','n_OSMw187181237_4_door_65ic4n'), ('제1공학관','404','n_OSMw187181237_4_door_5yyyn0'),
  ('제1공학관','405','n_OSMw187181237_4_door_tnrfw8'), ('제1공학관','406','n_OSMw187181237_4_door_a8q6r8'),
  ('제1공학관','407','n_OSMw187181237_4_door_o4829s'), ('제1공학관','408','n_OSMw187181237_4_door_5w20t1'),
  ('제1공학관','409','n_OSMw187181237_4_door_riogjy');
drop table if exists pg_temp.campo_entrances;
create temp table campo_entrances (building text, node text);
insert into campo_entrances values
  ('공업센터','n_OSMw187181242_1_entrance_tj3pjj'),
  ('제2공학관','n_OSMw187181264_1_entrance_nccmvf'),
  ('제1공학관','n_OSMw187181237_1_entrance_6uq9lg');

begin;

insert into public.essay_tracks (label, sort_order) values
  ('상경계열', 1), ('인문계열(오후1)', 2), ('인문계열(오후2)', 3), ('자연계열', 4)
on conflict (label) do nothing;

do $$
declare
  seed constant text := '00000000-0000-4000-8000-%';
  old_mock constant text := '00000000-0000-4000-9000-%';
  mock constant text := 'ffffffff-ffff-4fff-9fff-%';
  seed_fest constant uuid := '00000000-0000-4000-8000-000000000201';
  fest uuid := 'ffffffff-ffff-4fff-9fff-000000000401';
  day1 uuid := 'ffffffff-ffff-4fff-9fff-000000000411';
  day2 uuid := 'ffffffff-ffff-4fff-9fff-000000000412';
  n int;
  old_ran boolean;
  seed_fest_untouched boolean;
  mate_essays int; mate_events int; mate_fests int;
  names text;
begin
  -- 0. 시연용 축제(0003)가 손대지 않은 그대로인지: 이름이 그대로이고 0003이 넣은 날짜·부스·공연만 있다
  select exists (select 1 from public.festivals where id = seed_fest and name = '시연용 축제')
     and not exists (select 1 from public.festival_days where festival_id = seed_fest and id::text not like seed)
     and not exists (select 1 from public.festival_stalls s join public.festival_days d on d.id = s.day_id
                     where d.festival_id = seed_fest and s.id::text not like seed)
     and not exists (select 1 from public.festival_performances p join public.festival_days d on d.id = p.day_id
                     where d.festival_id = seed_fest and p.id::text not like seed)
    into seed_fest_untouched;

  -- 1. 예전 모의 파일을 실행했었다면: 그 파일이 숨긴 조원 줄을 다시 공개하고, 그 파일이 넣은 줄을 지운다
  select exists (select 1 from public.essay_sessions where id::text like old_mock)
      or exists (select 1 from public.school_events where id::text like old_mock)
      or exists (select 1 from public.festivals where id::text like old_mock)
    into old_ran;
  if old_ran then
    update public.essay_sessions set is_published = true
      where id::text like seed and not is_published
        and not (room_label like '시연용 고사장%' and building_code is null and destination_node_id is null);
    get diagnostics n = row_count;
    if n > 0 then insert into campo_log (종류, 결과) values ('논술', '예전 모의 파일이 숨긴 조원 수정 줄 ' || n || '건 다시 공개'); end if;
    update public.school_events set is_published = true
      where id::text like seed and id <> '00000000-0000-4000-8000-000000000304' and not is_published
        and not (title like '시연용%' and node_id is null);
    get diagnostics n = row_count;
    if n > 0 then insert into campo_log (종류, 결과) values ('학교행사', '예전 모의 파일이 숨긴 조원 수정 줄 ' || n || '건 다시 공개'); end if;
    update public.festivals set is_published = true
      where not is_published and (id = '00000000-0000-4000-8000-000000000901' or (id = seed_fest and not seed_fest_untouched));
    get diagnostics n = row_count;
    if n > 0 then insert into campo_log (종류, 결과) values ('축제', '예전 모의 파일이 숨긴 조원 축제 ' || n || '개 다시 공개'); end if;
    delete from public.essay_sessions where id::text like old_mock;
    delete from public.school_events  where id::text like old_mock;
    delete from public.festivals      where id::text like old_mock;
    insert into campo_log (종류, 결과) values ('정리', '예전 모의 파일이 넣은 줄 삭제');
  end if;

  -- 2. 손대지 않은 시연용 데이터는 숨긴다
  update public.essay_sessions set is_published = false
    where id::text like seed and is_published and room_label like '시연용 고사장%' and building_code is null and destination_node_id is null;
  get diagnostics n = row_count;
  if n > 0 then insert into campo_log (종류, 결과) values ('논술', '시연용 줄 ' || n || '건 숨김'); end if;
  update public.school_events set is_published = false
    where id::text like seed and is_published and title like '시연용%' and node_id is null;
  get diagnostics n = row_count;
  if n > 0 then insert into campo_log (종류, 결과) values ('학교행사', '시연용 줄 ' || n || '건 숨김'); end if;
  if seed_fest_untouched then
    update public.festivals set is_published = false where id = seed_fest and is_published;
    get diagnostics n = row_count;
    if n > 0 then insert into campo_log (종류, 결과) values ('축제', '「시연용 축제」 숨김(축제 탭에 조원 축제가 보이도록)'); end if;
  end if;

  -- 3. 논술
  select count(*) into mate_essays from public.essay_sessions
    where id::text not like mock and not (id::text like seed and room_label like '시연용 고사장%' and building_code is null and destination_node_id is null);
  if mate_essays > 0 then
    insert into campo_log (종류, 결과) values ('논술', '조원 줄 ' || mate_essays || '건이 있어 모의 줄을 넣지 않음');
    update public.essay_sessions e set destination_node_id = r.node
      from campo_rooms r
      where e.destination_node_id is null and e.id::text not like mock
        and btrim(e.building_code) = r.building and substring(e.room_label from '([0-9]{3})') = r.room;
    get diagnostics n = row_count;
    insert into campo_log (종류, 결과) values ('논술', '조원 줄의 빈 「고사장 지점 id」 ' || n || '건 채움(건물·호수가 지도와 맞는 줄만)');
    update public.essay_sessions e set check_in_node_id = x.node
      from campo_entrances x
      where e.check_in_node_id is null and e.id::text not like mock and btrim(e.building_code) = x.building;
    get diagnostics n = row_count;
    insert into campo_log (종류, 결과) values ('논술', '조원 줄의 빈 「입실 확인 지점 id」 ' || n || '건 채움(건물 1층 출입구)');
  else
    insert into public.essay_sessions
      (id, season_label, track_label, exam_date, starts_at, ends_at, check_in_by, building_code, room_label,
       destination_node_id, check_in_node_id, items, notices, is_published, sort_order)
    values
      ('ffffffff-ffff-4fff-9fff-000000000101', '2027학년도(모의)', '자연계열', '2026-12-12', '09:30', '11:10', '09:00',
       '제2공학관', '301호', 'n_OSMw187181264_3_door_o49e7s', 'n_OSMw187181264_1_entrance_nccmvf',
       '["수험표", "신분증", "검은색 볼펜", "수정테이프", "아날로그 손목시계"]',
       '["입실 마감(09:00) 이후에는 입실할 수 없습니다.", "휴대전화 등 전자기기는 시험 시작 전에 전원을 끄고 제출합니다.", "수험번호 끝자리 1~5번은 301호입니다.", "모의 배정입니다. 실제 고사장은 입학처 공지를 확인하세요."]',
       true, 1),
      ('ffffffff-ffff-4fff-9fff-000000000102', '2027학년도(모의)', '자연계열', '2026-12-12', '09:30', '11:10', '09:00',
       '제2공학관', '302호', 'n_OSMw187181264_3_door_yvub26', 'n_OSMw187181264_1_entrance_nccmvf',
       '["수험표", "신분증", "검은색 볼펜", "수정테이프", "아날로그 손목시계"]',
       '["입실 마감(09:00) 이후에는 입실할 수 없습니다.", "휴대전화 등 전자기기는 시험 시작 전에 전원을 끄고 제출합니다.", "수험번호 끝자리 6~0번은 302호입니다.", "모의 배정입니다. 실제 고사장은 입학처 공지를 확인하세요."]',
       true, 2),
      ('ffffffff-ffff-4fff-9fff-000000000103', '2027학년도(모의)', '상경계열', '2026-12-12', '14:00', '15:40', '13:30',
       '공업센터', '303호', 'n_OSMw187181242_3_door_08oajg', 'n_OSMw187181242_1_entrance_tj3pjj',
       '["수험표", "신분증", "검은색 볼펜", "수정테이프", "아날로그 손목시계"]',
       '["입실 마감(13:30) 이후에는 입실할 수 없습니다.", "답안지는 검은색 볼펜으로만 작성합니다.", "모의 배정입니다. 실제 고사장은 입학처 공지를 확인하세요."]',
       true, 3),
      ('ffffffff-ffff-4fff-9fff-000000000104', '2027학년도(모의)', '인문계열(오후1)', '2026-12-13', '13:30', '15:00', '13:00',
       '제1공학관', '401호', 'n_OSMw187181237_4_door_jtr5zo', 'n_OSMw187181237_1_entrance_6uq9lg',
       '["수험표", "신분증", "검은색 볼펜", "수정테이프", "아날로그 손목시계"]',
       '["입실 마감(13:00) 이후에는 입실할 수 없습니다.", "제1공학관 엘리베이터는 혼잡하니 계단 이용을 권장합니다.", "모의 배정입니다. 실제 고사장은 입학처 공지를 확인하세요."]',
       true, 4),
      ('ffffffff-ffff-4fff-9fff-000000000105', '2027학년도(모의)', '인문계열(오후2)', '2026-12-13', '17:00', '18:30', '16:30',
       '제1공학관', '402호', 'n_OSMw187181237_4_door_m8x1gs', 'n_OSMw187181237_1_entrance_6uq9lg',
       '["수험표", "신분증", "검은색 볼펜", "수정테이프", "아날로그 손목시계"]',
       '["입실 마감(16:30) 이후에는 입실할 수 없습니다.", "오후1 시험이 끝나는 15:00 전후로 건물이 붐빕니다.", "모의 배정입니다. 실제 고사장은 입학처 공지를 확인하세요."]',
       true, 5)
    on conflict (id) do update set
      season_label = excluded.season_label, track_label = excluded.track_label, exam_date = excluded.exam_date,
      starts_at = excluded.starts_at, ends_at = excluded.ends_at, check_in_by = excluded.check_in_by,
      building_code = excluded.building_code, room_label = excluded.room_label,
      destination_node_id = excluded.destination_node_id, check_in_node_id = excluded.check_in_node_id,
      items = excluded.items, notices = excluded.notices, is_published = excluded.is_published, sort_order = excluded.sort_order;
    insert into campo_log (종류, 결과) values ('논술', '조원 줄이 없어 모의 5건 넣음(제2공학관 301·302, 공업센터 303, 제1공학관 401·402)');
  end if;

  -- 4. 학교행사
  select count(*) into mate_events from public.school_events
    where id::text not like mock
      and not (id::text like seed and node_id is null and (title like '시연용%' or id = '00000000-0000-4000-8000-000000000304'));
  if mate_events > 0 then
    insert into campo_log (종류, 결과) values ('학교행사', '조원 줄 ' || mate_events || '건이 있어 모의 줄을 넣지 않음');
    update public.school_events e set node_id = r.node
      from campo_rooms r
      where e.node_id is null and e.id::text not like mock
        and btrim(e.building_code) = r.building and substring(e.place_label from '([0-9]{3})') = r.room;
    get diagnostics n = row_count;
    insert into campo_log (종류, 결과) values ('학교행사', '조원 줄의 빈 「장소 지점 id」 ' || n || '건 채움(건물·호수가 지도와 맞는 줄만)');
  else
    insert into public.school_events
      (id, title, category, starts_at, ends_at, all_day, place_label, building_code, node_id, host, summary, link_url, is_published, pinned)
    values
      ('ffffffff-ffff-4fff-9fff-000000000301', '2027학년도 논술고사 수험생 사전 안내(모의)', '설명회',
       '2026-12-10 16:00+09', '2026-12-10 17:00+09', false, '제2공학관 301호 강의실', '제2공학관', 'n_OSMw187181264_3_door_o49e7s',
       '입학처', '논술고사 당일 입실 절차와 고사장 찾아가는 길을 안내합니다. 모의(시연용) 일정입니다.', null, true, true),
      ('ffffffff-ffff-4fff-9fff-000000000302', '공학 특강: 실내 길찾기는 어떻게 만들까(모의)', '강연',
       '2026-12-11 15:00+09', '2026-12-11 16:30+09', false, '공업센터 303호 강의실', '공업센터', 'n_OSMw187181242_3_door_08oajg',
       '공과대학', '건물 안 지도 데이터와 길찾기 원리를 소개하는 특강입니다. 모의(시연용) 일정입니다.', null, true, false),
      ('ffffffff-ffff-4fff-9fff-000000000303', '기말고사 기간 열람실 연장 운영(모의)', '공지',
       '2026-12-14 00:00+09', '2026-12-19 23:59+09', true, '백남학술정보관', '백남학술정보관', null,
       '백남학술정보관', '기말고사 기간에 열람실을 24시간 운영합니다. 모의(시연용) 공지입니다.', null, true, false),
      ('ffffffff-ffff-4fff-9fff-000000000304', '캡스톤디자인 성과 전시회(모의)', '행사',
       '2026-12-16 10:00+09', '2026-12-16 17:00+09', false, '제1공학관 406호', '제1공학관', 'n_OSMw187181237_4_door_a8q6r8',
       '공과대학', '학부 캡스톤디자인 작품을 전시합니다. 모의(시연용) 일정입니다.', null, true, false)
    on conflict (id) do update set
      title = excluded.title, category = excluded.category, starts_at = excluded.starts_at, ends_at = excluded.ends_at,
      all_day = excluded.all_day, place_label = excluded.place_label, building_code = excluded.building_code,
      node_id = excluded.node_id, host = excluded.host, summary = excluded.summary, link_url = excluded.link_url,
      is_published = excluded.is_published, pinned = excluded.pinned;
    insert into campo_log (종류, 결과) values ('학교행사', '조원 줄이 없어 모의 4건 넣음');
  end if;

  -- 5. 축제
  select count(*), string_agg(name || case when is_published then '' else '(숨김)' end, ', ' order by id)
    into mate_fests, names
    from public.festivals
    where id::text not like mock and not (id = seed_fest and seed_fest_untouched);
  if mate_fests > 0 then
    delete from public.festivals where id::text like mock;
    get diagnostics n = row_count;
    insert into campo_log (종류, 결과) values ('축제', '조원 축제가 있어 모의 축제를 넣지 않음: ' || names
      || case when n > 0 then ' (전에 넣었던 모의 축제는 지움)' else '' end);
  else
    insert into public.festivals (id, name, starts_on, ends_on, summary, is_published) values
      (fest, '2026 한양 겨울 축제(모의)', '2026-12-17', '2026-12-18',
       '노천극장 무대 공연과 학과 주점·체험 부스가 열립니다. 모의(시연용) 축제입니다.', true)
    on conflict (id) do update set name = excluded.name, starts_on = excluded.starts_on, ends_on = excluded.ends_on,
      summary = excluded.summary, is_published = excluded.is_published;
    insert into public.festival_days (id, festival_id, day_date, opens_at, closes_at, sort_order) values
      (day1, fest, '2026-12-17', '12:00', '22:00', 1),
      (day2, fest, '2026-12-18', '12:00', '22:00', 2)
    on conflict (id) do update set festival_id = excluded.festival_id, day_date = excluded.day_date,
      opens_at = excluded.opens_at, closes_at = excluded.closes_at, sort_order = excluded.sort_order;
    -- 지점: 축제 지도(hanyang-seoul-festival)의 GATE A n_out_okpk39, GATE B n_out_j0ij6x, GATE C n_out_es2qym
    insert into public.festival_stalls
      (id, day_id, name, category, building_code, node_id, entrance_node_id, exit_node_id, opens_at, closes_at, queue_note, description, is_published, sort_order)
    values
      ('ffffffff-ffff-4fff-9fff-000000000421', day1, '기계공학과 주점(모의)', '주점', null, 'n_out_j0ij6x', null, null, '17:00', '22:00', '대기 20분 예상', 'GATE B(한양존) 근처. 모의(시연용) 부스입니다.', true, 1),
      ('ffffffff-ffff-4fff-9fff-000000000422', day1, '슬라임 만들기 체험(모의)', '부스', null, 'n_out_es2qym', null, null, '12:00', '18:00', '대기 없음', 'GATE C(프렌드존) 근처. 모의(시연용) 부스입니다.', true, 2),
      ('ffffffff-ffff-4fff-9fff-000000000423', day1, '푸드트럭 존(모의)', '편의', null, 'n_out_okpk39', null, null, '12:00', '21:00', null, 'GATE A(한양존) 근처. 모의(시연용) 부스입니다.', true, 3),
      ('ffffffff-ffff-4fff-9fff-000000000424', day1, '총학생회 안내 부스(모의)', '부스', null, 'n_out_j0ij6x', null, null, '12:00', '20:00', null, '분실물·의료 안내. 모의(시연용) 부스입니다.', true, 4),
      ('ffffffff-ffff-4fff-9fff-000000000425', day2, '화학공학과 주점(모의)', '주점', null, 'n_out_j0ij6x', null, null, '17:00', '22:00', '대기 30분 예상', 'GATE B(한양존) 근처. 모의(시연용) 부스입니다.', true, 1),
      ('ffffffff-ffff-4fff-9fff-000000000426', day2, '슬라임 만들기 체험(모의)', '부스', null, 'n_out_es2qym', null, null, '12:00', '18:00', '대기 10분 예상', 'GATE C(프렌드존) 근처. 모의(시연용) 부스입니다.', true, 2),
      ('ffffffff-ffff-4fff-9fff-000000000427', day2, '푸드트럭 존(모의)', '편의', null, 'n_out_okpk39', null, null, '12:00', '21:00', null, 'GATE A(한양존) 근처. 모의(시연용) 부스입니다.', true, 3)
    on conflict (id) do update set day_id = excluded.day_id, name = excluded.name, category = excluded.category,
      building_code = excluded.building_code, node_id = excluded.node_id, entrance_node_id = excluded.entrance_node_id,
      exit_node_id = excluded.exit_node_id, opens_at = excluded.opens_at, closes_at = excluded.closes_at,
      queue_note = excluded.queue_note, description = excluded.description, is_published = excluded.is_published,
      sort_order = excluded.sort_order;
    insert into public.festival_performances
      (id, day_id, starts_at, ends_at, artist, stage_label, node_id, description, is_published, sort_order)
    values
      ('ffffffff-ffff-4fff-9fff-000000000431', day1, '18:00', '18:40', '교내 밴드 동아리 공연(모의)', '메인 무대(노천극장)', null, '모의(시연용) 공연입니다.', true, 1),
      ('ffffffff-ffff-4fff-9fff-000000000432', day1, '19:00', '19:50', '댄스 동아리 공연(모의)', '메인 무대(노천극장)', null, '모의(시연용) 공연입니다.', true, 2),
      ('ffffffff-ffff-4fff-9fff-000000000433', day2, '19:00', '20:00', '초청 가수 공연(모의)', '메인 무대(노천극장)', null, '모의(시연용) 공연입니다.', true, 1)
    on conflict (id) do update set day_id = excluded.day_id, starts_at = excluded.starts_at, ends_at = excluded.ends_at,
      artist = excluded.artist, stage_label = excluded.stage_label, node_id = excluded.node_id,
      description = excluded.description, is_published = excluded.is_published, sort_order = excluded.sort_order;
    insert into campo_log (종류, 결과) values ('축제', '조원 축제가 없어 모의 축제 1개(12/17~18, 부스 7·공연 3) 넣음');
  end if;
end $$;

commit;

-- 무엇을 했는지
select 종류, 결과 from campo_log order by step;

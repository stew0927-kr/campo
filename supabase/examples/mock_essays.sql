-- 캠포 모의 논술 5건만 넣기(조원 줄은 건드리지 않음)
-- 「테스트」 계열 줄(숨김)은 그대로 둔다. 숨김이라 앱에는 안 보인다.
-- 여러 번 실행해도 같은 5줄을 덮어쓸 뿐 늘어나지 않는다.
-- 되돌리기: delete from public.essay_sessions where id::text like 'ffffffff-ffff-4fff-9fff-%';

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

select exam_date, to_char(starts_at, 'HH24:MI') as 시작, track_label as 계열, coalesce(building_code || ' ' || room_label, room_label, '—') as 고사장,
       case when is_published then '공개 중' else '숨김' end as 앱에_공개
from public.essay_sessions order by exam_date, starts_at, room_label;

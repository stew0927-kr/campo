-- 정리: 축제 부스 제목 앞의 「번호. 」 프리픽스 떼기 (한 번만 손으로 실행)
--
-- 마이그레이션이 아니다(스키마는 바뀌지 않는다). festival_hanmadang_pubs.sql의 예전 판을 실행해
-- festival_booth_entries.title이 「12. HVC 주점」처럼 번호로 시작하는 DB에서, SQL Editor로 한 번 실행한다.
-- 번호는 날짜마다 달라 지도 라벨·부스 시트에서 혼란스럽다. 앱도 화면에서 같은 규칙으로 번호를 떼고 보이지만
-- (apps/app/src/features/festival/boothName.ts의 boothDisplayName), 관리자 웹·다른 화면에서도 같은 이름이 보이도록 데이터를 고친다.
-- 여러 번 실행해도 같은 결과다(번호가 없는 제목은 건드리지 않는다).
--
-- 먼저 바뀔 줄을 확인한다:
--   select id, booth_key, day_id, title, regexp_replace(title, '^\s*\d+\.\s*', '') as new_title
--   from public.festival_booth_entries where title ~ '^\s*\d+\.\s*';

update public.festival_booth_entries
set title = regexp_replace(title, '^\s*\d+\.\s*', '')
where title ~ '^\s*\d+\.\s*'
  and regexp_replace(title, '^\s*\d+\.\s*', '') <> '';   -- 번호만 있는 제목은 그대로 둔다

-- 부스 목록(festival_stalls.name)에도 같은 프리픽스가 들어갔다면 함께 뗀다.
update public.festival_stalls
set name = regexp_replace(name, '^\s*\d+\.\s*', '')
where name ~ '^\s*\d+\.\s*'
  and regexp_replace(name, '^\s*\d+\.\s*', '') <> '';

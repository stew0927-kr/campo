-- 0010: 축제 안내(guide) 칸
--
-- 앱 축제 탭의 교통·안내 공지, 입장 구역·게이트, 입장·대기·퇴장·대피 동선, 팔찌 수령, 굿즈, 스폰서, 배치 미정 부스,
-- 반입 금지 물품, 무대 관람 규칙, 안전·분실물 안내는 축제 한 줄의 guide(jsonb 객체)에서 읽는다
-- (apps/app src/features/content/types.ts의 FestivalGuide. 화면은 festival/guide.ts가 형식이 틀린 부분만 버리고 읽는다).
-- 지금까지 서버에는 이 칸이 없어서, 실제 데이터로는 그 칸들이 늘 「아직 공지되지 않았습니다」로 보였다.
--
-- - 형식: docs/FESTIVAL_GUIDE.md. 관리자 웹 축제 화면의 「축제 안내(JSON)」 칸에서 입력한다.
-- - 비워 두면(null) 앱은 지금과 똑같이 보인다.
-- - 읽기·쓰기 권한은 표 단위(0001: anon select / 관리자 insert·update·delete)라 새 칸에도 그대로 적용된다.
--
-- 여러 번 실행해도 안전하다(if not exists / drop … if exists).

alter table public.festivals add column if not exists guide jsonb;

alter table public.festivals drop constraint if exists festival_guide_is_object;
alter table public.festivals
  add constraint festival_guide_is_object check (guide is null or jsonb_typeof(guide) = 'object');

comment on column public.festivals.guide is
  '축제 탭 안내(JSON 객체, apps/app FestivalGuide 형식, docs/FESTIVAL_GUIDE.md). null이면 안내 칸이 비어 보인다.';

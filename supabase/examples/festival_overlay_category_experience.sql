-- 실행 기록: 축제 오버레이 13칸 분류 `food` → `experience` (2026-12-05, 사용자 실행 완료)
--
-- 왜: `data/campuses/hanyang-seoul-festival/festival-overlay.json`의 한마당 13칸(`booth-hanmadang-*`)이
-- 조원 AI가 붙인 `category: "food"`로 저장돼 있었는데, 이 부스들은 먹거리가 아니라 학내단체 체험 부스다.
-- 앱은 `food → '주점'`으로 옮기므로(booths.ts CATEGORY), 그대로 두면 축제 탭 분류 칩이 「주점 13 · 부스 0」으로 보인다.
-- 코드 매핑은 옳고 데이터가 틀린 것이라, 데이터만 `experience`(→ 앱에서는 '부스')로 고쳤다.
-- 구역 이름 `"한마당 주점"`은 그대로 둔다(따로 확인할 사항).
--
-- 앱은 이 파일을 Supabase `campus_map_files`(campus_id='hanyang-seoul-festival', path='festival-overlay.json')에서
-- 읽으므로, 저장소 JSON만 고치면 실기기에는 반영되지 않는다. 아래를 한 번 실행했다(SQL Editor).
--
-- 실행한 SQL
update public.campus_map_files
   set text = replace(text, '"category": "food"', '"category": "experience"')
 where campus_id = 'hanyang-seoul-festival'
   and path = 'festival-overlay.json';
--
-- 검증 쿼리 (실행 후 값)
-- select md5(text), length(text), strpos(text, 'food') from public.campus_map_files
--  where campus_id = 'hanyang-seoul-festival' and path = 'festival-overlay.json';
--   → md5 = cb0bbbbb7ca766ce2b4e0b6397172100
--   → length(text) = 12963 (문자)
--   → strpos(text, 'food') = 0
--
-- 저장소 파일과의 관계
--   data/campuses/hanyang-seoul-festival/festival-overlay.json
--   md5     cb0bbbbb7ca766ce2b4e0b6397172100
--   sha256  561cbabeb1768ca063c5effb64d3fe370d678bf7d831067ab0ba058d415f9b14
--   크기    14356 bytes (12963 chars) — DB `text`와 바이트 단위로 같다.
--   변환은 위 문자열 치환 하나뿐이다(들여쓰기·키 순서를 바꾸는 json 재작성 금지).
--
-- 되돌리려면 같은 문장에서 반대 방향으로 치환한다.
-- update public.campus_map_files set text = replace(text, '"category": "experience"', '"category": "food"')
--  where campus_id = 'hanyang-seoul-festival' and path = 'festival-overlay.json';

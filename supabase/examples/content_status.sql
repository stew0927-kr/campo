-- 캠포 콘텐츠 현황: 지금 서버에 무엇이 들어 있고 누가 넣었고 무엇이 비어 있는지 한 표로 본다(읽기만 함, 아무것도 바꾸지 않음).
-- Supabase SQL Editor에 붙여 넣고 Run.
-- 출처: 시연용 = 처음 넣은 시연용 데이터를 손대지 않은 줄 / 모의 = 모의 데이터 파일이 넣은 줄 / 조원 = 그 밖의 모든 줄(조원이 넣거나 고친 줄, 예시 SQL로 만든 줄)
-- 공개: 부스·공연은 그 축제까지 공개일 때만 '공개'(앱에 실제로 보이는지 기준).
-- 맨 아래 줄: 축제 탭이 보여 줄 축제 하나. 앱과 같은 날짜 규칙(오늘을 포함하는 축제 → 앞으로 가장 가까운 축제 → 시작일이 가장 이른 축제).
with f as (
  select f.*, (f.id = '00000000-0000-4000-8000-000000000201' and f.name = '시연용 축제') as seedish from public.festivals f
)
select 종류, 출처, 공개, 제목, 빠진_정보 from (
  select 1 as o, '논술' as 종류,
         case when id::text like 'ffffffff-ffff-4fff-9fff-%' or id::text like '00000000-0000-4000-9000-%' then '모의'
              when id::text like '00000000-0000-4000-8000-%' and room_label like '시연용 고사장%' and building_code is null and destination_node_id is null then '시연용'
              else '조원' end as 출처,
         case when is_published then '공개' else '숨김' end as 공개,
         season_label || ' ' || track_label || ' · ' || exam_date || ' ' || to_char(starts_at, 'HH24:MI') || ' · ' || coalesce(building_code || ' ' || room_label, room_label, '고사장 미정') as 제목,
         nullif(concat_ws(', ',
           case when building_code is null or room_label is null then '건물/고사장' end,
           case when destination_node_id is null then '고사장 지점 id' end,
           case when check_in_node_id is null then '입실 확인 지점 id' end,
           case when check_in_by is null then '입실 마감' end), '') as 빠진_정보
    from public.essay_sessions
  union all
  select 2, '학교행사',
         case when id::text like 'ffffffff-ffff-4fff-9fff-%' or id::text like '00000000-0000-4000-9000-%' then '모의'
              when id::text like '00000000-0000-4000-8000-%' and node_id is null and (title like '시연용%' or title = '비공개 확인용 행사') then '시연용'
              else '조원' end,
         case when is_published then '공개' else '숨김' end,
         title || ' · ' || to_char(starts_at at time zone 'Asia/Seoul', 'YYYY-MM-DD HH24:MI'),
         nullif(concat_ws(', ',
           case when place_label is null and building_code is null then '장소' end,
           case when node_id is null then '장소 지점 id(건물 검색으로 대신함)' end), '')
    from public.school_events
  union all
  select 3, '축제',
         case when id::text like 'ffffffff-ffff-4fff-9fff-%' or id::text like '00000000-0000-4000-9000-%' then '모의' when seedish then '시연용' else '조원' end,
         case when is_published then '공개' else '숨김' end,
         name || ' · ' || starts_on || '~' || ends_on,
         nullif(concat_ws(', ',
           case when not exists (select 1 from public.festival_days d where d.festival_id = f.id) then '운영일' end,
           case when not exists (select 1 from public.festival_stalls s join public.festival_days d on d.id = s.day_id where d.festival_id = f.id) then '부스 목록' end,
           case when not exists (select 1 from public.festival_performances p join public.festival_days d on d.id = p.day_id where d.festival_id = f.id) then '공연' end), '')
    from f
  union all
  select 4, '부스 상세(지도)', '-', '-',
         f.name || ' · ' || e.cnt || '줄 (' || e.keys || ')', null
    from (select festival_id, count(*) as cnt, string_agg(distinct regexp_replace(booth_key, '[0-9]+$', '*'), ', ') as keys
          from public.festival_booth_entries group by festival_id) e
    join f on f.id = e.festival_id
  union all
  select 5, '부스',
         case when s.id::text like 'ffffffff-ffff-4fff-9fff-%' or s.id::text like '00000000-0000-4000-9000-%' then '모의'
              when s.id::text like '00000000-0000-4000-8000-%' then '시연용' else '조원' end,
         case when s.is_published and f.is_published then '공개' else '숨김' end,
         s.name || ' · ' || d.day_date || ' · ' || f.name,
         case when s.node_id is null then '지점 id' end
    from public.festival_stalls s join public.festival_days d on d.id = s.day_id join f on f.id = d.festival_id
  union all
  select 6, '공연',
         case when p.id::text like 'ffffffff-ffff-4fff-9fff-%' or p.id::text like '00000000-0000-4000-9000-%' then '모의'
              when p.id::text like '00000000-0000-4000-8000-%' then '시연용' else '조원' end,
         case when p.is_published and f.is_published then '공개' else '숨김' end,
         p.artist || ' · ' || d.day_date || ' ' || to_char(p.starts_at, 'HH24:MI') || ' · ' || f.name,
         case when p.stage_label is null and p.node_id is null then '무대 위치' end
    from public.festival_performances p join public.festival_days d on d.id = p.day_id join f on f.id = d.festival_id
  union all
  select 7, '▶ 축제 탭에 보일 축제', '-', '-',
         coalesce((select f.name from f, (select (now() at time zone 'Asia/Seoul')::date as d) today
                   where f.is_published
                   order by case when f.starts_on <= today.d and today.d <= f.ends_on then 0 when f.starts_on >= today.d then 1 else 2 end, f.starts_on
                   limit 1), '(공개 축제 없음)'), null
) t
order by o, 출처, 제목;

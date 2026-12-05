-- 예시: 2026 애국한양응원제 「오름」의 축제 안내(festivals.guide)를 서버 축제에 넣기
--
-- 마이그레이션이 아니다. 0010_festival_guide.sql을 실행한 뒤, 앱 축제 탭의 교통 공지·입장 구역·게이트·동선·팔찌·굿즈·
-- 스폰서·반입 금지 물품이 실제 데이터에서도 보이는지 확인하려고 SQL Editor에서 손으로 한 번 실행한다.
-- 여러 번 실행해도 같은 결과다(같은 칸을 덮어쓴다).
--
-- 내용 출처: 앱 예시 데이터(apps/app src/features/content/mock.ts의 ORUM_FESTIVAL.guide). decisions.md 2026-11-27에
-- 「예시 데이터를 2026 '오름' 공식 안내로 교체」로 기록된 그 안내를 그대로 옮겼다(지어내지 않았다).
-- 앱 예시 데이터의 날짜 id(orum-day-1·2)는 서버 축제의 1일차·2일차 날짜 id로 바꿔 넣는다(공지가 그날에만 보이도록).
--
-- 하는 일
-- 1. 축제를 고른다(festival_hanmadang_pubs.sql과 같은 규칙): 이름에 「애국한양응원제」 또는 「오름」이 있는 공개 축제
--    → 2026-10-01~10-02 공개 축제. 둘 다 없으면 아무것도 바꾸지 않는다(축제를 새로 만들지 않는다).
-- 2. 그 축제의 1일차·2일차 날짜 id를 찾는다(날짜순).
-- 3. 그 축제의 guide 칸을 아래 안내로 덮어쓴다. 관리자 웹 축제 화면의 「축제 안내(JSON)」 칸에서 고칠 수 있다.
--
-- 되돌리기(이 축제의 안내만 비우기):
--   update public.festivals set guide = null
--   where is_published and (name like '%애국한양응원제%' or name like '%오름%' or (starts_on = date '2026-10-01' and ends_on = date '2026-10-02'));

do $$
declare
  v_festival uuid;
  v_day1 uuid;
  v_day2 uuid;
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'festivals' and column_name = 'guide') then
    raise exception '0010_festival_guide.sql을 먼저 실행해 주세요(festivals.guide 칸이 없습니다).';
  end if;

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
    raise notice '「애국한양응원제」·「오름」이나 2026-10-01~10-02 공개 축제가 없어 아무것도 바꾸지 않았습니다.';
    return;
  end if;

  select id into v_day1 from public.festival_days where festival_id = v_festival order by day_date, sort_order limit 1;
  select id into v_day2 from public.festival_days where festival_id = v_festival order by day_date, sort_order offset 1 limit 1;

  update public.festivals
  set guide = replace(replace($campo_guide${
  "notices": [
    {
      "id": "bus-03-2",
      "tone": "traffic",
      "title": "17시 이후 성동 03-2번 버스 회차 지점 변경",
      "body": "축제 기간(10월 1일~2일) 매일 17시 이후에는 주점 운영에 따른 인파와 안전 문제로 한양대학교 응급의료센터 부근에서 회차하며 교내로 진입하지 않습니다. 논술고사 때와 같은 조치입니다.",
      "dayIds": [
        "__DAY1__",
        "__DAY2__"
      ]
    }
  ],
  "zones": [
    {
      "id": "hanyang",
      "name": "한양존",
      "gates": [
        "GATE A",
        "GATE B"
      ],
      "note": "무대 앞 스탠딩석도 한양존입니다."
    },
    {
      "id": "friends",
      "name": "프렌즈존",
      "gates": [
        "GATE C"
      ],
      "note": "10/1(목)~10/2(금) 한양존과 프렌즈존 모두 운영합니다."
    }
  ],
  "gates": [
    {
      "id": "gate-a",
      "label": "GATE A",
      "zone": "한양존",
      "nearBy": "정몽구미래자동차연구센터",
      "nodeId": "n_out_okpk39"
    },
    {
      "id": "gate-b",
      "label": "GATE B",
      "zone": "한양존",
      "nearBy": "정몽구미래자동차연구센터",
      "nodeId": "n_out_j0ij6x"
    },
    {
      "id": "gate-c",
      "label": "GATE C",
      "zone": "프렌즈존",
      "nearBy": "역사관",
      "nodeId": "n_out_es2qym"
    }
  ],
  "flows": [
    {
      "id": "queue-orange",
      "kind": "queue",
      "colorName": "주황",
      "title": "백남학술정보관·제1공학관 쪽 대기열",
      "description": "사회과학관 쪽에서 백남학술정보관 뒤편을 돌아 제1공학관 옆을 따라 한양존 GATE B로 이어집니다.",
      "placeLabel": "백남학술정보관",
      "nodeId": "n_out_j0ij6x",
      "fromNodeId": "n_out_5bi5v6"
    },
    {
      "id": "queue-yellow",
      "kind": "queue",
      "colorName": "노랑",
      "title": "역사관 쪽 대기열",
      "description": "역사관 앞을 따라 한양존 GATE A와 프렌즈존 GATE C로 이어집니다.",
      "placeLabel": "역사관",
      "nodeId": "n_out_okpk39",
      "fromNodeId": "n_out_etkix7"
    },
    {
      "id": "queue-purple",
      "kind": "queue",
      "colorName": "보라",
      "title": "신소재공학관·박물관 쪽 대기열",
      "description": "공업센터 쪽에서 신소재공학관과 박물관을 따라 프렌즈존 GATE C로 이어집니다.",
      "placeLabel": "신소재공학관",
      "nodeId": "n_out_es2qym",
      "fromNodeId": "n_out_gbebq7"
    },
    {
      "id": "evacuation",
      "kind": "evacuation",
      "title": "비상구",
      "description": "한양존 오른쪽과 프렌즈존 GATE C 옆에 비상구가 있습니다.",
      "placeLabel": "노천극장"
    }
  ],
  "timetableNote": "당일 현장 상황에 따라 일부 일정이 변동될 수 있습니다.",
  "wristband": {
    "audience": "한양존과 프렌즈존 입장 관객 모두",
    "locationLabel": "국제관 옆 팔찌 부스(2곳)",
    "hours": "10:00 ~ 20:00",
    "steps": [
      "국제관 옆 대기 동선을 따라 줄을 섭니다.",
      "팔찌를 받은 뒤 퇴장 동선으로 나갑니다."
    ]
  },
  "goods": [
    {
      "id": "soccer-uniform",
      "name": "축구 유니폼",
      "subtitle": "Soccer Uniform",
      "price": 38000,
      "sizes": [
        "S",
        "M",
        "L",
        "XL",
        "2XL",
        "3XL"
      ],
      "boothLabel": "국제관 옆 굿즈 부스",
      "hours": "10:00 ~ 20:00"
    }
  ],
  "sponsors": [
    {
      "id": "tanghwa",
      "name": "탕화쿵푸",
      "title": "신제품 3종 무료 샘플링",
      "condition": "탕화쿵푸 공식 인스타그램·유튜브·X(트위터) 중 한 채널만 팔로우하면 무료로 제공합니다.",
      "items": [
        {
          "name": "토마토 마라탕",
          "description": "상큼한 토마토의 진한 풍미와 깊은 감칠맛"
        },
        {
          "name": "사천훠궈마라탕",
          "description": "얼얼하고 화끈한 오리지널 사천 훠궈의 깊은 맛"
        },
        {
          "name": "마라 비빔",
          "description": "새콤·달콤·매콤·고소, 4가지 소스의 꾸덕한 마라비빔"
        }
      ]
    }
  ],
  "unplacedBooths": [
    {
      "name": "용기한걸음메아리",
      "description": "마약의 위험성에 대해 알아보고 퀴즈를 맞히면 간식과 즉석 마약 검사 키트를 드립니다!"
    }
  ],
  "prohibitedItems": [
    "카메라",
    "유리병",
    "셀카봉",
    "밀폐되지 않은 음료",
    "우산",
    "날카로운 물품",
    "가연성·폭발성 물질",
    "주류"
  ]
}$campo_guide$,
      '"__DAY1__"', to_jsonb(coalesce(v_day1::text, ''))::text),
      '"__DAY2__"', to_jsonb(coalesce(v_day2::text, ''))::text)::jsonb
  where id = v_festival;

  raise notice '축제 % 의 안내를 넣었습니다(1일차 %, 2일차 %).', v_festival, v_day1, v_day2;
end $$;

-- 결과 확인
select name, starts_on, ends_on, jsonb_object_keys(guide) as 안내_항목
from public.festivals
where guide is not null
order by starts_on, 안내_항목;

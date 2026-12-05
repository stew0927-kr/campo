# 축제 안내(festivals.guide) 형식

앱 축제 탭의 공지·입장 구역·게이트·동선·팔찌·굿즈·스폰서·반입 금지 물품·안전 안내는 축제 한 줄의 `guide` 칸
(jsonb 객체, `supabase/migrations/0010_festival_guide.sql`)에서 읽는다. 관리자 웹 **축제** 화면의 **축제 안내(JSON)** 칸에서
입력하고, 비워 두면 그 칸들이 앱에서 「아직 공지되지 않았습니다」로 보인다.

- 앱의 타입: `apps/app/src/features/content/types.ts`의 `FestivalGuide`
- 앱이 읽는 곳: `apps/app/src/features/festival/guide.ts`의 `festivalGuide()`. 형식이 틀린 항목(필수 글자가 없는 줄,
  배열이 아닌 목록 등)은 그 항목만 버리고 나머지는 보인다. 앱이 멈추거나 예시 정보로 바뀌지 않는다.
- 실제 예: `supabase/examples/festival_guide_orum.sql`(2026 애국한양응원제 「오름」 공식 안내)
- 모든 항목은 선택이다. 없는 항목의 칸만 비어 보인다.
- 키 이름은 아래처럼 **camelCase**로 쓴다(`dayIds`, `nodeId` …). snake_case(`day_ids`)는 읽지 않는다.

## 최상위 항목과 앱 화면

| 키 | 형식 | 앱에서 보이는 곳 |
|---|---|---|
| `notices` | 공지 배열 | 축제 탭 위쪽 공지(`alert`이거나 본문이 없으면 배너, 그 밖에는 접는 칸 · `traffic`은 「교통 안내」) |
| `zones` | 구역 배열 | 입장·동선 › 관람 구역 |
| `gates` | 게이트 배열 | 입장·동선 › 게이트 찾아가기(지점이 있으면 길찾기) |
| `flows` | 동선 배열 | 입장·동선 › 대기·입퇴장 동선, 비상 대피(대피 동선은 이용안내 › 안전사고·비상 대피 요령에도) |
| `timetableNote` | 글자 | 타임테이블 아래 「※」 안내 |
| `wristband` | 팔찌 객체 | 이용안내 › 팔찌 수령(날짜 운영 시간이 없으면 위쪽 「팔찌 수령 운영 시간」) |
| `goods`, `goodsNotes` | 굿즈 배열, 글자 배열 | 이용안내 › 굿즈 현장 판매, 결제·환불 유의사항 |
| `sponsors` | 스폰서 배열 | 부스 › 스폰서·샘플링 |
| `unplacedBooths` | 부스 배열 | 부스 › 배치 위치 공지 전 부스 |
| `prohibitedItems` | 글자 배열 | 이용안내 › 반입 금지 물품 |
| `stageRules` | 글자 배열 | 이용안내 › 노천극장 유의사항 |
| `safety` | 글자 배열 | 이용안내 › 안전사고·비상 대피 요령 |
| `afterCare` | 글자 배열 | 이용안내 › 분실물·미수령 안내 |

## 각 항목의 칸

`*`는 꼭 있어야 하는 칸이다(없으면 그 줄만 버린다).

- 공지 `notices[]`: `title*`, `body`, `tone`(`traffic` 교통 · `alert` 경고 · `info` 안내, 기본 `info`), `id`, `dayIds`
- 구역 `zones[]`: `name*`, `gates`(게이트 이름 배열, 예: `["GATE A"]`), `note`, `id`, `dayIds`
- 게이트 `gates[]`: `label*`(예: `GATE A`), `zone`, `nearBy`(가까운 건물), `nodeId`(축제 지도 지점 id), `id`
- 동선 `flows[]`: `title*`, `kind*`(`queue` 대기 · `enter` 입장 · `exit` 퇴장 · `evacuation` 대피), `description`,
  `colorName`(공식 배치도의 선 색, 예: `주황`), `placeLabel`, `nodeId`(도착 지점), `fromNodeId`(대기열 시작 지점), `id`
- 팔찌 `wristband`: `audience`, `locationLabel`, `hours`, `magicPass`, `steps`(글자 배열), `cautions`(글자 배열)
- 굿즈 `goods[]`: `name*`, `subtitle`, `price`(숫자, 원), `sizes`(글자 배열), `boothLabel`, `hours`, `id`
- 스폰서 `sponsors[]`: `name*`, `title*`, `condition`, `items`(`{ "name": …, "description": … }` 배열), `locationLabel`, `id`
- 배치 미정 부스 `unplacedBooths[]`: `name*`, `description`

## 날짜별로만 보이게 하기(dayIds)

`notices`·`zones`의 `dayIds`를 비워 두면 모든 날에 보인다. 특정 날에만 보이게 하려면 그 날의 **서버 날짜 id**를 넣는다.
관리자 웹에는 날짜 id가 보이지 않으므로 SQL Editor에서 확인한다.

```sql
select d.id, d.day_date from public.festival_days d
join public.festivals f on f.id = d.festival_id
where f.name like '%오름%' order by d.day_date;
```

## 짧은 예

```json
{
  "notices": [
    { "id": "bus", "tone": "traffic", "title": "17시 이후 버스 회차 지점 변경", "body": "응급의료센터 부근에서 회차합니다." }
  ],
  "gates": [
    { "id": "gate-a", "label": "GATE A", "zone": "한양존", "nearBy": "정몽구미래자동차연구센터", "nodeId": "n_out_okpk39" }
  ],
  "prohibitedItems": ["유리병", "셀카봉"]
}
```

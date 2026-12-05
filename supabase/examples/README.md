# 예시 데이터 (마이그레이션 아님)

`supabase/migrations/`와 달리 이 폴더의 SQL은 **자동으로 실행되지 않습니다.** 실기기·관리자 웹에서 흐름을 바로 확인하려고 SQL Editor에서 손으로 한 번 실행하는 예시입니다. 확인이 끝나면 각 파일 머리말의 "되돌리기" SQL로 지웁니다.

## 축제 부스 「말랑하냥 : 수제 슬라임 공방」 (`festival_booth_mallang.sql`)

지도에서 부스 블록을 누르면 아래 시트에 제목이 뜨고, ▾를 누르면 블로그형 글과 사진이 스크롤되는지 확인하는 예시입니다.

| 어디 | 무엇 |
|---|---|
| `data/campuses/hanyang-seoul-festival/festival-overlay.json` | 부스 블록 `booth-mallang-slime`(애지문·사자상 앞, 4 m × 3 m, GATE C 근처)과 장소 `메인 무대(노천극장)`. 자리는 대략이므로 편집기에서 확인해 옮깁니다. |
| `festival_booth_mallang.sql` | `festival_booth_entries` 줄: 기본값(제목 + 글 3문단 + 사진 2장), 2일차 덮어쓰기, 3일차 쉬는 날(날짜가 있을 때만) |
| `booth-photos/mallang-slime-1.webp`, `mallang-slime-2.webp` | 예시 사진(그린 그림, 1280×960 / 960×1280) |

### 순서

1. `0009_festival_booth_entries.sql`까지 실행되어 있어야 합니다.
2. **사진 올리기**: Supabase 대시보드 → Storage → `festival-booth-photos` 버킷 → `examples` 폴더를 만들고 `booth-photos/`의 두 파일을 그대로 올립니다.
   서비스 키를 쓸 수 있으면 명령으로도 됩니다(키는 저장소에 넣지 않습니다).

   ```bash
   for f in mallang-slime-1.webp mallang-slime-2.webp; do curl -sS -X POST "$SUPABASE_URL/storage/v1/object/festival-booth-photos/examples/$f" -H "Authorization: Bearer $SUPABASE_SERVICE_ROLE_KEY" -H "Content-Type: image/webp" -H "x-upsert: true" --data-binary "@supabase/examples/booth-photos/$f"; done
   ```

3. **SQL 실행**: SQL Editor에 `festival_booth_mallang.sql`을 붙여 넣고 실행합니다. 사진 주소의 앞부분(`https://<프로젝트>.supabase.co`)은
   `campus_photos`에 사진이 있으면 거기서 찾고, 없으면 파일 첫 줄의 `v_project_url`에 적습니다. 둘 다 없으면 사진 없이 글만 들어갑니다.
   결과 알림(`NOTICE`)에 어느 축제·날짜에 붙였는지 나옵니다. 공개된 축제가 없으면 오늘부터 사흘짜리 「예시 축제(부스 상세 확인용)」를 만듭니다.
4. **부스 블록을 서버 지도에도 올리기**: 앱은 서버(`campus_map_files`)에 `festival-overlay.json`이 있으면 그것을 씁니다.
   서버 파일에 이 부스가 없다면 관리자 웹 매핑 탭에서 축제 지도(`hanyang-seoul-festival`) 폴더를 올리거나, `/map/` 편집기에서 축제를 켜고 저장합니다.
   서버 파일이 없으면 앱에 번들된 파일(이 저장소의 것)을 씁니다.
5. 앱 메인 지도에서 `축제` 칩을 켜고 애지문 앞 분홍 블록을 누릅니다 → 시트 제목 `말랑하냥 : 수제 슬라임 공방` → ▾ → 글·사진 스크롤 → `2일차` 칩에서 제목이 `말랑하냥 : 반짝이 슬라임 데이`로 바뀝니다.

### 확인한 것

- PostgreSQL 16에 0001~0009를 적용하고(Supabase `auth`·`storage` 최소 대체) 이 SQL을 세 번 실행해 같은 줄 2개(시드 축제, 날짜 2일)만 남는 것, 공개 축제가 없는 DB에서는 예시 축제와 날짜 3일·줄 3개(3일차 쉬는 날)를 만드는 것, `anon` 역할(RLS)로 모두 읽히는 것을 확인했습니다.
- 그때 `anon`으로 읽은 줄이 `apps/app/test/fixtures/mallangBoothRows.json`이고, 앱 단위 테스트(`apps/app/test/festivalBoothExample.test.ts`)·관리자 테스트(`admin/test/boothEntries.test.ts`)·화면 검수(`apps/app/test/uiHarness`의 `festival booth sheet` 시나리오)가 이 줄을 씁니다.

## 축제 안내 「오름」 (`festival_guide_orum.sql`)

축제 탭의 교통 공지·관람 구역·게이트·대기/입장/퇴장/대피 동선·팔찌 수령·굿즈·스폰서·반입 금지 물품이 **실제 데이터**에서도 보이는지 확인하는 예시입니다. 이 안내들은 `festivals.guide`(0010) 칸에서 읽고, 형식은 `docs/FESTIVAL_GUIDE.md`에 있습니다.

| 어디 | 무엇 |
|---|---|
| `supabase/migrations/0010_festival_guide.sql` | `festivals.guide` jsonb 칸(객체만, 비우면 null)을 추가합니다. 이 예시보다 먼저 실행합니다. |
| `festival_guide_orum.sql` | 「애국한양응원제」·「오름」 공개 축제(없으면 2026-10-01~10-02 공개 축제)의 `guide`를 2026 오름 공식 안내로 덮어씁니다. 축제를 새로 만들지 않습니다. |

- 내용은 앱 예시 데이터(`apps/app/src/features/content/mock.ts`의 오름 안내, decisions.md 2026-11-27 「2026 '오름' 공식 안내로 교체」)를 그대로 옮긴 것입니다.
- 예시 데이터의 날짜 id(`orum-day-1`·`orum-day-2`)는 서버 축제의 1일차·2일차 날짜 id로 바꿔 넣습니다.
- 넣은 뒤에는 관리자 웹 **축제** 화면의 **축제 안내(JSON)** 칸에서 고칠 수 있습니다(관리자 웹을 0010이 들어간 main으로 다시 배포한 뒤).
- 되돌리기: 파일 머리말의 `update … set guide = null`.

## 한마당 주점 13칸의 날짜별 이름 (`festival_hanmadang_pubs.sql`)

hyu_festival 「한마당 주점」 배치표(DAY 1 13팀 · DAY 2 11팀)를 지도 블록과 이어 붙이는 예시입니다. 같은 천막 자리를 날마다 다른 팀이 쓰므로, 지도 블록은 이름 없이(`한마당 주점`) 두고 **날짜별 팀 이름만** 이 표에 넣습니다(배치표 번호는 날짜마다 달라 제목에 붙이지 않고, SQL 줄 옆 주석에만 적습니다). 상세 글·사진은 넣지 않습니다(안내 이미지에 없는 내용을 지어내지 않습니다).

| 어디 | 무엇 |
|---|---|
| `data/campuses/hanyang-seoul-festival/festival-overlay.json` | 천막 13칸 `booth-hanmadang-a1…a3`·`b1`·`c1…c5`·`d1`·`e1…e3`(5 m × 3 m, 한마당 잔디광장 동쪽 길·우체국 앞 광장·학생복지관 서쪽 길) |
| `festival_hanmadang_pubs.sql` | 1일차 13줄 + 2일차 11줄 + 2일차에 쓰지 않는 두 자리(`d1`·`e3`)의 쉬는 날 줄 |

### 순서

1. `0009_festival_booth_entries.sql`까지 실행되어 있어야 합니다.
2. SQL Editor에 `festival_hanmadang_pubs.sql`을 붙여 넣고 실행합니다. 이름에 「애국한양응원제」·「오름」이 들어간 공개 축제 → 2026-10-01~10-02 공개 축제 → (둘 다 없으면) 2026-10-01~10-02 「예시 축제(한마당 주점 확인용)」를 골라 붙입니다. 결과 알림(`NOTICE`)에 어느 축제·날짜에 붙였는지 나옵니다.
3. 앱 메인 지도에서 `축제` 칩을 켜고 한마당 쪽 천막을 누릅니다 → 시트 제목이 `1일차`에는 `오렌지볼`, `2일차` 칩에서는 `TIME`처럼 바뀝니다. 2일차에 `d1`·`e3` 자리는 「이날은 운영하지 않습니다」입니다.
4. 예전 판(제목이 `12. HVC 주점`처럼 번호로 시작)을 이미 실행했다면 `festival_booth_titles_strip_numbers.sql`을 한 번 실행해 번호만 떼거나, 이 파일을 다시 실행합니다(같은 줄을 덮어씁니다). 앱은 남아 있는 번호도 화면에서 떼고 보입니다.
5. 되돌리기: `delete from public.festival_booth_entries where booth_key like 'booth-hanmadang-%';` (예시 축제를 만들었다면 파일 머리말의 두 번째 줄도 실행).

### 확인한 것

- 0001~0009를 적용한 Postgres(WASM, Supabase `auth`·`storage` 최소 대체)에서 이 SQL을 세 번 실행해 줄 26개(1일차 13 · 2일차 13 중 쉬는 날 2)만 남는 것, 같은 자리에 두 줄이 겹치지 않는 것, `anon` 역할(RLS)로 26줄이 모두 읽히고 한 줄을 비공개로 바꾸면 25줄로 줄어드는 것, 머리말의 되돌리기 SQL로 0줄이 되는 것을 확인했습니다.
- 그때 `anon`으로 읽은 줄이 `apps/app/test/fixtures/hanmadangBoothRows.json`이고(제목의 번호는 이후 뗐습니다), `apps/app/test/hanmadangPubs.test.ts`가 이 줄로 부스 시트의 1일차·2일차(`20학번이즈백`) 제목과 d1·e3의 쉬는 날을 검사합니다. 같은 테스트가 블록 13칸의 크기(5 m × 3 m)·건물 겹침·간격도 확인합니다.

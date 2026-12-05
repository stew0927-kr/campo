# 캠포 관리자 웹 (`admin/`)

관리자가 로그인해서 논술·축제(날짜·부스·공연)·학교행사를 추가·수정·삭제하고, **"앱에 공개"**를 켜고 끄는 웹 화면.
캠퍼스 지도 파일(campus.json·*.geojson)을 서버에 올리고 내려받는 **매핑** 탭도 있다.
Supabase 대시보드에 들어가지 않고 내용을 관리하기 위한 것이다. 담당: D.

- Vite + React + TypeScript, `@supabase/supabase-js`. 서버 코드 없음.
- 브라우저에는 **공개 키(publishable)만** 넣는다. 누가 무엇을 쓸 수 있는지는 DB의 RLS(`supabase/migrations/0001_content.sql`)가 정한다:
  `profiles.role = 'admin'`인 계정만 쓰기 가능, 앱은 `is_published = true`인 행만 읽음.
- 루트 워크스페이스(`apps/*`, `packages/*`) 밖의 독립 패키지라, 루트 `npm install`·`npm test`·`npm run typecheck`와 앱(Expo)의 의존성에 영향을 주지 않는다.
- 매핑 탭의 지도 편집 화면은 `packages/editor`를 서버 모드로 따로 빌드한 페이지(`/map/`)를 iframe으로 띄운 것이다(`scripts/build-map.mjs`). 편집기의 CSS·React가 관리자 화면과 섞이지 않고, 같은 주소라 로그인은 공유된다.

## 처음 한 번

```
cd admin
cp .env.example .env.local      # 그리고 .env.local에 URL과 공개 키를 적는다(커밋되지 않음)
npm install
cd ..
npm install -w @campo/editor -w @campo/core --include-workspace-root   # 매핑 편집기 빌드용(저장소 맨 위에서 한 번)
```

## 실행

```
npm run dev        # http://localhost:5174 이 자동으로 열림. 끄려면 터미널에서 control + C
```

관리자 계정(Supabase Authentication에서 만든 계정, `profiles.role = 'admin'`)으로 로그인한다.
관리자가 아닌 계정은 "관리자 권한이 없습니다"만 보인다.

`npm run dev`에서는 매핑 탭의 지도 편집 화면이 열리지 않는다(안내만 나옴). 편집 화면까지 보려면:

```
npm run build      # 관리자 웹 + 매핑 편집기(dist/map/)
npm run preview    # http://localhost:4173
```

## 화면

| 탭 | 표 | 비고 |
|---|---|---|
| 논술 | `essay_sessions`, `essay_tracks` | 계열은 드롭다운에서 고르거나 "직접 입력"(저장하면 계열 목록에 자동 추가). 아래 "논술 계열 목록"에서 선택지를 추가·이름 변경·삭제(이름을 바꾸면 그 계열을 쓰던 일정도 함께 바뀜, 쓰는 중인 계열은 삭제 불가). 준비물·유의사항은 한 줄에 하나 |
| 축제 | `festivals` → `festival_days` → `festival_stalls`, `festival_performances` | "선택"으로 아래 단계 열기. 부스·공연은 축제가 공개 중일 때만 앱에 보임. 「축제 안내(JSON)」 칸은 `festivals.guide`(0010): 앱 축제 탭의 공지·구역·게이트·동선·팔찌·굿즈·반입 금지 물품 등. 형식은 `docs/FESTIVAL_GUIDE.md`, JSON 객체가 아니면 저장하지 않음 |
| 축제 › 부스 날짜별 정보 | `festival_booth_entries`(0009), 사진은 `festival-booth-photos` 버킷 | 축제를 고르면 나온다. 축제 지도 부스 블록마다 모든 날 기본 제목·상세(글·사진)와 날짜별 다르게/운영 안 함. 사진은 브라우저에서 WebP(긴 변 1600px)로 줄여 올림 |
| 학교행사 | `school_events` | 시각은 한국 시간으로 입력(저장 시 +09:00) |
| 매핑 | `campus_map_files`, `campus_photos` | 서버 지도 상태, zip 내려받기, 폴더 올리기, 현장 사진 zip 올리기(아래) |

**숨김 / 공개 중**은 두 버튼이 항상 함께 보이고, 지금 상태가 초록색, 다른 쪽이 회색이다. 회색 쪽을 누르면 바로 바뀐다(목록과 입력 창 모두).
위쪽 탭을 누르면(지금 보고 있는 탭이어도) 그 탭의 처음 화면으로 돌아간다. 입력 중인 창이 있으면 먼저 묻는다.
지점 id 칸은 지도 데이터가 들어오기 전까지 비워 둔다.

계열 목록 표(`essay_tracks`)는 `supabase/migrations/0005_essay_tracks.sql`로 만든다.

## 매핑 탭: 지도 파일

지도는 서버의 `campus_map_files` 표(`supabase/migrations/0006_campus_maps.sql`)에 파일 하나당 한 줄로 있고, 앱은 실행할 때 이 지도를 받는다.

- **폴더 올리기**: PC의 `data/campuses/hanyang-seoul` 폴더를 고르면 서버와 비교한 목록(새 파일·바뀐 파일·같은 파일·서버에만 있는 파일·건너뛴 파일)을 보여 주고, "서버에 올리기"로 한 번에 저장한다.
  - 올리는 것은 `campus.json`, `outdoor.geojson`, `connections.geojson`, `buildings/<id>/building.geojson`, `buildings/<id>/L1.geojson`(지하는 `L-1`)뿐이다. `overrides.json`·`observations/` 등은 건너뛴다.
  - 서버에만 있는 파일은 체크했을 때만 지운다. 내용이 같은 파일은 다시 쓰지 않는다.
  - 저장은 DB 함수 `save_campus_map()` 한 번이다: 관리자만 되고, 비교 목록을 띄운 뒤 그 사이 다른 저장이 있으면 아무것도 바꾸지 않고 멈춘다(목록을 다시 비교함). 반쯤 저장되는 일은 없다.
  - Windows 줄바꿈(CRLF)과 BOM은 올리기 전에 없앤다(체크아웃 방식 때문에 "전부 바뀜"으로 보이지 않게).
- **지도 편집**(매핑 탭의 기본 화면): 편집기(`packages/editor`)가 서버 지도를 불러와 고치고, 저장하면 같은 `save_campus_map()`으로 서버에 저장한다.
  - 저장할 때 불러온 뒤 그 사이 다른 저장(다른 사람·폴더 올리기)이 있었으면 저장하지 않고 알린다. 이때는 "편집 화면 다시 불러오기"로 서버 지도를 다시 불러와 고친다(고치던 내용은 사라짐).
  - 고도 다시 계산·높이 차·지형 3D의 실제 고도·제보 관리·현장 기록 불러오기는 PC 편집기(`npm run editor`) 전용이라 "이 기능은 PC 편집기에서만 됩니다"로 안내한다.
  - `overrides.json`·측정 기록(`observations/`)은 서버에 두지 않는다(저장 안내에 표시).
  - 한 번 연 편집 화면은 다른 탭에 다녀와도 그대로 있다(저장하지 않은 편집 유지).
- **서버 지도 내려받기(zip)**: 압축을 풀면 `hanyang-seoul/` 폴더가 나온다. 서버는 무료 플랜이라 백업이 없으니 큰 작업 전에 받아 둔다.
- **현장 사진 매핑 올리기(zip)**(일반 캠퍼스 지도에서만 보임): 현장 조사 앱이 내보낸 zip(`survey.json` + `photos/*`, 루트 또는 `{id}/` 한 단계 아래)을 고르면
  PC 터미널(`supabase/photo-pipeline`) 없이 브라우저에서 사진을 `campus-photos` 버킷과 `campus_photos` 표에 올린다.
  - 고른 직후에는 미리보기(적힌 사진 수·올릴 수 있는 사진 수·서버 지도와 매칭된 지점 수·경고/건너뛸 항목)만 보이고, "서버에 올리기"를 눌러야 올라간다. 진행률(n / 전체)과 완료·실패 요약을 보여 준다.
  - id·경로·건물/층 규칙은 파이프라인(`supabase/photo-pipeline/src/plan.ts`)과 같다(`src/lib/surveyPhotos.ts`). 건물·층은 서버에 올라간 지도(`campus_map_files`의 *.geojson)에서 찾는다.
  - 같은 id·같은 내용은 건너뛴다. 같은 내용이 다른 id로 이미 있으면 건너뛰고 경고한다. 같은 id에 다른 사진이 있으면 "서버 사진 유지"(기본) 또는 "덮어쓰기"를 고른다(덮어쓰면 새 이름 `full/<id>-<지문 8자>.webp`로 올리고 옛 파일을 지운다 — 공개 URL 1년 캐시 때문).
  - 브라우저에서 WebP(긴 변 1280px·128px, 2 MB 이하)로 줄인다. HEIC는 크롬·엣지에서 열리지 않을 수 있어, 열지 못한 사진만 건너뛰고 안내한다(사파리나 파이프라인으로 올리거나 JPG로 바꿔 넣는다).

지도 작업 규칙:
1. 지도의 원본은 서버다. 지도 수정은 매핑 탭(서버)에서 한다.
2. PC 편집기(고도·지형 3D)로 작업할 때는 **내려받기 → 압축을 풀어 `data/campuses/hanyang-seoul`을 바꿔 넣기 → 작업 → 폴더 올리기** 순서로 한다. "바뀐 파일"이 예상보다 많으면 올리지 않는다(오래된 폴더로 덮어쓰는 것을 막기 위해).
3. 저장소의 `data/campuses/hanyang-seoul`은 앱 내장(폴백) 지도다. APK를 만들기 전에 서버 지도를 내려받아 바꿔 넣고 커밋한다.

## 그 밖의 명령

`npm test`(값 변환·지도 파일·현장 사진 zip 테스트), `npm run typecheck`, `npm run build`(배포용 `dist/`, 매핑 편집기 `dist/map/` 포함), `npm run build:admin`(관리자 웹만).

## 배포 (팀이 쓰는 주소)

https://campo-admin.pages.dev — Cloudflare Pages(Direct Upload). 빌드한 `dist/`를 대시보드에 올리는 방식이라 **push·병합해도 자동으로 바뀌지 않는다.**

갱신 순서:
1. 최신 코드에서 `npm run build` (`.env.local`의 URL·공개 키가 `dist/`와 `dist/map/`에 들어간다. 비밀 키는 넣지 않는다. 처음이면 "처음 한 번"의 저장소 맨 위 `npm install`부터)
2. Cloudflare → Workers & Pages → `campo-admin` → Create deployment → `dist` 폴더 업로드

Direct Upload 프로젝트는 나중에 Git 연결로 바꿀 수 없다. 자동 배포가 필요하면 새 Pages 프로젝트를 만들어 저장소를 연결한다(저장소 주인 권한 필요).

## 관리자 계정

- Supabase **Authentication → Users → Add user**(Auto Confirm User 체크)로 만들고, SQL Editor에서 `profiles`에 `admin`으로 넣는다.
  ```sql
  insert into public.profiles (id, role)
  select id, 'admin' from auth.users
  where lower(email) = lower('이메일')
  on conflict (id) do update set role = 'admin';
  ```
  SQL Editor는 한 행도 안 들어가도 `Success`를 보여 주므로, `select u.email, p.role from auth.users u left join public.profiles p on p.id = u.id;`로 `admin`인지 확인한다.
- 팀은 공용 관리자 계정 하나를 쓴다. 계정 정보는 저장소에 적지 않는다(D에게 문의).
- Supabase 공개 가입(Allow new users to sign up)은 끈다. 관리자 계정은 위 방법으로만 만든다.

## 지금 범위에 없는 것

지점 id 검색 선택, 사진 관리.

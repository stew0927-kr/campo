# 축제 오버레이 (게이트 색·대기열 줄·부스 블록)

축제 기간에만 지도 위에 그리는 표시 자료를 지도 데이터와 분리한 파일과, 사진에서 그 초안을 자동으로 만드는 코드를 설명한다.
대상 독자: Phase 2(관리자 웹·편집기), Phase 3(앱) 작업자. 지금은 Phase 1~3이 모두 구현되어 있다.

## 왜 나눴나

대기열 줄은 사람이 걷는 길이 아니라 **줄이 늘어선 모양**이다. 지난 작업(`f08479a`, `5751c90`)에서는 편집기에서 그린 대기열 선이 `outdoor.geojson`의 보행 구간으로 들어가, 대기열이 길찾기 그래프의 일부가 되었다. 그러면

- 길찾기가 “대기열을 따라 걷는 길”을 안내하고(실제로는 통행이 막힌 곳), 검사에서 끊긴 지점·고립 지점 경고가 늘고,
- 대기열을 지도에서 고쳐도 앱의 길안내가 같이 흔들린다.

그래서 Phase 1에서 대기열 줄·게이트 색·부스 블록을 **표시 전용 오버레이**로 옮겼다. 길찾기는 `outdoor.geojson`의 지점·구간만 읽고, 오버레이는 지도 위에 색과 모양만 그린다.

## 파일

| 파일 | 내용 |
|---|---|
| `data/schema/festival-overlay.schema.json` | 파일 형식(JSON Schema 2020-12) |
| `packages/core/src/festival/types.ts` | 같은 형식의 TypeScript 타입 |
| `packages/core/src/festival/overlay.ts` | 검사·지도 Feature 변환·길이·저장 형식 |
| `packages/core/src/festival/base.ts` | `mergeFestivalCampus` — 일반 지도(`hanyang-seoul`) 최신 파일 위에 오버레이의 `nodes`/`edges`를 합쳐 축제 지도 한 벌을 만든다 |
| `packages/core/src/festival/fromDrawn.ts` | 이미 그린 대기열 선 → 오버레이 |
| `packages/core/src/festival/photo/*` | 사진 기반 자동 매핑 |
| `data/campuses/hanyang-seoul-festival/festival-overlay.json` | 지금의 축제 오버레이(그린 자료를 옮긴 초안 + 축제 전용 지점·구간) |
| `data/campuses/hanyang-seoul-festival/campus.json` | 축제 지도의 정체성(id·이름) 스텁. 서버 저장(`save_campus_map`)이 이 행을 요구하므로 지우지 않는다 |

### 축제 지도 = 일반 지도 최신 + 오버레이 (2026-12-12)

축제 폴더(`hanyang-seoul-festival`)는 **지도 데이터를 복제하지 않는다.** 예전에는 일반 지도의 `outdoor.geojson`·`connections.geojson`·건물 파일을 통째로 복사해 두어, 일반 지도를 고쳐도 축제 지도에는 반영되지 않았다. 지금은 폴더에 `campus.json`(스텁)과 `festival-overlay.json`만 있고, 축제 지도는 언제나 아래처럼 만든다.

```
hanyang-seoul(최신 campus.json·outdoor.geojson·connections.geojson·buildings/*) + festival-overlay.json(nodes/edges)
  ─ mergeFestivalCampus ─▶ 축제 지도 한 벌(campus.json의 id/name만 축제 것) ─ loadBundledCampus/parseCampus ─▶ 앱
```

- **앱 번들**: `scripts/bundle-campus.mjs`는 일반 지도 번들(`campus.generated.json`)과, **오버레이 한 파일만** 담은 축제 번들(`campus-festival.generated.json`)을 만든다. 앱은 일반 번들에 축제 번들의 오버레이를 `mergeFestivalCampus`로 합친 뒤 읽는다. 오버레이 한 파일짜리 축제 번들을 `loadBundledCampus`에 바로 넣지 않는다(`campus.json`이 없어 던진다).
- **서버**: 축제 reader(`createFestivalCampusMapReader`)는 `campus_id = hanyang-seoul`의 최신 지도 행과 `hanyang-seoul-festival`의 `festival-overlay.json` 행을 읽어 같은 방식으로 합친다.
- **관리자·편집기**: '한양대 서울 · 축제'를 열면 일반 지도 위에 오버레이를 보여 주고, 저장은 `festival-overlay.json` 한 파일만 한다(`p_prune`이 서버에 남아 있던 복제 `*.geojson` 행을 첫 저장 때 정리한다). 폴더 올리기도 축제에서는 `campus.json`·`festival-overlay.json`만 받는다.
- **검사**: `npm run validate`는 `outdoor.geojson` 없이 `festival-overlay.json`만 있는 폴더를 캠퍼스로 검사하지 않고, 오버레이의 스키마·뜻만 검사한다(`■ <폴더> — 축제 오버레이: 문제 N개`, 문제는 오류로 센다).

오버레이의 `gates`·`queues`·`booths`는 지도 데이터가 아니다. `@campo/core`의 `isCampusFile`·`parseCampus`는 이 파일을 읽지 않는다(파일 이름이 `campus.json`·`overrides.json`·`calibration.json`·`observations/*.jsonl`·`*.geojson`이 아님). 지도에 들어가는 것은 `mergeFestivalCampus`가 `outdoor.geojson`에 덧붙이는 `nodes`/`edges`뿐이다.

## 형식

```json
{
  "format": "campo-festival-overlay/1",
  "campus_id": "hanyang-seoul-festival",
  "festival_id": "orum-2026",
  "updated_at": "2026-12-02",
  "draft": true,
  "gates": [
    { "id": "gate-a", "label": "GATE A", "zone": "한양존", "color": "#FACC15",
      "node_id": "n_out_okpk39", "position": [127.045033554, 37.556354433] }
  ],
  "queues": [
    { "id": "queue-yellow", "gate_id": "gate-a", "label": "역사관 쪽 대기열",
      "color_name": "노랑", "color": "#FACC15", "width_m": 3,
      "from_node_id": "n_out_etkix7", "to_node_id": "n_out_okpk39",
      "segments": [
        { "type": "line", "coordinates": [[127.0452484, 37.5576447], [127.0452316, 37.5575624]] },
        { "type": "dashed_gap", "coordinates": [[127.0452316, 37.5575624], [127.0452, 37.5575]],
          "dot_radius_m": 0.8, "dash_m": 1.5, "gap_m": 1.2, "note": "공사 구간" }
      ] }
  ],
  "booths": [
    { "id": "booth-001", "name": "축구 유니폼", "category": "goods", "gate_id": null,
      "polygon": [[127.045, 37.556], [127.04505, 37.556], [127.04505, 37.55604], [127.045, 37.55604], [127.045, 37.556]],
      "review": true }
  ],
  "sources": [{ "kind": "drawn", "note": "편집기에서 그린 선을 옮김" }],
  "nodes": [
    { "id": "n_out_okpk39", "position": [127.0450335540001, 37.556354432943905], "name": "한양존 GateA", "node_type": "outdoor" }
  ],
  "edges": [
    { "id": "e_out_fstga", "from": "n_out_okpk39", "to": "n_out_d1jr1m",
      "coordinates": [[127.0450335540001, 37.556354432943905], [127.044992315, 37.556308059]] }
  ]
}
```

- **게이트**: `color`(#RRGGBB)로 구분한다. 같은 축제의 게이트끼리 색이 달라야 하고(검사에서 막음), 대기열은 그 게이트의 색으로 그린다.
- **대기열 구간**
  - `line`: 줄이 이어진 곳. 지도에 실선 띠(`width_m`, 기본 3 m)로 그린다.
  - `dashed_gap`: 통행 방해 등으로 줄이 끊긴 곳. `coordinates`마다 작은 점(`dot_radius_m`, 기본 0.8 m)을 찍고, 점 사이는 `dash_m`·`gap_m`(기본 1.5 m·1.2 m) 점선으로 잇는다.
- **부스**: 닫힌 링 폴리곤(첫 점 = 끝 점). 네모난 블록이면 꼭짓점 4개 + 닫는 점. `category`는 `food|goods|game|experience|stage|info|emergency|other`.
- `draft: true`는 사람이 편집기에서 확인하기 전이라는 뜻이고, `booths[].review: true`는 이름·종류를 사람이 정해야 한다는 뜻이다.
- **`nodes`/`edges`(선택)**: 축제에만 있는 지점(게이트·대기열 시작)과 그 지점을 일반 보행망에 잇는 구간이다. `mergeFestivalCampus`가 일반 지도 `outdoor.geojson`에 Point/LineString Feature로 덧붙여 길찾기가 게이트까지 안내할 수 있게 한다. 일반 지도에 같은 id가 이미 있으면 일반 지도가 이긴다. 지금 파일에는 지점 6개(게이트 3·대기열 시작 3)와 구간 6개(`e_out_fstga`…`e_out_fstsc`)가 있다.
- `node_id`(게이트)·`from_node_id`/`to_node_id`(대기열)는 **지도 지점 id**다. 오버레이는 이 지점을 길찾기 목적지로 쓸 수 있게 가리키기만 하고, 줄의 모양과 길찾기는 서로 영향을 주지 않는다.

## 코드

`@campo/core`의 루트에서 모두 내보낸다(`packages/core/src/festival/index.ts`).

```ts
import {
  parseFestivalOverlay,     // 스키마 + 뜻 검사 → { overlay, problems }
  overlayProblems,          // 뜻 검사만
  overlayToFeatures,        // 지도에 그릴 Feature 모음(색·폭·점선·점 반지름 속성 포함)
  overlaySummary,           // 게이트·대기열·부스 수, 대기열 길이 합, 끊긴 곳 수, 게이트 색
  queuePolyline, queueLengthM, queueEndpoints,
  formatFestivalOverlay,    // 저장용 텍스트(id 정렬, 좌표 7자리, 좌표 배열은 한 줄)
  overlayFromDrawnQueues,   // 그린 선 → 오버레이
  draftOverlayFromPhoto,    // 사진 → 오버레이 초안
  fitImageToMap,            // 기준점 → 사진↔지도 변환(닮음·아핀·호모그래피)
} from '@campo/core';
```

`overlayToFeatures`가 주는 Feature의 `properties.layer`:

| layer | geometry | 쓰는 속성 |
|---|---|---|
| `festival-gate` | Point | `color`, `label`, `gate_id` |
| `festival-queue-line` | LineString | `color`, `width_m`, `queue_id`, `gate_id` |
| `festival-queue-gap` | LineString | `color`, `dash_m`, `gap_m`, `queue_id`, `gate_id` |
| `festival-queue-dot` | Point | `color`, `dot_radius_m`, `queue_id` |
| `festival-booth` | Polygon | `color`, `label`, `category`, `review` |

MapLibre에서는 `line-dasharray`(dash/gap을 화면 픽셀로 환산), `circle-radius`(dot_radius_m 환산)로 그리면 된다.
앱(Phase 3)은 여기에 `color_dim`(고르지 않은 게이트의 저채도 색)과 `dim`(0/1)을 더해, 고른 게이트의 줄만 선명하게 그린다.

## 지금의 초기 자료(그린 선 옮기기)

`festival-overlay.json`의 게이트 3곳·대기열 3줄은 진우님이 축제 지도에 그려 둔 지점과 선을 옮긴 것이다.

| 대기열 | 게이트 | 안내 이미지 색 | 시작 지점 | 길이 |
|---|---|---|---|---|
| `queue-orange` | GATE B | 주황 `#F97316` | `n_out_5bi5v6` (한양존 GateB 대기열 시작) | 약 150 m |
| `queue-yellow` | GATE A | 노랑 `#FACC15` | `n_out_etkix7` (한양존 GateA 대기열 시작) | 약 470 m |
| `queue-purple` | GATE C | 보라 `#A855F7` | `n_out_gbebq7` (프렌즈존 GateC 대기열 시작) | 약 209 m |

- 게이트 색은 안내 이미지의 줄 색(노랑=GATE A, 주황=GATE B, 보라=GATE C)을 그대로 썼다. 그래야 앱의 축제 안내(대기열 색 이름)와 지도가 같은 색을 말한다.
- 그린 선은 보행 구간을 따라 그려져 있어 중간에 실제 보행로를 지난다. 옮길 때는 그 당시 그래프에서 시작 지점→게이트 최단 경로(같은 좌표)를 그대로 떠서 한 줄(`line`)로 담았다.
- 주황 줄은 그린 선이 게이트에서 약 0.1 m 앞(지점 `n_out_jnk36o`)에서 끝나 있어, 마지막 점을 게이트 좌표에 붙였다. 나머지 두 줄은 게이트에 정확히 닿아 있다.
- `booths`는 아직 비어 있다. 앱의 부스 자료에는 지도 지점이 없고(`nodeId: null`), 부스 블록을 그린 자료도 없다. Phase 2에서 사진 자동 매핑으로 만들거나 편집기에서 직접 그린다.

### 지도(`outdoor.geojson`)에서 바뀐 것

- 그린 대기열 전용 지점 18곳과 구간 26개를 지웠다(대기열 줄이 보행 그래프에 섞여 있던 부분).
- 게이트 3곳·대기열 시작 3곳 지점은 그대로 두고, 각 지점을 가장 가까운 기존 보행 지점에 잇는 짧은 연결 구간 6개를 더했다(`e_out_fstga`…`e_out_fstsc`, 5~39 m, `source: "estimate"`). 이 연결은 현장 확인이 필요한 추정이다.
- 그 결과 축제 지도는 일반 지도의 보행망을 그대로 쓰고, 게이트·대기열 시작 지점만 더한 모양이 된다. 대기열 시작→게이트 길찾기는 여전히 되지만(보행로를 따라), 이제 그 길은 대기열 모양이 아니라 보행로다.

## 사진 기반 자동 매핑

### 흐름

1. **기준점** — 사진과 지도에서 모두 아는 점(주변 건물 모서리)을 2~4곳 이상 찍는다. 2곳이면 닮음변환, 3곳이면 아핀변환, 4곳 이상이면 호모그래피(비스듬히 찍은 사진의 원근)를 최소제곱으로 맞춘다. 결과에 기준점 오차(`residualM`)가 함께 나오고, 3 m를 넘으면 확인하라는 경고가 붙는다.
2. **줄 따라가기** — 게이트 색(`rgb`)마다 칠해진 픽셀 덩어리를 찾아(8방향 연결) 줄의 중심을 따라 점의 차례로 만든다. 사진에서 줄이 끊겨 있으면 덩어리가 따로 나오므로, 초안 만들기가 같은 색의 가까운 줄을 게이트에서 먼 쪽부터 이어 붙이며 **끊긴 곳은 `dashed_gap`**(양 끝 점 + 점선)으로 만든다.
3. **건물 벽에 맞추기** — 줄의 점이 건물 외곽선 1.5 m 안이면 벽 위로 붙인다(대기열은 보통 건물·담을 따라 선다).
4. **부스 블록** — 부스 색으로 칠한 덩어리의 볼록 껍질을 감싸는 가장 작은 직사각형을 찾아(회전 포함) 폴리곤으로 옮기고, 가장 가까운 건물 벽 방향으로 돌려 그 벽에 나란히 붙인다. 사각형 모양(직각·변 길이)은 유지한다.
5. **초안 파일** — `draft: true`, 부스는 `review: true`. 이름·부스 번호처럼 사진에서 확실하지 않은 것은 비워 둔다(지어내지 않는다).

```ts
const result = draftOverlayFromPhoto(image, {
  campus_id: 'hanyang-seoul-festival',
  festival_id: 'orum-2026',
  frame: localFrame(campus.center),        // 캠퍼스 중심의 국소 미터 평면
  buildings: [{ id, name, ring }],         // 주변 건물 외곽선(Position[])
  gates: [{ id: 'gate-a', label: 'GATE A', color: '#FACC15', node_id: 'n_out_okpk39',
            position: [127.0450, 37.5564] }],
  anchors: [{ image: [412, 688], map: [127.0450, 37.5564], building_id }],
  queueColors: [{ key: 'yellow', gate_id: 'gate-a', rgb: [250, 204, 21], color_name: '노랑' }],
  boothColors: [{ key: 'goods', rgb: [0, 150, 150], category: 'goods' }],
});
// result.overlay  → 그대로 저장하면 festival-overlay.json
// result.warnings → 사람이 확인할 것들(기준점 오차, 못 찾은 색, 너무 멀리 끊긴 줄, 너무 작은 블록)
```

`image`는 `{ width, height, data }`(RGBA 4바이트, 행 순서)다. 브라우저에서는 `<canvas>`의 `getImageData()` 결과를 그대로 넣으면 된다. 외부 API·인터넷을 쓰지 않으므로 사진이 밖으로 나가지 않는다.

### Phase 2(관리자 웹 / 편집기)에서 할 일

2026-12-02에 편집기(packages/editor)와 관리자 웹(admin/)에 붙였다. 아래 "Phase 2 구현"이 실제 동작이다.

## Phase 2 구현(2026-12-02, feat/festival-separate-map)

### 여는 곳

- PC 편집기: `npm run editor` 뒤 주소에 `?campus=hanyang-seoul-festival`을 붙이면 축제 캠퍼스 폴더를 연다(`?campus=`는 원래 있던 규칙).
- 관리자 웹(배포본): 매핑 탭 위쪽 **캠퍼스** 고르기에서 `한양대 서울 · 축제`를 고르면 그 캠퍼스의 지도 편집 화면(`/map/?campus=hanyang-seoul-festival`)과 파일 올리기·내려받기가 열린다. 캠퍼스를 바꾸면 편집 화면이 새로 열리므로 저장하지 않은 편집이 있으면 먼저 저장하라고 묻는다.
- 편집기 툴바 오른쪽의 **축제 꺼짐/켜짐** 단추가 토글이다. 기본은 꺼짐이라 평소 지도 편집(지점·길·건물)을 방해하지 않고, 켜야 지도에 게이트·대기열 줄·부스 블록이 그려지고 클릭·끌기를 받는다.

### 화면

- 오른쪽의 **축제 오버레이** 카드: 요약(게이트·대기열·부스 수), 저장 전 고칠 문제, 확인할 것(초안, 이름 없는 부스), 되돌리기/다시 하기, 초안 확인 완료, 사진으로 초안 만들기, 게이트·부스 추가, 게이트/대기열/부스 목록과 고른 것의 값 입력.
- 지도 표시: 대기열은 게이트 색 띠(`width_m`을 줌에 맞춰 화면 픽셀로 환산), 끊긴 곳(`dashed_gap`)은 점선과 점, 부스는 반투명 블록(확인 필요는 더 옅게), 게이트는 색 원. 꺼져 있으면 자료가 비어 아무것도 그리지 않는다.
- 지도 편집: 고른 대기열 구간·부스의 꼭짓점을 끌어 옮기고, 변을 우클릭하면 그 자리에 꼭짓점이 늘고 꼭짓점을 우클릭하면 준다(부스는 꼭짓점 3개 미만이 되지 않게 막는다). 대기열은 구간 단위로 실선 ↔ 끊긴 곳을 바꾸고 가운데 꼭짓점에서 둘로 나눌 수 있다. 대기열의 이웃 구간이 맞닿은 끝점을 옮기면 이웃도 같이 따라가 줄이 끊기지 않는다.
- 새 게이트: "게이트 추가"를 누르고 지도를 클릭하면 그 자리에 게이트가 생긴다(색은 아직 안 쓴 색). 새 부스: "부스 추가(지도)"를 누르고 사각형의 두 모서리를 차례로 찍으면 그 블록이 부스가 된다. 고른 부스 안을 끌면 부스가 통째로, 꼭짓점을 끌면 그 점만 움직인다(패널의 ↑↓←→ 0.5 m 단추도 있다). 지운 부스·대기열·게이트는 되돌리기로 돌아온다.

### 사진 → 초안 → 미세 수정

1. 카드의 **사진으로 초안 만들기**에서 배치도 사진을 고른다(브라우저에서 긴 변 1600 px로 줄여 읽고, 사진은 밖으로 나가지 않는다).
2. 사진 위에서 건물 모서리를 2~4곳 찍고, 각 점의 **지도에서**를 누른 뒤 지도의 같은 모서리를 누른다(초록 = 지도 자리까지 정함).
3. 부스를 종류별 색으로 칠한 배치도면 **부스 색**에 그 색과 종류를 더한다. 대기열 색은 게이트 색을 그대로 쓴다(사진의 줄 색 = 게이트 색이어야 찾는다).
4. **초안 만들기** → `draftOverlayFromPhoto`가 만든 초안(경고 포함)이 바로 지도와 목록에 뜨고, 그대로 끌어 고친 뒤 저장한다. 초안은 항상 `draft: true`, 부스는 `review: true`이며, **초안 확인 완료**가 둘을 끈다.

### 저장

- `Ctrl+S` 또는 저장 단추가 지도 파일과 함께 `festival-overlay.json`을 쓴다. 텍스트는 core `formatFestivalOverlay`(id 정렬·좌표 7자리)로 만들고 `updated_at`은 저장한 날로 채운다. 저장을 막는 문제(`overlayProblems`)가 있으면 저장 전에 멈추고 이유를 보여 준다.
- PC 편집기는 이 PC의 `data/campuses/<캠퍼스>/festival-overlay.json`에, 관리자 웹 `/map/`(서버 빌드)은 `campus_map_files`의 `path = 'festival-overlay.json'` 행에 쓴다.
- 서버 경로 규칙: 편집기 개발 서버 `CAMPUS_PATH`, 편집기 `storage.ts`·관리자 `admin/src/lib/campusFiles.ts`의 `MAP_PATH`, DB check와 `save_campus_map()`(`supabase/migrations/0008_festival_overlay_file.sql`이 0006을 넓힌다)이 같은 규칙을 쓴다. `p_prune`은 `*.geojson`만 지우므로 오버레이 파일은 지도 저장에 지워지지 않는다.
- 초안 파일을 앱에 그대로 내보내려면 사람이 확인해 `draft: false`로 저장해야 한다(자동 초안은 언제나 draft다).

### 남은 것

- 편집기에서 초안을 확인해 `draft: false`로 저장하는 일은 사람이 해야 한다(앱은 지금 초안도 그리되 화면에 '확인 전 초안'이라고 알린다 — 아래 Phase 3).

## Phase 3 구현(2026-12-02, feat/festival-separate-map) — 앱

### 오버레이가 앱까지 오는 길

- 앱 번들: `scripts/bundle-campus.mjs`가 `festival-overlay.json`을 `assets/campus-festival.generated.json`에 담는다(일반 지도 번들에는 없다). 2026-12-12부터 축제 번들에는 **이 파일 하나만** 있고, 앱이 일반 번들과 `mergeFestivalCampus`로 합친다(위 "축제 지도 = 일반 지도 최신 + 오버레이"). `loadBundledCampus`는 `isCampusFile`로 걸러 오버레이를 지도로는 읽지 않는다.
- 서버: `apps/app/src/campus/remote.ts`의 `MAP_PATH`가 `festival-overlay.json`을 받아들인다(0008의 check와 같은 규칙). 서버에 오버레이가 있으면 **서버 것**, 없으면 **앱 번들 것**을 쓴다(`readFestivalOverlay`). 오버레이만 새로 올려도 앱을 다시 켜면 반영된다.
- 읽기·검사: `src/features/festival/overlay.ts`가 core `parseFestivalOverlay`로 검사하고, 문제가 있으면 그리지 않고 안내 줄을 남긴다. 훅은 `src/hooks/useFestivalOverlay.ts`.

### 지도에 그리는 방법

- `overlayToFeatures`의 Feature에 앱이 두 속성을 더한다: `color_dim`(저채도 색)과 `dim`(0/1). 게이트 색·폭·점선 설정은 그대로 쓴다.
- 레이어(`src/features/map/festivalLayers.ts`, `CampusMap.tsx`의 `app-festival` 소스): 부스 면(반투명, 확인 필요는 더 옅게) → 부스 테두리 → 대기열 실선 띠(`width_m`을 배율에 맞춰 화면 픽셀로 환산) → 끊긴 곳 점선(`line-dasharray`) → 끊긴 곳의 작은 점(`dot_radius_m` 반지름, 흰 테두리) → 게이트 원. 소스는 늘 마운트해 두고(자료가 없으면 빈 모음) 레이어 순서를 첫 프레임부터 지킨다.
- 게이트 이름표는 React Native 마커(색 점 + `GATE A`)라서 지도를 돌려도 수평으로 읽힌다.
- **게이트별 색**: GATE A 노랑 `#FACC15`, GATE B 주황 `#F97316`, GATE C 보라 `#A855F7` — 오버레이 파일의 색을 그대로 쓴다(앱에 색을 따로 적지 않는다).
- **선택 강조**: 게이트(또는 그 대기열) 하나가 골라지면 그 게이트의 Feature만 `dim: 0`(선명·불투명 0.9), 다른 게이트의 줄·점·블록은 `dim: 1`(저채도 색, 불투명 0.32, 조금 가늘게). 아무 게이트도 고르지 않은 전체 보기에서는 모두 `dim: 0`이다. 고른 게이트는 (1) 경로의 출발·도착 지점이 가리키는 게이트(축제 탭의 게이트 찾기·대기열 동선) 또는 (2) 지도에서 누른 게이트다. 지도에서 게이트·줄을 누르면 그 게이트 카드(대기열 색 이름·약 몇 m, 출발지로/도착지로)가 뜨고, 길찾기 결과 화면에서는 줄만 바뀌어 대기열끼리 비교된다.

### 어디에 그리는가(검색 분리와 같은 규칙)

- `지도`·`길찾기` 탭의 평소 화면에는 오버레이가 **뜨지 않는다**. 축제 탭에서 부스·게이트·동선·무대를 눌러 그 지도로 들어왔을 때(`festivalRoute`)만 그린다.
- 축제 탭의 부스 배치도(`BoothMap`)에도 게이트 줄·부스 블록을 그린다(전체 보기).
- 지도 검색: `src/features/festival/config.ts`의 `FESTIVAL_SEARCH_ENABLED`(지금 `false`)가 꺼져 있으면 게이트·대기열 시작 지점은 **검색되지 않는다**(축제 지도에서도). 축제 기간에만 `true`로 바꿔 켠다. 평소 지도 검색은 그대로다(그 지점 자체가 일반 지도에 없다).
- 초안: `FESTIVAL_OVERLAY_SHOW_DRAFT`(지금 `true`)가 켜져 있으면 `draft: true` 오버레이도 그리고, 시트에 "확인 전 초안입니다"를 함께 띄운다. `false`로 바꾸면 사람이 확인해 저장한 오버레이만 앱에 보인다.

### 확인한 것

- `node scripts/bundle-campus.mjs` → `assets/campus-festival.generated.json`에 `festival-overlay.json` 포함(축제 36개 파일, 일반 35개).
- `test/festivalOverlay.test.ts`: 번들 포함·서버 우선/번들 폴백·깨진 파일·초안 처리, 게이트 색 3종과 저채도 색, 선택 시 `dim`/`color_dim`, 전체 보기, `line`↔`dashed_gap`(점선+점)·부스 폴리곤, 지점 id→게이트, 검색 분리(스위치 on/off), 미터→픽셀 보간식과 레이어 paint.

## 축제 토글·부스 도구·부스 날짜별 정보(2026-12-03, claude/festival-toggle-booths)

### 앱 메인 지도 `축제` 토글(apps/app)

- 홈 위쪽 칩 줄(가장 가까운 화장실 옆)과 출발·도착/경로 화면에 `축제` 칩이 있다. **앱을 켤 때는 늘 꺼져 있고**, 켜면 지도·경로·장소가 축제 지도(`hanyang-seoul-festival`) 기준이 되고 오버레이를 그린다.
- 축제 탭에서 무대·부스·게이트·대기열 길찾기를 누르면 **자동으로 켜지고**, 메인 지도로 와서 바로 길찾기를 시작한다(출발은 지금 고른 출발지 또는 내 위치). 예전의 "다른 화면으로 가면 축제 지도를 끈다"는 동작은 없앴다 — 끄는 것은 칩으로만 한다. 끌 때 출발·도착이 일반 지도에 없는 축제 전용 지점이면 그 경로를 닫는다.
- **레이어 순서**: 축제 소스(`app-festival`: 부스·부스 테두리·대기열 띠·끊긴 점선·점·게이트)는 건물·길·3D 층·경로선·안내선 **위**, 건물 이름·장소 점 아래다. MapLibre는 레이어를 마운트할 때 맨 위에 더하므로, **모든 소스·레이어를 첫 프레임부터 늘 마운트해 두고 자료만 바꾼다**(쓰지 않을 때는 빈 모음). 그래서 JSX 순서가 곧 그리는 순서다(바닥 길·건물 → 경로·안내선 → 축제 → 건물 이름 → 장소 점). 실내 층을 보는 동안은 축제 자료를 비운다. (2026-12-03 수정: 예전에는 조건부로 마운트하고 `beforeId="app-festival-booth"`로 끼웠는데, 실내 층에서 나오면 보행 면·길 레이어가 다시 마운트되며 맨 위로 올라가 경로선과 대기열 줄을 덮었다. 검수: `apps/app/test/uiHarness`의 `CampusMap layer order` 시나리오.)
- **게이트 강조**: 고른 게이트 = 지도에서 누른 게이트 → 경로 출발·도착 지점 id가 가리키는 게이트·대기열(`gateIdForNodes`) → 출발·도착 이름(`gateIdForName`, 지점이 없는 게이트를 좌표 장소로 찾은 경우). 토글이 경로 중에 꺼지지 않으므로 길찾기 동안 그 게이트·대기열만 선명하고 나머지는 저채도·반투명이다.
- **무대 등 이름 찾기**: 축제 탭 목적지에 지점 id가 없으면 `festivalNodeFor`가 오버레이 `places`(이름·별칭, 괄호 앞뒤 이름 "메인 무대(노천극장)" → "메인 무대"·"노천극장") → 부스 이름 → 게이트 이름 순으로 찾고, 자리만 있으면 가장 가까운 바깥 보행 지점(150 m 안)을 쓴다. **지금 축제 지도 데이터에는 무대 자리가 없으므로**, 편집기에서 축제 장소(메인 무대)를 더해 저장해야 "검색 결과 없음" 없이 안내된다.
- 부스 블록을 누르면 아래 시트(`features/festival/BoothSheet.tsx`)가 뜬다: 날짜 칩(1일차·2일차·3일차, 처음은 오늘, 축제 기간 밖이면 1일차), 제목, 운영일, 위치. 상세(글·사진)가 있을 때만 ▾가 보이고 누르면 시트가 커져 블로그처럼 스크롤해 읽는다. 고르는 규칙은 `features/festival/boothInfo.ts`.

### 오버레이 `places`(형식 추가, optional)

```json
"places": [{ "id": "stage-1", "label": "메인 무대(노천극장)", "aliases": ["노천극장"], "kind": "stage", "node_id": null, "position": [127.0447, 37.5581] }]
```

지도에는 그리지 않고 이름 찾기에만 쓴다. 비어 있으면 파일에 쓰지 않아 기존 파일 글은 바뀌지 않는다. 같은 id는 검사에서 막는다.

### 편집기 부스 도구(packages/editor, 축제 켜짐일 때)

- 부스를 누르면 고르고, 안쪽을 끌면 옮긴다. **Shift+클릭**으로 더하거나 빼고, **Shift+끌기**로 상자 안 부스를 고른다(Ctrl/⌘를 같이 누르면 더하기). 여러 개를 고른 채 그중 하나를 끌면 함께 움직인다.
- 고른 부스 카드: 각도 넣기·±1°/±15° 회전(여럿이면 묶음 가운데 기준), 이웃 방향에 맞추기, 가로·세로(m), **자동 정렬**(간격 기본 0.5 m, 퍼진 방향으로 한 줄·같은 각도), 여러 개 지우기.
- **마그넷**(기본 켜짐): 끄는 동안 이웃 부스 변·대기열 줄(기준선)·건물 벽에 0.6 m 안이면 붙는다. 끄는 동안 Alt를 누르면 잠시 꺼진다.
- **장소에 배치표 사진으로 부스 만들기**: 장소 이름(한마당·학생회관 앞·신소재공학관 앞…: 축제 장소·건물 이름·부스 구역에서 찾고, "앞"이면 건물 외곽선에서 캠퍼스 중심 쪽 벽 바깥 6 m) 또는 지도 클릭으로 자리를 정하고, 배치표 사진을 붙여 블록 색을 고르면 사진 블록을 그 둘레에 같은 배치로 만든다(축척 = 블록 긴 변 중앙값 → 부스 한 칸 폭, 건물 앞이면 가장 가까운 벽 방향으로 돌림). 만든 부스는 `review: true`이고 함께 골라진 채라 바로 끌고 돌린다.
- **축제 장소**: 이름·별칭과 지도 자리를 넣는다(메인 무대 등).
- 계산은 core `festival/booths.ts`(순수 함수), 오버레이 단위 편집은 editor `model/festivalBooths.ts`.

### 부스 날짜별 정보(supabase · admin · app)

- 표 `festival_booth_entries`(`supabase/migrations/0009_festival_booth_entries.sql`): `festival_id`, `booth_key`(오버레이 booth id), `day_id`(null = 모든 날 기본값), `closed`, `title`, `body`(jsonb 블록 배열 `[{type:'text',text}|{type:'image',url,width,height,caption}]`), `is_published`. 축제·부스·날짜마다 한 줄(유니크). 공개 읽기는 자기 `is_published`와 부모 축제가 공개된 줄만, 관리자는 `is_admin()`.
- 상세 사진 버킷 `festival-booth-photos`: 공개 읽기, WebP만, 2 MB. 관리자 웹이 브라우저에서 긴 변 1600 px WebP로 줄여 `<축제 id>/<부스 id>/<내용 지문>.webp`로 올린다.
- 관리자 웹 축제 화면에서 축제를 고르면 「부스 날짜별 정보」 카드가 나온다: 부스 목록(서버 축제 지도의 `festival-overlay.json`에서), 모든 날 기본 제목·상세, 날마다 "기본값과 같음 / 이날만 다르게 / 이날 운영 안 함", 글 문단·사진 블록 추가·순서 바꾸기·지우기. 규칙은 `admin/src/lib/boothEntries.ts`.
- 앱은 이 표를 콘텐츠와 따로 읽는다(`createBoothEntriesReader`): 표가 없거나 읽지 못해도 다른 콘텐츠는 그대로이고 부스 시트는 이름·위치만 보인다.

## 한계

- 사진 인식은 **색으로 구분되는** 줄·블록만 찾는다. 같은 색을 두 게이트가 쓰면 구분하지 못하므로, 안내 이미지처럼 게이트마다 다른 색이어야 한다.
- 글자·부스 이름·번호는 읽지 않는다(OCR 없음). 이름은 사람이 채운다.
- 사진이 심하게 휘었거나 색이 바랜 경우 기준점 오차가 커진다. 경고가 뜨면 기준점을 다시 찍거나 편집기에서 손으로 고친다.
- 자동 초안은 언제나 `draft: true`다. 사람이 확인하기 전에는 앱에 그대로 내보내지 않는다.
- 휴대폰 원본 사진(수천만 화소)을 그대로 넣으면 느리고 메모리를 많이 쓴다. 긴 변 2000 px 정도로 줄여서 넣으면 충분하다(색 덩어리와 모양만 보므로 사진 해상도를 크게 잃지 않는다).

## 레이어 순서 수정·예시 부스(2026-12-03, claude/admiring-einstein-ytio2u)

- **증상(실기기)**: 길찾기 경로선과 축제 대기열 줄이 건물·다리·보행 면 뒤로 가려져 끊겨 보였다.
- **원인**: 베이스맵(`src/map/style.ts`)에는 3D(`fill-extrusion`) 레이어가 없다. 문제는 `CampusMap.tsx`의 조건부 마운트였다. MapLibre RN(Android `MLRNLayer.insertLayer`)은 `beforeId` 없는 레이어를 마운트할 때 스타일 맨 위에 더하는데, `app-outdoor-plazas`(불투명 보행 면)·`app-outdoor-ways`가 `buildingId === null`일 때만 마운트되어 실내 층에서 나오는 순간 경로·축제·이름 레이어 위로 올라갔다. `beforeId={FESTIVAL_BOTTOM}`로 끼우던 레이어들도 마운트될 때마다 그 묶음의 맨 위로 들어가, 나중에 나타난 건물 강조가 경로선을 덮을 수 있었다.
- **수정**: 모든 소스·레이어를 늘 마운트하고 자료만 바꾼다(`EMPTY`). `beforeId`는 줌 단계마다 생기고 없어지는 건물 이름 레이어에만 남겨 늘 마운트된 `app-place-dots` 아래에 끼운다(`NAMES_BELOW`).
- **축제 부스 누르기**: 부스 Feature에도 가까운 게이트의 `gate_id`가 붙으므로, 게이트가 있는 부스를 누르면 부스 시트 대신 게이트가 골라졌다. `festivalPressTarget`이 부스를 먼저 본다.
- **예시 데이터**: `festival-overlay.json`에 부스 `booth-mallang-slime`(말랑하냥 : 수제 슬라임 공방, 애지문·사자상 앞, 4 m × 3 m, GATE C)과 장소 `stage-main`(메인 무대(노천극장))을 넣었다(자리는 대략, 편집기에서 확인). 날짜별 상세 예시는 `supabase/examples/festival_booth_mallang.sql`(README 참고).

## 한마당 주점 천막 13칸(2026-12-04, feat/hanmadang-pub-booths)

hyu_festival 인스타그램 「한마당 주점」 배치표 **DAY 1(2026-10-01, 13팀)·DAY 2(2026-10-02, 11팀)** 를 지도에 옮겼다.

- **블록**: 5 m × 3 m 천막 13칸. `id`는 무리별로 `booth-hanmadang-a1…a3`(한마당 광장 서쪽 가장자리를 따라 남동으로 내려가는 비스듬한 줄), `b1`(그 줄 북동쪽 한 칸), `c1…c5`(광장 북동 팔·학생회관·88계단 쪽의 다섯 칸), `d1`(우체국 바로 위 포장 길 한 칸), `e1…e3`(학생복지관 서쪽 광장 회랑의 세로 줄). 모두 `zone: "한마당 주점"`, `category: "food"`, 색은 한 가지 차분한 값(`#A16207`)으로 맞췄다(부스마다 색이 돌아가며 바뀌지 않게).
- **이름표**: 같은 천막 자리를 1일차와 2일차에 다른 팀이 쓴다. 편집기 목록과 앱 이름표에서 칸을 바로 알아보도록 `name`에 두 날을 함께 적는다(`1일차 11. 20학번이즈백 · 2일차 9. 20학번이즈백`, 2일차에 쉬는 자리는 `2일차 휴무`). `number`는 비운다. 날짜별 「번호. 팀 이름」은 `festival_booth_entries`(`supabase/examples/festival_hanmadang_pubs.sql`)에 넣는다 — 앱 부스 시트의 `1일차`·`2일차` 칩이 그 줄을 고른다(`features/festival/boothInfo.ts`).
- **2일차에 쓰지 않는 두 자리**(`d1`·`e3`)는 2일차 줄을 `closed`로 넣어 시트가 「이날은 운영하지 않습니다」로 안내한다.
- **자리**: 사람이 배치표를 보고 대략 잡았다(`sources`의 photo 항목). 천막은 모두 **한마당 광장 폴리곤**(`outdoor.geojson`의 `kind: "plaza"` — OSM 「한마당」 표지 노드가 들어 있는 폴리곤) **안**에 선다. 12칸은 폴리곤 가장자리에서 0.5 m 넘게 안쪽이고, 7번(`d1`)만 광장 밖 우체국 위 포장 길에 있다(가장자리에서 3 m 안). 건물 폴리곤(`buildings/*/building.geojson`)과 겹치는 칸은 없고, 천막끼리 0.5 m·건물 벽에서 1 m 이상 떨어져 있다. `apps/app/test/hanmadangPubs.test.ts`가 광장 안 포함·겹침·간격·크기와 날짜별 이름표를 검사한다(빌드 전 확인: `npm test`).
- **정정(2026-12-04)**: 처음에는 한마당 폴리곤을 피해야 할 잔디로 보고 천막을 광장 동쪽(나무 위)에 두었다. 위성지도에서 그 초록 폴리곤이 천막이 서는 한마당 광장 자체임을 확인해, 13칸을 모두 광장 안(7번은 광장 가장자리 길)으로 옮겼다.
- 파일은 `draft: true`로 둔다. 편집기(축제 켜짐)에서 자리를 확인한 뒤 저장하면 `draft`가 꺼진다.

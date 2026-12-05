# CAMPO UX 하네스·구조 변경 감사 브리프 (클로드 코드 Opus용)

> **복붙용 프롬프트 (클로드 코드에서 이 한 줄로 시작)**
>
> ```
> docs/ux-audit-brief.md 를 읽고 그 기준대로 이 저장소의 UX 시뮬레이션 하네스와 2a/2b 변경을 감사해 줘. 판정은 유지/수정/갈아엎음으로 파일·영역별로 내리고, 갈아엎을 때는 새 브랜치(feat/ux-sim-v2, feat/ux-structure-v2)에서만 해. main 병합은 절대 하지 마. 커밋은 user.name "윤준혁", user.email "355222057+stew0927-kr@users.noreply.github.com", 메시지 끝에 "Co-Authored-By: Claude <noreply@anthropic.com>" 을 붙여.
> ```

이 문서는 **사람이 쓴 요청서**이고, 감사자는 이 문서의 기준으로 판정한다. 감사 결과는 아래 "판정 형식"으로 같은 문서 끝에 덧붙이거나 별도 `docs/ux-audit-result.md`로 남긴다.

## 0. 배경

- 목적: 캠포 앱에 "AI 사용자 UX 시뮬레이션"(에이전트가 실제 화면을 한 스텝씩 눌러 보며 막힘·죽은 길·발견 불가를 찾는 것)을 붙이고, 1라운드 결과로 S1·S2만 고치고, 화면 골격을 재편하는 것.
- 이 환경에는 클로드 CLI가 없어 서브에이전트가 직접 작성했다. **그래서 구조 감사가 필요하다.**
- 브랜치: `feat/ux-sim`(PR #84, 하네스) → `fix/ux-sim-round1`(PR #85, 1라운드 수정·데이터) → `feat/ux-structure`(2b, PR 예정).

## 1. 감사 대상

| 영역 | 파일 |
| --- | --- |
| 하네스 | `apps/app/test/uxSim/agent.mjs`, `session.mjs`, `tasks.md`, `README.md`, `runs/`(gitignore) |
| 문서·스킬 | `docs/ux-simulation.md`, `.claude/skills/ux-simulation/SKILL.md` |
| 2a 앱 변경 | `apps/app/src/features/map/MapChrome.tsx`(빈 결과 대안), `features/festival/FestivalScreen.tsx`(카드 탭·분류 곳 수), `features/essay/EssayScreen.tsx`, `features/events/EventsScreen.tsx` |
| 2a 데이터 | `data/campuses/hanyang-seoul-festival/festival-overlay.json`(food→experience), `supabase/examples/festival_overlay_category_experience.sql`, 테스트 `festivalBoothRows.test.ts`·`hanmadangPubs.test.ts` |
| 2b 구조 | `features/festival/FestivalScreen.tsx`(상단 재배치·상세 3블록), `features/map/MapScreen.tsx`·`MapChrome.tsx`(주변 시설 메뉴), `apps/app/test/uiHarness/check.mjs`, `apps/app/test/appLaunchPolish.test.ts` |
| 규칙 | `AGENTS.md` 커밋 작성자 3줄 |

## 2. 감사 기준과 판정 근거

각 항목마다 **무엇을 보면 판정할 수 있는지**를 적었다. 파일을 열고 함수·테스트 이름으로 확인한다.

### 기준 1 — 하네스 구조

| 체크 | 보는 곳 | 통과 기준 |
| --- | --- | --- |
| CLI 하위명령 일관성 | `agent.mjs`의 `commands` 객체, `parseFlags` | init/act/note/report/summary/done/failed/status/stop이 같은 인자 규칙을 쓰고, 알 수 없는 인자는 실패한다 |
| 책임 분리 | `agent.mjs` vs `session.mjs` | 관찰·조작·세션 수명은 `session.mjs`, 기록·집계·리포트는 `agent.mjs`. 섞여 있으면 지적 |
| 상태 저장 안전성 | `RUNS` 경로, `latest` 파일, `index.ndjson` | 두 실행이 동시에 돌 때 `latest`가 서로를 덮어쓰는 문제가 있는지(`init` 후 다른 run을 `--run` 없이 조작) |
| 실패 시 정리 | `play()`의 try/finally, `startServer().stop` | 예외가 나도 브라우저·Vite가 남지 않는가. (이 환경은 프로세스가 남지 않지만 일반 환경에선 중요) |
| 실행 모델 | `play()`의 재생 루프 | 명령마다 세션을 다시 세우는 재생 모델이 문서(`docs/ux-simulation.md`)와 일치하는가, 비용이 설명됐는가 |
| 테스트 고정 | `apps/app/test/uxSim/` 아래 테스트 유무 | **하네스 자체를 고정하는 단위 테스트가 없다**(현재 report/summary 로직은 수동 실행으로만 검증). 필요 여부 판정 |
| 스크롤 단위 | `applyAction`의 `scroll` | `--pages` 소수(0.4)를 지원하지만 기본 0.7화면이라 긴 목록을 지나친다(2b 재측정에서 실제 발생). 기본값·문서 개선 권고 |

### 기준 2 — 재현성

| 체크 | 보는 곳 | 통과 기준 |
| --- | --- | --- |
| 같은 과제 재실행 기록 | `runs/<id>/run.json`, `steps.ndjson`, `step-NNN.json` | 실행 id가 초 단위로 유일하고, `summary`가 실행별 지표를 다시 계산하는가 |
| 스크린샷 경로 규칙 | `capture()` | `step-NNN.png` 0채움 3자리 고정, `report`의 링크가 실행 폴더 기준 상대경로인가 |
| 판정 일관성 | `metrics()` | 반복 화면·잘못 누름·첫 진전 계산이 문서의 정의와 같은가 |
| 예시 데이터 고정 | `openApp()` (연결 정보 없음 → 데모) | 오프라인 데모로 고정돼 같은 결과가 나오는가, 서버 상태에 따라 달라질 수 있는 부분이 문서에 적혔는가 |

### 기준 3 — 앱 아키텍처 준수

| 체크 | 보는 곳 | 통과 기준 |
| --- | --- | --- |
| 순수 계층 | `features/festival/boothRows.ts`(React import 없음), `features/map/model.ts` | 2a/2b가 순수 계층을 건드리지 않았는가(카운트·라벨 계산이 화면 파일에 들어가도 되는지) |
| 화면 단위 분리 | `FestivalScreen.tsx`(415→약 430줄), `MapScreen.tsx`(1100줄) | 새 블록(무엇/어디/언제)이 별도 컴포넌트로 빠져야 하는가, `MapScreen`의 시설 메뉴 상태가 화면 파일에 있어도 되는가 |
| 기존 계약 유지 | `TABS`, `useScreenBack`, 접근성 role/label | 라벨을 바꿔 하네스 시나리오가 깨진 곳이 없는가(`전체 (13)` 중복 사건) |
| 데이터 규칙 | `packages/core/src/festival/types.ts`의 `BOOTH_CATEGORIES` | `experience`가 허용값인지, 구역 이름을 그대로 둔 판단이 맞는지 |
| `main` 병합 금지 | 브랜치·PR | 지켜졌는가 |

### 기준 4 — 중복·죽은 코드

| 체크 | 보는 곳 | 통과 기준 |
| --- | --- | --- |
| 안 쓰는 옵션 | `agent.mjs` 플래그(`--all`, `--json`, `--steps`) | 실제로 쓰이지 않는 플래그·분기 |
| 중복 문구 | `FestivalScreen` 상세(위치/운영일), `SourceNotice` 반복 | 같은 정보가 한 화면에 두 번 나오는 곳 |
| 문서 불일치 | `docs/ux-simulation.md`·`SKILL.md` vs 실제 명령 | 문서에 있는데 동작하지 않는 명령, 반대 |
| 죽은 코드 | `BoothMeta` 미사용 import, `View`/`Button` 미사용 | 린트·타입으로는 안 잡히는 미사용 |

## 3. 판정 형식

파일·영역별로 아래를 채운다.

```
### <파일 또는 영역>
판정: 유지 | 수정 | 갈아엎음
근거: (체크 항목 번호 + 구체적 줄/함수/테스트)
영향: (깨질 수 있는 다른 파일·테스트)
제안: (수정이면 패치 범위, 갈아엎음이면 새 구조 요약·새 브랜치 이름)
```

## 4. 하지 말 것

- **`main` 병합·직접 push 금지.**
- 기존 PR #84·#85를 닫지 말 것(대체되면 본문에 "v2로 대체됨"만 남긴다. 닫는 결정은 사용자).
- 실기기 검증을 했다고 쓰지 말 것. 하네스는 DOM 어댑터다.
- 돌려보지 않은 과제를 통과로 쓰지 말 것.

## 5. 참고 — 이번 라운드에서 이미 확인된 것

- 1라운드 21회 실행 결과: `reports/ux-sim/round1.md`
- 선행 실패(이 브랜치 이전부터): `apps/app/test/uiHarness/check.mjs`의 `walking preferences…`와 `layout 320x568 font 1.6` 두 시나리오 — 2a 이전 상태에서도 실패함을 stash로 확인.
- `npm test`(app): 43 files / 500 tests 통과. `tsc -p apps/app` 통과. (루트 전체 typecheck·`npm run validate`는 이 샌드박스의 Node 22.14 타입 스트리핑 한계로 미실행)

---
name: ux-simulation
description: Run CAMPO's AI user UX simulation — an agent walks the real app screens step by step (screenshot → tap → note), records where a persona gets stuck, and writes a report with metrics and a step table. Severity is judged by the reader, not by the tool. Use when the user asks to "UX 시뮬 돌려", to check discoverability/first-screen clutter, to compare the app before and after a UI change, or to find dead ends and unreachable destinations. This is a DOM-adapter harness, not a real-device test.
---

# CAMPO AI 사용자 UX 시뮬레이션

실제 앱 화면 컴포넌트를 `apps/app/test/uiHarness`의 DOM 어댑터로 띄우고, **내가(에이전트가) 스크린샷과 화면 관찰을 보고 한 스텝씩 직접 눌러 보는** 검수 루프다. 외부 LLM API 키가 필요 없다.

목적은 통계 예측이 아니라 **막힘·죽은 길·발견 불가·불필요한 단계** 찾기다. AI의 클릭 분포를 사람 분포처럼 쓰지 않는다.

## 언제 쓰는가

- 사용자가 "UX 시뮬레이션 돌려", "사용자가 이걸 찾을 수 있을까", "화면이 복잡한가"라고 할 때
- UI를 고친 뒤 **행동 수가 줄었는지** 비교할 때(같은 과제로 전/후 실행)
- 새 화면·탭을 만들었을 때 첫 화면에서 갈 수 있는 경로 수를 셀 때

쓰지 않는 때: 실기기 제스처·터치 크기·TalkBack·네이티브 지도 타일 검증(이 하네스가 못 한다), 서버 데이터 정합성 검사.

## 준비

```sh
# 1) 저장소 루트에서 의존성·앱 번들 확인
npm ci
node apps/app/scripts/bundle-campus.mjs        # assets/campus*.generated.json (커밋 안 됨)

# 2) Chromium 경로 (없으면 설치된 Chromium을 지정)
export CAMPO_CHROMIUM=/usr/bin/chromium
#    이 샌드박스처럼 시스템 라이브러리가 빠진 환경이면 추출해 둔 라이브러리를 붙인다:
export LD_LIBRARY_PATH=/workspace/.tooling/syslibs/root/usr/lib/x86_64-linux-gnu:/workspace/.tooling/syslibs/root/lib/x86_64-linux-gnu
```

`node`는 22 이상. 결과는 `apps/app/test/uxSim/runs/<runId>/`(gitignore)에, 보고서는 `reports/ux-sim/`에 쌓인다.
이 샌드박스처럼 명령 사이에 프로세스가 남지 않는 환경에서도 동작하도록, **명령마다 세션을 새로 만들고 그때까지의 행동을 재생**한다. 재생 비용은 스텝 수에 비례한다(스텝이 늘수록 느려진다: 1스텝 1~2초, 20스텝 10초 안팎).

재생은 **기록할 때의 화면 서명과 대상 요소를 대조**한다. 다르면 `replay diverged at step N`으로 그 실행을 실패로 끝낸다 — 엉뚱한 화면에서 나온 지표를 남기지 않기 위해서다. 그래서 `act`는 **`--run <id>`를 명시**하는 편이 안전하다(`init` 다음에는 생략하면 `latest`).

## 실행 프로토콜 (최대 25스텝)

1. `apps/app/test/uxSim/tasks.md`에서 **과제 1개 + 페르소나 1개**를 고른다. 과제의 성공 기준 한 줄을 `--goal`에 옮긴다.
   ```sh
   node apps/app/test/uxSim/agent.mjs init --task T1 --persona P1 --goal "한마당 주점 하나 골라 이름·번호·구역 확인" [--id round2-t1-p1] [--date 2026-12-05]
   ```
   - 시각은 기본 `2026-12-05T12:00:00+09:00`로 **고정**된다(실행마다 화면이 달라지지 않게). `--date 2026-11-21`처럼 바꾸면 그 날짜로 고정되고 `run.json`·보고서에 남는다.
2. 출력 JSON의 `screenshot`(PNG)을 **눈으로 열어** 보고, `texts`·`elements`로 누를 곳을 고른다.
   - `elements[i]` = `{i, role, label, x, y, w, h, on?, disabled?}`. `i`가 다음 명령의 인덱스다. 화면 밖·가려진 요소는 목록에 없고 개수만 `elementsHidden`에 있다.
   - 화면에 실제로 보이는 글자만 `texts`에 있다(접힌 아래 영역은 없다).
   - `maps[]`가 지도 대체물이 그린 개수(장소 핀·건물·부스·게이트)를 알린다. **지도가 비어 있으면 그 실행은 자동으로 실패 처리**된다 — 지도를 못 불러온 화면의 지표는 쓸 수 없기 때문이다.
3. 한 번에 **행동 하나**:
   ```sh
   node apps/app/test/uxSim/agent.mjs act --tap 10 --useful        # 처음 목적에 다가간 행동
   node apps/app/test/uxSim/agent.mjs act --type 14 "주점" --enter
   node apps/app/test/uxSim/agent.mjs act --back
   node apps/app/test/uxSim/agent.mjs act --scroll down [--pages 0.8] [--container 1]
   node apps/app/test/uxSim/agent.mjs act --long-press 12 --ms 800
   node apps/app/test/uxSim/agent.mjs act --at 195 620        # 좌표 클릭(지도 핀 등)
   node apps/app/test/uxSim/agent.mjs act --wait 800
   ```
   - 스크롤은 **화면 높이가 아니라 스크롤 컨테이너 보이는 높이** 기준이다(`--pages` 기본 0.8). 반쯤 열린 시트에서는 `--container`로 그 영역을 지정한다. 결과에 실제 이동량과 `끝`/`맨 위` 도달 여부가 남는다.
   - 모르는 플래그·명령이 받지 않는 플래그·행동 두 개를 한 번에 주면 **오류로 끝난다**(조용히 무시하지 않는다).
   - 헛짚었으면 `--mistake`, 처음 진전이면 `--useful`. 이 표시가 지표(잘못 누름·첫 진전 스텝)로 집계된다.
   - 판단이 막히면 `note`로 그 사실을 남긴다. **막힌 지점이 이 작업의 결과물**이다.
   ```sh
   node apps/app/test/uxSim/agent.mjs note --text "층을 먼저 고르라고 해서 화장실이 몇 층인지 모르는 사용자는 멈칫함"
   ```
4. 성공 기준을 화면에서 확인했으면 `done`, 25스텝을 넘기거나 도달하지 못했으면 `failed`:
   ```sh
   node apps/app/test/uxSim/agent.mjs done --reason "부스 상세에서 이름·7번·한마당 확인"
   node apps/app/test/uxSim/agent.mjs failed --reason "DAY2 주점 목록까지 가지 못함" --missing "부스 탭"
   ```
5. 보고서: `report` → `reports/ux-sim/<runId>.md`. 전체 표: `summary --out reports/ux-sim/roundN-table.md`.

### 페르소나를 바꿔 가며

같은 과제를 P1(첫 방문 신입생)·P2(2일차 재방문자)·P3(60대 학부모)로 각각 새 `init`으로 돌린다. **선택을 페르소나 규칙대로 다르게** 한다(예: P3는 영문·아이콘만 있는 버튼을 피하고 뒤로가기를 먼저 누른다). 세 결과의 차이가 "어느 화면이 누구에게 막히는지"다.

### 화면 크기·글씨

```sh
node apps/app/test/uxSim/agent.mjs init --task T1 --persona P3 --width 320 --height 568
node apps/app/test/uxSim/agent.mjs init --task T4 --persona P3 --font-scale 1.6
```
지원: 320×568 / 390×844 / 430×932, 글씨 1.6배. 그 밖의 항목(실제 터치 크기, 키보드, 노치)은 **미검증**으로 적는다.

## 절대 규칙

- **`main`에 직접 push·병합 금지.** 결과 수정은 브랜치 + PR로만.
- **측정하지 않은 것을 통과로 쓰지 않는다.** 돌리지 않은 과제는 "미실행"이라고 쓴다.
- 하네스는 DOM 어댑터다. 이미지 캡션·PR 본문에 **"하네스(DOM 어댑터) 렌더 · 실기기 미검증"**을 적는다. 실기기 스크린샷이라고 쓰지 않는다.
- 지도 대체 화면의 `검사:`·`검사용` 표시는 실제 앱에 없는 테스트 전용 컨트롤이다. **누르지도, 발견 실패로 기록하지도 않는다.**
- 클릭 분포를 인구 통계로 일반화하지 않는다.
- 데이터 스키마·Supabase·문구 데이터를 바꿔서 과제를 통과시키지 않는다. 데이터가 없어서 못 가는 것은 **그대로 실패로 기록**하고 원인을 "데이터"로 적는다.

## 결과를 고칠 때

1. `report`의 지표(행동 수·반복 화면·잘못 누름)와 메모에서 **원인**을 한 문장으로 쓴다.
2. 심각도는 **도구가 매기지 않는다**(`report`는 지표와 스텝 표만 만든다). 읽는 사람/에이전트가 정한다: **S1** 목적지에 도달 불가/오안내 · **S2** 도달은 하지만 3스텝 이상 더 필요하거나 절반이 헤맴 · **S3** 문구·위계가 헷갈림 · **S4** 다듬기.
3. S1·S2만 실제로 고친다. 범위는 UX(발견 가능성·계층·라벨·중복 문구·불필요한 단계)이고 스키마는 건드리지 않는다.
4. 시각 위계를 손볼 때는 `ui-ux-pro-max`(레이아웃·타이포 위계)와 `impeccable`(문구·여백·디테일)을 함께 불러 원칙을 적용하고, 적용한 원칙 2~3줄을 PR에 남긴다.
5. 고친 뒤 **같은 과제·페르소나로 다시 실행**해 행동 수 전/후를 표로 남긴다. 바뀐 화면은 `uiHarness` PNG를 before/after로 PR에 붙인다(DOM 어댑터 렌더 명시).
6. `npm test`, `npm run typecheck`를 통과시킨다.

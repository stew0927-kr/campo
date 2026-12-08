# AI 사용자 UX 시뮬레이션

에이전트(클로드 코드 등)가 **스크린샷을 보고 → 한 번 누르고 → 다시 보는** 방식으로 실제 앱 화면을 걸어 보는 스텝 단위 CLI다.
`../uiHarness`의 Vite + React DOM 어댑터 + Chromium을 그대로 쓰고, 외부 LLM API 키는 쓰지 않는다.

```sh
# 저장소 루트에서
node apps/app/scripts/bundle-campus.mjs
CAMPO_CHROMIUM=/usr/bin/chromium node apps/app/test/uxSim/agent.mjs init --task T1 --persona P1
node apps/app/test/uxSim/agent.mjs act --tap 4
node apps/app/test/uxSim/agent.mjs note --text "부스 탭이 첫 화면에 안 보임"
node apps/app/test/uxSim/agent.mjs done --reason "부스 상세에서 이름·번호 확인"
node apps/app/test/uxSim/agent.mjs report
```

| 명령 | 하는 일 |
| --- | --- |
| `init --task --persona [--goal] [--width --height --font-scale]` | 세션 시작, `step-000.png`·`step-000.json` |
| `act --tap <i>` / `--type <i> "글"` / `--back` / `--scroll <up\|down>` / `--long-press <i>` | 행동 1회 + 다음 스텝 기록 (`--mistake`·`--useful`) |
| `note --text "..."` | 판단·혼란 메모 |
| `report` | `reports/ux-sim/<runId>.md` |
| `summary [--out ...]` | 과제×페르소나 표 |
| `done` / `failed --reason --missing` | 결과 확정 |
| `status` / `stop` | 상태 확인 / 실행 종료 |

- 과제·페르소나: [`tasks.md`](tasks.md)
- 방법론·채점표·한계: [`docs/ux-simulation.md`](../../../../docs/ux-simulation.md)
- 클로드 코드 스킬: [`.claude/skills/ux-simulation/SKILL.md`](../../../../.claude/skills/ux-simulation/SKILL.md)

실행 기록(`runs/`)은 gitignore다. 하네스는 **DOM 어댑터**이므로 화면 PNG를 실기기 스크린샷으로 쓰지 않고,
네이티브 지도 제스처·터치 크기·TalkBack·GPS는 검증하지 않는다(실기기 미검증).

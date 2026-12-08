#!/usr/bin/env node
/**
 * CAMPO AI 사용자 UX 시뮬레이션 — 스텝 단위 CLI (테스트 전용)
 *
 * 에이전트(클로드 코드 등)가 스크린샷과 화면 관찰(step-NNN.json)을 보고 다음 행동을 고르는 방식이다.
 * 외부 LLM API 키가 필요 없다. 화면은 `test/uiHarness`의 DOM 어댑터가 띄우는 실제 앱 컴포넌트이며,
 * Android 실기기 렌더가 아니다.
 *
 *   node apps/app/test/uxSim/agent.mjs init --task T1 --persona P1 [--goal "..."] [--width 390 --height 844 --font-scale 1]
 *   node apps/app/test/uxSim/agent.mjs act  --tap 7 [--mistake] [--useful]
 *   node apps/app/test/uxSim/agent.mjs act  --type 3 "주점" [--enter]
 *   node apps/app/test/uxSim/agent.mjs act  --back | --scroll down --pages 1 | --wait 800 | --long-press 12
 *   node apps/app/test/uxSim/agent.mjs note --text "여기서 무엇을 눌러야 할지 모르겠음"
 *   node apps/app/test/uxSim/agent.mjs report
 *   node apps/app/test/uxSim/agent.mjs done | failed --reason "..." [--missing "버튼 이름"]
 *   node apps/app/test/uxSim/agent.mjs summary [--out reports/ux-sim/round1-table.md]
 *   node apps/app/test/uxSim/agent.mjs status | stop
 *
 * 실행 모델: 이 샌드박스는 명령 사이에 프로세스를 남길 수 없어서, 명령마다 세션을 새로 만들고
 * 지금까지의 행동을 파일(actions.ndjson)에서 순서대로 재생한 뒤 새 행동 하나를 적용한다.
 */
import { appendFile, readFile, writeFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';
import { ROOT, ensureDir, launchBrowser, openApp, observe, applyAction, capture, readJson, settle, startServer } from './session.mjs';

const RUNS = process.env.UXSIM_RUNS ? resolve(process.env.UXSIM_RUNS) : join(ROOT, 'apps/app/test/uxSim/runs');
const LATEST = join(RUNS, 'latest');
const argv = process.argv.slice(2);
const command = argv[0];
if (!command || command.startsWith('-')) fail('usage: agent.mjs <init|act|note|report|summary|done|failed|status|stop> [options]');

function fail(message, code = 1) {
  console.error(JSON.stringify({ ok: false, error: message }));
  process.exit(code);
}

/** Tiny flag parser: --flag value, --bool, and `--type 3 "text"` keeps its two values. */
function parseFlags(args) {
  const flags = {};
  const rest = [];
  for (let i = 0; i < args.length; i += 1) {
    const item = args[i];
    if (!item.startsWith('--')) { rest.push(item); continue; }
    const name = item.slice(2);
    const next = args[i + 1];
    if (name === 'type') { flags.type = [Number(next), args[i + 2] ?? '']; i += 2; continue; }
    if (name === 'at') { flags.at = [Number(next), Number(args[i + 2])]; i += 2; continue; }
    if (name === 'tap' || name === 'long-press' || name === 'ms' || name === 'pages' || name === 'width' || name === 'height' || name === 'steps') {
      flags[name] = Number(next); i += 1; continue;
    }
    if (name === 'font-scale') { flags.fontScale = Number(next); i += 1; continue; }
    if (name === 'scroll') { flags.scroll = next; i += 1; continue; }
    if (['mistake', 'useful', 'enter', 'all', 'json', 'back'].includes(name)) { flags[name] = true; continue; }
    flags[name] = next; i += 1;
  }
  return { flags, rest };
}

async function latestRunId() {
  try { return (await readFile(LATEST, 'utf8')).trim(); } catch { return null; }
}

async function loadRun(flags) {
  const id = flags.run ?? (await latestRunId());
  if (!id) fail('no run yet: run `init` first');
  const dir = join(RUNS, id);
  const run = await readJson(join(dir, 'run.json'));
  if (!run) fail(`run not found: ${id}`);
  const actions = (await readFile(join(dir, 'actions.ndjson'), 'utf8').catch(() => ''))
    .split('\n').filter(Boolean).map((line) => JSON.parse(line));
  return { ...run, dir, actions };
}

async function appendAction(run, action) {
  await appendFile(join(run.dir, 'actions.ndjson'), `${JSON.stringify(action)}\n`, 'utf8');
  run.actions.push(action);
}

/** Rebuild the session from the recorded actions, then apply `action` and save the new step. */
async function play(run, action, extra = {}) {
  const logPath = join(run.dir, 'server.log');
  const server = await startServer(logPath);
  const browser = await launchBrowser();
  const page = await browser.newPage({ viewport: { width: run.width, height: run.height } });
  page.setDefaultTimeout(8000);
  const consoleErrors = [];
  page.on('pageerror', (error) => consoleErrors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(`console: ${message.text().slice(0, 200)}`); });
  try {
    await openApp(page, server.url, run);
    for (const previous of run.actions) {
      await observe(page); // re-tag elements so index-based actions resolve on this fresh session
      try {
        await applyAction(page, previous);
      } catch {
        // A re-render can drop the temporary markers; re-tag once and retry the same index.
        await observe(page);
        await applyAction(page, previous);
      }
      await settle(page);
    }
    await observe(page);
    const started = Date.now();
    let result = null;
    if (action) {
      try {
        result = await applyAction(page, action);
      } catch {
        await observe(page);
        result = await applyAction(page, action);
      }
    }
    await settle(page, action?.type === 'scroll' ? 320 : 200);
    const record = await capture(page, run, run.actions.length + (action ? 1 : 0), action, {
      ...extra, elapsedMs: action ? Date.now() - started : 0, consoleErrors: [...consoleErrors],
    });
    const stepPath = join(run.dir, `step-${String(record.step).padStart(3, '0')}.json`);
    await appendFile(join(run.dir, 'steps.ndjson'), `${JSON.stringify({ step: record.step, action: record.action, activeTab: record.activeTab, dialog: record.dialog, screenshot: record.screenshot, mistake: record.mistake, useful: record.useful })}\n`, 'utf8');
    return { record, result, stepPath };
  } finally {
    await browser.close().catch(() => undefined);
    await server.stop();
  }
}

function summarise(record, result, stepPath) {
  return {
    ok: true,
    runId: record.runId,
    step: record.step,
    action: record.action,
    activeTab: record.activeTab,
    dialog: record.dialog,
    scrollY: record.scrollY,
    result,
    consoleErrors: record.consoleErrors,
    screenshot: join(record.screenshot ? runPath(record.runId, record.screenshot) : ''),
    stepJson: stepPath,
    texts: record.visibleTexts.map((line) => line.text),
    elements: record.elements.map((el) => ({
      i: el.index, role: el.role, label: el.label, x: el.bbox.x, y: el.bbox.y, w: el.bbox.w, h: el.bbox.h,
      ...(el.selected ? { on: true } : {}), ...(el.disabled ? { disabled: true } : {}),
    })),
    offScreenElements: record.elementsOffScreen,
    scrollable: record.scrollable,
  };
}

const runPath = (id, file) => join(RUNS, id, file);

async function commandInit(flags) {
  const task = flags.task ?? fail('init needs --task <slug>');
  const persona = flags.persona ?? fail('init needs --persona <slug>');
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  const id = flags.id ?? `${task}-${persona}-${stamp}`;
  const dir = await ensureDir(join(RUNS, id));
  const run = {
    id, task, persona, dir, actions: [],
    goal: flags.goal ?? null,
    width: flags.width ?? 390, height: flags.height ?? 844, fontScale: flags.fontScale ?? 1,
    startedAt: new Date().toISOString(), status: 'running', reason: null, missing: null,
  };
  await writeFile(join(dir, 'run.json'), `${JSON.stringify({ ...run, dir: undefined }, null, 1)}\n`, 'utf8');
  await writeFile(join(dir, 'actions.ndjson'), '', 'utf8');
  const { record, stepPath } = await play(run, null);
  await writeFile(LATEST, id, 'utf8');
  console.log(JSON.stringify(summarise(record, null, stepPath), null, 1));
}

async function commandAct(flags) {
  const run = await loadRun(flags);
  if (run.status !== 'running') fail(`run ${run.id} is ${run.status}; start a new run with init`);
  let action;
  if (flags.tap !== undefined) action = { type: 'tap', index: flags.tap };
  else if (flags['long-press'] !== undefined) action = { type: 'long-press', index: flags['long-press'], ms: flags.ms ?? 800 };
  else if (flags.type) action = { type: 'type', index: flags.type[0], text: flags.type[1], enter: Boolean(flags.enter) };
  else if (flags.at) action = { type: 'click', x: flags.at[0], y: flags.at[1] };
  else if (flags.back) action = { type: 'back' };
  else if (flags.scroll) action = { type: 'scroll', direction: flags.scroll, pages: flags.pages ?? 1 };
  else if (flags.wait !== undefined) action = { type: 'wait', ms: Number(flags.wait) };
  else fail('act needs one of --tap <i>, --type <i> <text>, --back, --scroll <up|down>, --wait <ms>, --long-press <i>');
  if (run.actions.length >= (flags.max ?? 25)) fail(`step limit reached (${run.actions.length}); mark the run done or failed`);
  const extra = { mistake: Boolean(flags.mistake), useful: Boolean(flags.useful) };
  const { record, result, stepPath } = await play(run, action, extra);
  await appendAction(run, action);
  if (flags.note) await addNote(run, flags.note, record.step);
  console.log(JSON.stringify(summarise(record, result, stepPath), null, 1));
}

async function addNote(run, text, step) {
  const notes = await readJson(join(run.dir, 'notes.ndjson'), []);
  await appendFile(join(run.dir, 'notes.ndjson'), `${JSON.stringify({ step, text, at: new Date().toISOString() })}\n`, 'utf8');
  return notes;
}

async function commandNote(flags) {
  const run = await loadRun(flags);
  const text = flags.text ?? fail('note needs --text "..."');
  const step = run.actions.length;
  await appendFile(join(run.dir, 'notes.ndjson'), `${JSON.stringify({ step, text, at: new Date().toISOString() })}\n`, 'utf8');
  console.log(JSON.stringify({ ok: true, runId: run.id, step, note: text }));
}

async function commandFinal(flags, status) {
  const run = await loadRun(flags);
  const meta = await readJson(join(run.dir, 'run.json'));
  const updated = { ...meta, status, reason: flags.reason ?? null, missing: flags.missing ?? null, endedAt: new Date().toISOString() };
  await writeFile(join(run.dir, 'run.json'), `${JSON.stringify(updated, null, 1)}\n`, 'utf8');
  if (flags.note) await appendFile(join(run.dir, 'notes.ndjson'), `${JSON.stringify({ step: run.actions.length, text: flags.note })}\n`, 'utf8');
  console.log(JSON.stringify({ ok: true, runId: run.id, status, reason: updated.reason, steps: run.actions.length }));
}

/* ---------- reports ---------- */

function screenKeyText(record) {
  return createHash('sha1').update(record.visibleTexts.slice(0, 40).map((line) => line.text).join('|')).digest('hex').slice(0, 10);
}

async function loadSteps(run) {
  const dir = run.dir ?? join(RUNS, run.id);
  const lines = (await readFile(join(dir, 'steps.ndjson'), 'utf8').catch(() => '')).split('\n').filter(Boolean);
  const steps = [];
  for (const line of lines) {
    const index = JSON.parse(line);
    const full = await readJson(join(dir, `step-${String(index.step).padStart(3, '0')}.json`));
    if (full) steps.push(full);
  }
  return steps;
}

async function loadNotes(run) {
  return (await readFile(join(run.dir ?? join(RUNS, run.id), 'notes.ndjson'), 'utf8').catch(() => '')).split('\n').filter(Boolean).map((line) => JSON.parse(line));
}

function metrics(steps) {
  const actions = steps.slice(1).map((step) => step.action);
  const keys = steps.map(screenKeyText);
  const repeats = keys.filter((key, index) => keys.slice(0, index).includes(key)).length;
  let stuck = 0;
  for (let i = 1; i < keys.length; i += 1) if (keys[i] === keys[i - 1]) stuck += 1;
  const firstUseful = steps.find((step) => step.useful)?.step ?? null;
  return {
    actions: actions.length,
    taps: actions.filter((a) => a.type === 'tap').length,
    types: actions.filter((a) => a.type === 'type').length,
    backs: actions.filter((a) => a.type === 'back').length,
    scrolls: actions.filter((a) => a.type === 'scroll').length,
    wrongTaps: steps.filter((step) => step.mistake).length,
    repeatedScreens: repeats,
    stuckSteps: stuck,
    firstUseful,
  };
}

async function commandReport(flags) {
  const run = await loadRun(flags);
  const meta = await readJson(join(run.dir, 'run.json'));
  const steps = await loadSteps(meta);
  const notes = await loadNotes(meta);
  const m = metrics(steps);
  const out = flags.out ?? join(ROOT, 'reports/ux-sim', `${meta.id}.md`);
  await ensureDir(join(ROOT, 'reports/ux-sim'));
  const row = (step) => {
    const action = step.action.type === 'tap' ? `tap #${step.action.index}`
      : step.action.type === 'click' ? `click ${step.action.x},${step.action.y}`
      : step.action.type === 'type' ? `type #${step.action.index} "${step.action.text}"`
      : step.action.type === 'long-press' ? `long-press #${step.action.index}` : step.action.type;
    const screen = [step.activeTab ? `탭:${step.activeTab}` : '', step.dialog ? '다이얼로그' : '', step.visibleTexts[0]?.text ?? ''].filter(Boolean).join(' / ');
    const flag = [step.mistake ? '잘못 누름' : '', step.useful ? '진전' : ''].filter(Boolean).join('·');
    return `| ${step.step} | ${action} | ${screen.slice(0, 70).replace(/\|/g, '/')} | ${flag} | [png](${step.screenshot}) |`;
  };
  const md = [
    `# ${meta.id}`,
    '',
    `- 과제: **${meta.task}**${meta.goal ? ` — ${meta.goal}` : ''}`,
    `- 페르소나: **${meta.persona}**`,
    `- 화면: ${meta.width}×${meta.height}, 글씨 배율 ${meta.fontScale}`,
    `- 결과: **${meta.status === 'done' ? '성공' : meta.status === 'failed' ? '실패' : meta.status}**${meta.reason ? ` — ${meta.reason}` : ''}${meta.missing ? ` (못 찾은 요소: ${meta.missing})` : ''}`,
    '- 렌더: 하네스(DOM 어댑터) 렌더 · **실기기 미검증**',
    '',
    '## 지표',
    '',
    '| 항목 | 값 |',
    '| --- | --- |',
    `| 행동 수(초기 화면 제외) | ${m.actions} |`,
    `| 탭 / 입력 / 뒤로 / 스크롤 | ${m.taps} / ${m.types} / ${m.backs} / ${m.scrolls} |`,
    `| 잘못 누른 횟수 | ${m.wrongTaps} |`,
    `| 같은 화면이 다시 나온 스텝 | ${m.repeatedScreens} |`,
    `| 직전과 똑같은 화면이 이어진 스텝 | ${m.stuckSteps} |`,
    `| 첫 진전 행동 스텝 | ${m.firstUseful ?? '표시 없음'} |`,
    '',
    '## 스텝',
    '',
    '| 스텝 | 행동 | 화면 | 표시 | 스크린샷 |',
    '| --- | --- | --- | --- | --- |',
    ...steps.map(row),
    '',
    notes.length ? '## 메모(마찰 지점)' : '',
    ...notes.map((note) => `- step ${note.step}: ${note.text}`),
    '',
  ].filter((line) => line !== null).join('\n');
  await writeFile(out, `${md}\n`, 'utf8');
  console.log(JSON.stringify({ ok: true, runId: meta.id, report: out, metrics: m }));
}

async function readTaskCatalog() {
  const file = join(ROOT, 'apps/app/test/uxSim/tasks.md');
  const text = await readFile(file, 'utf8').catch(() => '');
  const block = /```json\s*([\s\S]*?)```/.exec(text);
  if (!block) return { tasks: [], personas: [] };
  try { return JSON.parse(block[1]); } catch { return { tasks: [], personas: [] }; }
}

async function commandSummary(flags) {
  const { tasks, personas } = await readTaskCatalog();
  const ids = (await readFile(join(RUNS, 'index.ndjson'), 'utf8').catch(() => ''))
    .split('\n').filter(Boolean).map((line) => JSON.parse(line).id);
  const runs = [];
  for (const id of [...new Set(ids)].sort()) {
    const meta = await readJson(join(RUNS, id, 'run.json'));
    if (!meta) continue;
    const steps = await loadSteps(meta);
    runs.push({ meta, metrics: metrics(steps), notes: await loadNotes(meta) });
  }
  const outcome = (meta) => meta.status === 'done' ? '성공' : meta.status === 'failed' ? '실패' : meta.status;
  const lines = [
    '| 과제 | 페르소나 | 화면 | 결과 | 행동 | 탭 | 입력 | 뒤로 | 반복 화면 | 잘못 누름 | 첫 진전 | 못 찾은 요소 |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...runs.map(({ meta, metrics: m }) => `| ${meta.task} | ${meta.persona} | ${meta.width}×${meta.height}@${meta.fontScale} | ${outcome(meta)} | ${m.actions} | ${m.taps} | ${m.types} | ${m.backs} | ${m.repeatedScreens} | ${m.wrongTaps} | ${m.firstUseful ?? '-'} | ${meta.missing ?? '-'} |`),
    '',
    '### 과제 × 페르소나 (측정 여부)',
    '',
    `| 과제 | ${personas.map((p) => p.id).join(' | ')} |`,
    `| --- | ${personas.map(() => '---').join(' | ')} |`,
    ...tasks.map((task) => `| ${task.id} ${task.title} | ${personas.map((p) => {
      const found = runs.filter((run) => run.meta.task === task.id && run.meta.persona === p.id);
      return found.length ? found.map((run) => outcome(run.meta)).join(', ') : '미실행';
    }).join(' | ')} |`),
    '',
  ];
  const md = lines.join('\n');
  if (flags.out) { await ensureDir(join(ROOT, 'reports/ux-sim')); await writeFile(flags.out, `${md}\n`, 'utf8'); }
  console.log(JSON.stringify({ ok: true, runs: runs.length, table: md }));
}

async function commandStatus() {
  const run = await loadRun({});
  console.log(JSON.stringify({ ok: true, run: { id: run.id, task: run.task, persona: run.persona, status: run.status }, steps: run.actions.length, actions: run.actions }));
}

async function commandStop(flags) {
  const run = await loadRun(flags);
  const meta = await readJson(join(run.dir, 'run.json'));
  if (meta.status === 'running') await writeFile(join(run.dir, 'run.json'), `${JSON.stringify({ ...meta, status: 'stopped', endedAt: new Date().toISOString() }, null, 1)}\n`, 'utf8');
  await rm(LATEST, { force: true });
  console.log(JSON.stringify({ ok: true, runId: run.id, stopped: true }));
}

/** Every init appends to an index so `summary` can find runs without a directory scan. */
const originalInit = commandInit;
async function commandInitIndexed(flags) {
  await originalInit(flags);
  const id = (await latestRunId());
  await appendFile(join(RUNS, 'index.ndjson'), `${JSON.stringify({ id, at: new Date().toISOString() })}\n`, 'utf8');
}

const { flags } = parseFlags(argv.slice(1));
const commands = {
  init: commandInitIndexed,
  act: commandAct,
  note: commandNote,
  report: commandReport,
  summary: commandSummary,
  status: commandStatus,
  stop: commandStop,
  done: (f) => commandFinal(f, 'done'),
  failed: (f) => commandFinal(f, 'failed'),
};
const handler = commands[command];
if (!handler) fail(`unknown command: ${command}`);
await handler(flags);

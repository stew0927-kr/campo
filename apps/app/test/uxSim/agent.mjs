#!/usr/bin/env node
/**
 * CAMPO AI 사용자 UX 시뮬레이션 — 스텝 단위 CLI (테스트 전용)
 *
 * 에이전트(클로드 코드 등)가 스크린샷과 화면 관찰(step-NNN.json)을 보고 다음 행동을 고르는 방식이다.
 * 외부 LLM API 키가 필요 없다. 화면은 `test/uiHarness`의 DOM 어댑터가 띄우는 실제 앱 컴포넌트이며,
 * Android 실기기 렌더가 아니다.
 *
 *   node apps/app/test/uxSim/agent.mjs init --task T1 --persona P1 [--goal "..."] [--date 2026-11-21]
 *        [--width 390 --height 844 --font-scale 1] [--id my-run]
 *   node apps/app/test/uxSim/agent.mjs act  --run <id> --tap 7 [--mistake] [--useful] [--note "..."]
 *   node apps/app/test/uxSim/agent.mjs act  --run <id> --type 3 "주점" [--enter]
 *   node apps/app/test/uxSim/agent.mjs act  --run <id> --at 120 640 | --back
 *   node apps/app/test/uxSim/agent.mjs act  --run <id> --scroll down [--pages 0.8] [--container 1]
 *   node apps/app/test/uxSim/agent.mjs act  --run <id> --wait 800
 *   node apps/app/test/uxSim/agent.mjs note --run <id> --text "여기서 무엇을 눌러야 할지 모르겠음"
 *   node apps/app/test/uxSim/agent.mjs report --run <id> [--out reports/ux-sim/my-run.md]
 *   node apps/app/test/uxSim/agent.mjs done --run <id> | failed --run <id> --reason "..." [--missing "버튼 이름"]
 *   node apps/app/test/uxSim/agent.mjs summary [--out reports/ux-sim/round1-table.md]
 *   node apps/app/test/uxSim/agent.mjs status [--run <id>] | stop [--run <id>]
 *
 * 실행 모델: 이 샌드박스는 명령 사이에 프로세스를 남길 수 없어서, 명령마다 세션을 새로 만들고
 * 지금까지의 행동을 파일(actions.ndjson)에서 순서대로 재생한 뒤 새 행동 하나를 적용한다.
 * 재생할 때 각 행동에 기록된 화면 서명·대상 요소를 대조하고, 다르면 그 실행을 실패로 끝낸다(지표를 믿기 위해서).
 *
 * 규칙(순수 함수)은 lib.mjs, 브라우저 조작은 session.mjs에 있다.
 */
import { appendFile, readFile, writeFile, rm } from 'node:fs/promises';
import { relative, join, resolve, dirname } from 'node:path';
import {
  ROOT, ensureDir, launchBrowser, openApp, observe, applyAction, capture, readJson, settle, startServer,
} from './session.mjs';
import {
  DEFAULT_DATE, DEFAULT_MAX_STEPS, UsageError, actionFromFlags, checkRunId, expectationFor, indexIds,
  isMapEmpty, metrics, normaliseDate, parseFlags, renderReport, renderSummary, verifyExpectation,
} from './lib.mjs';

const RUNS = process.env.UXSIM_RUNS ? resolve(process.env.UXSIM_RUNS) : join(ROOT, 'apps/app/test/uxSim/runs');
const LATEST = join(RUNS, 'latest');
const INDEX = join(RUNS, 'index.ndjson');
const argv = process.argv.slice(2);
const command = argv[0];

function fail(message, code = 1) {
  console.error(JSON.stringify({ ok: false, error: message }));
  process.exit(code);
}

if (!command) fail('usage: agent.mjs <init|act|note|report|summary|done|failed|status|stop> [options]');

let flags;
try {
  flags = parseFlags(command, argv.slice(1));
} catch (error) {
  if (error instanceof UsageError) fail(error.message);
  throw error;
}

async function latestRunId() {
  try { return (await readFile(LATEST, 'utf8')).trim(); } catch { return null; }
}

async function loadRun(useFlags = {}) {
  const id = useFlags.run ?? (await latestRunId());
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

async function markFailed(run, reason) {
  const meta = await readJson(join(run.dir, 'run.json'));
  await writeFile(join(run.dir, 'run.json'), `${JSON.stringify({ ...meta, status: 'failed', reason, endedAt: new Date().toISOString() }, null, 1)}\n`, 'utf8');
}

/**
 * 기록된 행동을 순서대로 재생해 지금 화면을 만든 뒤, 새 행동 하나를 적용하고 스텝을 저장한다.
 * 재생 중 화면 서명이나 대상 요소가 기록과 다르면 그 실행은 실패로 끝낸다(엉뚱한 화면의 지표를 남기지 않는다).
 */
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
    for (const [index, previous] of run.actions.entries()) {
      const observed = await observe(page);
      const mismatch = verifyExpectation(previous, observed);
      if (mismatch) throw new Error(`replay diverged at step ${index + 1}: ${mismatch}`);
      await applyAction(page, previous);
      await settle(page);
    }
    const observed = await observe(page);
    const started = Date.now();
    let result = null;
    if (action) {
      // 기록할 때의 기대값(화면 서명 + 대상 요소)을 행동에 붙인다. 인덱스가 화면에 없으면 여기서 실패한다.
      action.expect = expectationFor(action, observed);
      result = await applyAction(page, action);
    }
    await settle(page, action?.type === 'scroll' ? 320 : 200);
    const after = await observe(page);
    const mapEmpty = (after.maps ?? []).some((map) => isMapEmpty(map));
    const record = await capture(page, run, run.actions.length + (action ? 1 : 0), action, {
      observed: after,
      mapEmpty,
      result,
      elapsedMs: action ? Date.now() - started : 0,
      consoleErrors: [...consoleErrors],
      ...extra,
    });
    const stepPath = join(run.dir, `step-${String(record.step).padStart(3, '0')}.json`);
    await appendFile(join(run.dir, 'steps.ndjson'), `${JSON.stringify({ step: record.step, action: record.action, activeTab: record.activeTab, dialog: record.dialog, screenshot: record.screenshot, mistake: record.mistake, useful: record.useful, mapEmpty: record.mapEmpty })}\n`, 'utf8');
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
    expected: record.action?.expect ?? null,
    activeTab: record.activeTab,
    dialog: record.dialog,
    scrollY: record.scrollY,
    mapEmpty: record.mapEmpty,
    result,
    consoleErrors: record.consoleErrors,
    screenshot: join(runPath(record.runId, record.screenshot)),
    stepJson: stepPath,
    texts: record.visibleTexts.map((line) => line.text),
    elements: record.elements.map((el) => ({
      i: el.index, role: el.role, label: el.label, x: el.bbox.x, y: el.bbox.y, w: el.bbox.w, h: el.bbox.h,
      ...(el.selected ? { on: true } : {}), ...(el.disabled ? { disabled: true } : {}),
    })),
    elementsHidden: record.elementsHidden,
    scrollable: record.scrollable,
    maps: record.maps,
  };
}

const runPath = (id, file) => join(RUNS, id, file);

async function commandInit() {
  const task = flags.task ?? fail('init needs --task <slug>');
  const persona = flags.persona ?? fail('init needs --persona <slug>');
  const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  let id;
  let date;
  try {
    id = checkRunId(flags.id ?? `${task}-${persona}-${stamp}`);
    date = normaliseDate(flags.date ?? DEFAULT_DATE);
  } catch (error) {
    if (error instanceof UsageError) fail(error.message);
    throw error;
  }
  const dir = join(RUNS, id);
  const existing = await readJson(join(dir, 'run.json'));
  if (existing) fail(`run id already exists: ${id} (pick another --id or clean it up)`);
  await ensureDir(dir);
  const run = {
    id, task, persona, dir, actions: [],
    goal: flags.goal ?? null,
    width: flags.width ?? 390, height: flags.height ?? 844, fontScale: flags['font-scale'] ?? 1,
    date,
    startedAt: new Date().toISOString(), status: 'running', reason: null, missing: null,
  };
  await writeFile(join(dir, 'run.json'), `${JSON.stringify({ ...run, dir: undefined }, null, 1)}\n`, 'utf8');
  await writeFile(join(dir, 'actions.ndjson'), '', 'utf8');
  const { record, stepPath } = await play(run, null);
  await appendFile(INDEX, `${JSON.stringify({ id, at: new Date().toISOString() })}\n`, 'utf8');
  await writeFile(LATEST, id, 'utf8');
  console.log(JSON.stringify(summarise(record, null, stepPath), null, 1));
}

async function commandAct() {
  const run = await loadRun(flags);
  if (run.status !== 'running') fail(`run ${run.id} is ${run.status}; start a new run with init`);
  let action;
  try {
    action = actionFromFlags(flags);
  } catch (error) {
    if (error instanceof UsageError) fail(error.message);
    throw error;
  }
  const max = flags.max ?? DEFAULT_MAX_STEPS;
  if (run.actions.length >= max) fail(`step limit reached (${run.actions.length}); mark the run done or failed`);
  const extra = { mistake: Boolean(flags.mistake), useful: Boolean(flags.useful) };
  let played;
  try {
    played = await play(run, action, extra);
  } catch (error) {
    if (String(error.message).startsWith('replay diverged')) {
      await markFailed(run, error.message);
      fail(`${error.message} — 이 실행은 실패로 표시했다. init으로 새로 시작해라.`);
    }
    throw error;
  }
  const { record, result, stepPath } = played;
  await appendAction(run, action);
  if (record.mapEmpty) await markFailed(run, '지도 비어 있음(지도를 못 불러온 화면의 지표는 쓸 수 없다)');
  if (flags.note) await appendNote(run, flags.note, record.step);
  console.log(JSON.stringify(summarise(record, result, stepPath), null, 1));
}

async function appendNote(run, text, step) {
  await appendFile(join(run.dir, 'notes.ndjson'), `${JSON.stringify({ step, text, at: new Date().toISOString() })}\n`, 'utf8');
}

async function commandNote() {
  const run = await loadRun(flags);
  const text = flags.text ?? fail('note needs --text "..."');
  const step = run.actions.length;
  await appendNote(run, text, step);
  console.log(JSON.stringify({ ok: true, runId: run.id, step, note: text }));
}

async function commandFinal(status) {
  const run = await loadRun(flags);
  const meta = await readJson(join(run.dir, 'run.json'));
  const updated = { ...meta, status, reason: flags.reason ?? null, missing: flags.missing ?? null, endedAt: new Date().toISOString() };
  await writeFile(join(run.dir, 'run.json'), `${JSON.stringify(updated, null, 1)}\n`, 'utf8');
  if (flags.note) await appendNote(run, flags.note, run.actions.length);
  console.log(JSON.stringify({ ok: true, runId: run.id, status, reason: updated.reason, steps: run.actions.length }));
}

/* ---------- reports ---------- */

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

async function commandReport() {
  const run = await loadRun(flags);
  const meta = await readJson(join(run.dir, 'run.json'));
  const steps = await loadSteps(meta);
  const notes = await loadNotes(meta);
  const out = flags.out ?? join(ROOT, 'reports/ux-sim', `${meta.id}.md`);
  await ensureDir(dirname(out));
  // 스크린샷 링크는 보고서 파일 위치에서 실행 폴더로 가는 상대 경로여야 열린다.
  const imageBase = relative(dirname(out), meta.dir ? meta.dir : join(RUNS, meta.id)).replace(/\\/g, '/') || '.';
  const md = renderReport({ meta, steps, notes, imageBase });
  await writeFile(out, `${md}\n`, 'utf8');
  console.log(JSON.stringify({ ok: true, runId: meta.id, report: out, metrics: metrics(steps) }));
}

async function readTaskCatalog() {
  const file = join(ROOT, 'apps/app/test/uxSim/tasks.md');
  const text = await readFile(file, 'utf8').catch(() => '');
  const block = /```json\s*([\s\S]*?)```/.exec(text);
  if (!block) return { tasks: [], personas: [] };
  try { return JSON.parse(block[1]); } catch { return { tasks: [], personas: [] }; }
}

async function commandSummary() {
  const { tasks, personas } = await readTaskCatalog();
  const ids = indexIds(await readFile(INDEX, 'utf8').catch(() => ''));
  const runs = [];
  for (const id of ids.slice().sort()) {
    const meta = await readJson(join(RUNS, id, 'run.json'));
    if (!meta) continue;
    runs.push({ meta, metrics: metrics(await loadSteps(meta)) });
  }
  const md = renderSummary({ runs, tasks, personas });
  if (flags.out) { await ensureDir(dirname(flags.out)); await writeFile(flags.out, `${md}\n`, 'utf8'); }
  console.log(JSON.stringify({ ok: true, runs: runs.length, table: md }));
}

async function commandStatus() {
  const run = await loadRun(flags);
  console.log(JSON.stringify({ ok: true, run: { id: run.id, task: run.task, persona: run.persona, status: run.status, date: run.date }, steps: run.actions.length, actions: run.actions }));
}

async function commandStop() {
  const run = await loadRun(flags);
  const meta = await readJson(join(run.dir, 'run.json'));
  if (meta.status === 'running') await writeFile(join(run.dir, 'run.json'), `${JSON.stringify({ ...meta, status: 'stopped', endedAt: new Date().toISOString() }, null, 1)}\n`, 'utf8');
  // 다른 실행의 latest를 건드리지 않는다.
  if ((await latestRunId()) === run.id) await rm(LATEST, { force: true });
  console.log(JSON.stringify({ ok: true, runId: run.id, stopped: true }));
}

const commands = {
  init: commandInit,
  act: commandAct,
  note: commandNote,
  report: commandReport,
  summary: commandSummary,
  status: commandStatus,
  stop: commandStop,
  done: () => commandFinal('done'),
  failed: () => commandFinal('failed'),
};
const handler = commands[command];
if (!handler) fail(`unknown command: ${command}`);
await handler();

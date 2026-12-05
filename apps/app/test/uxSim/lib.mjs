/**
 * CAMPO AI 사용자 UX 시뮬레이션 — 순수 함수 (테스트 전용)
 *
 * 브라우저·파일에 손대지 않는 부분만 모았다: 인자 해석, 행동 만들기, 화면 서명, 재생 검증, 지표, 보고서 Markdown.
 * `lib.test.ts`가 Node에서 바로 고정한다.
 */
import { createHash } from 'node:crypto';

/** 고정 시계 기본값(한국 시간 정오). `init --date`로 바꾸고, 실행(run.json)에 저장해 재생 때도 같은 시각을 쓴다. */
export const DEFAULT_DATE = '2026-12-05T12:00:00+09:00';
/** 스크롤 한 번 = 대상 스크롤 컨테이너 보이는 높이 × 이 값. */
export const DEFAULT_SCROLL_PAGES = 0.8;
export const DEFAULT_MAX_STEPS = 25;

export class UsageError extends Error {}

/** 값 종류: string, number, bool, pair(숫자 2개), type(숫자 + 글자). */
const FLAG_KINDS = {
  run: 'string', task: 'string', persona: 'string', goal: 'string', id: 'string', date: 'string',
  width: 'number', height: 'number', 'font-scale': 'number',
  tap: 'number', 'long-press': 'number', ms: 'number', type: 'type', enter: 'bool', at: 'pair', back: 'bool',
  scroll: 'string', pages: 'number', container: 'number', wait: 'number',
  mistake: 'bool', useful: 'bool', note: 'string', max: 'number',
  text: 'string', out: 'string', reason: 'string', missing: 'string',
};

/** 명령마다 받는 플래그. 여기에 없는 플래그는 실패다. */
export const COMMAND_FLAGS = {
  init: ['task', 'persona', 'goal', 'id', 'width', 'height', 'font-scale', 'date'],
  act: ['run', 'tap', 'long-press', 'ms', 'type', 'enter', 'at', 'back', 'scroll', 'pages', 'container', 'wait', 'mistake', 'useful', 'note', 'max'],
  note: ['run', 'text'],
  report: ['run', 'out'],
  summary: ['out'],
  done: ['run', 'reason', 'missing', 'note'],
  failed: ['run', 'reason', 'missing', 'note'],
  status: ['run'],
  stop: ['run'],
};

const toNumber = (name, raw) => {
  if (raw === undefined || raw.startsWith('--')) throw new UsageError(`--${name} needs a number`);
  const value = Number(raw);
  if (!Number.isFinite(value)) throw new UsageError(`--${name} needs a number, got "${raw}"`);
  return value;
};

/**
 * 엄격한 플래그 해석. 모르는 플래그·명령이 받지 않는 플래그·값 없는 플래그·남는 위치 인자는 모두 UsageError.
 * 결과 키는 플래그 이름 그대로(`font-scale`, `long-press`)다.
 */
export function parseFlags(command, args) {
  const allowed = COMMAND_FLAGS[command];
  if (!allowed) throw new UsageError(`unknown command: ${command}`);
  const flags = {};
  for (let i = 0; i < args.length; i += 1) {
    const item = args[i];
    if (!item.startsWith('--')) throw new UsageError(`unexpected argument "${item}"`);
    const name = item.slice(2);
    const kind = FLAG_KINDS[name];
    if (!kind) throw new UsageError(`unknown flag --${name}`);
    if (!allowed.includes(name)) throw new UsageError(`${command} does not take --${name} (allowed: ${allowed.map((f) => `--${f}`).join(' ')})`);
    if (name in flags) throw new UsageError(`--${name} given twice`);
    const next = args[i + 1];
    if (kind === 'bool') { flags[name] = true; continue; }
    if (kind === 'number') { flags[name] = toNumber(name, next); i += 1; continue; }
    if (kind === 'pair') { flags[name] = [toNumber(name, next), toNumber(name, args[i + 2])]; i += 2; continue; }
    if (kind === 'type') {
      const text = args[i + 2];
      if (text === undefined) throw new UsageError('--type needs <index> "<text>"');
      flags[name] = [toNumber(name, next), text]; i += 2; continue;
    }
    if (next === undefined || next.startsWith('--')) throw new UsageError(`--${name} needs a value`);
    flags[name] = next; i += 1;
  }
  return flags;
}

/** act 플래그 → 행동 하나. 행동 플래그가 0개이거나 2개 이상이면 UsageError. */
export function actionFromFlags(flags) {
  const kinds = ['tap', 'long-press', 'type', 'at', 'back', 'scroll', 'wait'].filter((name) => flags[name] !== undefined);
  if (kinds.length === 0) throw new UsageError('act needs one of --tap <i>, --type <i> "<text>", --at <x> <y>, --back, --scroll <up|down>, --wait <ms>, --long-press <i>');
  if (kinds.length > 1) throw new UsageError(`act takes one action at a time, got ${kinds.map((k) => `--${k}`).join(' ')}`);
  const only = (names, kind) => {
    for (const name of names) if (flags[name] !== undefined) throw new UsageError(`--${name} only goes with --${kind}`);
  };
  const [kind] = kinds;
  if (kind !== 'type') only(['enter'], 'type');
  if (kind !== 'long-press') only(['ms'], 'long-press');
  if (kind !== 'scroll') only(['pages', 'container'], 'scroll');
  const index = (value, name) => {
    if (!Number.isInteger(value) || value < 0) throw new UsageError(`--${name} needs an element index from the last observation`);
    return value;
  };
  switch (kind) {
    case 'tap': return { type: 'tap', index: index(flags.tap, 'tap') };
    case 'long-press': return { type: 'long-press', index: index(flags['long-press'], 'long-press'), ms: flags.ms ?? 800 };
    case 'type': return { type: 'type', index: index(flags.type[0], 'type'), text: flags.type[1], enter: Boolean(flags.enter) };
    case 'at': return { type: 'click', x: flags.at[0], y: flags.at[1] };
    case 'back': return { type: 'back' };
    case 'scroll': {
      if (flags.scroll !== 'up' && flags.scroll !== 'down') throw new UsageError('--scroll needs up or down');
      const pages = flags.pages ?? DEFAULT_SCROLL_PAGES;
      if (!(pages > 0)) throw new UsageError('--pages must be > 0');
      return { type: 'scroll', direction: flags.scroll, pages, ...(flags.container !== undefined ? { container: index(flags.container, 'container') } : {}) };
    }
    case 'wait': {
      if (!(flags.wait >= 0)) throw new UsageError('--wait needs milliseconds >= 0');
      return { type: 'wait', ms: flags.wait };
    }
    default: throw new UsageError(`unsupported action ${kind}`);
  }
}

/** `--date` 값 검사. 날짜만 주면 한국 시간 정오로 본다. 반환: ISO 문자열(+09:00 유지). */
export function normaliseDate(raw) {
  const value = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T12:00:00+09:00` : raw;
  if (Number.isNaN(Date.parse(value))) throw new UsageError(`--date is not a date: "${raw}" (e.g. 2026-11-21 or 2026-11-21T18:00:00+09:00)`);
  return value;
}

/** 화면 서명: 화면에 보이는 글자 앞 40줄. 같은 화면 반복·막힘 지표와 재생 검증이 함께 쓴다. */
export function screenKey(observed) {
  const texts = (observed?.visibleTexts ?? []).slice(0, 40).map((line) => line.text).join('|');
  return createHash('sha1').update(texts).digest('hex').slice(0, 10);
}

/** 요소 하나의 안정 키(역할 + 이름). 인덱스는 화면마다 다시 매기므로 재생 때 이것으로 같은 요소인지 본다. */
export const elementKey = (element) => (element ? { role: element.role, label: element.label } : null);

/**
 * 기록할 때의 기대값: 행동 직전 화면 서명 + (인덱스 행동이면) 그 인덱스 요소의 역할·이름.
 * 인덱스가 지금 화면 목록에 없으면 UsageError(엉뚱한 요소를 누르지 않게).
 */
export function expectationFor(action, observed) {
  const expect = { screen: screenKey(observed) };
  if ('index' in action) {
    const element = observed.elements.find((el) => el.index === action.index);
    if (!element) throw new UsageError(`element ${action.index} is not in the current observation (0..${observed.elements.length - 1})`);
    expect.target = elementKey(element);
  }
  if (action.type === 'click') expect.target = observed.hit ?? null;
  if (action.type === 'scroll' && action.container !== undefined && !observed.scrollable?.[action.container]) {
    throw new UsageError(`scroll container ${action.container} is not in the current observation (0..${(observed.scrollable?.length ?? 0) - 1})`);
  }
  return expect;
}

/** 재생 때 지금 화면이 기록 당시와 같은지. 다르면 이유 한 줄, 같으면 null. `expect`가 없는 옛 기록은 검사하지 않는다. */
export function verifyExpectation(action, observed) {
  const expect = action.expect;
  if (!expect) return null;
  const actual = screenKey(observed);
  if (expect.screen && expect.screen !== actual) return `screen signature ${actual} != recorded ${expect.screen}`;
  if ('index' in action) {
    const element = observed.elements.find((el) => el.index === action.index);
    if (!element) return `element ${action.index} is missing (recorded ${JSON.stringify(expect.target)})`;
    const target = expect.target;
    if (target && (element.role !== target.role || element.label !== target.label)) {
      return `element ${action.index} is ${JSON.stringify(elementKey(element))}, recorded ${JSON.stringify(target)}`;
    }
  }
  if (action.type === 'click' && expect.target !== undefined) {
    const hit = observed.hit ?? null;
    if (JSON.stringify(hit) !== JSON.stringify(expect.target)) return `point ${action.x},${action.y} hits ${JSON.stringify(hit)}, recorded ${JSON.stringify(expect.target)}`;
  }
  return null;
}

/**
 * 지도 대체물이 비었는가: 장소 핀·건물·부스 블록·게이트·경로가 하나도 없다.
 * `map`은 observe()의 `maps[]` 항목(지도 대체물이 직접 알린 개수).
 */
export function isMapEmpty(map) {
  return (map.places ?? 0) + (map.buildings ?? 0) + (map.booths ?? 0) + (map.gates ?? 0) === 0 && !map.route;
}

export function metrics(steps) {
  const actions = steps.slice(1).map((step) => step.action);
  const keys = steps.map(screenKey);
  const repeats = keys.filter((key, index) => keys.slice(0, index).includes(key)).length;
  let stuck = 0;
  for (let i = 1; i < keys.length; i += 1) if (keys[i] === keys[i - 1]) stuck += 1;
  const firstUseful = steps.find((step) => step.useful)?.step ?? null;
  return {
    actions: actions.length,
    taps: actions.filter((a) => a.type === 'tap' || a.type === 'click' || a.type === 'long-press').length,
    types: actions.filter((a) => a.type === 'type').length,
    backs: actions.filter((a) => a.type === 'back').length,
    scrolls: actions.filter((a) => a.type === 'scroll').length,
    wrongTaps: steps.filter((step) => step.mistake).length,
    repeatedScreens: repeats,
    stuckSteps: stuck,
    firstUseful,
  };
}

export function actionLabel(action) {
  switch (action.type) {
    case 'tap': return `tap #${action.index}`;
    case 'click': return `click ${action.x},${action.y}`;
    case 'type': return `type #${action.index} "${action.text}"${action.enter ? ' ⏎' : ''}`;
    case 'long-press': return `long-press #${action.index}`;
    case 'scroll': return `scroll ${action.direction} ${action.pages}`;
    case 'wait': return `wait ${action.ms}ms`;
    default: return action.type;
  }
}

/** 결과 칸: 누른 요소 이름, 스크롤 실제 이동량·끝 도달, 뒤로가기 처리 여부. */
export function resultLabel(result) {
  if (!result) return '';
  if (result.element) return result.element.label || result.element.role;
  if ('moved' in result) {
    const edge = result.atEnd ? ' · 끝' : result.atStart ? ' · 맨 위' : '';
    return result.container === null ? '스크롤할 곳 없음' : `${result.moved}px${edge}`;
  }
  if ('handled' in result) return result.handled ? '처리됨' : '처리 안 됨';
  if (result.hit) return result.hit.label || result.hit.role;
  return '';
}

const cell = (value) => String(value).replace(/\|/g, '/').replace(/\n/g, ' ');

/** 스텝 표의 한 줄. `screenshotHref`는 보고서 파일 기준 상대 경로. */
export function reportRow(step, screenshotHref) {
  const screen = [step.activeTab ? `탭:${step.activeTab}` : '', step.dialog ? '다이얼로그' : '', step.visibleTexts?.[0]?.text ?? ''].filter(Boolean).join(' / ');
  const flag = [step.mistake ? '잘못 누름' : '', step.useful ? '진전' : '', step.mapEmpty ? '지도 비어 있음' : ''].filter(Boolean).join('·');
  return `| ${step.step} | ${cell(actionLabel(step.action))} | ${cell(resultLabel(step.result).slice(0, 40))} | ${cell(screen.slice(0, 70))} | ${flag} | [png](${screenshotHref}) |`;
}

export const outcomeLabel = (status) => (status === 'done' ? '성공' : status === 'failed' ? '실패' : status);

/** 실행 하나의 Markdown 보고서. `imageBase`는 보고서 위치에서 실행 폴더로 가는 상대 경로. */
export function renderReport({ meta, steps, notes, imageBase }) {
  const m = metrics(steps);
  const href = (file) => (imageBase ? `${imageBase.replace(/\\/g, '/')}/${file}` : file);
  return [
    `# ${meta.id}`,
    '',
    `- 과제: **${meta.task}**${meta.goal ? ` — ${meta.goal}` : ''}`,
    `- 페르소나: **${meta.persona}**`,
    `- 화면: ${meta.width}×${meta.height}, 글씨 배율 ${meta.fontScale}`,
    `- 고정 시각: ${meta.date ?? '기록 없음(시계 고정 이전 실행)'}`,
    `- 결과: **${outcomeLabel(meta.status)}**${meta.reason ? ` — ${meta.reason}` : ''}${meta.missing ? ` (못 찾은 요소: ${meta.missing})` : ''}`,
    '- 렌더: 하네스(DOM 어댑터) 렌더 · **실기기 미검증**',
    '- 심각도(S1~S4)는 자동으로 매기지 않는다. 아래 지표와 메모를 보고 사람이(또는 에이전트가) 판정한다.',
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
    '| 스텝 | 행동 | 결과 | 화면 | 표시 | 스크린샷 |',
    '| --- | --- | --- | --- | --- | --- |',
    ...steps.map((step) => reportRow(step, href(step.screenshot))),
    '',
    ...(notes.length ? ['## 메모(마찰 지점)', '', ...notes.map((note) => `- step ${note.step}: ${note.text}`), ''] : []),
  ].join('\n');
}

/** 여러 실행의 요약 표. `runs[]` = { meta, metrics }. */
export function renderSummary({ runs, tasks, personas }) {
  return [
    '| 과제 | 페르소나 | 화면 | 결과 | 행동 | 탭 | 입력 | 뒤로 | 반복 화면 | 잘못 누름 | 첫 진전 | 못 찾은 요소 |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...runs.map(({ meta, metrics: m }) => `| ${meta.task} | ${meta.persona} | ${meta.width}×${meta.height}@${meta.fontScale} | ${outcomeLabel(meta.status)} | ${m.actions} | ${m.taps} | ${m.types} | ${m.backs} | ${m.repeatedScreens} | ${m.wrongTaps} | ${m.firstUseful ?? '-'} | ${meta.missing ?? '-'} |`),
    '',
    '### 과제 × 페르소나 (측정 여부)',
    '',
    `| 과제 | ${personas.map((p) => p.id).join(' | ')} |`,
    `| --- | ${personas.map(() => '---').join(' | ')} |`,
    ...tasks.map((task) => `| ${task.id} ${task.title} | ${personas.map((p) => {
      const found = runs.filter((run) => run.meta.task === task.id && run.meta.persona === p.id);
      return found.length ? found.map((run) => outcomeLabel(run.meta.status)).join(', ') : '미실행';
    }).join(' | ')} |`),
    '',
  ].join('\n');
}

/** index.ndjson 본문 → 실행 id 목록(중복 제거, 기록 순서). 깨진 줄은 건너뛴다. */
export function indexIds(text) {
  const ids = [];
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    try {
      const id = JSON.parse(line).id;
      if (typeof id === 'string' && !ids.includes(id)) ids.push(id);
    } catch { /* skip a broken line */ }
  }
  return ids;
}

/** 실행 id는 폴더 이름이 되므로 경로 문자를 막는다. */
export function checkRunId(id) {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(id) || id === 'latest' || id === 'index.ndjson') throw new UsageError(`invalid run id "${id}" (letters, digits, . _ - only)`);
  return id;
}

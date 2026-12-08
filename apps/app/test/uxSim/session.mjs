/**
 * CAMPO AI 사용자 UX 시뮬레이션 — 세션 도우미 (테스트 전용)
 *
 * 실제 앱 화면 컴포넌트를 `test/uiHarness`의 DOM 어댑터로 Vite에서 띄우고, Playwright(Chromium)로
 * 그 화면을 한 스텝씩 조작·관찰한다. 이 파일은 배포용 웹앱이 아니라 검수 도구다.
 *
 * 이 실행 환경(격리 샌드박스)은 명령 호출마다 프로세스가 정리되어 브라우저를 백그라운드로 남길 수 없다.
 * 그래서 `agent.mjs`는 명령마다 세션을 다시 세우고, 그 전까지의 행동 기록(actions)을 순서대로 재생한 뒤
 * 새 행동을 적용한다. 상태는 파일로만 남는다(run.json, actions.ndjson).
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createServer } from 'node:net';
import { writeFile, mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { DEFAULT_DATE } from './lib.mjs';

export const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
export const HARNESS_DIR = fileURLToPath(new URL('../uiHarness/', import.meta.url));
export const VITE_CONFIG = join(HARNESS_DIR, 'vite.config.ts');
const SYSTEM_CHROMIUM = '/usr/bin/chromium';

/**
 * 브라우저 실행 파일: `CAMPO_CHROMIUM` → 시스템 `/usr/bin/chromium`(있으면) → Playwright 번들 브라우저(`npx playwright install chromium`).
 * 반환값 undefined는 "Playwright 번들"이라는 뜻이다.
 */
export function chromiumPath() {
  if (process.env.CAMPO_CHROMIUM) return process.env.CAMPO_CHROMIUM;
  return existsSync(SYSTEM_CHROMIUM) ? SYSTEM_CHROMIUM : undefined;
}

/** A free loopback port so parallel runs never collide. */
export function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

async function waitForHttp(url, timeoutMs = 20000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // Vite is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`Vite did not start at ${url} within ${timeoutMs}ms`);
}

/** Resolve once the child has exited; escalate SIGTERM → SIGKILL after `graceMs`. */
function stopChild(child, graceMs = 3000) {
  if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve();
  return new Promise((resolve) => {
    const kill = setTimeout(() => child.kill('SIGKILL'), graceMs);
    child.once('exit', () => { clearTimeout(kill); resolve(); });
    child.kill('SIGTERM');
  });
}

/** Start a loopback Vite server for the real app screens (same config as the uiHarness check). */
export async function startServer(logPath) {
  const port = await freePort();
  const child = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', VITE_CONFIG, '--port', String(port)], {
    cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'],
  });
  const lines = [];
  child.stdout.on('data', (chunk) => lines.push(String(chunk)));
  child.stderr.on('data', (chunk) => lines.push(String(chunk)));
  await waitForHttp(`http://127.0.0.1:${port}/`).catch(async (error) => {
    await stopChild(child, 500);
    await writeFile(logPath, lines.join(''), 'utf8').catch(() => undefined);
    throw error;
  });
  await writeFile(logPath, lines.join(''), 'utf8').catch(() => undefined);
  return { port, url: `http://127.0.0.1:${port}/`, async stop() {
    await stopChild(child);
    await writeFile(logPath, lines.join(''), 'utf8').catch(() => undefined);
  } };
}

export async function launchBrowser() {
  const executablePath = chromiumPath();
  return chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'],
  });
}

/** A phone-sized page in Korea's time zone, so local dates (today, localDateKey) match the fixed clock. */
export async function newPage(browser, { width, height }) {
  const context = await browser.newContext({ viewport: { width, height }, timezoneId: 'Asia/Seoul', locale: 'ko-KR' });
  return context.newPage();
}

/** Let React flush layout/paint and let short transitions (sheet open, tab switch) settle. */
export async function settle(page, extraMs = 180) {
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 0)))))
    .catch(() => undefined);
  await page.waitForTimeout(extraMs);
}

/**
 * Open the app with a fixed clock: `Date.now()`/`new Date()` always return `date` (timers keep running), so date-dependent
 * screens (종료 배지, today, localDateKey) are the same on every replay.
 */
export async function openApp(page, url, { width, height, fontScale, date }) {
  await page.setViewportSize({ width, height });
  await page.clock.setFixedTime(new Date(date ?? DEFAULT_DATE));
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('[role="tab"]', { timeout: 20000 });
  // The boot splash (role="progressbar") covers the app until content is ready.
  await page.waitForFunction(() => !document.querySelector('[role="progressbar"]'), null, { timeout: 20000 }).catch(() => undefined);
  if (fontScale && fontScale !== 1) {
    await page.evaluate((scale) => { window.__campoFontScale = scale; window.dispatchEvent(new Event('resize')); }, fontScale);
  }
  await settle(page, 250);
}

/**
 * Read the screen the way a sighted user would: text lines and touchable elements that are inside the viewport and
 * not covered by something else (a dialog, a sheet, a clipping scroll box). Only those get an index: each gets a
 * temporary `data-uxsim-i` marker so the action that follows can tap index N. Scroll boxes get `data-uxsim-scroll`.
 */
export async function observe(page) {
  return page.evaluate(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const style = (el) => getComputedStyle(el);
    const box = (r) => ({ x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) });
    const shown = (el) => {
      const s = style(el);
      if (s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0') return false;
      const r = el.getBoundingClientRect();
      return r.width >= 2 && r.height >= 2;
    };
    const intersect = (r) => r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw;
    /**
     * Not covered: the top element at one of five points of the on-screen part is `el` itself or inside it. An ancestor
     * hit counts too (pointer-events: none content falls through to its parent). Best effort: a translucent overlay
     * with pointer-events: none is not detected.
     */
    const uncovered = (el, r) => {
      const left = Math.max(r.left, 0); const right = Math.min(r.right, vw);
      const top = Math.max(r.top, 0); const bottom = Math.min(r.bottom, vh);
      if (right - left < 1 || bottom - top < 1) return false;
      const xs = [0.5, 0.2, 0.8]; const ys = [0.5, 0.2, 0.8];
      const points = [[0.5, 0.5], [xs[1], ys[1]], [xs[2], ys[1]], [xs[1], ys[2]], [xs[2], ys[2]]];
      for (const [fx, fy] of points) {
        const hit = document.elementFromPoint(left + (right - left) * fx, top + (bottom - top) * fy);
        if (hit && (el === hit || el.contains(hit) || hit.contains(el))) return true;
      }
      return false;
    };
    const labelOf = (el) => (el.getAttribute('aria-label') || el.innerText || el.getAttribute('placeholder')
      || el.getAttribute('title') || (el.tagName === 'INPUT' ? el.value : '') || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    document.querySelectorAll('[data-uxsim-i]').forEach((el) => el.removeAttribute('data-uxsim-i'));
    document.querySelectorAll('[data-uxsim-scroll]').forEach((el) => el.removeAttribute('data-uxsim-scroll'));

    const SELECTOR = [
      '[role="button"]', '[role="tab"]', '[role="link"]', '[role="switch"]', '[role="radio"]',
      '[role="checkbox"]', '[role="textbox"]', '[role="searchbox"]', '[role="combobox"]', '[role="menuitem"]',
      'button', 'a[href]', 'input', 'textarea', 'select', '[aria-label]', '[aria-labelledby]',
    ].join(',');
    const elements = [];
    let hidden = 0;
    for (const el of document.querySelectorAll(SELECTOR)) {
      if (!shown(el)) continue;
      const r = el.getBoundingClientRect();
      if (!intersect(r) || !uncovered(el, r)) { hidden += 1; continue; }
      // A tappable card that contains its own button is listed too (it is a real target); mark it so the agent knows.
      const nestedControl = el.tagName !== 'INPUT' && Boolean(el.querySelector('button, a[href], input, [role="button"], [role="tab"]'));
      const index = elements.length;
      el.setAttribute('data-uxsim-i', String(index));
      elements.push({
        index, role: el.getAttribute('role') || el.tagName.toLowerCase(), label: labelOf(el),
        bbox: box(r),
        selected: el.getAttribute('aria-selected') === 'true' ? true : undefined,
        checked: el.getAttribute('aria-checked') === 'true' ? true : undefined,
        disabled: el.getAttribute('aria-disabled') === 'true' || el.disabled === true ? true : undefined,
        nestedControl: nestedControl ? true : undefined,
      });
    }

    // Visible text lines, top to bottom, with their position. Lines below the fold or under an overlay are left out.
    const texts = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const value = (node.textContent ?? '').replace(/\s+/g, ' ').trim();
      const parent = node.parentElement;
      if (!value || !parent || parent.closest('[aria-hidden="true"], [hidden]')) continue;
      const s = style(parent);
      if (s.display === 'none' || s.visibility === 'hidden') continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const rect = range.getBoundingClientRect();
      range.detach();
      if (rect.width < 1 || rect.height < 1 || !intersect(rect) || !uncovered(parent, rect)) continue;
      texts.push({ text: value.slice(0, 160), y: Math.round(rect.y), x: Math.round(rect.x) });
    }
    texts.sort((a, b) => a.y - b.y || a.x - b.x);
    // Drop duplicates that repeat on the same line (icon label + text of the same control).
    const visibleTexts = [];
    for (const line of texts) {
      const previous = visibleTexts[visibleTexts.length - 1];
      if (previous && previous.text === line.text && Math.abs(previous.y - line.y) < 3) continue;
      visibleTexts.push(line);
    }

    // Map stand-ins (test/uiHarness/map.tsx) report what the real map would draw.
    const maps = [...document.querySelectorAll('[data-uxsim-map]')].map((marker) => {
      const root = marker.parentElement;
      const r = root?.getBoundingClientRect();
      let info = {};
      try { info = JSON.parse(marker.getAttribute('data-uxsim-map') || '{}'); } catch { /* keep empty */ }
      return { ...info, onScreen: Boolean(root && r && shown(root) && intersect(r) && uncovered(root, r)), ...(r ? { bbox: box(r) } : {}) };
    });
    const mapRoots = [...document.querySelectorAll('[data-uxsim-map]')].map((marker) => marker.parentElement).filter(Boolean);

    // The bottom tab bar is the last tablist on the page (inner view switches also use role="tab").
    const tablists = [...document.querySelectorAll('[role="tablist"]')];
    const bar = tablists[tablists.length - 1] ?? null;
    const activeTab = bar?.querySelector('[role="tab"][aria-selected="true"]')?.getAttribute('aria-label') ?? null;
    const dialogs = [...document.querySelectorAll('[role="dialog"]')];
    const topDialog = dialogs[dialogs.length - 1] ?? null;

    // Vertical scroll boxes the user can see, never the map stand-in. Order: inside the open dialog first, then larger first.
    const scrollable = [...document.querySelectorAll('div')].filter((el) => {
      const s = style(el);
      if (!/(auto|scroll)/.test(s.overflowY) || el.scrollHeight <= el.clientHeight + 4 || !shown(el)) return false;
      if (mapRoots.some((root) => root === el || root.contains(el))) return false;
      const r = el.getBoundingClientRect();
      return intersect(r) && uncovered(el, r);
    }).map((el) => {
      const r = el.getBoundingClientRect();
      const visibleArea = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0)) * Math.max(0, Math.min(r.right, vw) - Math.max(r.left, 0));
      return { el, inDialog: Boolean(topDialog?.contains(el)), visibleArea };
    }).sort((a, b) => Number(b.inDialog) - Number(a.inDialog) || b.visibleArea - a.visibleArea)
      .map(({ el }, i) => {
        el.setAttribute('data-uxsim-scroll', String(i));
        return { i, ...box(el.getBoundingClientRect()), scrollTop: Math.round(el.scrollTop), scrollHeight: el.scrollHeight, clientHeight: el.clientHeight };
      });
    return {
      viewport: { width: vw, height: vh },
      scrollY: Math.round(window.scrollY),
      activeTab, dialog: dialogs.length > 0, scrollable, maps,
      elements,
      elementsHidden: hidden,
      visibleTexts: visibleTexts.slice(0, 220),
    };
  });
}

/** The touchable element under a point, as {role, label} (or null), so a coordinate tap can be checked on replay. */
export async function hitAt(page, x, y) {
  return page.evaluate(([px, py]) => {
    const hit = document.elementFromPoint(px, py)?.closest('[data-uxsim-i]');
    if (!hit) return null;
    return { role: hit.getAttribute('role') || hit.tagName.toLowerCase(), label: (hit.getAttribute('aria-label') || hit.innerText
      || hit.getAttribute('placeholder') || hit.getAttribute('title') || (hit.tagName === 'INPUT' ? hit.value : '') || '').replace(/\s+/g, ' ').trim().slice(0, 80) };
  }, [x, y]);
}

/** Apply one recorded action against the current DOM (indices come from the latest observe()). */
export async function applyAction(page, action) {
  const target = (index) => page.locator(`[data-uxsim-i="${index}"]`).first();
  switch (action.type) {
    case 'tap': {
      const locator = target(action.index);
      if (!(await locator.count())) throw new Error(`tap target ${action.index} is not on screen`);
      try {
        await locator.click({ timeout: 4000 });
      } catch {
        // A floating overlay may cover part of the element; click its centre with the mouse instead.
        const rect = await locator.boundingBox();
        if (!rect) throw new Error(`tap target ${action.index} has no box`);
        await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2);
      }
      return {};
    }
    case 'long-press': {
      const rect = await target(action.index).boundingBox();
      if (!rect) throw new Error(`long-press target ${action.index} has no box`);
      await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(action.ms ?? 800);
      await page.mouse.up();
      return {};
    }
    case 'click': {
      await page.mouse.click(action.x, action.y);
      return { at: [action.x, action.y] };
    }
    case 'type': {
      const locator = target(action.index);
      if (!(await locator.count())) throw new Error(`type target ${action.index} is not on screen`);
      await locator.click({ timeout: 4000 });
      await locator.fill(action.text, { timeout: 4000 });
      if (action.enter) await page.keyboard.press('Enter');
      return { text: action.text };
    }
    case 'back': {
      const handled = await page.evaluate(() => (typeof window.__campoBack === 'function' ? window.__campoBack() : false));
      return { handled: Boolean(handled) };
    }
    case 'scroll': {
      // Move the chosen scroll box (default: the first one observe() listed — dialog first, then the largest; never
      // the map) by its own visible height × pages, and report how far it really moved.
      return page.evaluate(async ({ container, direction, pages }) => {
        const el = document.querySelector(`[data-uxsim-scroll="${container}"]`);
        if (!el) return { container: null, moved: 0, requested: 0 };
        const before = el.scrollTop;
        const requested = Math.round(el.clientHeight * pages) * (direction === 'up' ? -1 : 1);
        el.scrollTop = before + requested;
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const after = el.scrollTop;
        return {
          container, requested, before: Math.round(before), after: Math.round(after), moved: Math.round(after - before),
          clientHeight: el.clientHeight, scrollHeight: el.scrollHeight,
          atStart: after <= 1, atEnd: after + el.clientHeight >= el.scrollHeight - 1,
        };
      }, { container: action.container ?? 0, direction: action.direction, pages: action.pages ?? 0.8 });
    }
    case 'wait': {
      await page.waitForTimeout(action.ms ?? 500);
      return {};
    }
    default:
      throw new Error(`unknown action type: ${action.type}`);
  }
}

/** One step's observation, saved as step-NNN.json next to its screenshot. */
export async function capture(page, run, step, action, extra = {}) {
  const observed = extra.observed ?? await observe(page);
  const file = `step-${String(step).padStart(3, '0')}`;
  await page.screenshot({ path: join(run.dir, `${file}.png`) });
  const record = {
    runId: run.id, task: run.task, persona: run.persona, step,
    action: action ?? { type: 'init' },
    elapsedMs: extra.elapsedMs ?? null,
    viewport: observed.viewport,
    fontScale: run.fontScale ?? 1,
    date: run.date ?? null,
    activeTab: observed.activeTab, dialog: observed.dialog, scrollY: observed.scrollY,
    screenshot: `${file}.png`,
    visibleTexts: observed.visibleTexts,
    elements: observed.elements,
    elementsHidden: observed.elementsHidden,
    scrollable: observed.scrollable,
    maps: observed.maps,
    mapEmpty: extra.mapEmpty ?? false,
    consoleErrors: extra.consoleErrors ?? [],
    result: extra.result ?? null,
    mistake: extra.mistake ?? false,
    useful: extra.useful ?? false,
  };
  await writeFile(join(run.dir, `${file}.json`), `${JSON.stringify(record, null, 1)}\n`, 'utf8');
  return record;
}

export async function readJson(path, fallback = null) {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch {
    return fallback;
  }
}

export async function ensureDir(path) {
  await mkdir(path, { recursive: true });
  return path;
}

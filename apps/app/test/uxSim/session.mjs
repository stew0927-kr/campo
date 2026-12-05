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
import { createServer } from 'node:net';
import { writeFile, mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { chromium } from 'playwright';

export const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
export const HARNESS_DIR = fileURLToPath(new URL('../uiHarness/', import.meta.url));
export const VITE_CONFIG = join(HARNESS_DIR, 'vite.config.ts');
const CHROMIUM = process.env.CAMPO_CHROMIUM ?? '/usr/bin/chromium';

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
    child.kill('SIGKILL');
    await writeFile(logPath, lines.join(''), 'utf8').catch(() => undefined);
    throw error;
  });
  await writeFile(logPath, lines.join(''), 'utf8').catch(() => undefined);
  return { port, url: `http://127.0.0.1:${port}/`, async stop() {
    await writeFile(logPath, lines.join(''), 'utf8').catch(() => undefined);
    child.kill('SIGKILL');
  } };
}

export async function launchBrowser() {
  return chromium.launch({
    executablePath: CHROMIUM,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'],
  });
}

/** Let React flush layout/paint and let short transitions (sheet open, tab switch) settle. */
export async function settle(page, extraMs = 180) {
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(resolve, 0)))))
    .catch(() => undefined);
  await page.waitForTimeout(extraMs);
}

export async function openApp(page, url, { width, height, fontScale }) {
  await page.setViewportSize({ width, height });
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
 * Read the screen the way a sighted user would: visible text lines (with y) and the elements that can be touched.
 * Elements get a temporary `data-uxsim-i` marker so the next command can tap index N even in a new process.
 */
export async function observe(page) {
  return page.evaluate(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const style = (el) => getComputedStyle(el);
    const box = (el) => {
      const r = el.getBoundingClientRect();
      return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
    };
    const visible = (el) => {
      const s = style(el);
      if (s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0') return false;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return false;
      // clipped by an ancestor with overflow hidden and zero visible area
      return r.bottom > 0 && r.right > 0 && r.top < vh * 3 && r.left < vw * 3;
    };
    const intersect = (r) => r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw;
    document.querySelectorAll('[data-uxsim-i]').forEach((el) => el.removeAttribute('data-uxsim-i'));

    const SELECTOR = [
      '[role="button"]', '[role="tab"]', '[role="link"]', '[role="switch"]', '[role="radio"]',
      '[role="checkbox"]', '[role="textbox"]', '[role="searchbox"]', '[role="combobox"]', '[role="menuitem"]',
      'button', 'a[href]', 'input', 'textarea', 'select', '[aria-label]', '[aria-labelledby]',
    ].join(',');
    const seen = new Set();
    const elements = [];
    for (const el of document.querySelectorAll(SELECTOR)) {
      if (seen.has(el)) continue;
      seen.add(el);
      if (!visible(el)) continue;
      // A tappable card that contains its own button is listed too (it is a real target); mark it so the agent knows.
      const nestedControl = el.tagName !== 'INPUT' && Boolean(el.querySelector('button, a[href], input, [role="button"], [role="tab"]'));
      const r = el.getBoundingClientRect();
      const label = (el.getAttribute('aria-label') ?? el.innerText ?? el.getAttribute('placeholder') ?? el.getAttribute('title') ?? '')
        .replace(/\s+/g, ' ').trim().slice(0, 80);
      const role = el.getAttribute('role') ?? el.tagName.toLowerCase();
      const index = elements.length;
      el.setAttribute('data-uxsim-i', String(index));
      elements.push({
        index, role, label,
        bbox: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
        onScreen: intersect(r),
        selected: el.getAttribute('aria-selected') === 'true' ? true : undefined,
        checked: el.getAttribute('aria-checked') === 'true' ? true : undefined,
        disabled: el.getAttribute('aria-disabled') === 'true' || el.disabled === true ? true : undefined,
        nestedControl: nestedControl ? true : undefined,
      });
    }

    // Visible text lines, top to bottom, with their vertical position (a line below the fold is not visible).
    const texts = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const pushText = (node) => {
      const value = (node.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (!value) return;
      const parent = node.parentElement;
      if (!parent || parent.closest('[aria-hidden="true"]')) return;
      const s = style(parent);
      if (s.display === 'none' || s.visibility === 'hidden') return;
      const range = document.createRange();
      range.selectNodeContents(node);
      const rect = range.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) return;
      range.detach();
      texts.push({ text: value.slice(0, 160), y: Math.round(rect.y), x: Math.round(rect.x), onScreen: intersect(rect) });
    };
    while (walker.nextNode()) pushText(walker.currentNode);
    texts.sort((a, b) => a.y - b.y || a.x - b.x);
    // Drop duplicates that repeat on the same line (icon label + text of the same control).
    const visibleTexts = [];
    for (const line of texts) {
      const previous = visibleTexts[visibleTexts.length - 1];
      if (previous && previous.text === line.text && Math.abs(previous.y - line.y) < 3) continue;
      visibleTexts.push(line);
    }

    // The bottom tab bar is the last tablist on the page (inner view switches also use role="tab").
    const tablists = [...document.querySelectorAll('[role="tablist"]')];
    const bar = tablists[tablists.length - 1] ?? null;
    const activeTab = bar?.querySelector('[role="tab"][aria-selected="true"]')?.getAttribute('aria-label') ?? null;
    const dialog = document.querySelector('[role="dialog"]') ? true : false;
    const scrollable = [...document.querySelectorAll('div')].filter((el) => {
      const s = style(el);
      return /(auto|scroll)/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 4 && visible(el);
    }).map((el) => ({ ...box(el), scrollTop: Math.round(el.scrollTop), scrollHeight: el.scrollHeight }));
    return {
      viewport: { width: vw, height: vh },
      scrollY: Math.round(window.scrollY),
      activeTab, dialog, scrollable,
      elements: elements.filter((el) => el.onScreen),
      elementsOffScreen: elements.filter((el) => !el.onScreen).length,
      visibleTexts: visibleTexts.filter((line) => line.onScreen).slice(0, 220),
    };
  });
}

/** Apply one recorded action against the current DOM (indices come from the latest observe()). */
export async function applyAction(page, action) {
  const target = (index) => page.locator(`[data-uxsim-i="${index}"]`).first();
  switch (action.type) {
    case 'tap': {
      const locator = target(action.index);
      const count = await locator.count();
      if (!count) throw new Error(`tap target ${action.index} is not on screen`);
      await locator.scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => undefined);
      try {
        await locator.click({ timeout: 4000 });
      } catch {
        // A floating overlay may cover the element; click its centre with the mouse instead.
        const box = await locator.boundingBox();
        if (!box) throw new Error(`tap target ${action.index} has no box`);
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      }
      return { element: await describe(page, action.index) };
    }
    case 'long-press': {
      const locator = target(action.index);
      const box = await locator.boundingBox();
      if (!box) throw new Error(`long-press target ${action.index} has no box`);
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(action.ms ?? 800);
      await page.mouse.up();
      return { element: await describe(page, action.index) };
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
      return { element: await describe(page, action.index), text: action.text };
    }
    case 'back': {
      const handled = await page.evaluate(() => (typeof window.__campoBack === 'function' ? window.__campoBack() : false));
      return { handled: Boolean(handled) };
    }
    case 'scroll': {
      const { width, height } = page.viewportSize();
      await page.mouse.move(width / 2, height * 0.55);
      await page.mouse.wheel(0, (action.direction === 'up' ? -1 : 1) * (action.pages ?? 1) * Math.round(height * 0.7));
      return {};
    }
    case 'wait': {
      await page.waitForTimeout(action.ms ?? 500);
      return {};
    }
    default:
      throw new Error(`unknown action type: ${action.type}`);
  }
}

async function describe(page, index) {
  return page.locator(`[data-uxsim-i="${index}"]`).first().evaluate((el) => ({
    role: el.getAttribute('role') ?? el.tagName.toLowerCase(),
    label: (el.getAttribute('aria-label') ?? el.innerText ?? '').replace(/\s+/g, ' ').trim().slice(0, 60),
  })).catch(() => null);
}

/** One step's observation, saved as step-NNN.json next to its screenshot. */
export async function capture(page, run, step, action, extra = {}) {
  const observed = await observe(page);
  const file = `step-${String(step).padStart(3, '0')}`;
  await page.screenshot({ path: join(run.dir, `${file}.png`) });
  const record = {
    runId: run.id, task: run.task, persona: run.persona, step,
    action: action ?? { type: 'init' },
    elapsedMs: extra.elapsedMs ?? null,
    viewport: observed.viewport,
    fontScale: run.fontScale ?? 1,
    activeTab: observed.activeTab, dialog: observed.dialog, scrollY: observed.scrollY,
    screenshot: `${file}.png`,
    visibleTexts: observed.visibleTexts,
    elements: observed.elements,
    elementsOffScreen: observed.elementsOffScreen,
    scrollable: observed.scrollable,
    consoleErrors: extra.consoleErrors ?? [],
    result: extra.result ?? null,
    mistake: extra.mistake ?? false,
    useful: extra.useful ?? false,
    notes: [],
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

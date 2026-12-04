// Screenshot-only companion to check.mjs: renders the real app screens in the test-only DOM adapter and saves fixed-name PNGs
// for visual review. It asserts nothing about behaviour (check.mjs does) and never writes into the repository's tracked files.
// Not an Android/MapLibre rendering: native blur, fonts, map tiles and shadows differ on a device.
//
//   node apps/app/test/uiHarness/capture.mjs
//
// CAMPO_UI_REVIEW_DIR  output folder (default artifacts/ui-review/round-N/, N = next free round number)
// CAMPO_UI_URL         reuse an already running harness server instead of starting one
// CAMPO_UI_FONT_SCALE  also capture every screen at this font scale into <dir>/font-<scale>/ (e.g. 1.3)
// CAMPO_CHROMIUM       Chromium executable (default: Playwright's bundled browser)
import { spawn } from 'node:child_process';
import { createWriteStream, existsSync } from 'node:fs';
import { mkdir, readdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const PORT = 5219;
const url = process.env.CAMPO_UI_URL ?? `http://127.0.0.1:${PORT}/`;
const VIEWPORT = { width: 360, height: 800 };

async function nextRoundDir() {
  const base = join(root, 'artifacts/ui-review');
  await mkdir(base, { recursive: true });
  const rounds = (await readdir(base)).map((name) => /^round-(\d+)$/.exec(name)?.[1]).filter(Boolean).map(Number);
  return join(base, `round-${rounds.length ? Math.max(...rounds) + 1 : 0}`);
}
const output = process.env.CAMPO_UI_REVIEW_DIR ? resolve(process.env.CAMPO_UI_REVIEW_DIR) : await nextRoundDir();
await mkdir(output, { recursive: true });

// The campus bundle is not committed; make it on a fresh checkout like `npm run app` does.
if (!existsSync(join(root, 'apps/app/assets/campus.generated.json'))) {
  await new Promise((resolve, reject) => spawn(process.execPath, ['apps/app/scripts/bundle-campus.mjs'], { cwd: root, stdio: 'inherit' })
    .on('exit', (code) => (code === 0 ? resolve() : reject(Error(`bundle-campus exited ${code}`)))));
}

const log = createWriteStream(join(output, 'server.log'));
const server = process.env.CAMPO_UI_URL ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'apps/app/test/uiHarness/vite.config.ts', '--port', String(PORT), '--strictPort'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
server?.stdout.pipe(log); server?.stderr.pipe(log);

const tab = (page, name) => page.getByRole('tab', { name, exact: true });
const button = (page, name) => page.getByRole('button', { name, exact: typeof name === 'string' });
const visibleText = (page, value) => page.getByText(value).filter({ visible: true }).first();
/** Let React and the stand-in animations settle before a shot. */
const settle = (page, ms = 250) => page.evaluate((wait) => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, wait))), ms);

/** Scroll the visible tab's page by about one screen (wheel over the content, above the tab bar). */
async function scrollDown(page, by = 640) {
  await page.mouse.move(VIEWPORT.width / 2, VIEWPORT.height / 2);
  await page.mouse.wheel(0, by);
}
const shots = [];
const failures = [];
async function shoot(page, dir, name, { fullPage = false } = {}) {
  await settle(page);
  const path = join(dir, name);
  await page.screenshot({ path, fullPage });
  shots.push(path);
}

/** Opens the app the way check.mjs does: no server connection, so the bundled example content fills every tab. */
async function openApp(browser, fontScale, layoutEvents = false) {
  const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 2 });
  await context.clock.setFixedTime(new Date('2026-10-02T12:00:00+09:00'));
  // A React Native TextInput draws no border of its own; hide the browser's default <input> bevel so it is not mistaken for app UI.
  await context.addInitScript(() => document.addEventListener('DOMContentLoaded', () => {
    const style = document.createElement('style'); style.textContent = 'input{border:0;background:transparent}'; document.head.append(style);
  }));
  // native.tsx resets __campoFontScale to 1 when it loads; pin the system font scale before any app code runs.
  if (fontScale !== 1) await context.addInitScript((scale) => { Object.defineProperty(window, '__campoFontScale', { get: () => scale, set: () => {}, configurable: true }); }, fontScale);
  // BootSplash reveals its wordmark from onLayout, which the DOM adapter reports only on opt-in.
  if (layoutEvents) await context.addInitScript(() => { window.__campoLayoutEvents = true; });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.setDefaultTimeout(10000);
  await page.goto(url);
  return { context, page, errors };
}

async function captureSet(browser, dir, fontScale) {
  await mkdir(dir, { recursive: true });
  const step = async (name, run) => {
    try { await run(); } catch (error) { failures.push(`${dir}/${name}: ${String(error).split('\n')[0]}`); console.error('SKIP', name, String(error).split('\n')[0]); }
  };

  // BootSplash: shot while it is still up (minimum 900 ms visible), after the wordmark reveal.
  await step('boot-splash.png', async () => {
    const { context, page } = await openApp(browser, fontScale, true);
    await page.getByRole('progressbar', { name: /^CAMPO/ }).waitFor();
    await page.waitForTimeout(450);
    await shoot(page, dir, 'boot-splash.png');
    await context.close();
  });

  const { context, page, errors } = await openApp(browser, fontScale);
  await visibleText(page, '가장 가까운 화장실').waitFor();
  await page.getByRole('progressbar', { name: /^CAMPO/ }).waitFor({ state: 'detached' }).catch(() => {});

  await step('tab-map.png', async () => { await tab(page, '지도·길찾기').click(); await shoot(page, dir, 'tab-map.png'); });
  await step('tab-essay.png', async () => { await tab(page, '논술').click(); await shoot(page, dir, 'tab-essay.png'); await scrollDown(page); await shoot(page, dir, 'tab-essay-2.png'); });
  await step('essay-detail.png', async () => {
    await button(page, '고사장 상세 보기').first().click();
    await shoot(page, dir, 'essay-detail.png');
    await button(page, '시험 목록으로').first().click();
  });
  await step('tab-festival.png', async () => {
    await tab(page, '축제').click(); await shoot(page, dir, 'tab-festival.png');
  });
  await step('festival-timetable.png', async () => {
    const day2 = button(page, /^DAY 2/);
    if (await day2.count()) await day2.first().click();
    await page.getByText('fromis_9').first().scrollIntoViewIfNeeded();
    await shoot(page, dir, 'festival-timetable.png');
  });
  await step('festival-booths.png', async () => {
    await tab(page, '부스').click();
    await button(page, /^한마당 \(\d+\)$/).first().click();
    await shoot(page, dir, 'festival-booths.png'); await scrollDown(page, 900); await shoot(page, dir, 'festival-booths-2.png');
  });
  await step('festival-booth-detail.png', async () => {
    await button(page, '부스 상세 보기').first().click();
    await settle(page, 400);
    await shoot(page, dir, 'festival-booth-detail.png');
    const back = button(page, /^(뒤로|목록으로|닫기)/);
    if (await back.count()) await back.first().click();
  });
  await step('tab-events.png', async () => { await tab(page, '학교행사').click(); await shoot(page, dir, 'tab-events.png'); await scrollDown(page); await shoot(page, dir, 'tab-events-2.png'); });
  await step('event-detail.png', async () => {
    await button(page, '행사 상세 보기').first().click();
    await shoot(page, dir, 'event-detail.png');
    await button(page, '← 행사 목록으로').first().click();
  });
  await step('tab-me.png', async () => { await tab(page, '내정보').click(); await shoot(page, dir, 'tab-me.png'); await scrollDown(page); await shoot(page, dir, 'tab-me-2.png'); });
  await step('map-route.png', async () => {
    // The developer route example (indoor stairs/elevator test), reached like check.mjs: long-press the 3D button.
    await tab(page, '지도·길찾기').click();
    const collapse = button(page, '시트 접기');
    if (await collapse.count()) await collapse.first().click();
    const openDev = async () => {
      const box = await page.getByRole('button', { name: /^3D 보기/ }).first().boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down(); await page.waitForTimeout(800); await page.mouse.up();
    };
    await openDev(); await button(page, '실내·계단·엘리베이터 시험').click();
    if (await collapse.count()) await collapse.first().click();
    await openDev(); await button(page, '정문 → 가상 408호 선택').click();
    await button(page, '길찾기').click();
    await visibleText(page, '검사 경로 좌표').waitFor();
    await shoot(page, dir, 'map-route.png');
  });
  if (errors.length) failures.push(`${dir}: page errors ${errors.join(' | ')}`);
  await context.close();
}

let browser;
try {
  for (let i = 0; i < 120; i++) {
    try { if ((await fetch(url)).ok) break; } catch {}
    if (i === 119) throw Error(`UI harness did not start. See ${join(output, 'server.log')}.`);
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  // Playwright's own browser when it is installed, else a system Chromium (the same fallbacks check.mjs users pass by hand).
  const executablePath = process.env.CAMPO_CHROMIUM ?? (existsSync(chromium.executablePath()) ? undefined
    : ['/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((path) => existsSync(path)));
  browser = await chromium.launch({ ...(executablePath ? { executablePath } : {}), headless: true, args: ['--no-sandbox'] });
  await captureSet(browser, output, 1);
  const scale = Number(process.env.CAMPO_UI_FONT_SCALE ?? '');
  if (Number.isFinite(scale) && scale > 0 && scale !== 1) await captureSet(browser, join(output, `font-${scale}`), scale);
  console.log(`saved ${shots.length} screenshots to ${output}`);
  for (const path of shots) console.log(' ', path);
  if (failures.length) { console.error(`${failures.length} capture step(s) skipped:`); for (const f of failures) console.error(' ', f); process.exitCode = 1; }
} finally {
  await browser?.close();
  server?.kill();
}

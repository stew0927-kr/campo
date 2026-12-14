// Real React screen handlers in a test-only DOM adapter. Not an Android/MapLibre/Expo Go test.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { LIVE_ROWS } from './liveRows.mjs';
import { DEMO_CAMPUS } from '../../src/features/map/demoCampus.ts';
const root = fileURLToPath(new URL('../../../../', import.meta.url));
const output = process.env.CAMPO_UI_RESULTS ?? join(tmpdir(), 'campo-a-ui');
const url = process.env.CAMPO_UI_URL ?? 'http://127.0.0.1:5209/';
await mkdir(output, { recursive: true });
const log = createWriteStream(join(output, 'server.log'));
const server = process.env.CAMPO_UI_URL ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--config', 'apps/app/test/uiHarness/vite.config.ts', '--port', '5209'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
server?.stdout.pipe(log); server?.stderr.pipe(log);
const results = [];
let browser;
const text = (page, value) => page.getByText(value).filter({ visible: true }).first();
const button = (page, name) => page.getByRole('button', { name, exact: typeof name === 'string' });
// 학교행사 분류 칩은 「공지 (2)」처럼 수가 붙는다(수는 기간·검색어에 따라 바뀐다).
const eventChip = (page, name) => page.getByRole('button', { name: new RegExp(`^${name} \\(\\d+\\)$`) });
// Half-screen place search sheet (replaces the old full-screen search dialog).
const searchSheet = (page) => page.locator('[aria-label="장소 검색 시트"]');
const tab = (page, name) => page.getByRole('tab', { name, exact: true });
async function selected(page, name) { assert.equal(await tab(page, name).getAttribute('aria-selected'), 'true'); }
/** Let React flush updates that a non-React caller (the hardware back key) scheduled, so absence checks are not racy. */
const settle = (page) => page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0))));
/** Android back key through the app's BackHandler stand-in. Returns whether the app handled it. */
async function back(page) { const handled = await page.evaluate(() => window.__campoBack()); await settle(page); return handled; }
async function absent(locator) { await settle(locator.page()); assert.equal(await locator.count(), 0, `expected none of ${locator}`); }
const checked = async (locator, value) => assert.equal(await locator.getAttribute('aria-checked'), String(value));
const isSelected = async (locator, value = true) => assert.equal(await locator.getAttribute('aria-selected'), String(value));
const radio = (page, name) => page.getByRole('radio', { name, exact: true });
const toggle = (page) => page.getByRole('switch', { name: '건물에서 층 고르기' }); // gone: buildings are tapped on the map itself
const wheelchair = (page) => page.getByRole('switch', { name: '휠체어 가능' });
const roundTrip = (page) => page.getByRole('switch', { name: '왕복 보기(돌아오는 길 포함)' });
const roadview = (page) => page.getByRole('dialog');
/** Exact visible text (route leg titles: '오는 길' is also part of '돌아오는 길'). */
const exactText = (page, value) => page.getByText(value, { exact: true }).filter({ visible: true });
/** 축제 부스 목록 카드: 접근성 이름은 「부스 이름, 분류(또는 휴무), 상세 보기」. */
const boothRow = (page) => page.getByRole('button', { name: /^.+, (주점|부스|공연|편의|휴무), 상세 보기$/ });
const searchBox = (page) => searchSheet(page).getByRole('textbox', { name: '장소 검색어' });
/** 홈 화면 「주변 시설」: 축제 지도는 이 메뉴 안에 있다(첫 화면 경로 3개 이하). 3D 보기는 떠 있는 버튼. */
async function openFacilities(page) {
  const chip = button(page, '주변 시설');
  if (!(await chip.count())) return;
  if ((await chip.first().getAttribute('aria-expanded')) !== 'true') await chip.first().click();
}
/** Developer menu: no badge on the map any more; dev builds open it by long-pressing the 3D button. */
async function openDev(page) {
  const box = await page.getByRole('button', { name: /^3D 보기/ }).first().boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down(); await page.waitForTimeout(800); await page.mouse.up();
}
/** Developer data switch; the sheet is collapsed first so the floating menu is never under it. */
async function useDemo(page, name, example = null) {
  const collapse = button(page, '시트 접기');
  if (await collapse.count()) await collapse.first().click();
  await openDev(page); await button(page, name).click();
  if (!example) return;
  if (await collapse.count()) await collapse.first().click();
  await openDev(page); await button(page, example).click();
}
/** Value shown above a Stat label in the route sheet (e.g. 계단 → "0곳"). */
const stat = (page, label) => page.evaluate((name) => [...document.querySelectorAll('span')].find((el) => el.textContent === name && el.offsetParent !== null)?.previousElementSibling?.textContent ?? null, label);
/** Route numbers as the sheet shows them and as the map stand-in received them. */
async function routeNumbers(page) {
  const sheet = await page.evaluate(() => {
    const time = document.querySelector('[aria-label$="분"]:not([role])');
    const dist = [...document.querySelectorAll('span')].find((el) => /^\d+m( · 왕복)?$/.test(el.textContent ?? '') && el.offsetParent !== null);
    return { minutes: time ? Number.parseInt(time.getAttribute('aria-label'), 10) : null, distance: dist ? Number.parseInt(dist.textContent, 10) : null };
  });
  const mapLine = await text(page, '검사 경로 좌표').textContent();
  const steps = await page.getByRole('button', { name: /^\d+단계\. / }).count();
  return { ...sheet, mapDistance: Number(/· (\d+)m/.exec(mapLine)[1]), steps };
}
const modeNames = ['가장 빠른 길', '계단 없는 길', '계단 최소', '휠체어', '엘리베이터 우선'];
async function onlyMode(page, name) { for (const other of modeNames) await isSelected(button(page, other), other === name); }
/** CAMPO_UI_ONLY=<regex> runs only matching scenarios (local debugging; the full run is the check). */
const only = process.env.CAMPO_UI_ONLY ? new RegExp(process.env.CAMPO_UI_ONLY) : null;
async function scenario(name, run, viewport = { width: 390, height: 844 }, source = null, query = '') {
  if (only && !only.test(name)) return;
  const page = await browser.newPage({ viewport });
  const errors = [];
  const reads = new Map();
  page.on('pageerror', (error) => errors.push(error.message));
  page.setDefaultTimeout(7000);
  try {
    if (source) await page.route('https://example.test/rest/v1/**', async (route) => {
      const request = route.request();
      if (request.method() === 'OPTIONS') { await route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'apikey,authorization', 'Access-Control-Allow-Methods': 'GET' } }); return; }
      assert.equal(request.method(), 'GET');
      const endpoint = new URL(request.url());
      const table = endpoint.pathname.split('/').at(-1);
      assert.ok(Object.hasOwn(LIVE_ROWS, table), `unexpected public table: ${table}`);
      if (!['festival_days', 'campus_photos', 'campus_map_files'].includes(table)) assert.equal(endpoint.searchParams.get('is_published'), 'eq.true');
      if (table === 'campus_map_files') assert.match(endpoint.searchParams.get('campus_id') ?? '', /^eq\.hanyang-seoul(?:-festival)?$/);
      if (table === 'campus_photos') assert.equal(endpoint.searchParams.get('campus_id'), 'eq.hanyang-seoul');
      const count = (reads.get(table) ?? 0) + 1;
      reads.set(table, count);
      if (source === 'offline' || (source === 'retry' && count === 1)) {
        await new Promise((resolve) => setTimeout(resolve, 300));
        await route.abort('failed');
        return;
      }
      if (source === 'retry') await new Promise((resolve) => setTimeout(resolve, 300));
      if (source === 'recovering' && table === 'festival_days') {
        if (count === 1) { await route.abort('failed'); return; }
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
      if (source === 'photo-error' && table === 'campus_photos') { await route.fulfill({ status: 503, body: '{}' }); return; }
      const baseMapWithoutIndoors = source === 'outdoor-map' && table === 'campus_map_files'
        && endpoint.searchParams.get('campus_id') === 'eq.hanyang-seoul';
      const rows = baseMapWithoutIndoors ? DEMO_CAMPUS.files.map((file) => file.path === 'campus.json'
        ? { ...file, text: JSON.stringify({ ...JSON.parse(file.text), id: 'hanyang-seoul' }) }
        : file)
        : ['festival-position', 'cross-tab'].includes(source) && table === 'festival_stalls'
        ? LIVE_ROWS[table].map((row) => ({ ...row, node_id: 'n_out_55bcp5', map_number: 7, area_label: '검사 구역' }))
        : source === 'cross-tab' && table === 'school_events'
        ? LIVE_ROWS[table].map((row) => ({ ...row, node_id: 'n_out_55bcp5' }))
        : source === 'cross-tab' && table === 'essay_sessions'
        ? LIVE_ROWS[table].map((row) => ({ ...row, destination_node_id: 'n_out_55bcp5' }))
        : source === 'event-links' && table === 'school_events'
        ? [{ ...LIVE_ROWS.school_events[0], link_url: 'https://example.test/official-event', node_id: 'n_out_55bcp5' },
           { ...LIVE_ROWS.school_events[0], id: 'other-event', title: '다른 검사 행사', link_url: 'http://example.test/unsafe-event', node_id: 'n_out_okpk39' }]
        : source === 'empty' ? [] : source === 'bad-node' && table === 'essay_sessions'
        ? LIVE_ROWS[table].map((row) => ({ ...row, destination_node_id: 'missing-campus-node' })) : LIVE_ROWS[table];
      await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(rows) });
    });
    const params = new URLSearchParams(query); if (source) params.set('source', source);
    await page.goto(params.size ? `${url}?${params}` : url);
    await text(page, params.has('essay-estimate') ? '논술 안내' : '가장 가까운 화장실').waitFor();
    await run(page);
    assert.deepEqual(errors, []);
    results.push({ name, passed: true }); console.log('PASS', name);
  } catch (error) {
    await page.screenshot({ path: join(output, `failure-${results.length + 1}.png`) }).catch(() => {});
    results.push({ name, passed: false, error: String(error) });
    console.error('FAIL', name, String(error));
    process.exitCode = 1;
  } finally { await page.close(); }
}
/** The real CampusMap over the fake MapLibre (campusMap.html): marker layout and re-render work per region event. */
async function markerScenario(name, run) {
  if (only && !only.test(name)) return;
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.setDefaultTimeout(7000);
  try {
    await page.goto(`${url}campusMap.html?n=1000`);
    await page.waitForFunction(() => window.__campoMap && document.querySelector('[data-marker]'));
    await run(page);
    assert.deepEqual(errors, []);
    results.push({ name, passed: true }); console.log('PASS', name);
  } catch (error) {
    await page.screenshot({ path: join(output, `failure-${results.length + 1}.png`) }).catch(() => {});
    results.push({ name, passed: false, error: String(error) });
    console.error('FAIL', name, String(error));
    process.exitCode = 1;
  } finally { await page.close(); }
}
/** The real CampusMap over the fake MapLibre style stack (layerOrder.html): the native draw order after each prop change. */
async function layerScenario(name, run) {
  if (only && !only.test(name)) return;
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.setDefaultTimeout(7000);
  try {
    await page.goto(`${url}layerOrder.html`);
    await page.waitForFunction(() => window.__campoSet && window.__campoLayerOrder().includes('app-festival-booth'));
    await run(page);
    assert.deepEqual(errors, []);
    results.push({ name, passed: true }); console.log('PASS', name);
  } catch (error) {
    results.push({ name, passed: false, error: String(error) });
    console.error('FAIL', name, String(error));
    process.exitCode = 1;
  } finally { await page.close(); }
}
/**
 * Draw-order bands, bottom → top: map ground (walk areas, ways, indoor veil, floor outline, 3D glass, mapped buildings) <
 * route and guidance lines < festival overlay < building names < place dots. Within a line, its white casing is below it.
 */
// Same bands as src/features/map/layerStack.ts (the vitest test/festivalLayerOrder.test.ts checks the source order with it).
const LAYER_BANDS = [
  /^(background|landcover|landuse|park|water|waterway|road-|building$|building-outline$|road-name$|campus-name$)/,
  /^app-(outdoor|indoor-mask|building-fill|building-border|3d-|mapped-|marked-)/,
  /^app-(alt-route|route-connector|route|route-highlight|floor-|nav-step)/,
  /^app-festival-/,
  /^app-building-name-/,
  /^app-place-dots$/,
];
function assertLayerOrder(order, label) {
  const band = (id) => LAYER_BANDS.findIndex((re) => re.test(id));
  for (const id of order) assert.notEqual(band(id), -1, `${label}: unknown layer ${id}`);
  for (let i = 1; i < order.length; i++) assert.ok(band(order[i - 1]) <= band(order[i]), `${label}: ${order[i - 1]} is drawn over ${order[i]}\n${order.join('\n')}`);
  for (const [below, above] of [['app-route-outline', 'app-route-line'], ['app-route-highlight-outline', 'app-route-highlight-line'], ['app-nav-step-outline', 'app-nav-step-line'], ['app-route-line', 'app-route-highlight-outline'], ['app-route-highlight-line', 'app-nav-step-outline'], ['app-festival-booth', 'app-festival-queue-line'], ['app-mapped-building-fill', 'app-festival-queue-line'], ['app-route-line', 'app-festival-queue-line'], ['app-festival-gate', 'app-place-dots']]) {
    if (order.includes(below) && order.includes(above)) assert.ok(order.indexOf(below) < order.indexOf(above), `${label}: ${below} over ${above}`);
  }
}
/** The real BoothSheet for the example booth (boothSheet.html), its photos served from supabase/examples/booth-photos. */
async function boothSheetScenario(name, run) {
  if (only && !only.test(name)) return;
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.setDefaultTimeout(7000);
  try {
    await page.clock.setFixedTime(new Date('2026-12-03T12:00:00+09:00'));
    await page.route('https://example-ref.supabase.co/storage/v1/object/public/festival-booth-photos/examples/*', async (route) => {
      const file = new URL(route.request().url()).pathname.split('/').at(-1);
      await route.fulfill({ status: 200, contentType: 'image/webp', path: join(root, 'supabase/examples/booth-photos', file) });
    });
    await page.goto(`${url}boothSheet.html`);
    await run(page);
    assert.deepEqual(errors, []);
    results.push({ name, passed: true }); console.log('PASS', name);
  } catch (error) {
    await page.screenshot({ path: join(output, `failure-${results.length + 1}.png`) }).catch(() => {});
    results.push({ name, passed: false, error: String(error) });
    console.error('FAIL', name, String(error));
    process.exitCode = 1;
  } finally { await page.close(); }
}
async function handoffSearch(page, expected, action = '여기까지 길찾기') {
  await button(page, action).click();
  await selected(page, '지도·길찾기');
  const dialog = searchSheet(page); await dialog.waitFor();
  assert.equal(await dialog.getByRole('textbox', { name: '장소 검색어' }).inputValue(), expected);
  await button(page, '검색 닫기').click();
}
/**
 * 정보 겹침 금지: 한 화면에 같은 문구가 두 번 보이면 실패한다. 화면에 보이는 글자 덩어리(자식 요소가 없는 요소)를 모아
 * 정규화(공백·끝 문장부호)한 뒤, 여러 번 나온 것을 찾는다. 한 글자·단위·개발용 검사 버튼은 문구가 아니므로 뺀다.
 * 목록에서 같은 라벨이 반복되는 것은 데이터(장소·부스 이름)라 `allow`로 설명과 함께 뺀다.
 */
async function repeatedPhrases(page, allow = []) {
  const lines = await page.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll('*')) {
      if (el.children.length > 0) continue;
      // 하단 탭은 화면이 아니라 이동 수단이라 뺀다.
      if (el.closest('[role="tab"],[role="tablist"],nav')) continue;
      // 단계별 안내의 한 줄은 같은 말이 다른 건물에서 다시 나올 수 있는 길 안내다(같은 안내 문구가 두 번 나오는 것과 다르다).
      const step = el.closest('[aria-label]');
      if (/^\d+단계\./.test(step?.getAttribute('aria-label') ?? '')) continue;
      const value = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (!value) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      out.push(value);
    }
    return out;
  });
  const counts = new Map();
  for (const raw of lines) {
    const value = raw.replace(/\s*[·•,.]$/, '').trim();
    const korean = (value.match(/[가-힣]/g) ?? []).length;
    const counted = korean >= 2 || /^\d+(?:\.\d+)? ?(?:분|m|km|곳|번)$/.test(value);
    if (!counted || allow.some((pattern) => pattern.test(value))) continue;
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts].filter(([, n]) => n > 1).map(([value, n]) => `${value} ×${n}`);
}
async function assertNoRepeats(page, screen, allow = []) {
  const repeats = await repeatedPhrases(page, allow);
  assert.deepEqual(repeats, [], `${screen}: 같은 문구가 두 번 보입니다\n${repeats.join('\n')}`);
}
try {
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch(url)).ok) break; } catch {}
    if (i === 79) throw Error('UI harness did not start. See server.log.');
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  browser = await chromium.launch({ executablePath: process.env.CAMPO_CHROMIUM ?? '/usr/bin/chromium', headless: true, args: ['--no-sandbox'] });
  await scenario('five tabs, retained detail and back navigation', async (p) => {
    for (const name of ['지도·길찾기', '논술', '축제', '학교행사', '내정보']) { await tab(p, name).click(); await selected(p, name); }
    await tab(p, '논술').click(); await button(p, '11/29(일)').click();
    await p.getByRole('textbox', { name: '시험·고사장 검색' }).fill('상경');
    await button(p, '고사장 상세 보기').click(); await text(p, '가상 상경계열 오전').waitFor();
    await tab(p, '축제').click(); await tab(p, '논술').click();
    await button(p, '시험 목록으로').waitFor();
    await p.evaluate(() => window.__campoBack()); await button(p, '고사장 상세 보기').waitFor();
    await p.evaluate(() => window.__campoBack()); await selected(p, '지도·길찾기');
  });
  await scenario('essay date and multiword search, checklist, favorites and route handoff', async (p) => {
    await tab(p, '논술').click(); await button(p, '11/28(토)').click();
    await p.getByRole('textbox', { name: '시험·고사장 검색' }).fill('오후   402');
    assert.equal(await button(p, '고사장 상세 보기').count(), 1);
    await button(p, '고사장 상세 보기').click();
    await text(p, '실제 시험 일정·고사장·준비물은 학교 공식 공지를 확인해 주세요.').waitFor();
    const supplies = p.getByRole('progressbar', { name: '준비물·유의사항 진행률' });
    const timeline = p.getByRole('progressbar', { name: '입실 동선 체크리스트 진행률' });
    const arrival = p.getByRole('checkbox', { name: /고사장 건물 도착/ });
    const room = p.getByRole('checkbox', { name: /고사실·준비물 확인/ });
    assert.equal(await timeline.getAttribute('aria-valuemax'), '2');
    await text(p, '출발지를 선택하고 길찾기를 완료하면 권장 출발 시각을 확인할 수 있습니다.').waitFor();
    await absent(p.getByRole('checkbox', { name: /입실 마감|출발하기/ }));
    for (const name of ['수험표(예시)', '신분증(예시)', '검정 필기구(예시)']) await p.getByRole('checkbox', { name }).click();
    await text(p, '준비물을 모두 확인하셨습니다.').waitFor();
    assert.equal(await supplies.getAttribute('aria-valuenow'), '3');
    assert.equal(await timeline.getAttribute('aria-valuenow'), '0');
    await arrival.click(); await room.click(); await text(p, '입실 동선을 모두 확인하셨습니다.').waitFor();
    assert.equal(await timeline.getAttribute('aria-valuenow'), '2');
    await room.click(); await absent(text(p, '입실 동선을 모두 확인하셨습니다.'));
    assert.equal(await timeline.getAttribute('aria-valuenow'), '1');

    await button(p, '시험 목록으로').click();
    const search = p.getByRole('textbox', { name: '시험·고사장 검색' });
    assert.equal(await search.inputValue(), '오후   402');
    await search.fill('결과없는시험'); await text(p, '검색어와 일치하는 시험이 없습니다.').waitFor();
    await button(p, '검색어 초기화').click(); assert.equal(await search.inputValue(), '');
    await button(p, '고사장 상세 보기').first().click();
    assert.equal(await supplies.getAttribute('aria-valuenow'), '0');
    assert.equal(await timeline.getAttribute('aria-valuenow'), '0');
    await button(p, '시험 목록으로').click();
    await search.fill('가상 시험관 402');
    await button(p, '고사장 상세 보기').click();
    assert.equal(await supplies.getAttribute('aria-valuenow'), '3');
    await checked(arrival, true); await checked(room, false);
    await button(p, '즐겨찾기 추가').click(); await text(p, '내정보의 즐겨찾기에 저장했습니다.').waitFor();
    await button(p, '즐겨찾기 해제').click(); await text(p, '즐겨찾기를 해제했습니다.').waitFor();
    await button(p, '즐겨찾기 추가').click(); await handoffSearch(p, '가상 시험관 가상 402호', '고사장 길찾기');
    await tab(p, '내정보').click(); await button(p, '기타').click();
    await exactText(p, '전체 1개').waitFor(); await exactText(p, '기타 1개').waitFor();
    await button(p, '부스').click(); await exactText(p, '부스 0개').waitFor();
    await text(p, '선택한 분류에 담은 즐겨찾기가 없습니다.').waitFor();
    await button(p, '전체 보기').click(); await isSelected(button(p, '전체'));
    await button(p, '기타').click(); await text(p, '일반 지도 · 예시').waitFor();
    await handoffSearch(p, '가상 시험관 가상 402호');
    await tab(p, '내정보').click(); await isSelected(button(p, '기타'));
    await button(p, '가상 시험관 가상 402호 즐겨찾기 해제').evaluate((element) => { element.click(); element.click(); });
    await text(p, '아직 담은 항목이 없습니다').waitFor(); await exactText(p, '기타 0개').waitFor();
    await button(p, '실행 취소').evaluate((element) => { element.click(); element.click(); });
    await exactText(p, '기타 1개').waitFor();
    await tab(p, '논술').click(); await button(p, '즐겨찾기 해제').waitFor();
  });
  await scenario('essay estimate matches only the current venue and updates departure', async (p) => {
    await button(p, '고사장 상세 보기').first().click();
    const depart = p.getByRole('checkbox', { name: /출발하기/ });
    const arrival = p.getByRole('checkbox', { name: /고사장 건물 도착/ });
    const timeline = p.getByRole('progressbar', { name: '입실 동선 체크리스트 진행률' });
    await arrival.click();
    await button(p, '검사: 다른 고사장 경로').click(); await absent(depart);
    await button(p, '검사: 같은 지점의 축제 경로').click(); await absent(depart);
    assert.equal(await timeline.getAttribute('aria-valuemax'), '2');
    await button(p, '검사: 10분 경로').click(); await depart.waitFor(); await depart.click();
    const firstTime = await depart.getAttribute('aria-label');
    assert.equal(await timeline.getAttribute('aria-valuenow'), '2');
    assert.equal(await timeline.getAttribute('aria-valuemax'), '3');
    await button(p, '검사: 20분 경로').click();
    assert.notEqual(await depart.getAttribute('aria-label'), firstTime);
    await checked(depart, false); await checked(arrival, true);
    await button(p, '검사: 경로 지우기').click(); await absent(depart);
    assert.equal(await timeline.getAttribute('aria-valuemax'), '2');
    assert.equal(await timeline.getAttribute('aria-valuenow'), '1');
  }, undefined, null, 'essay-estimate=1');
  await scenario('festival days, view tabs, zone chips, block booth detail with day chips, favorites and directions', async (p) => {
    await tab(p, '축제').click(); await text(p, '이 날짜의 공연 정보가 아직 공개되지 않았습니다').waitFor();
    await button(p, 'DAY 2 · 10/2(금)').click(); await text(p, 'fromis_9').waitFor(); await text(p, '17시 이후 성동 03-2번 버스 회차 지점 변경').waitFor();
    // 안내 전환 줄은 탭(세그먼트)이고, 부스 목록은 축제 오버레이 블록(한마당 주점 13칸, 2일차 11곳 + 휴무 2칸)이다.
    await tab(p, '부스').click(); await isSelected(tab(p, '부스'));
    await button(p, '한마당 (11)').click(); await isSelected(button(p, '한마당 (11)'));
    assert.equal(await boothRow(p).count(), 13);
    assert.equal(await exactText(p, '휴무').count(), 2);
    await p.getByRole('textbox', { name: '축제 부스 검색' }).fill('hvc');
    assert.equal(await boothRow(p).count(), 1);
    await button(p, 'HVC 주점, 주점, 상세 보기').click();
    // 지도 탭 부스 시트와 같은 날짜 칩·운영일. 처음은 고른 날(2일차), 1일차를 누르면 그날 번호.
    await exactText(p, 'HVC 주점').first().waitFor(); await text(p, '1일차·2일차 모두 운영합니다').waitFor();
    await isSelected(button(p, '2일차 2026-10-02')); await exactText(p, '10번').waitFor();
    await button(p, '1일차 2026-10-01').click(); await exactText(p, '12번').waitFor();
    await p.getByLabel('부스 위치 미니 지도', { exact: true }).waitFor();
    await button(p, '즐겨찾기 추가').click(); await text(p, '내정보의 즐겨찾기에 저장했습니다.').waitFor();
    await button(p, '여기까지 길찾기').click(); await selected(p, '지도·길찾기'); await text(p, '검사 축제 오버레이 활성').waitFor();
    await tab(p, '내정보').click(); await button(p, '부스').click(); await text(p, 'HVC 주점').waitFor();
  });
  await scenario('festival block map above the list, empty filters, date summary and favorite removal', async (p) => {
    await tab(p, '축제').click();
    await text(p, '16:00–22:00').waitFor();
    await tab(p, '부스').click();
    const mini = p.getByLabel('부스 배치도 미니 지도', { exact: true });
    const row = boothRow(p);
    const map = await mini.boundingBox();
    const list = await row.first().boundingBox();
    assert.ok(map.width > 240 && map.height >= 200 && list.y > map.y + map.height);
    // 서버 날짜별 표가 비어 있어도 오버레이 이름으로 13곳(축제 하루 = 1일차 이름).
    await button(p, '전체 (13)').waitFor(); await button(p, '한마당 (13)').waitFor();
    assert.equal(await row.count(), 13);
    const query = p.getByRole('textbox', { name: '축제 부스 검색' });
    await query.fill('오렌지');
    await row.click();
    await p.getByLabel('부스 위치 미니 지도', { exact: true }).scrollIntoViewIfNeeded();
    await button(p, '즐겨찾기 추가').click();
    await text(p, '내정보의 즐겨찾기에 저장했습니다.').waitFor();
    await button(p, '즐겨찾기 해제').click();
    await text(p, '즐겨찾기를 해제했습니다.').waitFor();
    await button(p, '← 부스 목록으로').click();
    assert.equal(await query.inputValue(), '오렌지');
    await query.fill('찾을 수 없는 검색어');
    await text(p, '조건에 맞는 부스가 없습니다').waitFor();
    assert.equal(await row.count(), 0);
    assert.equal((await mini.boundingBox()).height, map.height);
    await button(p, '검색 및 필터 초기화').click();
    assert.equal(await query.inputValue(), '');
    assert.equal(await row.count(), 13);
  }, { width: 320, height: 568 }, 'festival-position');
  await scenario('festival search handoff returns to its detail and clears origin on a manual map tab press', async (p) => {
    await tab(p, '축제').click();
    await button(p, 'DAY 2 · 10/2(금)').click();
    await tab(p, '부스').click();
    const query = p.getByRole('textbox', { name: '축제 부스 검색' });
    await query.fill('시끄러운 밤');
    await boothRow(p).click();
    await button(p, '여기까지 길찾기').click();
    await text(p, '검사 축제 오버레이 활성').waitFor();
    assert.equal(await back(p), true);
    await selected(p, '지도·길찾기');
    assert.equal(await back(p), true);
    await selected(p, '지도·길찾기');
    assert.equal(await back(p), true);
    await selected(p, '축제');
    await button(p, '← 부스 목록으로').waitFor();
    await button(p, '← 부스 목록으로').click();
    assert.equal(await query.inputValue(), '시끄러운 밤');
    await isSelected(button(p, 'DAY 2 · 10/2(금)'));
    await boothRow(p).click();
    await button(p, '여기까지 길찾기').click();
    await text(p, '검사 축제 오버레이 활성').waitFor();
    await tab(p, '지도·길찾기').click();
    assert.equal(await back(p), true);
    assert.equal(await back(p), true);
    assert.equal(await back(p), false);
    await selected(p, '지도·길찾기');
  });
  await scenario('festival notice reload and traffic, wristband and safety disclosures', async (p) => {
    await tab(p, '축제').click();
    await text(p, '예시 정보 안내').waitFor();
    assert.equal(await p.getByText(/서버에 연결하지 못해 예시 정보를 표시하고 있습니다/).filter({ visible: true }).count(), 1);
    await button(p, '다시 불러오기').click();
    await button(p, '다시 불러오기').waitFor();
    const traffic = button(p, /17시 이후 성동 03-2번 버스 회차 지점 변경/);
    assert.equal(await traffic.getAttribute('aria-expanded'), 'false');
    await traffic.click();
    await text(p, '한양대학교 응급의료센터 부근에서 회차').waitFor();
    await traffic.click();
    await absent(text(p, '한양대학교 응급의료센터 부근에서 회차'));
    await tab(p, '이용안내').click();
    await button(p, '팔찌 부스 정보 보기').click();
    await text(p, '지도에 등록된 부스 위치가 없습니다.').waitFor();
    await button(p, '← 이용 안내로').click();
    await button(p, /안전사고·비상 대피 요령 접기/).click();
    await button(p, /안전사고·비상 대피 요령 펼치기/).waitFor();
  });
  await scenario('festival retry indicates progress and removes the fallback notice after recovery', async (p) => {
    await tab(p, '축제').click();
    await text(p, '예시 정보 안내').waitFor();
    await button(p, '다시 불러오기').click();
    const inProgress = button(p, '불러오는 중…');
    await inProgress.waitFor();
    assert.equal(await inProgress.isDisabled(), true);
    await text(p, '검사 서버 축제').waitFor();
    await absent(text(p, '예시 정보 안내'));
    await absent(inProgress);
  }, undefined, 'recovering');
  await scenario('shared retry waits for photos and keeps a festival block detail', async (p) => {
    await tab(p, '축제').click();
    await tab(p, '부스').click();
    await boothRow(p).first().click();
    await button(p, '← 부스 목록으로').waitFor();

    let releasePhotos;
    const holdPhotos = new Promise((resolve) => { releasePhotos = resolve; });
    let festivalReads = 0;
    await p.route('https://example.test/rest/v1/**', async (route) => {
      const table = new URL(route.request().url()).pathname.split('/').at(-1);
      const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'apikey,authorization', 'Access-Control-Allow-Methods': 'GET' };
      if (route.request().method() === 'OPTIONS') { await route.fulfill({ status: 204, headers }); return; }
      if (table === 'festival_days' && ++festivalReads === 1) { await route.fulfill({ status: 503, headers, json: [] }); return; }
      if (table === 'campus_photos') await holdPhotos;
      await route.fulfill({ status: 200, headers, json: LIVE_ROWS[table] });
    });

    const firstFailure = p.waitForResponse((response) => new URL(response.url()).pathname.endsWith('/festival_days') && response.status() === 503);
    await button(p, '다시 불러오기').click();
    await firstFailure;
    await tab(p, '논술').click();
    await settle(p);
    const loading = button(p, '불러오는 중…');
    await loading.waitFor();
    assert.ok(await loading.isDisabled());
    await tab(p, '축제').click();
    await button(p, '← 부스 목록으로').waitFor();
    assert.ok(await loading.isDisabled());
    assert.equal(festivalReads, 1);

    releasePhotos();
    await button(p, '다시 불러오기').click();
    await text(p, '검사 서버 축제').waitFor();
    await absent(text(p, '예시 정보 안내'));
    // 부스 상세는 오버레이 블록 기준이라 서버 콘텐츠로 바뀌어도 그 블록이 지도에 있으면 그대로 남는다.
    await button(p, '← 부스 목록으로').waitFor();
    assert.equal(festivalReads, 2);
  }, undefined, 'offline');

  await scenario('essay and school event details survive the map back stack', async (p) => {
    for (const [name, open, action] of [['논술', '고사장 상세 보기', '고사장 길찾기'], ['학교행사', '행사 상세 보기', '여기까지 길찾기']]) {
      await tab(p, name).click();
      await button(p, open).first().click();
      await button(p, action).click();
      await searchBox(p).waitFor();
      assert.equal(await back(p), true);
      assert.equal(await back(p), true);
      await button(p, `← ${name} 화면으로`).click();
      await selected(p, name);
      await button(p, action).waitFor();
    }
  }, undefined, 'live');
  await scenario('festival and ordinary directions switch campus scope', async (p) => {
    await tab(p, '축제').click();
    await tab(p, '입장·동선').click();
    await button(p, 'GATE A 길찾기').click();
    await text(p, '검사 축제 오버레이 활성').waitFor();
    await text(p, '출발지와 도착지를 선택하면 경로를 확인할 수 있습니다').waitFor();

    await tab(p, '학교행사').click();
    await p.getByRole('textbox', { name: '학교행사 검색' }).fill('가상 학술팀');
    await button(p, '행사 상세 보기').click();
    await handoffSearch(p, '가상 강연관 201호');
    await text(p, '예시 장소는 실제 위치가 아닐 수 있습니다').waitFor();
    await absent(exactText(p, '검사 축제 오버레이 활성'));
    await absent(text(p, '검사 경로 좌표'));

    await tab(p, '축제').click();
    await button(p, 'GATE A 길찾기').click();
    await text(p, '검사 축제 오버레이 활성').waitFor();
    await tab(p, '논술').click();
    await button(p, '고사장 상세 보기').first().click();
    await handoffSearch(p, '가상 시험관 가상 301호', '고사장 길찾기');
    await absent(exactText(p, '검사 축제 오버레이 활성'));
  });
  await scenario('cross-tab directions use stored mode, scoped estimates and the current return origin', async (p) => {
    const route = text(p, '검사 경로 좌표');
    const festivalOverlay = text(p, '검사 축제 오버레이 활성');
    const setStart = async () => {
      await button(p, '출발: 검색해서 선택해 주세요').click();
      await searchBox(p).fill('제1공학관 출입구');
      await searchSheet(p).getByRole('button', { name: /^제1공학관 출입구, .*북쪽 위치/ }).first().click();
      await route.waitFor();
    };
    const openMap = async (action, scope, mode) => {
      await button(p, action).click();
      await selected(p, '지도·길찾기');
      if (scope === 'festival') await festivalOverlay.waitFor();
      else await absent(festivalOverlay);
      await onlyMode(p, mode);
    };

    await tab(p, '내정보').click();
    await radio(p, '계단 회피').click();
    await tab(p, '축제').click();
    await p.getByRole('heading', { name: '축제', exact: true }).waitFor();
    await tab(p, '부스').click();
    const boothQuery = p.getByRole('textbox', { name: '축제 부스 검색' });
    await boothQuery.fill('오렌지볼');
    await boothRow(p).click();
    await button(p, '즐겨찾기 추가').click();
    await openMap('여기까지 길찾기', 'festival', '계단 없는 길');
    await setStart();

    // The two mock content rows point to the same node ID, but their maps are different.
    await tab(p, '논술').click();
    await button(p, '고사장 상세 보기').click();
    const depart = p.getByRole('checkbox', { name: /출발하기/ });
    await absent(depart);
    await tab(p, '축제').click();
    await openMap('여기까지 길찾기', 'festival', '계단 없는 길');
    await route.waitFor();
    await button(p, '출발·도착 수정').click();
    await button(p, '길찾기 닫기').click();
    await button(p, '← 축제 화면으로').click();
    await button(p, '← 부스 목록으로').click();
    assert.equal(await boothQuery.inputValue(), '오렌지볼');

    await boothRow(p).click();
    await openMap('여기까지 길찾기', 'festival', '계단 없는 길');
    await setStart();
    await tab(p, '학교행사').click();
    const eventQuery = p.getByRole('textbox', { name: '학교행사 검색' });
    await eventQuery.fill('검사 주최');
    await button(p, '행사 상세 보기').click();
    await button(p, '즐겨찾기 추가').click();
    await openMap('여기까지 길찾기', 'base', '계단 없는 길');
    await absent(route);
    await button(p, '길찾기 닫기').click();
    await button(p, '← 학교행사 화면으로').click();
    await button(p, '← 행사 목록으로').click();
    assert.equal(await eventQuery.inputValue(), '검사 주최');

    await tab(p, '논술').click();
    await openMap('고사장 길찾기', 'base', '계단 없는 길');
    await setStart();
    await button(p, '가장 빠른 길').click();
    await tab(p, '논술').click();
    await depart.waitFor();
    await tab(p, '내정보').click();
    await checked(radio(p, '계단 회피'), true);
    for (const [category, scope] of [['행사', 'base'], ['부스', 'festival']]) {
      await button(p, category).filter({ visible: true }).click();
      await openMap('여기까지 길찾기', scope, '계단 없는 길');
      if (await route.count()) await button(p, '출발·도착 수정').click();
      await button(p, '길찾기 닫기').click();
      await button(p, '← 내정보 화면으로').click();
      await isSelected(button(p, category));
    }
    await tab(p, '지도·길찾기').click();
    await absent(button(p, '← 내정보 화면으로'));
    assert.equal(await back(p), false);
  }, undefined, 'cross-tab');

  await scenario('event category and search, detail, route and favorite handoff', async (p) => {
    await p.clock.setFixedTime(new Date('2026-11-26T12:00:00+09:00'));
    await tab(p, '학교행사').click(); await text(p, '가상 행사 운영 안내').waitFor(); await button(p, '다가오는 행사').click(); await eventChip(p, '강연').click();
    await p.getByRole('textbox', { name: '학교행사 검색' }).fill('가상 학술팀');
    assert.equal(await button(p, '행사 상세 보기').count(), 1); await button(p, '행사 상세 보기').click();
    await exactText(p, '가상 학술팀').waitFor(); await text(p, '등록된 공식 원문 링크가 없습니다.').waitFor(); await button(p, '즐겨찾기 추가').click(); await handoffSearch(p, '가상 강연관 201호');
    await tab(p, '내정보').click(); await button(p, '행사').click(); await handoffSearch(p, '가상 강연관 201호');
  });
  await scenario('event list state, clear search and missing location at large text', async (p) => {
    await p.evaluate(() => { window.__campoFontScale = 1.6; window.dispatchEvent(new Event('resize')); });
    await tab(p, '학교행사').click();
    await eventChip(p, '공지').click();
    await text(p, '고정 공지 1건 · 일반 행사 1건').waitFor();
    const query = p.getByRole('textbox', { name: '학교행사 검색' });
    await query.fill('일정 확인');
    await text(p, '고정 공지 0건 · 일반 행사 1건').waitFor();
    await button(p, '행사 상세 보기').click();
    await text(p, '종일 (한국시간)').waitFor();
    assert.equal(await button(p, '여기까지 길찾기').isDisabled(), true);
    assert.equal(await back(p), true);
    assert.equal(await query.inputValue(), '일정 확인');
    await isSelected(eventChip(p, '공지'));
    await button(p, '행사 검색어 지우기').click();
    assert.equal(await query.inputValue(), '');
    await text(p, '고정 공지 1건 · 일반 행사 1건').waitFor();
  }, { width: 320, height: 568 });
  await scenario('event official link failure stays with its detail', async (p) => {
    await tab(p, '학교행사').click();
    await text(p, '검사 서버 행사').waitFor();
    assert.equal(await text(p, '예시 정보 안내').count(), 0);
    await button(p, '행사 상세 보기').first().click();
    await text(p, '종료 미정').waitFor();
    await button(p, '원문 보기 · 외부 브라우저').click();
    assert.ok((await p.evaluate(() => window.__campoLinks)).includes('https://example.test/official-event'));
    await p.evaluate(() => { window.__campoLinks.push = () => { throw new Error('browser unavailable'); }; });
    await button(p, '원문 보기 · 외부 브라우저').click();
    await text(p, '링크를 열지 못했습니다.').waitFor();
    await button(p, '← 행사 목록으로').click();
    await button(p, '행사 상세 보기').last().click();
    await text(p, '등록된 공식 원문 링크가 없습니다.').waitFor();
    await absent(text(p, '링크를 열지 못했습니다.'));
  }, undefined, 'event-links');
  await scenario('event registered destination uses base map and rejects a festival-only ID', async (p) => {
    await openFacilities(p);
    const festival = p.getByRole('switch', { name: '축제 지도' });
    await festival.click();
    await text(p, '검사 축제 오버레이 활성').waitFor();
    // 메뉴를 접어도 축제 지도가 켜져 있으면 「축제 켜짐」 칩이 남는다.
    await button(p, '주변 시설').click();
    assert.equal(await festival.count(), 1);
    await checked(festival, true);
    await exactText(p, '축제 켜짐').waitFor();
    await tab(p, '학교행사').click();
    await button(p, '행사 상세 보기').first().click();
    await button(p, '여기까지 길찾기').click();
    await text(p, '출발지와 도착지를 선택하면 경로를 확인할 수 있습니다').waitFor();
    await absent(searchSheet(p));
    await absent(text(p, '검사 축제 오버레이 활성'));
    await button(p, '길찾기 닫기').click();
    await openFacilities(p);
    await festival.click();
    await text(p, '검사 축제 오버레이 활성').waitFor();
    await tab(p, '학교행사').click();
    await button(p, '← 행사 목록으로').click();
    await button(p, '행사 상세 보기').last().click();
    await handoffSearch(p, '검사 행사관');
    await absent(text(p, '검사 축제 오버레이 활성'));
    await absent(text(p, 'n_out_okpk39'));
  }, undefined, 'event-links');
  await scenario('event live empty state does not show demo or filter recovery', async (p) => {
    await tab(p, '학교행사').click();
    await text(p, '공개된 학교행사가 아직 없습니다.').waitFor();
    await absent(button(p, '전체 일정 보기'));
    await absent(text(p, '예시 정보 안내'));
  }, undefined, 'empty');
  if (process.env.CAMPO_UI_EVENT_INTEGRATION) {
    await scenario('event integration returns from map and preserves filters', async (p) => {
      await p.clock.setFixedTime(new Date('2026-11-26T12:00:00+09:00'));
      await tab(p, '학교행사').click();
      await button(p, '다가오는 행사').click();
      await eventChip(p, '강연').click();
      const query = p.getByRole('textbox', { name: '학교행사 검색' });
      await query.fill('가상 학술팀');
      await button(p, '행사 상세 보기').click();
      const save = button(p, '즐겨찾기 추가');
      assert.equal(await save.textContent(), '☆');
      await save.click();
      const remove = button(p, '즐겨찾기 해제');
      assert.equal(await remove.textContent(), '★');
      await remove.click();
      await text(p, '즐겨찾기를 해제했습니다.').waitFor();
      await button(p, '여기까지 길찾기').click();
      await searchSheet(p).waitFor();
      assert.equal(await back(p), true);
      await selected(p, '지도·길찾기');
      assert.equal(await back(p), true);
      await selected(p, '지도·길찾기');
      assert.equal(await back(p), true);
      await selected(p, '학교행사');
      await text(p, '가상 학술팀').waitFor();
      await button(p, '← 행사 목록으로').click();
      assert.equal(await query.inputValue(), '가상 학술팀');
      await isSelected(eventChip(p, '강연'));
      await isSelected(button(p, '다가오는 행사'));
    });
    await scenario('event integration deduplicates retry and clears a removed detail', async (p) => {
      await tab(p, '학교행사').click();
      await text(p, '서버에서 행사 정보를 불러오지 못해 예시 정보를 표시합니다.').waitFor();
      assert.equal(await text(p, '서버에 연결하지 못해 예시 정보를 표시합니다.').count(), 0);
      await button(p, '행사 상세 보기').first().click();
      let reads = 0;
      let release;
      const waitForResponse = new Promise((resolve) => { release = resolve; });
      await p.route('https://example.test/rest/v1/**', async (route) => {
        const table = new URL(route.request().url()).pathname.split('/').at(-1);
        const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'apikey,authorization', 'Access-Control-Allow-Methods': 'GET' };
        if (route.request().method() === 'OPTIONS') { await route.fulfill({ status: 204, headers }); return; }
        if (table === 'school_events') { reads++; await waitForResponse; }
        await route.fulfill({ status: 200, headers, json: LIVE_ROWS[table] });
      });
      await button(p, '다시 불러오기').evaluate((el) => { el.click(); el.click(); });
      assert.equal(await button(p, '불러오는 중…').isDisabled(), true);
      release();
      await text(p, '검사 서버 행사').waitFor();
      await absent(button(p, '← 행사 목록으로'));
      await absent(text(p, '예시 정보 안내'));
      assert.equal(reads, 1);
    }, undefined, 'offline');
  }
  await scenario('empty filter recovery, pinned notices and app information links', async (p) => {
    await tab(p, '학교행사').click();
    await p.getByRole('textbox', { name: '학교행사 검색' }).fill('검색결과가없는문자열');
    await text(p, '조건에 맞는 행사가 없습니다').waitFor();
    await button(p, '전체 일정 보기').click(); assert.equal(await button(p, '행사 상세 보기').count(), 7);
    await eventChip(p, '공지').click(); await text(p, '가상 행사 운영 안내').waitFor();
    assert.equal(await button(p, '행사 상세 보기').count(), 2);
    await tab(p, '내정보').click(); await p.getByRole('link', { name: 'Expo · MIT · 외부 링크 열기' }).click(); await button(p, '기기 앱 설정 열기').click();
    const links = await p.evaluate(() => window.__campoLinks);
    assert.ok(links.includes('https://github.com/expo/expo')); assert.ok(links.includes('app-settings'));
  });
  await scenario('Me legal and contact links report failures beside the row and licenses expand', async (p) => {
    await tab(p, '내정보').click();
    const privacy = 'https://stew0927-kr.github.io/campo-legal/privacy.html';
    const terms = 'https://stew0927-kr.github.io/campo-legal/terms.html';
    const contact = 'mailto:stew0927@gmail.com';
    const legal = (name) => p.getByRole('link', { name: `${name} · 외부 링크 열기` });
    const email = p.getByRole('link', { name: '문의처 stew0927@gmail.com' });
    await email.waitFor();
    assert.equal(await exactText(p, 'stew0927@gmail.com').count(), 1);
    await p.evaluate((url) => { window.__campoFailedLink = url; }, privacy);
    await legal('개인정보 처리방침').click();
    const privacyError = legal('개인정보 처리방침').locator('..').getByRole('alert');
    await privacyError.getByText(/링크를 열지 못했습니다/).waitFor();
    await legal('이용약관').click(); await absent(privacyError);
    await p.evaluate((url) => { window.__campoFailedLink = url; }, contact);
    await email.click(); await email.locator('..').getByRole('alert').getByText(/이메일 앱을 열지 못했습니다/).waitFor();
    assert.deepEqual(await p.evaluate(() => window.__campoLinks), [privacy, terms, contact]);
    const licenses = button(p, '주요 사용 패키지 라이선스 전문 보기');
    assert.equal(await licenses.getAttribute('aria-expanded'), 'false');
    await licenses.click();
    const collapse = button(p, '라이선스 전문 접기');
    assert.equal(await collapse.getAttribute('aria-expanded'), 'true');
    const lastLicense = p.getByRole('heading', { name: 'react-native-safe-area-context', exact: true });
    await lastLicense.scrollIntoViewIfNeeded();
    const bounds = await lastLicense.boundingBox();
    const tabs = await tab(p, '내정보').boundingBox();
    assert.ok(bounds && tabs && bounds.y + bounds.height < tabs.y);
    await collapse.click(); await absent(lastLicense);
  }, { width: 320, height: 568 });
  await scenario('Me permission checks refresh on reentry and foreground without requesting GPS', async (p) => {
    await p.evaluate(() => { window.__campoPermission = 'undetermined'; window.__campoPausePermission = true; });
    await tab(p, '내정보').click();
    await p.waitForFunction(() => Boolean(window.__campoFinishPermission));
    assert.equal(await exactText(p, '확인 중').count(), 2);
    assert.equal(await button(p, '권한 다시 확인').isDisabled(), true);
    await p.evaluate(() => { window.__campoAppState('active'); window.__campoPausePermission = false; window.__campoFinishPermission(); });
    await exactText(p, '미허용').first().waitFor();
    assert.equal(await exactText(p, '미허용').count(), 2);
    assert.equal(await p.evaluate(() => window.__campoPermissionReads), 1);

    await p.evaluate(() => { window.__campoPermission = 'blocked'; window.__campoFailedLink = 'app-settings'; });
    await button(p, '권한 다시 확인').click();
    await text(p, '기기 설정에서 위치 권한을 허용해 주세요.').waitFor();
    assert.equal(await exactText(p, '거절됨').count(), 2);
    await button(p, '기기 앱 설정 열기').click(); await text(p, '기기 설정을 열지 못했습니다.').waitFor();
    await p.evaluate(() => { window.__campoFailedLink = undefined; });
    await button(p, '기기 앱 설정 열기').click(); await absent(text(p, '기기 설정을 열지 못했습니다.'));
    await p.evaluate(() => { window.__campoAppState('background'); window.__campoPermission = 'granted'; window.__campoAppState('active'); });
    await text(p, '지도에서 현재 위치 안내를 사용할 수 있습니다.').waitFor();
    assert.equal(await exactText(p, '허용됨').count(), 2);

    await tab(p, '논술').click(); await selected(p, '논술');
    await p.evaluate(() => { window.__campoPermission = 'error'; });
    await tab(p, '내정보').click(); await text(p, '위치 권한을 확인하지 못했습니다.').waitFor();
    assert.equal(await exactText(p, '확인 불가').count(), 2);
    assert.equal(await p.evaluate(() => window.__campoPermissionRequests ?? 0), 0);
  });
  await scenario('walking preferences update real map controls and denied GPS stays manual', async (p) => {
    await tab(p, '내정보').click(); await p.getByRole('radio', { name: '휠체어 보행', exact: true }).click();
    await tab(p, '지도·길찾기').click(); await button(p, '길찾기').click();
    assert.equal(await button(p, '휠체어').getAttribute('aria-selected'), 'true');
    await button(p, '길찾기 닫기').click(); await text(p, '가장 가까운 화장실').waitFor();
    await button(p, '내 위치로 이동').click(); await text(p, '위치 권한이 없어도 출발지와 목적지를 직접 선택').waitFor();
    await button(p, '길찾기').click(); await button(p, '출발: 검색해서 선택해 주세요').click();
    await button(p, '현재 위치를 출발지로').click(); await text(p, '위치 권한이 없어도 출발지와 목적지를 직접 선택').waitFor();
    assert.equal(await searchSheet(p).count(), 0);
    await button(p, '길찾기 닫기').click();
    // The latest bundled campus has mapped buildings. They are entered through the sheet, or by tapping the map.
    assert.equal(await toggle(p).count(), 0);
    await button(p, '건물 목록').click();
    await button(p, /^제1공학관, /).waitFor();
  });
  await scenario('Me default mode survives reload and stays separate from an open map route', async (p) => {
    const settingsFile = 'fixture://campo-default-mode-v1.txt';
    await tab(p, '내정보').click();
    await radio(p, '휠체어 보행').click(); await radio(p, '계단 회피').click();
    await checked(radio(p, '계단 회피'), true);
    await p.getByRole('heading', { name: '계단 회피', exact: true }).waitFor();
    await p.waitForFunction((path) => localStorage.getItem(path) === 'step_free', settingsFile);
    await p.reload();
    await button(p, '길찾기').click(); await onlyMode(p, '계단 없는 길');
    await button(p, '길찾기 닫기').click();

    await useDemo(p, '실내·계단·엘리베이터 시험', '정문 → 가상 408호 선택');
    await button(p, '길찾기').click(); await text(p, '검사 경로 좌표').waitFor();
    await button(p, '가장 빠른 길').click(); await onlyMode(p, '가장 빠른 길');
    await tab(p, '내정보').click(); await radio(p, '계단 회피').waitFor();
    await checked(radio(p, '계단 회피'), true);
    await radio(p, '휠체어 보행').click(); await checked(radio(p, '휠체어 보행'), true);
    await tab(p, '지도·길찾기').click(); await text(p, '검사 경로 좌표').waitFor();
    await onlyMode(p, '가장 빠른 길');
    await back(p); await back(p);
    await button(p, '길찾기').click(); await onlyMode(p, '휠체어');

    await p.waitForFunction((path) => localStorage.getItem(path) === 'wheelchair', settingsFile);
    await p.evaluate((path) => localStorage.setItem(path, 'unknown-mode'), settingsFile);
    await p.reload(); await button(p, '길찾기').click(); await onlyMode(p, '가장 빠른 길');
  });
  await scenario('granted GPS centres the map and can become the start', async (p) => {
    await p.evaluate(() => { window.__campoGps = { lat: 37.5572, lng: 127.045 }; });
    await button(p, '내 위치로 이동').click(); await text(p, '검사 카메라 이동 1회').waitFor();
    await button(p, '길찾기').click(); await button(p, '출발: 검색해서 선택해 주세요').click();
    await button(p, '현재 위치를 출발지로').click(); await button(p, '출발: 현재 위치').waitFor();
    await text(p, '현재 위치를 출발지로 선택했습니다').waitFor();
  });
  await scenario('home search focuses a place, sets endpoints and routes with bottom travel modes', async (p) => {
    await openDev(p); await button(p, '야외 가상 경로 시험').click();
    await button(p, '장소 검색 열기').click();
    let dialog = searchSheet(p); await dialog.getByRole('textbox', { name: '장소 검색어' }).fill('가상 시험 지점 1');
    await dialog.getByRole('button', { name: /가상 시험 지점 1/ }).click();
    await text(p, '검사 선택 장소: 가상 시험 지점 1').waitFor(); await text(p, '검사 카메라 이동 1회').waitFor();
    await button(p, '출발지로').click(); await button(p, '출발: 가상 시험 지점 1').waitFor();
    await button(p, '도착: 검색해서 선택해 주세요').click(); dialog = searchSheet(p);
    await dialog.getByRole('textbox').fill('가상 시험 지점 3'); await dialog.getByRole('button', { name: /가상 시험 지점 3/ }).click();
    await text(p, '검사 경로 좌표').waitFor(); await text(p, '단계별 안내').waitFor();
    await button(p, '계단 없는 길').click(); assert.equal(await button(p, '계단 없는 길').getAttribute('aria-selected'), 'true');
    await text(p, '검사 경로 좌표').waitFor();
    await p.evaluate(() => window.__campoBack()); await button(p, '출발: 가상 시험 지점 1').waitFor();
    assert.equal(await text(p, '검사 경로 좌표').count(), 0);
    await button(p, '출발·도착 바꾸기').click(); await text(p, '검사 경로 좌표').waitFor();
    await button(p, '출발·도착 수정').click(); await button(p, '출발: 가상 시험 지점 3').waitFor();
    await p.evaluate(() => window.__campoBack()); await text(p, '가장 가까운 화장실').waitFor();
    await button(p, '길찾기').click(); await button(p, '출발: 검색해서 선택해 주세요').waitFor();
  });
  await scenario('saved places survive reload and work as either route field', async (p) => {
    await button(p, '장소 검색 열기').click();
    await searchBox(p).fill('제1공학관 출입구');
    const candidates = searchSheet(p).getByRole('button', { name: /^제1공학관 출입구, .*같은 층의/ });
    assert.equal(await candidates.count(), 2);
    const north = candidates.filter({ hasText: '북쪽 위치' });
    await north.click();
    await button(p, '장소 즐겨찾기').click();
    await isSelected(button(p, '장소 즐겨찾기 해제'));
    await text(p, '즐겨찾기에 저장했습니다.').waitFor();
    await p.waitForFunction(() => Boolean(localStorage.getItem('fixture://campo-favorites-v1-1.json')));
    await p.reload();
    await tab(p, '내정보').click(); await button(p, '장소').click();
    await exactText(p, '제1공학관 출입구').waitFor();
    await text(p, '같은 층의 북쪽 위치').waitFor();
    await tab(p, '지도·길찾기').click(); await button(p, '길찾기').click();
    await button(p, '출발: 검색해서 선택해 주세요').click();
    await text(p, '즐겨찾기 장소').waitFor();
    const saved = () => searchSheet(p).getByRole('button', { name: /^제1공학관 출입구, .*북쪽 위치.*즐겨찾기에 저장됨/ });
    assert.equal(await saved().count(), 1);
    await saved().click();
    await button(p, '출발: 제1공학관 출입구').waitFor();
    await absent(searchSheet(p));
    await button(p, '도착: 검색해서 선택해 주세요').click();
    await saved().click();
    await text(p, '출발지와 목적지가 같습니다.').waitFor();
    await tab(p, '내정보').click(); await button(p, '제1공학관 출입구 즐겨찾기 해제').click();
    await text(p, '아직 담은 항목이 없습니다.').waitFor();
    await p.waitForFunction(() => {
      const data = localStorage.getItem('fixture://campo-favorites-v1-0.json');
      return data && JSON.parse(data).items.length === 0;
    });
    await p.reload();
    await tab(p, '내정보').click();
    await text(p, '아직 담은 항목이 없습니다.').waitFor();
  }, { width: 393, height: 850 });
  await scenario('route sheet header, scroll area and footer stay separate', async (p) => {
    await useDemo(p, '실내·계단·엘리베이터 시험', '정문 → 가상 408호 선택');
    await button(p, '길찾기').click();
    await text(p, '검사 경로 좌표').waitFor();
    const expand = button(p, '시트 크게 펼치기');
    await expand.click();
    const collapse = button(p, '시트 접기');
    const header = await collapse.boundingBox();
    const footer = await button(p, '위치 안내 시작').boundingBox();
    assert.ok(header && footer && header.y + header.height <= footer.y);
    await text(p, '단계별 안내').scrollIntoViewIfNeeded();
    assert.equal((await collapse.boundingBox()).y, header.y);
    assert.equal((await button(p, '위치 안내 시작').boundingBox()).y, footer.y);
    await collapse.click();
    await button(p, '시트 펼치기').waitFor();
    await p.getByText(/^\d+분 · \d+m$/).waitFor();
    await absent(button(p, '위치 안내 시작'));
    await button(p, '시트 펼치기').click();
    await button(p, '위치 안내 시작').waitFor();
  }, { width: 360, height: 760 });
  await scenario('selection back, half-screen search, building switch and floor picker', async (p) => {
    await openDev(p); await button(p, '실내·계단·엘리베이터 시험').click();
    // 1. A place picked from a search with words: ← drops it and reopens that search; ← again (hardware) → plain map.
    await button(p, '장소 검색 열기').click();
    await searchSheet(p).getByRole('textbox', { name: '장소 검색어' }).fill('408');
    await searchSheet(p).getByRole('button', { name: /408/ }).first().click();
    await button(p, '선택 취소').waitFor(); assert.equal(await button(p, '장소 검색 열기').count(), 0);
    await button(p, '선택 취소').click();
    assert.equal(await searchSheet(p).getByRole('textbox', { name: '장소 검색어' }).inputValue(), '408');
    await back(p); assert.equal(await searchSheet(p).count(), 0);
    await button(p, '장소 검색 열기').waitFor(); assert.equal(await button(p, '선택 취소').count(), 0);
    // The search selection entered A동 4층; go back outdoors for the rest.
    await button(p, '실외 지도로 나가기').click(); await text(p, '실외 지도').waitFor();
    // A place tapped on the map: ← goes straight back to the map, no search.
    await button(p, /^검사 지점:/).first().click(); await button(p, '선택 취소').click();
    assert.equal(await searchSheet(p).count(), 0); await button(p, '장소 검색 열기').waitFor();
    // 4. Opening a building in the search list moves the camera and keeps the sheet open on its floor chips.
    await button(p, '장소 검색 열기').click(); await searchSheet(p).getByRole('button', { name: /^A동,/ }).click();
    await text(p, '검사 카메라 이동 2회').waitFor(); await text(p, '검사 검색 건물: bldg_A').waitFor();
    // A floor chip lists that floor's facilities in the sheet and shows the floor's corridors and icons on the map at once.
    assert.equal(await searchSheet(p).count(), 1); await searchSheet(p).getByRole('button', { name: /^A동 4층, 시설/ }).click();
    await text(p, '검사 실내: bldg_A 4층').waitFor(); assert.equal(await searchSheet(p).count(), 1);
    await button(p, '검색 닫기').click(); await settle(p); assert.equal(await searchSheet(p).count(), 0);
    // Closed: the camera stays at the building (no reset), nothing is selected and the floor stays on the map.
    await text(p, '검사 카메라 이동 2회').waitFor(); assert.equal(await button(p, '선택 취소').count(), 0);
    await text(p, '검사 실내: bldg_A 4층').waitFor();
    await button(p, '실외 지도로 나가기').click(); await text(p, '실외 지도').waitFor();
    // 3. No switch: mapped buildings are highlighted on the plain map; a tap opens the floor card, a floor enters it.
    assert.equal(await toggle(p).count(), 0); await text(p, '검사 건물 강조').waitFor();
    await button(p, '검사 건물 누르기: bldg_B').click(); await button(p, '층 선택 닫기').waitFor();
    await back(p); assert.equal(await button(p, '층 선택 닫기').count(), 0);
    await button(p, '검사 건물 누르기: bldg_B').click(); await button(p, 'B동 2층').click();
    await text(p, 'B동 · 2층').waitFor(); await text(p, '검사 실내: bldg_B 2층').waitFor();
    // Another highlighted building can be picked from inside; a one-floor building opens at once.
    await button(p, '검사 건물 누르기: bldg_C').click(); await text(p, '검사 실내: bldg_C 5층').waitFor();
    // Leaving the building goes back to the outdoor map, where the buildings stay tappable.
    await button(p, '실외 지도로 나가기').click(); await text(p, '실외 지도').waitFor();
    await text(p, '검사 건물 강조').waitFor();
  });
  await scenario('manual demo route, map selection cancel and map point start', async (p) => {
    await openDev(p); await button(p, '야외 가상 경로 시험').click();
    await button(p, '길찾기').click();
    for (const [field, name] of [['출발', '가상 시험 지점 1'], ['도착', '가상 시험 지점 3']]) {
      await button(p, new RegExp(`^${field}:`)).click(); const dialog = searchSheet(p);
      await dialog.getByRole('textbox').fill(name); await dialog.getByRole('button', { name: new RegExp(name) }).click();
    }
    await text(p, '검사 경로 좌표').waitFor();
    await button(p, '출발·도착 수정').click(); await button(p, '길찾기 닫기').click();
    await button(p, '길찾기').click(); await button(p, '도착: 검색해서 선택해 주세요').waitFor();
    await button(p, /^출발:/).click(); await button(p, '지도에서 출발 선택').click(); await button(p, '지도 선택 취소').click();
    assert.equal(await button(p, '지도 선택 취소').count(), 0);
    // Naver-style picking: a tap does not pick; the map moves under the centre pin and 이 위치로 설정 confirms.
    await button(p, /^출발:/).click(); await button(p, '지도에서 출발 선택').click(); await text(p, '지도를 움직여 위치를 지정하세요').waitFor();
    await button(p, '검사: 지도 임의 점 선택').click(); await button(p, '지도 선택 취소').waitFor();
    await button(p, '검사: 지도를 움직여 가운데 맞추기').click(); await button(p, '이 위치로 설정').click();
    await absent(button(p, '지도 선택 취소')); await button(p, /^출발: (?!검색해서)/).waitFor();
  });
  await scenario('no repeated phrase on the map home sheet and the route result', async (p) => {
    // 개발용 검사 버튼은 실제 앱에 없으므로 문구 검사에서 뺀다.
    const dev = [/^검사/];
    await button(p, '시트 펼치기').click(); await settle(p);
    await text(p, '실외 지도').waitFor();
    await assertNoRepeats(p, '지도 홈 시트', dev);
    const collapse = button(p, '시트 접기'); if (await collapse.count()) await collapse.click();
    await button(p, '장소 검색 열기').click();
    await searchSheet(p).getByRole('textbox', { name: '장소 검색어' }).fill('401');
    await searchSheet(p).getByRole('button', { name: /401/ }).first().click();
    await button(p, '도착지로').click();
    await button(p, /^출발:/).click();
    await searchSheet(p).getByRole('textbox', { name: '장소 검색어' }).fill('공업센터');
    await searchSheet(p).getByRole('button', { name: /공업센터/ }).first().click();
    // 출발지가 정해지면 길찾기를 바로 시작한다(그 화면에서는 「길찾기」 버튼이 없다).
    const find = button(p, '길찾기'); if (await find.count()) await find.click();
    await text(p, '검사 경로 좌표').waitFor();
    const expand = button(p, '시트 크게 펼치기'); if (await expand.count()) await expand.click();
    await p.getByRole("button", { name: /^경로 후보 / }).first().waitFor();
    // 후보 카드가 시간·거리를 크게 보여 주므로 위 요약에서 같은 숫자를 다시 쓰지 않는다.
    await assertNoRepeats(p, '경로 결과', dev);
    await p.screenshot({ path: join(output, 'no-repeat-route.png') });
  });
  await boothSheetScenario('no repeated phrase on the festival booth sheet', async (p) => {
    await text(p, '말랑하냥').waitFor();
    await assertNoRepeats(p, '축제 부스');
  });
  await scenario('indoor route, floor controls and cross-tab intent clears the developer fixture', async (p) => {
    await openDev(p); await button(p, '실내·계단·엘리베이터 시험').click();
    await openDev(p); await button(p, '정문 → 가상 408호 선택').click();
    await button(p, '엘리베이터 우선').click(); await button(p, '길찾기').click();
    await text(p, '검사 경로 좌표').waitFor(); await text(p, '층 (엘리베이터)').waitFor();
    // Route planning stays on the outdoor map even when the end is a room (the building is opened by the user).
    await text(p, '실외 지도').waitFor(); assert.equal(await button(p, '실외 지도로 나가기').count(), 0);
    await button(p, '건물 목록').click(); await button(p, /^A동, 4개 층/).click();
    await button(p, 'A동 4층').click(); await text(p, 'A동 · 4층').waitFor(); await text(p, '검사 실내: bldg_A 4층').waitFor();
    assert.equal(await toggle(p).count(), 0);
    await button(p, '휠체어').click(); assert.equal(await button(p, '휠체어').getAttribute('aria-selected'), 'true'); await text(p, '검사 경로 좌표').waitFor();
    await tab(p, '논술').click(); await button(p, '고사장 상세 보기').first().click(); await handoffSearch(p, '가상 시험관 가상 301호', '고사장 길찾기');
    await text(p, '한양대학교 서울캠퍼스').waitFor();
    await absent(text(p, '개발용 가상 경로입니다.'));
  });
  await scenario('intercepted public server rows appear in existing tabs and photos reach the map', async (p) => {
    // 사진을 읽었다는 안내는 지도 시트에 띄우지 않는다.
    await text(p, '가장 가까운 화장실').waitFor(); await absent(text(p, '서버 공개 사진'));
    await tab(p, '논술').click(); await text(p, '검사 서버 논술').waitFor(); await absent(text(p, '예시 정보 안내'));
    assert.equal(await text(p, '차기 시즌 프로토타입').count(), 0);
    await button(p, '고사장 상세 보기').click(); await handoffSearch(p, '검사 고사관 101호', '고사장 길찾기');
    await tab(p, '축제').click(); await text(p, '검사 서버 출연진').waitFor(); await absent(text(p, '예시 정보 안내'));
    // 부스 목록은 축제 오버레이 블록(서버 날짜별 표가 비어 있으면 오버레이 이름). 부스 블록은 지도 지점이 있어 바로 지도로 간다.
    await tab(p, '부스').click(); await text(p, '오렌지볼').waitFor(); await absent(text(p, '검사 서버 부스'));
    await p.getByRole('textbox', { name: '축제 부스 검색' }).fill('오렌지볼');
    await boothRow(p).click(); await button(p, '여기까지 길찾기').click(); await selected(p, '지도·길찾기');
    await text(p, '검사 축제 오버레이 활성').waitFor();
    await tab(p, '학교행사').click(); await text(p, '검사 서버 행사').waitFor(); await button(p, '행사 상세 보기').click(); await handoffSearch(p, '검사 행사관');
    await tab(p, '내정보').click(); await text(p, '콘텐츠는 서버 공개 데이터입니다').waitFor();
  }, undefined, 'live');
  await scenario('empty public server stays empty rather than silently substituting demo rows', async (p) => {
    await text(p, '가장 가까운 화장실').waitFor(); await absent(text(p, '서버에 공개된 한양대 사진이 없습니다'));
    await tab(p, '논술').click(); await text(p, '서버에 공개된 논술 일정이 없습니다').waitFor();
    await tab(p, '축제').click(); await text(p, '공개된 축제 정보가 없습니다').waitFor();
    await tab(p, '학교행사').click(); await text(p, '공개된 학교행사가 아직 없습니다.').waitFor();
    assert.equal(await text(p, '가상 입학설명회').count(), 0);
  }, undefined, 'empty');
  await scenario('essay published rows and empty states', async (p) => {
    await tab(p, '논술').click(); await text(p, '검사 서버 논술').waitFor();
    await absent(text(p, '예시 정보 안내'));
    await button(p, '고사장 상세 보기').click();
    await absent(text(p, '예시'));
    await handoffSearch(p, '검사 고사관 101호', '고사장 길찾기');
  }, undefined, 'live');
  await scenario('essay empty public content', async (p) => {
    await tab(p, '논술').click(); await text(p, '서버에 공개된 논술 일정이 없습니다').waitFor();
    await absent(text(p, '예시 정보 안내'));
    await absent(button(p, '고사장 상세 보기'));
  }, undefined, 'empty');
  await scenario('failed public reads show explicit demo fallback and remain retryable', async (p) => {
    // 사진 실패 문구도 지도 시트에는 띄우지 않는다(지도와 문구로 안내는 그대로).
    await text(p, '가장 가까운 화장실').waitFor(); await absent(text(p, '사진 서버에 연결하지 못했습니다'));
    await tab(p, '논술').click();
    await text(p, '예시 정보 안내').waitFor(); await text(p, '가상 인문계열 오전').waitFor();
    const notice = p.getByText(/서버에 연결하지 못해 예시 정보를 표시합니다/);
    assert.equal(await notice.count(), 1);
    assert.equal((await notice.textContent()).match(/서버에 연결/g)?.length, 1);
    await button(p, '다시 불러오기').click();
    const loading = button(p, '불러오는 중…');
    await loading.waitFor(); assert.equal(await loading.isDisabled(), true);
    await button(p, '다시 불러오기').waitFor(); assert.equal(await notice.count(), 1);
  }, undefined, 'offline');
  await scenario('essay retry replaces examples and coalesces rapid taps', async (p) => {
    await tab(p, '논술').click(); await text(p, '예시 정보 안내').waitFor();
    let requests = 0;
    p.on('request', (request) => {
      if (request.method() === 'GET' && new URL(request.url()).pathname === '/rest/v1/essay_sessions') requests++;
    });
    await button(p, '다시 불러오기').evaluate((element) => { element.click(); element.click(); });
    const loading = button(p, '불러오는 중…');
    await loading.waitFor(); assert.equal(await loading.isDisabled(), true);
    await text(p, '검사 서버 논술').waitFor(); await absent(text(p, '예시 정보 안내'));
    assert.equal(requests, 1);
  }, undefined, 'retry');
  await scenario('photo outage does not replace successful public content with demo data', async (p) => {
    await text(p, '가장 가까운 화장실').waitFor(); await absent(text(p, '사진 서버에 연결하지 못했습니다')); await tab(p, '논술').click(); await text(p, '검사 서버 논술').waitFor();
    await absent(text(p, '예시 정보 안내'));
  }, undefined, 'photo-error');
  await scenario('cross-tab destination clears a pending map selection', async (p) => {
    await button(p, '길찾기').click(); await button(p, /^출발:/).click(); await button(p, '지도에서 출발 선택').click(); await button(p, '지도 선택 취소').waitFor();
    await tab(p, '논술').click(); await button(p, '고사장 상세 보기').first().click();
    await handoffSearch(p, '가상 시험관 가상 301호', '고사장 길찾기');
    assert.equal(await button(p, '지도 선택 취소').count(), 0);
    await button(p, '출발: 검색해서 선택해 주세요').waitFor();
    await button(p, '도착: 검색해서 선택해 주세요').waitFor();
    assert.equal(await button(p, '길찾기').isDisabled(), true);
  });
  await scenario('nonexistent server destination never becomes an engine endpoint', async (p) => {
    await tab(p, '논술').click(); await button(p, '고사장 상세 보기').click();
    await handoffSearch(p, '검사 고사관 101호', '고사장 길찾기');
    await text(p, '연결된 지도 지점이 아직 없습니다').waitFor();
    await button(p, '도착: 검색해서 선택해 주세요').waitFor();
    assert.equal(await button(p, '길찾기').isDisabled(), true);
  }, undefined, 'bad-node');
  await scenario('out-of-campus route failure shows guidance without a stale route', async (p) => {
    await openDev(p); await button(p, '야외 가상 경로 시험').click();
    await button(p, '길찾기').click(); await button(p, '도착: 검색해서 선택해 주세요').click();
    await searchSheet(p).getByRole('textbox').fill('결과없는장소');
    await text(p, '검색 결과가 없습니다').waitFor();
    await searchSheet(p).getByRole('textbox').fill('가상 시험 지점 3');
    await searchSheet(p).getByRole('button', { name: /가상 시험 지점 3/ }).click();
    await button(p, /^출발:/).click(); await button(p, '지도에서 출발 선택').click();
    await button(p, '검사: 지도를 캠퍼스 밖으로 움직이기').click(); await button(p, '이 위치로 설정').click();
    await text(p, '선택한 위치 근처에 연결할 보행로가 없습니다.').waitFor();
    assert.equal(await text(p, '검사 경로 좌표').count(), 0);
  });
  /* ---------- 1. Half-screen search: a building moves the camera; closing keeps it there ---------- */
  await scenario('search: a building moves the camera and 검색 닫기 keeps camera, mark and no selection', async (p) => {
    await useDemo(p, '실내·계단·엘리베이터 시험');
    await button(p, '장소 검색 열기').click();
    await searchSheet(p).getByRole('button', { name: /^B동,/ }).click();
    await text(p, '검사 카메라 이동 1회').waitFor(); await text(p, '배율 18').waitFor(); await text(p, '검사 검색 건물: bldg_B').waitFor();
    // The sheet stays open on that building's floors.
    await searchSheet(p).getByRole('button', { name: /^B동 2층, 시설 \d+곳$/ }).waitFor();
    const where = await text(p, '검사 카메라 위치').textContent();
    await button(p, '검색 닫기').click(); await absent(searchSheet(p));
    assert.equal(await text(p, '검사 카메라 위치').textContent(), where);
    await text(p, '검사 카메라 이동 1회').waitFor(); await absent(text(p, '검사 카메라 이동 2회'));
    await absent(button(p, '선택 취소')); await absent(text(p, '검사 선택 장소'));
    await text(p, '검사 검색 건물: bldg_B').waitFor(); await text(p, '실외 지도').waitFor(); await absent(text(p, '검사 실내'));
    await button(p, '장소 검색 열기').waitFor();
  });
  await scenario('search: a building place found by words enters its floor and ← keeps the camera', async (p) => {
    await useDemo(p, '실내·계단·엘리베이터 시험');
    await button(p, '장소 검색 열기').click(); await searchBox(p).fill('B동 201');
    assert.equal(await searchSheet(p).getByRole('button', { name: /, B동 · 2층/ }).count(), 1);
    await searchSheet(p).getByRole('button', { name: /^201호 강의실, / }).click();
    await text(p, '검사 선택 장소: 201호 강의실').waitFor(); await text(p, '검사 실내: bldg_B 2층').waitFor(); await text(p, 'B동 · 2층').waitFor();
    await text(p, '검사 카메라 이동 1회').waitFor();
    await button(p, '선택 취소').click(); assert.equal(await searchBox(p).inputValue(), 'B동 201');
    await back(p); await absent(searchSheet(p)); await absent(text(p, '검사 선택 장소'));
    // Dropping the selection does not move the camera or leave the floor.
    await text(p, '검사 카메라 이동 1회').waitFor(); await text(p, '검사 실내: bldg_B 2층').waitFor();
  });
  await scenario('search: drilling to a floor and back up, then 검색 닫기 keeps the building', async (p) => {
    await useDemo(p, '실내·계단·엘리베이터 시험');
    await button(p, '장소 검색 열기').click(); const sheet = searchSheet(p);
    await sheet.getByRole('button', { name: /^A동,/ }).click(); await text(p, '검사 카메라 이동 1회').waitFor();
    await sheet.getByRole('button', { name: /^A동 4층, 시설/ }).click(); await text(p, '검사 실내: bldg_A 4층').waitFor();
    await sheet.getByRole('button', { name: /^A동 4층 여자 화장실, 여자 화장실/ }).waitFor();
    await isSelected(sheet.getByRole('button', { name: /^A동 4층, 시설.*지금 보는 층$/ }));
    // Another floor chip switches the list and the map floor without moving the camera.
    await sheet.getByRole('button', { name: /^A동 1층, 시설/ }).click(); await text(p, '검사 실내: bldg_A 1층').waitFor(); await absent(text(p, '검사 카메라 이동 2회'));
    // Back to the building list leaves the floor view; the camera stays.
    await button(p, '건물 목록으로 돌아가기').click(); await searchSheet(p).getByRole('button', { name: /^A동,/ }).waitFor(); await absent(text(p, '검사 카메라 이동 2회'));
    await absent(text(p, '검사 실내'));
    await sheet.getByRole('button', { name: /^A동,/ }).click(); await text(p, '검사 카메라 이동 2회').waitFor();
    await sheet.getByRole('button', { name: /^A동 4층, 시설/ }).click();
    await button(p, '검색 닫기').click(); await absent(searchSheet(p));
    await text(p, '검사 카메라 이동 2회').waitFor(); await text(p, '검사 실내: bldg_A 4층').waitFor();
    await absent(button(p, '선택 취소')); await text(p, 'A동 · 4층').waitFor();
  });
  await scenario('search: after leaving a floor and visiting another tab the searched building is kept', async (p) => {
    await useDemo(p, '실내·계단·엘리베이터 시험');
    await button(p, '검사 건물 누르기: bldg_B').click(); await button(p, 'B동 2층').click();
    await text(p, '검사 실내: bldg_B 2층').waitFor(); await button(p, '실외 지도로 나가기').click(); await text(p, '실외 지도').waitFor();
    await button(p, '장소 검색 열기').click(); await searchSheet(p).getByRole('button', { name: /^C동,/ }).click();
    await text(p, '검사 카메라 이동 1회').waitFor(); await button(p, '검색 닫기').click(); await text(p, '검사 검색 건물: bldg_C').waitFor();
    await tab(p, '논술').click(); await selected(p, '논술'); await tab(p, '지도·길찾기').click(); await selected(p, '지도·길찾기');
    await text(p, '검사 검색 건물: bldg_C').waitFor(); await text(p, '검사 카메라 이동 1회').waitFor();
    await absent(searchSheet(p)); await absent(button(p, '선택 취소')); await text(p, '실외 지도').waitFor();
    // A new search starts empty at the building list.
    await button(p, '장소 검색 열기').click(); assert.equal(await searchBox(p).inputValue(), ''); await searchSheet(p).getByRole('button', { name: /^A동,/ }).waitFor();
  });

  /* ---------- 2. ← (선택 취소) and the back key ---------- */
  await scenario('selection ←: padded words reopen trimmed, list picks and blank words go to the map', async (p) => {
    await useDemo(p, '실내·계단·엘리베이터 시험');
    await button(p, '장소 검색 열기').click(); await searchBox(p).fill('  408  ');
    await searchSheet(p).getByRole('button', { name: /^408호 강의실, / }).click(); await button(p, '선택 취소').click();
    assert.equal(await searchBox(p).inputValue(), '408');
    // Empty words: a pick from the building tree is not a "search", so ← goes to the map.
    await button(p, '검색어 지우기').click(); await searchSheet(p).getByRole('button', { name: /^A동,/ }).click();
    await searchSheet(p).getByRole('button', { name: /^A동 4층, 시설/ }).click(); await searchSheet(p).getByRole('button', { name: /^408호 강의실, / }).click();
    await text(p, '검사 선택 장소: 408호 강의실').waitFor(); await button(p, '선택 취소').click();
    await absent(searchSheet(p)); await absent(button(p, '선택 취소')); await button(p, '장소 검색 열기').waitFor();
    // Blank words behave like empty words.
    await button(p, '장소 검색 열기').click(); await searchBox(p).fill('   '); await searchSheet(p).getByRole('button', { name: /^A동,/ }).waitFor();
    await searchSheet(p).getByRole('button', { name: /^B동,/ }).click(); await searchSheet(p).getByRole('button', { name: /^B동 2층, 시설/ }).click();
    await searchSheet(p).getByRole('button', { name: /^201호 강의실, / }).click(); await button(p, '선택 취소').click();
    await absent(searchSheet(p)); await button(p, '장소 검색 열기').waitFor();
  });
  await scenario('search without results offers the building list and never creates a selection', async (p) => {
    await useDemo(p, '실내·계단·엘리베이터 시험');
    await button(p, '장소 검색 열기').click(); await searchBox(p).fill('없는강의실');
    await text(p, '검색 결과가 없습니다').waitFor(); await absent(searchSheet(p).getByRole('button', { name: /호 강의실, / }));
    await button(p, '건물·층으로 찾아보기').click(); assert.equal(await searchBox(p).inputValue(), ''); await searchSheet(p).getByRole('button', { name: /^A동,/ }).waitFor();
    await searchBox(p).fill('없는강의실'); await button(p, '검색 닫기').click(); await absent(searchSheet(p));
    await absent(button(p, '선택 취소')); await absent(text(p, '검사 선택 장소'));
    await button(p, '장소 검색 열기').click(); assert.equal(await searchBox(p).inputValue(), '');
  });
  await scenario('selection ←: a map tap and a sheet list pick go straight back; the name reopens search', async (p) => {
    await useDemo(p, '야외 가상 경로 시험');
    await button(p, '검사 지점: 가상 시험 지점 2').click();
    await button(p, '선택한 장소: 가상 시험 지점 2, 캠퍼스 야외. 눌러서 다시 검색').waitFor(); await absent(button(p, '장소 검색 열기'));
    await button(p, '선택 취소').click(); await absent(searchSheet(p)); await button(p, '장소 검색 열기').waitFor();
    await button(p, '이 보기의 장소 3곳').click(); await button(p, /^가상 시험 지점 3/).click();
    await text(p, '검사 선택 장소: 가상 시험 지점 3').waitFor(); await text(p, '검사 카메라 이동 1회').waitFor();
    assert.equal(await back(p), true); await absent(searchSheet(p)); await absent(text(p, '검사 선택 장소'));
    await button(p, '검사 지점: 가상 시험 지점 1').click(); await button(p, /^선택한 장소: 가상 시험 지점 1/).click();
    assert.equal(await searchBox(p).inputValue(), ''); await absent(button(p, '선택 취소'));
  });
  await scenario('back key: selection → its search → map, then the key goes back to the system', async (p) => {
    await useDemo(p, '실내·계단·엘리베이터 시험');
    await button(p, '장소 검색 열기').click(); await searchBox(p).fill('남자');
    await searchSheet(p).getByRole('button', { name: /^A동 4층 남자 화장실, / }).click(); await button(p, '선택 취소').waitFor();
    assert.equal(await back(p), true); assert.equal(await searchBox(p).inputValue(), '남자'); await absent(button(p, '선택 취소'));
    assert.equal(await back(p), true); await absent(searchSheet(p)); await button(p, '장소 검색 열기').waitFor();
    assert.equal(await back(p), false);
    // On another tab the key first returns to the map tab.
    await tab(p, '축제').click(); assert.equal(await back(p), true); await selected(p, '지도·길찾기');
  });
  await scenario('selection ← after the place became a start or an end', async (p) => {
    await useDemo(p, '야외 가상 경로 시험');
    await button(p, '검사 지점: 가상 시험 지점 1').click(); await button(p, '출발지로').click();
    await button(p, '출발: 가상 시험 지점 1').waitFor(); await button(p, '도착: 검색해서 선택해 주세요').waitFor(); await absent(button(p, '선택 취소'));
    assert.equal(await back(p), true); await button(p, '장소 검색 열기').waitFor(); await absent(button(p, '선택 취소'));
    await button(p, '길찾기').click(); await button(p, '출발: 검색해서 선택해 주세요').waitFor(); await button(p, '길찾기 닫기').click();
    await button(p, '장소 검색 열기').click(); await searchBox(p).fill('지점 3'); await searchSheet(p).getByRole('button', { name: /^가상 시험 지점 3, / }).click();
    await button(p, '도착지로').click(); await button(p, '도착: 가상 시험 지점 3').waitFor();
    await button(p, '출발: 검색해서 선택해 주세요').click(); await searchBox(p).fill('지점 1'); await searchSheet(p).getByRole('button', { name: /^가상 시험 지점 1, / }).click();
    await text(p, '검사 경로 좌표').waitFor(); await button(p, '출발·도착 수정').click(); await button(p, '출발: 가상 시험 지점 1').waitFor();
    assert.equal(await back(p), true); await button(p, '장소 검색 열기').waitFor(); await absent(button(p, '선택 취소')); await absent(text(p, '검사 경로 좌표'));
  });

  /* ---------- 3. Building taps (no switch) and floor card ---------- */
  await scenario('buildings: no switch; mapped buildings are tappable on the plain map, not while picking a point or navigating', async (p) => {
    await useDemo(p, '실내·계단·엘리베이터 시험');
    assert.equal(await toggle(p).count(), 0); await text(p, '검사 건물 강조 3곳').waitFor();
    assert.equal(await button(p, '건물 목록').isEnabled(), true);
    assert.equal(await button(p, /^검사 건물 누르기:/).count(), 3);
    // Picking a point on the map: buildings neither highlight nor take taps.
    await button(p, '길찾기').click(); await button(p, /^출발:/).click(); await button(p, '지도에서 출발 선택').click(); await text(p, '지도를 움직여 위치를 지정하세요').waitFor();
    await absent(text(p, '검사 건물 강조')); await absent(button(p, /^검사 건물 누르기:/));
    await button(p, '지도 선택 취소').click(); await text(p, '검사 건물 강조 3곳').waitFor();
  });
  await scenario('floor card: ✕, 지도에서 계속 보기 and back close it; a floor enters and is marked current', async (p) => {
    await useDemo(p, '실내·계단·엘리베이터 시험');
    const press = () => button(p, '검사 건물 누르기: bldg_B').click();
    await press(); await p.getByLabel('B동 층 선택').waitFor(); assert.equal(await button(p, /^B동 \d층$/).count(), 2);
    await button(p, '층 선택 닫기').click(); await absent(p.getByLabel('B동 층 선택'));
    await press(); await button(p, '지도에서 계속 보기').click(); await absent(button(p, '층 선택 닫기'));
    await press(); await text(p, '검사 선택 건물: bldg_B').waitFor(); await back(p); await absent(button(p, '층 선택 닫기')); await absent(text(p, '검사 선택 건물')); await absent(text(p, '검사 실내'));
    await press(); await button(p, 'B동 1층').click(); await absent(button(p, '층 선택 닫기'));
    await text(p, 'B동 · 1층').waitFor(); await text(p, '검사 실내: bldg_B 1층').waitFor();
    await isSelected(button(p, 'B동 1층, 지금 보는 층')); await isSelected(button(p, 'B동 2층'), false);
    await press(); await isSelected(button(p, 'B동 1층, 지금 보는 층')); await isSelected(button(p, 'B동 2층'), false);
    await button(p, 'B동 2층').click(); await text(p, '검사 실내: bldg_B 2층').waitFor(); await isSelected(button(p, 'B동 2층, 지금 보는 층'));
  });
  await scenario('inside a building: switch to another, a one-floor building enters at once, 실외 지도로 나가기 goes outdoors', async (p) => {
    await useDemo(p, '실내·계단·엘리베이터 시험');
    await button(p, '검사 건물 누르기: bldg_A').click(); await button(p, 'A동 3층').click(); await text(p, '검사 실내: bldg_A 3층').waitFor();
    await button(p, '검사 건물 누르기: bldg_C').click(); await text(p, '검사 실내: bldg_C 5층').waitFor(); await text(p, 'C동 · 5층').waitFor();
    await absent(button(p, '층 선택 닫기'));
    await button(p, '검사 건물 누르기: bldg_A').click(); await absent(button(p, /지금 보는 층$/)); await button(p, 'A동 1층').click();
    await text(p, '검사 실내: bldg_A 1층').waitFor();
    await button(p, '실외 지도로 나가기').click(); await text(p, '실외 지도').waitFor();
    await absent(text(p, '검사 실내')); await text(p, '검사 건물 강조 3곳').waitFor();
    // The sheet's building list is the screen-reader path: it moves the camera and enters a one-floor building.
    await button(p, '건물 목록').click(); await button(p, /^C동, 1개 층/).click();
    await text(p, '검사 실내: bldg_C 5층').waitFor(); await text(p, '검사 카메라 이동 1회').waitFor();
  });
  await scenario('buildings without floors and places with an unknown floor (test fixture)', async (p) => {
    await useDemo(p, '실내·계단·엘리베이터 시험'); await text(p, '검사 건물 강조 4곳').waitFor();
    await button(p, '검사 건물 누르기: bldg_D').click(); await text(p, '이 건물의 층 정보가 아직 없습니다.').waitFor();
    await absent(button(p, '층 선택 닫기')); await absent(text(p, '검사 실내'));
    await button(p, '장소 검색 열기').click(); await searchSheet(p).getByRole('button', { name: /^B동,/ }).click();
    await searchSheet(p).getByRole('button', { name: 'B동 층 미확인, 시설 1곳' }).click();
    await searchSheet(p).getByRole('button', { name: /^B동 안내데스크\(층 미확인\), B동$/ }).click();
    await text(p, '검사 선택 장소: B동 안내데스크(층 미확인)').waitFor(); await text(p, 'B동 · 층 미확인').waitFor();
    // No floor chip is current when the floor is unknown.
    await isSelected(button(p, 'B동 1층'), false); await isSelected(button(p, 'B동 2층'), false);
  }, undefined, null, 'fixture=edge');
  await scenario('server campus without indoor buildings explains the missing data and hides the building list', async (p) => {
    await text(p, '등록된 실내 건물·층 데이터가 없습니다').waitFor(); await text(p, '검사 건물 강조 0곳').waitFor();
    await absent(button(p, '건물 목록')); await absent(button(p, /^검사 건물 누르기:/));
    await absent(text(p, '오프라인 지도 사용 중'));
  }, undefined, 'outdoor-map');

  /* ---------- 4. Nearest restroom ---------- */
  const restroomRows = (p) => searchSheet(p).getByRole('button', { name: /^A동 4층 .*화장실, / });
  await scenario('restroom gender lists: 남자 drops only female, 여자 drops only male, no-gender kinds stay in both', async (p) => {
    await useDemo(p, '실내·계단·엘리베이터 시험'); await button(p, '가장 가까운 화장실 찾기').click();
    await text(p, '화장실 찾기 · 출발 위치').waitFor(); await checked(radio(p, '전체 화장실'), true);
    await searchBox(p).fill('화장실'); assert.equal(await restroomRows(p).count(), 6);
    const both = ['A동 4층 공용 화장실, 남녀공용 화장실', 'A동 4층 가족 화장실, 가족 화장실', 'A동 4층 미지정 화장실, 화장실', 'A동 4층 기타 표기 화장실, 화장실'];
    for (const [gender, gone, kept] of [['남자', '여자', '남자'], ['여자', '남자', '여자']]) {
      await radio(p, `${gender} 화장실`).click(); await checked(radio(p, `${gender} 화장실`), true); await checked(radio(p, '전체 화장실'), false);
      assert.equal(await restroomRows(p).count(), 5);
      await absent(searchSheet(p).getByRole('button', { name: new RegExp(`^A동 4층 ${gone} 화장실`) }));
      await searchSheet(p).getByRole('button', { name: new RegExp(`^A동 4층 ${kept} 화장실, ${kept} 화장실`) }).waitFor();
      for (const name of both) await searchSheet(p).getByRole('button', { name: new RegExp(`^${name.replace(/[()]/g, '\\$&')} · A동 · 4층$`) }).waitFor();
    }
    // The building tree is filtered the same way.
    await button(p, '건물·층으로 찾아보기').click(); await searchSheet(p).getByRole('button', { name: /^A동,/ }).click();
    await searchSheet(p).getByRole('button', { name: /^A동 4층, 시설/ }).click(); await text(p, '화장실 5').waitFor();
    await radio(p, '전체 화장실').click(); await text(p, '화장실 6').waitFor();
    // Start/end searches are never reduced by the restroom gender.
    await button(p, '검색 닫기').click(); await button(p, '길찾기').click(); await button(p, '도착: 검색해서 선택해 주세요').click();
    await searchBox(p).fill('화장실'); assert.equal(await restroomRows(p).count(), 6);
  }, undefined, null, 'fixture=edge');
  await scenario('restroom: gender chosen before the start, then the start gives the route', async (p) => {
    await useDemo(p, '실내·계단·엘리베이터 시험'); await button(p, '가장 가까운 화장실 찾기').click();
    await radio(p, '여자 화장실').click(); await searchBox(p).fill('408'); await searchSheet(p).getByRole('button', { name: /^408호 강의실, / }).click();
    await text(p, '가장 가까운 여자 화장실 · A동 4층 여자 화장실').waitFor(); await checked(radio(p, '여자 화장실'), true);
    await text(p, '검사 경로 좌표').waitFor(); await text(p, '단계별 안내').waitFor();
    assert.ok((await routeNumbers(p)).steps >= 1);
    await button(p, /^출발·도착 다시 고치기/).waitFor(); await text(p, 'A동 4층 여자 화장실').waitFor();
    await absent(button(p, '가장 빠른 길')); // restroom results show gender chips instead of travel modes
  }, undefined, null, 'fixture=edge');
  await scenario('restroom: 전체/남자/여자 × 휠체어 pick the expected nearest restroom', async (p) => {
    await useDemo(p, '실내·계단·엘리베이터 시험'); await button(p, '가장 가까운 화장실 찾기').click();
    await searchBox(p).fill('408'); await searchSheet(p).getByRole('button', { name: /^408호 강의실, / }).click();
    const expected = [
      ['전체', false, '가장 가까운 화장실 · A동 4층 남자 화장실'], ['남자', false, '가장 가까운 남자 화장실 · A동 4층 남자 화장실'],
      ['여자', false, '가장 가까운 여자 화장실 · A동 4층 여자 화장실'], ['여자', true, '가장 가까운 여자 화장실 · A동 4층 여자 화장실'],
      ['남자', true, '가장 가까운 남자 화장실 · A동 4층 공용 화장실'], ['전체', true, '가장 가까운 화장실 · A동 4층 여자 화장실'],
    ];
    for (const [gender, chair, title] of expected) {
      if ((await wheelchair(p).getAttribute('aria-checked')) !== String(chair)) await wheelchair(p).click();
      await radio(p, `${gender} 화장실`).click();
      await p.getByRole('heading', { name: title, exact: true }).waitFor();
      await checked(wheelchair(p), chair); await checked(radio(p, `${gender} 화장실`), true); await text(p, '검사 경로 좌표').waitFor();
    }
  }, undefined, null, 'fixture=edge');
  await scenario('restroom: no match shows guidance and no stale route', async (p) => {
    await useDemo(p, '실내·계단·엘리베이터 시험'); await button(p, '가장 가까운 화장실 찾기').click();
    await searchBox(p).fill('408'); await searchSheet(p).getByRole('button', { name: /^408호 강의실, / }).click(); await text(p, '검사 경로 좌표').waitFor();
    await radio(p, '남자 화장실').click(); await wheelchair(p).click();
    await text(p, '휠체어로 갈 수 있는 화장실을 찾지 못했습니다').waitFor(); await absent(text(p, '검사 경로 좌표'));
    await wheelchair(p).click(); await p.getByRole('heading', { name: '가장 가까운 남자 화장실 · A동 4층 남자 화장실' }).waitFor();
    // A campus without restrooms: 전체 and a gender each give their own guidance.
    await button(p, '출발·도착 수정').click(); await button(p, '길찾기 닫기').click();
    await useDemo(p, '야외 가상 경로 시험'); await button(p, '가장 가까운 화장실 찾기').click();
    await searchBox(p).fill('지점 1'); await searchSheet(p).getByRole('button', { name: /^가상 시험 지점 1, / }).click();
    await text(p, '가까운 화장실을 찾지 못했습니다').waitFor(); await absent(text(p, '검사 경로 좌표'));
    await radio(p, '여자 화장실').click(); await text(p, '조건에 맞는 화장실을 찾지 못했습니다').waitFor(); await absent(text(p, '검사 경로 좌표'));
  });
  await scenario('restroom: filter is kept while editing, across tabs, and reset on a new search', async (p) => {
    await useDemo(p, '실내·계단·엘리베이터 시험'); await button(p, '가장 가까운 화장실 찾기').click();
    await radio(p, '남자 화장실').click(); await button(p, '검색 닫기').click();
    await button(p, '가장 가까운 화장실 찾기').click(); await checked(radio(p, '전체 화장실'), true);
    await radio(p, '여자 화장실').click(); await searchBox(p).fill('408'); await searchSheet(p).getByRole('button', { name: /^408호 강의실, / }).click();
    await p.getByRole('heading', { name: '가장 가까운 여자 화장실 · A동 4층 여자 화장실' }).waitFor();
    await tab(p, '학교행사').click(); await tab(p, '지도·길찾기').click();
    await p.getByRole('heading', { name: '가장 가까운 여자 화장실 · A동 4층 여자 화장실' }).waitFor(); await checked(radio(p, '여자 화장실'), true);
    await button(p, '출발·도착 수정').click(); await checked(radio(p, '여자 화장실'), true); await checked(wheelchair(p), false);
    await button(p, '길찾기 닫기').click(); await button(p, '가장 가까운 화장실 찾기').click(); await checked(radio(p, '전체 화장실'), true);
  }, undefined, null, 'fixture=edge');

  /* ---------- 5. Route options, round trip and roadview ---------- */
  await scenario('travel modes: one selected at a time, numbers agree between sheet, collapsed bar and map', async (p) => {
    await useDemo(p, '실내·계단·엘리베이터 시험', '정문 → 가상 408호 선택'); await button(p, '길찾기').click(); await text(p, '검사 경로 좌표').waitFor();
    const seen = {};
    for (const name of modeNames) {
      await button(p, name).click(); await onlyMode(p, name); await text(p, '단계별 안내').waitFor();
      const n = await routeNumbers(p); seen[name] = n;
      assert.equal(n.distance, n.mapDistance, JSON.stringify(n)); assert.ok(n.minutes >= 1 && n.steps >= 1, JSON.stringify(n));
      await checked(wheelchair(p), name === '휠체어');
      await button(p, '시트 접기').click(); await text(p, `${n.minutes}분 · ${n.distance}m`).waitFor(); await button(p, '시트 펼치기').click();
      if (name === '계단 없는 길' || name === '휠체어') assert.equal(await stat(p, '계단'), '0곳');
      if (name === '엘리베이터 우선') await text(p, '(엘리베이터)').waitFor();
    }
    // The wheelchair switch and the 휠체어 chip are the same option.
    await checked(wheelchair(p), false); await wheelchair(p).click(); await onlyMode(p, '휠체어'); await checked(wheelchair(p), true);
    assert.equal((await routeNumbers(p)).distance, seen['휠체어'].distance);
    // Off returns to the walking default (가장 빠른 길), not to the last chip.
    await wheelchair(p).click(); await onlyMode(p, '가장 빠른 길'); assert.equal((await routeNumbers(p)).distance, seen['가장 빠른 길'].distance);
  });
  await scenario('round trip: switch joins both legs and turning it off restores the one-way route', async (p) => {
    await useDemo(p, '실내·실외 로드뷰 시험', '갈림길 예시: 정문 → 가상 중앙 광장');
    await text(p, '검사 경로 좌표').waitFor(); const one = await routeNumbers(p);
    await checked(roundTrip(p), false); await absent(exactText(p, '가는 길')); await absent(exactText(p, '오는 길'));
    await roundTrip(p).click(); await checked(roundTrip(p), true); await text(p, `m · 왕복`).waitFor();
    const both = await routeNumbers(p);
    assert.equal(both.distance, both.mapDistance); assert.equal(both.distance, one.distance * 2); assert.equal(both.steps, one.steps * 2);
    assert.equal(await exactText(p, '가는 길').count(), 1); assert.equal(await exactText(p, '오는 길').count(), 1);
    await roundTrip(p).click(); await checked(roundTrip(p), false); await absent(exactText(p, '오는 길')); await absent(text(p, 'm · 왕복')); assert.deepEqual(await routeNumbers(p), one);
  });
  /* ---------- Search opens without the keyboard; step-by-step guidance ---------- */
  await scenario('search sheets open on the list without focusing the field (no keyboard until tapped)', async (p) => {
    await button(p, '장소 검색 열기').click(); await searchBox(p).waitFor();
    assert.equal(await p.evaluate(() => document.activeElement?.tagName ?? ''), 'BODY');
    await button(p, '검색 닫기').click(); await button(p, '길찾기').click(); await button(p, /^도착:/).click(); await searchBox(p).waitFor();
    assert.equal(await p.evaluate(() => document.activeElement?.tagName ?? ''), 'BODY');
    await searchBox(p).click(); assert.equal(await p.evaluate(() => document.activeElement?.tagName ?? ''), 'INPUT');
  });
  await scenario('guidance: one step card at a time, ← → move the camera step by step, 종료 returns to the route', async (p) => {
    await useDemo(p, '실내·계단·엘리베이터 시험', '정문 → 가상 408호 선택'); await button(p, '길찾기').click(); await text(p, '검사 경로 좌표').waitFor();
    await button(p, '위치 안내 시작').click();
    await p.getByLabel('단계별 위치 안내').waitFor(); await text(p, /^1 \/ \d+/).waitFor(); await text(p, '검사 안내 구간 0').waitFor();
    assert.equal(await button(p, '이전 안내').isDisabled(), true);
    // Demo data: no GPS, the guidance still runs (it never stops by itself).
    await text(p, '가상 데이터에서는 위치(GPS)를 쓰지 않고 단계별 안내만 보여 드립니다.').waitFor();
    const total = Number((await text(p, /^1 \/ \d+/).textContent()).match(/\/ (\d+)/)[1]); assert.ok(total >= 2);
    await button(p, '다음 안내').click(); await text(p, new RegExp(`^2 / ${total}`)).waitFor(); await text(p, '검사 안내 구간 1').waitFor();
    for (let i = 3; i <= total; i++) await button(p, '다음 안내').click();
    await text(p, new RegExp(`^${total} / ${total}`)).waitFor(); assert.equal(await button(p, '다음 안내').isDisabled(), true);
    // The last steps are indoors: the map shows that building floor.
    await text(p, /^검사 실내: bldg_A/).waitFor();
    await button(p, '이전 안내').click(); await text(p, new RegExp(`^${total - 1} / ${total}`)).waitFor();
    // The clock in the panel header counts from the start (MM:SS).
    await p.getByRole('timer', { name: /^안내 시작 후 / }).waitFor(); await text(p, /^\d{2}:\d{2}$/).waitFor();
    // Back key ends the guidance first: the summary shows (demo data: no GPS, so distance and climb are not measured), the route stays.
    assert.equal(await back(p), true); await absent(p.getByLabel('단계별 위치 안내')); await text(p, '검사 경로 좌표').waitFor();
    await text(p, '위치 안내를 마쳤습니다').waitFor(); assert.equal(await exactText(p, '측정 안 됨').count(), 2);
    await p.getByLabel(/^걸린 시간 \d+초$/).waitFor();
    // Back again closes the summary.
    assert.equal(await back(p), true); await absent(text(p, '위치 안내를 마쳤습니다'));
    await button(p, '위치 안내 시작').click(); await button(p, '위치 안내 종료').first().click(); await absent(p.getByLabel('단계별 위치 안내'));
    await absent(text(p, '검사 실내')); await text(p, '위치 안내를 마쳤습니다').waitFor(); await absent(button(p, '위치 안내 시작'));
    await button(p, '확인').click(); await absent(text(p, '위치 안내를 마쳤습니다')); await button(p, '위치 안내 시작').waitFor();
  });
  await scenario('guidance: route only by default; the photo chip shows the step photo pin that opens the photo large', async (p) => {
    await useDemo(p, '실내·실외 로드뷰 시험', '정문 → 가상 201호 강의실'); await text(p, '검사 경로 좌표').waitFor();
    const chip = p.getByRole('switch', { name: /^경로 사진 보기, 사진 \d+장$/ });
    await checked(chip, false); await absent(button(p, /^검사 경로 사진 묶음/));
    await button(p, '위치 안내 시작').click(); await p.getByLabel('단계별 위치 안내').waitFor();
    await absent(text(p, '검사 말풍선')); await checked(chip, false);
    await chip.click(); await checked(chip, true);
    await text(p, '검사 말풍선').waitFor(); await text(p, '지도의 사진이나 말풍선을 누르면 로드뷰로 볼 수 있어요.').waitFor();
    // Off again: gone at once.
    await chip.click(); await absent(text(p, '검사 말풍선')); await chip.click(); await text(p, '검사 말풍선').waitFor();
    await p.getByLabel('검사 로드뷰 말풍선').getByRole('button').click(); await roadview(p).waitFor();
    await button(p, '로드뷰 닫기').click(); await absent(roadview(p)); await p.getByLabel('단계별 위치 안내').waitFor();
    // Kept on the route screen after the guidance (same route), off again for a new route.
    await button(p, '위치 안내 종료').first().click(); await button(p, '확인').click(); await checked(chip, true);
    await button(p, /^검사 경로 사진 묶음/).first().waitFor();
    await button(p, '출발·도착 수정').click(); await button(p, '출발·도착 바꾸기').click(); await text(p, '검사 경로 좌표').waitFor();
    await checked(chip, false); await absent(button(p, /^검사 경로 사진 묶음/));
  });
  await scenario('roadview: open, move by index, full screen, close and back key, step bubbles', async (p) => {
    await useDemo(p, '실내·실외 로드뷰 시험', '정문 → 가상 201호 강의실'); await text(p, '검사 경로 좌표').waitFor();
    // Nine scenes: the route steps and the 2F hallway passed within a step. Off-route photos are excluded.
    await button(p, '로드뷰로 보기').click(); const rv = roadview(p); await rv.waitFor();
    await rv.getByText('1 / 9 · 가상 정문').waitFor(); assert.equal(await button(p, '이전 단계').isDisabled(), true);
    for (let i = 2; i <= 9; i++) { await button(p, '다음 단계').click(); await rv.getByText(new RegExp(`^${i} / 9 · `)).waitFor(); }
    assert.equal(await button(p, '다음 단계').isDisabled(), true); await button(p, '이전 단계').click(); await rv.getByText(/^8 \/ 9 · /).waitFor();
    await button(p, '전체화면으로 보기').click(); await absent(rv.getByText(/^검사 미니 지도/));
    await button(p, '분할 화면으로 돌아가기').click(); await rv.getByText(/^검사 미니 지도/).waitFor();
    await button(p, '로드뷰 닫기').click(); await absent(roadview(p));
    await button(p, '로드뷰로 보기').click(); await roadview(p).getByText('1 / 9 · 가상 정문').waitFor();
    assert.equal(await back(p), true); await absent(roadview(p)); await text(p, '검사 경로 좌표').waitFor();
    // A step with a photo opens a bubble on the map; the bubble opens the roadview at that step.
    await button(p, /^3단계\. .*눌러서 지도에서 사진 보기$/).click(); await text(p, '검사 말풍선').waitFor();
    await p.getByLabel('검사 로드뷰 말풍선').getByRole('button').click(); await roadview(p).getByText(/^3 \/ 9 · /).waitFor();
    await button(p, '로드뷰 닫기').click(); await absent(text(p, '검사 말풍선'));
    // A point passed twice on the way (steps 6 and 7) asks which step to show.
    await button(p, '검사 경로 사진 묶음: 6단계 / 7단계').click();
    assert.equal(await p.getByLabel('검사 로드뷰 말풍선').getByRole('button').count(), 2);
    assert.equal(await back(p), true); await absent(text(p, '검사 말풍선'));
    await button(p, '검사 경로 사진 묶음: 6단계 / 7단계').click(); await button(p, '7단계 로드뷰 보기').click(); await roadview(p).getByText(/^7 \/ 9 · /).waitFor();
  });
  await scenario('roadview round trip: 가는 길 / 오는 길 frames and the two-way bubble', async (p) => {
    await useDemo(p, '실내·실외 로드뷰 시험', '왕복 예시: 정문 ↔ 가상 본관 앞'); await checked(roundTrip(p), true);
    await button(p, '로드뷰로 보기').click(); const rv = roadview(p);
    await rv.getByText('가는 길 · 1 / 5 · 가상 정문').waitFor();
    const counters = ['가는 길 · 1 / 5'];
    for (let i = 2; i <= 5; i++) { await button(p, '다음 단계').click(); counters.push(await rv.getByText(new RegExp(`^(가는|오는) 길 · ${i} / 5`)).textContent()); }
    assert.ok(counters.some((c) => c.startsWith('가는 길')) && counters.at(-1).startsWith('오는 길 · 5 / 5'), counters.join(' | '));
    await button(p, '로드뷰 닫기').click();
    await p.getByRole('switch', { name: /^경로 사진 보기/ }).click();
    const group = button(p, '검사 경로 사진 묶음: 가는 길 · 2단계 / 오는 길 · 4단계');
    await group.click(); await button(p, '가는 길 · 2단계 로드뷰 보기').click(); await roadview(p).getByText(/^가는 길 · 2 \/ 5/).waitFor();
    await button(p, '로드뷰 닫기').click();
    await group.click(); await button(p, '오는 길 · 4단계 로드뷰 보기').click(); await roadview(p).getByText(/^오는 길 · 4 \/ 5/).waitFor();
    await button(p, '로드뷰 닫기').click(); await absent(roadview(p)); await absent(text(p, '검사 말풍선'));
  });
  await scenario('roadview branch: other directions at a fork, chosen per point and reset on reopen', async (p) => {
    await useDemo(p, '실내·실외 로드뷰 시험', '갈림길 예시: 정문 → 가상 중앙 광장');
    await button(p, '로드뷰로 보기').click(); const rv = roadview(p); await rv.getByText(/^1 \/ 3 · /).waitFor();
    await button(p, '다음 단계').click(); await rv.getByText('2 / 3 · 가상 본관 앞 갈림길').waitFor();
    const others = button(p, '이 지점 다른 방향 사진 3장');
    assert.equal(await others.getAttribute('aria-expanded'), 'false'); await others.click(); assert.equal(await others.getAttribute('aria-expanded'), 'true');
    const chips = rv.getByRole('button', { name: /° 방향 사진$/ }); assert.equal(await chips.count(), 4);
    await isSelected(button(p, '서쪽 270° 방향 사진')); await rv.getByText(/^검사 미니 지도: .* · 서쪽 270°/).waitFor();
    await button(p, '북쪽 0° 방향 사진').click(); await isSelected(button(p, '북쪽 0° 방향 사진')); await isSelected(button(p, '서쪽 270° 방향 사진'), false);
    await rv.getByText(/^검사 미니 지도: .* · 북쪽 0°/).waitFor(); await rv.getByText('북쪽 0° 방향을 보고 있습니다', { exact: false }).first().waitFor();
    await button(p, '다음 단계').click(); await rv.getByText(/^3 \/ 3 · /).waitFor(); await absent(button(p, /° 방향 사진$/));
    await button(p, '이전 단계').click(); await rv.getByText(/^검사 미니 지도: .* · 북쪽 0°/).waitFor();
    await button(p, '로드뷰 닫기').click(); await button(p, '로드뷰로 보기').click(); await button(p, '다음 단계').click();
    await roadview(p).getByText(/^검사 미니 지도: .* · 서쪽 270°/).waitFor();
  });
  await scenario('another tab and back keeps travel mode, round trip, route and sheet', async (p) => {
    await useDemo(p, '실내·실외 로드뷰 시험', '왕복 예시: 정문 ↔ 가상 본관 앞');
    await button(p, '계단 최소').click(); await onlyMode(p, '계단 최소'); await checked(roundTrip(p), true);
    const before = await routeNumbers(p);
    for (const name of ['논술', '축제', '내정보']) { await tab(p, name).click(); await selected(p, name); }
    await tab(p, '지도·길찾기').click();
    await onlyMode(p, '계단 최소'); await checked(roundTrip(p), true); assert.deepEqual(await routeNumbers(p), before);
    await button(p, '출발·도착 수정').waitFor(); await text(p, '단계별 안내').waitFor(); await absent(roadview(p)); await absent(searchSheet(p));
  });
  await scenario('changing an option clears the roadview bubble and the roadview restarts at the first step', async (p) => {
    await useDemo(p, '실내·실외 로드뷰 시험', '정문 → 가상 201호 강의실');
    await button(p, /^3단계\. .*눌러서 지도에서 사진 보기$/).click(); await text(p, '검사 말풍선').waitFor();
    await button(p, '계단 없는 길').click(); await onlyMode(p, '계단 없는 길'); await absent(text(p, '검사 말풍선'));
    await button(p, '검사 경로 사진 묶음: 1단계').click(); await roadview(p).getByText(/^1 \/ 9 · 가상 정문$/).waitFor();
    await button(p, '로드뷰 닫기').click();
    await button(p, /^3단계\. .*눌러서 지도에서 사진 보기$/).click(); await text(p, '검사 말풍선').waitFor();
    await roundTrip(p).click(); await absent(text(p, '검사 말풍선'));
    await button(p, '로드뷰로 보기').click(); await roadview(p).getByText(/^가는 길 · 1 \/ /).waitFor();
  });

  /* ---------- Marker layout in the real CampusMap (fake MapLibre, counts React work) ---------- */
  await markerScenario('CampusMap markers: throttled pan, exact settle, no re-render when the layout is unchanged', async (p) => {
    // Helpers live in the page: region events, frame pacing, render counters and the exact layout for comparison.
    await p.evaluate(() => {
      const ev = (lng, lat, zoom, bearing = 0) => ({ nativeEvent: { center: [lng, lat], zoom, bearing } });
      window.__t = {
        frame: () => new Promise((resolve) => setTimeout(resolve, 16)),
        moving: (lng, lat, zoom) => window.__campoMap.onRegionIsChanging(ev(lng, lat, zoom)),
        settle: (lng, lat, zoom) => window.__campoMap.onRegionDidChange(ev(lng, lat, zoom)),
        counts: () => ({ map: window.__campoRenders.map, markers: window.__campoRenders.markers }),
        shown: () => [...document.querySelectorAll('[data-marker]')].map((el) => el.getAttribute('data-marker')).sort(),
        expected: (lng, lat, zoom) => {
          const L = window.__campoLabels;
          const frame = document.querySelector('[aria-label="검사 지도"]').getBoundingClientRect();
          const markers = L.buildMarkers({ places: window.__campoPlaces, facilities: L.floorFacilityNodes(window.__campoGraph, 'bldg_A', 4) });
          const placed = L.declutter(markers, { lng, lat, zoom, bearing: 0, width: frame.width, height: frame.height }, { stage: L.zoomStage(zoom, true) });
          return [...placed.filter((x) => x.marker.tone === 'normal').map((x) => `facility:${x.marker.id}`), ...placed.filter((x) => x.label).map((x) => `place-label:${x.marker.id}`)].sort();
        },
      };
    });
    const lng0 = 127.00065, lat0 = 37.0005;
    await p.evaluate(async ([lng, lat]) => { window.__t.settle(lng, lat, 20.2); await window.__t.frame(); }, [lng0, lat0]);
    const first = await p.evaluate(([lng, lat]) => ({ shown: window.__t.shown(), expected: window.__t.expected(lng, lat, 20.2) }), [lng0, lat0]);
    assert.deepEqual(first.shown, first.expected);
    const labelsShown = first.shown.filter((id) => id.startsWith('place-label:')).length, iconsShown = first.shown.length - labelsShown;
    assert.ok(labelsShown > 0 && labelsShown <= 16 && iconsShown > 0 && iconsShown <= 48, JSON.stringify({ labelsShown, iconsShown }));
    // 60 frames of panning (≈ 7 px per frame at zoom 20.2), then the settle event.
    const pan = await p.evaluate(async ([lng, lat]) => {
      const t = window.__t, before = t.counts();
      for (let f = 1; f <= 60; f++) { t.moving(lng + f * 4e-6, lat, 20.2); await t.frame(); }
      t.settle(lng + 60 * 4e-6, lat, 20.2); await t.frame(); await t.frame();
      const after = t.counts();
      return { map: after.map - before.map, markers: after.markers - before.markers, shown: t.shown(), expected: t.expected(lng + 60 * 4e-6, lat, 20.2) };
    }, [lng0, lat0]);
    assert.deepEqual(pan.shown, pan.expected);
    // The pre-optimisation map re-rendered on all 61 events and rebuilt every drawn marker each time (61 × shown).
    assert.ok(pan.map <= 15, `map renders ${pan.map}`);
    assert.ok(pan.markers <= first.shown.length * 6, `marker renders ${pan.markers} for ${first.shown.length} shown`);
    console.log(`  campus map pan: map renders ${pan.map} (legacy 61), Marker renders ${pan.markers} (legacy ${61 * first.shown.length})`);
    // A resting finger (±0.3 px) changes nothing: no map or Marker render at all.
    const jitter = await p.evaluate(async ([lng, lat]) => {
      const t = window.__t, before = t.counts(), x = lng + 60 * 4e-6;
      for (let f = 0; f < 60; f++) { t.moving(x + (f % 2 ? 1 : -1) * 1.5e-7, lat, 20.2); await t.frame(); }
      t.settle(x, lat, 20.2); await t.frame();
      const after = t.counts(); return { map: after.map - before.map, markers: after.markers - before.markers };
    }, [lng0, lat0]);
    assert.deepEqual(jitter, { map: 0, markers: 0 });
    // A parent re-render with a new onPlace does not rebuild markers, and a tap still reaches the latest callback.
    const parent = await p.evaluate(async () => { const before = window.__t.counts(); window.__campoRerenderParent(); await window.__t.frame(); return window.__t.counts().markers - before.markers; });
    assert.equal(parent, 0);
    const tappable = p.locator('[data-marker^="facility:syn_"] button').first();
    const id = (await tappable.locator('xpath=ancestor::*[@data-marker][1]').getAttribute('data-marker')).replace('facility:', '');
    await tappable.click(); assert.equal(await p.evaluate(() => window.__campoPicked), `1:${id}`);
    // Zooming out past the label stage drops the names at once (stage changes are never throttled).
    await p.evaluate(async ([lng, lat]) => { window.__t.moving(lng, lat, 18.4); await window.__t.frame(); }, [lng0, lat0]);
    const zoomedOut = await p.evaluate(([lng, lat]) => ({ shown: window.__t.shown(), expected: window.__t.expected(lng, lat, 18.4) }), [lng0, lat0]);
    assert.deepEqual(zoomedOut.shown, zoomedOut.expected); assert.equal(zoomedOut.shown.filter((x) => x.startsWith('place-label:')).length, 0);
  });
  await layerScenario('CampusMap layer order: route and festival lines stay above buildings and walk areas through every mount', async (p) => {
    const step = async (label, next, expect = []) => {
      await p.evaluate((n) => window.__campoSet(n), next);
      await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      const order = await p.evaluate(() => window.__campoLayerOrder());
      assertLayerOrder(order, label);
      for (const id of expect) assert.ok(order.includes(id), `${label}: ${id} missing\n${order.join('\n')}`);
      return order;
    };
    await step('first frame', {}, ['app-outdoor-plaza-fill', 'app-festival-queue-line', 'app-place-dots']);
    await step('route', { route: true }, ['app-route-line']);
    await step('festival on', { festival: true });
    await step('building floors', { buildingId: 'bldg_A' }, ['app-floor-route']);
    await step('back outdoors', { buildingId: null }, ['app-outdoor-plaza-fill', 'app-route-line']);
    await step('mapped buildings shown after the route', { highlight: true, picked: 'bldg_A' }, ['app-mapped-building-fill']);
    await step('guidance step and slope highlight', { step: true, highlight: false, picked: null }, ['app-nav-step-line', 'app-route-highlight-line']);
    await step('festival off and on', { festival: false });
    await step('festival on again', { festival: true });
    await step('route off and on', { route: false, step: false });
    await step('route again', { route: true, highlight: true });
    await step('in and out of a building again', { buildingId: 'bldg_A' });
    await step('outdoors again', { buildingId: null }, ['app-outdoor-way-walk']);
  });
  await boothSheetScenario('festival booth sheet: example booth 말랑하냥 shows its title, ▾ opens text and photos that scroll, day 2 overrides', async (p) => {
    const NAME = '말랑하냥 : 수제 슬라임 공방';
    const sheet = p.getByLabel('축제 부스', { exact: true });
    await sheet.getByRole('heading', { name: NAME }).waitFor();
    await text(p, '애지문·사자상 앞 · 1번 · GATE C 근처').waitFor();
    await text(p, '1일차·2일차 모두 운영합니다').waitFor();
    // The day title is the booth name itself: the name is not repeated under it.
    assert.equal(await sheet.getByText(NAME, { exact: true }).count(), 1);
    assert.equal(await sheet.locator('img').count(), 0);
    await p.screenshot({ path: join(output, 'booth-sheet-closed.png') });
    await button(p, '상세 펼치기').click();
    await button(p, '상세 접기').waitFor();
    await text(p, '애지문 사자상 앞에서 말랑하냥이 직접 만든 수제 슬라임을 소개합니다.', { exact: false }).waitFor();
    const images = sheet.locator('img');
    assert.equal(await images.count(), 2);
    await p.waitForFunction(() => [...document.querySelectorAll('img')].every((img) => img.complete && img.naturalWidth > 0));
    assert.deepEqual(await images.evaluateAll((list) => list.map((img) => [img.naturalWidth, img.naturalHeight, img.alt])), [[1280, 960, '오늘 만든 슬라임 세 가지(예시 사진)'], [960, 1280, '만들기 체험 테이블(예시 사진)']]);
    // The detail is its own scroll area inside the sheet's height limit: the second photo is below the fold until it scrolls.
    const card = await sheet.evaluate((el) => el.getBoundingClientRect().height);
    assert.ok(card <= 520 + 1, `sheet ${card}px is over its maxHeight`);
    // The vertical ScrollView around the photos (nearest ancestor that scrolls on y).
    await images.first().evaluate((img) => { let el = img.parentElement; while (el && getComputedStyle(el).overflowY !== 'auto') el = el.parentElement; el.setAttribute('data-test-scroller', ''); });
    const scroller = sheet.locator('[data-test-scroller]');
    const before = await scroller.evaluate((el) => ({ top: el.scrollTop, scrollHeight: el.scrollHeight, clientHeight: el.clientHeight }));
    assert.ok(before.scrollHeight > before.clientHeight + 100, JSON.stringify(before));
    const inView = () => images.last().evaluate((img) => { const r = img.getBoundingClientRect(); const box = img.closest('[aria-label="축제 부스"]').getBoundingClientRect(); return r.top < box.bottom - 8; });
    assert.equal(await inView(), false);
    await p.screenshot({ path: join(output, 'booth-sheet-open.png') });
    await scroller.evaluate((el) => { el.scrollTop = el.scrollHeight; });
    assert.ok(await scroller.evaluate((el) => el.scrollTop) > 0);
    assert.equal(await inView(), true);
    await p.screenshot({ path: join(output, 'booth-sheet-scrolled.png') });
    await button(p, '2일차 2026-12-04').click();
    await sheet.getByRole('heading', { name: '말랑하냥 : 반짝이 슬라임 데이' }).waitFor();
    assert.equal(await sheet.getByText(NAME, { exact: true }).count(), 1);
    await text(p, '2일차에는 반짝이 파츠를 무료로 더해 드립니다.', { exact: false }).waitFor();
    assert.equal(await sheet.locator('img').count(), 0);
    await button(p, '닫기').click(); await text(p, '시트 닫힘').waitFor();
  });
  for (const size of [{ width: 320, height: 568, fontScale: 1.6 }, { width: 360, height: 800 }, { width: 393, height: 852 }, { width: 412, height: 915 }]) {
    await scenario(`essay layout ${size.width}dp font ${size.fontScale ?? 1}`, async (p) => {
      if (size.fontScale) await p.evaluate((scale) => { window.__campoFontScale = scale; window.dispatchEvent(new Event('resize')); }, size.fontScale);
      await tab(p, '논술').click();
      await button(p, '고사장 상세 보기').first().click();
      const backButton = button(p, '시험 목록으로');
      assert.ok((await backButton.boundingBox()).y >= 0);
      const route = button(p, '고사장 길찾기');
      const star = button(p, '즐겨찾기 추가');
      const routeBox = await route.boundingBox();
      const starBox = await star.boundingBox();
      assert.ok(routeBox.height >= 44 && starBox.height >= 44 && starBox.width >= 44);
      if (size.width < 380 || size.fontScale) assert.ok(starBox.y >= routeBox.y + routeBox.height);
      else assert.equal(starBox.y, routeBox.y);
      const last = p.getByRole('checkbox', { name: /고사실·준비물 확인/ });
      await last.click(); await checked(last, true);
      const geometry = await p.evaluate(() => {
        const finalRow = [...document.querySelectorAll('[role=checkbox]')].at(-1).getBoundingClientRect();
        const tabBar = document.querySelector('[role=tab]').getBoundingClientRect();
        return { bottom: finalRow.bottom, tabTop: tabBar.top, bodyWidth: document.body.scrollWidth };
      });
      assert.ok(geometry.bottom <= geometry.tabTop && geometry.bodyWidth <= size.width, JSON.stringify(geometry));
    }, size);
  }
  for (const size of [{ width: 320, height: 568 }, { width: 360, height: 760 }, { width: 393, height: 850 }, { width: 412, height: 900 }, { width: 1024, height: 1366 }, { width: 320, height: 568, fontScale: 1.6 }]) {
    await scenario(`layout ${size.width}x${size.height} font ${size.fontScale ?? 1}`, async (p) => {
      if (size.fontScale) await p.evaluate((scale) => { window.__campoFontScale = scale; window.dispatchEvent(new Event('resize')); }, size.fontScale);
      let i = 0;
      for (const name of ['지도·길찾기', '논술', '축제', '학교행사', '내정보']) {
        await tab(p, name).click(); await selected(p, name);
        if (name === '지도·길찾기') await button(p, '장소 검색 열기').waitFor();
        else await p.getByRole('heading', { name: name === '논술' ? '논술 안내' : name, exact: true }).waitFor();
        const metrics = await p.evaluate(() => ({ width: innerWidth, height: innerHeight, bodyWidth: document.body.scrollWidth, bodyHeight: document.body.scrollHeight, tabs: [...document.querySelectorAll('[role=tab]')].filter((el) => !el.closest('[aria-label="축제 안내 보기"]')).map((el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }) }));
        assert.ok(metrics.bodyWidth <= size.width + 1, JSON.stringify(metrics));
        assert.ok(metrics.bodyHeight <= size.height + 1, JSON.stringify(metrics));
        assert.equal(metrics.tabs.length, 5);
        for (const rect of metrics.tabs) { assert.ok(rect.width >= 44 && rect.height >= 44, JSON.stringify(rect)); assert.ok(rect.x >= -1 && rect.x + rect.width <= size.width + 1 && rect.y + rect.height <= size.height + 1, JSON.stringify(rect)); }
        if (name === '지도·길찾기' && size.fontScale) {
          assert.equal(await tab(p, '학교행사').textContent(), '행사');
          await openFacilities(p);
          const controls = await Promise.all([
            button(p, '장소 검색 열기'), button(p, '길찾기'), button(p, '가장 가까운 화장실 찾기'),
            p.getByRole('switch', { name: '축제 지도' }),
          ].map((item) => item.boundingBox()));
          for (const action of [button(p, /^3D 보기/), button(p, '내 위치로 이동')]) {
            const box = await action.boundingBox();
            assert.ok(box && box.width >= 44 && box.height >= 44);
            for (const control of controls) {
              assert.ok(control && (box.x >= control.x + control.width || box.x + box.width <= control.x
                || box.y >= control.y + control.height || box.y + box.height <= control.y), JSON.stringify({ box, control }));
            }
          }
          // 홈 시트는 접힌 채 시작한다. 펼치면 짧은 오프라인 안내만 있고 새로고침 버튼은 없다.
          await button(p, '시트 펼치기').click();
          const notice = await text(p, '오프라인 지도 사용 중').boundingBox();
          assert.ok(notice && notice.x >= 0 && notice.x + notice.width <= size.width);
          await absent(button(p, '지도 새로고침'));
          await button(p, '시트 접기').first().click();
        }
        if (name === '축제') {
          await button(p, 'DAY 2 · 10/2(금)').click();
          const hours = exactText(p, '10:00 ~ 20:00').first();
          await hours.waitFor();
          const hourBox = await hours.boundingBox();
          assert.ok(hourBox.width > 100 && hourBox.x + hourBox.width <= size.width);
          assert.equal(await hours.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), true);
          // 안내 전환 줄: 한 줄, 칸 높이 36~40(큰 글자에서는 글자에 맞춰), 라벨은 잘리지 않는다(좁으면 가로 스크롤).
          for (const view of ['타임테이블', '입장·동선', '부스', '이용안내']) {
            const cell = tab(p, view);
            const label = cell.getByText(view, { exact: true });
            assert.equal(await label.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), true, view);
            const rect = await cell.boundingBox();
            assert.ok(rect.height >= 36 && (size.fontScale ? true : rect.height <= 40), JSON.stringify({ view, rect }));
          }
          const tops = await Promise.all(['타임테이블', '이용안내'].map(async (view) => (await tab(p, view).boundingBox()).y));
          assert.ok(Math.abs(tops[0] - tops[1]) < 1, JSON.stringify(tops));
          await tab(p, '부스').click();
          const map = p.getByLabel('부스 배치도 미니 지도', { exact: true });
          const box = await map.boundingBox();
          assert.ok(box.height >= 200 && box.x + box.width <= size.width);
        }
        await p.screenshot({ path: join(output, `${size.width}-${size.height}-${size.fontScale ?? 1}-tab-${i++}.png`) });
        if (name === '학교행사') {
          const category = eventChip(p, '공지');
          await category.waitFor();
          const chip = await category.boundingBox();
          assert.ok(chip.width >= 44 && chip.height >= 44 && chip.x >= 0 && chip.x + chip.width <= size.width);
          await button(p, '행사 상세 보기').first().click();
          const directions = button(p, '여기까지 길찾기');
          await directions.scrollIntoViewIfNeeded();
          const action = await directions.boundingBox();
          const nav = await tab(p, name).boundingBox();
          assert.ok(action.height >= 44 && action.y + action.height <= nav.y + 1);
          await text(p, '등록된 공식 원문 링크가 없습니다.').scrollIntoViewIfNeeded();
          await p.screenshot({ path: join(output, `${size.width}-${size.height}-${size.fontScale ?? 1}-event-detail.png`) });
        }
        if (name === '내정보') {
          const meLink = p.getByRole('link', { name: '문의처 stew0927@gmail.com' });
          await meLink.scrollIntoViewIfNeeded();
          const row = await meLink.boundingBox();
          const caption = await exactText(p, 'stew0927@gmail.com').boundingBox();
          assert.ok(row && caption && row.height >= 44 && row.x <= caption.x && caption.x + caption.width <= row.x + row.width);
          const disclosure = button(p, '주요 사용 패키지 라이선스 전문 보기');
          await disclosure.scrollIntoViewIfNeeded();
          const bounds = await disclosure.boundingBox();
          assert.ok(bounds && bounds.y + bounds.height <= metrics.tabs[0].y);
        }
      }
    }, size);
  }
} finally {
  await browser?.close(); server?.kill('SIGTERM'); log.end();
  await writeFile(join(output, 'report.json'), JSON.stringify({ nativeVerified: false, kind: 'DOM-adapted real React screen interactions', results }, null, 2));
  console.log(`Report: ${join(output, 'report.json')}`);
}

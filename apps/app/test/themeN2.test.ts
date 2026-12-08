// 캠포 N2 팔레트: 토큰 값, `ui/theme.ts` 밖 하드코딩 색 금지(허용 목록 예외), 메뉴·분류별 색 구분 없음.
// 화면(React Native) 쪽은 소스 문자열로 확인한다(이 저장소의 다른 화면 테스트와 같은 방식).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { depth, floating, theme } from '../src/ui/theme.ts';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));
const read = (path: string) => readFileSync(join(SRC, path), 'utf8');

/**
 * `ui/theme.ts` 밖에서 6자리(또는 8자리) hex를 써도 되는 파일. 모두 UI 색이 아니다.
 * - map/style.ts: OSM 벡터 약도 아트(바탕·녹지·물·도로·건물·지명 색). 경로선·선택 강조는 이 파일에 없다.
 * - photos/demoPhotoArt.ts: 개발용 가상 로드뷰 사진 그림(SVG 아트).
 * - features/festival/flowSwatch.ts: 축제 동선 `colorName`(공식 안내도 선 색) → 색. 데이터 값이다.
 */
const HEX_ALLOWED = new Set(['ui/theme.ts', 'map/style.ts', 'photos/demoPhotoArt.ts', 'features/festival/flowSwatch.ts']);

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}
/** 주석은 빼고 본다(설명 속 색 이름은 코드가 아니다). URL의 `//`는 문자열 안에 있어 따옴표 뒤가 아닌 경우만 지운다. */
const stripComments = (code: string) => code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
const HEX = /#[0-9A-Fa-f]{6}(?:[0-9A-Fa-f]{2})?\b/g;

describe('N2 palette tokens', () => {
  it('core colors match the agreed N2 table', () => {
    expect(theme.color).toMatchObject({
      primary: '#0B6BFF', text: '#14202B', sage: '#2E8B6B', surface: '#FFFFFF', bg: '#F6F7F6', border: '#E2E7E5', muted: '#65726F',
    });
  });
  it('supporting tokens follow N2', () => {
    expect(theme.color).toMatchObject({
      primaryPressed: '#0A5CDB', soft: '#E8F0FF', sunken: '#EFF2F0', divider: '#EDF0EF', faint: '#8C9896',
      scrim: 'rgba(20, 32, 43, 0.32)', sageSoft: 'rgba(46, 139, 107, 0.12)', altRoute: '#8A8F98',
    });
  });
  it('status tones are the desaturated N2 amber/red/green; blue/navy/neutral derive from primary/ink/sub', () => {
    expect(theme.tone).toEqual({
      blue: { fg: '#0B6BFF', bg: '#E8F0FF' }, green: { fg: '#237A55', bg: '#E7F2ED' }, red: { fg: '#B3372F', bg: '#FBEAE8' },
      amber: { fg: '#7A5A12', bg: '#FBF3E2' }, navy: { fg: '#14202B', bg: '#E9EEEC' }, neutral: { fg: '#65726F', bg: '#EEF1F0' },
    });
    expect(theme.color.warning).toBe(theme.tone.amber.fg);
    expect(theme.color.warningBg).toBe(theme.tone.amber.bg);
  });
  it('map start/end pins stay vivid green/red', () => {
    expect(theme.color.start).toBe('#10A85E');
    expect(theme.color.end).toBe('#F2473F');
  });
  it('glass auras and shadows use the N2 primary/sage/ink', () => {
    expect(theme.glass.auraBlue).toBe('rgba(11, 107, 255, 0.14)');
    expect(theme.glass.auraGreen).toBe('rgba(46, 139, 107, 0.10)');
    expect(theme.glass.edge).toBe('rgba(20, 32, 43, 0.08)');
    expect(depth.shadowColor).toBe('#14202B');
    expect(floating.shadowColor).toBe('#14202B');
  });
  it('facility glyphs keep distinct, desaturated hues', () => {
    expect(theme.facility).toEqual({
      door: '#6C7A78', elevator: '#0E7490', stairs: '#8A6A1F', restroom: '#0A5CDB', entrance: '#2E8B6B', place: '#6C7A78', building: '#2A3A47',
    });
  });
  it('no leftover pre-N2 accent colors in the tokens', () => {
    const json = JSON.stringify(theme).toUpperCase();
    for (const old of ['#1F5EFF', '#142A44', '#E68A00', '#F28C28', '#F97316', '#EA580C', '#0B3FC4']) expect(json).not.toContain(old);
  });
});

describe('no hard-coded UI colors outside ui/theme.ts', () => {
  const files = sourceFiles(SRC).map((path) => relative(SRC, path).split('\\').join('/'));
  it('scans the app sources', () => {
    expect(files.length).toBeGreaterThan(20);
    for (const allowed of HEX_ALLOWED) expect(files).toContain(allowed);
  });
  it('only allow-listed files contain hex colors', () => {
    const offenders = files.filter((file) => !HEX_ALLOWED.has(file))
      .flatMap((file) => (stripComments(read(file)).match(HEX) ?? []).map((hex) => `${file}: ${hex}`));
    expect(offenders).toEqual([]);
  });
  it('no pre-N2 primary/ink rgba left in screens', () => {
    const offenders = files.filter((file) => file !== 'ui/theme.ts')
      .filter((file) => /rgba\(\s*(31,\s*94,\s*255|20,\s*42,\s*68|138,\s*82,\s*0)/.test(read(file)));
    expect(offenders).toEqual([]);
  });
});

describe('no per-category colors', () => {
  const FESTIVAL = read('features/festival/FestivalScreen.tsx');
  const EVENTS = read('features/events/EventsScreen.tsx');
  const ME = read('features/me/MeScreen.tsx');
  it('festival screen has no category/group/flow → color maps', () => {
    for (const name of ['CATEGORY_TONE', 'GROUP_TONE', 'FLOW_TONE']) expect(FESTIVAL).not.toContain(name);
    // 분류 이름을 열쇠로 tone을 고르는 표가 없어야 한다(공지 tone은 상태라 예외).
    expect(FESTIVAL).not.toMatch(/Record<(StallCategory|FestivalFlowGuide\['kind'\]|string), Tone>/);
  });
  it('booth cards use one tone for every category badge and number tile', () => {
    expect(FESTIVAL).toContain("const BOOTH_TONE: Tone = 'navy';");
    // Flat redesign: the booth row shows its category as plain grey text (no badge); the number tile keeps the one tone.
    expect(FESTIVAL).toContain("row.closed ? '휴무' : boothCategoryLabel(row.category)");
    expect(FESTIVAL).toContain("t.tone[row.closed ? 'neutral' : BOOTH_TONE]");
  });
  it('timetable groups share one tone; only the artist row is emphasised (solid)', () => {
    expect(FESTIVAL).toContain("const LINEUP_TONE: Tone = 'navy';");
    expect(FESTIVAL).toContain("tone={LINEUP_TONE} solid={block.group === '아티스트'}");
  });
  it('flows keep only status colours: queue = warning, evacuation = danger, the rest ink', () => {
    expect(FESTIVAL).toContain("kind === 'evacuation' ? 'red' : kind === 'queue' ? 'amber' : 'navy'");
  });
  it('events and favourites do not colour by category', () => {
    expect(EVENTS).not.toContain('CATEGORY_TONE');
    expect(EVENTS).toContain("const EVENT_BADGE_TONE: Tone = 'navy';");
    expect(ME).not.toMatch(/tone: '(blue|amber|green)' \}, (stall|event)/);
  });
});

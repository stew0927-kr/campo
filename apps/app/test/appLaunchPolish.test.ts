// 실행 로딩 화면(BootSplash) · 축제 탭 안내 전환 줄(360dp·글자 1.3배) · 지도 탭 첫 시트(접힘, 새로고침·사진 문구 없음).
// 순수 규칙은 직접 부르고, 화면(React Native) 배치는 소스 문자열로 확인한다(이 저장소의 다른 화면 테스트와 같은 방식).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BOOT_COPY, BOOT_SPLASH, bootSplashDone, bootSplashWaitMs } from '../src/ui/bootSplash.ts';
import { screenLayout } from '../src/ui/layout.ts';
import { theme } from '../src/ui/theme.ts';
import { VIEW_SWITCH, labelWidth, viewSwitchHeight, viewSwitchLayout } from '../src/features/festival/viewSwitch.ts';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const APP = read('../App.tsx');
const APP_JSON = JSON.parse(read('../app.json')) as { expo: { plugins: unknown[] } };
const SPLASH = read('../src/ui/BootSplash.tsx');
const SWITCH = read('../src/features/festival/FestivalViewSwitch.tsx');
const FESTIVAL = read('../src/features/festival/FestivalScreen.tsx');
const SCREEN = read('../src/features/map/MapScreen.tsx');
const CONTENT = read('../src/features/content/useAppContent.ts');

/** WCAG 상대 휘도 대비. */
function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

const VIEW_LABELS = ['타임테이블', '입장·동선', '부스', '이용안내'];
const rowWidth = (width: number, fontScale: number) => width - screenLayout(width, 800, fontScale).padding * 2;

describe('축제 탭 안내 전환 줄: 한 줄 · 낮은 높이 · 라벨이 잘리지 않음', () => {
  it('360dp·기본 글자: 네 칸이 한 줄에 들어간다(2×2로 쌓이지 않는다)', () => {
    const layout = viewSwitchLayout(VIEW_LABELS, rowWidth(360, 1), 1);
    expect(layout.fits).toBe(true);
    expect(layout.total).toBeLessThanOrEqual(rowWidth(360, 1));
  });
  it('360dp·글자 1.3배: 넘치면 칸을 줄이지 않고 가로 스크롤(라벨 전체 너비를 지킨다)', () => {
    const layout = viewSwitchLayout(VIEW_LABELS, rowWidth(360, 1.3), 1.3);
    expect(layout.fits).toBe(false);
    VIEW_LABELS.forEach((label, i) => expect(layout.cellWidths[i]).toBeGreaterThanOrEqual(labelWidth(label, VIEW_SWITCH.fontSize * 1.3) + VIEW_SWITCH.padX * 2 + VIEW_SWITCH.icon));
    // 넓은 화면(태블릿)은 1.3배에서도 한 줄.
    expect(viewSwitchLayout(VIEW_LABELS, rowWidth(768, 1.3), 1.3).fits).toBe(true);
  });
  it('높이 36~40(기본·1.3배), 손가락 영역은 hitSlop으로 48dp 이상', () => {
    for (const scale of [1, 1.3]) {
      expect(viewSwitchHeight(scale)).toBeGreaterThanOrEqual(36);
      expect(viewSwitchHeight(scale)).toBeLessThanOrEqual(40);
      expect(viewSwitchHeight(scale) + VIEW_SWITCH.hitSlop * 2).toBeGreaterThanOrEqual(48);
    }
    // 아주 큰 글자에서는 글자에 맞춰 커진다(잘리지 않게).
    expect(viewSwitchHeight(2)).toBeGreaterThan(40);
  });
  it('라벨 너비 추정: 한글은 글자 크기, 가운뎃점은 좁게', () => {
    expect(labelWidth('부스', 13)).toBe(Math.ceil(2 * 13 * 1.02));
    expect(labelWidth('입장·동선', 13)).toBeLessThan(labelWidth('타임테이블', 13));
  });
  it('밑줄 탭: 고른 칸만 진한 글자와 2px 밑줄(색 채운 버튼 없음). 탭 역할·선택 상태·한 줄 라벨', () => {
    expect(contrast(theme.color.text, '#FFFFFF')).toBeGreaterThan(4.5);
    expect(contrast(theme.color.muted, '#FFFFFF')).toBeGreaterThan(4.5);
    expect(SWITCH).toContain('cellOn: { borderBottomColor: t.color.text }');
    expect(SWITCH).not.toContain('t.color.brand');
    expect(SWITCH).toContain('accessibilityRole="tablist"');
    expect(SWITCH).toContain('accessibilityRole="tab" accessibilityLabel={labels[item]} accessibilityState={{ selected: on }}');
    expect(SWITCH).toContain('<Text numberOfLines={1} style={[s.text, band && { color: band.tabOff }, on && s.textOn, on && band && { color: band.accent }]}>{labels[item]}</Text>');
    // 한 줄에 들어가면 칸을 늘리고, 아니면 가로 스크롤.
    expect(SWITCH).toContain('<ScrollView horizontal');
    expect(SWITCH).toContain('contentContainerStyle={[s.row, layout.fits && s.rowFill]}');
    // 이모지·글꼴 기호가 아니라 그린 아이콘.
    expect(SWITCH).toContain("export type ViewGlyph = 'clock' | 'route' | 'booth' | 'info';");
  });
  it('축제 화면: 전환 줄이 첫 화면에 오고, 긴급 공지는 Hero 아래·교통/일반 공지와 소개는 목적지 뒤로 내린다', () => {
    expect(FESTIVAL).toContain('<FestivalViewSwitch label="축제 안내 보기" values={VIEWS} value={view} onChange={setView} labels={VIEW_LABELS} glyphs={VIEW_GLYPHS} />');
    expect(FESTIVAL).not.toContain('<FestivalChoices label="축제 안내 보기"');
    const sw = FESTIVAL.indexOf('<FestivalViewSwitch');
    const timetable = FESTIVAL.indexOf("{view === '타임테이블' && <Timetable");
    expect(FESTIVAL.indexOf('<Hero')).toBeLessThan(sw);
    expect(timetable).toBeGreaterThan(sw);
    // 전환 줄과 본문 사이에는 접힌 안내·공지가 끼지 않는다(전환하면 바로 본문).
    expect(FESTIVAL.slice(sw, timetable)).not.toContain('Disclosure');
    // 2026-12-09 색 띠: Hero·일차·전환 줄은 Page의 band(한양 남색 띠) 안에 있고, 긴급(alert) 공지는 띠 바로 아래 본문 맨 위,
    // 타임테이블보다 위에 펼친 채로 둔다.
    const alerts = FESTIVAL.indexOf("{dayNotices.filter((dayNotice) => dayNotice.tone === 'alert')");
    expect(FESTIVAL.indexOf('band={')).toBeLessThan(FESTIVAL.indexOf('<Hero'));
    expect(alerts).toBeGreaterThan(sw);
    expect(alerts).toBeLessThan(timetable);
    // 교통·일반 공지와 축제 소개는 목적지 아래로 내려 접힌 채로 남는다(2026-12-05 1라운드: 첫 화면에 목적지가 보이도록).
    const services = FESTIVAL.indexOf("{view === '이용 안내'");
    expect(FESTIVAL.indexOf("{dayNotices.filter((dayNotice) => dayNotice.tone !== 'alert')")).toBeGreaterThan(services);
    expect(FESTIVAL.indexOf('<Disclosure title="축제 소개"')).toBeGreaterThan(services);
  });
});

describe('앱 실행 로딩 화면(BootSplash)', () => {
  it('콘텐츠가 준비되면 사라진다. 최소 시간 전에는 남고, 서버가 느려도 최대 시간에 걷힌다', () => {
    expect(bootSplashDone(true, BOOT_SPLASH.minVisibleMs - 1)).toBe(false);
    expect(bootSplashDone(true, BOOT_SPLASH.minVisibleMs)).toBe(true);
    expect(bootSplashDone(false, BOOT_SPLASH.maxVisibleMs - 1)).toBe(false);
    expect(bootSplashDone(false, BOOT_SPLASH.maxVisibleMs)).toBe(true);
    expect(bootSplashWaitMs(true, 300)).toBe(BOOT_SPLASH.minVisibleMs - 300);
    expect(bootSplashWaitMs(false, 300)).toBe(BOOT_SPLASH.maxVisibleMs - 300);
    expect(bootSplashWaitMs(true, 5000)).toBe(0);
    expect(BOOT_SPLASH.maxVisibleMs).toBeGreaterThan(BOOT_SPLASH.minVisibleMs);
  });
  it('네이티브 스플래시(app.json)와 같은 배경·아이콘 크기로 이어 흰 화면 깜빡임이 없다', () => {
    const plugin = APP_JSON.expo.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-splash-screen') as [string, { image: string; imageWidth: number; backgroundColor: string }];
    expect(plugin[1].backgroundColor).toBe(BOOT_SPLASH.background);
    expect(plugin[1].imageWidth).toBe(BOOT_SPLASH.iconSize);
    expect(plugin[1].image).toBe('./assets/icon.png');
    expect(SPLASH).toContain("const ICON = require('../../assets/icon.png');");
    expect(SPLASH).toContain('void SplashScreen.preventAutoHideAsync()');
    expect(SPLASH).toContain('void SplashScreen.hideAsync()');
    expect(BOOT_SPLASH.background).toBe(theme.color.brand);
  });
  it('워드마크·슬로건·진행 표시, 움직임 줄이기 존중, 접근성 진행 표시', () => {
    expect(BOOT_COPY.wordmark).toBe('CAMPO');
    expect(SPLASH).toContain('{BOOT_COPY.wordmark}');
    expect(SPLASH).toContain('{BOOT_COPY.slogan}');
    expect(SPLASH).toContain('AccessibilityInfo.isReduceMotionEnabled()');
    expect(SPLASH).toContain('accessibilityRole="progressbar"');
    expect(SPLASH).toContain('<StatusBar style="light" />');
    // 흰 글자 대비(슬로건·캠퍼스 줄은 반투명 흰색: 네이비 위에서 섞인 색 기준).
    expect(contrast('#FFFFFF', BOOT_SPLASH.background)).toBeGreaterThan(7);
    const mix = (alpha: number) => `#${[0x0e, 0x4a, 0x84].map((c) => Math.round(255 * alpha + c * (1 - alpha)).toString(16).padStart(2, '0')).join('')}`;
    expect(contrast(mix(0.78), BOOT_SPLASH.background)).toBeGreaterThan(4.5);
  });
  it('App: 콘텐츠 준비 상태로 BootSplash를 덮고(지도 탭은 그 아래에서 먼저 그려진다)', () => {
    expect(APP).toContain("<BootSplash ready={content.status === 'ready'} />");
    expect(APP.indexOf('<BootSplash')).toBeGreaterThan(APP.indexOf('</SafeAreaView>'));
  });
});

describe('지도 탭 첫 화면: 시트 접힘 · 새로고침/사진 문구 없음', () => {
  it('홈 시트는 처음에 접혀 있고, 장소를 고르면 기본 높이로 열린다', () => {
    expect(SCREEN).toContain("initialSnap={selected ? 'default' : 'collapsed'}");
    expect(SCREEN).toContain("key={`${sheetKey}:${selected ? 'place' : 'map'}`}");
  });
  it('「지도 새로고침」·「최신 지도 확인」·포그라운드 자동 재요청·사진 안내 줄이 없다', () => {
    for (const gone of ['MAP_REFRESH_TITLE', 'MAP_REFRESH_HINT', 'useCampusAutoRefresh', 'photoNotice', '지도를 새로고침하고 있습니다']) expect(SCREEN).not.toContain(gone);
    expect(APP).not.toContain('photoNotice=');
    expect(CONTENT).not.toContain('서버 공개 사진');
    expect(CONTENT).not.toContain('사진 데이터를 확인하고 있습니다');
  });
});

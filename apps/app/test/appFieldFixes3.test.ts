// 실기기 피드백 3차(PR #61): 개발 배지 제거, 사진 핀 → 로드뷰, 사진 토글(4차에서 지도 컨트롤 둥근 버튼으로), 서버 지도 새로고침.
// (3D 아이콘·세로 선분은 appFieldFixes2·appMapFeedback, 사진 목록은 routeAlongPhotos, 화살표·문구는 turnGuide 테스트.)
// RN·MapLibre 컴포넌트는 import하지 않는다(소스 문자열과 순수 모듈로 확인).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { campusDataWithFallback, type CampusMapReader } from '../src/campus/remote.ts';
import { loadBundledCampus } from '../src/campus/loadBundledCampus.ts';
import { CAMPUS_REFRESH_MS, campusFetchedAt, currentCampusBundle, isCampusStale, refreshCampusBundle, resetCampusBundle, startCampusBundle } from '../src/hooks/useCampusBundle.ts';
import { pinTapAction } from '../src/photos/roadviewModel.ts';
import { stack3d } from '../src/features/map/stack3d.ts';
import { bundleOf } from './helpers.ts';

const source = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const MAP = source('../src/features/map/CampusMap.tsx');
const SCREEN = source('../src/features/map/MapScreen.tsx');
const CHROME = source('../src/features/map/MapChrome.tsx');
const EXTRAS = source('../src/features/map/NavExtras.tsx');
const DATA_HOOK = source('../src/hooks/useCampusData.ts');
const REAL_DIR = fileURLToPath(new URL('../../../data/campuses/hanyang-seoul', import.meta.url));

describe('[3] 지도 오른쪽 위 "개발 · 실제 데이터" 배지 제거', () => {
  it('지도 위 FloatChip 배지가 없다(컴포넌트도 지움)', () => {
    expect(SCREEN).not.toContain('<FloatChip');
    expect(SCREEN).not.toContain('`개발 · ${DEMO_LABEL[demo]}`');
    expect(CHROME).not.toContain('export function FloatChip');
  });
  it('개발 메뉴는 개발 빌드에서만, 3D 버튼 길게 누르기(접근성 동작 포함)로 연다', () => {
    expect(SCREEN).toContain('onLongPress={__DEV__ ? () => setDevOpen((value) => !value) : undefined} longPressLabel={DEV_MENU_HINT}');
    expect(SCREEN).toContain('{__DEV__ && devOpen && <View style={st.devMenu}>');
    expect(CHROME).toContain("accessibilityActions={onLongPress ? [{ name: 'longpress', label: longPressLabel ?? label }] : undefined}");
  });
});

describe('[4] 사진 핀·말풍선을 누르면 그 사진이 첫 장면인 로드뷰', () => {
  it('항목 하나인 핀은 바로 열고(장면 위치 = stepPhotos 위치), 왕복으로 둘 이상이면 말풍선에서 고른다', () => {
    expect(pinTapAction({ entries: [{ index: 7, label: '3단계' }] })).toEqual({ kind: 'open', index: 7 });
    expect(pinTapAction({ entries: [{ index: 2, label: '가는 길 · 2단계' }, { index: 9, label: '오는 길 · 4단계' }] })).toEqual({ kind: 'choose' });
    expect(SCREEN).toContain('onStepGroup={tapStepGroup}');
    expect(SCREEN).toContain("if (action.kind === 'open') openRoadview(action.index);");
    expect(SCREEN).toContain('if (index !== null && frames[index]) { setRoadview({ frames, index, route: true }); return; }');
  });
  it('경로 없는 사진 지점 핀도 말풍선 없이 그 지점 로드뷰를 연다', () => {
    const at = SCREEN.indexOf('function showSpot(spot: PhotoSpot)');
    const body = SCREEN.slice(at, SCREEN.indexOf('\n  }', at));
    expect(body).toContain('spotFrame(spot.nodeId, spot.lngLat, effectiveCatalog, lookup)');
    expect(body).toContain('setRoadview({ frames: [frame], index: 0, route: false })');
  });
  it('손가락이 핀·말풍선에 닿는 순간(onPressIn) 지도 탭을 막는다: 지도 탭이 말풍선을 먼저 닫아 버리지 않게', () => {
    expect(MAP).toContain('const markPinTouch = useCallback(() => { pinPressedAt.current = Date.now(); }, []);');
    expect(MAP).toContain('if (Date.now() - pinPressedAt.current < PIN_TAP_GUARD_MS) return;');
    expect(MAP).toMatch(/export const PIN_TAP_GUARD_MS = (\d+);/);
    expect(Number(MAP.match(/export const PIN_TAP_GUARD_MS = (\d+);/)![1])).toBeGreaterThanOrEqual(500);
    // 핀, 말풍선 본체, 가는 길/오는 길 버튼 모두.
    expect(MAP.match(/onPressIn=\{onTouch\}/g)!.length).toBeGreaterThanOrEqual(3);
    expect(MAP).toContain('onTouch={markPinTouch}');
  });
  it('팬·핀치 직후 조금 흔들린 탭도 잡도록 터치 여유(hitSlop·pressRetentionOffset), 핀 터치 영역 48pt', () => {
    expect(MAP).toContain('hitSlop={PIN_SLOP} pressRetentionOffset={PIN_SLOP}');
    expect(MAP).toContain('const PIN_TOUCH = 48;');
  });
  it('안내 문구도 로드뷰로', () => {
    expect(SCREEN).toContain('지도의 사진이나 말풍선을 누르면 로드뷰로 볼 수 있어요.');
    expect(SCREEN).not.toContain('크게 볼 수 있어요');
    expect(MAP).toContain('눌러서 로드뷰 보기');
  });
});

describe('[8] 사진 보기 토글: 지도 오른쪽 컨트롤의 둥근 버튼(실기기 피드백 4차, 조이스틱형 대체)', () => {
  it('조이스틱 토글(PhotoChip·PHOTO_TOGGLE)은 지웠고 시트에도 없다', () => {
    for (const gone of ['export function PhotoChip', 'PHOTO_TOGGLE', 'useReduceMotion', 'AccessibilityInfo']) expect(EXTRAS).not.toContain(gone);
    expect(SCREEN).not.toContain('PhotoChip');
    expect(SCREEN).not.toContain('summaryChip');
  });
  it('아이콘: 22×22, 사진 카드 두 장(앞 카드 안 해·언덕), 3D 아이콘과 같은 색 규칙', () => {
    expect(CHROME).toContain('export function PhotoStackIcon({ on = false }: { on?: boolean })');
    expect(CHROME).toContain('photoIcon: { width: 22, height: 22 }');
    expect(CHROME).toMatch(/photoFront: \{[^}]*overflow: 'hidden'/);
    expect(CHROME).toMatch(/photoHill: \{[^}]*rotate: '45deg'/);
    const icon = CHROME.slice(CHROME.indexOf('export function PhotoStackIcon'), CHROME.indexOf('export function PhotoToggleButton'));
    expect(icon).toContain('const color = on ? t.color.primary : t.color.muted;');
    expect(icon).toContain('const fill = on ? ROUND_ON_BG : t.color.surface;');
  });
  it('버튼: 3D와 같은 RoundButton(selected) + 오른쪽 위 장수 배지(누름·낭독 대상 아님)', () => {
    const button = CHROME.slice(CHROME.indexOf('export function PhotoToggleButton'), CHROME.indexOf('function Diamond('));
    expect(button).toContain('selected={on} onPress={onPress}><PhotoStackIcon on={on} /></RoundButton>');
    expect(button).toContain('pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden');
    expect(CHROME).toMatch(/photoBadge: \{[^}]*minWidth: 18, height: 18[^}]*borderWidth: 1\.5, borderColor: t\.color\.surface[^}]*backgroundColor: t\.color\.muted/);
    expect(CHROME).toContain('photoBadgeOn: { backgroundColor: t.color.primary }');
    expect(CHROME).toMatch(/photoBadgeText: \{[^}]*fontSize: 10[^}]*fontWeight: '800', color: t\.color\.onSolid/);
  });
  it('라벨·힌트: 장수와 켜짐/꺼짐을 읽고, 누르면 무엇이 되는지 알린다(RoundButton hint → accessibilityHint)', () => {
    expect(CHROME).toContain("label={`경로 사진 보기, 사진 ${count}장, ${on ? '켜짐' : '꺼짐'}`}");
    expect(CHROME).toContain("hint={on ? '누르면 지도에서 경로 사진을 숨깁니다' : '누르면 지도에 경로 사진을 표시합니다'}");
    expect(CHROME).toContain('{...(hint === undefined ? {} : { accessibilityHint: hint })}');
    expect(SCREEN.match(/<PhotoToggleButton /g)).toHaveLength(1);
  });
});

describe('[9] 서버 지도 새로고침(앱 재시작 없이)', () => {
  afterEach(() => resetCampusBundle({ clear: true }));
  const files = (tag: string) => [{ path: 'campus.json', text: `{"tag":"${tag}"}` }];

  it('resetCampusBundle 뒤에는 다시 묻고, refreshCampusBundle은 바로 다시 받는다', async () => {
    const read = vi.fn<CampusMapReader>(async () => files('a'));
    await startCampusBundle(read);
    await startCampusBundle(read);
    expect(read).toHaveBeenCalledTimes(1);
    expect(campusFetchedAt()).toBeGreaterThan(0);
    resetCampusBundle();
    expect(campusFetchedAt()).toBe(0);
    await startCampusBundle(read);
    expect(read).toHaveBeenCalledTimes(2);
    const next = await refreshCampusBundle(async () => files('b'));
    expect(next.bundle?.files[0]!.text).toBe('{"tag":"b"}');
  });
  it('다시 받기에 실패해도(오프라인) 이미 받은 서버 지도를 지킨다', async () => {
    await refreshCampusBundle(async () => files('server'));
    expect(currentCampusBundle()?.source).toBe('server');
    const failed = await refreshCampusBundle(async () => { throw new Error('offline'); });
    expect(failed.source).toBe('bundled');
    expect(currentCampusBundle()?.bundle?.files[0]!.text).toBe('{"tag":"server"}');
    // 처음부터 실패면 앱 번들 + 안내.
    resetCampusBundle({ clear: true });
    await startCampusBundle(async () => { throw new Error('offline'); });
    expect(currentCampusBundle()?.source).toBe('bundled');
  });
  it('겹친 새로고침은 마지막 요청의 답만 반영한다', async () => {
    let release!: () => void;
    const slow = refreshCampusBundle(() => new Promise((ok) => { release = () => ok(files('old')); }));
    await refreshCampusBundle(async () => files('new'));
    release();
    await slow;
    expect(currentCampusBundle()?.bundle?.files[0]!.text).toBe('{"tag":"new"}');
  });
  it('포그라운드 복귀 자동 재요청은 지도 화면에서 쓰지 않는다(앱을 켤 때 한 번만 받는다). 오래됨 판정 함수는 그대로', () => {
    expect(CAMPUS_REFRESH_MS).toBe(600_000);
    expect(isCampusStale(0, 1000)).toBe(true);
    expect(isCampusStale(1_000_000, 1_000_000 + 9 * 60_000)).toBe(false);
    expect(isCampusStale(1_000_000, 1_000_000 + CAMPUS_REFRESH_MS)).toBe(true);
    expect(SCREEN).not.toContain('useCampusAutoRefresh');
  });
  it('useCampusData().reload()는 서버 지도를 다시 요청한다. 지도 시트에는 「지도 새로고침」 버튼이 없고, 오프라인일 때 짧은 안내만 있다', () => {
    expect(DATA_HOOK).toContain('if (fromServer) void refreshCampusBundle();');
    for (const gone of ['MAP_REFRESH_TITLE', 'MAP_REFRESH_HINT', "'지도 새로고침'", "'최신 지도 확인'", 'onPress={data.reload} />\n    </View>}']) expect(SCREEN).not.toContain(gone);
    expect(SCREEN).toContain("{demo === 'none' && offline && <View style={st.offline} accessibilityLiveRegion=\"polite\">");
    expect(SCREEN).toContain('<Text style={st.offlineTitle}>오프라인 지도 사용 중</Text>');
  });
  it('서버 지도는 통째로 쓴다: 층 목록·3D 층은 서버 L*.geojson 기준, 앱 번들과 섞이지 않는다', async () => {
    const bundled = await bundleOf(REAL_DIR, 'hanyang-seoul');
    // 서버에서 한 건물의 맨 위층 파일이 빠졌다고 하자(그 층을 지운 저장).
    const rt = loadBundledCampus(bundled);
    const b = [...rt.graph.buildings.values()].find((x) => x.properties.name === '공업센터')!;
    const top = Math.max(...b.properties.levels);
    const building = bundled.files.find((f) => f.path.endsWith('/building.geojson') && f.text.includes(`"id":"${b.id}"`))!;
    const dir = building.path.replace(/building\.geojson$/, '');
    const dropped = bundled.files.filter((f) => f.path !== `${dir}L${top}.geojson`);
    expect(dropped.length).toBe(bundled.files.length - 1);
    const edited = { ...building, text: building.text.replace(/"levels":\[([^\]]*)\]/, (_, list: string) => `"levels":[${list.split(',').filter((x) => Number(x) !== top).join(',')}]`) };
    expect(edited.text).not.toBe(building.text);
    const server = { campus: bundled.campus, files: dropped.map((f) => (f === building ? edited : f)) };
    const data = campusDataWithFallback({ bundle: server, source: 'server', message: null }, bundled);
    expect(data.status).toBe('ready');
    const fromServer = data.buildings.find((x) => x.id === b.id)!;
    expect(fromServer.levels).not.toContain(top);
    expect(stack3d(data.graph, b.id, 1).slabs.features.map((f) => f.properties.level)).not.toContain(top);
    // 앱 번들은 여전히 그 층을 갖고 있다(섞였다면 다시 나타났을 것).
    expect(rt.graph.buildings.get(b.id)!.properties.levels).toContain(top);
  });
});

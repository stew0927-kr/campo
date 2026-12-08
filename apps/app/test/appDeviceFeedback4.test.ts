// 실기기 피드백 4차(갤럭시 S21): 경로 화면 하단 시트 맨 위의 사진 토글·큰 휠체어 스위치 때문에 후보 카드가 잘렸고,
// 지도에는 회색 후보에만 시간 말풍선이 떴다.
// 1) 사진 토글 → 지도 오른쪽 컨트롤(3D 버튼 위)의 둥근 버튼, 2) 휠체어 스위치 → 경로 선택지·시간 아래의 작은 한 줄,
// 3) 선택된 경로에도 시간 말풍선. RN·MapLibre 컴포넌트는 import하지 않는다(소스 문자열과 순수 함수로 확인).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { altRoutePills, routePill } from '../src/features/map/altRoutePills.ts';

const source = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const SCREEN = source('../src/features/map/MapScreen.tsx');
const CHROME = source('../src/features/map/MapChrome.tsx');
const MAP = source('../src/features/map/CampusMap.tsx');
const EXTRAS = source('../src/features/map/NavExtras.tsx');

/** `from`부터 그 뒤 첫 `to`까지(포함하지 않음). */
const block = (text: string, from: string, to: string) => {
  const at = text.indexOf(from);
  expect(at).toBeGreaterThanOrEqual(0);
  return text.slice(at, text.indexOf(to, at + from.length));
};
const ROUTE_SHEET = block(SCREEN, 'const routeSheet = <Sheet', '\n  </Sheet>;');
const NAV_PANEL = block(SCREEN, 'const navPanel = card ?', '<View style={st.navCard}>');
const FABS = block(SCREEN, '<View style={[st.fabs', '\n        </View>');
const COMPACT = block(CHROME, 'export function WheelchairToggle', '\n}\n');
const PHOTO_BUTTON = block(CHROME, 'export function PhotoToggleButton', '\n}\n');

describe('[1] 사진 토글: 하단 시트 → 지도 오른쪽 컨트롤(3D 버튼 위)', () => {
  it('경로 결과 시트와 위치 안내 패널에는 사진 토글이 없다', () => {
    expect(ROUTE_SHEET).not.toMatch(/Photo(Chip|ToggleButton)|togglePhotoPins/);
    expect(NAV_PANEL).not.toMatch(/Photo(Chip|ToggleButton)|togglePhotoPins/);
    expect(SCREEN).not.toContain('PhotoChip');
    expect(SCREEN).not.toMatch(/import \{[^}]*PhotoChip[^}]*\} from '\.\/NavExtras\.tsx'/);
    expect(SCREEN).toContain("import { NavClock, NavSummaryCard } from './NavExtras.tsx';");
    expect(EXTRAS).not.toContain('PhotoChip');
  });
  it('위치 안내 패널 머리는 시계만(빈 스페이서 없음)', () => {
    expect(NAV_PANEL).toContain('{navStartMs !== null && <View style={st.navHead}>');
    expect(NAV_PANEL).not.toContain(': <View />');
  });
  it('지도 컨트롤 스택의 첫 자식이 사진 토글, 그다음 3D 버튼, 내 위치', () => {
    const photo = FABS.indexOf('{routePhotoCount > 0 && <PhotoToggleButton on={routePhotosOn} count={routePhotoCount} onPress={togglePhotoPins} />}');
    const threeD = FABS.indexOf('<RoundButton label={threeD');
    const locate = FABS.indexOf('내 위치로 이동');
    expect(photo).toBeGreaterThan(0);
    expect(photo).toBeLessThan(threeD);
    expect(threeD).toBeLessThan(locate);
    expect(SCREEN).toMatch(/import \{[^}]*PhotoToggleButton[^}]*\} from '\.\/MapChrome\.tsx'/);
  });
  it('3D 버튼과 같은 RoundButton(selected)이고, 장수 배지는 오른쪽 위에 얹힌다', () => {
    expect(PHOTO_BUTTON).toContain('<RoundButton ');
    expect(PHOTO_BUTTON).toContain('selected={on}');
    expect(CHROME).toContain('photoToggle: { width: 48, height: 48 }');
    expect(CHROME).toMatch(/photoBadge: \{ position: 'absolute', top: -?\d+, right: -?\d+/);
  });
});

describe('[2] 휠체어 스위치: 경로 선택지·시간 아래의 작은 한 줄', () => {
  it('경로 결과 시트 순서: 후보 카드 → 큰 시간 → 작은 휠체어 스위치 → 그 밖의 내용', () => {
    const choices = ROUTE_SHEET.indexOf('{!restroom && <RouteChoices');
    const time = ROUTE_SHEET.indexOf('st.bigTime');
    const wheelchair = ROUTE_SHEET.indexOf('{!restroom && <WheelchairToggle compact value={mode === \'wheelchair\'} onChange={setWheelchair} />}');
    const rest = ROUTE_SHEET.indexOf('{messageBlock}');
    expect(choices).toBeGreaterThan(0);
    expect(choices).toBeLessThan(time);
    expect(time).toBeLessThan(wheelchair);
    expect(wheelchair).toBeLessThan(rest);
    // 시간·거리 요약은 후보 카드가 1장 이하일 때만, 사진 조건 없이.
    expect(ROUTE_SHEET).toContain('{shownRoute && visibleOptions.length < 2 && <View style={st.summary}>');
    // 화장실 찾기 경로에서도 시간·거리가 보여야 한다(요약을 !restroom으로 막지 않는다).
    expect(ROUTE_SHEET).not.toContain('{!restroom && shownRoute && visibleOptions.length < 2');
    expect(SCREEN).not.toContain('summaryChip');
  });
  it('화장실 흐름은 제목 + 기본형 스위치 + 성별 칩을 맨 위에', () => {
    const title = ROUTE_SHEET.indexOf('{restroom && <Text accessibilityRole="header"');
    const toggle = ROUTE_SHEET.indexOf('{restroom && <WheelchairToggle value={restroom.wheelchair} onChange={setWheelchair} />}');
    const gender = ROUTE_SHEET.indexOf('{restroom && <GenderChips');
    expect(title).toBeGreaterThan(0);
    expect(title).toBeLessThan(toggle);
    expect(toggle).toBeLessThan(gender);
    expect(gender).toBeLessThan(ROUTE_SHEET.indexOf('<RouteChoices'));
    // 성별 칩 다음에 큰 시간·거리가 온다(화장실 흐름에서도 시간이 보인다).
    expect(gender).toBeLessThan(ROUTE_SHEET.indexOf('st.bigTime'));
    expect(ROUTE_SHEET.match(/<WheelchairToggle /g)).toHaveLength(2);
  });
  it('시트 높이는 그대로', () => {
    expect(SCREEN).toContain('const routeSheet = <Sheet key={sheetKey} maxHeight={sheetMax(0.8)} defaultHeight={sheetMax(0.46)}');
  });
  it('compact: 바탕 없는 한 줄, 트랙 36×20(radius 10), 손잡이 16(radius 8), role switch + checked', () => {
    expect(COMPACT).toContain('compact?: boolean');
    expect(COMPACT).toContain('if (!compact) return <SwitchRow label="휠체어 가능" {...props} />;');
    expect(COMPACT).toContain('accessibilityRole="switch" accessibilityLabel="휠체어 가능" accessibilityHint="켜면 계단 없는 길만 보여 줍니다" accessibilityState={{ checked: value, disabled }}');
    expect(COMPACT).toContain('onPress={() => onChange(!value)}');
    expect(CHROME).toMatch(/wcCompact: \{ alignSelf: 'flex-start'[^}]*minHeight: 36 \}/);
    expect(CHROME).not.toMatch(/wcCompact: \{[^}]*backgroundColor/);
    expect(CHROME).toMatch(/wcCompactText: \{ fontSize: 13, fontWeight: '700', color: t\.color\.muted \}/);
    expect(CHROME).toMatch(/wcTrack: \{ width: 36, height: 20, borderRadius: 10[^}]*backgroundColor: t\.color\.control/);
    expect(CHROME).toContain('wcTrackOn: { backgroundColor: t.color.primary }');
    expect(CHROME).toMatch(/wcKnob: \{ width: 16, height: 16, borderRadius: 8, backgroundColor: t\.color\.onSolid \}/);
    expect(CHROME).toContain("wcKnobOn: { alignSelf: 'flex-end' }");
  });
  it('계획 시트의 화장실용 스위치는 기본형 그대로', () => {
    const plan = block(SCREEN, 'const planSheet = <Sheet', '\n  </Sheet>;');
    expect(plan).toContain('{restroom && <WheelchairToggle value={restroom.wheelchair} onChange={setWheelchair} />}');
    expect(plan).not.toContain('compact');
  });
});

describe('[3] 선택된 경로에도 지도 시간 말풍선', () => {
  it('CampusMap: route의 선과 시간으로 routePill, 회색 말풍선 자리는 피한다', () => {
    expect(MAP).toContain("const selectedPill = useMemo(() => routePill(route?.polyline ?? [], (route?.timeSec ?? 0) / 60, '선택한 경로', altPills.map((p) => p.lngLat)), [route, altPills]);");
    const alt = MAP.indexOf('{buildingId === null && altPills.map(');
    const chosen = MAP.indexOf('{buildingId === null && selectedPill && <SafeMarker id="route-time-pill" lngLat={selectedPill.lngLat}>');
    expect(alt).toBeGreaterThan(0);
    expect(chosen).toBeGreaterThan(alt);
    expect(MAP).toContain('accessibilityLabel={selectedPill.label} style={styles.chosenPill}><Text style={styles.chosenPillText}>{selectedPill.text}</Text>');
  });
  it('chosenPill: primary 바탕·테두리, onSolid 글자 12/800 — 흰 바탕·회색 테두리의 후보 말풍선과 다르다', () => {
    const chosen = MAP.match(/chosenPill: \{[^}]*\}/)![0];
    const chosenText = MAP.match(/chosenPillText: \{[^}]*\}/)![0];
    const grey = MAP.match(/altPill: \{[^}]*\}/)![0];
    expect(chosen).toContain('backgroundColor: t.color.primary');
    expect(chosen).toContain('borderColor: t.color.primary');
    expect(chosen).toContain('paddingHorizontal: 8, paddingVertical: 2.5, borderRadius: 10');
    expect(chosen).toContain('elevation: 4');
    expect(chosenText).toMatch(/fontSize: 12[^}]*fontWeight: '800', color: t\.color\.onSolid/);
    expect(grey).toContain('backgroundColor: t.color.surface');
    expect(chosen).not.toBe(grey.replace('altPill', 'chosenPill'));
  });
  it('순수 함수: 회색 후보와 같은 시간 문구, 회색 말풍선과 겹치지 않는 자리', () => {
    const P = (lng: number, lat: number) => ({ lng, lat });
    const chosenLine = [P(127, 37.5), P(127.01, 37.5)];
    // 회색 후보가 같은 길을 따라가다 갈라져, 그 말풍선이 선택 경로의 가운데에 겹친다.
    const grey = altRoutePills([{ id: 'no_stairs', label: '계단 없는 길', polyline: [P(127, 37.5), P(127.01, 37.5)], timeMin: 9 }]);
    const pill = routePill(chosenLine, 7.2, '선택한 경로', grey.map((p) => p.lngLat))!;
    expect(pill.text).toBe('8분');
    expect(pill.label).toBe('선택한 경로 8분');
    expect(pill.lngLat).not.toEqual(grey[0]!.lngLat);
  });
});

describe('[4] 문구: 새 화면 글자 없이 기존 한국어 문구만', () => {
  it('사진 버튼에 보이는 글자는 장수 숫자뿐, 라벨·힌트는 존댓말', () => {
    expect(PHOTO_BUTTON.match(/<Text[^>]*>([^<]*)<\/Text>/g)).toEqual(['<Text style={c.photoBadgeText}>{count}</Text>']);
    expect(PHOTO_BUTTON).toContain('누르면 지도에서 경로 사진을 숨깁니다');
    expect(PHOTO_BUTTON).toContain('누르면 지도에 경로 사진을 표시합니다');
  });
  it('작은 휠체어 스위치의 보이는 글자는 기존 「휠체어 가능」 그대로', () => {
    const texts = COMPACT.match(/<Text[^>]*>([^<{]+)<\/Text>/g) ?? [];
    expect(texts).toEqual(['<Text style={c.wcCompactText}>휠체어 가능</Text>']);
  });
  it('선택 경로 말풍선의 글자는 후보 말풍선과 같은 altRoutePillText 문구', () => {
    expect(MAP).toContain('{selectedPill.text}');
    expect(routePill([{ lng: 127, lat: 37.5 }, { lng: 127.001, lat: 37.5 }], 0.3, '선택한 경로')!.text).toBe('1분 미만');
  });
});

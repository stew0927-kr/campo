/* Presentational pieces of the full-screen map: floating controls over the map, the bottom sheet,
 * the start/end card, the building floor picker and the half-screen place search sheet. No routing or GPS logic lives here. */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Animated, Easing, FlatList, KeyboardAvoidingView, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import type { CampusBuilding, CampusPlace, TravelMode } from '../../contracts.ts';
import { floating, theme as t } from '../../ui/theme.ts';
import { themedStyles } from '../../ui/themedStyles.ts';
import { tr } from '../../i18n/strings.ts';
import { FESTIVAL_ICON_OFF } from '../../ui/festivalIcon.ts';
import { STACK_CORNER, STACK_ICON_SIZE, STACK_PLATE_H, STACK_PLATE_W, diamond, stackPlates } from './stackIcon.ts';
import { Button, Empty, Notice, SwitchRow } from '../../ui/kit.tsx';
import type { WeightSetId } from '@campo/core';
import type { RouteOptionView, RouteOptionsState } from '../../route/routeOptions.ts';
import { TRAVEL_MODES, pickedRouteOption, visibleRouteOptions } from './model.ts';
import { OUTDOOR_GROUP, TREE_ROOT, UNKNOWN_LEVEL, buildingGroups, facilityGroups, floorText, levelGroups, type TreePath } from './placeTree.ts';
import { RESTROOM_WANTED, genderLabel, restroomCandidates, type RestroomWanted } from './restroomGender.ts';
import { SHEET_COLLAPSED_HEIGHT, SHEET_TAP_SLOP, attentionOpens, dragHeight, releaseSnap, searchSheetHeights, tapSnap, toggleLabel, type SheetHeights, type SheetSnap } from './sheetModel.ts';
import { BuildingIcon } from './MapGlyphs.tsx';
import { levelChip, levelName } from './buildings.ts';
import { SHEET_MS, isReduceMotionSetting, motionMs, useReducedMotion } from '../../ui/motion.ts';

/**
 * Sheet open/close/snap move: a 240ms ease-out timing (0ms when the device or app 「동작 줄이기」 is on).
 * The app setting is checked again here because gesture handlers start animations long after the last render.
 */
function sheetTo(value: Animated.Value, toValue: number, reduced: boolean): Animated.CompositeAnimation {
  return Animated.timing(value, { toValue, duration: motionMs(SHEET_MS, reduced || isReduceMotionSetting()), easing: Easing.out(Easing.cubic), useNativeDriver: false });
}

export const SEARCH_PLACEHOLDER = '건물 이름, 동 번호, 강의실 검색';

/* ---------- Icons drawn with views, so no icon font or package is needed. ---------- */
export function SearchIcon({ color = t.color.text }: { color?: string }) {
  return <View style={{ width: 20, height: 20 }}>
    <View style={{ position: 'absolute', left: 1, top: 1, width: 13, height: 13, borderRadius: 7, borderWidth: 2.2, borderColor: color }} />
    <View style={{ position: 'absolute', left: 12, top: 14, width: 7, height: 2.4, borderRadius: 2, backgroundColor: color, transform: [{ rotate: '45deg' }] }} />
  </View>;
}
export function LocateIcon({ color = t.color.text }: { color?: string }) {
  return <View style={{ width: 22, height: 22, alignItems: 'center', justifyContent: 'center' }}>
    <View style={{ width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: color, alignItems: 'center', justifyContent: 'center' }}><View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: color }} /></View>
    <View style={{ position: 'absolute', top: 0, width: 2, height: 4, backgroundColor: color }} />
    <View style={{ position: 'absolute', bottom: 0, width: 2, height: 4, backgroundColor: color }} />
    <View style={{ position: 'absolute', left: 0, width: 4, height: 2, backgroundColor: color }} />
    <View style={{ position: 'absolute', right: 0, width: 4, height: 2, backgroundColor: color }} />
  </View>;
}
export function CloseIcon({ color = t.color.text }: { color?: string }) {
  return <View style={{ width: 18, height: 18, alignItems: 'center', justifyContent: 'center' }}>
    <View style={{ position: 'absolute', width: 18, height: 2.2, borderRadius: 2, backgroundColor: color, transform: [{ rotate: '45deg' }] }} />
    <View style={{ position: 'absolute', width: 18, height: 2.2, borderRadius: 2, backgroundColor: color, transform: [{ rotate: '-45deg' }] }} />
  </View>;
}
export function BackIcon({ color = t.color.text }: { color?: string }) {
  return <View style={{ width: 18, height: 18, alignItems: 'center', justifyContent: 'center' }}>
    <View style={{ width: 12, height: 12, marginLeft: 5, borderLeftWidth: 2.4, borderBottomWidth: 2.4, borderColor: color, transform: [{ rotate: '45deg' }] }} />
  </View>;
}
function SwapIcon() {
  return <Text accessible={false} style={{ fontSize: 17, lineHeight: 20, fontWeight: '700', color: t.color.muted, letterSpacing: -3 }}>↑↓</Text>;
}
/** Start/end dot used in the endpoint card, the route pill and the sheets. */
export function EndpointDot({ kind }: { kind: 'from' | 'to' }) {
  return <View style={[c.dot, { borderColor: kind === 'from' ? t.color.start : t.color.end }]} />;
}

/* ---------- Floating controls ---------- */
export function RoundButton({ label, hint, onPress, onLongPress, longPressLabel, children, busy = false, disabled = false, selected }: { label: string; hint?: string; onPress: () => void; onLongPress?: (() => void) | undefined; longPressLabel?: string; children: ReactNode; busy?: boolean; disabled?: boolean; selected?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} {...(hint === undefined ? {} : { accessibilityHint: hint })} accessibilityState={{ disabled: disabled || busy, busy, ...(selected === undefined ? {} : { selected }) }} disabled={disabled || busy} onPress={onPress}
    onLongPress={onLongPress} accessibilityActions={onLongPress ? [{ name: 'longpress', label: longPressLabel ?? label }] : undefined}
    onAccessibilityAction={onLongPress ? (event) => { if (event.nativeEvent.actionName === 'longpress') onLongPress(); } : undefined}
    style={({ pressed }) => [c.round, selected && c.roundOn, pressed && { backgroundColor: t.color.sunken }]}>{busy ? <ActivityIndicator color={t.color.primary} /> : children}</Pressable>;
}
/**
 * 3D 보기 토글 아이콘(stackIcon.ts, 원본 rh-1.svg): 두꺼운 마름모 층판 셋이 둥근 모서리로 촘촘히 겹친 덩어리.
 * 같은 회색(테마 muted, 켜지면 primary)에서 위 판이 가장 진하다. 판마다 밑에 버튼 바탕색의 틈 판을 깔아 SVG 마스크와 같은 0.5dp 틈을 낸다.
 * 틈 판 색은 RoundButton 바탕(꺼짐 surface / 켜짐 roundOn)과 같아야 한다.
 */
export function Stack3DIcon({ on = false }: { on?: boolean }) {
  const color = on ? t.color.primary : t.color.muted;
  const gap = on ? ROUND_ON_BG : t.color.surface;
  return <View style={c.stackIcon} accessible={false} pointerEvents="none">
    {stackPlates().map((plate, i) => <View key={i} style={StyleSheet.absoluteFill}>
      {plate.haloW > 0 && <Diamond w={plate.haloW} h={plate.haloH} cy={plate.cy} color={gap} />}
      <Diamond w={STACK_PLATE_W} h={STACK_PLATE_H} cy={plate.cy} color={color} opacity={plate.opacity} />
    </View>)}
  </View>;
}
/**
 * 경로 사진 토글 아이콘: 사진 카드 두 장이 겹친 모양(뒤 카드 = 왼쪽 위, 앞 카드 = 오른쪽 아래).
 * 앞 카드 안에 작은 해(점)와 언덕(45° 돌린 사각형을 카드 밖으로 잘라 삼각형처럼)을 그린다.
 * 색 규칙은 3D 아이콘과 같다: 선은 꺼짐 muted / 켜짐 primary, 카드 바탕은 RoundButton 바탕(꺼짐 surface / 켜짐 roundOn).
 */
export function PhotoStackIcon({ on = false }: { on?: boolean }) {
  const color = on ? t.color.primary : t.color.muted;
  const fill = on ? ROUND_ON_BG : t.color.surface;
  return <View style={c.photoIcon} accessible={false} pointerEvents="none">
    <View style={[c.photoBack, { borderColor: color, backgroundColor: fill }]} />
    <View style={[c.photoFront, { borderColor: color, backgroundColor: fill }]}>
      <View style={[c.photoSun, { backgroundColor: color }]} />
      <View style={[c.photoHill, { backgroundColor: color }]} />
    </View>
  </View>;
}
/**
 * 지도 오른쪽 컨트롤(3D 버튼 위)의 경로 사진 보기 토글. 3D 버튼과 같은 RoundButton(켜짐 = primary 테두리·soft 바탕)이고,
 * 오른쪽 위 모서리에 사진 장수 배지를 얹는다. 배지는 누름·화면 낭독 대상이 아니다(장수는 버튼 라벨이 읽는다).
 */
export function PhotoToggleButton({ on, count, onPress }: { on: boolean; count: number; onPress: () => void }) {
  return <View style={c.photoToggle} pointerEvents="box-none">
    <RoundButton label={`경로 사진 보기, 사진 ${count}장, ${on ? '켜짐' : '꺼짐'}`} hint={on ? '누르면 지도에서 경로 사진을 숨깁니다' : '누르면 지도에 경로 사진을 표시합니다'}
      selected={on} onPress={onPress}><PhotoStackIcon on={on} /></RoundButton>
    <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={[c.photoBadge, on && c.photoBadgeOn]}>
      <Text style={c.photoBadgeText}>{count}</Text>
    </View>
  </View>;
}
function Diamond({ w, h, cy, color, opacity = 1 }: { w: number; h: number; cy: number; color: string; opacity?: number }) {
  const { side, scaleY } = diamond(w, h);
  return <View style={{ position: 'absolute', left: (STACK_ICON_SIZE - side) / 2, top: cy - side / 2, width: side, height: side, borderRadius: STACK_CORNER * (side / diamond(STACK_PLATE_W, STACK_PLATE_H).side),
    backgroundColor: color, opacity, transform: [{ scaleY }, { rotate: '45deg' }] }} />;
}
export function SearchBar({ onSearch, onRoute }: { onSearch: () => void; onRoute: () => void }) {
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 380 && fontScale > 1.3;
  return <View style={[c.searchRow, stacked && c.searchRowStack]}>
    <Pressable accessibilityRole="button" accessibilityLabel="장소 검색 열기" onPress={onSearch} style={({ pressed }) => [c.searchPill, stacked && c.searchPillStack, pressed && { backgroundColor: t.color.sunken }]}>
      <SearchIcon color={t.color.primary} />
      <Text numberOfLines={1} style={c.searchText}>{tr(stacked ? '장소 검색' : SEARCH_PLACEHOLDER)}</Text>
    </Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel="길찾기" onPress={onRoute} style={({ pressed }) => [c.routeButton, pressed && { backgroundColor: t.color.primaryPressed }]}>
      <Text style={c.routeButtonText}>{tr('길찾기')}</Text>
    </Pressable>
  </View>;
}

/**
 * Top bar while a place is selected: a clear ← (선택 취소) on the left and the chosen place's name,
 * so the back button never sits on top of the search bar. Tapping the name searches again.
 */
export function SelectionBar({ name, detail, onBack, onSearch }: { name: string; detail: string; onBack: () => void; onSearch: () => void }) {
  return <View style={c.searchRow}>
    <RoundButton label="선택 취소" onPress={onBack}><BackIcon /></RoundButton>
    <Pressable accessibilityRole="button" accessibilityLabel={`선택한 장소: ${name}, ${detail}. 눌러서 다시 검색`} onPress={onSearch} style={({ pressed }) => [c.searchPill, c.selectionPill, pressed && { backgroundColor: t.color.sunken }]}>
      <View style={c.selectionMark}><View style={c.selectionMarkDot} /></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={c.selectionName}>{name}</Text>
        <Text numberOfLines={1} style={c.selectionDetail}>{detail}</Text>
      </View>
    </Pressable>
  </View>;
}
/** Small card over the map: the tapped building's floors. Picking one enters that building and floor. */
export function FloorPicker({ name, detail, levels, current, onLevel, onClose }: { name: string; detail: string; levels: readonly number[]; current: number | null; onLevel: (level: number) => void; onClose: () => void }) {
  return <View style={c.floorCard} accessibilityLabel={`${name} 층 선택`}>
    <View style={c.floorHeader}>
      <View style={c.floorBadge}><BuildingIcon color={t.color.primary} /></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text accessibilityRole="header" numberOfLines={1} style={c.floorTitle}>{name}</Text>
        <Text numberOfLines={1} style={c.floorDetail}>{detail}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="층 선택 닫기" onPress={onClose} style={c.iconButton}><CloseIcon color={t.color.muted} /></Pressable>
    </View>
    <FloorChips name={name} levels={levels} current={current} onLevel={onLevel} />
    <TextButton title="지도에서 계속 보기" onPress={onClose} />
  </View>;
}
/**
 * One line of floor chips that scrolls sideways (B2 · B1 · 1F · 2F …), so a tall building never pushes the sheet up.
 * `chip`/`spoken`: the chip text and the spoken floor name (default B1 / 지하 1층).
 */
export function FloorChips({ name, levels, current, onLevel, chip = levelChip, spoken = levelName }: {
  name: string; levels: readonly number[]; current: number | null; onLevel: (level: number) => void;
  chip?: (level: number) => string; spoken?: (level: number) => string;
}) {
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" accessibilityLabel={`${name} 층 목록`}
    style={c.floorChipsScroll} contentContainerStyle={c.floorChips}>
    {levels.map((level) => {
      const on = level === current;
      return <Pressable key={level} accessibilityRole="button" accessibilityLabel={`${name} ${spoken(level)}${on ? ', 지금 보는 층' : ''}`} accessibilityState={{ selected: on }} onPress={() => onLevel(level)}
        style={({ pressed }) => [c.floorChip, on && c.floorChipOn, pressed && !on && { backgroundColor: t.color.soft }]}>
        <Text style={[c.floorChipText, on && c.floorChipTextOn]}>{chip(level)}</Text>
      </Pressable>;
    })}
  </ScrollView>;
}

/* ---------- Start / end card (route input) ---------- */
export function EndpointCard({ from, to, onField, onSwap, onClose }: { from: CampusPlace | null; to: CampusPlace | null; onField: (field: 'from' | 'to') => void; onSwap: () => void; onClose: () => void }) {
  return <View style={c.endpointCard}>
    <Pressable accessibilityRole="button" accessibilityLabel="출발·도착 바꾸기" disabled={!from && !to} onPress={onSwap} style={[c.iconButton, !from && !to && { opacity: 0.35 }]}><SwapIcon /></Pressable>
    <View style={{ flex: 1, minWidth: 0 }}>
      {(['from', 'to'] as const).map((key, index) => {
        const place = key === 'from' ? from : to;
        return <Pressable key={key} accessibilityRole="button" accessibilityLabel={`${key === 'from' ? '출발' : '도착'}: ${place?.name ?? '검색해서 선택해 주세요'}`} onPress={() => onField(key)}
          style={({ pressed }) => [c.endpointRow, index === 0 && c.endpointDivider, pressed && { opacity: 0.6 }]}>
          <EndpointDot kind={key} />
          <View style={c.endpointCopy}>
            <Text style={c.endpointLabel}>{key === 'from' ? '출발지' : '도착지'}</Text>
            <Text numberOfLines={2} style={[c.endpointText, !place && c.endpointPlaceholder]}>{place?.name ?? '검색해서 선택해 주세요'}</Text>
          </View>
        </Pressable>;
      })}
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel="길찾기 닫기" onPress={onClose} style={c.iconButton}><CloseIcon color={t.color.muted} /></Pressable>
  </View>;
}
/** Compact start → end summary shown above a computed route. */
export function RoutePill({ from, to, onBack }: { from: CampusPlace | null; to: CampusPlace | null; onBack: () => void }) {
  return <View style={c.searchRow}>
    <RoundButton label="출발·도착 수정" onPress={onBack}><BackIcon /></RoundButton>
    <Pressable accessibilityRole="button" accessibilityLabel="출발·도착 다시 고치기" onPress={onBack} style={[c.searchPill, { gap: 8 }]}>
      <EndpointDot kind="from" /><Text numberOfLines={1} style={[c.pillText, { flexShrink: 1 }]}>{from?.name ?? '출발지'}</Text>
      <Text style={{ color: t.color.faint }}>→</Text>
      <EndpointDot kind="to" /><Text numberOfLines={1} style={[c.pillText, { flexShrink: 1 }]}>{to?.name ?? '도착지'}</Text>
    </Pressable>
  </View>;
}

/* ---------- Bottom sheet ---------- */
/**
 * Draggable bottom sheet with three states: expanded / default / collapsed (only the handle and a mini bar stay, so the
 * map fills the screen). Drag the handle row up or down, tap it, or use the chevron button to switch.
 */
export function Sheet({ children, maxHeight, defaultHeight, footer, peek, initialSnap = 'default', openOn = null }: {
  children: ReactNode; maxHeight: number; defaultHeight?: number; footer?: ReactNode;
  /** Mini bar shown while collapsed (e.g. "12분 · 340m"). */
  peek?: ReactNode; initialSnap?: SheetSnap;
  /**
   * A message the user must see (e.g. the map home's GPS or map-error notice). When it changes to a new non-empty value
   * while the sheet is collapsed, the sheet opens to its default height; a collapsed sheet does not render its body.
   */
  openOn?: string | null;
}) {
  const { fontScale } = useWindowDimensions();
  const collapsedHeight = peek ? Math.max(SHEET_COLLAPSED_HEIGHT, 56 + Math.ceil(22 * fontScale)) : SHEET_COLLAPSED_HEIGHT;
  const heights: SheetHeights = useMemo(() => ({
    expanded: maxHeight,
    default: Math.min(maxHeight, defaultHeight ?? Math.round(maxHeight * 0.6)),
    collapsed: collapsedHeight,
  }), [maxHeight, defaultHeight, collapsedHeight]);
  const [snap, setSnap] = useState<SheetSnap>(initialSnap);
  const [showBody, setShowBody] = useState(initialSnap !== 'collapsed');
  const limit = useRef(new Animated.Value(heights[initialSnap])).current;
  const reduced = useReducedMotion();
  const state = useRef({ snap, heights, reduced });
  state.current = { snap, heights, reduced };

  const go = (next: SheetSnap) => {
    if (next !== 'collapsed') setShowBody(true);
    setSnap(next);
    sheetTo(limit, state.current.heights[next], state.current.reduced)
      .start(({ finished }) => { if (finished && next === 'collapsed') setShowBody(false); });
  };
  // Heights change with the window or the screen: keep the current state at its new height.
  useEffect(() => { limit.setValue(heights[state.current.snap]); }, [heights, limit]);
  // A new message opens a collapsed sheet once (sheetModel.attentionOpens); collapsing it again keeps it collapsed.
  const lastAttention = useRef<string | null>(null);
  useEffect(() => {
    if (attentionOpens(state.current.snap, openOn, lastAttention.current)) go('default');
    lastAttention.current = openOn || null;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openOn]);

  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dy) > 4,
    onPanResponderGrant: () => setShowBody(true),
    onPanResponderMove: (_e, g) => limit.setValue(dragHeight(state.current.snap, g.dy, state.current.heights)),
    onPanResponderRelease: (_e, g) => {
      const tap = Math.abs(g.dy) < SHEET_TAP_SLOP && Math.abs(g.dx) < SHEET_TAP_SLOP;
      go(tap ? tapSnap(state.current.snap) : releaseSnap(state.current.snap, g.dy, g.vy, state.current.heights));
    },
    onPanResponderTerminate: () => go(state.current.snap),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), []);

  const collapsed = snap === 'collapsed';
  return <Animated.View style={[c.sheet, { maxHeight: limit }]}>
    <View style={c.handleRow}>
      <View accessible accessibilityRole="adjustable" accessibilityLabel={`하단 시트 ${collapsed ? '접힘' : snap === 'expanded' ? '펼침' : '기본'}`} accessibilityActions={[{ name: 'increment', label: '펼치기' }, { name: 'decrement', label: '접기' }]}
        onAccessibilityAction={(event) => go(event.nativeEvent.actionName === 'increment' ? (collapsed ? 'default' : 'expanded') : (snap === 'expanded' ? 'default' : 'collapsed'))}
        style={c.handleHit} {...pan.panHandlers}><View style={c.handle} /></View>
      <View style={c.sheetTools}>
        {!collapsed && snap !== 'expanded' && <Pressable accessibilityRole="button" accessibilityLabel="시트 크게 펼치기" onPress={() => go('expanded')} style={c.sheetTool}><Chevron up /></Pressable>}
        <Pressable accessibilityRole="button" accessibilityLabel={toggleLabel(snap)} onPress={() => go(tapSnap(snap))} style={c.sheetTool}><Chevron up={collapsed} /></Pressable>
      </View>
    </View>
    {collapsed && !showBody ? (peek ? <View style={c.peek}>{peek}</View> : null) : <>
      <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={c.sheetContent} keyboardShouldPersistTaps="handled" nestedScrollEnabled>{children}</ScrollView>
      {footer && <View style={c.sheetFooter}>{footer}</View>}
    </>}
  </Animated.View>;
}
function Chevron({ up }: { up: boolean }) {
  return <View style={{ width: 12, height: 12, marginTop: up ? 5 : -5, borderLeftWidth: 2.4, borderTopWidth: 2.4, borderColor: t.color.muted, transform: [{ rotate: up ? '45deg' : '225deg' }] }} />;
}

/* ---------- Restroom quick button and the wheelchair switch ---------- */
export function RestroomChip({ onPress }: { onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel="가장 가까운 화장실 찾기" onPress={onPress} style={({ pressed }) => [c.quickChip, pressed && { backgroundColor: t.color.sunken }]}>
    <View style={c.wcBadge}><Text style={c.wcText}>WC</Text></View>
    <Text style={c.quickChipText}>{tr('가장 가까운 화장실')}</Text>
  </Pressable>;
}
/** 꺼짐: 옅은 세이지 배지(sageSoft) 위 세이지 글리프(N2: 축제 강조는 sage). */
const FESTIVAL_GLYPH_OFF = t.color.sage;
/** 켜짐: 세이지 칩 안의 흰 배지 위 세이지 글리프 — 칩과 같은 계열로 또렷하다. */
const FESTIVAL_GLYPH_ON = t.color.sage;
/**
 * 메인 지도의 `축제` 토글 칩. 켜면 축제 전용 지도와 게이트·대기열·부스가 보인다. 앱을 켤 때는 꺼져 있다.
 * 축제 탭에서 무대·부스·게이트·대기열 길찾기를 누르면 자동으로 켜진다.
 */
export function FestivalChip({ on, onPress }: { on: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="switch" accessibilityLabel="축제 지도" accessibilityHint={on ? '누르면 축제 지도를 끕니다' : '누르면 게이트·대기열·부스를 지도에 보여 줍니다'} accessibilityState={{ checked: on }} onPress={onPress}
    style={({ pressed }) => [c.quickChip, on && c.festivalChipOn, pressed && { opacity: 0.85 }]}>
    <View style={[c.festivalBadge, on && c.festivalBadgeOn]}>
      <Image accessible={false} source={FESTIVAL_ICON_OFF} tintColor={on ? FESTIVAL_GLYPH_ON : FESTIVAL_GLYPH_OFF} style={c.festivalGlyph} contentFit="contain" />
    </View>
    <Text style={[c.quickChipText, on && { color: t.color.onSolid }]}>축제{on ? ' 켜짐' : ''}</Text>
  </Pressable>;
}
/**
 * 홈 화면의 「주변 시설」 칩. 축제 지도처럼 매일 쓰지 않는 지도를 이 메뉴 뒤로 접는다
 * (1라운드: 첫 화면에 동시에 보이는 경로를 3개 이하로 줄이기). 축제 지도가 켜져 있으면 접혀도 「축제 켜짐」 칩이 옆에 남는다.
 */
export function FacilitiesChip({ open, onPress }: { open: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel="주변 시설" accessibilityState={{ expanded: open }} onPress={onPress}
    style={({ pressed }) => [c.quickChip, pressed && { backgroundColor: t.color.sunken }]}>
    <View style={c.wcBadge}><Text style={c.wcText}>{open ? '×' : '＋'}</Text></View>
    <Text style={c.quickChipText}>{tr('주변 시설')}</Text>
  </Pressable>;
}

/** 홈 위쪽의 빠른 칩 줄(화장실·주변 시설). */
export function QuickChips({ children }: { children: ReactNode }) {
  return <View style={c.mapChipRow} pointerEvents="box-none">{children}</View>;
}
/**
 * "휠체어 가능" switch: on → wheelchair travel mode (and wheelchair restrooms only), re-searched at once.
 * `compact`: 경로 결과 시트에서 경로 선택지·시간 아래에 두는 한 줄짜리 작은 스위치(바탕 없음, 트랙 36×20).
 */
export function WheelchairToggle({ compact = false, ...props }: { value: boolean; onChange: (value: boolean) => void; disabled?: boolean; compact?: boolean }) {
  if (!compact) return <SwitchRow label="휠체어 가능" {...props} />;
  const { value, onChange, disabled = false } = props;
  return <Pressable accessibilityRole="switch" accessibilityLabel="휠체어 가능" accessibilityHint="켜면 계단 없는 길만 보여 줍니다" accessibilityState={{ checked: value, disabled }}
    disabled={disabled} onPress={() => onChange(!value)} hitSlop={4} style={({ pressed }) => [c.wcCompact, (pressed || disabled) && { opacity: 0.6 }]}>
    <Text style={c.wcCompactText}>휠체어 가능</Text>
    <View style={[c.wcTrack, value && c.wcTrackOn]}><View style={[c.wcKnob, value && c.wcKnobOn]} /></View>
  </Pressable>;
}
// SwitchRow는 내정보 › 접근성에서도 쓰므로 ui/kit.tsx로 옮겼다. 기존 import 경로를 위해 다시 내보낸다.
export { SwitchRow } from '../../ui/kit.tsx';

/** 카드 폭 = 시트 폭의 0.4(첫 화면에 약 2.5장). */
export const ROUTE_CARD_WIDTH_RATIO = 0.4;
export const ROUTE_SINGLE_TEXT = '현재는 한 가지 경로만 제공합니다';
export const ROUTE_WHEELCHAIR_NONE_TEXT = '휠체어 경로를 찾지 못했습니다';
export const ROUTE_WHEELCHAIR_ONE_TEXT = '휠체어 경로';
const cardMinutes = (sec: number) => (sec === 0 ? 0 : Math.max(1, Math.ceil(sec / 60)));
/**
 * 경로 후보 카드 한 줄(가로 스크롤): 이름 · 큰 숫자 분 · 거리 · 차이 한 줄. 고른 카드는 primary 테두리.
 * `selectedId`가 null이면(세부 선택에서 이동 방식을 고른 동안) 어느 카드도 고른 상태가 아니다.
 */
export function RouteOptionCards({ options, selectedId, onSelect, sheetWidth }: {
  options: readonly RouteOptionView[]; selectedId: WeightSetId | null; onSelect: (id: WeightSetId) => void; sheetWidth?: number;
}) {
  const { width } = useWindowDimensions();
  const cardWidth = Math.round((sheetWidth ?? width) * ROUTE_CARD_WIDTH_RATIO);
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel="경로 후보" style={c.optionScroll} contentContainerStyle={c.optionRow}>
    {options.map((option) => {
      const on = option.id === selectedId;
      const min = cardMinutes(option.route.timeSec);
      const dist = Math.round(option.route.distanceM);
      return <Pressable key={option.id} accessibilityRole="button" accessibilityState={{ selected: on }}
        accessibilityLabel={`경로 후보 ${option.label}, ${min}분, ${dist}m, ${option.diffLine}${on ? ', 선택됨' : ''}`} onPress={() => onSelect(option.id)}
        style={({ pressed }) => [c.optionCard, { width: cardWidth }, on && c.optionCardOn, pressed && !on && { backgroundColor: t.color.sunken }]}>
        <Text numberOfLines={1} style={[c.optionName, on && { color: t.color.primary }]}>{option.label}</Text>
        <View style={c.optionTimeRow}><Text style={c.optionTime}>{min}</Text><Text style={c.optionUnit}>분</Text></View>
        <Text numberOfLines={1} style={c.optionDist}>{dist}m</Text>
        <Text numberOfLines={1} style={c.optionDiff}>{option.diffLine}</Text>
      </Pressable>;
    })}
  </ScrollView>;
}
/**
 * 「세부 선택」: 다섯 이동 방식(TRAVEL_MODES)을 접어 둔다(기본 접힘). 펼쳐서 하나를 누르면 그 이동 방식의 길이 선택된다.
 * 칩은 글자 길이만큼의 폭으로 줄을 바꿔 흐른다(고정 칸 그리드가 아니다). `value`가 null이면 고른 칩이 없다.
 */
export function ModeDetail({ value, onChange, initialOpen = false }: { value: TravelMode | null; onChange: (mode: TravelMode) => void; initialOpen?: boolean }) {
  const [open, setOpen] = useState(initialOpen);
  return <View style={c.modeGroup}>
    <Pressable accessibilityRole="button" accessibilityLabel="세부 선택" accessibilityState={{ expanded: open }} onPress={() => setOpen((v) => !v)} style={({ pressed }) => [c.textButton, pressed && { opacity: 0.5 }]}>
      <Text style={c.textButtonText}>{open ? '세부 선택 접기' : '세부 선택'}</Text>
    </Pressable>
    {open && <View style={c.modeWrap} accessibilityLabel="이동 방식">
      {TRAVEL_MODES.map((item) => {
        const on = value === item.value;
        return <Pressable key={item.value} accessibilityRole="button" accessibilityLabel={item.label} accessibilityState={{ selected: on }} onPress={() => onChange(item.value)} style={[c.mode, on && c.modeOn]}>
          <Text style={[c.modeText, on && c.modeTextOn]}>{item.label}</Text>
        </Pressable>;
      })}
    </View>}
  </View>;
}
/**
 * 경로 결과·계획 시트의 경로 고르기: 후보 카드(2개 이상) / 한 줄 안내(1개) / 휠체어 필터 결과 없음 한 줄, 그리고 접힌 「세부 선택」.
 * - `wheelchair`: 켜면 계단 없는 길 후보만 남긴다(visibleRouteOptions).
 * - `custom`: 세부 선택에서 이동 방식을 고른 상태면 그 방식(`mode`)이 선택이고 카드는 고른 것이 없다.
 * - 후보가 하나뿐이면(단일) 카드도 세부 선택도 없이 한 줄만 보인다.
 * - 휠체어를 켜서 남은 후보가 하나뿐이면 한 가지 경로 안내 대신 「휠체어 경로」 한 줄과 「해제」(`onWheelchairOff`)만 보인다.
 */
export function RouteChoices({ state, wheelchair, selectedId, custom, mode, onSelect, onMode, onWheelchairOff, sheetWidth }: {
  state: RouteOptionsState; wheelchair: boolean; selectedId: WeightSetId | null; custom: boolean; mode: TravelMode;
  onSelect: (id: WeightSetId) => void; onMode: (mode: TravelMode) => void; onWheelchairOff: () => void; sheetWidth?: number;
}) {
  const ok = state.status === 'ok';
  const visible = ok ? visibleRouteOptions(state.options, wheelchair) : [];
  const picked = custom ? null : pickedRouteOption(visible, selectedId);
  const single = ok && !custom && visible.length === 1;
  const wheelchairOne = ok && wheelchair && visible.length === 1;
  return <View style={c.choices}>
    {ok && wheelchair && visible.length === 0 && <StatusLine>{ROUTE_WHEELCHAIR_NONE_TEXT}</StatusLine>}
    {wheelchairOne && <StatusLine>{ROUTE_WHEELCHAIR_ONE_TEXT}</StatusLine>}
    {wheelchairOne && <TextButton title="해제" accessibilityLabel="휠체어 경로 해제" onPress={onWheelchairOff} />}
    {single && !wheelchairOne && <Text style={c.singleText}>{ROUTE_SINGLE_TEXT}</Text>}
    {visible.length >= 2 && <RouteOptionCards options={visible} selectedId={picked?.id ?? null} onSelect={onSelect} {...(sheetWidth === undefined ? {} : { sheetWidth })} />}
    {!single && !wheelchairOne && <ModeDetail value={custom ? mode : null} onChange={onMode} initialOpen={custom} />}
  </View>;
}
/** Quiet one-line status used inside sheets instead of large warning boxes. */
export function StatusLine({ children }: { children: ReactNode }) {
  return <View style={c.status}><View style={c.statusDot} /><Text style={c.statusText}>{children}</Text></View>;
}
export function TextButton({ title, onPress, disabled = false, accessibilityLabel }: { title: string; onPress: () => void; disabled?: boolean; accessibilityLabel?: string }) {
  return <Pressable accessibilityRole="button" {...(accessibilityLabel === undefined ? {} : { accessibilityLabel })} disabled={disabled} accessibilityState={{ disabled }} onPress={onPress} style={({ pressed }) => [c.textButton, (pressed || disabled) && { opacity: 0.5 }]}><Text style={c.textButtonText}>{title}</Text></Pressable>;
}
export function Stat({ value, label }: { value: string; label: string }) {
  return <View style={c.stat}><Text style={c.statValue}>{value}</Text><Text style={c.statLabel}>{label}</Text></View>;
}

/* ---------- Place search ---------- */
export type SearchTarget = 'from' | 'to' | 'place' | 'restroom';
/**
 * The sheet has no title row: the drag handle expands/collapses it and ← sits beside the field. Only the restroom finder keeps
 * a one-line caption, because there the field picks the start of the walk, not the place being looked for.
 */
const SEARCH_CAPTION: Partial<Record<SearchTarget, string>> = { restroom: '화장실 찾기 · 출발 위치' };
/** Extra height of the compact (floor chips only) search sheet per optional row: quick chips, restroom gender, caption. */
const SEARCH_QUICK_ROW = 44, SEARCH_RESTROOM_ROWS = 72, SEARCH_CAPTION_ROW = 26;
/** Screen readers still hear what the field is for (the visible title row is gone). */
const SEARCH_HINT: Record<SearchTarget, string> = { place: '장소 검색', from: '출발지 검색', to: '목적지 검색', restroom: '화장실 찾기 출발 위치 검색' };
/**
 * Half-screen search sheet: the map stays visible above it. With a query: a flat filtered list. Without one: a drill-down
 * list (building → floor → facilities such as restrooms, classrooms and entrances). Drag the handle between the default
 * (about half) and expanded heights; dragging it all the way down, ← and the hardware back key end the search. For screen
 * readers the handle is an adjustable control (increment: expand, decrement: shrink, then close).
 * Opening a building in the list calls `onBuilding` so the map can move there while the sheet stays open.
 */
export function PlaceSearch({ target, query, onQuery, results: allResults, places: allPlaces, buildings, detail, emptyMessage, demoNotice, maxWidth, padding, onClose, onChoose, onCurrent, onMapPick, busy, restroomGender = 'any', onRestroomGender, favoritePlaces = [], favoriteIds, areaHeight = 720, onBuilding, onFloor, path: controlledPath, onPath: onControlledPath }: {
  target: SearchTarget | null; query: string; onQuery: (value: string) => void; results: readonly CampusPlace[]; detail: (place: CampusPlace) => string;
  places: readonly CampusPlace[]; buildings: readonly CampusBuilding[];
  emptyMessage: string; demoNotice: boolean; maxWidth: number; padding: number; busy: boolean;
  onClose: () => void; onChoose: (place: CampusPlace) => void; onCurrent: (() => void) | null; onMapPick: () => void;
  /** 화장실 찾기(target 'restroom')의 전체/남자/여자. 그 목록의 화장실만 거른다(출발·도착 검색은 줄이지 않는다). */
  restroomGender?: RestroomWanted; onRestroomGender?: (value: RestroomWanted) => void;
  favoritePlaces?: readonly CampusPlace[]; favoriteIds?: ReadonlySet<string> | undefined;
  /** 지도 화면(탭 바 제외) 높이. 시트 높이의 기준. */
  areaHeight?: number;
  /** 건물·층 목록에서 건물을 열었을 때(지도를 그 건물로 옮긴다). */
  onBuilding?: (buildingId: string) => void;
  /** 건물·층 목록에서 층을 골랐을 때(지도가 그 층의 복도·지점을 보인다). 층 목록·건물 목록으로 돌아가면 null. */
  onFloor?: (buildingId: string | null, level: number | null) => void;
  /** 건물·층 목록 위치를 부모가 들고 있을 때(돌아올 때 같은 위치를 다시 연다). 없으면 시트가 스스로 들고, 검색 대상이 바뀌면 처음으로. */
  path?: TreePath; onPath?: (path: TreePath) => void;
}) {
  const word = target === 'to' ? '도착' : '출발';
  const [innerPath, setInnerPath] = useState<TreePath>(TREE_ROOT);
  const controlled = controlledPath !== undefined;
  const path = controlledPath ?? innerPath;
  const setPath = (next: TreePath) => { if (controlled) onControlledPath?.(next); else setInnerPath(next); };
  useEffect(() => { if (!controlled) setInnerPath(TREE_ROOT); }, [target, controlled]);
  const browsing = query.trim() === '';
  const gendered = target === 'restroom' && restroomGender !== 'any';
  const places = useMemo(() => (gendered ? restroomCandidates(allPlaces, restroomGender) : allPlaces), [gendered, allPlaces, restroomGender]);
  const results = useMemo(() => (gendered ? restroomCandidates(allResults, restroomGender) : allResults), [gendered, allResults, restroomGender]);
  // 건물만 고른 상태(층 칩 한 줄)에서는 시트를 낮춰 지도를 넓게 보인다. 층을 고르면 시설 목록이 들어갈 기본 높이로.
  const showFavorites = browsing && path.building === null && target !== 'restroom' && favoritePlaces.length > 0;
  const compact = browsing && path.building !== null && path.building !== OUTDOOR_GROUP && path.level === null;
  const extra = (target !== null && target !== 'place' ? SEARCH_QUICK_ROW : 0) + (target === 'restroom' ? SEARCH_RESTROOM_ROWS : 0) + (target && SEARCH_CAPTION[target] ? SEARCH_CAPTION_ROW : 0);
  const heights = useMemo(() => searchSheetHeights(areaHeight, compact ? extra : null), [areaHeight, compact, extra]);
  const [snap, setSnap] = useState<SheetSnap>('default');
  const height = useRef(new Animated.Value(heights.default)).current;
  const reduced = useReducedMotion();
  const state = useRef({ snap, heights, onClose, reduced });
  state.current = { snap, heights, onClose, reduced };
  const go = (next: SheetSnap) => {
    if (next === 'collapsed') { state.current.onClose(); return; }
    setSnap(next);
    sheetTo(height, state.current.heights[next], state.current.reduced).start();
  };
  // A new search always opens at the default height; window or keyboard changes keep the current state.
  useEffect(() => { if (target !== null) { setSnap('default'); height.setValue(state.current.heights.default); } }, [target, height]);
  useEffect(() => {
    sheetTo(height, heights[state.current.snap], state.current.reduced).start();
  }, [heights, height]);
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dy) > 4,
    onPanResponderMove: (_e, g) => height.setValue(dragHeight(state.current.snap, g.dy, state.current.heights)),
    onPanResponderRelease: (_e, g) => {
      const tap = Math.abs(g.dy) < SHEET_TAP_SLOP && Math.abs(g.dx) < SHEET_TAP_SLOP;
      go(tap ? state.current.snap : releaseSnap(state.current.snap, g.dy, g.vy, state.current.heights));
    },
    onPanResponderTerminate: () => go(state.current.snap),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), []);
  const openPath = (next: TreePath) => {
    setPath(next);
    // 건물을 처음 열면 지도를 그 건물로, 층 기본 보기는 compact 시트. 층을 고르면 지도가 그 층을 보인다.
    if (next.building !== null && next.building !== OUTDOOR_GROUP && next.building !== path.building) onBuilding?.(next.building);
    const indoor = next.building !== null && next.building !== OUTDOOR_GROUP && next.level !== null && next.level !== UNKNOWN_LEVEL;
    if (indoor) {
      // 층을 고르면 시트를 기본 높이로 돌린다(목록을 보이게).
      if (state.current.snap !== 'default') setSnap('default');
      onFloor?.(next.building, next.level);
    } else if (path.level !== null && path.level !== UNKNOWN_LEVEL && path.building !== OUTDOOR_GROUP) onFloor?.(null, null);
  };
  if (target === null) return null;
  return <Animated.View accessibilityLabel="장소 검색 시트" style={[c.sheet, { height }]}>
    <View style={c.searchHandleRow} {...pan.panHandlers}>
      <View accessible accessibilityRole="adjustable" accessibilityLabel={`검색 시트 ${snap === 'expanded' ? '펼침' : '기본'}`}
        accessibilityActions={[{ name: 'increment', label: '검색 크게 펼치기' }, { name: 'decrement', label: snap === 'expanded' ? '검색 시트 줄이기' : '검색 접기' }]}
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === 'increment') go('expanded');
          else if (event.nativeEvent.actionName === 'decrement') go(snap === 'expanded' ? 'default' : 'collapsed');
        }} style={c.searchHandleHit}><View style={c.handle} /></View>
    </View>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, width: '100%', maxWidth, alignSelf: 'center', paddingHorizontal: padding, gap: 8 }}>
      {SEARCH_CAPTION[target] && <Text accessibilityRole="header" numberOfLines={1} style={c.searchCaption}>{SEARCH_CAPTION[target]}</Text>}
      <View style={c.searchHeader}>
        <Pressable accessibilityRole="button" accessibilityLabel="검색 닫기" hitSlop={4} onPress={onClose} style={c.searchBack}><BackIcon /></Pressable>
        <View style={c.searchField}>
          <SearchIcon color={t.color.faint} />
          <TextInput value={query} onChangeText={onQuery} placeholder={tr(SEARCH_PLACEHOLDER)} placeholderTextColor={t.color.muted} accessibilityLabel="장소 검색어" accessibilityHint={SEARCH_HINT[target]} style={c.searchInput} autoCorrect={false} returnKeyType="search" />
          {query.length > 0 && <Pressable accessibilityRole="button" accessibilityLabel="검색어 지우기" hitSlop={11} onPress={() => onQuery('')} style={c.clear}><CloseIcon color="white" /></Pressable>}
        </View>
      </View>
      {target !== 'place' && <View style={c.quickRow}>
        {onCurrent && <Pressable accessibilityRole="button" accessibilityLabel={`현재 위치를 ${word}지로`} hitSlop={QUICK_SLOP} disabled={busy} onPress={onCurrent} style={({ pressed }) => [c.quick, pressed && { backgroundColor: t.color.soft }]}>
          {busy ? <ActivityIndicator color={t.color.primary} /> : <LocateIcon color={t.color.primary} />}<Text style={c.quickText}>{busy ? '확인 중…' : '현재 위치'}</Text>
        </Pressable>}
        <Pressable accessibilityRole="button" accessibilityLabel={`지도에서 ${word} 선택`} hitSlop={QUICK_SLOP} onPress={onMapPick} style={({ pressed }) => [c.quick, pressed && { backgroundColor: t.color.soft }]}>
          <View style={c.pinGlyph}><View style={c.pinGlyphDot} /></View><Text style={c.quickText}>지도에서 선택</Text>
        </Pressable>
      </View>}
      {target === 'restroom' && <View style={{ gap: 6 }}>
        <Text style={c.genderCaption}>찾을 화장실</Text>
        <GenderChips value={restroomGender} onChange={(value) => onRestroomGender?.(value)} />
      </View>}
      {demoNotice && <Notice>가상 시험 데이터입니다. 실제 장소가 아닙니다.</Notice>}
      {!browsing && places.length > 0 && <TextButton title="건물·층으로 찾아보기" onPress={() => onQuery('')} />}
      <View style={{ flex: 1, minHeight: 0 }}>
        {browsing && places.length > 0
          ? <PlaceTree places={places} buildings={buildings} path={path} onPath={openPath} onChoose={onChoose} detail={detail}
              favorites={showFavorites ? favoritePlaces : []} favoriteIds={favoriteIds} />
          : <FlatList data={results} keyboardShouldPersistTaps="handled" keyExtractor={(item) => item.id} ListEmptyComponent={<View style={{ gap: 10 }}>
            <Empty message={emptyMessage} />
            {/* 결과가 없을 때 막다른 길로 두지 않는다: 건물·층 목록과 지도 직접 선택으로 바로 우회한다. */}
            <Button compact secondary title="건물·층에서 고르기" onPress={() => { onQuery(''); setPath(TREE_ROOT); }} />
            {target !== 'place' && <Button compact tone="ghost" title="지도에서 직접 고르기" onPress={onMapPick} />}
          </View>}
            renderItem={({ item }) => <PlaceRow place={item} detail={detail(item)} saved={favoriteIds?.has(item.id)} onPress={() => onChoose(item)} />} />}
      </View>
    </KeyboardAvoidingView>
  </Animated.View>;
}
/** 전체 / 남자 / 여자 (화장실 찾기). */
export function GenderChips({ value, onChange }: { value: RestroomWanted; onChange: (value: RestroomWanted) => void }) {
  return <View accessibilityRole="radiogroup" accessibilityLabel="화장실 성별" style={c.segment}>{RESTROOM_WANTED.map((item) => {
    const on = item.value === value;
    return <Pressable key={item.value} accessibilityRole="radio" accessibilityLabel={`${item.label} 화장실`} accessibilityState={{ selected: on, checked: on }} onPress={() => onChange(item.value)} style={[c.segmentItem, { flex: 1 }, on && c.segmentOn]}>
      <Text style={[c.segmentText, on && c.segmentTextOn]}>{item.label}</Text>
    </Pressable>;
  })}</View>;
}
function PlaceRow({ place, detail, saved, onPress }: { place: CampusPlace; detail: string; saved?: boolean | undefined; onPress: () => void }) {
  // 화장실은 성별 라벨을 함께 보인다(같은 건물의 남/여 화장실이 같은 이름일 수 있다).
  const line = place.nodeType === 'restroom' ? `${genderLabel(place)} · ${detail}` : detail;
  return <Pressable accessibilityRole="button" accessibilityLabel={`${place.name}, ${line}${saved ? ', 즐겨찾기에 저장됨' : ''}`} onPress={onPress} style={({ pressed }) => [c.result, pressed && { backgroundColor: t.color.sunken }]}>
    {saved ? <Text style={c.savedStar}>★</Text> : <View style={c.resultPin}><View style={c.resultPinDot} /></View>}
    <View style={{ flex: 1, gap: 2 }}><Text style={c.resultName}>{place.name}</Text><Text style={c.resultDetail}>{line}</Text></View>
  </Pressable>;
}
function TreeRow({ title, detail, onPress, label }: { title: string; detail: string; onPress: () => void; label?: string }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label ?? `${title}, ${detail}`} onPress={onPress} style={({ pressed }) => [c.result, pressed && { backgroundColor: t.color.sunken }]}>
    <View style={{ flex: 1, gap: 2 }}><Text style={c.resultName}>{title}</Text><Text style={c.resultDetail}>{detail}</Text></View>
    <Text style={c.treeArrow}>›</Text>
  </Pressable>;
}
/** Building → floor → facilities drill-down. */
export function PlaceTree({ places, buildings, path, onPath, onChoose, detail, favorites = [], favoriteIds }: {
  places: readonly CampusPlace[]; buildings: readonly CampusBuilding[]; path: TreePath; onPath: (path: TreePath) => void;
  onChoose: (place: CampusPlace) => void; detail: (place: CampusPlace) => string;
  favorites?: readonly CampusPlace[]; favoriteIds?: ReadonlySet<string> | undefined;
}) {
  const outdoor = path.building === OUTDOOR_GROUP;
  const building = outdoor ? { name: '야외 장소' } : buildings.find((b) => b.id === path.building);
  const levels = useMemo(() => (path.building !== null && !outdoor ? levelGroups(places, path.building) : []), [places, path.building, outdoor]);
  const showFacilities = path.building !== null && (outdoor || path.level !== null);
  // A building shows its floors as one sideways line of chips under its name; picking one lists that floor's facilities below.
  const name = building?.name ?? '';
  const chip = (level: number) => (level === UNKNOWN_LEVEL ? '층 미확인' : levelChip(level));
  const spoken = (level: number) => {
    const group = levels.find((l) => l.level === level);
    return `${group?.label ?? floorText(level)}, 시설 ${group?.count ?? 0}곳`;
  };
  return <ScrollView accessibilityLabel={path.building === null ? '건물 목록' : undefined} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 24 }}>
    {path.building === null && favorites.length > 0 && <View>
      <Text accessibilityRole="header" style={c.treeSection}>즐겨찾기 장소</Text>
      {favorites.map((place) => <PlaceRow key={place.id} place={place} detail={detail(place)} saved onPress={() => onChoose(place)} />)}
    </View>}
    {path.building !== null && <View style={c.treeHeader}>
      <Pressable accessibilityRole="button" accessibilityLabel={outdoor ? '건물 목록으로' : '건물 목록으로 돌아가기'} onPress={() => onPath(TREE_ROOT)} style={c.iconButton}><BackIcon color={t.color.muted} /></Pressable>
      <Text accessibilityRole="header" numberOfLines={1} style={c.treeTitle}>{name}</Text>
      {!outdoor && path.level === null && <Text style={c.treeHint}>층을 골라 주세요</Text>}
    </View>}
    {path.building !== null && !outdoor && <FloorChips name={name} levels={levels.map((l) => l.level)} current={path.level} chip={chip} spoken={spoken}
      onLevel={(level) => onPath({ building: path.building, level })} />}
    {path.building === null && buildingGroups(places, buildings).map((g) => <TreeRow key={g.id} title={g.name} detail={g.id === OUTDOOR_GROUP ? `장소 ${g.count}곳` : `${g.levelCount}개 층 · 장소 ${g.count}곳`}
      onPress={() => onPath({ building: g.id, level: null })} />)}
    {showFacilities && facilityGroups(places, path.building!, path.level).map((group) => <View key={group.kind}>
      <Text style={c.treeSection}>{group.label} {group.places.length}</Text>
      {group.places.map((place) => <PlaceRow key={place.id} place={place} detail={detail(place)} saved={favoriteIds?.has(place.id)} onPress={() => onChoose(place)} />)}
    </View>)}
  </ScrollView>;
}

/** 켜진 RoundButton 바탕(3D 아이콘의 틈 판도 같은 색). */
const ROUND_ON_BG = t.color.soft;
const QUICK_SLOP = { top: 4, bottom: 4, left: 2, right: 2 };
const c = themedStyles((t) => ({
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 3.5, backgroundColor: 'white' },
  round: { width: 48, height: 48, borderRadius: 24, backgroundColor: t.color.surface, alignItems: 'center', justifyContent: 'center', ...floating },
  roundOn: { borderWidth: 2, borderColor: t.color.primary, backgroundColor: ROUND_ON_BG },
  stackIcon: { width: STACK_ICON_SIZE, height: STACK_ICON_SIZE },
  // 사진 토글: 22×22 아이콘(뒤 카드 왼쪽 위, 앞 카드 오른쪽 아래) + 48×48 버튼 오른쪽 위 장수 배지(꺼짐 muted / 켜짐 primary 바탕, 글자는 onSolid).
  photoIcon: { width: 22, height: 22 },
  photoBack: { position: 'absolute', left: 1, top: 2, width: 14, height: 12, borderRadius: 2.5, borderWidth: 1.8 },
  photoFront: { position: 'absolute', left: 6, top: 7, width: 15, height: 13, borderRadius: 2.5, borderWidth: 1.8, overflow: 'hidden' },
  photoSun: { position: 'absolute', right: 2, top: 1.5, width: 3, height: 3, borderRadius: 1.5 },
  photoHill: { position: 'absolute', left: 1, top: 6, width: 8, height: 8, transform: [{ rotate: '45deg' }] },
  photoToggle: { width: 48, height: 48 },
  photoBadge: { position: 'absolute', top: -4, right: -4, minWidth: 18, height: 18, paddingHorizontal: 4, borderRadius: 9, borderWidth: 1.5, borderColor: t.color.surface,
    backgroundColor: t.color.muted, alignItems: 'center', justifyContent: 'center' },
  photoBadgeOn: { backgroundColor: t.color.primary },
  photoBadgeText: { fontSize: 10, lineHeight: 12, fontWeight: '800', color: t.color.onSolid, fontVariant: ['tabular-nums'] },
  selectionPill: { gap: 12, paddingLeft: 14 },
  selectionMark: { width: 26, height: 26, borderRadius: 13, backgroundColor: t.color.soft, alignItems: 'center', justifyContent: 'center' },
  selectionMarkDot: { width: 10, height: 10, borderRadius: 5, borderWidth: 2.5, borderColor: t.color.primary, backgroundColor: t.color.surface },
  selectionName: { fontSize: t.type.body, fontWeight: '800', color: t.color.text },
  selectionDetail: { fontSize: t.type.micro, color: t.color.muted },
  // Sits inside the bottom card (MapScreen bottomCard), which already is the floating surface: no second card here.
  floorCard: { alignSelf: 'stretch', gap: t.space.sm + 2 },
  floorHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  floorBadge: { width: 36, height: 36, borderRadius: 18, backgroundColor: t.color.soft, alignItems: 'center', justifyContent: 'center' },
  floorTitle: { fontSize: t.type.heading, fontWeight: '800', color: t.color.text, letterSpacing: -0.2 },
  floorDetail: { fontSize: t.type.micro, color: t.color.muted },
  floorChipsScroll: { flexGrow: 0 },
  floorChips: { flexDirection: 'row', gap: t.space.sm, paddingVertical: 2, paddingRight: 8 },
  floorChip: { minWidth: 52, minHeight: 44, paddingHorizontal: 12, borderRadius: t.radii.button, borderWidth: 1, borderColor: t.color.border, alignItems: 'center', justifyContent: 'center', backgroundColor: t.color.surface },
  floorChipOn: { backgroundColor: t.color.primary, borderColor: t.color.primary },
  floorChipText: { fontSize: 14, fontWeight: '800', color: t.color.text }, floorChipTextOn: { color: t.color.surface },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchRowStack: { flexDirection: 'column', alignItems: 'stretch' },
  searchPillStack: { flex: 0 },
  searchPill: { flex: 1, minWidth: 0, minHeight: 52, borderRadius: 26, backgroundColor: t.color.surface, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 18, ...floating },
  searchText: { flex: 1, fontSize: t.type.body, color: t.color.muted, fontWeight: '500' },
  pillText: { fontSize: 14, color: t.color.text, fontWeight: '700' },
  routeButton: { minHeight: 52, minWidth: 84, borderRadius: 26, paddingHorizontal: t.space.md, backgroundColor: t.color.primary, alignItems: 'center', justifyContent: 'center', ...floating },
  routeButtonText: { color: t.color.onPrimary, fontSize: 14, fontWeight: '800' },
  endpointCard: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: t.color.surface, borderRadius: 20, paddingHorizontal: 6, paddingVertical: 6, borderWidth: 1, borderColor: t.color.border, ...floating },
  iconButton: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  endpointRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 8 },
  endpointDivider: { borderBottomWidth: 1, borderColor: t.color.divider },
  endpointCopy: { flex: 1, minWidth: 0, gap: 2, paddingVertical: t.space.xs },
  endpointLabel: { fontSize: t.type.micro, fontWeight: '700', color: t.color.muted },
  endpointText: { fontSize: t.type.body, fontWeight: '700', color: t.color.text },
  endpointPlaceholder: { color: t.color.muted, fontWeight: '500' },
  sheet: { flexShrink: 0, marginTop: -18, overflow: 'hidden', borderTopLeftRadius: t.radii.sheet, borderTopRightRadius: t.radii.sheet, backgroundColor: t.color.surface, ...floating, shadowOffset: { width: 0, height: -3 } },
  handleRow: { minHeight: 44, flexDirection: 'row', alignItems: 'stretch', paddingHorizontal: t.space.sm },
  handleHit: { flex: 1, minWidth: 0, justifyContent: 'center', alignItems: 'center' },
  // The search sheet's handle sits tighter: the list below gets the room.
  searchHandleRow: { minHeight: 20, justifyContent: 'center' },
  searchHandleHit: { alignSelf: 'center', paddingVertical: 8, paddingHorizontal: 48 },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: t.color.borderStrong },
  sheetTools: { flexDirection: 'row', alignItems: 'center', gap: t.space.xs },
  sheetTool: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  peek: { paddingHorizontal: 20, paddingBottom: 10, minHeight: 32, justifyContent: 'center' },
  quickChip: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 40, paddingLeft: 6, paddingRight: 14, borderRadius: 20, backgroundColor: t.color.surface, ...floating },
  quickChipText: { fontSize: 14, fontWeight: '800', color: t.color.text },
  wcBadge: { width: 28, height: 28, borderRadius: 14, backgroundColor: t.color.primary, alignItems: 'center', justifyContent: 'center' },
  wcText: { color: 'white', fontSize: 10, fontWeight: '900', letterSpacing: -0.3 },
  mapChipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  festivalChipOn: { backgroundColor: t.color.sage },
  festivalBadge: { width: 28, height: 28, borderRadius: 14, backgroundColor: t.color.sageSoft, alignItems: 'center', justifyContent: 'center' },
  festivalBadgeOn: { backgroundColor: t.color.surface },
  // 탭바 `축제` 아이콘(폭죽)을 한 가지 색으로 칠해 쓴다. 글리프의 무게 중심이 왼쪽 아래로 쏠려 있어(96px 원본에서
  // 중심 대비 x −4.7, y +5.4) 오른쪽 위로 살짝 옮겨 원 안에서 광학적으로 가운데에 오게 한다.
  festivalGlyph: { width: 20, height: 20, transform: [{ translateX: 0.8 }, { translateY: -0.8 }] },
  treeHeader: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44 },
  treeTitle: { fontSize: 15, fontWeight: '800', color: t.color.muted, flexShrink: 1 },
  treeHint: { marginLeft: 'auto', fontSize: 12, fontWeight: '700', color: t.color.faint },
  treeArrow: { fontSize: 22, color: t.color.faint, fontWeight: '600' },
  treeSection: { marginTop: 14, marginBottom: 2, fontSize: 13, fontWeight: '800', color: t.color.primary },
  sheetContent: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 16, gap: 14 },
  sheetFooter: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 12, borderTopWidth: 1, borderColor: t.color.divider, gap: 8 },
  savedStar: { color: t.tone.amber.fg, fontSize: t.type.heading, width: 32, textAlign: 'center' },
  choices: { gap: t.space.sm },
  // 작은 휠체어 스위치(경로 결과 시트): 바탕 없는 한 줄, 트랙 36×20 · 손잡이 16.
  wcCompact: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 36 },
  wcCompactText: { fontSize: 13, fontWeight: '700', color: t.color.muted },
  wcTrack: { width: 36, height: 20, borderRadius: 10, padding: 2, backgroundColor: t.color.control, justifyContent: 'center' },
  wcTrackOn: { backgroundColor: t.color.primary },
  wcKnob: { width: 16, height: 16, borderRadius: 8, backgroundColor: t.color.onSolid },
  wcKnobOn: { alignSelf: 'flex-end' },
  singleText: { fontSize: t.type.small, fontWeight: '700', color: t.color.muted },
  optionScroll: { flexGrow: 0 },
  optionRow: { flexDirection: 'row', gap: t.space.sm, paddingVertical: 2, paddingRight: 8 },
  optionCard: { minHeight: 44, gap: 2, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: t.color.border, backgroundColor: t.color.surface },
  optionCardOn: { borderWidth: 2, borderColor: t.color.primary },
  optionName: { fontSize: 13, fontWeight: '800', color: t.color.text },
  optionTimeRow: { flexDirection: 'row', alignItems: 'baseline', gap: 2 },
  optionTime: { fontSize: 26, fontWeight: '900', color: t.color.text, letterSpacing: -0.5 },
  optionUnit: { fontSize: 14, fontWeight: '800', color: t.color.text },
  optionDist: { fontSize: t.type.micro, fontWeight: '700', color: t.color.muted },
  optionDiff: { fontSize: t.type.micro, color: t.color.muted },
  modeGroup: { gap: t.space.xs },
  // 칩은 글자 길이만큼의 폭으로 줄을 바꿔 흐른다(고정 칸 그리드 없음).
  modeWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.xs },
  mode: { minHeight: 44, justifyContent: 'center', alignItems: 'center', paddingVertical: t.space.sm, paddingHorizontal: t.space.md, borderRadius: 12, backgroundColor: t.color.sunken },
  modeOn: { backgroundColor: t.color.primary },
  modeText: { fontSize: t.type.small, lineHeight: Math.round(t.type.small * 1.35), textAlign: 'center', fontWeight: '600', color: t.color.text }, modeTextOn: { color: t.color.onPrimary },
  genderCaption: { fontSize: 13, fontWeight: '800', color: t.color.muted },
  segment: { flexDirection: 'row', backgroundColor: t.color.field, borderRadius: 12, padding: 3 },
  segmentItem: { minHeight: 38, minWidth: 54, paddingHorizontal: 12, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segmentOn: { backgroundColor: t.color.surface, shadowColor: t.color.shadow, shadowOpacity: 0.1, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  segmentText: { fontSize: 13, fontWeight: '600', color: t.color.muted }, segmentTextOn: { color: t.color.text, fontWeight: '800' },
  status: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  statusDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: t.color.warningStrong, marginTop: 7 },
  statusText: { flex: 1, fontSize: t.type.small, lineHeight: 19, color: t.color.muted },
  textButton: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', paddingHorizontal: 2 },
  textButtonText: { fontSize: 14, fontWeight: '700', color: t.color.primary },
  stat: { gap: 2 }, statValue: { fontSize: 15, fontWeight: '800', color: t.color.text }, statLabel: { fontSize: t.type.micro, color: t.color.muted },
  searchHeader: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  searchBack: { width: 40, height: 44, marginLeft: -8, alignItems: 'center', justifyContent: 'center' },
  searchCaption: { fontSize: 13, fontWeight: '800', color: t.color.muted },
  searchField: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, borderRadius: 12, backgroundColor: t.color.field, paddingHorizontal: 12 },
  searchInput: { flex: 1, minWidth: 0, minHeight: 40, paddingVertical: 0, fontSize: 16, color: t.color.text },
  clear: { width: 22, height: 22, borderRadius: 11, backgroundColor: t.color.control, alignItems: 'center', justifyContent: 'center', transform: [{ scale: 0.8 }] },
  quickRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  // Compact chips (36pt high); QUICK_SLOP keeps the touch target at 44pt.
  quick: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 12, borderRadius: 18, borderWidth: 1, borderColor: t.color.border },
  quickText: { fontSize: 13, fontWeight: '700', color: t.color.text },
  pinGlyph: { width: 16, height: 16, borderRadius: 8, borderBottomRightRadius: 2, backgroundColor: t.color.end, transform: [{ rotate: '45deg' }], alignItems: 'center', justifyContent: 'center' },
  pinGlyphDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: 'white' },
  result: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, paddingHorizontal: 4, borderBottomWidth: 1, borderColor: t.color.divider },
  resultPin: { width: 34, height: 34, borderRadius: 17, backgroundColor: t.color.sunken, alignItems: 'center', justifyContent: 'center' },
  resultPinDot: { width: 10, height: 10, borderRadius: 5, borderWidth: 2.5, borderColor: t.color.faint },
  resultName: { fontSize: 16, fontWeight: '700', color: t.color.text },
  resultDetail: { fontSize: 13, color: t.color.muted },
}));

import { memo, useCallback, useRef } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { FESTIVAL_ICON_OFF } from './festivalIcon.ts';
import { TABS, type Tab } from '../state/model.ts';
import { themedStyles } from './themedStyles.ts';
import { theme as t } from './theme.ts';
import { tr } from '../i18n/strings.ts';
import { screenLayout } from './layout.ts';
const SHORT_LABELS: Record<Tab, string> = { '지도·길찾기': '지도', '논술': '논술', '축제': '축제', '학교행사': '행사', '내정보': '내정보' };
// TABS(state/model.ts) 순서(논술·축제·지도·길찾기·학교행사·내정보)와 같은 순서로 맞춘다.
const ICONS = [
  { on: require('../../assets/tabs/essay_active.png'), off: require('../../assets/tabs/essay_inactive.png') },
  { on: require('../../assets/tabs/festival_active.png'), off: FESTIVAL_ICON_OFF },
  { on: require('../../assets/tabs/map_active.png'), off: require('../../assets/tabs/map_inactive.png') },
  { on: require('../../assets/tabs/events_active.png'), off: require('../../assets/tabs/events_inactive.png') },
  { on: require('../../assets/tabs/me_active.png'), off: require('../../assets/tabs/me_inactive.png') },
] as const;
/**
 * Bottom tabs: a flat white bar across the full width with a 1px top line (the 헤이영 캠퍼스 app's pattern). No floating
 * pill, shadow or capsule behind the selected tab — only the selected icon and label turn primary. It stays in the layout
 * flow (never absolutely positioned), so map sheets and buttons end above it. Memoised with stable buttons: a press
 * re-renders only the two buttons whose state changes. The app renders the tab bar with the new tab first and the screens
 * after it (see App.tsx), so the change shows at once.
 */
export const TabBar = memo(function TabBar({ tab, onChange }: { tab: Tab; onChange: (tab: Tab) => void }) {
  const window = useWindowDimensions();
  const layout = screenLayout(window.width, window.height, window.fontScale);
  const current = useRef(tab);
  current.current = tab;
  const press = useCallback((name: Tab) => { if (name !== current.current || name === '지도·길찾기') onChange(name); }, [onChange]);
  return <View style={s.frame}><View accessibilityRole="tablist" style={[s.tabs, { maxWidth: Math.min(layout.maxContentWidth, 560) }]}>{TABS.map((name, index) => (
    <TabButton key={name} name={name} index={index} on={tab === name} onPress={press} />
  ))}</View></View>;
});
const TabButton = memo(function TabButton({ name, index, on, onPress }: { name: Tab; index: number; on: boolean; onPress: (name: Tab) => void }) {
  return <Pressable accessibilityRole="tab" accessibilityLabel={name} accessibilityState={{ selected: on }} onPress={() => onPress(name)}
    style={({ pressed }) => [s.tab, pressed && s.pressed]}>
    {/* 아이콘(PNG)은 글자와 같은 색으로 칠한다 — 다크 모드에서도 꺼진 탭 아이콘이 바탕에 묻히지 않는다. */}
    <Image accessible={false} source={on ? ICONS[index]!.on : ICONS[index]!.off} tintColor={on ? t.color.primary : t.color.muted} style={[s.icon, index === 2 && s.mapIcon]} contentFit="contain" />
    <Text numberOfLines={1} style={[s.label, on && s.active]}>{tr(SHORT_LABELS[name])}</Text>
  </Pressable>;
});
const s = themedStyles((t) => ({
  frame: { backgroundColor: t.color.surface, borderTopWidth: 1, borderTopColor: t.color.border, paddingTop: 4, paddingBottom: 4, flexShrink: 0 },
  tabs: { flexDirection: 'row', width: '100%', alignSelf: 'center' },
  tab: { flex: 1, minWidth: 44, minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 3, paddingHorizontal: 4 },
  pressed: { backgroundColor: t.color.sunken },
  icon: { width: 24, height: 24 },
  mapIcon: { width: 24, height: 24 },
  label: { color: t.color.muted, fontSize: 11, fontWeight: '500', textAlign: 'center', maxWidth: '100%', flexShrink: 1 },
  active: { color: t.color.primary, fontWeight: '700' },
}));

import { memo, useCallback, useRef } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { FESTIVAL_ICON_OFF } from './festivalIcon.ts';
import { TABS, type Tab } from '../state/model.ts';
import { theme as t } from './theme.ts';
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
 * Bottom tabs. Memoised with stable buttons: a press re-renders only the two buttons whose highlight changes. The app
 * renders the tab bar with the new tab first and the screens after it (see App.tsx), so the highlight shows at once.
 */
export const TabBar = memo(function TabBar({ tab, onChange }: { tab: Tab; onChange: (tab: Tab) => void }) {
  const window = useWindowDimensions();
  const layout = screenLayout(window.width, window.height, window.fontScale);
  const current = useRef(tab);
  current.current = tab;
  const press = useCallback((name: Tab) => { if (name !== current.current || name === '지도·길찾기') onChange(name); }, [onChange]);
  return <View style={s.frame}><View accessibilityRole="tablist" style={[s.tabs, { maxWidth: layout.maxContentWidth }]}>{TABS.map((name, index) => (
    <TabButton key={name} name={name} index={index} on={tab === name} short={layout.shortTabLabels} minHeight={layout.tabMinHeight} onPress={press} />
  ))}</View></View>;
});
const TabButton = memo(function TabButton({ name, index, on, short, minHeight, onPress }: { name: Tab; index: number; on: boolean; short: boolean; minHeight: number; onPress: (name: Tab) => void }) {
  return <Pressable accessibilityRole="tab" accessibilityLabel={name} accessibilityState={{ selected: on }} onPress={() => onPress(name)}
    style={[s.tab, { minHeight }]}>
    <View style={[s.iconWrap, on && s.iconOn]}><Image accessible={false} source={on ? ICONS[index]!.on : ICONS[index]!.off} style={[s.icon, index === 2 && s.mapIcon]} contentFit="contain" /></View>
    <Text numberOfLines={1} style={[s.label, on && s.active]}>{short ? SHORT_LABELS[name] : name}</Text>
  </Pressable>;
});
const s = StyleSheet.create({
  frame: { backgroundColor: t.color.surface, borderTopWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(20, 42, 68, 0.14)', flexShrink: 0 },
  tabs: { flexDirection: 'row', width: '100%', alignSelf: 'center' },
  tab: { flex: 1, minWidth: 44, alignItems: 'center', justifyContent: 'center', gap: 3, paddingHorizontal: 4, paddingTop: 8, paddingBottom: 6 },
  iconWrap: { width: 56, height: 32, alignItems: 'center', justifyContent: 'center', borderRadius: t.radii.pill },
  icon: { width: 25, height: 25 },
  mapIcon: { width: 27, height: 27 },
  iconOn: { backgroundColor: t.color.soft },
  label: { color: t.color.muted, fontSize: 11, lineHeight: 14, fontWeight: '600', textAlign: 'center', maxWidth: '100%' },
  active: { color: t.color.primary, fontWeight: '800' },
});

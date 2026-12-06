import { memo, useCallback, useRef } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { FESTIVAL_ICON_OFF } from './festivalIcon.ts';
import { TABS, type Tab } from '../state/model.ts';
import { floating, theme as t } from './theme.ts';
import { themedStyles } from './themedStyles.ts';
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
/** Extra height of the floating pill bar over `layout.tabMinHeight` (frame top 6 + bottom 8 + border slack); MapScreen subtracts it. */
export const TAB_BAR_EXTRA = 16;
/**
 * Bottom tabs: a floating pill bar inset from the screen edges, with a capsule highlight behind the selected tab. It stays
 * in the layout flow (never absolutely positioned), so map sheets and buttons end above it. Memoised with stable buttons:
 * a press re-renders only the two buttons whose highlight changes. The app renders the tab bar with the new tab first and
 * the screens after it (see App.tsx), so the highlight shows at once.
 */
export const TabBar = memo(function TabBar({ tab, onChange }: { tab: Tab; onChange: (tab: Tab) => void }) {
  const window = useWindowDimensions();
  const layout = screenLayout(window.width, window.height, window.fontScale);
  const current = useRef(tab);
  current.current = tab;
  const press = useCallback((name: Tab) => { if (name !== current.current || name === '지도·길찾기') onChange(name); }, [onChange]);
  return <View style={[s.frame, { paddingHorizontal: layout.padding }]}><View accessibilityRole="tablist" style={[s.tabs, { maxWidth: Math.min(layout.maxContentWidth, 560) }]}>{TABS.map((name, index) => (
    <TabButton key={name} name={name} index={index} on={tab === name} short={layout.shortTabLabels} onPress={press} />
  ))}</View></View>;
});
const TabButton = memo(function TabButton({ name, index, on, short, onPress }: { name: Tab; index: number; on: boolean; short: boolean; onPress: (name: Tab) => void }) {
  return <Pressable accessibilityRole="tab" accessibilityLabel={name} accessibilityState={{ selected: on }} onPress={() => onPress(name)} style={s.tab}>
    <View style={[s.capsule, on && s.capsuleOn]}>
      <Image accessible={false} source={on ? ICONS[index]!.on : ICONS[index]!.off} style={[s.icon, index === 2 && s.mapIcon]} contentFit="contain" />
      <Text numberOfLines={1} style={[s.label, on && s.active]}>{short ? SHORT_LABELS[name] : name}</Text>
    </View>
  </Pressable>;
});
const s = themedStyles((t) => ({
  frame: { backgroundColor: t.color.bg, paddingTop: 6, paddingBottom: 8, flexShrink: 0 },
  tabs: {
    flexDirection: 'row', width: '100%', alignSelf: 'center', backgroundColor: t.color.surface, borderRadius: t.radii.pill,
    borderWidth: 1, borderColor: t.color.border, paddingHorizontal: 6, paddingVertical: 5, ...floating,
  },
  tab: { flex: 1, minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  capsule: { alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 10, paddingVertical: 6, borderRadius: t.radii.pill, minHeight: 44, maxWidth: '100%' },
  capsuleOn: { backgroundColor: t.color.soft },
  icon: { width: 22, height: 22 },
  mapIcon: { width: 24, height: 24 },
  label: { color: t.color.muted, fontSize: 11, fontWeight: '600', textAlign: 'center', maxWidth: '100%' },
  active: { color: t.color.primary, fontWeight: '800' },
}));

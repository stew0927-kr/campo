import { StatusBar } from 'expo-status-bar';
import { memo, useCallback, useDeferredValue, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, BackHandler, Easing } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { MapScreen } from './src/features/map/MapScreen.tsx';
import { deviceA11y } from './src/state/deviceA11y.ts';
import { deviceDefaultMode } from './src/state/deviceDefaultMode.ts';
import { deviceFavorites } from './src/state/deviceFavorites.ts';
import { AppStateProvider, useAppActions, useAppSelector } from './src/state/AppState.tsx';
import type { Tab } from './src/state/model.ts';
import { TabBar } from './src/ui/TabBar.tsx';
import { ScreenBoundary } from './src/ui/ScreenBoundary.tsx';
import { EventsScreen } from './src/features/events/EventsScreen.tsx';
import { MeScreen } from './src/features/me/MeScreen.tsx';
import { FestivalScreen } from './src/features/festival/FestivalScreen.tsx';
import { EssayScreen } from './src/features/essay/EssayScreen.tsx';
import { useAppContent } from './src/features/content/useAppContent.ts';
import { Loading } from './src/ui/kit.tsx';
import { BootSplash } from './src/ui/BootSplash.tsx';
import { modeFor, setLargeText, setThemeMode, theme, type ThemeMode } from './src/ui/theme.ts';
import { setLanguage } from './src/i18n/strings.ts';
import { SCREEN_MS, isReduceMotionSetting, motionMs, setReduceMotionSetting, useReducedMotion } from './src/ui/motion.ts';
// Memoised screens: a tab switch re-renders only the two screens whose `active` flips (their other props are stable).
const MapTab = memo(MapScreen);
const Essay = memo(EssayScreen);
const Festival = memo(FestivalScreen);
const Events = memo(EventsScreen);
const Me = memo(MeScreen);
const MAP_TAB: Tab = '지도·길찾기';
/**
 * Tabs other than the map are mounted on first visit and then stay mounted (keeping their state; hidden tabs are
 * display:none). `tab` is the deferred tab, so a first mount happens in the background render after the tab bar moved.
 */
function useVisited(tab: Tab): ReadonlySet<Tab> {
  const [visited, setVisited] = useState<ReadonlySet<Tab>>(() => new Set([MAP_TAB, tab]));
  // Derived state, updated during render (React re-renders this component at once, before committing).
  if (!visited.has(tab)) { const next = new Set([...visited, tab]); setVisited(next); return next; }
  return visited;
}
/**
 * A tab screen. Becoming active fades it in (opacity 0→1, SCREEN_MS; 0ms with 「동작 줄이기」). The app-start tab starts at
 * opacity 1 (no fade). Hidden panes stay mounted with display:none.
 */
const Pane = memo(function Pane({ active, children }: { active: boolean; children: ReactNode }) {
  const opacity = useRef(new Animated.Value(1)).current;
  const wasActive = useRef(active);
  const reduced = useReducedMotion();
  // Layout effect: opacity drops to 0 before the newly shown pane is painted, so it never flashes at full opacity.
  useLayoutEffect(() => {
    const activated = active && !wasActive.current;
    wasActive.current = active;
    if (!activated) return;
    const ms = motionMs(SCREEN_MS, reduced || isReduceMotionSetting());
    // setValue also stops a fade still running from an earlier activation.
    if (ms === 0) { opacity.setValue(1); return; }
    opacity.setValue(0);
    Animated.timing(opacity, { toValue: 1, duration: ms, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
  return <Animated.View style={[active ? PANE_ON : PANE_OFF, { opacity }]}><ScreenBoundary>{children}</ScreenBoundary></Animated.View>;
// A hidden pane does not re-render at all; it catches up with the latest props when it becomes active again.
}, (prev, next) => prev.active === next.active && (!next.active || prev.children === next.children));
const PANE_ON = { flex: 1, display: 'flex' } as const;
const PANE_OFF = { flex: 1, display: 'none' } as const;
function AppContent({ content }: { content: ReturnType<typeof useAppContent> }) {
  // The store switches tab at once (back key and intents always see the real tab) and the tab bar highlights it in
  // that same urgent render. The screens follow `shownTab`, a deferred copy: React shows/hides and (on a first visit)
  // mounts them in an interruptible background render, so a press never waits for the screen to draw.
  const tab = useAppSelector((s) => s.tab);
  const shownTab = useDeferredValue(tab);
  const { dispatch, handleBack } = useAppActions();
  const visited = useVisited(shownTab);
  const onTab = useCallback((next: Tab) => dispatch({ type: 'tab', tab: next }), [dispatch]);
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', handleBack);
    return () => back.remove();
  }, [handleBack]);
  const source = { sourceMode: content.mode, sourceNotice: content.notice, onReload: content.reload, reloading: content.reloading } as const;
  const page = (name: Tab, screen: (active: boolean) => ReactNode) => {
    const active = shownTab === name;
    return <Pane active={active}>{visited.has(name) ? screen(active) : <Loading />}</Pane>;
  };
  // BootSplash(Appearance에서 그린다)는 화면 전체(상태 표시줄 포함)를 덮고, 그 아래에서 지도 탭이 먼저 그려진다. 콘텐츠가 준비되면 사라진다.
  return <SafeAreaView style={{ flex: 1, backgroundColor: theme.color.bg }}>
    {page(MAP_TAB, (active) => <MapTab active={active} photoCatalog={content.catalog} festivalContent={content.data} />)}
    {page('논술', (active) => (content.data ? <Essay data={content.data} active={active} {...source} /> : <Loading />))}
    {page('축제', (active) => (content.data ? <Festival data={content.data} active={active} {...source} /> : <Loading />))}
    {page('학교행사', (active) => (content.data ? <Events data={content.data} active={active} {...source} /> : <Loading />))}
    {page('내정보', (active) => <Me active={active} contentMode={content.mode} />)}
    <TabBar tab={tab} onChange={onTab} />
  </SafeAreaView>;
}
/**
 * Appearance (theme mode + large text) from the 내정보 › 접근성 settings. The modes are module state read by
 * `theme`/`themedStyles` while drawing, so they are set during this render, before the tree below draws, and the screen
 * tree is keyed by them: a change remounts it and every style is read again in the new mode. Content loading and the
 * boot splash live above the key, so a toggle neither reloads content nor shows the splash again.
 */
function Appearance() {
  const a11y = useAppSelector((s) => s.a11y);
  const content = useAppContent();
  const mode: ThemeMode = modeFor(a11y);
  setThemeMode(mode);
  setLargeText(a11y.largeText);
  setReduceMotionSetting(a11y.reduceMotion);
  setLanguage(a11y.language);
  // 다크 모드에서는 상태 표시줄 글자를 밝게 한다. 언어가 바뀌면 화면 트리를 다시 그려 모든 문구를 새 언어로 읽는다.
  return <><StatusBar style={mode === 'dark' ? 'light' : 'dark'} /><AppContent key={`${mode}-${a11y.largeText}-${a11y.language}`} content={content} /><BootSplash ready={content.status === 'ready'} /></>;
}
export default function App() {
  return <SafeAreaProvider><AppStateProvider favoritesStorage={deviceFavorites} defaultModeStorage={deviceDefaultMode} a11yStorage={deviceA11y}><Appearance /></AppStateProvider></SafeAreaProvider>;
}

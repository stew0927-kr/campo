// 내정보 › 접근성(큰 글씨·고대비·동작 줄이기): 리듀서, 기기 저장 복원, 화면 스위치.
// 화면은 appScreens.test.ts처럼 react-dom/server + react-native mock으로 그린다(실기기 테스트가 아니다).
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
const pressHandlers = vi.hoisted(() => new Map<string, () => void>());
vi.mock('react', async () => {
  const { createRequire } = await import('node:module');
  return createRequire(new URL('../../../package.json', import.meta.url))('react');
});
vi.mock('react-native', async () => {
  const { createElement } = await import('react');
  const box = ({ children, accessibilityLabel }: { children?: ReactNode; accessibilityLabel?: string }) => createElement('div', { 'data-label': accessibilityLabel }, children);
  return {
    View: box, Text: box, ScrollView: box, KeyboardAvoidingView: box, ActivityIndicator: box,
    // Switches and buttons: the role and checked state are rendered so the test reads what a screen reader would.
    Pressable: ({ children, accessibilityLabel, accessibilityRole, accessibilityState, onPress }: {
      children?: ReactNode; accessibilityLabel?: string; accessibilityRole?: string; accessibilityState?: { checked?: boolean }; onPress?: () => void;
    }) => {
      if (onPress && accessibilityLabel) pressHandlers.set(accessibilityLabel, onPress);
      return createElement('div', { role: accessibilityRole, 'aria-checked': accessibilityState?.checked, 'data-label': accessibilityLabel }, children);
    },
    TextInput: ({ placeholder }: { placeholder?: string }) => createElement('input', { placeholder }),
    useWindowDimensions: () => ({ width: 390, height: 844, fontScale: 1, scale: 1 }),
    StyleSheet: { create: (value: unknown) => value }, Platform: { OS: 'android' },
    AppState: { addEventListener: () => ({ remove() {} }) }, Linking: { openURL: vi.fn(), openSettings: vi.fn() },
    AccessibilityInfo: { isReduceMotionEnabled: async () => false, addEventListener: () => ({ remove() {} }) },
  };
});
vi.mock('expo-location', () => ({ getForegroundPermissionsAsync: vi.fn(), requestForegroundPermissionsAsync: vi.fn() }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { version: '0.1.0' } } }));
import { AppStateProvider, createAppStore, syncA11yStorage, type AppStore } from '../src/state/AppState.tsx';
import { appReducer, INITIAL_STATE } from '../src/state/model.ts';
import { DEFAULT_A11Y, type A11ySettings, type A11yStorage } from '../src/state/deviceA11y.ts';
import { MeScreen } from '../src/features/me/MeScreen.tsx';

const SWITCHES = ['큰 글씨', '고대비', '동작 줄이기'] as const;
function render(store: AppStore) { return renderToStaticMarkup(createElement(AppStateProvider, { store, children: createElement(MeScreen) })); }
function checked(html: string, label: string): string | undefined {
  return html.match(new RegExp(`role="switch" aria-checked="(true|false)" data-label="${label}"`))?.[1];
}
function fakeStorage(saved: A11ySettings | null) {
  const writes: A11ySettings[] = [];
  let release: () => void = () => undefined;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const storage: A11yStorage = {
    read: async () => { await gate; return saved; },
    write: async (settings) => { writes.push(settings); },
  };
  return { storage, writes, release };
}

describe('a11y reducer', () => {
  it('starts with every setting off and merges a partial change', () => {
    expect(INITIAL_STATE.a11y).toEqual(DEFAULT_A11Y);
    const large = appReducer(INITIAL_STATE, { type: 'a11y', a11y: { largeText: true } });
    expect(large.a11y).toEqual({ largeText: true, highContrast: false, reduceMotion: false, darkMode: false, language: 'ko' as const });
    const both = appReducer(large, { type: 'a11y', a11y: { highContrast: true } });
    expect(both.a11y).toEqual({ largeText: true, highContrast: true, reduceMotion: false, darkMode: false, language: 'ko' as const });
    expect(both.tab).toBe(INITIAL_STATE.tab);
  });
  it('returns the same state object when nothing changes (no re-render)', () => {
    expect(appReducer(INITIAL_STATE, { type: 'a11y', a11y: { largeText: false } })).toBe(INITIAL_STATE);
    expect(appReducer(INITIAL_STATE, { type: 'a11y', a11y: {} })).toBe(INITIAL_STATE);
    expect(appReducer(INITIAL_STATE, { type: 'a11y', a11y: { ...DEFAULT_A11Y } })).toBe(INITIAL_STATE);
  });
});

describe('a11y device storage sync (AppStateProvider a11yStorage)', () => {
  it('restores the saved settings without writing them back, then saves later changes', async () => {
    vi.stubGlobal('__DEV__', false);
    const store = createAppStore();
    const saved = { largeText: true, highContrast: true, reduceMotion: false, darkMode: false, language: 'ko' as const };
    const { storage, writes, release } = fakeStorage(saved);
    const sync = syncA11yStorage(store, storage);
    release();
    await sync.settled();
    expect(store.get().a11y).toEqual(saved);
    expect(writes).toEqual([]);
    store.dispatch({ type: 'a11y', a11y: { reduceMotion: true } });
    await sync.settled();
    expect(writes).toEqual([{ largeText: true, highContrast: true, reduceMotion: true, darkMode: false, language: 'ko' as const }]);
    sync.stop();
  });
  it('does not overwrite a toggle made before the saved value was read', async () => {
    vi.stubGlobal('__DEV__', false);
    const store = createAppStore();
    const { storage, writes, release } = fakeStorage({ largeText: true, highContrast: true, reduceMotion: true, darkMode: false, language: 'ko' as const });
    const sync = syncA11yStorage(store, storage);
    store.dispatch({ type: 'a11y', a11y: { highContrast: true } });
    release();
    await sync.settled();
    expect(store.get().a11y).toEqual({ largeText: false, highContrast: true, reduceMotion: false, darkMode: false, language: 'ko' as const });
    expect(writes).toEqual([{ largeText: false, highContrast: true, reduceMotion: false, darkMode: false, language: 'ko' as const }]);
    sync.stop();
  });
  it('keeps the defaults when nothing is saved', async () => {
    const store = createAppStore();
    const { storage, writes, release } = fakeStorage(null);
    const sync = syncA11yStorage(store, storage);
    release();
    await sync.settled();
    expect(store.get()).toBe(INITIAL_STATE);
    expect(writes).toEqual([]);
    sync.stop();
  });
});

describe('내정보 › 접근성 section', () => {
  it('shows three switches, off by default, with no extra visible copy', () => {
    const html = render(createAppStore());
    expect(html).toContain('접근성');
    for (const label of SWITCHES) expect(checked(html, label)).toBe('false');
    // 글씨 양 줄이기: 스위치 줄은 이름 한 줄뿐이고, 설명은 화면에 쓰지 않는다(화면 읽기 힌트로만).
    for (const line of ['앱 전체 글자를 15% 키웁니다.', '글자와 경계를 더 진하게 그립니다.', '화면 전환과 시트 움직임을 끕니다.']) {
      expect(html).not.toContain(line);
    }
  });
  it('turns each setting on through dispatch when pressed', () => {
    const store = createAppStore();
    render(store);
    pressHandlers.get('큰 글씨')!();
    expect(store.get().a11y).toEqual({ largeText: true, highContrast: false, reduceMotion: false, darkMode: false, language: 'ko' as const });
    let html = render(store);
    expect(checked(html, '큰 글씨')).toBe('true');
    expect(checked(html, '고대비')).toBe('false');
    pressHandlers.get('고대비')!();
    pressHandlers.get('동작 줄이기')!();
    html = render(store);
    for (const label of SWITCHES) expect(checked(html, label)).toBe('true');
    expect(store.get().a11y).toEqual({ largeText: true, highContrast: true, reduceMotion: true, darkMode: false, language: 'ko' as const });
    // Pressing again turns it back off.
    pressHandlers.get('큰 글씨')!();
    expect(checked(render(store), '큰 글씨')).toBe('false');
  });
});

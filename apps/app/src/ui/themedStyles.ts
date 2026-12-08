import { StyleSheet } from 'react-native';
import { getThemeMode, isLargeText, setLargeText, theme, type Theme } from './theme.ts';

export { isLargeText, setLargeText };

/** 큰 글씨 모드에서 fontSize·lineHeight에 곱하는 배율. */
export const LARGE_TEXT_SCALE = 1.15;
const SCALED_KEYS = ['fontSize', 'lineHeight'] as const;

/** `StyleSheet.create`가 받는 스타일 묶음의 타입(react-native 버전에 따라 내부 이름이 달라 직접 꺼내 쓴다). */
type NamedStyles = Parameters<typeof StyleSheet.create>[0];

function scaleText<T extends Record<string, object>>(styles: T): T {
  const out: Record<string, object> = {};
  for (const [name, style] of Object.entries(styles)) {
    const next: Record<string, unknown> = { ...style };
    for (const key of SCALED_KEYS) {
      const value = next[key];
      if (typeof value === 'number') next[key] = Math.round(value * LARGE_TEXT_SCALE);
    }
    out[name] = next;
  }
  return out as T;
}

/**
 * `StyleSheet.create` drawn from the current theme. The factory runs lazily, when a style is first read in a given
 * (theme mode, large text) state, and each state's sheet is cached — so `st.title` read during render always matches
 * the active mode, and reading it twice in the same mode returns the same object.
 */
export function themedStyles<T extends NamedStyles>(factory: (t: Theme) => T & NamedStyles): T {
  const cache = new Map<string, T>();
  const current = (): T => {
    const large = isLargeText();
    const key = `${getThemeMode()}-${large}`;
    const cached = cache.get(key);
    if (cached) return cached;
    const raw = factory(theme) as unknown as Record<string, object>;
    const styles = large ? scaleText(raw) : raw;
    const sheet = StyleSheet.create(styles) as unknown as T;
    cache.set(key, sheet);
    return sheet;
  };
  return new Proxy({} as T, {
    get: (_target, prop) => Reflect.get(current() as object, prop),
    has: (_target, prop) => Reflect.has(current() as object, prop),
    ownKeys: () => Reflect.ownKeys(current() as object),
    getOwnPropertyDescriptor: (_target, prop) => {
      const desc = Reflect.getOwnPropertyDescriptor(current() as object, prop);
      return desc ? { ...desc, configurable: true } : undefined;
    },
  });
}

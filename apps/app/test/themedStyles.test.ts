// 테마 모드(N2·고대비)와 큰 글씨: `theme`은 지금 모드의 토큰을, `themedStyles`는 읽는 시점의 모드로 만든 스타일을 돌려준다.
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({ StyleSheet: { create: <T,>(value: T) => value } }));

const { HC_THEME, N2_THEME, getThemeMode, setThemeMode, theme, themeFor, floating } = await import('../src/ui/theme.ts');
const { isLargeText, setLargeText, themedStyles } = await import('../src/ui/themedStyles.ts');

const st = themedStyles((t) => ({
  title: { color: t.color.text, fontSize: 17, lineHeight: 22, fontWeight: '800' as const },
  box: { backgroundColor: t.color.primary, padding: 16, borderRadius: 12 },
}));

afterEach(() => { setThemeMode('n2'); setLargeText(false); });

describe('theme modes', () => {
  it('defaults to N2 with normal text', () => {
    expect(getThemeMode()).toBe('n2');
    expect(isLargeText()).toBe(false);
    expect(theme.color.primary).toBe('#0B6BFF');
    expect(themeFor('n2')).toBe(N2_THEME);
    expect(themeFor('hc')).toBe(HC_THEME);
  });
  it('HC has exactly the same keys as N2', () => {
    const shape = (value: unknown): unknown => (value && typeof value === 'object'
      ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, shape((value as Record<string, unknown>)[key])])) : typeof value);
    expect(shape(HC_THEME)).toEqual(shape(N2_THEME));
  });
  it('`theme` follows the current mode (keys, JSON, nested access)', () => {
    expect(Object.keys(theme)).toEqual(Object.keys(N2_THEME));
    expect(JSON.stringify(theme)).toBe(JSON.stringify(N2_THEME));
    setThemeMode('hc');
    expect(theme.color.text).toBe('#000000');
    expect(theme.tone.blue).toEqual({ fg: '#0046B8', bg: '#DDE8FA' });
    expect(Object.keys(theme.color)).toEqual(Object.keys(N2_THEME.color));
    expect(JSON.stringify(theme)).toBe(JSON.stringify(HC_THEME));
    expect(floating.shadowColor).toBe(HC_THEME.color.shadow);
    setThemeMode('n2');
    expect(theme.color.text).toBe('#14202B');
    expect(floating.shadowColor).toBe('#14202B');
  });
});

describe('themedStyles', () => {
  it('builds styles from the mode active when they are read', () => {
    expect(st.title.color).toBe('#14202B');
    expect(st.box.backgroundColor).toBe('#0B6BFF');
    setThemeMode('hc');
    expect(st.title.color).toBe('#000000');
    expect(st.box.backgroundColor).toBe('#0046B8');
    setThemeMode('n2');
    expect(st.title.color).toBe('#14202B');
  });
  it('large text scales fontSize and lineHeight by 1.15 (rounded), nothing else', () => {
    setLargeText(true);
    expect(st.title.fontSize).toBe(Math.round(17 * 1.15));
    expect(st.title.lineHeight).toBe(Math.round(22 * 1.15));
    expect(st.title.fontWeight).toBe('800');
    expect(st.box.padding).toBe(16);
    expect(st.box.borderRadius).toBe(12);
    setLargeText(false);
    expect(st.title.fontSize).toBe(17);
    expect(st.title.lineHeight).toBe(22);
  });
  it('caches one sheet per (mode, large text): reading twice gives the same object', () => {
    const first = st.title;
    expect(st.title).toBe(first);
    setThemeMode('hc');
    const hc = st.title;
    expect(hc).not.toBe(first);
    expect(st.title).toBe(hc);
    setThemeMode('n2');
    expect(st.title).toBe(first);
  });
  it('acts like a plain style object (keys, `in`, spread)', () => {
    expect(Object.keys(st)).toEqual(['title', 'box']);
    expect('box' in st).toBe(true);
    expect({ ...st }.box.padding).toBe(16);
  });
});

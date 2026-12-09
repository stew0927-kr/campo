import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { parseA11y } from '../src/state/deviceA11y.ts';
import { appReducer, INITIAL_STATE } from '../src/state/model.ts';
import { DARK_THEME, N2_THEME, modeFor, themeFor } from '../src/ui/theme.ts';

const ME = readFileSync(fileURLToPath(new URL('../src/features/me/MeScreen.tsx', import.meta.url)), 'utf8');
const APP = readFileSync(fileURLToPath(new URL('../App.tsx', import.meta.url)), 'utf8');

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
const contrast = (a: string, b: string) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi! + 0.05) / (lo! + 0.05); };

describe('dark mode', () => {
  it('is a stored setting that starts off; old settings files without it read as off', () => {
    expect(INITIAL_STATE.a11y.darkMode).toBe(false);
    expect(appReducer(INITIAL_STATE, { type: 'a11y', a11y: { darkMode: true } }).a11y.darkMode).toBe(true);
    expect(parseA11y('{"largeText":true,"highContrast":false,"reduceMotion":false}')?.darkMode).toBe(false);
    expect(parseA11y('{"darkMode":true}')?.darkMode).toBe(true);
  });

  it('picks the theme mode: high contrast wins over dark', () => {
    expect(modeFor({ highContrast: false, darkMode: false })).toBe('n2');
    expect(modeFor({ highContrast: false, darkMode: true })).toBe('dark');
    expect(modeFor({ highContrast: true, darkMode: true })).toBe('hc');
    expect(themeFor('dark')).toBe(DARK_THEME);
  });

  it('keeps text at AA (4.5:1) on dark pages and cards', () => {
    const c = DARK_THEME.color;
    for (const bg of [c.bg, c.surface]) {
      for (const fg of [c.text, c.muted, c.primary]) expect(contrast(fg, bg)).toBeGreaterThan(4.5);
    }
    expect(contrast(c.onPrimary, c.primary)).toBeGreaterThan(4.5);
    for (const tone of Object.values(DARK_THEME.tone)) expect(contrast(tone.fg, tone.bg)).toBeGreaterThan(4.5);
  });

  it('leaves the map light: facility glyphs, map art and map pins keep the light colours', () => {
    expect(DARK_THEME.facility).toEqual(N2_THEME.facility);
    expect(DARK_THEME.mapArt).toEqual(N2_THEME.mapArt);
    expect(DARK_THEME.color.ink).toBe(N2_THEME.color.ink);
  });

  it('has a 다크 모드 switch in 내정보 and a status bar that follows the mode', () => {
    expect(ME).toContain('<SwitchRow label="다크 모드"');
    expect(ME).toContain("dispatch({ type: 'a11y', a11y: { darkMode: next } })");
    expect(APP).toContain("<StatusBar style={mode === 'dark' ? 'light' : 'dark'} />");
  });
});

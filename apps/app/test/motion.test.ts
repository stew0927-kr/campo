// 가벼운 모션(브리프 5절): 화면 220ms·시트 240ms, 기기 또는 앱 「동작 줄이기」면 0ms.
// react-native는 AccessibilityInfo만 최소로 mock한다.
import { afterEach, describe, expect, it, vi } from 'vitest';
const a11y = vi.hoisted(() => ({
  system: false as boolean | 'reject',
  listener: null as ((on: boolean) => void) | null,
  removed: 0,
}));
vi.mock('react-native', () => ({
  AccessibilityInfo: {
    isReduceMotionEnabled: () => (a11y.system === 'reject' ? Promise.reject(Error('unsupported')) : Promise.resolve(a11y.system)),
    addEventListener: (_event: string, cb: (on: boolean) => void) => { a11y.listener = cb; return { remove() { a11y.removed += 1; a11y.listener = null; } }; },
  },
}));
import { SCREEN_MS, SHEET_MS, isReduceMotionSetting, motionMs, setReduceMotionSetting, watchSystemReduceMotion } from '../src/ui/motion.ts';

/** What the hook returns: device setting (as last reported) || app setting. */
async function effective(): Promise<{ reduced: boolean; stop: () => void }> {
  let system = false;
  const stop = watchSystemReduceMotion((on) => { system = on; });
  await Promise.resolve(); await Promise.resolve();
  return { reduced: system || isReduceMotionSetting(), stop };
}

afterEach(() => { a11y.system = false; a11y.listener = null; a11y.removed = 0; setReduceMotionSetting(false); });

describe('motion durations', () => {
  it('keeps screen and sheet within 200~250ms', () => {
    expect(SCREEN_MS).toBe(220);
    expect(SHEET_MS).toBe(240);
  });
  it('motionMs: 0 when reduced, the base otherwise', () => {
    expect(motionMs(SCREEN_MS, false)).toBe(220);
    expect(motionMs(SHEET_MS, false)).toBe(240);
    expect(motionMs(SCREEN_MS, true)).toBe(0);
    expect(motionMs(SHEET_MS, true)).toBe(0);
  });
});

describe('reduce motion sources', () => {
  it('app setting alone → 0ms', async () => {
    setReduceMotionSetting(true);
    const { reduced, stop } = await effective();
    expect(reduced).toBe(true);
    expect(motionMs(SHEET_MS, reduced)).toBe(0);
    stop();
  });
  it('device setting alone (isReduceMotionEnabled true) → 0ms', async () => {
    a11y.system = true;
    expect(isReduceMotionSetting()).toBe(false);
    const { reduced, stop } = await effective();
    expect(reduced).toBe(true);
    expect(motionMs(SCREEN_MS, reduced)).toBe(0);
    stop();
  });
  it('both off → full durations', async () => {
    const { reduced, stop } = await effective();
    expect(reduced).toBe(false);
    expect(motionMs(SCREEN_MS, reduced)).toBe(220);
    stop();
  });
  it('follows reduceMotionChanged and unsubscribes on stop', async () => {
    let system = false;
    const stop = watchSystemReduceMotion((on) => { system = on; });
    await Promise.resolve();
    a11y.listener?.(true);
    expect(system).toBe(true);
    stop();
    expect(a11y.removed).toBe(1);
  });
  it('a failing device query falls back to the app setting only', async () => {
    a11y.system = 'reject';
    let r = await effective();
    expect(r.reduced).toBe(false);
    r.stop();
    setReduceMotionSetting(true);
    r = await effective();
    expect(r.reduced).toBe(true);
    r.stop();
  });
});

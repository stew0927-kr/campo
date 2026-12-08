// 가벼운 모션(디자인 브리프 5절): 화면 전환·시트 열기/닫기만 200~250ms. 목록 stagger·배경 패럴랙스는 쓰지 않는다.
// 기기 「동작 줄이기」(AccessibilityInfo.isReduceMotionEnabled) 또는 앱 설정 「동작 줄이기」가 켜져 있으면 0ms(즉시 이동).
// 지도 카메라·나침반·BootSplash·NavExtras의 기존 모션은 이 규칙 밖이다.
import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

/** Tab screen fade-in on activation. */
export const SCREEN_MS = 220;
/** Bottom sheet open / close / snap move. */
export const SHEET_MS = 240;

// App setting (내정보 › 접근성 › 동작 줄이기). Module state like theme's mode: the App root sets it during render.
let reduceMotionSetting = false;
export function setReduceMotionSetting(on: boolean): void { reduceMotionSetting = on; }
export function isReduceMotionSetting(): boolean { return reduceMotionSetting; }

/** `base` ms, or 0 when motion is reduced. */
export function motionMs(base: number, reduced: boolean): number { return reduced ? 0 : base; }

/**
 * Reads the device reduce-motion setting once and follows its changes. Returns the unsubscribe function.
 * If the platform cannot answer (rejects / unsupported), `onChange` is not called and only the app setting applies.
 */
export function watchSystemReduceMotion(onChange: (on: boolean) => void): () => void {
  let alive = true;
  try {
    void AccessibilityInfo.isReduceMotionEnabled().then((on) => { if (alive) onChange(on); }, () => undefined);
  } catch { /* unsupported */ }
  let sub: { remove(): void } | undefined;
  try { sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (on: boolean) => { if (alive) onChange(on); }); } catch { /* unsupported */ }
  return () => { alive = false; sub?.remove(); };
}

/**
 * True when either the device or the app setting asks for reduced motion. The app setting is read at render; code that
 * starts an animation later (gesture handlers) should also check `isReduceMotionSetting()` at that moment.
 */
export function useReducedMotion(): boolean {
  const [system, setSystem] = useState(false);
  useEffect(() => watchSystemReduceMotion(setSystem), []);
  return system || reduceMotionSetting;
}

/** `{ reduced, screen, sheet }` — durations already set to 0 when motion is reduced. */
export function useMotion(): { reduced: boolean; screen: number; sheet: number } {
  const reduced = useReducedMotion();
  return { reduced, screen: motionMs(SCREEN_MS, reduced), sheet: motionMs(SHEET_MS, reduced) };
}

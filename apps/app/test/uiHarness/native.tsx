/* Test-only DOM equivalents for checking real screen event handlers and approximate layout.
 * MapLibre, native text measurement, keyboard and sensors are intentionally not simulated as real hardware.
 */
import { forwardRef, useEffect, useImperativeHandle, useRef, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
type Props = Record<string, any>;
const flatten = (style: any): CSSProperties => {
  if (Array.isArray(style)) return Object.assign({}, ...style.map(flatten));
  if (!style) return {};
  let out: Record<string, any> = { ...style };
  if (out.paddingHorizontal !== undefined) { out.paddingLeft = out.paddingRight = out.paddingHorizontal; delete out.paddingHorizontal; }
  if (out.paddingVertical !== undefined) { out.paddingTop = out.paddingBottom = out.paddingVertical; delete out.paddingVertical; }
  if (out.marginTop !== undefined) out.marginTop = style.marginTop;
  delete out.textBreakStrategy;
  // React Native defaults the DOM lacks: solid borders and object transforms.
  if (out.borderWidth === undefined && (out.borderTopWidth || out.borderBottomWidth || out.borderLeftWidth || out.borderRightWidth)) out = { borderWidth: 0, ...out };
  if ((out.borderWidth || out.borderTopWidth || out.borderBottomWidth || out.borderLeftWidth || out.borderRightWidth) && !out.borderStyle) out.borderStyle = 'solid';
  if (Array.isArray(out.transform)) out.transform = out.transform.map((item: Record<string, unknown>) => Object.entries(item).map(([key, value]) => `${key}(${typeof value === 'number' && !key.startsWith('scale') ? `${value}px` : value})`).join(' ')).join(' ');
  for (const key of ['shadowColor', 'shadowOpacity', 'shadowRadius', 'shadowOffset', 'elevation']) delete out[key];
  return out;
};
export const css = (style: any): CSSProperties => ({ minWidth: 0, ...flatten(typeof style === 'function' ? style({ pressed: false }) : style) });
const aria = (p: Props) => ({ role: p.accessibilityRole === 'header' ? 'heading' : p.accessibilityRole, 'aria-label': p.accessibilityLabel,
  'aria-valuemin': p.accessibilityValue?.min, 'aria-valuemax': p.accessibilityValue?.max, 'aria-valuenow': p.accessibilityValue?.now,
  'aria-selected': p.accessibilityState?.selected, 'aria-checked': p.accessibilityState?.checked, 'aria-expanded': p.accessibilityState?.expanded, 'aria-disabled': p.disabled || p.accessibilityState?.disabled });
/** onLayout is reported only on pages that opt in (campusMap.html), so the app screens keep their current sizing. */
function LayoutView(p: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current; if (!el || !p.onLayout) return;
    const report = () => { const r = el.getBoundingClientRect(); p.onLayout({ nativeEvent: { layout: { x: r.x, y: r.y, width: r.width, height: r.height } } }); };
    const observer = new ResizeObserver(report); observer.observe(el); return () => observer.disconnect();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return <div ref={ref} {...aria(p)} style={{ display: 'flex', flexDirection: 'column', flexShrink: 0, minHeight: 0, position: 'relative', ...css(p.style) }}>{p.children}</div>;
}
export function View(p: Props) { if (p.onLayout && (window as any).__campoLayoutEvents) return <LayoutView {...p} />; return <div {...aria(p)} style={{ display: 'flex', flexDirection: 'column', flexShrink: 0, minHeight: 0, position: 'relative', pointerEvents: p.pointerEvents === 'box-none' || p.pointerEvents === 'none' ? 'none' : undefined, ...css(p.style) }}>{p.children}</div>; }
export function Text(p: Props) {
  const scale = useWindowDimensions().fontScale;
  const style = css(p.style);
  return <span {...aria(p)} style={{ display: 'block', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', ...style, fontSize: Number(style.fontSize ?? 14) * scale, lineHeight: typeof style.lineHeight === 'number' ? `${style.lineHeight * scale}px` : 'normal' }}>{p.children}</span>;
}
export function Pressable(p: Props) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const longPressed = useRef(false);
  const cancel = () => { clearTimeout(timer.current); timer.current = undefined; };
  useEffect(() => () => clearTimeout(timer.current), []);
  return <button type="button" {...aria(p)} disabled={p.disabled}
    onPointerDown={() => {
      longPressed.current = false;
      if (p.onLongPress) timer.current = setTimeout(() => { longPressed.current = true; p.onLongPress(); }, p.delayLongPress ?? 500);
    }}
    onPointerUp={cancel} onPointerLeave={cancel} onPointerCancel={cancel}
    onClick={() => { if (!longPressed.current) p.onPress?.(); longPressed.current = false; }}
    style={{ display: 'flex', flexDirection: 'column', flexShrink: 0, position: 'relative', border: 0, color: 'inherit', background: 'transparent', textAlign: 'inherit', pointerEvents: 'auto', ...css(p.style) }}>{typeof p.children === 'function' ? p.children({ pressed: false }) : p.children}</button>;
}
export function TextInput(p: Props) { return <input {...aria(p)} placeholder={p.placeholder} value={p.value ?? ''} onChange={(event) => p.onChangeText?.(event.target.value)} autoFocus={p.autoFocus} style={{ ...css(p.style), flexShrink: 0, maxWidth: '100%' }} />; }
export const ScrollView = forwardRef<any, Props>(function ScrollView(p, ref) {
  const scroll = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => ({ scrollTo: ({ y = 0, x = 0 }: { y?: number; x?: number }) => scroll.current?.scrollTo(x, y) }));
  // Same accessibility props as View: a horizontal ScrollView can be a tablist (the festival view switch).
  return <div ref={scroll} {...aria(p)} style={{ display: 'flex', flexDirection: 'column', minHeight: 0, overflowX: p.horizontal ? 'auto' : 'hidden', overflowY: p.horizontal ? 'hidden' : 'auto', flexShrink: p.horizontal ? 0 : 1, ...css(p.style) }}><div style={{ display: 'flex', flexDirection: p.horizontal ? 'row' : 'column', flexShrink: 0, ...css(p.contentContainerStyle) }}>{p.children}</div></div>;
});
export function FlatList(p: Props) { return <ScrollView style={{ flex: 1 }}>{p.data.length ? p.data.map((item: any, index: number) => <div key={p.keyExtractor?.(item) ?? index}>{p.renderItem({ item, index })}</div>) : p.ListEmptyComponent}</ScrollView>; }
export function Modal(p: Props) { return p.visible ? <div role="dialog" aria-modal="true" style={{ position: 'fixed', inset: 0, background: 'white', zIndex: 100, display: 'flex', flexDirection: 'column' }}>{p.children}</div> : null; }
/** RN Image → <img> (BoothSheet's detail photos). `aspectRatio` from the style keeps the box size before the file loads. */
export function Image(p: Props) { return <img src={p.source?.uri} alt={p.accessibilityLabel ?? ''} style={{ display: 'block', objectFit: p.resizeMode === 'contain' ? 'contain' : 'cover', ...css(p.style) }} />; }
/** Reduce motion is off in the harness (animations jump to their end value anyway). */
export const AccessibilityInfo = { isReduceMotionEnabled: async () => false, addEventListener: () => ({ remove() {} }) };
const identity = (t: number) => t;
export const Easing = { linear: identity, exp: identity, ease: identity, quad: identity, cubic: identity, in: (f: (t: number) => number) => f, out: (f: (t: number) => number) => f, inOut: (f: (t: number) => number) => f, bezier: () => identity };
export const KeyboardAvoidingView = View;
export function ActivityIndicator() { return <div role="progressbar">처리 중</div>; }
export const StyleSheet = { create: <T,>(style: T) => style, absoluteFill: { position: 'absolute', inset: 0 } };
export const Platform = { OS: 'android' };
const appStateListeners = new Set<(state: string) => void>();
export const AppState = { addEventListener: (_event: string, listener: (state: string) => void) => {
  appStateListeners.add(listener);
  return { remove: () => appStateListeners.delete(listener) };
} };
(window as any).__campoAppState = (state: string) => { for (const listener of appStateListeners) listener(state); };
const backCallbacks = new Set<() => boolean>();
export const BackHandler = { addEventListener: (_event: string, callback: () => boolean) => { backCallbacks.add(callback); return { remove: () => backCallbacks.delete(callback) }; } };
(window as any).__campoBack = () => { for (const callback of [...backCallbacks].reverse()) if (callback()) return true; return false; };
(window as any).__campoFontScale = 1;
(window as any).__campoLinks = [];
async function openLink(url: string) {
  (window as any).__campoLinks.push(url);
  if ((window as any).__campoFailedLink === url) throw Error('Test link failure');
}
export const Linking = { openURL: openLink, openSettings: () => openLink('app-settings') };
function subscribe(listener: () => void) { window.addEventListener('resize', listener); return () => window.removeEventListener('resize', listener); }
function snapshot() { return `${window.innerWidth}:${window.innerHeight}:${(window as any).__campoFontScale ?? 1}`; }
export function useWindowDimensions() {
  const value = useSyncExternalStore(subscribe, snapshot).split(':').map(Number);
  return { width: value[0]!, height: value[1]!, fontScale: value[2]!, scale: 1 };
}
export type Node = ReactNode;
// Draggable sheet stand-ins: values are read once, gestures are not simulated.
class AnimatedValue {
  constructor(public v: number) {}
  setValue(v: number) { this.v = v; }
  /** Only the degree mapping the compass uses ([-360, 360] → ['-360deg', '360deg']); read once like the value. */
  /** The degree mapping the compass uses ([-360, 360] → ['-360deg', '360deg']), or a numeric range (BootSplash); read once like the value. */
  interpolate(config: { inputRange: number[]; outputRange: (string | number)[] }) {
    return typeof config.outputRange[0] === 'number' ? new AnimatedRange(this, config.inputRange, config.outputRange as number[]) : new AnimatedDegrees(this);
  }
}
class AnimatedDegrees { constructor(public source: AnimatedValue) {} }
class AnimatedRange {
  constructor(public source: AnimatedValue, public input: number[], public output: number[]) {}
  get v() { const [a, b] = this.input as [number, number]; const [c, d] = this.output as [number, number]; return c + ((this.source.v - a) / (b - a || 1)) * (d - c); }
}
const resolve = (v: any): any => v instanceof AnimatedValue || v instanceof AnimatedRange ? v.v : v instanceof AnimatedDegrees ? `${v.source.v}deg` : Array.isArray(v) ? v.map(resolve) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, resolve(x)])) : v;
const plain = (style: any): any => resolve(style);
const finishAnimation = (value: AnimatedValue, config: { toValue: number }) => ({ start: (done?: (r: { finished: boolean }) => void) => { value.setValue(config.toValue); done?.({ finished: true }); } });
export const Animated = {
  View: (p: Props) => View({ ...p, style: plain(p.style) }),
  Value: AnimatedValue,
  Text: (p: Props) => Text({ ...p, style: plain(p.style) }),
  spring: finishAnimation,
  timing: finishAnimation,
  /** Loops are not run in the DOM stand-in (BootSplash's progress bar stays still). */
  loop: () => ({ start() {}, stop() {} }),
};
export const PanResponder = { create: () => ({ panHandlers: {} }) };

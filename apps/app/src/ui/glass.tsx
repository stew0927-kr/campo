import type { ComponentType, ReactNode } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { theme as t } from './theme.ts';

/**
 * Liquid Glass surfaces without a native dependency.
 *
 * The app does not ship `expo-blur` (a native module needs a new dev client). By default a glass surface is a translucent
 * white layer with a bright top rim and a hairline edge over the page aura, which reads as glass on Android, web, iOS and
 * in Node tests alike. If a real blur view is installed later, register it once at start-up and every glass surface puts
 * it underneath its fill:
 *
 *   import { BlurView } from 'expo-blur';
 *   registerGlassBackdrop(({ style }) => <BlurView intensity={40} tint="light" style={style} />);
 *
 * Nothing imports `expo-blur` here, so bundling and tests never depend on it.
 */
export type GlassBackdrop = ComponentType<{ style: StyleProp<ViewStyle> }>;
let backdrop: GlassBackdrop | null = null;
export function registerGlassBackdrop(component: GlassBackdrop | null): void { backdrop = component; }
export function glassBackdrop(): GlassBackdrop | null { return backdrop; }

const FILL = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;
type Strength = 'soft' | 'regular' | 'strong';

/**
 * One content surface. Flat redesign: an opaque white card on the grey page with no shadow, rim or translucency (the
 * glass look read as AI-generated). `strength` and `raised` are kept for callers but no longer change the look; a
 * registered backdrop is still drawn underneath, and `tint` still lays a light tint on top.
 */
export function Glass({ children, style, radius = t.radii.glass, tint }: {
  children?: ReactNode; style?: StyleProp<ViewStyle>; radius?: number; strength?: Strength; raised?: boolean; tint?: string;
}) {
  const Backdrop = backdrop;
  return <View style={[{ borderRadius: radius, backgroundColor: t.color.surface }, style]}>
    {Backdrop && <View pointerEvents="none" style={[FILL, { borderRadius: radius, overflow: 'hidden' }]}><Backdrop style={FILL} /></View>}
    {tint && <View pointerEvents="none" style={[FILL, { borderRadius: radius, backgroundColor: tint }]} />}
    {children}
  </View>;
}

/** Former colour fields behind the page. The flat redesign draws a plain grey page, so this renders nothing. */
export function Aura() {
  return null;
}

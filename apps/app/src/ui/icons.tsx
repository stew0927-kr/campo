// Small line icons for the content-tab kit, drawn with Views (no icon font, no emoji, no unicode glyph whose size and
// baseline change per font). One stroke width for the whole set so they read as one family.
import { View } from 'react-native';
import { theme as t } from './theme.ts';

export const ICON = { size: 18, stroke: 2 } as const;

/** Magnifier: a ring with a short handle at 45°. */
export function SearchGlyph({ color = t.color.muted, size = ICON.size }: { color?: string; size?: number }) {
  const ring = Math.round(size * 0.72);
  const handle = Math.round(size * 0.36);
  return <View accessible={false} importantForAccessibility="no" style={{ width: size, height: size }}>
    <View style={{ position: 'absolute', left: 0, top: 0, width: ring, height: ring, borderRadius: ring / 2, borderWidth: ICON.stroke, borderColor: color }} />
    <View style={{ position: 'absolute', width: handle, height: ICON.stroke, borderRadius: 1, backgroundColor: color,
      left: ring - handle / 2 + 1, top: ring + 0.5, transform: [{ rotate: '45deg' }] }} />
  </View>;
}

/** Chevron pointing down (or up when `up`): two strokes of an L rotated 45°. */
export function ChevronGlyph({ up = false, color = t.color.muted, size = 12 }: { up?: boolean; color?: string; size?: number }) {
  const arm = Math.round(size * 0.62);
  return <View accessible={false} importantForAccessibility="no" style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <View style={{ width: arm, height: arm, borderColor: color, borderRightWidth: ICON.stroke, borderBottomWidth: ICON.stroke, borderRadius: 1,
      marginTop: up ? arm * 0.45 : -arm * 0.45, transform: [{ rotate: up ? '-135deg' : '45deg' }] }} />
  </View>;
}

/** Clear (×) for a field: two crossed strokes. */
export function ClearGlyph({ color = t.color.muted, size = 14 }: { color?: string; size?: number }) {
  const bar = { position: 'absolute' as const, left: 0, top: size / 2 - ICON.stroke / 2, width: size, height: ICON.stroke, borderRadius: 1, backgroundColor: color };
  return <View accessible={false} importantForAccessibility="no" style={{ width: size, height: size }}>
    <View style={[bar, { transform: [{ rotate: '45deg' }] }]} />
    <View style={[bar, { transform: [{ rotate: '-45deg' }] }]} />
  </View>;
}

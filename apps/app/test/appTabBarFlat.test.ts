import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8');
const TAB_BAR = read('../src/ui/TabBar.tsx');
const MAP_SCREEN = read('../src/features/map/MapScreen.tsx');
const APP = read('../App.tsx');
const LAYOUT = read('../src/ui/layout.ts');
const styles = TAB_BAR.slice(TAB_BAR.indexOf('const s = themedStyles'));

describe('flat tab bar (헤이영 캠퍼스 style)', () => {
  it('is a full-width white bar with a 1px top line, not a floating pill', () => {
    expect(styles).toContain('frame: { backgroundColor: t.color.surface, borderTopWidth: 1, borderTopColor: t.color.border, paddingTop: 4, paddingBottom: 4, flexShrink: 0 }');
    expect(styles).not.toContain('borderRadius: t.radii.pill');
    expect(styles).not.toContain('floating');
    expect(TAB_BAR).not.toContain('paddingHorizontal: layout.padding');
    expect(TAB_BAR).toContain('maxWidth: Math.min(layout.maxContentWidth, 560)');
    expect(APP).toContain('backgroundColor: theme.color.bg');
  });

  it('marks the selected tab by colour only: no capsule or background box', () => {
    expect(TAB_BAR).not.toContain('s.capsule');
    expect(styles).not.toContain('capsule');
    expect(styles).toContain("active: { color: t.color.primary, fontWeight: '700' }");
    expect(styles).toMatch(/label: \{ color: t\.color\.muted, fontSize: 11, fontWeight: '500'/);
    expect(TAB_BAR).toContain('numberOfLines={1}');
    expect(TAB_BAR).toContain('{tr(SHORT_LABELS[name])}');
    expect(styles).toMatch(/label: \{[^}]*flexShrink: 1/);
  });

  it('keeps tab semantics and touch targets of at least 44dp', () => {
    expect(TAB_BAR).toContain('accessibilityRole="tablist"');
    expect(TAB_BAR).toContain('accessibilityRole="tab" accessibilityLabel={name} accessibilityState={{ selected: on }}');
    expect(styles).toMatch(/tab: \{ flex: 1, minWidth: 44, minHeight: 56/);
    expect(TAB_BAR).toContain("name !== current.current || name === '지도·길찾기'");
  });

  it('fits inside layout.tabMinHeight, so map sheets need no extra allowance', () => {
    // 1 (top line) + 4 + 56 + 4 = 65 <= tabMinHeight 66.
    expect(LAYOUT).toContain('tabBarExtra: 0,');
    expect(LAYOUT).toContain('tabMinHeight: fontScale > 1.3 ? 80 : 66,');
    expect(MAP_SCREEN).toContain('(window.height - layout.tabMinHeight - layout.tabBarExtra) * share');
    // MapScreen is rendered in Node tests; importing TabBar would pull in PNG require()s.
    expect(MAP_SCREEN).not.toMatch(/from '\.\.\/\.\.\/ui\/TabBar(\.tsx)?'/);
  });

  it('uses theme tokens only, no hex colours', () => {
    expect(TAB_BAR).not.toMatch(/#[0-9A-Fa-f]{3,8}\b/);
  });
});

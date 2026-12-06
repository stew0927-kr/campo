import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8');
const TAB_BAR = read('../src/ui/TabBar.tsx');
const MAP_SCREEN = read('../src/features/map/MapScreen.tsx');
const APP = read('../App.tsx');
const LAYOUT = read('../src/ui/layout.ts');
const styles = TAB_BAR.slice(TAB_BAR.indexOf('const s = themedStyles'));

describe('floating pill tab bar', () => {
  it('sits on the screen background with side insets and no top border strip', () => {
    expect(styles).toMatch(/frame: \{ backgroundColor: t\.color\.bg, paddingTop: 6, paddingBottom: 8, flexShrink: 0 \}/);
    expect(styles).not.toContain('borderTopWidth');
    expect(styles).not.toContain('t.color.divider');
    expect(TAB_BAR).toContain('paddingHorizontal: layout.padding');
    expect(TAB_BAR).toContain('maxWidth: Math.min(layout.maxContentWidth, 560)');
    expect(APP).toContain('backgroundColor: theme.color.bg');
    expect(APP).not.toContain("backgroundColor: '#FFFFFF'");
  });

  it('draws the tablist as a bordered, shadowed pill', () => {
    const tabs = styles.slice(styles.indexOf('tabs:'), styles.indexOf('tab:'));
    for (const part of ['borderRadius: t.radii.pill', 'backgroundColor: t.color.surface', 'borderWidth: 1', 'borderColor: t.color.border', '...floating']) {
      expect(tabs).toContain(part);
    }
    expect(TAB_BAR).toContain("import { floating, theme as t } from './theme.ts'");
  });

  it('highlights the selected tab with a capsule and keeps label colours', () => {
    expect(styles).toContain('capsuleOn: { backgroundColor: t.color.soft }');
    expect(styles).toMatch(/capsule: \{[^}]*borderRadius: t\.radii\.pill[^}]*minHeight: 44/);
    expect(TAB_BAR).toContain('style={[s.capsule, on && s.capsuleOn]}');
    expect(styles).toContain("active: { color: t.color.primary, fontWeight: '800' }");
    expect(styles).toMatch(/label: \{ color: t\.color\.muted, fontSize: 11, fontWeight: '600'/);
    expect(TAB_BAR).toContain('numberOfLines={1}');
    expect(TAB_BAR).toContain('SHORT_LABELS[name]');
  });

  it('always shows the short label so the pill never wraps to two lines', () => {
    expect(TAB_BAR).toContain('{SHORT_LABELS[name]}');
    expect(TAB_BAR).not.toContain('layout.shortTabLabels');
    expect(TAB_BAR).not.toContain('short={');
    expect(styles).toMatch(/capsule: \{[^}]*paddingHorizontal: 8,/);
    expect(styles).toMatch(/label: \{[^}]*flexShrink: 1/);
  });

  it('keeps tab semantics and 44dp touch targets', () => {
    expect(TAB_BAR).toContain('accessibilityRole="tablist"');
    expect(TAB_BAR).toContain('accessibilityRole="tab" accessibilityLabel={name} accessibilityState={{ selected: on }}');
    expect(styles).toMatch(/tab: \{ flex: 1, minWidth: 44, minHeight: 44/);
    expect(TAB_BAR).toContain("name !== current.current || name === '지도·길찾기'");
    expect(TAB_BAR).not.toContain('minHeight={layout.tabMinHeight}');
  });

  it('lowers the map sheet by layout.tabBarExtra so it never runs under the bar', () => {
    expect(LAYOUT).toContain('tabBarExtra: 16,');
    expect(TAB_BAR).not.toContain('TAB_BAR_EXTRA');
    expect(MAP_SCREEN).toContain('(window.height - layout.tabMinHeight - layout.tabBarExtra) * share');
    expect(MAP_SCREEN).toContain('areaHeight || window.height - layout.tabMinHeight - layout.tabBarExtra');
    // MapScreen is rendered in Node tests; importing TabBar would pull in PNG require()s.
    expect(MAP_SCREEN).not.toMatch(/from '\.\.\/\.\.\/ui\/TabBar(\.tsx)?'/);
    expect(MAP_SCREEN).not.toContain('TAB_BAR_EXTRA');
  });

  it('uses theme tokens only, no hex colours', () => {
    expect(TAB_BAR).not.toMatch(/#[0-9A-Fa-f]{3,8}\b/);
  });
});

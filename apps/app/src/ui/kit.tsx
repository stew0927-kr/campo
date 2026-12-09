import { Children, createContext, useContext, useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { Aura, Glass } from './glass.tsx';
import { Icon, type IconName } from './icons.tsx';
import { tr, trNode } from '../i18n/strings.ts';
import { screenLayout } from './layout.ts';
import { theme as t, type Theme, type Tone } from './theme.ts';
import { themedStyles } from './themedStyles.ts';
export { Glass, registerGlassBackdrop } from './glass.tsx';

/**
 * Content-tab kit (논술·축제·학교행사·내정보 and shared notices). Flat redesign: white cards on a plain grey page, no
 * shadows, gradients, glows or emoji, one accent colour, and a small type scale (page 22 · section 17 · body 15 ·
 * secondary 13). Every pressable is still at least 44pt tall.
 */
/** Colours of the coloured header band a component sits in (null = normal page). Hero and festival controls read it. */
export type BandTone = keyof Theme['band'];
export type BandColors = Theme['band'][BandTone];
export const BandContext = createContext<BandColors | null>(null);
export function useBand(): BandColors | null { return useContext(BandContext); }

/**
 * A tab page. With `band`, the title and the `band` content (summary, day picker, view tabs) sit in a full-width coloured
 * strip at the top (`bandTone`, default 한양 남색); `children` follow below on the grey page as usual.
 */
export function Page({ title, subtitle, eyebrow, trailing, children, resetKey, quiet = false, band, bandTone = 'blue' }: {
  quiet?: boolean; title: string; subtitle?: string; eyebrow?: string; trailing?: ReactNode; children: ReactNode; resetKey?: string | number | null;
  band?: ReactNode; bandTone?: BandTone;
}) {
  const window = useWindowDimensions();
  const layout = screenLayout(window.width, window.height, window.fontScale);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }); }, [resetKey]);
  const colors = band ? t.band[bandTone] : null;
  title = tr(title); subtitle = subtitle && tr(subtitle); eyebrow = eyebrow && tr(eyebrow);
  const header = <View style={s.pageHeader}>
    <View style={{ flex: 1, gap: 2 }}>
      {eyebrow && <Text style={[s.eyebrow, colors && { color: colors.muted }]}>{eyebrow}</Text>}
      <Text accessibilityRole="header" style={[s.title, colors && { color: colors.fg }]}>{title}</Text>
      {subtitle && <Text style={[s.subtitle, colors && { color: colors.muted }]}>{subtitle}</Text>}
    </View>
    {trailing}
  </View>;
  return <View style={s.page}>
    {!quiet && <Aura />}
    <ScrollView ref={scroll} style={s.scroll} contentContainerStyle={[s.pageContent, { padding: layout.padding, maxWidth: layout.maxContentWidth, width: '100%', alignSelf: 'center' }, quiet && { paddingBottom: t.space.lg }]} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets nestedScrollEnabled>
      {colors ? <BandContext.Provider value={colors}>
        <View style={[s.band, { backgroundColor: colors.bg, marginLeft: -layout.padding, marginRight: -layout.padding, marginTop: -layout.padding, paddingLeft: layout.padding, paddingRight: layout.padding, paddingTop: layout.padding }]}>
          {header}
          {band}
        </View>
      </BandContext.Provider> : header}
      {children}
    </ScrollView>
  </View>;
}
export function ActionRow({ children }: { children: ReactNode }) {
  const window = useWindowDimensions();
  const layout = screenLayout(window.width, window.height, window.fontScale);
  return <View style={{ flexDirection: layout.stackActions ? 'column' : 'row', gap: 8, alignItems: 'stretch' }}>{children}</View>;
}
/**
 * One button's cell in an ActionRow: an equal share of the row, or the full width when the row stacks (narrow screens, large
 * text). A plain `flex: 1` wrapper collapses to no height in the stacked column (flex-basis 0 in a column), so the buttons
 * overlapped and spilled under the tab bar on 360dp phones.
 */
export function ActionCell({ children }: { children: ReactNode }) {
  const window = useWindowDimensions();
  const layout = screenLayout(window.width, window.height, window.fontScale);
  return <View style={layout.stackActions ? s.cellStacked : s.cellRow}>{children}</View>;
}
/** A glass content card. */
export function Card({ children, style, tint, strength, raised }: { raised?: boolean; children: ReactNode; style?: StyleProp<ViewStyle>; tint?: string; strength?: 'soft' | 'regular' | 'strong' }) {
  return <Glass style={[s.card, style]} {...(raised === undefined ? {} : { raised })} {...(tint ? { tint } : {})} {...(strength ? { strength } : {})}>{children}</Glass>;
}
export function Heading({ children }: { children: ReactNode }) { return <Text accessibilityRole="header" style={s.heading}>{trNode(children)}</Text>; }
export function Body({ children, strong = false }: { children: ReactNode; strong?: boolean }) { return <Text style={[s.body, strong && s.bodyStrong]}>{trNode(children)}</Text>; }
export function Caption({ children }: { children: ReactNode }) { return <Text style={s.caption}>{trNode(children)}</Text>; }
export function Notice({ children }: { children: ReactNode }) { return <View style={s.notice}><Text style={s.warning}>{trNode(children)}</Text></View>; }
type ButtonTone = 'primary' | 'secondary' | 'ghost';
/** `label` overrides what screen readers say when the visible title is short (e.g. 「길찾기」 next to a gate name). */
export function Button({ title, onPress, disabled = false, secondary = false, tone, compact = false, label }: { title: string; onPress: () => void; disabled?: boolean; secondary?: boolean; tone?: ButtonTone; compact?: boolean; label?: string }) {
  const kind: ButtonTone = tone ?? (secondary ? 'secondary' : 'primary');
  title = tr(title);
  return <Pressable accessibilityRole="button" {...(label ? { accessibilityLabel: label } : {})} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [s.button, compact && s.buttonCompact, kind === 'secondary' && s.secondary, kind === 'ghost' && s.ghost, pressed && !disabled && (kind === 'primary' ? s.buttonPressed : s.secondaryPressed), disabled && s.disabled]}><Text style={kind === 'primary' ? s.buttonText : s.link}>{title}</Text></Pressable>;
}
/** Scrollable filter pills on a glass track. */
export function Chips<T extends string>({ values, value, onChange, wrap = false, labels }: { values: readonly T[]; value: T; onChange: (value: T) => void; wrap?: boolean; labels?: Partial<Record<T, string>> }) {
  const chips = values.map((item) => <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: value === item }} onPress={() => onChange(item)} style={[s.chip, value === item && s.selected]}><Text style={[s.chipText, value === item && s.chipTextSelected]}>{tr(labels?.[item] ?? item)}</Text></Pressable>);
  return wrap ? <View style={[s.chips, s.wrappedChips]}>{chips}</View>
    : <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips}>{chips}</ScrollView>;
}
/** Equal-width segmented control (2–4 options) on a glass track; the selected segment is a raised white pill. */
export function Segmented<T extends string>({ values, value, onChange, labels, label, strong = false }: { strong?: boolean; values: readonly T[]; value: T; onChange: (value: T) => void; labels?: Partial<Record<T, string>>; label?: string }) {
  return <Glass radius={16} strength="soft" raised={false} style={s.segTrack}>
    <View accessibilityRole="tablist" accessibilityLabel={label} style={s.segRow}>{values.map((item) => {
      const on = item === value;
      return <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onChange(item)} style={[s.seg, on && s.segOn, on && strong && s.selected]}><Text numberOfLines={strong ? undefined : 1} style={[s.segText, on && s.segTextOn, on && strong && s.chipTextSelected]}>{tr(labels?.[item] ?? item)}</Text></Pressable>;
    })}</View>
  </Glass>;
}
export function Badge({ label, tone = 'neutral', solid = false }: { label: string; tone?: Tone; solid?: boolean }) {
  const c = t.tone[tone];
  label = tr(label);
  return <View style={[s.badge, { backgroundColor: solid ? c.fg : c.bg }]}><Text numberOfLines={1} style={[s.badgeText, { color: solid ? t.color.surface : c.fg }]}>{label}</Text></View>;
}
/** Section title with an optional caption and a trailing element (count badge, small action). */
export function SectionHeader({ title, caption, trailing }: { title: string; caption?: string | null; trailing?: ReactNode }) {
  title = tr(title); caption = caption && tr(caption);
  return <View style={s.section}>
    <View style={{ flex: 1, gap: 2 }}><Text accessibilityRole="header" style={s.sectionTitle}>{title}</Text>{caption ? <Text style={s.caption}>{caption}</Text> : null}</View>
    {trailing}
  </View>;
}
/** Summary card for the one thing each tab is about: a flat white card with a small label, a title and inline stats. */
export function Hero({ eyebrow, title, subtitle, children }: { eyebrow?: string | null; title: string; subtitle?: string | null; children?: ReactNode }) {
  const band = useBand();
  eyebrow = eyebrow && tr(eyebrow); subtitle = subtitle && tr(subtitle);
  // 색 띠 안에서는 카드 없이 띠 위에 바로 글자를 둔다(흰 글자·옅은 보조 글자).
  return <View style={band ? s.heroOnBand : s.hero}>
    {eyebrow ? <Text style={[s.heroEyebrow, band && { color: band.muted }]}>{eyebrow}</Text> : null}
    <Text accessibilityRole="header" style={[s.heroTitle, band && { color: band.fg }]}>{title}</Text>
    {subtitle ? <Text style={[s.heroSubtitle, band && { color: band.muted }]}>{subtitle}</Text> : null}
    {children}
  </View>;
}
/** One fact inside a hero: value over a small label, separated from its neighbours by a hairline (no boxes). */
export function HeroStat({ value, label, wrap = false }: { value: string; label: string; wrap?: boolean }) {
  const band = useBand();
  value = tr(value); label = tr(label);
  return <View style={[s.heroStat, wrap && { flexGrow: 1, flexBasis: 'auto' }]}>
    <Text numberOfLines={wrap ? 0 : 1} style={[s.heroStatValue, band && { color: band.fg }]}>{value}</Text>
    <Text numberOfLines={wrap ? 0 : 2} style={[s.heroStatLabel, band && { color: band.muted }]}>{label}</Text>
  </View>;
}
/** Row of hero facts. Each fact after the first gets a hairline on its left (the first sits on the card's edge). */
export function HeroStats({ children }: { children: ReactNode }) {
  const items = Children.toArray(children);
  const band = useBand();
  const line = band ? { borderLeftColor: band.line } : null;
  return <View style={[s.heroStats, band && { borderTopColor: band.line }]}>{items.map((child, index) => <View key={index} style={[s.heroStatCell, index === 0 ? s.heroStatFirst : [s.heroStatNext, line]]}>{child}</View>)}</View>;
}
/** Tinted notice banner: traffic changes, pinned notices, safety. `icon` is a drawn line icon (never emoji) in the tone colour. */
export function Banner({ title, body, tone = 'amber', icon }: { title: string; body?: string | null; tone?: Tone; icon?: IconName }) {
  const c = t.tone[tone];
  title = tr(title); body = body && tr(body);
  return <View accessibilityRole="alert" style={[s.banner, { backgroundColor: c.bg, borderColor: `${c.fg}33` }]}>
    {icon ? <Icon name={icon} color={c.fg} size={20} /> : null}
    <View style={{ flex: 1, gap: 2 }}><Text style={[s.bannerTitle, { color: c.fg }]}>{title}</Text>{body ? <Text style={[s.bannerBody, { color: t.color.text }]}>{body}</Text> : null}</View>
  </View>;
}
/**
 * Small rounded tile used as a leading mark: a letter or number (`glyph`: gate letters, step numbers) or a drawn line
 * icon (`icon`). Emoji are not used anywhere in the app.
 */
export function IconBubble({ glyph, icon, tone = 'blue', size = 40 }: { glyph?: string; icon?: IconName; tone?: Tone; size?: number }) {
  return <View style={{ width: size, height: size, borderRadius: Math.round(size / 4), backgroundColor: t.tone[tone].bg, alignItems: 'center', justifyContent: 'center' }}>
    {icon ? <Icon name={icon} color={t.tone[tone].fg} size={Math.round(size * 0.55)} /> : <Text style={{ fontSize: Math.round(size * 0.42), color: t.tone[tone].fg, fontWeight: '700' }}>{glyph}</Text>}
  </View>;
}
/** Label/value line, e.g. 운영 10:00 ~ 20:00. */
export function Meta({ label, value }: { label: string; value: string }) {
  return <View style={s.meta}><Text style={s.metaLabel}>{tr(label)}</Text><Text style={s.metaValue}>{value}</Text></View>;
}
/** A glass search field with a leading glyph. */
export function SearchField({ value, onChangeText, placeholder, label, clearLabel }: { value: string; onChangeText: (value: string) => void; placeholder: string; label: string; clearLabel?: string }) {
  return <Glass radius={t.radii.field + 4} strength="strong" raised={false} style={s.searchWrap}>
    <Text style={s.searchGlyph}>⌕</Text>
    <TextInput accessibilityLabel={tr(label)} placeholder={tr(placeholder)} placeholderTextColor={clearLabel ? t.color.muted : t.color.faint} value={value} onChangeText={onChangeText} style={s.searchInput} />
    {clearLabel && value.length > 0 && <Pressable accessibilityRole="button" accessibilityLabel={clearLabel} onPress={() => onChangeText('')} style={s.searchClear}>
      <Text style={s.searchGlyph}>×</Text>
    </Pressable>}
  </Glass>;
}
/** A timeline slot: a fixed time column on the left, cards on the right (no rail or dots). `last` drops the gap below. */
export function TimelineSlot({ time, caption, last = false, children }: { time: string; caption?: string | null; last?: boolean; children: ReactNode }) {
  return <View style={[s.tlRow, !last && s.tlGap]}>
    <View style={s.tlRail}>
      <Text style={s.tlTime}>{time}</Text>
      {caption ? <Text style={s.tlCaption}>{tr(caption)}</Text> : null}
    </View>
    <View style={s.tlBody}>{children}</View>
  </View>;
}
/** Collapsible section so long rules (safety, items) do not stretch the page. Closed by default. `icon` draws a small tinted tile. */
export function Disclosure({ title, caption, icon, tone = 'navy', defaultOpen = false, children }: { title: string; caption?: string | null; icon?: IconName; tone?: Tone; defaultOpen?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  title = tr(title); caption = caption && tr(caption);
  return <Glass style={s.disclosure}>
    <Pressable accessibilityRole="button" accessibilityLabel={`${title} ${open ? '접기' : '펼치기'}`} accessibilityState={{ expanded: open }} onPress={() => setOpen((old) => !old)} style={s.disclosureHead}>
      {icon ? <IconBubble icon={icon} tone={tone} size={32} /> : null}
      <View style={{ flex: 1, gap: 1 }}><Text style={s.rowTitle}>{title}</Text>{caption ? <Text numberOfLines={2} style={s.caption}>{caption}</Text> : null}</View>
      <Text style={s.chevron}>{open ? '⌃' : '⌄'}</Text>
    </Pressable>
    {open && <View style={s.disclosureBody}>{children}</View>}
  </Glass>;
}
/** Bullet list for rules and notices. */
export function Bullets({ items }: { items: readonly string[] }) {
  // 불릿은 고정 폭 칸(16)에 두어, 여러 줄로 넘어가는 항목도 본문 시작선이 모두 같다(매달린 들여쓰기).
  return <View style={{ gap: 6 }}>{items.map((item, index) => <View key={`${index}:${item}`} style={{ flexDirection: 'row', alignItems: 'flex-start' }}><Text style={s.bullet}>•</Text><Text style={[s.body, { flex: 1, minWidth: 0 }]}>{tr(item)}</Text></View>)}</View>;
}
export function Divider() { return <View style={s.divider} />; }
export function Empty({ message }: { message: string }) { return <View style={s.empty}><Text style={s.emptyText}>{tr(message)}</Text></View>; }
export function Loading() { return <View accessibilityRole="progressbar" style={[s.cardFlat, { alignItems: 'center', paddingVertical: 28 }]}><ActivityIndicator color={t.color.primary} /><Body>안내를 불러오고 있습니다.</Body></View>; }
/** Interactive checklist with progress; `onProgress` lets a parent show the count. */
export function Checklist({ items, onProgress }: { items: readonly string[]; onProgress?: (done: number, total: number) => void }) {
  const [checked, setChecked] = useState<string[]>([]);
  useEffect(() => { onProgress?.(checked.length, items.length); }, [checked.length, items.length, onProgress]);
  return <View style={{ gap: 2 }}>{items.map((item, index) => {
    const key = `${index}:${item}`;
    const on = checked.includes(key);
    return <Pressable key={key} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => setChecked((old) => old.includes(key) ? old.filter((x) => x !== key) : [...old, key])} style={s.check}>
      <View style={[s.box, on && s.boxOn]}><Text style={s.boxMark}>{on ? '✓' : ''}</Text></View>
      <Text style={[s.body, { flex: 1, color: t.color.text }, on && { color: t.color.faint, textDecorationLine: 'line-through' }]}>{item}</Text>
    </Pressable>;
  })}</View>;
}
/**
 * Label + on/off switch (whole row is the touch target). `hint` is read by screen readers only; the row stays one line
 * unless a visible `description` is passed.
 */
export function SwitchRow({ label, description, hint, value, onChange, disabled = false }: { label: string; description?: string; hint?: string; value: boolean; onChange: (value: boolean) => void; disabled?: boolean }) {
  label = tr(label); description = description && tr(description);
  const note = description ?? (hint && tr(hint));
  return <Pressable accessibilityRole="switch" accessibilityLabel={label} {...(note ? { accessibilityHint: note } : {})} accessibilityState={{ checked: value, disabled }} disabled={disabled} onPress={() => onChange(!value)}
    style={[s.toggleRow, disabled && { opacity: 0.5 }]}>
    {description ? <View style={s.toggleCopy}><Text style={s.toggleText}>{label}</Text><Text style={s.toggleDesc}>{description}</Text></View>
      : <Text style={s.toggleText}>{label}</Text>}
    <View style={[s.track, value && s.trackOn]}><View style={[s.knob, value && s.knobOn]} /></View>
  </Pressable>;
}
/** Thin progress bar (0–1). */
export function Progress({ value, tone = 'blue' }: { value: number; tone?: Tone }) {
  const ratio = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  return <View style={s.progressTrack}><View style={[s.progressFill, { width: `${Math.round(ratio * 100)}%` as `${number}%`, backgroundColor: t.tone[tone].fg }]} /></View>;
}
export const s = themedStyles((t) => ({
  page: { flex: 1, backgroundColor: t.color.bg, overflow: 'hidden' }, scroll: { flex: 1, backgroundColor: 'transparent' },
  pageContent: { padding: t.space.md, gap: 12, paddingBottom: 40 },
  pageHeader: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, paddingTop: 4, paddingBottom: 4 },
  eyebrow: { fontSize: t.type.small, fontWeight: '500', color: t.color.muted },
  title: { fontSize: t.type.title, lineHeight: 30, fontWeight: '700', color: t.color.text, letterSpacing: -0.3 },
  subtitle: { fontSize: t.type.small, lineHeight: 19, color: t.color.muted, flexShrink: 1 },
  heading: { fontSize: 16, lineHeight: 22, fontWeight: '700', color: t.color.text, letterSpacing: -0.2 },
  body: { fontSize: 14, lineHeight: 21, color: t.color.muted, flexShrink: 1 },
  bodyStrong: { color: t.color.text, fontWeight: '600' },
  caption: { fontSize: t.type.micro, lineHeight: 17, color: t.color.muted, flexShrink: 1 },
  card: { padding: 16, gap: 8 },
  cardFlat: { borderRadius: t.radii.card, backgroundColor: t.color.surface, padding: 16, gap: 8 },
  notice: { paddingVertical: 10, paddingHorizontal: 12, borderRadius: t.radii.button, backgroundColor: t.color.warningBg, borderWidth: 1, borderColor: t.color.warningBorder },
  warning: { fontSize: t.type.small, lineHeight: 19, color: t.color.warning },
  button: { minHeight: 48, paddingVertical: 12, paddingHorizontal: 16, borderRadius: t.radii.button, backgroundColor: t.color.primary, alignItems: 'center', justifyContent: 'center', minWidth: 0 },
  buttonCompact: { minHeight: 44, paddingVertical: 10, paddingHorizontal: 14 },
  buttonPressed: { backgroundColor: t.color.primaryPressed }, disabled: { opacity: 0.4 },
  secondary: { backgroundColor: t.color.soft }, ghost: { backgroundColor: t.color.surface, borderWidth: 1, borderColor: t.color.border }, secondaryPressed: { backgroundColor: t.color.softStrong },
  buttonText: { color: t.color.onPrimary, fontSize: t.type.body, fontWeight: '600', textAlign: 'center', flexShrink: 1, lineHeight: 21 },
  link: { color: t.color.primary, fontSize: 14, fontWeight: '600', textAlign: 'center', flexShrink: 1, lineHeight: 20 },
  cellRow: { flex: 1, minWidth: 0 }, cellStacked: { alignSelf: 'stretch' },
  chips: { gap: 8, paddingVertical: 2 },
  chip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: t.radii.pill, borderWidth: 1, borderColor: t.color.border, backgroundColor: t.color.surface },
  wrappedChips: { flexDirection: 'row', flexWrap: 'wrap' },
  selected: { backgroundColor: t.color.text, borderColor: t.color.text },
  chipText: { color: t.color.text, fontSize: 14, fontWeight: '500' }, chipTextSelected: { color: t.color.surface, fontWeight: '600' },
  segTrack: { padding: 3, backgroundColor: t.color.field }, segRow: { flexDirection: 'row', gap: 3 },
  seg: { flex: 1, minHeight: 44, minWidth: 0, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  segOn: { backgroundColor: t.color.surface, shadowColor: t.color.shadow, shadowOpacity: 0.08, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  segText: { fontSize: 14, fontWeight: '500', color: t.color.muted, textAlign: 'center' }, segTextOn: { color: t.color.text, fontWeight: '700' },
  badge: { alignSelf: 'flex-start', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, maxWidth: '100%' },
  badgeText: { fontSize: 12, lineHeight: 16, fontWeight: '600' },
  section: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingTop: 8, paddingHorizontal: 2 },
  sectionTitle: { fontSize: t.type.heading, lineHeight: 24, fontWeight: '700', color: t.color.text, letterSpacing: -0.2 },
  hero: { borderRadius: t.radii.hero, backgroundColor: t.color.surface, padding: 16, gap: 6 },
  heroOnBand: { gap: 6 },
  band: { gap: 14 },
  heroEyebrow: { fontSize: t.type.micro, fontWeight: '500', color: t.color.muted },
  heroTitle: { fontSize: 17, lineHeight: 24, fontWeight: '700', color: t.color.text, letterSpacing: -0.2 },
  heroSubtitle: { fontSize: t.type.small, lineHeight: 19, color: t.color.muted },
  heroStats: { flexDirection: 'row', marginTop: 6, paddingTop: 10, borderTopWidth: 1, borderTopColor: t.color.divider },
  heroStat: { flex: 1, minWidth: 0, gap: 2 },
  heroStatCell: { flexGrow: 1, flexShrink: 1, flexBasis: 'auto', minWidth: 0, flexDirection: 'row' },
  heroStatFirst: { paddingRight: 10 },
  heroStatNext: { paddingHorizontal: 10, borderLeftWidth: 1, borderLeftColor: t.color.divider },
  heroStatValue: { fontSize: 15, lineHeight: 21, fontWeight: '700', color: t.color.text },
  heroStatLabel: { fontSize: 12, lineHeight: 16, color: t.color.muted },
  banner: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', paddingVertical: 12, paddingHorizontal: 14, borderRadius: t.radii.card, borderWidth: 1 },
  bannerTitle: { fontSize: 14, lineHeight: 20, fontWeight: '700' }, bannerBody: { fontSize: 13, lineHeight: 19 },
  meta: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  metaLabel: { width: 64, fontSize: 13, lineHeight: 20, color: t.color.faint, fontWeight: '600' },
  metaValue: { flex: 1, fontSize: 14, lineHeight: 20, color: t.color.text, fontWeight: '600' },
  searchWrap: { flexDirection: 'row', alignItems: 'center', paddingLeft: 14, minHeight: 46 },
  searchGlyph: { fontSize: 18, color: t.color.faint, marginRight: 6 },
  searchClear: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  searchInput: { flex: 1, minHeight: 44, paddingRight: 14, paddingVertical: 10, fontSize: t.type.body, color: t.color.text, minWidth: 0 },
  tlRow: { flexDirection: 'row', gap: 12 },
  tlGap: { paddingBottom: 12 },
  tlRail: { width: 48, alignItems: 'flex-start', paddingTop: 14 },
  tlTime: { fontSize: 14, lineHeight: 20, fontWeight: '700', color: t.color.text, fontVariant: ['tabular-nums'] },
  tlCaption: { fontSize: 12, lineHeight: 16, color: t.color.muted },
  tlBody: { flex: 1, minWidth: 0, gap: 8 },
  disclosure: { overflow: 'hidden' },
  disclosureHead: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  disclosureBody: { paddingHorizontal: 16, paddingBottom: 16, gap: 10 },
  rowTitle: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: t.color.text },
  chevron: { fontSize: 18, color: t.color.faint, width: 20, textAlign: 'center' },
  bullet: { width: 16, fontSize: 14, lineHeight: 21, color: t.color.primary, fontWeight: '800' },
  divider: { height: 1, backgroundColor: t.color.divider },
  empty: { paddingVertical: 24, paddingHorizontal: 20, borderRadius: t.radii.card, backgroundColor: t.color.surface, alignItems: 'center' },
  emptyText: { fontSize: 14, lineHeight: 21, color: t.color.muted, textAlign: 'center' },
  input: { minHeight: 50, paddingHorizontal: 16, paddingVertical: 12, borderRadius: t.radii.field, borderWidth: 0, backgroundColor: t.color.field, fontSize: t.type.body, color: t.color.text, minWidth: 0 },
  check: { paddingVertical: 10, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12 },
  box: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: t.color.control, alignItems: 'center', justifyContent: 'center', backgroundColor: t.color.surface },
  boxOn: { backgroundColor: t.color.start, borderColor: t.color.start }, boxMark: { color: 'white', fontSize: 13, fontWeight: '800', lineHeight: 16 },
  progressTrack: { height: 6, borderRadius: 3, backgroundColor: t.color.field, overflow: 'hidden' },
  progressFill: { height: 6, borderRadius: 3 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 44 },
  toggleCopy: { flex: 1, minWidth: 0, gap: 2 },
  toggleText: { fontSize: 15, fontWeight: '600', color: t.color.text },
  toggleDesc: { fontSize: t.type.small, lineHeight: 19, color: t.color.muted },
  track: { width: 48, height: 28, borderRadius: 14, backgroundColor: t.color.control, padding: 3, justifyContent: 'center' },
  trackOn: { backgroundColor: t.color.primary },
  knob: { width: 22, height: 22, borderRadius: 11, backgroundColor: t.color.onSolid },
  knobOn: { alignSelf: 'flex-end' },
}));

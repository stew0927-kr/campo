/**
 * CAMPO design tokens — N2 palette. Light, map-first wayfinding look:
 * ink(#14202B) for text, one primary blue(#0B6BFF) for action and the route, sage(#2E8B6B) for map pins and
 * festival/booth emphasis, on a soft grey-green background. Menus and categories never get their own hue — they are
 * told apart by selected/unselected and hierarchy (weight, size, density) only. Status colors (amber/red/green) are
 * kept but desaturated; the map's start/end pins stay vivid green/red.
 * Shadows are reserved for elements that float above the map; page cards stay flat.
 * Every UI color lives here — screens reference these tokens instead of writing hex values.
 */
export const N2_THEME = {
  color: {
    bg: '#F6F7F6', surface: '#FFFFFF', sunken: '#EFF2F0',
    text: '#14202B', muted: '#65726F', faint: '#8C9896', disabled: '#A5AEAC',
    primary: '#0B6BFF', primaryPressed: '#0A5CDB', soft: '#E8F0FF', softStrong: '#D4E4FF', primaryLight: '#86B3FF',
    sage: '#2E8B6B', sageSoft: 'rgba(46, 139, 107, 0.12)',
    border: '#E2E7E5', borderStrong: '#D3DAD8', divider: '#EDF0EF',
    /** Neutral input/segment fill and the darker neutral of off-switch tracks, checkbox rims and the clear button. */
    field: '#EDF0EF', control: '#C3CCCA',
    start: '#10A85E', end: '#F2473F',
    warning: '#7A5A12', warningBg: '#FBF3E2', warningBorder: 'rgba(122, 90, 18, 0.14)',
    /** Amber for lines, bars and dots that must read on the map or a light card (steep-slope highlight, queue flow). */
    warningStrong: '#A8781C', warningMild: '#CDB176', warningBgOn: '#F5E6C2',
    scrim: 'rgba(20, 32, 43, 0.32)', inkOverlay: 'rgba(20, 32, 43, 0.9)', primaryHalo: 'rgba(11, 107, 255, 0.35)',
    /** Text/glyphs drawn on solid primary, ink, sage or brand fills. */
    onSolid: '#FFFFFF', onDarkDanger: '#F6CFCA',
    /** Label colour on a primary button (white here; dark ink in dark mode, whose primary is a light blue). */
    onPrimary: '#FFFFFF',
    /** Dark ink for pins and tags drawn on the map or a photo, which stay light in every mode. */
    ink: '#14202B',
    /** Shadow base (rgb 20, 32, 43); opacity is set by each shadow. */
    shadow: '#14202B',
    /** Grey alternative routes on the map and their label pill text. */
    altRoute: '#8A8F98', altRouteText: '#4A4F57',
    /** Map placeholder/frame behind tiles while they load, and the attribution / floating label backings. */
    mapFrame: '#E8EEE9', attributionBg: 'rgba(255, 255, 255, 0.87)', labelBg: 'rgba(255, 255, 255, 0.9)', labelDimBg: 'rgba(241, 243, 242, 0.7)',
    /** CAMPO 브랜드 네이비(앱 아이콘·스플래시 배경). 흰 글자 대비 약 8.9:1. */
    brand: '#0E4A84', onBrandMuted: 'rgba(255, 255, 255, 0.82)',
    /** Boot splash progress segment (matches the native splash/app icon art). */
    brandAccent: '#FFC21A',
    /** White text/track on the brand splash at decreasing emphasis. */
    onBrandSlogan: 'rgba(255, 255, 255, 0.86)', onBrandCaption: 'rgba(255, 255, 255, 0.78)', onBrandTrack: 'rgba(255, 255, 255, 0.22)',
  },
  /**
   * Facility glyph colors on the map (icon ring, glyph and the label's leading dot). A map legend needs the groups
   * apart, so these keep distinct hues, muted to N2 and each at least 4.5:1 on white (WCAG AA).
   * Start/end/primary stay reserved for endpoints and the current selection.
   */
  facility: {
    door: '#6C7A78', elevator: '#0E7490', stairs: '#8A6A1F', restroom: '#0A5CDB', entrance: '#2E8B6B', place: '#6C7A78', building: '#2A3A47',
  },
  /**
   * Campus overlay drawing on the map (plazas, walkways, ramps, stairs, building footprints, floor slabs, labels).
   * This is map art, not UI chrome: kept as drawn so the campus sketch matches the OSM base in `map/style.ts`.
   */
  mapArt: {
    plazaFill: '#E0E7EE', plazaLine: '#CFD6DF', walk: '#CAD4DF', ramp: '#C7DDD1', stairs: '#E1D0BA', stairTicks: '#B89E7E',
    buildingFill: '#E4EAF1', buildingFill3d: '#FCE9A8', buildingBorder: '#63788D', floorNetwork: '#708397',
    mask: '#000000', label: '#5C6672',
  },
  /**
   * Photo/roadview overlays: high-contrast black/white with a yellow photo marker so they read on any photo.
   * Kept as-is (photo marker and direction arrow colors); the dark roadview chrome follows ink.
   */
  photo: {
    black: '#000000', white: '#FFFFFF', marker: '#FFD400', thumbEdge: '#666666',
    darkBg: '#0F1922', darkRaised: '#1B2731', darkSub: '#D3DAD8', darkAccent: '#8FD9BC',
    /** Translucent bars, pills and buttons laid over a photo (ink-based darks, white edges/pressed states). */
    scrimTop: 'rgba(0, 0, 0, 0.55)', scrimBottom: 'rgba(0, 0, 0, 0.7)', button: 'rgba(0, 0, 0, 0.4)',
    pill: 'rgba(20, 32, 43, 0.8)', pillStrong: 'rgba(20, 32, 43, 0.85)', control: 'rgba(20, 32, 43, 0.72)',
    edge: 'rgba(255, 255, 255, 0.5)', edgeSoft: 'rgba(255, 255, 255, 0.4)', pressed: 'rgba(255, 255, 255, 0.25)', pressedStrong: 'rgba(255, 255, 255, 0.3)',
  },
  /**
   * Liquid Glass layer (content tabs). Translucent white over a soft primary/sage aura, a bright top rim and a hairline ink
   * edge. Opacity stays high (≥ 0.72) so ink text keeps AA contrast even where no real blur is available.
   */
  glass: {
    fill: 'rgba(255, 255, 255, 0.74)', fillStrong: 'rgba(255, 255, 255, 0.9)', fillSoft: 'rgba(255, 255, 255, 0.56)',
    blurFill: 'rgba(255, 255, 255, 0.5)', ghost: 'rgba(255, 255, 255, 0.7)', control: 'rgba(255, 255, 255, 0.8)', heroCell: 'rgba(255, 255, 255, 0.1)',
    /** Photo toggle knob cap on the primary track (off / on). */
    capEdge: 'rgba(255, 255, 255, 0.55)', capFill: 'rgba(255, 255, 255, 0.18)', capEdgeOn: 'rgba(255, 255, 255, 0.85)', capFillOn: 'rgba(255, 255, 255, 0.26)',
    rim: 'rgba(255, 255, 255, 0.95)', edge: 'rgba(20, 32, 43, 0.08)',
    track: 'rgba(20, 32, 43, 0.06)', tint: 'rgba(11, 107, 255, 0.08)', line: 'rgba(11, 107, 255, 0.18)',
    auraBlue: 'rgba(11, 107, 255, 0.14)', auraGreen: 'rgba(46, 139, 107, 0.10)', auraNavy: 'rgba(20, 32, 43, 0.06)',
    heroRim: 'rgba(255, 255, 255, 0.22)', heroGlow: 'rgba(11, 107, 255, 0.55)', heroGlow2: 'rgba(46, 139, 107, 0.32)', onHero: 'rgba(255, 255, 255, 0.76)',
  },
  /** Status tints for badges and banners (text color on a light tint of the same hue). Desaturated for N2. */
  tone: {
    blue: { fg: '#0B6BFF', bg: '#E8F0FF' }, green: { fg: '#237A55', bg: '#E7F2ED' }, red: { fg: '#B3372F', bg: '#FBEAE8' },
    amber: { fg: '#7A5A12', bg: '#FBF3E2' }, navy: { fg: '#14202B', bg: '#E9EEEC' }, neutral: { fg: '#65726F', bg: '#EEF1F0' },
  },
  /**
   * Coloured header bands (축제 탭 위쪽). `blue` = 한양 남색 띠(기본), `night` = 밤하늘 남색 + 라임(지금 공연 중 강조).
   * Every text colour here clears 4.5:1 on its band background.
   */
  band: {
    blue: { bg: '#0E4A84', fg: '#FFFFFF', muted: '#C9D8EA', tabOff: '#B3C7DE', line: 'rgba(255, 255, 255, 0.22)', track: 'rgba(255, 255, 255, 0.14)',
      segOn: '#FFFFFF', segOnText: '#0E4A84', accent: '#FFFFFF', accentText: '#0E4A84', liveCard: '#E8F0F8' },
    night: { bg: '#101B2D', fg: '#FFFFFF', muted: '#9AA8BD', tabOff: '#9AA8BD', line: '#24324A', track: '#1E2A40',
      segOn: '#D4F25C', segOnText: '#101B2D', accent: '#D4F25C', accentText: '#101B2D', liveCard: '#F4F9DE' },
  },
  space: { xs: 4, sm: 8, md: 16, lg: 24 },
  /** Radius follows hierarchy: floating pills > sheets > cards > buttons. Flat redesign: smaller, quieter corners. */
  radius: 12,
  radii: { pill: 999, sheet: 20, hero: 14, glass: 12, card: 12, button: 10, field: 10 },
  /** Type scale (flat redesign): page title 22, section 17, body 15, secondary 13, caption 12. */
  type: { display: 24, title: 22, heading: 17, body: 15, small: 13, micro: 12 },
} as const;

/** Deep-widened token shape: same keys as N2, any string/number values (so other palettes can fill it). */
type Widen<T> = T extends string ? string : T extends number ? number : { readonly [K in keyof T]: Widen<T[K]> };
export type Theme = Widen<typeof N2_THEME>;

/**
 * High-contrast palette (고대비). Same keys as N2; text is pure black, borders and status foregrounds are darker so
 * every pairing clears WCAG AA with room to spare, and glass fills are near-opaque white. Map art and photo overlays
 * only get darker where a line or label must stand out.
 */
export const HC_THEME: Theme = {
  color: {
    ...N2_THEME.color,
    bg: '#FFFFFF', surface: '#FFFFFF', sunken: '#EEF1F0',
    text: '#000000', muted: '#333D3B', faint: '#4A5452', disabled: '#6E7A78',
    primary: '#0046B8', primaryPressed: '#00378F', soft: '#DDE8FA', softStrong: '#C6D8F6', primaryLight: '#4F86DB',
    sage: '#1B6B4E', sageSoft: 'rgba(27, 107, 78, 0.16)',
    border: '#6E7A78', borderStrong: '#4A5452', divider: '#B9C2C0',
    field: '#E3E8E6', control: '#6E7A78',
    start: '#0A7A43', end: '#C01810',
    warning: '#5C4206', warningBg: '#F6E9CE', warningBorder: 'rgba(92, 66, 6, 0.4)',
    warningStrong: '#7A5A12', warningMild: '#A8781C', warningBgOn: '#EFD9A8',
    scrim: 'rgba(0, 0, 0, 0.45)', inkOverlay: 'rgba(0, 0, 0, 0.92)', primaryHalo: 'rgba(0, 70, 184, 0.4)',
    shadow: '#000000', ink: '#000000',
    altRoute: '#5F646C', altRouteText: '#2B2F35',
    attributionBg: 'rgba(255, 255, 255, 0.95)', labelBg: 'rgba(255, 255, 255, 0.96)', labelDimBg: 'rgba(241, 243, 242, 0.9)',
  },
  facility: {
    door: '#333D3B', elevator: '#0A5566', stairs: '#5C4206', restroom: '#0046B8', entrance: '#1B6B4E', place: '#333D3B', building: '#000000',
  },
  mapArt: { ...N2_THEME.mapArt, buildingBorder: '#3E4F60', floorNetwork: '#4A5A6B', label: '#2B333C' },
  photo: { ...N2_THEME.photo, pill: 'rgba(0, 0, 0, 0.88)', pillStrong: 'rgba(0, 0, 0, 0.92)', control: 'rgba(0, 0, 0, 0.82)' },
  glass: {
    ...N2_THEME.glass,
    fill: 'rgba(255, 255, 255, 0.92)', fillStrong: 'rgba(255, 255, 255, 0.97)', fillSoft: 'rgba(255, 255, 255, 0.92)',
    blurFill: 'rgba(255, 255, 255, 0.92)', ghost: 'rgba(255, 255, 255, 0.92)', control: 'rgba(255, 255, 255, 0.95)',
    edge: 'rgba(0, 0, 0, 0.35)', track: 'rgba(0, 0, 0, 0.1)', tint: 'rgba(0, 70, 184, 0.1)', line: 'rgba(0, 70, 184, 0.35)',
    auraBlue: 'rgba(0, 70, 184, 0.08)', auraGreen: 'rgba(27, 107, 78, 0.06)', auraNavy: 'rgba(0, 0, 0, 0.04)',
  },
  tone: {
    blue: { fg: '#0046B8', bg: '#DDE8FA' }, green: { fg: '#14603F', bg: '#DDEFE6' }, red: { fg: '#8E1A13', bg: '#F7DFDC' },
    amber: { fg: '#5C4206', bg: '#F6E9CE' }, navy: { fg: '#000000', bg: '#E3E8E6' }, neutral: { fg: '#333D3B', bg: '#E9EDEC' },
  },
  band: N2_THEME.band,
  space: N2_THEME.space,
  radius: N2_THEME.radius,
  radii: N2_THEME.radii,
  type: N2_THEME.type,
};

/**
 * Dark mode (다크 모드). Same keys as N2. Pages and cards turn dark navy-grey with light text; primary becomes a light
 * blue with dark labels on it (white on a blue light enough to read as a link on dark would fall below 4.5:1).
 * The map itself (OSM raster, facility glyphs, map art, photo overlays) stays light, so those groups keep N2 values and
 * pins drawn on it use `ink`. Every text pairing here clears WCAG AA.
 */
export const DARK_THEME: Theme = {
  color: {
    ...N2_THEME.color,
    bg: '#0F1720', surface: '#18222D', sunken: '#1F2A36',
    text: '#E8EEF2', muted: '#A3B0BB', faint: '#8794A0', disabled: '#5D6976',
    primary: '#5B9BFF', primaryPressed: '#4A8BF0', soft: '#1A2C47', softStrong: '#223A5E', primaryLight: '#86B3FF',
    sage: '#5CC097', sageSoft: 'rgba(92, 192, 151, 0.16)',
    border: '#2B3744', borderStrong: '#3A4756', divider: '#232E3A',
    field: '#222D39', control: '#4D5A68',
    warning: '#E8C877', warningBg: '#2E2712', warningBorder: 'rgba(232, 200, 119, 0.22)',
    scrim: 'rgba(0, 0, 0, 0.5)', primaryHalo: 'rgba(91, 155, 255, 0.35)',
    onPrimary: '#0B1520',
    shadow: '#000000',
  },
  facility: N2_THEME.facility,
  mapArt: N2_THEME.mapArt,
  photo: N2_THEME.photo,
  glass: {
    ...N2_THEME.glass,
    fill: 'rgba(24, 34, 45, 0.92)', fillStrong: 'rgba(24, 34, 45, 0.97)', fillSoft: 'rgba(24, 34, 45, 0.85)',
    blurFill: 'rgba(24, 34, 45, 0.85)', ghost: 'rgba(24, 34, 45, 0.9)', control: 'rgba(24, 34, 45, 0.95)',
    rim: 'rgba(255, 255, 255, 0.08)', edge: 'rgba(255, 255, 255, 0.1)', track: 'rgba(255, 255, 255, 0.08)',
    tint: 'rgba(91, 155, 255, 0.12)', line: 'rgba(91, 155, 255, 0.3)',
  },
  tone: {
    blue: { fg: '#86B3FF', bg: '#1A2C47' }, green: { fg: '#6FCF9F', bg: '#16302A' }, red: { fg: '#FF8A80', bg: '#3A1E1E' },
    amber: { fg: '#E8C877', bg: '#33290F' }, navy: { fg: '#E8EEF2', bg: '#26323E' }, neutral: { fg: '#A3B0BB', bg: '#222D39' },
  },
  band: {
    blue: { ...N2_THEME.band.blue, liveCard: '#1A2C47' },
    night: { ...N2_THEME.band.night, bg: '#0A121E', line: '#1E2A3C', liveCard: '#283218' },
  },
  space: N2_THEME.space,
  radius: N2_THEME.radius,
  radii: N2_THEME.radii,
  type: N2_THEME.type,
};

export type ThemeMode = 'n2' | 'hc' | 'dark';
let currentMode: ThemeMode = 'n2';
let largeText = false;

export function themeFor(mode: ThemeMode): Theme { return mode === 'hc' ? HC_THEME : mode === 'dark' ? DARK_THEME : N2_THEME; }
/** 고대비가 켜져 있으면 고대비(밝은 화면)가 다크 모드보다 우선한다. */
export function modeFor(settings: { highContrast: boolean; darkMode?: boolean }): ThemeMode {
  return settings.highContrast ? 'hc' : settings.darkMode ? 'dark' : 'n2';
}
export function getThemeMode(): ThemeMode { return currentMode; }
export function setThemeMode(mode: ThemeMode): void { currentMode = mode; }
/** 큰 글씨 모드. `themedStyles`가 켜져 있을 때 fontSize·lineHeight를 1.15배로 키운다. */
export function isLargeText(): boolean { return largeText; }
export function setLargeText(on: boolean): void { largeText = on; }

/**
 * The current mode's tokens. Each top-level group is an enumerable getter, so `theme.color.primary`,
 * `Object.keys(theme.color)` and `JSON.stringify(theme)` read whatever mode is active at that moment.
 * Read it while drawing (inline styles, or inside a `themedStyles` factory) for a mode switch to take effect.
 */
export const theme: Theme = Object.defineProperties({} as Theme, Object.fromEntries(
  (Object.keys(N2_THEME) as (keyof Theme)[]).map((key) => [key, { enumerable: true, get: () => themeFor(currentMode)[key] }]),
));

/** Floating elevation for map overlays only (search pill, FABs, sheets). */
/** Soft depth for glass cards in the content tabs (smaller than map overlays). */
export const depth = {
  get shadowColor() { return theme.color.shadow; }, shadowOpacity: 0.08, shadowRadius: 18, shadowOffset: { width: 0, height: 6 }, elevation: 2,
} as const;
export type Tone = keyof typeof theme.tone;

export const floating = {
  get shadowColor() { return theme.color.shadow; }, shadowOpacity: 0.14, shadowRadius: 14, shadowOffset: { width: 0, height: 4 }, elevation: 6,
} as const;

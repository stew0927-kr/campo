/**
 * CAMPO design tokens — N2 palette. Light, map-first wayfinding look:
 * ink(#14202B) for text, one primary blue(#0B6BFF) for action and the route, sage(#2E8B6B) for map pins and
 * festival/booth emphasis, on a soft grey-green background. Menus and categories never get their own hue — they are
 * told apart by selected/unselected and hierarchy (weight, size, density) only. Status colors (amber/red/green) are
 * kept but desaturated; the map's start/end pins stay vivid green/red.
 * Shadows are reserved for elements that float above the map; page cards stay flat.
 * Every UI color lives here — screens reference these tokens instead of writing hex values.
 */
export const theme = {
  color: {
    bg: '#F6F7F6', surface: '#FFFFFF', sunken: '#EFF2F0',
    text: '#14202B', muted: '#6C7A78', faint: '#8C9896', disabled: '#A5AEAC',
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
    amber: { fg: '#7A5A12', bg: '#FBF3E2' }, navy: { fg: '#14202B', bg: '#E9EEEC' }, neutral: { fg: '#6C7A78', bg: '#EEF1F0' },
  },
  space: { xs: 4, sm: 8, md: 16, lg: 24 },
  /** Radius follows hierarchy: floating pills > sheets > cards > buttons. */
  radius: 16,
  radii: { pill: 999, sheet: 24, hero: 28, glass: 22, card: 16, button: 12, field: 12 },
  type: { display: 30, title: 24, heading: 17, body: 15, small: 13, micro: 12 },
} as const;

/** Floating elevation for map overlays only (search pill, FABs, sheets). */
/** Soft depth for glass cards in the content tabs (smaller than map overlays). */
export const depth = {
  shadowColor: theme.color.shadow, shadowOpacity: 0.08, shadowRadius: 18, shadowOffset: { width: 0, height: 6 }, elevation: 2,
} as const;
export type Tone = keyof typeof theme.tone;

export const floating = {
  shadowColor: theme.color.shadow, shadowOpacity: 0.14, shadowRadius: 14, shadowOffset: { width: 0, height: 4 }, elevation: 6,
} as const;

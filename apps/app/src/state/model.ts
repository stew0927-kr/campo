import type { CampusPlace, TravelMode } from '../contracts.ts';
import type { CampusScope } from '../campus/scope.ts';
import type { CampusRuntime } from '../campus/types.ts';
import type { A11ySettings } from './deviceA11y.ts';

export const TABS = ['논술', '축제', '지도·길찾기', '학교행사', '내정보'] as const;
export type Tab = (typeof TABS)[number];
export type DefaultMode = Extract<TravelMode, 'shortest' | 'step_free' | 'wheelchair'>;
export interface Destination {
  key: string;
  name: string;
  searchTerm: string;
  nodeId: string | null;
  kind: 'place' | 'essay' | 'stall' | 'event' | 'stage';
  demo: boolean;
  /**
   * 이 목적지가 어느 지도 위의 지점인가. 축제 탭에서 만든 부스·게이트·동선 목적지만 'festival'이고,
   * 없거나 'base'면 일반 지도(hanyang-seoul)다. 지도 화면은 이 값으로 축제 지도(hanyang-seoul-festival)를 고른다.
   */
  campus?: CampusScope;
  locationLabel?: string;
  fromNodeId?: string | null;
  flow?: 'enter' | 'queue' | 'exit';
}
export interface RouteIntent { sequence: number; destination: Destination }
export interface AppState {
  tab: Tab;
  defaultMode: DefaultMode;
  favorites: Destination[];
  intent: RouteIntent | null;
  returnTab?: Exclude<Tab, '지도·길찾기'> | null;
  sequence: number;
  lastEstimate: { campus: CampusScope; nodeId: string; timeSec: number } | null;
  /** 접근성 설정(큰 글씨·고대비·동작 줄이기). App 루트가 이 값으로 테마 모드를 정한다. */
  a11y: A11ySettings;
}
// 가운데 탭(지도·길찾기)에서 시작한다. TABS의 순서(화면 배치용)와는 독립적으로 고정한다.
// a11y는 deviceA11y.ts의 DEFAULT_A11Y와 같은 값(순환 import를 피하려고 타입만 가져온다).
export const INITIAL_STATE: AppState = { tab: '지도·길찾기', defaultMode: 'shortest', favorites: [], intent: null, sequence: 0, lastEstimate: null,
  a11y: { largeText: false, highContrast: false, reduceMotion: false, darkMode: false, language: 'ko' } };
export type Action =
  | { type: 'tab'; tab: Tab }
  | { type: 'navigate'; destination: Destination }
  | { type: 'returnFromMap' }
  | { type: 'consumed'; sequence: number }
  | { type: 'mode'; mode: DefaultMode }
  | { type: 'favorite'; destination: Destination }
  | { type: 'setFavorite'; destination: Destination; saved: boolean }
  | { type: 'restoreFavorites'; favorites: Destination[] }
  | { type: 'clearEstimate' }
  | { type: 'estimate'; campus: CampusScope; nodeId: string; timeSec: number }
  | { type: 'a11y'; a11y: Partial<A11ySettings> };
export function appReducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'tab': return { ...state, tab: action.tab, returnTab: null, intent: null };
    case 'returnFromMap': return state.tab === '지도·길찾기' && state.returnTab
      ? { ...state, tab: state.returnTab, returnTab: null, intent: null } : state;
    case 'navigate': return { ...state, tab: '지도·길찾기',
      returnTab: state.tab === '지도·길찾기' ? null : state.tab,
      sequence: state.sequence + 1, intent: { sequence: state.sequence + 1, destination: action.destination } };
    case 'consumed': return state.intent?.sequence === action.sequence ? { ...state, intent: null } : state;
    case 'mode': return { ...state, defaultMode: action.mode, lastEstimate: null };
    case 'a11y': {
      const prev = state.a11y;
      const largeText = action.a11y.largeText ?? prev.largeText;
      const highContrast = action.a11y.highContrast ?? prev.highContrast;
      const reduceMotion = action.a11y.reduceMotion ?? prev.reduceMotion;
      const darkMode = action.a11y.darkMode ?? prev.darkMode;
      const language = action.a11y.language ?? prev.language;
      return largeText === prev.largeText && highContrast === prev.highContrast && reduceMotion === prev.reduceMotion && darkMode === prev.darkMode
        && language === prev.language ? state : { ...state, a11y: { largeText, highContrast, reduceMotion, darkMode, language } };
    }
    case 'clearEstimate': return state.lastEstimate === null ? state : { ...state, lastEstimate: null };
    case 'restoreFavorites': return { ...state, favorites: action.favorites };
    case 'favorite':
    case 'setFavorite': {
      const exists = state.favorites.some((item) => item.key === action.destination.key);
      const saved = action.type === 'setFavorite' ? action.saved : !exists;
      if (saved === exists) return state;
      const favorites = saved ? [...state.favorites, action.destination]
        : state.favorites.filter((item) => item.key !== action.destination.key);
      return { ...state, favorites };
    }
    case 'estimate': return Number.isFinite(action.timeSec) && action.timeSec >= 0 ? { ...state, lastEstimate: { campus: action.campus, nodeId: action.nodeId, timeSec: action.timeSec } } : state;
  }
}
export type DestinationResolution = { kind: 'selected'; place: CampusPlace } | { kind: 'search'; query: string; message: string };
export function resolveDestination(runtime: CampusRuntime | null, target: Destination): DestinationResolution {
  const node = target.nodeId ? runtime?.graph.nodes.get(target.nodeId) : null;
  if (node) {
    const place = runtime!.places.find((item) => item.id === node.id);
    return { kind: 'selected', place: place ?? { id: node.id, name: target.name, nodeType: node.properties.node_type,
      buildingId: node.properties.building_id, level: node.properties.level,
      lng: node.geometry.coordinates[0], lat: node.geometry.coordinates[1] } };
  }
  // A supplied stale id must never silently select an unrelated place with the same name.
  const exact = target.nodeId || (target.kind === 'stall' && target.campus === 'festival') ? [] : runtime?.places.filter((p) => p.name.trim() === target.searchTerm.trim()) ?? [];
  if (exact.length === 1) return { kind: 'selected', place: exact[0]! };
  return { kind: 'search', query: target.searchTerm, message: `${target.name}: 연결된 지도 지점이 아직 없습니다. 실제 목적지를 검색하거나 지도에서 직접 선택해 주세요.` };
}
export function placeDestination(place: CampusPlace, campus: CampusScope = 'base', locationLabel?: string): Destination {
  return {
    key: campus === 'festival' ? `place:festival:${place.id}` : `place:${place.id}`,
    name: place.name, searchTerm: place.name, nodeId: place.id, kind: 'place', demo: false,
    ...(campus === 'festival' ? { campus } : {}),
    ...(locationLabel ? { locationLabel } : {}),
  };
}

export interface IntentPlan {
  destination: DestinationResolution;
  start: CampusPlace | null;
  missingFlow: boolean;
}
export function planIntent(runtime: CampusRuntime | null, target: Destination): IntentPlan {
  const destination = resolveDestination(runtime, target);
  const start = target.fromNodeId ? resolveDestination(runtime, { ...target, nodeId: target.fromNodeId }) : null;
  return { destination, start: start?.kind === 'selected' ? start.place : null,
    missingFlow: Boolean(target.flow && target.flow !== 'queue' && (!target.fromNodeId || start?.kind !== 'selected')) };
}

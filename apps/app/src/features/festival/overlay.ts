// 축제 오버레이(게이트 색·대기열 줄·부스 블록)를 앱 지도에 그릴 모양으로 바꾸는 순수 모듈. React·지도 라이브러리를 쓰지 않는다.
// - 오버레이 파일을 앱 번들/서버 번들에서 찾아 core `parseFestivalOverlay`로 검사한다(서버 우선, 없으면 번들).
// - `overlayToFeatures`의 Feature에 지금 고른 게이트 기준 `dim`(0·1)과 저채도 색(`color_dim`)을 붙인다.
//   지도 레이어는 그 값으로 색·투명도를 바꿔, 고른 게이트의 줄만 선명하게 남긴다.
// - 게이트·대기열 목록(이름·색·길이)과, 검색에서 감출 축제 전용 지점 id를 만든다.
import { findFestivalPlace, overlayToFeatures, parseFestivalOverlay, queueLengthM, type FestivalOverlay, type OverlayFeature } from '@campo/core';
import type { Feature, FeatureCollection, Geometry } from 'geojson';
import type { BundledCampus } from '../../campus/types.ts';
import { FESTIVAL_OVERLAY_SHOW_DRAFT, FESTIVAL_SEARCH_ENABLED } from './config.ts';
import { theme } from '../../ui/theme.ts';

/** Fallback line color when the overlay data gives a queue/gate no color (data colors are used as-is otherwise). */
const NO_DATA_COLOR = theme.color.muted;

/** 축제 캠퍼스 폴더·서버(campus_map_files)에서 오버레이가 놓이는 경로. */
export const FESTIVAL_OVERLAY_PATH = 'festival-overlay.json';

export type FestivalOverlaySource = 'server' | 'bundled' | 'none';

export interface FestivalOverlayState {
  /** 스키마·뜻 검사를 통과한 오버레이. 없거나 문제가 있으면 null. */
  overlay: FestivalOverlay | null;
  /** `draft: true`(사람이 아직 확인하지 않음). */
  draft: boolean;
  /** 어디서 읽었는가. */
  source: FestivalOverlaySource;
  /** 한국어 문제 목록(비어 있으면 정상). */
  problems: string[];
}

export const EMPTY_OVERLAY_STATE: FestivalOverlayState = { overlay: null, draft: false, source: 'none', problems: [] };

export const OVERLAY_NOTICES = {
  unreadable: '축제 게이트·대기열 자료를 읽지 못했습니다. 지도에는 표시하지 않습니다.',
  missing: '축제 게이트·대기열 자료가 아직 없습니다.',
} as const;

/** 번들 안의 오버레이 파일 본문(없으면 null). */
export function overlayTextOf(bundle: BundledCampus | null | undefined): string | null {
  const file = bundle?.files?.find((item) => item.path === FESTIVAL_OVERLAY_PATH);
  return typeof file?.text === 'string' ? file.text : null;
}

/**
 * 오버레이를 읽는다. 서버 번들에 `festival-overlay.json`이 있으면 그것을, 없으면 앱 번들 것을 쓴다
 * (서버 지도에 오버레이가 아직 없어도 앱에 들어 있는 자료로 그린다).
 */
export function readFestivalOverlay(remote: BundledCampus | null | undefined, bundled: BundledCampus | null | undefined): FestivalOverlayState {
  const serverText = overlayTextOf(remote);
  const bundledText = overlayTextOf(bundled);
  const text = serverText ?? bundledText;
  if (text === null) return { ...EMPTY_OVERLAY_STATE, source: 'none' };
  const source: FestivalOverlaySource = serverText !== null ? 'server' : 'bundled';
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { overlay: null, draft: false, source, problems: [`${FESTIVAL_OVERLAY_PATH}: JSON으로 읽을 수 없습니다.`] };
  }
  const parsed = parseFestivalOverlay(json);
  return { overlay: parsed.overlay, draft: parsed.overlay?.draft === true, source, problems: parsed.problems };
}

/** 지도에 그릴 오버레이. 초안을 감추는 설정이면 null. */
export function drawnOverlay(state: FestivalOverlayState, showDraft: boolean = FESTIVAL_OVERLAY_SHOW_DRAFT): FestivalOverlay | null {
  if (state.overlay === null) return null;
  return state.draft && !showDraft ? null : state.overlay;
}

/** 화면에 한 줄로 띄울 안내(없으면 null). */
export function overlayNotice(state: FestivalOverlayState): string | null {
  if (state.overlay === null) return state.problems.length > 0 ? OVERLAY_NOTICES.unreadable : OVERLAY_NOTICES.missing;
  // 초안(draft)이어도 시트에 문구를 띄우지 않는다(실기기 피드백: 정보가 아닌 잔소리 문구). 감출지는 drawnOverlay 설정이 정한다.
  return null;
}

/* ---------- 저채도(비선택) 색 ---------- */

/**
 * 저채도 색의 채도 비율(1 = 원색, 0 = 회색). 고르지 않은 게이트는 거의 회색 잔상으로만 남긴다
 * (게이트끼리 아주 옅은 색 기운만 남아 서로 구분은 된다).
 */
export const DIM_SATURATION = 0.06;
/** 저채도 색을 흰색 쪽으로 섞는 비율(지도 배경 위에서 회색 잔상이 너무 진하지 않게). */
export const DIM_LIGHTEN = 0.22;

const clamp255 = (value: number) => Math.max(0, Math.min(255, Math.round(value)));
const hex2 = (value: number) => value.toString(16).padStart(2, '0').toUpperCase();

/**
 * 색의 채도를 낮추고 조금 밝게 만든다(#RRGGBB → #RRGGBB). 고르지 않은 게이트의 줄 색으로 쓴다.
 * 색이 아니면 받은 값을 그대로 돌려준다(지도가 잘못된 색으로 깨지지 않게).
 */
export function dimColor(color: string, saturation: number = DIM_SATURATION, lighten: number = DIM_LIGHTEN): string {
  const match = /^#([0-9a-f]{6})$/i.exec(color.trim());
  if (!match) return color;
  const value = parseInt(match[1]!, 16);
  const r = (value >> 16) & 255, g = (value >> 8) & 255, b = value & 255;
  // 회색으로 모으는 기준(사람 눈이 느끼는 밝기)과 채도 비율.
  const gray = 0.299 * r + 0.587 * g + 0.114 * b;
  const mix = (channel: number) => {
    const desaturated = gray + (channel - gray) * saturation;
    return clamp255(desaturated + (255 - desaturated) * lighten);
  };
  return `#${hex2(mix(r))}${hex2(mix(g))}${hex2(mix(b))}`;
}

/* ---------- 지도에 그릴 모양 ---------- */

/** 오버레이 Feature에 붙이는 앱 전용 속성. */
export interface FestivalFeatureProperties extends Record<string, unknown> {
  layer: OverlayFeature['properties']['layer'];
  color: string;
  /** 고르지 않은 게이트의 줄·블록 색(저채도). */
  color_dim: string;
  /** 1 = 지금 고르지 않은 게이트(저채도·반투명), 0 = 선명. */
  dim: 0 | 1;
  gate_id?: string;
  queue_id?: string;
  booth_id?: string;
  label?: string;
  category?: string;
  width_m?: number;
  dash_m?: number;
  gap_m?: number;
  dot_radius_m?: number;
  review?: boolean;
}

export type FestivalFeatureCollection = FeatureCollection<Geometry, FestivalFeatureProperties>;

export interface FestivalQueueView {
  id: string;
  gateId: string;
  label: string | null;
  /** 안내 이미지의 색 이름(주황·노랑·보라). */
  colorName: string | null;
  color: string;
  colorDim: string;
  /** 줄 길이(m). 점선(끊긴) 구간도 사람이 서는 거리라 그대로 더한다. */
  lengthM: number;
  fromNodeId: string | null;
  toNodeId: string | null;
  dim: boolean;
}

export interface FestivalGateView {
  id: string;
  label: string;
  zone: string | null;
  color: string;
  colorDim: string;
  nodeId: string | null;
  position: [number, number] | null;
  dim: boolean;
  /** 그 게이트로 이어지는 대기열(첫 줄). */
  queue: FestivalQueueView | null;
}

export interface FestivalOverlayFrame {
  overlay: FestivalOverlay | null;
  collection: FestivalFeatureCollection;
  gates: FestivalGateView[];
  queues: FestivalQueueView[];
  /** 지금 고른 게이트(없으면 null = 전체 보기). */
  selectedGateId: string | null;
  selected: FestivalGateView | null;
}

const EMPTY_COLLECTION: FestivalFeatureCollection = { type: 'FeatureCollection', features: [] };

/** 오버레이가 없거나 초안을 감출 때의 빈 모양. */
export const EMPTY_FRAME: FestivalOverlayFrame = { overlay: null, collection: EMPTY_COLLECTION, gates: [], queues: [], selectedGateId: null, selected: null };

/**
 * 지도에 그릴 Feature 모음과 게이트·대기열 목록.
 * `selectedGateId`가 있으면 그 게이트(와 그 대기열)만 선명하고 나머지는 `dim: 1`(저채도·반투명)이 된다.
 * 없으면 전부 선명하다(전체 보기).
 */
/**
 * 인라인 미니 지도가 맞출 축제 점들(장소 핀은 따로 더한다).
 * - focusBoothIds가 있고 오버레이 블록과 하나라도 맞으면 그 블록 꼭짓점만(상세 = 한 부스로 확대, 거른 목록 = 거른 블록들). 게이트는 넣지 않는다.
 * - 없거나 하나도 맞지 않으면 지금처럼 전체 배치(모든 블록 + 블록이 있을 때 게이트).
 */
export function festivalInlinePoints(overlay: Pick<FestivalOverlay, 'booths' | 'gates'> | null | undefined, focusBoothIds?: readonly string[] | null): { lng: number; lat: number }[] {
  if (!overlay) return [];
  const corners = (booths: FestivalOverlay['booths']) => booths.flatMap((booth) => (booth.polygon ?? []).map(([lng, lat]) => ({ lng: lng!, lat: lat! })));
  if (focusBoothIds && focusBoothIds.length > 0) {
    const ids = new Set(focusBoothIds);
    const focused = corners(overlay.booths.filter((booth) => ids.has(booth.id)));
    if (focused.length > 0) return focused;
  }
  const gates = overlay.booths.length
    ? overlay.gates.flatMap((gate) => gate.position ? [{ lng: gate.position[0], lat: gate.position[1] }] : [])
    : [];
  return [...gates, ...corners(overlay.booths)];
}

export function festivalOverlayFrame(overlay: FestivalOverlay | null, selectedGateId: string | null, focusBoothIds?: readonly string[] | null): FestivalOverlayFrame {
  if (!overlay) return EMPTY_FRAME;
  const selected = selectedGateId !== null && overlay.gates.some((gate) => gate.id === selectedGateId) ? selectedGateId : null;
  // 축제 탭 미니 지도: 고른 구역·부스 블록(focusBoothIds)만 선명하고 다른 블록·게이트·대기열은 저채도로 둔다.
  const focus = focusBoothIds && focusBoothIds.length > 0 ? new Set(focusBoothIds) : null;
  const isDim = (gateId: string | null | undefined) => focus !== null || (selected !== null && typeof gateId === 'string' && gateId !== selected);

  const queues: FestivalQueueView[] = overlay.queues.map((queue) => {
    const gate = overlay.gates.find((item) => item.id === queue.gate_id);
    const color = queue.color || gate?.color || NO_DATA_COLOR;
    return {
      id: queue.id,
      gateId: queue.gate_id,
      label: queue.label ?? null,
      colorName: queue.color_name ?? null,
      color,
      colorDim: dimColor(color),
      lengthM: Math.round(queueLengthM(queue)),
      fromNodeId: queue.from_node_id ?? null,
      toNodeId: queue.to_node_id ?? null,
      dim: isDim(queue.gate_id),
    };
  });

  const gates: FestivalGateView[] = overlay.gates.map((gate) => ({
    id: gate.id,
    label: gate.label,
    zone: gate.zone ?? null,
    color: gate.color,
    colorDim: dimColor(gate.color),
    nodeId: gate.node_id ?? null,
    position: gate.position ? [gate.position[0], gate.position[1]] : null,
    dim: isDim(gate.id),
    queue: queues.find((queue) => queue.gateId === gate.id) ?? null,
  }));

  const features: Feature<Geometry, FestivalFeatureProperties>[] = overlayToFeatures(overlay).features
    .filter((feature) => feature.geometry.coordinates.length > 0)
    .map((feature) => {
      const properties = feature.properties;
      const color = typeof properties.color === 'string' ? properties.color : NO_DATA_COLOR;
      // 부스 Feature에는 core가 gate_id를 넣지 않으므로 오버레이에서 그 부스의 게이트를 찾는다(게이트가 없으면 전체 공용).
      const boothGateId = properties.layer === 'festival-booth'
        ? overlay.booths.find((booth) => booth.id === properties.booth_id)?.gate_id ?? null
        : null;
      const gateId = properties.layer === 'festival-booth' ? boothGateId : properties.gate_id ?? null;
      const dim: 0 | 1 = focus !== null && properties.layer === 'festival-booth'
        ? (focus.has(String(properties.booth_id)) ? 0 : 1)
        : isDim(gateId) ? 1 : 0;
      return {
        type: 'Feature' as const,
        id: feature.id,
        geometry: feature.geometry as Geometry,
        properties: { ...properties, color, color_dim: dimColor(color), dim, ...(gateId !== null ? { gate_id: gateId } : {}) } as FestivalFeatureProperties,
      };
    });

  return {
    overlay,
    collection: { type: 'FeatureCollection', features },
    gates,
    queues,
    selectedGateId: selected,
    selected: gates.find((gate) => gate.id === selected) ?? null,
  };
}

/* ---------- 지점 id ↔ 게이트 ---------- */

/**
 * 지도 지점 id들로 그 게이트를 찾는다. 게이트 지점이면 그 게이트, 대기열의 시작·도착 지점이면 그 대기열의 게이트.
 * (축제 탭에서 "GATE A"나 "노랑 대기열"을 눌러 들어오면 경로의 출발·도착 지점이 이 id들이다.)
 */
export function gateIdForNodes(overlay: FestivalOverlay | null, nodeIds: readonly (string | null | undefined)[]): string | null {
  if (!overlay) return null;
  for (const nodeId of nodeIds) {
    if (typeof nodeId !== 'string' || nodeId === '') continue;
    const gate = overlay.gates.find((item) => item.node_id === nodeId);
    if (gate) return gate.id;
    const queue = overlay.queues.find((item) => item.from_node_id === nodeId || item.to_node_id === nodeId);
    if (queue) return queue.gate_id;
  }
  return null;
}

/** 경로의 출발·도착 한쪽(고른 장소의 지도 지점 id와 이름). */
export interface GateEndpoint {
  id?: string | null;
  name?: string | null;
}

/** 대기열 이름("보라 대기열", "신소재공학관·박물관 쪽 대기열", "프렌즈존 GATE C 대기열")으로 그 대기열의 게이트를 찾는다. */
export function gateIdForQueueName(overlay: FestivalOverlay | null, name: string | null | undefined): string | null {
  if (!overlay || !name) return null;
  const key = (text: string) => text.replace(/\s+/g, '').toLowerCase();
  const wanted = key(name);
  if (wanted === '') return null;
  for (const queue of overlay.queues) {
    const gate = overlay.gates.find((item) => item.id === queue.gate_id);
    const names = [
      queue.label,
      queue.color_name ? `${queue.color_name} 대기열` : null,
      gate ? `${gate.label} 대기열` : null,
      gate?.zone ? `${gate.zone} ${gate.label} 대기열` : null,
    ];
    if (names.some((item) => typeof item === 'string' && key(item) === wanted)) return queue.gate_id;
  }
  return null;
}

/**
 * 지금 경로가 강조할 게이트. 출발·도착(앞에 둔 것부터)이 **게이트나 그 대기열 지점 자체**일 때만 그 게이트를 돌려준다.
 *
 * - 이름이 축제 부스·무대·장소(게이트가 아닌 것)를 가리키면 그 끝은 보지 않는다. 지점이 없는 부스·무대는 가장 가까운
 *   바깥 보행 지점으로 길을 찾는데(festivalNodeFor), 그 지점이 하필 게이트·대기열 지점이어도 게이트를 고른 것이 아니다.
 * - 이름이 게이트("GATE C", "한양존 GATE A")·대기열("보라 대기열")이면 그 게이트.
 * - 그 밖에는 지점 id가 게이트 지점·대기열 시작/도착 지점일 때 그 게이트(지도에서 게이트 점을 고른 경우 등).
 * - 일반 건물·장소는 null — 모든 게이트·대기열이 원래 색으로 보인다.
 */
export function gateIdForRoute(overlay: FestivalOverlay | null, endpoints: readonly (GateEndpoint | null | undefined)[]): string | null {
  if (!overlay) return null;
  for (const endpoint of endpoints) {
    if (!endpoint) continue;
    const found = findFestivalPlace(overlay, endpoint.name);
    if (found && found.kind !== 'gate') continue;
    const byName = gateIdForName(overlay, [endpoint.name]) ?? gateIdForQueueName(overlay, endpoint.name);
    if (byName) return byName;
    const byNode = gateIdForNodes(overlay, [endpoint.id]);
    if (byNode) return byNode;
  }
  return null;
}

/** 오버레이가 가리키는 지도 지점(게이트·대기열 시작/도착) — 축제 때만 뜻이 있는 지점 id들. */
export function festivalOnlyPlaceIds(overlay: FestivalOverlay | null): ReadonlySet<string> {
  const ids = new Set<string>();
  if (!overlay) return ids;
  for (const gate of overlay.gates) if (typeof gate.node_id === 'string') ids.add(gate.node_id);
  for (const queue of overlay.queues) {
    if (typeof queue.from_node_id === 'string') ids.add(queue.from_node_id);
    if (typeof queue.to_node_id === 'string') ids.add(queue.to_node_id);
  }
  return ids;
}

/**
 * 선택 장소 핀(남색 원 + 흰 점)을 감출까. 축제 오버레이가 그려진 상태에서 지도의 게이트를 눌렀거나(`gateFocus`), 고른 장소가
 * 게이트·대기열 지점이면 감춘다: 핀이 게이트 원·이름표와 정확히 겹쳐 검은 점처럼 보인다. 다른 장소는 핀을 그대로 그린다.
 */
export function hidesSelectedPin(overlay: FestivalOverlay | null, gateFocus: string | null, selectedId: string | null | undefined): boolean {
  if (!overlay) return false;
  if (gateFocus !== null) return true;
  return typeof selectedId === 'string' && festivalOnlyPlaceIds(overlay).has(selectedId);
}

/**
 * 지도 검색에서 감출 지점 id. `enabled`(축제 시즌 스위치)가 false면 축제 전용 지점을 감춘다.
 * 감출 것이 없으면 null(검색은 그대로).
 */
export function festivalSearchExclusions(overlay: FestivalOverlay | null, enabled: boolean = FESTIVAL_SEARCH_ENABLED): ReadonlySet<string> | null {
  if (enabled) return null;
  const ids = festivalOnlyPlaceIds(overlay);
  return ids.size > 0 ? ids : null;
}

/* ---------- 축제 장소 이름 → 지도 지점 ---------- */

/** 길찾기 그래프에서 이 자리와 가장 가까운 바깥(건물 밖) 지점 id. 지점이 없으면 null. */
export function nearestOutdoorNodeId(
  nodes: ReadonlyMap<string, { geometry: { coordinates: readonly number[] }; properties: { building_id?: string | null } }> | null | undefined,
  position: readonly [number, number] | readonly number[] | null | undefined,
  maxM: number = 150,
): string | null {
  if (!nodes || !position || position.length < 2) return null;
  const [lng, lat] = [position[0]!, position[1]!];
  const kx = 111320 * Math.cos((lat * Math.PI) / 180);
  let best: string | null = null;
  let bestD = maxM;
  for (const [id, node] of nodes) {
    if (node.properties.building_id) continue;
    const c = node.geometry.coordinates;
    const d = Math.hypot((c[0]! - lng) * kx, (c[1]! - lat) * 110540);
    if (d <= bestD) { bestD = d; best = id; }
  }
  return best;
}

/**
 * 축제 탭에서 온 목적지의 지도 지점 id. 목적지에 지점이 있으면 그대로 쓰고, 없으면 오버레이의 장소·부스·게이트 이름
 * (목적지 이름·검색어와 괄호 앞뒤 이름: "메인 무대(노천극장)" → "메인 무대", "노천극장")으로 찾는다. 찾은 것에 지점이 없으면
 * 그 자리에서 가장 가까운 바깥 보행 지점을 쓴다. 못 찾으면 null(지도 검색으로 넘어간다).
 */
export function festivalNodeFor(
  overlay: FestivalOverlay | null,
  nodes: Parameters<typeof nearestOutdoorNodeId>[0],
  target: { nodeId: string | null; name: string; searchTerm: string },
): string | null {
  if (target.nodeId && nodes?.has(target.nodeId)) return target.nodeId;
  for (const name of [target.name, target.searchTerm]) {
    const found = findFestivalPlace(overlay, name);
    if (!found) continue;
    if (found.node_id && nodes?.has(found.node_id)) return found.node_id;
    const near = nearestOutdoorNodeId(nodes, found.position);
    if (near) return near;
  }
  return null;
}

/**
 * 장소 이름으로 게이트 찾기. 게이트에 지도 지점이 없어 좌표 장소(pointPlace)로 길을 찾은 경우에도
 * 경로 도착·출발 이름("한양존 GATE A" 등)으로 그 게이트를 강조할 수 있게 한다.
 */
export function gateIdForName(overlay: FestivalOverlay | null, names: readonly (string | null | undefined)[]): string | null {
  for (const name of names) {
    if (!name) continue;
    const found = findFestivalPlace(overlay, name);
    if (found?.kind === 'gate') return found.id;
    // "한양존 GATE A"처럼 구역 이름이 앞에 붙은 경우
    const gate = overlay?.gates.find((g) => g.zone && name.startsWith(`${g.zone} `) && findFestivalPlace(overlay, name.slice(g.zone.length + 1))?.id === g.id);
    if (gate) return gate.id;
  }
  return null;
}

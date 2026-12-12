// 축제 오버레이 파일: 검사, 지도에 그릴 Feature로 바꾸기, 길이·끝점 같은 기하 도우미, 파일로 저장할 때의 정렬.
// 순수 TypeScript다(React·Node 없음). 편집기(브라우저)와 앱, Node 테스트가 같은 함수를 쓴다.
import Ajv2020, { type ErrorObject, type ValidateFunction } from 'ajv/dist/2020.js';
import distance from '@turf/distance';
import schema from '../../../../data/schema/festival-overlay.schema.json' with { type: 'json' };
import type { Position } from '../types.ts';
import {
  BOOTH_CATEGORIES,
  BOOTH_COLORS,
  FESTIVAL_OVERLAY_FORMAT,
  QUEUE_DASH_M,
  QUEUE_DEFAULT_WIDTH_M,
  QUEUE_DOT_RADIUS_M,
  QUEUE_GAP_M,
  type FestivalGate,
  type FestivalOverlay,
  type FestivalQueue,
  type OverlayFeature,
  type OverlayFeatureCollection,
  type OverlayLayer,
  type QueueSegment,
} from './types.ts';

const ajv = new Ajv2020({ allErrors: true, strict: false });
const validateOverlaySchema = ajv.compile<FestivalOverlay>(schema);

/** 좌표를 파일에 쓸 때의 소수 자릿수. 1e-7도 ≈ 1 cm라 사람이 그린 모양에 충분하다. */
export const OVERLAY_DECIMALS = 7;
/** 부스 폴리곤이 닫혔다고 볼 거리(m). */
export const BOOTH_CLOSE_TOL_M = 0.05;

export interface OverlayParseResult {
  /** 스키마와 뜻을 모두 통과했을 때만 값이 있다. */
  overlay: FestivalOverlay | null;
  /** 한국어 문제 목록. 비어 있으면 통과다. */
  problems: string[];
}

/** 스키마 검사 + 뜻 검사(중복 id, 없는 게이트, 게이트 색 중복, 닫히지 않은 부스 폴리곤). */
export function parseFestivalOverlay(json: unknown): OverlayParseResult {
  if (!validateOverlaySchema(json)) {
    return { overlay: null, problems: (validateOverlaySchema.errors ?? []).map(describeAjvError) };
  }
  const overlay = json as FestivalOverlay;
  const problems = overlayProblems(overlay);
  return { overlay: problems.length === 0 ? overlay : null, problems };
}

/** 스키마는 말할 수 없는 뜻 문제만 본다(한국어). */
export function overlayProblems(overlay: FestivalOverlay): string[] {
  const problems: string[] = [];
  if (overlay.format !== FESTIVAL_OVERLAY_FORMAT) {
    problems.push(`format은 "${FESTIVAL_OVERLAY_FORMAT}"이어야 합니다. 지금 값: ${String(overlay.format)}`);
  }

  const gateIds = new Set<string>();
  const gateColors = new Map<string, string>();
  for (const gate of overlay.gates) {
    if (gateIds.has(gate.id)) problems.push(`게이트 id "${gate.id}"가 중복됩니다.`);
    gateIds.add(gate.id);
    const color = gate.color.toUpperCase();
    const first = gateColors.get(color);
    if (first !== undefined) {
      problems.push(`게이트 "${first}"와 "${gate.id}"의 색이 같습니다(${gate.color}). 게이트마다 다른 색을 주세요.`);
    } else {
      gateColors.set(color, gate.id);
    }
  }

  const queueIds = new Set<string>();
  for (const queue of overlay.queues) {
    if (queueIds.has(queue.id)) problems.push(`대기열 id "${queue.id}"가 중복됩니다.`);
    queueIds.add(queue.id);
    if (!gateIds.has(queue.gate_id)) {
      problems.push(`대기열 "${queue.id}"가 없는 게이트 "${queue.gate_id}"를 가리킵니다.`);
    }
    const gate = overlay.gates.find((g) => g.id === queue.gate_id);
    if (gate && gate.color.toUpperCase() !== queue.color.toUpperCase()) {
      problems.push(`대기열 "${queue.id}"의 색(${queue.color})이 그 게이트 "${gate.id}"의 색(${gate.color})과 다릅니다. 게이트 색으로 그려야 구분됩니다.`);
    }
    for (const [index, segment] of queue.segments.entries()) {
      if (segment.coordinates.length < 2) {
        problems.push(`대기열 "${queue.id}"의 ${index + 1}번째 구간(${segment.type})은 점이 2개 이상이어야 합니다.`);
      }
    }
  }

  const boothIds = new Set<string>();
  for (const booth of overlay.booths) {
    if (boothIds.has(booth.id)) problems.push(`부스 id "${booth.id}"가 중복됩니다.`);
    boothIds.add(booth.id);
    if (!boothRingClosed(booth.polygon)) {
      problems.push(`부스 "${booth.id}"의 폴리곤이 닫히지 않았습니다(첫 점과 끝 점이 같아야 합니다).`);
    } else if (boothAreaM2(booth.polygon) <= 0) {
      problems.push(`부스 "${booth.id}"의 폴리곤 넓이가 0입니다.`);
    }
    if (booth.gate_id != null && !gateIds.has(booth.gate_id)) {
      problems.push(`부스 "${booth.id}"가 없는 게이트 "${booth.gate_id}"를 가리킵니다.`);
    }
    if (booth.category !== undefined && !BOOTH_CATEGORIES.includes(booth.category)) {
      problems.push(`부스 "${booth.id}"의 종류 "${String(booth.category)}"를 모르겠습니다.`);
    }
  }
  const placeIds = new Set<string>();
  for (const place of overlay.places ?? []) {
    if (placeIds.has(place.id)) problems.push(`장소 id "${place.id}"가 중복됩니다.`);
    placeIds.add(place.id);
  }

  // 축제 전용 그래프 추가분(nodes/edges). 없으면 검사할 것이 없다.
  const nodeIds = new Set<string>();
  for (const node of overlay.nodes ?? []) {
    if (nodeIds.has(node.id)) problems.push(`지점(nodes) id "${node.id}"가 중복됩니다.`);
    nodeIds.add(node.id);
  }
  const edgeIds = new Set<string>();
  for (const edge of overlay.edges ?? []) {
    if (edgeIds.has(edge.id)) problems.push(`구간(edges) id "${edge.id}"가 중복됩니다.`);
    edgeIds.add(edge.id);
    if (nodeIds.has(edge.id)) problems.push(`구간 id "${edge.id}"가 지점(nodes) id와 같습니다. 서로 다른 id를 주세요.`);
    if (edge.from === edge.to) problems.push(`구간 "${edge.id}"의 시작과 끝이 같은 지점("${edge.from}")입니다.`);
  }
  return problems;
}

/** 이름 비교용: 공백·괄호·가운뎃점을 빼고 소문자로. "메인 무대(노천극장)" → "메인무대노천극장". */
export function festivalNameKey(text: string): string {
  return text.toLowerCase().replace(/[\s()（）[\]·.,_-]+/g, '');
}

/** "메인 무대(노천극장)" → ["메인 무대(노천극장)", "메인 무대", "노천극장"]: 괄호 앞뒤 이름도 따로 맞춘다. */
export function festivalNameVariants(text: string): string[] {
  const out = new Set<string>([text.trim()]);
  const m = /^(.*?)[(（]([^)）]*)[)）]\s*$/.exec(text.trim());
  if (m) {
    if (m[1]!.trim()) out.add(m[1]!.trim());
    if (m[2]!.trim()) out.add(m[2]!.trim());
  }
  return [...out].filter((v) => v !== '');
}

/**
 * 이름(무대 이름·부스 이름 등)으로 오버레이의 장소·부스·게이트를 찾는다. 장소 → 부스 → 게이트 순으로 보고,
 * 이름·별칭과 괄호 앞뒤 이름 중 하나라도 같으면(공백·괄호 무시) 그것이다. 못 찾으면 null.
 * 돌려주는 `position`은 장소·게이트의 자리 또는 부스 폴리곤의 가운데다.
 */
export function findFestivalPlace(
  overlay: Pick<FestivalOverlay, 'gates' | 'booths' | 'places'> | null,
  name: string | null | undefined,
): { kind: 'place' | 'booth' | 'gate'; id: string; label: string; node_id: string | null; position: Position | null } | null {
  if (!overlay || !name || name.trim() === '') return null;
  const wanted = new Set(festivalNameVariants(name).map(festivalNameKey));
  const hit = (...names: (string | null | undefined)[]) =>
    names.some((n) => typeof n === 'string' && festivalNameVariants(n).some((v) => wanted.has(festivalNameKey(v))));
  for (const place of overlay.places ?? []) {
    if (hit(place.label, ...(place.aliases ?? []), place.id)) {
      return { kind: 'place', id: place.id, label: place.label, node_id: place.node_id ?? null, position: place.position ?? null };
    }
  }
  for (const booth of overlay.booths) {
    if (hit(booth.name, booth.id)) {
      const ring = booth.polygon.slice(0, -1);
      const position: Position | null = ring.length > 0
        ? [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length]
        : null;
      return { kind: 'booth', id: booth.id, label: booth.name ?? booth.id, node_id: null, position };
    }
  }
  for (const gate of overlay.gates) {
    if (hit(gate.label, gate.id)) return { kind: 'gate', id: gate.id, label: gate.label, node_id: gate.node_id ?? null, position: gate.position ?? null };
  }
  return null;
}

/** 닫힌 링인가(첫 점과 끝 점이 BOOTH_CLOSE_TOL_M 안). */
export function boothRingClosed(polygon: readonly Position[]): boolean {
  if (polygon.length < 4) return false;
  const first = polygon[0]!;
  const last = polygon[polygon.length - 1]!;
  return distance(first, last, { units: 'meters' }) <= BOOTH_CLOSE_TOL_M;
}

/** 부스 폴리곤의 넓이(m²). 등각 국소 평면에서 계산한다. */
export function boothAreaM2(polygon: readonly Position[]): number {
  if (polygon.length < 4) return 0;
  const origin = polygon[0]!;
  const kx = 111320 * Math.cos((origin[1] * Math.PI) / 180);
  const ky = 110574;
  let sum = 0;
  for (let i = 0; i + 1 < polygon.length; i++) {
    const a = polygon[i]!;
    const b = polygon[i + 1]!;
    sum += (a[0] - origin[0]) * kx * ((b[1] - origin[1]) * ky) - (b[0] - origin[0]) * kx * ((a[1] - origin[1]) * ky);
  }
  return Math.abs(sum / 2);
}

/** 대기열의 구간을 이어 붙인 하나의 선(이음매의 중복 점은 뺀다). */
export function queuePolyline(queue: Pick<FestivalQueue, 'segments'>): Position[] {
  const points: Position[] = [];
  for (const segment of queue.segments) {
    for (const p of segment.coordinates) {
      const prev = points[points.length - 1];
      if (prev === undefined || distance(prev, p, { units: 'meters' }) > 1e-3) points.push(p);
    }
  }
  return points;
}

/** 대기열 줄의 길이(m). 점선 구간도 사람이 서는 거리라 그대로 더한다. */
export function queueLengthM(queue: Pick<FestivalQueue, 'segments'>): number {
  const line = queuePolyline(queue);
  let total = 0;
  for (let i = 1; i < line.length; i++) total += distance(line[i - 1]!, line[i]!, { units: 'meters' });
  return total;
}

/** 대기열의 시작(줄을 서기 시작하는 쪽)과 끝(게이트 쪽). */
export function queueEndpoints(queue: Pick<FestivalQueue, 'segments'>): { start: Position; end: Position } | null {
  const first = queue.segments[0]?.coordinates[0];
  const lastSegment = queue.segments[queue.segments.length - 1];
  const last = lastSegment?.coordinates[lastSegment.coordinates.length - 1];
  if (first === undefined || last === undefined) return null;
  return { start: first, end: last };
}

/** 대기열 구간의 유효 색(없으면 게이트 색). */
export function queueColor(overlay: Pick<FestivalOverlay, 'gates'>, queue: FestivalQueue): string {
  return queue.color || overlay.gates.find((g) => g.id === queue.gate_id)?.color || '#64748B';
}

/** 오버레이를 지도에 그릴 Feature 모음으로 바꾼다. 색·폭·점선 설정을 feature 속성으로 함께 준다. */
export function overlayToFeatures(overlay: FestivalOverlay): OverlayFeatureCollection {
  const features: OverlayFeature[] = [];
  for (const gate of overlay.gates) {
    // 지도 위 자리를 모르는 게이트는 그리지 않는다(0,0에 찍히는 일을 막는다).
    if (!gate.position) continue;
    const properties: OverlayFeature['properties'] = {
      layer: 'festival-gate',
      color: gate.color,
      label: gateLabel(gate),
      gate_id: gate.id,
    };
    features.push({
      type: 'Feature',
      id: `gate:${gate.id}`,
      geometry: { type: 'Point', coordinates: gate.position },
      properties,
    });
  }

  for (const queue of overlay.queues) {
    const color = queueColor(overlay, queue);
    for (const [index, segment] of queue.segments.entries()) {
      const base: OverlayFeature['properties'] = {
        layer: segment.type === 'line' ? 'festival-queue-line' : 'festival-queue-gap',
        color,
        queue_id: queue.id,
        gate_id: queue.gate_id,
      };
      if (queue.label != null) base.label = queue.label;
      if (segment.type === 'line') {
        base.width_m = queue.width_m ?? QUEUE_DEFAULT_WIDTH_M;
      } else {
        base.dash_m = segment.dash_m ?? QUEUE_DASH_M;
        base.gap_m = segment.gap_m ?? QUEUE_GAP_M;
        base.dot_radius_m = segment.dot_radius_m ?? QUEUE_DOT_RADIUS_M;
      }
      features.push({
        type: 'Feature',
        id: `queue:${queue.id}:${index}`,
        geometry: { type: 'LineString', coordinates: segment.coordinates },
        properties: base,
      });
      if (segment.type === 'dashed_gap') {
        for (const [dotIndex, point] of segment.coordinates.entries()) {
          features.push({
            type: 'Feature',
            id: `queue:${queue.id}:${index}:dot:${dotIndex}`,
            geometry: { type: 'Point', coordinates: point },
            properties: {
              layer: 'festival-queue-dot',
              color,
              queue_id: queue.id,
              gate_id: queue.gate_id,
              dot_radius_m: segment.dot_radius_m ?? QUEUE_DOT_RADIUS_M,
            },
          });
        }
      }
    }
  }

  for (const [index, booth] of overlay.booths.entries()) {
    const properties: OverlayFeature['properties'] = {
      layer: 'festival-booth',
      color: booth.color ?? BOOTH_COLORS[index % BOOTH_COLORS.length]!,
      booth_id: booth.id,
    };
    if (booth.name != null) properties.label = booth.name;
    if (booth.category !== undefined) properties.category = booth.category;
    if (booth.review === true) properties.review = true;
    features.push({
      type: 'Feature',
      id: `booth:${booth.id}`,
      geometry: { type: 'Polygon', coordinates: [closeBoothRing(booth.polygon)] },
      properties,
    });
  }
  return { type: 'FeatureCollection', features };
}

/** 게이트의 화면 이름: "한양존 GATE A". */
export function gateLabel(gate: FestivalGate): string {
  return gate.zone != null && gate.zone !== '' ? `${gate.zone} ${gate.label}` : gate.label;
}

/** 첫 점과 끝 점이 다르면 닫아 준다(지도 폴리곤은 닫힌 링이어야 한다). */
export function closeBoothRing(polygon: readonly Position[]): Position[] {
  if (polygon.length === 0) return [];
  const first = polygon[0]!;
  const last = polygon[polygon.length - 1]!;
  return distance(first, last, { units: 'meters' }) <= BOOTH_CLOSE_TOL_M ? [...polygon] : [...polygon, [...first]];
}

export interface OverlaySummary {
  gates: number;
  queues: number;
  booths: number;
  /** 대기열 길이 합(m). */
  queueLengthM: number;
  /** 점선(끊긴) 구간 수. */
  gaps: number;
  colors: Record<string, string>;
}

export function overlaySummary(overlay: FestivalOverlay): OverlaySummary {
  return {
    gates: overlay.gates.length,
    queues: overlay.queues.length,
    booths: overlay.booths.length,
    queueLengthM: Math.round(overlay.queues.reduce((sum, queue) => sum + queueLengthM(queue), 0)),
    gaps: overlay.queues.reduce((sum, queue) => sum + queue.segments.filter((s) => s.type === 'dashed_gap').length, 0),
    colors: Object.fromEntries(overlay.gates.map((gate) => [gate.id, gate.color])),
  };
}

/**
 * 파일로 저장할 텍스트. 사람이 읽고 diff를 볼 수 있게 키 순서를 고정하고, 좌표 배열은 한 줄에 둔다.
 * gates·queues·booths는 id 순으로 정렬하고 좌표는 OVERLAY_DECIMALS 자리로 자른다.
 */
export function formatFestivalOverlay(overlay: FestivalOverlay): string {
  return `${pretty(normalizeOverlay(overlay))}\n`;
}

/** 저장 전에 모양을 고정한다(정렬, 좌표 자릿수, 빈 선택 항목 정리). 값을 바꾸지는 않는다. */
export function normalizeOverlay(overlay: FestivalOverlay): FestivalOverlay {
  const byId = <T extends { id: string }>(items: readonly T[]): T[] => [...items].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return {
    format: FESTIVAL_OVERLAY_FORMAT,
    campus_id: overlay.campus_id,
    festival_id: overlay.festival_id ?? null,
    name: overlay.name ?? null,
    updated_at: overlay.updated_at ?? null,
    ...(overlay.draft === true ? { draft: true } : {}),
    gates: byId(overlay.gates).map((gate) => ({
      id: gate.id,
      label: gate.label,
      zone: gate.zone ?? null,
      color: gate.color.toUpperCase(),
      node_id: gate.node_id ?? null,
      position: gate.position ? roundPosition(gate.position) : null,
    })),
    queues: byId(overlay.queues).map((queue) => ({
      id: queue.id,
      gate_id: queue.gate_id,
      label: queue.label ?? null,
      color_name: queue.color_name ?? null,
      color: queue.color.toUpperCase(),
      width_m: queue.width_m ?? QUEUE_DEFAULT_WIDTH_M,
      from_node_id: queue.from_node_id ?? null,
      to_node_id: queue.to_node_id ?? null,
      segments: queue.segments.map((segment) => normalizeSegment(segment)),
    })),
    booths: byId(overlay.booths).map((booth) => ({
      id: booth.id,
      name: booth.name ?? null,
      category: booth.category ?? 'other',
      zone: booth.zone ?? null,
      gate_id: booth.gate_id ?? null,
      number: booth.number ?? null,
      color: booth.color ?? null,
      polygon: booth.polygon.map((p) => roundPosition(p)),
      ...(booth.review === true ? { review: true } : {}),
    })),
    ...((overlay.places ?? []).length > 0 ? {
      places: byId(overlay.places ?? []).map((place) => ({
        id: place.id,
        label: place.label,
        ...(place.aliases && place.aliases.length > 0 ? { aliases: [...place.aliases] } : {}),
        kind: place.kind ?? 'other',
        node_id: place.node_id ?? null,
        position: place.position ? roundPosition(place.position) : null,
        ...(place.note != null ? { note: place.note } : {}),
      })),
    } : {}),
    // 축제 전용 그래프 추가분은 길찾기 좌표라 자릿수를 자르지 않는다(base outdoor.geojson과 같은 값).
    ...((overlay.nodes ?? []).length > 0 ? {
      nodes: byId(overlay.nodes ?? []).map((node) => ({
        id: node.id,
        position: [node.position[0], node.position[1]] as Position,
        ...(node.name != null ? { name: node.name } : {}),
        ...(node.node_type != null ? { node_type: node.node_type } : {}),
      })),
    } : {}),
    ...((overlay.edges ?? []).length > 0 ? {
      edges: byId(overlay.edges ?? []).map((edge) => ({
        id: edge.id,
        from: edge.from,
        to: edge.to,
        coordinates: edge.coordinates.map((p) => [p[0], p[1]] as Position),
      })),
    } : {}),
    sources: (overlay.sources ?? []).map((source) => ({
      kind: source.kind,
      note: source.note ?? null,
      ...(source.photo ? { photo: { ...source.photo } } : {}),
      ...(source.anchors ? { anchors: source.anchors.map((a) => ({ image: [a.image[0], a.image[1]] as [number, number], map: roundPosition(a.map), ...(a.building_id != null ? { building_id: a.building_id } : {}) })) } : {}),
    })),
  };
}

function normalizeSegment(segment: QueueSegment): QueueSegment {
  const coordinates = segment.coordinates.map((p) => roundPosition(p));
  if (segment.type === 'line') {
    return { type: 'line', coordinates, ...(segment.note != null ? { note: segment.note } : {}) };
  }
  return {
    type: 'dashed_gap',
    coordinates,
    dot_radius_m: segment.dot_radius_m ?? QUEUE_DOT_RADIUS_M,
    dash_m: segment.dash_m ?? QUEUE_DASH_M,
    gap_m: segment.gap_m ?? QUEUE_GAP_M,
    ...(segment.note != null ? { note: segment.note } : {}),
  };
}

/** 좌표를 OVERLAY_DECIMALS 자리로 자른다. */
export function roundPosition(p: Position): Position {
  const f = 10 ** OVERLAY_DECIMALS;
  return [Math.round(p[0] * f) / f, Math.round(p[1] * f) / f];
}

/** 빈 오버레이(게이트만 있는 상태). 편집기에서 새로 시작할 때 쓴다. */
export function emptyOverlay(campusId: string, gates: FestivalGate[] = []): FestivalOverlay {
  return { format: FESTIVAL_OVERLAY_FORMAT, campus_id: campusId, gates, queues: [], booths: [], draft: true };
}

/** 이 파일이 오버레이 파일인가(다른 JSON과 구분). */
export function isFestivalOverlay(value: unknown): value is FestivalOverlay {
  return typeof value === 'object' && value !== null && (value as { format?: unknown }).format === FESTIVAL_OVERLAY_FORMAT;
}

function describeAjvError(error: ErrorObject): string {
  const path = error.instancePath === '' ? '(맨 위)' : error.instancePath;
  return `${path} ${error.message ?? '스키마에 맞지 않습니다.'}`;
}

function pretty(value: unknown, indent = 0): string {
  const pad = '  '.repeat(indent);
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    if (value.every((v) => typeof v === 'number')) return `[${value.join(',')}]`;
    return `[\n${value.map((v) => `${pad}  ${pretty(v, indent + 1)}`).join(',\n')}\n${pad}]`;
  }
  if (typeof value === 'object' && value !== null) {
    const entries = Object.entries(value).filter(([, v]) => v !== undefined);
    if (entries.length === 0) return '{}';
    return `{\n${entries.map(([k, v]) => `${pad}  ${JSON.stringify(k)}: ${pretty(v, indent + 1)}`).join(',\n')}\n${pad}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

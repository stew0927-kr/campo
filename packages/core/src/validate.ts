// Campus data checks (docs/SPEC.md §7, docs/v0.2/SPEC-v0.2.md §8).
import Ajv2020, { type ErrorObject, type ValidateFunction } from 'ajv/dist/2020.js';
import distance from '@turf/distance';
import schema from '../../../data/schema/campo.schema.json' with { type: 'json' };
import {
  ERROR_CODES as E,
  WARNING_CODES as W,
  type BuildingFeature,
  type CampoFeature,
  type CampusMeta,
  type EdgeFeature,
  type ErrorCode,
  type LoadedCampus,
  type NodeFeature,
  type Observation,
  type Override,
  type PlazaFeature,
  type Position,
  type ValidationIssue,
  type ValidationResult,
  type WarningCode,
  layerOf,
} from './types.ts';
import { CALIBRATION_FILE, CAMPUS_META_FILE, OVERRIDES_FILE } from './load.ts';
import { GRADE_CAUTION_MAX_PCT, isStepFreePassable } from './costs.ts';
import { EDGE_WIDTH_MAX_M, EDGE_WIDTH_MIN_M, isValidEdgeWidth } from './edgeWidth.ts';
import { outlineProblem } from './outline.ts';
import { plazaClusters, plazaHoleProblem, plazaRegionsOverlap, plazaRingProblem, plazaTouchesNetwork } from './plaza/geometry.ts';
import { plazaJoins } from './plaza/joins.ts';

/** Max distance (m) between an edge's line ends and its from/to nodes (§7 error 4). */
export const ENDPOINT_TOLERANCE_M = 1;

const ajv = new Ajv2020({ allErrors: true, strictTypes: false });
ajv.addSchema(schema);
const validateFeatureSchema = schemaFor<CampoFeature>('feature');
const validateMetaSchema = schemaFor<CampusMeta>('campus');
const validateOverridesSchema = schemaFor<Override[]>('overrides');
const validateObservationSchema = schemaFor<Observation>('observation');
const validateCalibrationSchema = schemaFor<Record<string, unknown>>('calibration');

function schemaFor<T>(def: string): ValidateFunction<T> {
  const fn = ajv.getSchema<T>(`${schema.$id}#/$defs/${def}`);
  if (!fn) throw new Error(`campo.schema.json has no $defs/${def}`);
  return fn as ValidateFunction<T>; // the schema has no $async, so validation is synchronous
}

/** Schema check for one feature (§7 error 1). */
export function isValidFeature(feature: unknown): feature is CampoFeature {
  return validateFeatureSchema(feature);
}

interface Located<F> {
  file: string;
  feature: F;
}

export interface ValidateOptions {
  /** The clock for W7 (expired overrides). Tests pass a fixed time. Default: now. */
  now?: Date;
}

/** E14: what the schema cannot say about map_limits. Why it is not usable (Korean), or false. */
export function mapLimitsProblem(meta: Pick<CampusMeta, 'center' | 'map_limits'>): string | false {
  const limits = meta.map_limits;
  if (!limits) return false;
  const [west, south, east, north] = limits.bounds;
  if (west >= east || south >= north) return 'map_limits.bounds는 [서, 남, 동, 북] 순서이고 서쪽이 동쪽보다, 남쪽이 북쪽보다 작아야 합니다.';
  const [lng, lat] = meta.center;
  if (lng < west || lng > east || lat < south || lat > north) return 'map_limits.bounds 안에 캠퍼스 중심(center)이 들어 있어야 합니다.';
  if (limits.min_zoom > limits.max_zoom) return 'map_limits.min_zoom은 max_zoom보다 클 수 없습니다.';
  return false;
}

export function validateCampus(campus: LoadedCampus, options: ValidateOptions = {}): ValidationResult {
  const errors: ValidationIssue<ErrorCode>[] = [];
  const warnings: ValidationIssue<WarningCode>[] = [];
  const error = (file: string, featureId: string | null, code: ErrorCode, message: string) =>
    errors.push({ file, featureId, code, message });
  const warn = (file: string, featureId: string | null, code: WarningCode, message: string) =>
    warnings.push({ file, featureId, code, message });

  // ---- 1. JSON Schema ----
  for (const { file, message } of campus.fileErrors) error(file, null, E.schema, message);

  if (campus.meta === undefined) {
    error(CAMPUS_META_FILE, null, E.schema, 'campus.json 파일이 없습니다.');
  } else if (isRecord(campus.meta) && campus.meta['schema_version'] === undefined) {
    error(CAMPUS_META_FILE, null, E.schema, 'campus.json에 schema_version이 없습니다. v0.1 데이터이면 npm run migrate를 먼저 돌려 주세요.');
  } else if (!validateMetaSchema(campus.meta)) {
    error(CAMPUS_META_FILE, null, E.schema, formatSchemaErrors(validateMetaSchema.errors));
  } else {
    const problem = mapLimitsProblem(campus.meta as CampusMeta);
    if (problem) error(CAMPUS_META_FILE, null, E.mapLimitsInvalid, problem);
  }

  let overrides: Override[] = [];
  if (campus.overrides !== undefined) {
    if (validateOverridesSchema(campus.overrides)) overrides = campus.overrides;
    else error(OVERRIDES_FILE, null, E.schema, formatSchemaErrors(validateOverridesSchema.errors));
  }

  if (campus.calibration !== undefined && !validateCalibrationSchema(campus.calibration)) {
    error(CALIBRATION_FILE, null, E.schema, formatSchemaErrors(validateCalibrationSchema.errors));
  }
  const observations: Located<Observation>[] = [];
  for (const { file, line, record } of campus.observations ?? []) {
    if (validateObservationSchema(record)) observations.push({ file, feature: record });
    else error(`${file}:${line}`, null, E.schema, formatSchemaErrors(validateObservationSchema.errors));
  }

  const valid: Located<CampoFeature>[] = [];
  /** Every id seen, valid or not, so a schema error does not cascade into dangling-ref errors. */
  const allIds = new Set<string>();
  const firstFileById = new Map<string, string>();

  for (const { file, feature } of campus.features) {
    const id = featureId(feature);
    if (!validateFeatureSchema(feature)) {
      error(file, id, E.schema, formatSchemaErrors(validateFeatureSchema.errors));
    }

    // ---- 2. Duplicate ids (whole campus) ----
    if (id !== null) {
      const first = firstFileById.get(id);
      if (first !== undefined) {
        error(file, id, E.duplicateId, `ID "${id}"가 중복됩니다. 처음 나온 파일: ${first}`);
        continue;
      }
      firstFileById.set(id, file);
      allIds.add(id);
    }
    if (isValidFeature(feature)) valid.push({ file, feature });

    // ---- E19. An edge's width_m is a number from 0.5 to 20 m. Checked on the raw feature, so a width the schema also
    // rejects still gets this plain message (the schema error alone does not say which field or range).
    const props = isRecord(feature) ? feature['properties'] : undefined;
    if (isRecord(props) && props['kind'] === 'edge' && 'width_m' in props && !isValidEdgeWidth(props['width_m'])) {
      error(file, id, E.edgeWidthInvalid,
        `길 폭(width_m)은 ${EDGE_WIDTH_MIN_M} m 이상 ${EDGE_WIDTH_MAX_M} m 이하의 숫자여야 합니다. 지금 값: ${JSON.stringify(props['width_m'])}`);
    }
  }

  const buildings = new Map<string, Located<BuildingFeature>>();
  const nodes = new Map<string, Located<NodeFeature>>();
  const edges: Located<EdgeFeature>[] = [];
  const plazas: Located<PlazaFeature>[] = [];
  for (const item of valid) {
    const f = item.feature;
    if (f.properties.kind === 'building') buildings.set(f.id, item as Located<BuildingFeature>);
    else if (f.properties.kind === 'node') nodes.set(f.id, item as Located<NodeFeature>);
    else if (f.properties.kind === 'edge') edges.push(item as Located<EdgeFeature>);
    else if (f.properties.kind === 'plaza') plazas.push(item as Located<PlazaFeature>);
    // Room outlines (kind "room") are only schema-checked for now.
  }

  const nonNodeIds = new Set([...buildings.keys(), ...edges.map((e) => e.feature.id)]);
  /** Edges whose both ends exist; the graph checks below only use these. */
  const linked: { file: string; edge: EdgeFeature; from: NodeFeature; to: NodeFeature }[] = [];

  for (const { file, feature: edge } of edges) {
    const p = edge.properties;

    // ---- 3. from/to must point at existing nodes ----
    const from = nodes.get(p.from);
    const to = nodes.get(p.to);
    for (const [end, ref, node] of [['from', p.from, from], ['to', p.to, to]] as const) {
      if (node) continue;
      if (!allIds.has(ref)) {
        error(file, edge.id, E.danglingRef, `${end}가 없는 지점 "${ref}"를 가리킵니다.`);
      } else if (nonNodeIds.has(ref)) {
        error(file, edge.id, E.danglingRef, `${end}가 지점이 아닌 Feature "${ref}"를 가리킵니다.`);
      }
      // Otherwise the target exists but failed the schema check, which is already reported.
    }
    if (!from || !to) continue;
    linked.push({ file, edge, from: from.feature, to: to.feature });

    // ---- E9 (I4): flat edges stay inside one scope; only portals and bridges cross ----
    if ((p.highway === 'footway' || p.highway === 'corridor') && p.edge_type !== 'portal' && p.edge_type !== 'bridge') {
      if (scopeOf(from.feature) !== scopeOf(to.feature)) {
        error(file, edge.id, E.flatEdgeCrossesScope,
          `평지 구간이 서로 다른 범위(${scopeOf(from.feature)} → ${scopeOf(to.feature)})를 잇습니다. 포탈이나 연결통로로 이어야 합니다.`);
      }
    }

    // ---- 4. Line ends must sit on the from/to nodes (elevators excepted) ----
    if (p.highway !== 'elevator') {
      const coords = edge.geometry.coordinates;
      const ends: [string, Position, NodeFeature][] = [
        ['시작', coords[0]!, from.feature],
        ['끝', coords[coords.length - 1]!, to.feature],
      ];
      for (const [label, pos, node] of ends) {
        const d = distance(pos, node.geometry.coordinates, { units: 'meters' });
        if (d > ENDPOINT_TOLERANCE_M) {
          error(file, edge.id, E.endpointMismatch,
            `선의 ${label}점이 지점 "${node.id}"에서 ${d.toFixed(1)}m 떨어져 있습니다(허용 ${ENDPOINT_TOLERANCE_M}m).`);
        }
      }
    }

    // ---- 6. Elevator / indoor stair levels must match their end nodes ----
    if (p.highway === 'elevator' || (p.highway === 'steps' && p.edge_type === 'indoor')) {
      const what = p.highway === 'elevator' ? '엘리베이터' : '계단';
      for (const [key, value, node] of [['level_from', p.level_from, from.feature], ['level_to', p.level_to, to.feature]] as const) {
        if (value === undefined) {
          error(file, edge.id, E.verticalLevelMismatch, `${what} 구간에 ${key}가 없습니다.`);
        } else if (value !== node.properties.level) {
          error(file, edge.id, E.verticalLevelMismatch,
            `${what} 구간의 ${key}(${value})가 지점 "${node.id}"의 level(${String(node.properties.level)})과 다릅니다.`);
        }
      }
    }
  }

  // ---- 5. Indoor node levels must exist in their building ----
  for (const { file, feature: node } of nodes.values()) {
    const { building_id, level } = node.properties;
    if (building_id === null) continue;
    const building = buildings.get(building_id);
    if (!building) {
      error(file, node.id, E.levelNotInBuilding, `building_id "${building_id}"인 건물이 없습니다.`);
    } else if (level !== null && !building.feature.properties.levels.includes(level)) {
      error(file, node.id, E.levelNotInBuilding,
        `level ${level}이 건물 "${building_id}"의 levels(${building.feature.properties.levels.join(', ')})에 없습니다.`);
    }
  }

  // ---- E15. A floor outline belongs to a level of the building and is closed rings of 4+ positions ----
  for (const { file, feature: building } of buildings.values()) {
    for (const [key, polygon] of Object.entries(building.properties.floor_outlines ?? {})) {
      const level = Number(key);
      if (!building.properties.levels.includes(level)) {
        error(file, building.id, E.floorOutlineInvalid, `floor_outlines의 "${key}"층이 건물의 levels(${building.properties.levels.join(', ')})에 없습니다.`);
        continue;
      }
      const problem = outlineProblem(polygon);
      if (problem) error(file, building.id, E.floorOutlineInvalid, `floor_outlines "${key}": ${problem}`);
    }
  }

  // ---- E16 / E17. Plaza rings: closed, 4+ positions, not crossing themselves; holes inside, 0.1 m clear, apart ----
  /** Plazas whose rings are usable, for the checks below. Plazas may touch and overlap: they are then linked (no E18 any more). */
  const goodPlazas: Located<PlazaFeature>[] = [];
  for (const item of plazas) {
    const rings = item.feature.geometry.coordinates;
    const ringProblem = plazaRingProblem(rings);
    if (ringProblem) {
      error(item.file, item.feature.id, E.plazaRingInvalid, ringProblem);
      continue;
    }
    const holeProblem = plazaHoleProblem(rings);
    if (holeProblem) {
      error(item.file, item.feature.id, E.plazaHoleInvalid, holeProblem);
      continue;
    }
    goodPlazas.push(item);
  }
  // ---- 7. Every ground level needs an entrance ----
  for (const { file, feature: building } of buildings.values()) {
    for (const level of building.properties.ground_levels) {
      const hasEntrance = [...nodes.values()].some(({ feature: n }) =>
        n.properties.node_type === 'entrance' && n.properties.building_id === building.id && n.properties.level === level);
      if (!hasEntrance) {
        error(file, building.id, E.groundLevelWithoutEntrance, `지면에 닿는 ${level}층에 출입구(entrance) 지점이 없습니다.`);
      }
    }
  }

  // ---- 8. Every entrance needs a portal edge ----
  // Use every portal edge, even one with a broken far end: that is error 3's job, not this one's.
  const portalEnds = new Set<string>();
  for (const { feature: edge } of edges) {
    if (edge.properties.edge_type === 'portal') {
      portalEnds.add(edge.properties.from);
      portalEnds.add(edge.properties.to);
    }
  }
  for (const { file, feature: node } of nodes.values()) {
    if (node.properties.node_type === 'entrance' && !portalEnds.has(node.id)) {
      error(file, node.id, E.entranceWithoutPortal, '출입구가 포탈 구간으로 바깥 지점과 이어지지 않았습니다.');
    }
  }

  // ---- Warnings ----
  // A plaza joins the points on it and the ends of the outdoor ways crossing it, as routing does (plaza/joins.ts):
  // all of them for W1 / W2, only through step-free ways for W4. Only points and ways of the plaza's layer (layerOf) join it.
  const joinsOf = (accept: (edge: EdgeFeature) => boolean): string[][] => (goodPlazas.length === 0 ? [] : plazaJoins(
    goodPlazas.map(({ feature: p }) => ({ id: p.id, polygon: p.geometry.coordinates, layer: layerOf(p.properties) })),
    [...nodes.values()].map(({ feature: n }) => ({
      id: n.id, coord: n.geometry.coordinates, outdoor: n.properties.building_id === null, layer: layerOf(n.properties),
    })),
    linked.filter(({ edge }) => edge.properties.edge_type !== 'indoor' && edge.properties.highway !== 'elevator' && accept(edge))
      .map(({ edge }) => ({ from: edge.properties.from, to: edge.properties.to, line: edge.geometry.coordinates, layer: layerOf(edge.properties) })),
  ));
  const plazaGroups = joinsOf(() => true);
  const neighbours = new Map<string, Set<string>>();
  for (const id of nodes.keys()) neighbours.set(id, new Set());
  for (const { from, to } of linked) {
    neighbours.get(from.id)!.add(to.id);
    neighbours.get(to.id)!.add(from.id);
  }
  for (const group of plazaGroups) {
    for (let i = 0; i + 1 < group.length; i++) {
      neighbours.get(group[i]!)!.add(group[i + 1]!);
      neighbours.get(group[i + 1]!)!.add(group[i]!);
    }
  }

  // W1. Nodes not used by any edge (a point a plaza joins to others is used: routes cross the plaza to it)
  const referenced = new Set<string>();
  for (const { feature: edge } of edges) {
    referenced.add(edge.properties.from);
    referenced.add(edge.properties.to);
  }
  for (const group of plazaGroups) for (const id of group) referenced.add(id);
  for (const { file, feature: node } of nodes.values()) {
    if (!referenced.has(node.id)) warn(file, node.id, W.isolatedNode, '어떤 구간에도 연결되지 않은 지점입니다.');
  }

  // W2. Graph pieces cut off from the rest (isolated single nodes are W1's job)
  const components = connectedComponents(neighbours).filter((c) => c.length > 1);
  if (components.length > 1) {
    components.sort((a, b) => b.length - a.length || (a[0]! < b[0]! ? -1 : 1));
    for (const component of components.slice(1)) {
      const first = component[0]!;
      warn(nodes.get(first)!.file, first, W.disconnectedComponent,
        `이 지점을 포함한 ${component.length}개 지점이 나머지 길과 끊겨 있습니다.`);
    }
  }

  // W3. needs_check list
  for (const { file, feature } of valid) {
    if (feature.properties.needs_check === true) warn(file, feature.id, W.needsCheck, '현장 확인이 필요합니다.');
  }

  // W4. Every classroom door should be reachable step-free from every poi
  const stepFreeNext = new Map<string, string[]>();
  for (const id of nodes.keys()) stepFreeNext.set(id, []);
  for (const { edge } of linked) {
    if (!isStepFreePassable(edge.properties)) continue;
    stepFreeNext.get(edge.properties.from)!.push(edge.properties.to);
    if (edge.properties.bidirectional) stepFreeNext.get(edge.properties.to)!.push(edge.properties.from);
  }
  // A plaza is flat ground with no step: its points reach each other both ways.
  for (const group of joinsOf((edge) => isStepFreePassable(edge.properties))) {
    for (const a of group) for (const b of group) if (a !== b) stepFreeNext.get(a)!.push(b);
  }
  const pois = [...nodes.values()].filter(({ feature: n }) => n.properties.node_type === 'poi');
  const doors = [...nodes.values()].filter(({ feature: n }) => isClassroomDoor(n));
  for (const { feature: poi } of pois) {
    const reachable = reach(poi.id, stepFreeNext);
    for (const { file, feature: door } of doors) {
      if (!reachable.has(door.id)) {
        warn(file, door.id, W.noStepFreeRoute,
          `"${label(poi)}"에서 "${label(door)}"까지 계단 없는 경로가 없습니다.`);
      }
    }
  }

  // ---- v0.2 checks (SPEC-v0.2 §8). Comparing levels is fine here: this is validation, not routing. ----
  const nodeList = [...nodes.values()];
  /** Edges touching each node, from the edges whose both ends exist. */
  const edgesAt = new Map<string, EdgeFeature[]>();
  for (const id of nodes.keys()) edgesAt.set(id, []);
  for (const { edge, from, to } of linked) {
    edgesAt.get(from.id)!.push(edge);
    edgesAt.get(to.id)!.push(edge);
  }
  const otherEnd = (edge: EdgeFeature, id: string): NodeFeature | undefined =>
    nodes.get(edge.properties.from === id ? edge.properties.to : edge.properties.from)?.feature;

  // E10. A restroom must be joined to the path network.
  for (const { file, feature: node } of nodeList) {
    if (node.properties.node_type === 'restroom' && edgesAt.get(node.id)!.length === 0) {
      error(file, node.id, E.restroomNotConnected, '화장실 지점이 어떤 구간에도 이어져 있지 않습니다.');
    }
  }

  // E11. Every elevator stop has an elevator_id, and one id means one elevator (stops joined by elevator edges).
  const stops = nodeList.filter(({ feature: n }) => n.properties.node_type === 'elevator_stop');
  const stopsById = new Map<string, Located<NodeFeature>[]>();
  for (const stop of stops) {
    const id = stop.feature.properties.elevator_id;
    if (id === undefined) {
      error(stop.file, stop.feature.id, E.elevatorIdMissing, '엘리베이터 정차 지점에 elevator_id가 없습니다.');
    } else {
      stopsById.set(id, [...(stopsById.get(id) ?? []), stop]);
    }
  }
  const stopIds = new Set(stops.map((s) => s.feature.id));
  const liftNext = new Map<string, string[]>();
  for (const id of stopIds) liftNext.set(id, []);
  // Every elevator edge joins its stops, schema-valid or not (only from / to are read):
  // a schema error on an elevator edge is reported once, as a schema error, not again as a split.
  for (const { feature } of campus.features) {
    const p = isRecord(feature) && isRecord(feature['properties']) ? feature['properties'] : null;
    if (p === null || p['kind'] !== 'edge' || p['highway'] !== 'elevator') continue;
    const { from, to } = p;
    if (typeof from === 'string' && typeof to === 'string' && stopIds.has(from) && stopIds.has(to)) {
      liftNext.get(from)!.push(to);
      liftNext.get(to)!.push(from);
    }
  }
  for (const [elevatorId, group] of [...stopsById].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const first = group[0]!;
    const joined = reach(first.feature.id, liftNext);
    const apart = group.filter((s) => !joined.has(s.feature.id));
    if (apart.length > 0) {
      error(first.file, first.feature.id, E.elevatorGroupSplit,
        `elevator_id "${elevatorId}"의 정차 지점 ${apart.map((s) => `"${s.feature.id}"`).join(', ')}이(가) 엘리베이터 구간으로 이어져 있지 않습니다.`);
    }

    // E9 (I5): the stops of one elevator share a shaft, so they sit at the same coordinate.
    const origin = first.feature.geometry.coordinates;
    for (const s of group.slice(1)) {
      const d = distance(origin, s.feature.geometry.coordinates, { units: 'meters' });
      if (d > ENDPOINT_TOLERANCE_M) {
        error(s.file, s.feature.id, E.elevatorStopsApart,
          `elevator_id "${elevatorId}"의 정차 지점이 "${first.feature.id}"에서 ${d.toFixed(1)}m 떨어져 있습니다(같은 승강로는 같은 자리여야 합니다).`);
      }
    }

    // W9. All stops on one level: nobody can ride it anywhere.
    const levels = new Set(group.map((s) => `${String(s.feature.properties.building_id)}/${String(s.feature.properties.level)}`));
    if (levels.size === 1) {
      warn(first.file, first.feature.id, W.elevatorSingleLevel, `elevator_id "${elevatorId}"의 정차 지점이 모두 같은 층입니다.`);
    }
  }

  // W8. A stop with only elevator edges: you can ride in but there is no way out.
  for (const { file, feature: node } of stops) {
    if (!edgesAt.get(node.id)!.some((e) => e.properties.highway !== 'elevator')) {
      warn(file, node.id, W.elevatorDeadEnd, '엘리베이터 정차 지점에 복도 쪽으로 이어진 구간이 없습니다(타기만 하고 내릴 곳이 없습니다).');
    }
  }

  // W5. A door should open onto a corridor.
  for (const { file, feature: node } of nodeList) {
    if (node.properties.node_type !== 'door') continue;
    const onCorridor = edgesAt.get(node.id)!.some((e) => otherEnd(e, node.id)?.properties.node_type === 'corridor');
    if (!onCorridor) warn(file, node.id, W.doorNotOnCorridor, '문이 복도와 이어져 있지 않습니다.');
  }

  // W6. One front door per room (room numbers repeat across buildings, so key by building too).
  const frontDoors = new Map<string, Located<NodeFeature>[]>();
  for (const door of nodeList) {
    const p = door.feature.properties;
    if (p.node_type !== 'door' || p.door_role !== 'front' || p.room_ref === undefined) continue;
    const key = `${String(p.building_id)}/${p.room_ref}`;
    frontDoors.set(key, [...(frontDoors.get(key) ?? []), door]);
  }
  for (const group of [...frontDoors.values()].filter((g) => g.length > 1)) {
    for (const { file, feature } of group.slice(1)) {
      warn(file, feature.id, W.duplicateFrontDoor,
        `호실 "${feature.properties.room_ref}"에 앞문(front)이 ${group.length}개 있습니다: ${group.map((d) => d.feature.id).join(', ')}`);
    }
  }

  // W7. Expired overrides should be cleaned out of overrides.json.
  const now = (options.now ?? new Date()).getTime();
  for (const o of overrides) {
    const until = Date.parse(o.until);
    if (Number.isNaN(until)) {
      error(OVERRIDES_FILE, o.feature_id, E.schema, `until "${o.until}"을(를) 시각으로 읽을 수 없습니다.`);
    } else if (until < now) {
      warn(OVERRIDES_FILE, o.feature_id, W.expiredOverride, `override(제보 ${o.report_id})가 ${o.until}에 만료되었습니다. 지워 주세요.`);
    }
  }

  // W14. An override must point at an existing feature.
  for (const o of overrides) {
    if (!allIds.has(o.feature_id)) {
      warn(OVERRIDES_FILE, o.feature_id, W.danglingOverride, `override(제보 ${o.report_id})가 없는 Feature "${o.feature_id}"을(를) 가리킵니다. overrides.json에서 이 항목을 지우세요.`);
    }
  }

  // E12. An escalator is a moving staircase: wheelchairs cannot ride it (SPEC-v0.2 2.7).
  for (const { file, edge } of linked) {
    if (edge.properties.highway === 'steps' && edge.properties.conveying !== undefined && edge.properties.step_free !== false) {
      error(file, edge.id, E.escalatorNotStepFree, '에스컬레이터(conveying이 있는 계단)의 step_free는 false여야 합니다.');
    }
  }

  // E13. An elevator edge joins two elevator stops; anything else cannot be expanded into a ride (the graph skips it).
  for (const { file, edge, from, to } of linked) {
    if (edge.properties.highway !== 'elevator') continue;
    if (from.properties.node_type !== 'elevator_stop' || to.properties.node_type !== 'elevator_stop') {
      error(file, edge.id, E.elevatorEdgeNotStops, '엘리베이터 구간의 양 끝이 엘리베이터 정차 지점이 아닙니다. 엘리베이터 도구로 다시 만드세요.');
    }
  }

  // W12. An indoor escalator should change floors. Outdoor ones have a single scope, so they are skipped
  // (a hill's height can only be checked once elevation data is joined).
  for (const { file, edge, from, to } of linked) {
    if (edge.properties.highway !== 'steps' || edge.properties.conveying === undefined) continue;
    if (from.properties.building_id === null || to.properties.building_id === null) continue;
    if (scopeOf(from) === scopeOf(to)) warn(file, edge.id, W.escalatorSameScope, '에스컬레이터가 같은 건물, 같은 층 안에서 끝납니다(층이 바뀌지 않습니다).');
  }

  // W13. A measurement must point at an existing edge or elevator.
  const edgeIds = new Set(edges.map((e) => e.feature.id));
  for (const { file, feature: o } of observations) {
    const id = o.target.slice(o.target.indexOf(':') + 1);
    const exists = o.target.startsWith('edge:') ? edgeIds.has(id) : stopsById.has(id);
    if (!exists) warn(file, null, W.observationUnknownTarget, `측정 대상 "${o.target}"이(가) 없는 구간 또는 엘리베이터입니다.`);
  }

  // W10. A bridge exists to join two buildings.
  for (const { file, edge, from, to } of linked) {
    if (edge.properties.edge_type === 'bridge' && from.properties.building_id === to.properties.building_id) {
      warn(file, edge.id, W.bridgeSameBuilding, '연결통로의 양 끝 지점이 같은 건물에 있습니다.');
    }
  }

  // W15. An edge checked to be level whose recomputed height difference is more than its σ: the site check or the
  // measurements are wrong (the solver holds flat_exact at σ 1 cm, so only strong evidence can pull it off zero).
  // W16. A ramp steeper than GRADE_CAUTION_MAX_PCT (8 %): too steep for a wheelchair ramp, check it on site.
  for (const { file, feature: edge } of edges) {
    const p = edge.properties;
    if (p.flat_exact === true && p.elev_diff_m !== undefined && p.elev_sigma_m !== undefined && Math.abs(p.elev_diff_m) > p.elev_sigma_m) {
      warn(file, edge.id, W.flatExactNotFlat,
        `평지로 확인한 구간인데 계산한 높이 차가 ${p.elev_diff_m.toFixed(2)}m(±${p.elev_sigma_m.toFixed(2)}m)입니다. 현장에서 평지인지 다시 확인해 주세요.`);
    }
    if (p.highway === 'ramp' && p.grade_pct !== undefined && Math.abs(p.grade_pct) > GRADE_CAUTION_MAX_PCT) {
      warn(file, edge.id, W.steepRamp, `경사로의 계산한 경사가 ${Math.abs(p.grade_pct).toFixed(1)}%로 ${GRADE_CAUTION_MAX_PCT}%를 넘습니다. 현장에서 확인해 주세요.`);
    }
  }

  // W17. A plaza that touches no outdoor node and no walkable outdoor edge, itself or through the plazas linked to it
  // (touching or overlapping, walked across by routing): a route cannot get on or off it.
  // (A simplified version of the routing contacts, kept here so the checks do not depend on routing.) Only nodes and ways
  // of the plaza's own layer (layerOf) touch it; plazas of different layers are never linked.
  const outdoorNodes = [...nodes.values()].filter(({ feature: n }) => n.properties.building_id === null)
    .map(({ feature: n }) => ({ at: n.geometry.coordinates, layer: layerOf(n.properties) }));
  const walkLines = edges
    .filter(({ feature: e }) => e.properties.highway !== 'elevator' && e.properties.edge_type !== 'indoor')
    .map(({ feature: e }) => ({ line: e.geometry.coordinates, layer: layerOf(e.properties) }));
  const touching = new Set(goodPlazas.filter(({ feature: p }) => {
    const layer = layerOf(p.properties);
    return plazaTouchesNetwork(
      p.geometry.coordinates,
      outdoorNodes.filter((n) => n.layer === layer).map((n) => n.at),
      walkLines.filter((w) => w.layer === layer).map((w) => w.line),
    );
  }).map(({ feature: p }) => p.id));
  const reached = new Set<string>();
  for (const group of plazaClusters(goodPlazas.map(({ feature: p }) => ({ id: p.id, polygon: p.geometry.coordinates, layer: layerOf(p.properties) })))) {
    if (group.some((id) => touching.has(id))) for (const id of group) reached.add(id);
  }
  for (const { file, feature: plaza } of goodPlazas) {
    if (!reached.has(plaza.id)) {
      warn(file, plaza.id, W.plazaNoContact, '평지가 어떤 길과도 닿지 않아 길찾기에서 이 평지를 지날 수 없습니다. 바깥 지점이나 구간을 평지(또는 맞닿은 평지)에 이어 주세요.');
    }
  }

  // W18. A plaza over a building: the solver keeps the building's pad, so the plaza is not flat there. The building's own
  // geometry is used, not a floor outline.
  for (const { file, feature: plaza } of goodPlazas) {
    for (const { feature: building } of buildings.values()) {
      if (plazaRegionsOverlap(plaza.geometry.coordinates, building.geometry.coordinates)) {
        warn(file, plaza.id, W.plazaOverlapsBuilding, `건물 "${building.properties.name}"(${building.properties.code})과 겹칩니다. 건물 자리에는 구멍을 뚫어 주세요.`);
      }
    }
  }

  return { errors, warnings };
}

/** "outdoor" or "건물id/층": the area an edge may stay in. */
function scopeOf(node: NodeFeature): string {
  const { building_id, level } = node.properties;
  return building_id === null ? 'outdoor' : `${building_id}/${String(level)}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A classroom door is a `door` node with a room name or number (§4.2). */
export function isClassroomDoor(node: NodeFeature): boolean {
  return node.properties.node_type === 'door' &&
    (node.properties.space_name !== undefined || node.properties.ref !== undefined);
}

function label(node: NodeFeature): string {
  return node.properties.space_name ?? node.properties.name ?? node.id;
}

function featureId(feature: unknown): string | null {
  if (typeof feature === 'object' && feature !== null && 'id' in feature && typeof feature.id === 'string') {
    return feature.id;
  }
  return null;
}

function reach(start: string, next: Map<string, string[]>): Set<string> {
  const seen = new Set([start]);
  const queue = [start];
  for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
    for (const n of next.get(id) ?? []) {
      if (!seen.has(n)) {
        seen.add(n);
        queue.push(n);
      }
    }
  }
  return seen;
}

/** Components of an undirected graph, each sorted by id. */
function connectedComponents(neighbours: Map<string, Set<string>>): string[][] {
  const next = new Map([...neighbours].map(([id, set]) => [id, [...set]]));
  const seen = new Set<string>();
  const result: string[][] = [];
  for (const start of [...next.keys()].sort()) {
    if (seen.has(start)) continue;
    const component = [...reach(start, next)].sort();
    for (const id of component) seen.add(id);
    result.push(component);
  }
  return result;
}

function formatSchemaErrors(errors: ErrorObject[] | null | undefined): string {
  if (!errors || errors.length === 0) return '스키마에 맞지 않습니다.';
  // if/then wrappers only say "must match then schema"; the real causes are listed alongside.
  const useful = errors.filter((e) => e.keyword !== 'if');
  const parts = [...new Set(useful.map((e) => `${e.instancePath || '/'} ${e.message ?? ''}`.trim()))];
  return `스키마에 맞지 않습니다: ${parts.join('; ')}`;
}

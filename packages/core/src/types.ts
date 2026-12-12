// TypeScript mirror of data/schema/campo.schema.json (docs/SPEC.md §4).
// If you change one, change the other, SPEC §4, the fixtures and the tests in the same PR.

/** [longitude, latitude] in EPSG:4326. */
export type Position = [number, number];

/** Building-internal floor number. 1F = 1, B1 = -1, never 0. */
export type Level = number;

export type Source = string;

/** The data format this code reads. campus.json carries it as schema_version; npm run migrate upgrades older data. */
export const SCHEMA_VERSION = '0.2';

export interface CampusMeta {
  id: string;
  schema_version: typeof SCHEMA_VERSION;
  name: string;
  center: Position;
  /** [west, south, east, north] */
  bbox: [number, number, number, number];
  /** How far the editor's map may be moved. Left out: not limited. Declared per campus so another university uses its own area. */
  map_limits?: MapLimits;
}

export interface MapLimits {
  /** [west, south, east, north]: the map cannot be panned out of it. Contains the campus centre (E14). */
  bounds: [number, number, number, number];
  min_zoom: number;
  max_zoom: number;
}

interface CommonProperties {
  source: Source;
  needs_check?: boolean;
  /** Revision counter, +1 on every change. Starts at 1 (SPEC-v0.2 §2.5). */
  rev: number;
}

export interface BuildingProperties extends CommonProperties {
  kind: 'building';
  name: string;
  code: string;
  levels: Level[];
  ground_levels: Level[];
  /** A footbridge registered as a one-level building (SPEC-v0.2 §2.6). */
  building_type?: 'bridge';
  /**
   * The outline of single floors where it differs from the building's own (the Feature geometry): a podium, a setback,
   * a basement wider than the tower. Key String(level), e.g. "-1", "3"; value Polygon coordinates (closed rings of 4+
   * positions). A floor without one uses the building geometry (getBuildingOutlineForLevel). Display only: routing never reads it.
   */
  floor_outlines?: Record<string, Position[][]>;
  ext?: {
    moct_bldg_id?: string;
    floor_height_m?: number;
    /**
     * 기반층: the height of the plinth under the listed floors, in floors (default 0; 0.5, 1, 2 … allowed), typed in by
     * hand. Drawn as one block under the stack when the 3D terrain is on (plinthFloors). Display only: routing never reads it.
     */
    plinth_floors?: number;
  };
}

export const NODE_TYPES = [
  'outdoor',
  'entrance',
  'door',
  'corridor',
  'elevator_stop',
  'stair_landing',
  'poi',
  'restroom',
] as const;
export type NodeType = (typeof NODE_TYPES)[number];

export interface NodeProperties extends CommonProperties {
  kind: 'node';
  node_type: NodeType;
  /** null for outdoor points */
  building_id: string | null;
  /** null for outdoor points */
  level: Level | null;
  name?: string;
  ref?: string;
  space_name?: string;
  /** Every stop of one elevator carries the same id, e.g. "A_elevA" (SPEC-v0.2 §2.2). */
  elevator_id?: string;
  /** Classroom number on a door (SPEC-v0.2 §2.4). */
  room_ref?: string;
  door_role?: DoorRole;
  /** restroom only (SPEC-v0.2 §2.3). */
  restroom_gender?: RestroomGender;
  wheelchair?: Wheelchair;
  changing_table?: boolean | null;
  /** When the point can be passed, e.g. "07:00-22:00", "24/7" (SPEC 4.2). Free text: shown to people, not read by routing. */
  hours?: string;
  /** A period it is closed, e.g. "2026-11-15~2026-11-30". */
  closed_period?: string;
  /** What it takes to get through, e.g. "상시개방", "학생증 태깅", "관리실 문의". */
  access_condition?: string;
  /** Points copied to other floors of one building share this id; the editor keeps the flat edges between them alike (SPEC 4.2). */
  sync_group?: string;
  /** 야외 층위. 정수, 없으면 0. 평지·지점·야외 구간의 자동 합류(평지 묶음·평지 접점)는 같은 layer끼리만 한다. 길찾기의 구간 그래프는 이 값을 보지 않는다. */
  layer?: number;
}

export const DOOR_ROLES = ['front', 'back', 'other'] as const;
export type DoorRole = (typeof DOOR_ROLES)[number];
export const RESTROOM_GENDERS = ['male', 'female', 'unisex', 'family'] as const;
export type RestroomGender = (typeof RESTROOM_GENDERS)[number];
export const WHEELCHAIR_VALUES = ['yes', 'limited', 'no', 'unknown'] as const;
export type Wheelchair = (typeof WHEELCHAIR_VALUES)[number];

export const HIGHWAYS = ['footway', 'steps', 'corridor', 'elevator', 'ramp'] as const;
export type Highway = (typeof HIGHWAYS)[number];

export const CONVEYING_VALUES = ['forward', 'backward', 'reversible'] as const;
export type Conveying = (typeof CONVEYING_VALUES)[number];

export const EDGE_TYPES =['outdoor', 'portal', 'indoor', 'bridge'] as const;
export type EdgeType = (typeof EDGE_TYPES)[number];

export interface EdgeProperties extends CommonProperties {
  kind: 'edge';
  highway: Highway;
  edge_type?: EdgeType;
  from: string;
  to: string;
  bidirectional: boolean;
  /** true: checked on site, no steps. false: steps or a sill. null: not known (SPEC-v0.2 §2.1). */
  step_free: boolean | null;
  level_from?: Level;
  level_to?: Level;
  step_count?: number;
  /** steps edges only: direction of travel from → to (SPEC-v0.2 §2.6). */
  incline?: 'up' | 'down';
  /** Indoor steps without step_count: seconds to climb the flight, 0 to 30. Missing means the default (SPEC-v0.2 3.1). */
  flight_sec?: number;
  /** Moving belt (escalator on highway=steps, moving walkway on footway / corridor). Direction relative to from → to (SPEC-v0.2 2.7). */
  conveying?: Conveying;
  covered?: boolean;
  hours?: string;
  building_from?: string;
  building_to?: string;
  // ---- Elevation (docs/ELEVATION_INTEGRATION.md). All optional: data without them routes as before. ----
  /** footway / corridor only: checked on site to be level. The height solver holds Δh = 0 hard; routing reads grade 0. */
  flat_exact?: boolean;
  /** 길 폭(m). 없으면 2.0. 실외 길의 지형 평탄화 폭이고 3D 리본의 폭. 0.5 to 20 (E19). wide-road 가중치(route/weights.ts)만 폭을 읽는다 (edgeWidth.ts). */
  width_m?: number;
  /**
   * The edge is a terrain break (a kerb, a retaining wall, a flight of outdoor steps): residual interpolation does not
   * smooth heights across it. Missing: outdoor steps count as one (edge_type 'outdoor' + highway 'steps'); false opts out.
   */
  is_breakline?: boolean;
  /** Derived by the elevation recompute: height of `to` minus height of `from`, metres. */
  elev_diff_m?: number;
  /** Derived: standard deviation of elev_diff_m, metres. */
  elev_sigma_m?: number;
  /** Derived: elev_diff_m over the plan length, percent, from → to (positive = uphill). */
  grade_pct?: number;
  /** 야외 층위. 정수, 없으면 0. 평지·지점·야외 구간의 자동 합류(평지 묶음·평지 접점)는 같은 layer끼리만 한다. 길찾기의 구간 그래프는 이 값을 보지 않는다. */
  layer?: number;
}

/** Edge properties written by the elevation recompute (setEdgeElevation), never by hand. */
export const DERIVED_ELEVATION_PROPS = ['elev_diff_m', 'elev_sigma_m', 'grade_pct'] as const;
export type DerivedElevationProp = (typeof DERIVED_ELEVATION_PROPS)[number];

export interface BuildingFeature {
  type: 'Feature';
  id: string;
  geometry: { type: 'Polygon'; coordinates: Position[][] };
  properties: BuildingProperties;
}

export interface NodeFeature {
  type: 'Feature';
  id: string;
  geometry: { type: 'Point'; coordinates: Position };
  properties: NodeProperties;
}

export interface EdgeFeature {
  type: 'Feature';
  id: string;
  geometry: { type: 'LineString'; coordinates: Position[] };
  properties: EdgeProperties;
}

/** A classroom outline. Optional input for the door macros (SPEC-v0.2 §2.4). */
export interface RoomProperties extends CommonProperties {
  kind: 'room';
  building_id: string;
  level: Level;
  name?: string;
  room_ref?: string;
}

export interface RoomFeature {
  type: 'Feature';
  id: string;
  geometry: { type: 'Polygon'; coordinates: Position[][] };
  properties: RoomProperties;
}

/** Surface of a plaza (평지). Display only: routing never reads it. */
export const PLAZA_SURFACES = ['paved', 'gravel', 'grass', 'deck', 'other'] as const;
export type PlazaSurface = (typeof PLAZA_SURFACES)[number];

/**
 * A flat ground area (평지, SPEC-v0.2 §2.8): an outline drawn on the map that the height solver v2 grades to one height.
 * Rings after the first are holes. Routing walks straight across it to where it meets the path network.
 */
export interface PlazaProperties extends CommonProperties {
  kind: 'plaza';
  name?: string;
  /** Display only. Routing never reads it. */
  surface?: PlazaSurface;
  /** Orthometric height (m). When set the solver holds the plaza at it (H_plaza). */
  fixed_height_m?: number;
  /** 야외 층위. 정수, 없으면 0. 평지·지점·야외 구간의 자동 합류(평지 묶음·평지 접점)는 같은 layer끼리만 한다. 길찾기의 구간 그래프는 이 값을 보지 않는다. */
  layer?: number;
}

/** Inclusive range of `layer` (schema and setProps). */
export const LAYER_MIN = -100;
export const LAYER_MAX = 100;

/**
 * The outdoor layer (야외 층위) of a plaza, node or edge: its `layer`, or 0 when missing. Every automatic plaza join
 * (plaza clusters, plaza contacts, plaza transfers) uses this one rule and joins only equal layers. Indoors the value
 * means nothing: a point in a building (building_id set) and an indoor / portal edge are always 0, whatever is written.
 */
export function layerOf(
  props: { layer?: number; building_id?: string | null; edge_type?: EdgeType } | undefined | null,
): number {
  if (!props) return 0;
  if (typeof props.building_id === 'string') return 0;
  if (props.edge_type === 'indoor' || props.edge_type === 'portal') return 0;
  return props.layer ?? 0;
}

export interface PlazaFeature {
  type: 'Feature';
  id: string;
  /** [outer, ...holes] */
  geometry: { type: 'Polygon'; coordinates: Position[][] };
  properties: PlazaProperties;
}

export type CampoFeature = BuildingFeature | NodeFeature | EdgeFeature | RoomFeature | PlazaFeature;

export interface CampoFeatureCollection {
  type: 'FeatureCollection';
  features: CampoFeature[];
}

// ---- Loading ----

/** A feature as read from disk, before validation. */
export interface LoadedFeature {
  /** Path relative to the campus folder, with forward slashes. */
  file: string;
  /** Unvalidated. Use validateCampus() / isValidFeature() before trusting its shape. */
  feature: unknown;
}

export interface LoadedFile {
  /** Path relative to the campus folder, with forward slashes. */
  path: string;
  /** File contents as text. */
  text: string;
}

/** A whole campus folder merged into one list of features. */
export interface LoadedCampus {
  /** Contents of campus.json, unvalidated. undefined when the file is missing. */
  meta: unknown;
  features: LoadedFeature[];
  /** Contents of overrides.json, unvalidated. undefined when the file is missing (SPEC-v0.2 §2.5). */
  overrides?: unknown;
  /** Lines of observations/*.jsonl, unvalidated, in file then line order (SPEC-v0.2 3.9). */
  observations?: LoadedObservation[];
  /** Contents of calibration.json, unvalidated. undefined when the file is missing. */
  calibration?: unknown;
  /** Files that could not be parsed as JSON or are not FeatureCollections. */
  fileErrors: { file: string; message: string }[];
}

export interface LoadedObservation {
  /** Path relative to the campus folder. */
  file: string;
  /** 1-based line number. */
  line: number;
  /** Unvalidated. */
  record: unknown;
}

// ---- Measured time calibration (SPEC-v0.2 3.9) ----

/** One line of observations/*.jsonl. No user, device or position fields on purpose. */
export interface Observation {
  /** "edge:<edge id>" or "elevator:<elevator_id>". */
  target: string;
  duration_sec: number;
  /** Edge targets: travelled as drawn (default) or against it. */
  direction?: 'forward' | 'backward';
  source: 'field' | 'app';
  /** ISO 8601 date-time with a time zone. */
  measured_at: string;
  note?: string;
}

export interface CalibrationEntry {
  prior_sec: number;
  median_sec: number;
  n: number;
  estimate_sec: number;
  /** yyyy-mm-dd */
  updated_at: string;
}

/** calibration.json: key is "edge:<id>", "edge:<id>#backward" or "elevator:<elevator_id>". */
export type Calibration = Record<string, CalibrationEntry>;

// ---- Validation ----

export const ERROR_CODES = {
  schema: 'schema',
  duplicateId: 'duplicate-id',
  danglingRef: 'dangling-ref',
  endpointMismatch: 'endpoint-mismatch',
  levelNotInBuilding: 'level-not-in-building',
  verticalLevelMismatch: 'vertical-level-mismatch',
  groundLevelWithoutEntrance: 'ground-level-without-entrance',
  entranceWithoutPortal: 'entrance-without-portal',
  /** E9 (I4): a flat edge joins two different scopes (outdoor, or building + level). */
  flatEdgeCrossesScope: 'flat-edge-crosses-scope',
  /** E9 (I5): stops of one elevator_id are not at the same coordinate. */
  elevatorStopsApart: 'elevator-stops-apart',
  /** E10 */
  restroomNotConnected: 'restroom-not-connected',
  /** E11 */
  elevatorIdMissing: 'elevator-id-missing',
  /** E11 */
  elevatorGroupSplit: 'elevator-group-split',
  /** E12 */
  escalatorNotStepFree: 'escalator-not-step-free',
  /** E13 */
  elevatorEdgeNotStops: 'elevator-edge-not-stops',
  /** E14: campus.json map_limits is not a usable area (bounds out of order, centre outside, min_zoom above max_zoom). */
  mapLimitsInvalid: 'map-limits-invalid',
  /** E15: a floor outline of a building is for a level it does not have, or a ring is not closed (4+ positions, first = last). */
  floorOutlineInvalid: 'floor-outline-invalid',
  /** E16: a plaza ring is not closed, has fewer than 4 positions, crosses itself, or the plaza has more than 500 positions. */
  plazaRingInvalid: 'plaza-ring-invalid',
  /** E17: a plaza hole leaves the outline, comes within 0.1 m of another ring, or overlaps another hole. */
  plazaHoleInvalid: 'plaza-hole-invalid',
  /** E19: an edge's width_m is not a finite number from 0.5 to 20 m (E18 was removed and is not reused). */
  edgeWidthInvalid: 'edge-width-invalid',
} as const;

export const WARNING_CODES = {
  isolatedNode: 'isolated-node',
  disconnectedComponent: 'disconnected-component',
  needsCheck: 'needs-check',
  noStepFreeRoute: 'no-step-free-route',
  /** W5 */
  doorNotOnCorridor: 'door-not-on-corridor',
  /** W6 */
  duplicateFrontDoor: 'duplicate-front-door',
  /** W7 */
  expiredOverride: 'expired-override',
  /** W8 */
  elevatorDeadEnd: 'elevator-dead-end',
  /** W9 */
  elevatorSingleLevel: 'elevator-single-level',
  /** W10 */
  bridgeSameBuilding: 'bridge-same-building',
  /** W12 */
  escalatorSameScope: 'escalator-same-scope',
  /** W13 */
  observationUnknownTarget: 'observation-unknown-target',
  /** W14 */
  danglingOverride: 'dangling-override',
  /** W15 */
  flatExactNotFlat: 'flat-exact-not-flat',
  /** W16 */
  steepRamp: 'steep-ramp',
  /** W17: a plaza touches no outdoor node and no walkable edge, itself or through linked plazas, so routes cannot cross it. */
  plazaNoContact: 'plaza-no-contact',
  /** W18: a plaza's solid area overlaps a building outline. */
  plazaOverlapsBuilding: 'plaza-overlaps-building',
} as const;

// ---- Overrides (SPEC-v0.2 §2.5) ----

/** A temporary state (broken elevator, blocked door) kept out of the map data. */
export interface Override {
  feature_id: string;
  /** What is wrong, e.g. "out_of_service". Free text until the report kinds are fixed (task 8). */
  status: string;
  /** Expiry, ISO 8601 date-time. */
  until: string;
  report_id: string;
}

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];
export type WarningCode = (typeof WARNING_CODES)[keyof typeof WARNING_CODES];

export interface ValidationIssue<C extends string = ErrorCode | WarningCode> {
  /** Path relative to the campus folder. */
  file: string;
  /** null when the problem is with the file itself. */
  featureId: string | null;
  code: C;
  /** Korean, polite form (shown in the editor's 검사 tab). */
  message: string;
}

export interface ValidationResult {
  errors: ValidationIssue<ErrorCode>[];
  warnings: ValidationIssue<WarningCode>[];
}

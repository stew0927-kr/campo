// 축제 오버레이(게이트 색·대기열 줄·부스 블록)의 타입. data/schema/festival-overlay.schema.json의 TypeScript 쪽이다.
// 둘 중 하나를 바꾸면 다른 하나와 테스트도 같은 PR에서 고친다.
//
// 이 파일의 자료는 지도 위에 그리는 표시 전용이다. 길찾기 그래프(data/campuses/<id>/outdoor.geojson의 지점·구간)에는
// 넣지 않는다. 대기열 줄은 사람이 걷는 길이 아니라 줄이 늘어선 모양이고, 길찾기는 보행로만 따라간다.
import type { Position } from '../types.ts';

/** 오버레이 파일 형식 이름. 파일의 format 값과 같아야 한다. */
export const FESTIVAL_OVERLAY_FORMAT = 'campo-festival-overlay/1';

/** 부스 종류. 앱·관리자 화면이 같은 이름을 쓴다(표시 문구는 화면에서 정한다). */
export const BOOTH_CATEGORIES = ['food', 'goods', 'game', 'experience', 'stage', 'info', 'emergency', 'other'] as const;
export type BoothCategory = (typeof BOOTH_CATEGORIES)[number];

/** 색이 정해지지 않은 부스에 차례로 쓰는 색. 게이트 색과 겹치지 않는 차분한 색만 둔다. */
export const BOOTH_COLORS = ['#0EA5E9', '#14B8A6', '#EC4899', '#84CC16', '#F43F5E', '#8B5CF6'] as const;

/** 대기열 실선의 기본 폭(m). 지도에 그리는 띠의 폭이다. */
export const QUEUE_DEFAULT_WIDTH_M = 3;
/** 점선 구간에서 점의 기본 반지름(m). */
export const QUEUE_DOT_RADIUS_M = 0.8;
/** 점선 구간의 기본 dash·gap 길이(m). */
export const QUEUE_DASH_M = 1.5;
export const QUEUE_GAP_M = 1.2;

export interface FestivalGate {
  id: string;
  label: string;
  zone?: string | null;
  /** 게이트를 구분하는 색(#RRGGBB). 같은 축제의 게이트끼리 달라야 한다. */
  color: string;
  /** 그 게이트의 지도 지점 id(길찾기 목적지). 없으면 null. */
  node_id?: string | null;
  position?: Position | null;
}

/**
 * 대기열 줄의 한 구간.
 * - `line`: 줄이 이어진 곳. 실선.
 * - `dashed_gap`: 통행 방해 등으로 줄이 끊긴 곳. 좌표마다 작은 점을 찍고 점 사이를 점선으로 잇는다.
 */
export interface QueueLineSegment {
  type: 'line';
  coordinates: Position[];
  note?: string | null;
}

export interface QueueGapSegment {
  type: 'dashed_gap';
  /** 점을 찍는 자리들(보통 두 끝). 점선은 이 점들을 차례로 잇는다. */
  coordinates: Position[];
  dot_radius_m?: number;
  dash_m?: number;
  gap_m?: number;
  note?: string | null;
}

export type QueueSegment = QueueLineSegment | QueueGapSegment;

export interface FestivalQueue {
  id: string;
  /** 어느 게이트로 이어지는 줄인가. gates의 id. */
  gate_id: string;
  label?: string | null;
  /** 안내 이미지의 색 이름(주황·노랑·보라 등). 있으면 화면에서 그대로 쓴다. */
  color_name?: string | null;
  /** 줄 색(#RRGGBB). 보통 그 게이트의 color와 같다. */
  color: string;
  width_m?: number;
  /** 줄이 시작하는 지도 지점(사람들이 줄을 서기 시작하는 곳). 없으면 null. */
  from_node_id?: string | null;
  /** 줄이 닿는 지도 지점(게이트). 없으면 null. */
  to_node_id?: string | null;
  segments: QueueSegment[];
}

export interface FestivalBooth {
  id: string;
  name?: string | null;
  category?: BoothCategory;
  zone?: string | null;
  gate_id?: string | null;
  /** 배치도의 부스 번호. */
  number?: number | null;
  color?: string | null;
  /** 닫힌 링(첫 점 = 끝 점)인 폴리곤. 네모난 블록이면 꼭짓점 4개 + 닫는 점. */
  polygon: Position[];
  /** 사진에서 자동으로 만든 초안이라 사람이 이름·종류를 확인해야 하면 true. */
  review?: boolean;
}

/**
 * 축제 장소(메인 무대 등). 길찾기 목적지를 이름으로 찾을 때 쓴다. 지도 지점이 없으면 `position`에서 가장 가까운 보행 지점을 쓴다.
 * 지도에는 그리지 않는다(이름·별칭과 자리만 가진다).
 */
export interface FestivalPlace {
  id: string;
  /** 화면에 보이는 이름. 예: 메인 무대(노천극장) */
  label: string;
  /** 검색·매칭에 함께 쓰는 다른 이름. 예: 노천극장, 메인 무대 */
  aliases?: string[];
  kind?: 'stage' | 'booth-zone' | 'other';
  node_id?: string | null;
  position?: Position | null;
  note?: string | null;
}

export interface PhotoAnchor {
  /** 사진 속 점 [x, y] 픽셀. */
  image: [number, number];
  /** 그 점에 대응하는 지도 좌표. */
  map: Position;
  /** 어느 건물의 모서리인가(있으면 기준으로 삼은 건물을 남긴다). */
  building_id?: string | null;
}

export interface PhotoSourceInfo {
  file?: string | null;
  width: number;
  height: number;
  captured_at?: string | null;
}

export interface FestivalOverlaySource {
  /** drawn: 편집기에서 그린 선을 옮김, photo: 사진에서 자동으로 만든 초안, manual: 손으로 채움. */
  kind: 'drawn' | 'photo' | 'manual';
  note?: string | null;
  photo?: PhotoSourceInfo | null;
  anchors?: PhotoAnchor[];
}

/** 축제에만 있는 보행 지점(게이트·대기열 시작). base outdoor.geojson에 node Feature로 합쳐진다. */
export interface FestivalGraphNode {
  id: string;
  position: Position;
  name?: string | null;
  node_type?: string | null;
}

/** 축제 지점을 base 보행망에 잇는 구간. from/to는 축제 지점이나 base 지점 id다. */
export interface FestivalGraphEdge {
  id: string;
  from: string;
  to: string;
  coordinates: Position[];
}

export interface FestivalOverlay {
  format: typeof FESTIVAL_OVERLAY_FORMAT;
  campus_id: string;
  festival_id?: string | null;
  name?: string | null;
  updated_at?: string | null;
  /** 사람이 편집기에서 확인하기 전의 초안이면 true. */
  draft?: boolean;
  gates: FestivalGate[];
  queues: FestivalQueue[];
  booths: FestivalBooth[];
  /** 메인 무대 등 이름으로 찾는 축제 장소(없어도 된다). */
  places?: FestivalPlace[];
  sources?: FestivalOverlaySource[];
  /** 축제에만 있는 지점(게이트·대기열 시작). base outdoor.geojson에 합쳐 길찾기 그래프를 만든다. */
  nodes?: FestivalGraphNode[];
  /** 축제 지점을 base 보행망에 잇는 구간. base outdoor.geojson에 합친다. */
  edges?: FestivalGraphEdge[];
}

/** 오버레이를 지도에 그릴 때 쓰는 레이어 이름. 색·폭은 feature의 속성으로 함께 준다. */
export type OverlayLayer = 'festival-gate' | 'festival-queue-line' | 'festival-queue-gap' | 'festival-queue-dot' | 'festival-booth';

/** 지도에 그리는 데 필요한 것만 담은 Feature. GeoJSON Feature와 같은 모양이다. */
export interface OverlayFeature {
  type: 'Feature';
  id: string;
  geometry:
    | { type: 'Point'; coordinates: Position }
    | { type: 'LineString'; coordinates: Position[] }
    | { type: 'Polygon'; coordinates: Position[][] };
  properties: {
    layer: OverlayLayer;
    color: string;
    /** 대기열·게이트 이름. */
    label?: string;
    gate_id?: string;
    queue_id?: string;
    booth_id?: string;
    category?: BoothCategory;
    /** 실선 띠의 폭(m). */
    width_m?: number;
    /** 점선 구간의 dash·gap(m)과 점 반지름(m). */
    dash_m?: number;
    gap_m?: number;
    dot_radius_m?: number;
    /** 사진 초안이라 확인이 필요함. */
    review?: boolean;
  };
}

export interface OverlayFeatureCollection {
  type: 'FeatureCollection';
  features: OverlayFeature[];
}

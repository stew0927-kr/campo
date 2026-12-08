// 축제 오버레이 레이어의 paint/filter. React·지도 라이브러리를 import하지 않아 Node 테스트에서 그대로 검사한다.
// - 색: feature의 `color`(선명) / `color_dim`(고르지 않은 게이트의 저채도 색), `dim`이 1이면 저채도·반투명.
// - 줄 폭·점 반지름: 오버레이의 미터 값을 지금 배율의 화면 픽셀로 바꾼다(core·편집기와 같은 방식).
//   `zoom`은 식의 맨 바깥 interpolate 입력으로만 쓴다(MapLibre 규칙).
import type { FeatureCollection, Geometry } from 'geojson';
import { theme } from '../../ui/theme.ts';

/** 이 위도·배율에서 화면 1px이 몇 m인가(웹 메르카토르, 512px 타일). */
export const metersPerPixel = (lat: number, zoom: number): number => (78271.517 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom;

/** 보간에 쓰는 배율 지점. */
export const ZOOM_STOPS = [12, 14, 16, 18, 20, 22] as const;

/**
 * 미터 값을 화면 픽셀로 그리는 줌 보간식. `at(pixelsPerMeter)`가 지점마다의 값을 만든다
 * (예: `['*', ['get', 'width_m'], px]`). 보간 안쪽에는 zoom을 넣지 않는다.
 */
export function zoomValue(lat: number, at: (pixelsPerMeter: number) => unknown): unknown[] {
  return ['interpolate', ['exponential', 2], ['zoom'], ...ZOOM_STOPS.flatMap((zoom) => [zoom, at(1 / metersPerPixel(lat, zoom))])];
}

/** `dim`이 1이면 저채도 색, 아니면 원색. */
export const FESTIVAL_COLOR = ['case', ['==', ['get', 'dim'], 1], ['get', 'color_dim'], ['get', 'color']] as const;
/** `dim`이 1이면 반투명. */
export const dimOpacity = (full: number, dimmed: number) => ['case', ['==', ['get', 'dim'], 1], dimmed, full] as const;
/** `dim`이 1이면 가늘게(회색 잔상처럼 뒤로 물러난다). */
export const DIM_WIDTH_FACTOR = ['case', ['==', ['get', 'dim'], 1], 0.6, 1] as const;

/**
 * 고르지 않은 게이트(dim: 1)의 불투명도. 색은 거의 회색(dimColor, DIM_SATURATION)이고, 여기 값으로 한 번 더 옅게 해
 * 고른 게이트와 그 대기열만 원래 색으로 선명하게 남긴다.
 */
export const DIM_OPACITY = { boothFill: 0.1, boothLine: 0.22, queueLine: 0.26, queueGap: 0.22, queueDot: 0.26, gate: 0.32, gateStroke: 0.5 } as const;

export const FESTIVAL_FILTERS = {
  booth: ['==', ['get', 'layer'], 'festival-booth'],
  queueLine: ['==', ['get', 'layer'], 'festival-queue-line'],
  queueGap: ['==', ['get', 'layer'], 'festival-queue-gap'],
  queueDot: ['==', ['get', 'layer'], 'festival-queue-dot'],
  gate: ['==', ['get', 'layer'], 'festival-gate'],
} as const;

/** 끊긴 곳(dashed_gap) 점선 무늬. MapLibre는 점선 길이를 feature마다 바꿀 수 없어 화면 픽셀 상수로 둔다(편집기와 같다). */
export const QUEUE_GAP_DASH: [number, number] = [2, 1.6];

/**
 * 축제 오버레이 레이어의 paint. 레이어는 부스(면·테두리) → 대기열 줄 → 끊긴 곳 점선 → 점 → 게이트 순으로 쌓는다.
 * `lat`은 미터→픽셀 환산에 쓰는 캠퍼스 위도다.
 */
export function festivalLayerPaints(lat: number) {
  return {
    boothFill: {
      'fill-color': FESTIVAL_COLOR,
      'fill-opacity': ['case', ['==', ['get', 'dim'], 1], DIM_OPACITY.boothFill, ['case', ['==', ['get', 'review'], true], 0.26, 0.42]],
    },
    boothLine: { 'line-color': FESTIVAL_COLOR, 'line-width': 1.4, 'line-opacity': dimOpacity(0.95, DIM_OPACITY.boothLine) },
    queueLine: {
      'line-color': FESTIVAL_COLOR,
      'line-width': zoomValue(lat, (px) => ['*', ['get', 'width_m'], px, DIM_WIDTH_FACTOR]),
      'line-opacity': dimOpacity(0.9, DIM_OPACITY.queueLine),
    },
    queueGap: { 'line-color': FESTIVAL_COLOR, 'line-width': 2.4, 'line-dasharray': QUEUE_GAP_DASH, 'line-opacity': dimOpacity(0.9, DIM_OPACITY.queueGap) },
    queueDot: {
      'circle-color': FESTIVAL_COLOR,
      'circle-radius': zoomValue(lat, (px) => ['max', 3, ['*', ['get', 'dot_radius_m'], px]]),
      'circle-stroke-color': theme.color.surface,
      'circle-stroke-width': 1,
      'circle-opacity': dimOpacity(1, DIM_OPACITY.queueDot),
    },
    gate: {
      'circle-color': FESTIVAL_COLOR,
      'circle-radius': 11,
      'circle-opacity': dimOpacity(1, DIM_OPACITY.gate),
      'circle-stroke-color': theme.color.surface,
      'circle-stroke-width': 2.5,
      // 흰 테두리도 함께 옅게: 고르지 않은 게이트가 흰 고리로 도드라지지 않게.
      'circle-stroke-opacity': dimOpacity(1, DIM_OPACITY.gateStroke),
    },
  };
}

/**
 * 축제 오버레이를 눌렀을 때 무엇을 고르나. 부스 블록 → 그 부스(부스 Feature에도 가까운 게이트의 `gate_id`가 붙어 있으므로
 * 부스를 먼저 본다), 게이트·대기열 → 그 게이트, 그 밖 → null.
 */
export function festivalPressTarget(properties: Record<string, unknown> | null | undefined): { kind: 'booth' | 'gate'; id: string } | null {
  const boothId = properties?.['booth_id'];
  if (typeof boothId === 'string' && boothId !== '') return { kind: 'booth', id: boothId };
  const gateId = properties?.['gate_id'];
  if (typeof gateId === 'string' && gateId !== '') return { kind: 'gate', id: gateId };
  return null;
}

/** 오버레이 소스에 넣을 빈 모음(그릴 것이 없을 때). */
export const NO_FESTIVAL_FEATURES: FeatureCollection<Geometry> = { type: 'FeatureCollection', features: [] };

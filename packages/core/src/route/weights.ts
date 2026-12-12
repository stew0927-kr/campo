// 경로 후보용 가중치 세트(R3). 한 출발·도착에 대해 세트마다 따로 탐색해 서로 다른 후보 경로를 만든다.
//
// 규칙:
// - 각 세트는 기본 프로파일(Profile)의 차단·선호 벌점을 그대로 쓰고, extraCostSec 만큼 탐색 비용(초)을 더한다.
//   - fastest   : 'shortest' 프로파일, 추가 벌점 없음.
//   - no_stairs : 'step_free' 프로파일, 추가 벌점 없음. 폴백하지 않는다 — 계단 없는 길이 없으면 이 후보는 빠진다.
//   - elevator_first : 'elevator_first' 프로파일(라벨 '오르막 적은 길'), 추가 벌점 없음. 계단·에스컬레이터 벌점에 더해
//                 야외 오르막(완만한 것 포함)의 오른 높이마다 ELEVATOR_UPHILL_SEC_PER_M_RISE를 탐색 비용에 더하는
//                 규칙이 프로파일(costs.ts)에 있다 — 그래서 세부 선택의 이동 방식 '엘리베이터 우선'으로 한 길만
//                 찾을 때도 같은 규칙이다. 엘리베이터 대기(ELEVATOR_BOARD_SEC 40초) 등 시간은 그대로 남는다.
//                 라벨을 '엘리베이터 우선'으로 하지 않는 이유: 그 이름은 이동 방식 칩(TRAVEL_MODES)이라 카드와 헷갈린다.
//                 no_stairs 뒤에 두는 이유: 두 세트가 같은 길을 내면 접근성 라벨 '계단 없는 길'을 남긴다(중복 제거는 순서대로).
//   - wide_road : 'shortest' 프로파일 + 좁은 길 벌점. 걷는 구간(kind === 'walk')이고 width_m이 **있고**(유효 범위)
//                 NARROW_WIDTH_M 미만이면 NARROW_PENALTY_SEC_PER_M × 구간 길이(m)를 더한다. width_m이 없으면 0
//                 (기본 폭 2.0m로 간주하지 않는다 — 그러면 폭 없는 길이 전부 벌점을 받는다). 그래서 폭 데이터가 없는
//                 캠퍼스에서는 fastest와 같은 길이 나오고, 후보 중복 제거가 둘을 합친다.
// - 조명(lit) 데이터는 스키마에 없어 이번에는 반영하지 않는다("큰길·조명 우선" 중 조명 부분은 데이터 없음).
import type { Link } from 'ngraph.graph';
import type { Profile } from '../costs.ts';
import { isValidEdgeWidth } from '../edgeWidth.ts';
import type { GraphLinkData } from '../graph.ts';

/** 이 폭(m) 미만인 길을 wide_road에서 좁은 길로 본다. */
export const NARROW_WIDTH_M = 3;
/** wide_road에서 좁은 길 1m마다 더하는 탐색 비용(초). */
export const NARROW_PENALTY_SEC_PER_M = 2;

export const WEIGHT_SETS = ['fastest', 'no_stairs', 'elevator_first', 'wide_road'] as const;
export type WeightSetId = (typeof WEIGHT_SETS)[number];

export interface WeightSet {
  id: WeightSetId;
  /** 탐색 기본 규칙: 이 프로파일의 차단·선호 벌점을 그대로 쓴다. */
  profile: Profile;
  /** 화면에 보이는 이름(한국어). */
  label: string;
  /** cost(초)에 더하는 추가 벌점. 0이면 프로파일 비용만. */
  extraCostSec(link: Link<GraphLinkData>): number;
}

const none = (): number => 0;

/** 걷는 구간이 width_m을 가지고 있고 NARROW_WIDTH_M보다 좁으면 길이에 비례한 벌점, 아니면 0. */
function narrowPenaltySec(link: Link<GraphLinkData>): number {
  const data = link.data;
  if (data.kind !== 'walk') return 0;
  const width = data.edge.properties.width_m;
  if (!isValidEdgeWidth(width) || width >= NARROW_WIDTH_M) return 0;
  return NARROW_PENALTY_SEC_PER_M * data.lengthM;
}

const SETS: Readonly<Record<WeightSetId, WeightSet>> = {
  fastest: { id: 'fastest', profile: 'shortest', label: '가장 빠른 길', extraCostSec: none },
  no_stairs: { id: 'no_stairs', profile: 'step_free', label: '계단 없는 길', extraCostSec: none },
  elevator_first: { id: 'elevator_first', profile: 'elevator_first', label: '오르막 적은 길', extraCostSec: none },
  wide_road: { id: 'wide_road', profile: 'shortest', label: '큰길 위주', extraCostSec: narrowPenaltySec },
};

/** WEIGHT_SETS 순서의 세트 목록. 후보 계산·중복 제거가 이 순서를 따른다. */
export const WEIGHT_SET_LIST: readonly WeightSet[] = WEIGHT_SETS.map((id) => SETS[id]);

export function weightSet(id: WeightSetId): WeightSet {
  return SETS[id];
}

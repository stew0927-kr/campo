// 축제 동선 카드의 색 막대. 색은 앱이 고르는 UI 색이 아니라 데이터 값이다: 공식 안내도에 그려진 선 색 이름
// (`FestivalFlowGuide.colorName`: 주황·노랑·보라 …)을 그 선과 같은 색으로 보여 준다. 그래서 N2 팔레트로 바꾸지 않는다.
// 파랑·초록·빨강은 지도에 이미 있는 경로·출발·도착 색과 맞춘다.
import { theme } from '../../ui/theme.ts';

export const FLOW_SWATCH: Readonly<Record<string, string>> = {
  주황: '#F28C28', 노랑: '#E8B90C', 보라: '#9B5DE5', 파랑: theme.color.primary, 초록: theme.color.start, 빨강: theme.color.end,
};

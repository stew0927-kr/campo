import { useMemo } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { useFestivalCampus } from '../../hooks/useFestivalCampus.ts';
import { useFestivalOverlay } from '../../hooks/useFestivalOverlay.ts';
import { MapCanvas } from '../map/MapCanvas.tsx';
import { Empty } from '../../ui/kit.tsx';
import { screenLayout } from '../../ui/layout.ts';
import { theme as t } from '../../ui/theme.ts';
import { themedStyles } from '../../ui/themedStyles.ts';
import type { FestivalStall } from '../content/types.ts';
import { drawnOverlay } from './overlay.ts';
import { stallPlaces } from './boothPlaces.ts';
import { stallNumber } from './guide.ts';
import { boothDisplayName } from './boothName.ts';

const NO_STALLS: readonly FestivalStall[] = [];

/**
 * 축제 미니 지도. 두 가지로 쓴다.
 * - 부스 블록(`blocks`): 축제 탭 부스 목록·상세. 핀이 없어도 오버레이 블록을 그린다. `focusBoothIds`(거른 목록·상세의 한 부스)가
 *   있으면 그 블록만 선명하고 그쪽으로 중심을 옮긴다. 블록을 누르면 `onBooth`.
 * - 지점 핀(`stalls`): 이용 안내의 팔찌·굿즈 부스처럼 서버 줄에 지도 지점이 있을 때.
 */
export function BoothMap({ stalls = NO_STALLS, onSelect, detail = false, showLayout = false, blocks = false, focusBoothIds = null, onBooth }: {
  stalls?: readonly FestivalStall[];
  onSelect?: (stall: FestivalStall) => void;
  detail?: boolean;
  showLayout?: boolean;
  blocks?: boolean;
  focusBoothIds?: readonly string[] | null;
  onBooth?: (boothKey: string) => void;
}) {
  const campus = useFestivalCampus();
  const overlay = drawnOverlay(useFestivalOverlay());
  const { width, height } = useWindowDimensions();
  const places = useMemo(() => stallPlaces(campus, stalls).map((place) => {
    const stall = stalls.find((row) => row.nodeId === place.id)!;
    const number = stallNumber(stall);
    const name = boothDisplayName(stall.name);
    return { ...place, name: number === null ? name : `${number}번 ${name}` };
  }), [campus, stalls]);
  // Show the official layout for the unfiltered list. Search results only show matched list pins and the gate context.
  const focusKey = focusBoothIds?.join('|') ?? '';
  const festival = useMemo(() => overlay ? {
    overlay: blocks || showLayout ? overlay : { ...overlay, booths: [] }, selectedGateId: null, draft: overlay.draft === true,
    focusBoothIds: blocks && focusKey ? focusKey.split('|') : null,
  } : null, [overlay, showLayout, blocks, focusKey]);
  if (blocks) {
    const first = overlay?.booths.find((booth) => !focusKey || focusKey.split('|').includes(booth.id));
    const blockCenter = first?.polygon[0] ? { lng: first.polygon[0][0], lat: first.polygon[0][1] } : null;
    const at = campus.campus?.center ?? blockCenter;
    if (!festival || !overlay?.booths.length || !at) return <Empty message="축제 지도를 불러오고 있습니다." />;
    return <View collapsable={false} accessibilityLabel={detail ? '부스 위치 미니 지도' : '부스 배치도 미니 지도'}
      style={[styles.frame, { height: screenLayout(width, height).mapHeight }]}>
      {/* Blocks only: no pins. Dragging/pinching is allowed; it refits only when the focused blocks change. */}
      <MapCanvas inline interactive center={at} label={detail ? '고른 부스 블록 위치' : '축제 부스 배치도'} route={null} from={null} to={null}
        places={[]} graph={campus.graph} buildingId={null} level={null} position={null} flow={null} festival={festival}
        onPoint={() => undefined} onPlace={() => undefined} {...(onBooth ? { onFestivalBooth: onBooth } : {})} />
    </View>;
  }
  // Without the full layout there is nothing to show but the listed pins (the gates alone are not a booth map).
  if (!places.length && (detail || !festival || !showLayout)) return <Empty message="지도에 등록된 부스 위치가 없습니다." />;
  const center = detail ? places[0]! : campus.campus?.center ?? places[0];
  if (!center) return <Empty message="축제 지도를 불러오고 있습니다." />;

  // The measured native parent clips both the texture and the separate Android marker views.
  return <View collapsable={false} accessibilityLabel={detail ? '부스 위치 미니 지도' : '부스 배치도 미니 지도'}
    style={[styles.frame, { height: screenLayout(width, height).mapHeight }]}>
    {/* The mini map can be dragged and pinch-zoomed (no rotate/pitch); it refits only when the shown booths change. */}
    <MapCanvas inline interactive center={center} label="등록된 축제 부스 위치" route={null} from={null} to={null}
      places={places} graph={campus.graph} buildingId={null} level={null} position={null} flow={null} festival={festival}
      onPoint={() => undefined} onPlace={(place) => {
        const stall = stalls.find((row) => row.nodeId === place.id);
        if (stall) onSelect?.(stall);
      }} />
  </View>;
}

const styles = themedStyles((t) => ({
  frame: { width: '100%', flexShrink: 0, borderRadius: t.radii.card, borderWidth: 1, borderColor: t.color.border, overflow: 'hidden', backgroundColor: t.color.sunken },
}));

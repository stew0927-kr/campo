// useFestivalOverlay: 축제 오버레이(게이트 색·대기열 줄·부스 블록)를 화면이 쓸 값으로 돌려준다.
// 서버(축제 reader가 일반 지도에 합쳐 준 번들 안의 festival-overlay.json)가 있으면 그것을, 없으면 앱에 번들된
// 축제 오버레이(bundledFestivalCampus, 오버레이 한 파일)를 쓴다.
// 지도 데이터와 상관없이 파일 하나만 고르므로, 서버에 오버레이만 새로 올려도 앱이 다시 읽으면 반영된다.
import { useMemo } from 'react';
import { bundledFestivalCampus } from '../campus/bundled.ts';
import { readFestivalOverlay, type FestivalOverlayState } from '../features/festival/overlay.ts';
import { bundleKeyOf } from './memoKeys.ts';
import { useFestivalCampusBundle } from './useCampusBundle.ts';

export function useFestivalOverlay(): FestivalOverlayState {
  const remote = useFestivalCampusBundle();
  const key = `${remote?.bundle ? bundleKeyOf(remote.bundle) : ''}`;
  return useMemo(
    () => readFestivalOverlay(remote?.bundle ?? null, bundledFestivalCampus),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
}

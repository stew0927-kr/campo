// useFestivalCampus: 축제 탭 전용 지도(hanyang-seoul-festival)를 화면이 쓸 값으로 돌려준다.
// 축제 지도는 복제본이 아니다: 항상 일반 지도(hanyang-seoul) 최신 위에 축제 오버레이의 지점·구간(nodes/edges)을 합친 것이다.
// - 서버: createFestivalCampusMapReader가 일반 지도 행 + festival-overlay.json 행을 받아 이미 합쳐서 준다.
// - 오프라인·폴백: 앱에 번들된 일반 지도(bundledCampus) 위에 축제 오버레이 번들(bundledFestivalCampus, 한 파일)을 합친다.
// 일반 지도·길찾기 탭은 useCampusData(hanyang-seoul)를 그대로 쓴다(이 훅을 쓰지 않는다).
import { useCallback, useMemo } from 'react';
import { mergeFestivalCampus } from '@campo/core';
import { bundledCampus, bundledFestivalCampus } from '../campus/bundled.ts';
import { FESTIVAL_CAMPUS_ID, FESTIVAL_NAME, festivalCampusDataWithFallback } from '../campus/remote.ts';
import type { BundledCampus } from '../campus/types.ts';
import type { CampusDataApi } from '../contracts.ts';
import { overlayTextOf } from '../features/festival/overlay.ts';
import { bundleKeyOf } from './memoKeys.ts';
import { refreshFestivalCampusBundle, useFestivalCampusBundle } from './useCampusBundle.ts';

/** 앱 번들로 만든 축제 지도(일반 지도 번들 + 축제 오버레이 번들). 번들은 바뀌지 않으므로 한 번만 합친다. */
const mergedBundledFestivalCampus: BundledCampus = {
  campus: FESTIVAL_CAMPUS_ID,
  files: mergeFestivalCampus(bundledCampus.files, overlayTextOf(bundledFestivalCampus), {
    campusId: FESTIVAL_CAMPUS_ID,
    name: FESTIVAL_NAME,
  }).files,
};

export function useFestivalCampus(): CampusDataApi {
  const remote = useFestivalCampusBundle();
  // 내용이 같으면 다시 읽지 않는다(서버 지도가 앱 번들과 같을 때도 키가 같다).
  const key = `${bundleKeyOf(remote?.bundle ?? mergedBundledFestivalCampus)}|${remote?.message ?? ''}`;
  // 서버에 축제 지도가 아직 없는 것은 정상(앱 번들을 씀)이라 그 안내를 달지 않는다(festivalCampusDataWithFallback).
  const data = useMemo(
    () => festivalCampusDataWithFallback(remote, mergedBundledFestivalCampus),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key],
  );
  // 다시 읽기: 축제 지도도 서버에서 다시 받는다(관리자 웹에서 일반 지도나 축제 오버레이를 저장한 뒤).
  const reload = useCallback(() => { void refreshFestivalCampusBundle(); }, []);
  return useMemo(() => ({ ...data, reload }), [data, reload]);
}

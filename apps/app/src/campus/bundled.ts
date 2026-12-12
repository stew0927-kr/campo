// 앱에 번들된 캠퍼스(assets/campus.generated.json, assets/campus-festival.generated.json)를 읽는 유일한 곳.
// 이 파일만 생성된 JSON을 import하므로, 테스트는 이 모듈을 거치지 않고 loadBundledCampus에 직접 번들을 넘긴다.
// 두 파일은 scripts/bundle-campus.mjs가 함께 만든다(커밋하지 않는다).
import bundle from '../../assets/campus.generated.json';
import festivalBundle from '../../assets/campus-festival.generated.json';
import type { BundledCampus } from './types.ts';

/** 일반 지도(hanyang-seoul): 지도·길찾기 탭. */
export const bundledCampus = bundle as unknown as BundledCampus;
/**
 * 축제 오버레이 번들(hanyang-seoul-festival): festival-overlay.json **한 파일만** 들어 있다(지도 데이터 없음).
 * 그대로 loadBundledCampus에 넘기지 않는다(campus.json이 없다). 축제 지도는 bundledCampus 위에
 * @campo/core mergeFestivalCampus로 합쳐 만든다(useFestivalCampus).
 */
export const bundledFestivalCampus = festivalBundle as unknown as BundledCampus;

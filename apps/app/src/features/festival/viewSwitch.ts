// 축제 탭 「타임테이블 / 입장·동선 / 부스 / 이용안내」 전환 줄의 크기 계산. React를 import하지 않는다(Node 테스트).
// 한 줄에 다 들어가면 칸을 고르게 늘려 세그먼트처럼 보이고, 360dp·글자 1.3배처럼 넘치면 칸은 제 너비 그대로 두고 가로로 넘긴다.
// 어느 쪽이든 라벨은 한 줄로 온전히 보인다(말줄임 없음).

/**
 * 칸 하나: 높이 38(손가락 영역은 hitSlop으로 48), 아이콘 14 + 간격 4 + 라벨(12sp 굵게), 좌우 여백 7. 칸 사이 2, 트랙 안쪽 2.
 * 360dp(좌우 여백 16 → 328dp)·기본 글자에서 네 칸이 한 줄에 들어가도록 맞춘 값이다(test/appLaunchPolish.test.ts).
 */
export const VIEW_SWITCH = { height: 38, hitSlop: 5, padX: 7, icon: 14, iconGap: 4, gap: 2, trackPad: 2, fontSize: 12 } as const;

/** 라벨 너비 추정(dp): 한글·전각은 글자 크기만큼, 가운뎃점·공백은 0.35, 그 밖의 글자(영문·숫자)는 0.6. 굵은 글꼴 여유 2%. */
export function labelWidth(label: string, fontSize: number): number {
  let em = 0;
  for (const ch of label) em += /[ㄱ-힝　-〿＀-￯]/.test(ch) ? 1 : /[·\s]/.test(ch) ? 0.35 : 0.6;
  return Math.ceil(em * fontSize * 1.02);
}

export interface ViewSwitchLayout {
  /** true면 한 줄에 들어간다(칸을 고르게 늘린다). false면 가로 스크롤. */
  fits: boolean;
  /** 칸마다 필요한 최소 너비(dp). */
  cellWidths: number[];
  /** 칸 + 간격 + 트랙 여백의 합. */
  total: number;
  /** 글자 크기(dp, 시스템 글자 크기 반영). */
  fontSize: number;
}

/** `available`은 줄이 놓일 너비(화면 폭 - 페이지 좌우 여백). */
export function viewSwitchLayout(labels: readonly string[], available: number, fontScale = 1): ViewSwitchLayout {
  const fontSize = VIEW_SWITCH.fontSize * fontScale;
  const cellWidths = labels.map((label) => VIEW_SWITCH.padX * 2 + VIEW_SWITCH.icon + VIEW_SWITCH.iconGap + labelWidth(label, fontSize));
  const total = cellWidths.reduce((sum, w) => sum + w, 0) + VIEW_SWITCH.gap * Math.max(0, labels.length - 1) + VIEW_SWITCH.trackPad * 2;
  return { fits: total <= available, cellWidths, total, fontSize };
}

/** 시스템 글자 크기에 맞춘 칸 높이(라벨이 잘리지 않게 글자가 커지면 같이 커진다). */
export function viewSwitchHeight(fontScale = 1): number {
  return Math.max(VIEW_SWITCH.height, Math.ceil(VIEW_SWITCH.fontSize * fontScale * 1.35 + 16));
}

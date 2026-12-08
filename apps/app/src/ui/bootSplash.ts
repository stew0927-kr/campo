// 앱 실행 로딩 화면(BootSplash)의 시간 규칙. React를 import하지 않는다(Node 테스트: test/bootSplash.test.ts).
// - 네이티브 스플래시(app.json expo-splash-screen: 네이비 theme.color.brand + 아이콘)는 BootSplash가 같은 자리·같은 크기로 그려진 뒤에 숨긴다
//   → 흰 화면 깜빡임이 없다.
// - 콘텐츠(논술·축제·행사 안내)가 준비되면 사라진다. 너무 빨리 끝나도 워드마크가 한 번은 읽히게 최소 시간을 두고,
//   서버가 느려도 지도를 막지 않게 최대 시간을 둔다(지도 탭은 그 아래에서 이미 그려지고 있다).
import { theme } from './theme.ts';

export const BOOT_SPLASH = {
  /** 네이티브 스플래시·BootSplash 배경(앱 아이콘 바탕과 같은 색). */
  background: theme.color.brand,
  /** 네이티브 스플래시 아이콘 너비(app.json imageWidth와 같은 값). */
  iconSize: 200,
  /** 이보다 빨리 준비돼도 이만큼은 보인다(ms). */
  minVisibleMs: 900,
  /** 콘텐츠가 이때까지 준비되지 않아도 사라진다(ms). 각 탭은 자기 로딩 표시로 이어 받는다. */
  maxVisibleMs: 4500,
  /** 사라지는 시간(ms). 움직임 줄이기 설정이면 0. */
  fadeMs: 320,
  /** 워드마크·슬로건이 나타나는 시간(ms). */
  revealMs: 420,
} as const;

export const BOOT_COPY = {
  wordmark: 'CAMPO',
  slogan: '정문에서 강의실 문 앞까지',
  campus: '한양대학교 서울캠퍼스',
  loading: '캠퍼스 안내를 준비하고 있습니다',
} as const;

/** 지금 BootSplash를 걷어도 되나. `elapsedMs`는 BootSplash가 처음 그려진 뒤 지난 시간. */
export function bootSplashDone(ready: boolean, elapsedMs: number): boolean {
  if (elapsedMs >= BOOT_SPLASH.maxVisibleMs) return true;
  return ready && elapsedMs >= BOOT_SPLASH.minVisibleMs;
}

/** 걷기까지 더 기다릴 시간(ms). 이미 걷어도 되면 0. */
export function bootSplashWaitMs(ready: boolean, elapsedMs: number): number {
  if (bootSplashDone(ready, elapsedMs)) return 0;
  return (ready ? BOOT_SPLASH.minVisibleMs : BOOT_SPLASH.maxVisibleMs) - elapsedMs;
}

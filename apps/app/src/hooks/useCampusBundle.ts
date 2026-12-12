// useCampusBundle: 서버 캠퍼스 지도를 받아 모든 화면이 나눠 쓴다(지도 탭·축제 부스 지도).
// 결과가 오기 전에는 null — 그동안 useCampusData는 앱에 들어 있는 지도를 쓰고, 서버 지도가 오면 그것으로 바꾼다.
// 처음 부를 때 한 번 받고(모듈 캐시), 그 뒤에는 다음 때만 다시 받는다:
// - refreshCampusBundle(): "지도 새로고침"·useCampusData().reload()
// - 앱이 포그라운드로 돌아왔을 때 받은 지 CAMPUS_REFRESH_MS(10분)가 지났으면(isCampusStale, 지도 화면의 useCampusAutoRefresh)
// 다시 받는 동안에도 지금 지도를 그대로 보이고, 새 답이 오면 바꾼다. 다시 받기에 실패하면(오프라인 등) 이미 받은 서버 지도를 지킨다.
//
// 지도는 두 벌이다. 캐시 규칙이 같으므로 store 하나를 지도마다 만든다.
// - baseCampusStore: hanyang-seoul — 지도·길찾기 탭 전부.
// - festivalCampusStore: hanyang-seoul-festival — 축제 탭의 부스 지도와 축제에서 시작한 길찾기만.
//   서버에서는 일반 지도(hanyang-seoul) 최신 + 축제 오버레이 행을 합쳐 받는다(createFestivalCampusMapReader).
import { useEffect, useSyncExternalStore } from 'react';
import { CAMPUS_ID, FESTIVAL_CAMPUS_ID, loadRemoteCampus, type CampusMapReader, type RemoteCampus } from '../campus/remote.ts';
import { APP_CONNECTION } from '../features/content/configured.ts';

/** 포그라운드 복귀 때 이보다 오래된 서버 지도만 다시 받는다(ms). */
export const CAMPUS_REFRESH_MS = 10 * 60 * 1000;

/** 캠퍼스 한 벌의 서버 지도 캐시. 지도마다 하나씩 쓴다(baseCampusStore·festivalCampusStore). */
export interface CampusBundleStore {
  /** 처음 부를 때(또는 reset 뒤)만 요청한다. 테스트는 reader를 넘길 수 있다(넘기지 않으면 연결의 reader). */
  start: (read?: CampusMapReader | null) => Promise<RemoteCampus>;
  /** 캐시를 비운다: 다음 start가 서버에 다시 묻는다. `{ clear: true }`면 보이는 지도도 비운다(테스트·캠퍼스 바꾸기). */
  reset: (options?: { clear?: boolean }) => void;
  /** 캐시를 비우고 바로 다시 받는다(지도 새로고침). */
  refresh: (read?: CampusMapReader | null) => Promise<RemoteCampus>;
  /** 지금 화면이 보는 서버 지도 결과(아직이면 null). */
  current: () => RemoteCampus | null;
  /** 마지막으로 서버 답을 받은 시각(ms, 아직이면 0). */
  fetchedAt: () => number;
  /** 서버 지도를 받는 중인가("지도 새로고침" 버튼의 진행 표시). */
  isRefreshing: () => boolean;
  subscribe: (listener: () => void) => () => void;
}

export function createCampusBundleStore(campus: string, defaultRead: () => CampusMapReader | null): CampusBundleStore {
  let request: Promise<RemoteCampus> | null = null;
  let result: RemoteCampus | null = null;
  let fetchedAt = 0;
  /** 요청 번호: 겹친 요청 중 마지막 것만 결과를 바꾼다. */
  let generation = 0;
  let refreshing = false;
  const listeners = new Set<() => void>();
  const notify = () => { for (const listener of listeners) listener(); };

  const start = (read?: CampusMapReader | null): Promise<RemoteCampus> => {
    if (!request) {
      const mine = ++generation;
      refreshing = true;
      notify();
      request = loadRemoteCampus(read === undefined ? defaultRead() : read, campus).then((value) => {
        if (mine !== generation) return value;
        // 다시 받기에 실패했어도 이미 받은 서버 지도가 있으면 그것을 지킨다(앱 번들로 되돌아가 화면이 바뀌지 않게).
        if (!(value.source === 'bundled' && result?.source === 'server')) result = value;
        fetchedAt = Date.now();
        refreshing = false;
        notify();
        return value;
      });
    }
    return request;
  };

  const reset = ({ clear = false }: { clear?: boolean } = {}): void => {
    request = null;
    fetchedAt = 0;
    generation++;
    refreshing = false;
    if (clear) result = null;
    notify();
  };

  const refresh = (read?: CampusMapReader | null): Promise<RemoteCampus> => {
    reset();
    return read === undefined ? start() : start(read);
  };

  const subscribe = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };

  return { start, reset, refresh, current: () => result, fetchedAt: () => fetchedAt, isRefreshing: () => refreshing, subscribe };
}

/** 기본 지도(hanyang-seoul): 일반 지도·길찾기 탭. */
export const baseCampusStore = createCampusBundleStore(CAMPUS_ID, () => APP_CONNECTION.readCampus);
/** 축제 전용 지도(hanyang-seoul-festival): 축제 탭의 부스 지도와 축제에서 시작한 길찾기만. */
export const festivalCampusStore = createCampusBundleStore(FESTIVAL_CAMPUS_ID, () => APP_CONNECTION.readCampusFestival);

/** 받은 지 `maxAgeMs`가 지났는가(아직 한 번도 못 받았으면 true). 포그라운드 복귀 때 다시 받을지 정한다. */
export function isCampusStale(lastFetchedAt: number, now: number, maxAgeMs: number = CAMPUS_REFRESH_MS): boolean {
  return lastFetchedAt <= 0 || now - lastFetchedAt >= maxAgeMs;
}

/** 처음 부를 때(또는 resetCampusBundle 뒤)만 요청한다. 테스트는 reader를 넘길 수 있다. */
export const startCampusBundle = (read?: CampusMapReader | null): Promise<RemoteCampus> => baseCampusStore.start(read);
/** 캐시를 비운다(지금 보이는 지도는 새 답이 올 때까지 둔다). */
export const resetCampusBundle = (options?: { clear?: boolean }): void => baseCampusStore.reset(options);
/** 캐시를 비우고 바로 다시 받는다(지도 새로고침). */
export const refreshCampusBundle = (read?: CampusMapReader | null): Promise<RemoteCampus> => baseCampusStore.refresh(read);
/** 지금 화면이 보는 서버 지도 결과(아직이면 null). 훅 밖(테스트·진단)에서 읽는다. */
export const currentCampusBundle = (): RemoteCampus | null => baseCampusStore.current();
/** 마지막으로 서버 답을 받은 시각(ms, 아직이면 0). */
export const campusFetchedAt = (): number => baseCampusStore.fetchedAt();

/** 캐시를 비우고 축제 지도를 바로 다시 받는다. */
export const refreshFestivalCampusBundle = (read?: CampusMapReader | null): Promise<RemoteCampus> => festivalCampusStore.refresh(read);

function useStore<T>(store: CampusBundleStore, read: () => T): T {
  return useSyncExternalStore(store.subscribe, read, read);
}

/** 서버 지도 요청의 결과(아직이면 null). */
export function useCampusBundle(): RemoteCampus | null {
  const value = useStore(baseCampusStore, () => baseCampusStore.current());
  useEffect(() => {
    void startCampusBundle();
  }, []);
  return value;
}

/** 축제 전용 서버 지도 요청의 결과(아직이면 null). */
export function useFestivalCampusBundle(): RemoteCampus | null {
  const value = useStore(festivalCampusStore, () => festivalCampusStore.current());
  useEffect(() => {
    void festivalCampusStore.start();
  }, []);
  return value;
}

/** 서버 지도를 받는 중인가("지도 새로고침" 버튼의 진행 표시). */
export function useCampusRefreshing(): boolean {
  return useStore(baseCampusStore, () => baseCampusStore.isRefreshing());
}

/** 축제 전용 서버 지도를 받는 중인가. */
export function useFestivalCampusRefreshing(): boolean {
  return useStore(festivalCampusStore, () => festivalCampusStore.isRefreshing());
}

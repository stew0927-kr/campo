import { useCallback, useEffect, useRef, useState } from 'react';
import { EMPTY_PHOTO_CATALOG, type PhotoCatalog } from '../../contracts.ts';
import { loadWithDemoFallback } from './remote.ts';
import { APP_CONNECTION } from './configured.ts';
import type { AppConnection } from './connection.ts';
import type { ContentData, FestivalBoothEntry } from './types.ts';
import { publishedContent } from './published.ts';
export interface AppContentState {
  status: 'loading' | 'ready'; data: ContentData | null; mode: 'demo' | 'live'; notice: string | null;
  catalog: PhotoCatalog; photoNotice: string;
}
/** 부스 날짜별 정보를 콘텐츠에 붙인다(공개된 축제의 줄만). 콘텐츠가 아직 없으면 그대로 둔다. */
export function withBoothEntries(data: ContentData | null, entries: FestivalBoothEntry[]): ContentData | null {
  if (!data) return data;
  return publishedContent({ ...data, boothEntries: entries });
}
export function useAppContent(connection: AppConnection = APP_CONNECTION) {
  const [state, setState] = useState<AppContentState>({ status: 'loading', data: null, mode: 'demo', notice: null, catalog: EMPTY_PHOTO_CATALOG, photoNotice: '' });
  const [generation, setGeneration] = useState(0);
  const [reloading, setReloading] = useState(false);
  const reloadPending = useRef(false);
  const reload = useCallback(() => {
    if (reloadPending.current) return;
    reloadPending.current = true;
    setReloading(true);
    setGeneration((value) => value + 1);
  }, []);
  useEffect(() => {
    let alive = true;
    // Retrying cannot relabel old demo data as server data. Content and photos fail independently.
    // 부스 날짜별 정보는 콘텐츠와 따로 읽고, 실패하면 빈 목록이다(부스 시트는 이름·위치만 보인다).
    const boothEntries = connection.readBoothEntries?.().catch((): FestivalBoothEntry[] => []) ?? Promise.resolve([]);
    const content = loadWithDemoFallback(connection.source).then((snapshot) => {
      if (alive) setState((old) => ({ ...old, status: 'ready', data: snapshot.data, mode: snapshot.mode, notice: connection.notice ?? snapshot.notice }));
      return snapshot;
    });
    const booths = Promise.all([content, boothEntries]).then(([snapshot, entries]) => {
      if (alive && snapshot.mode === 'live' && entries.length > 0) {
        setState((old) => ({ ...old, data: withBoothEntries(old.data, entries) }));
      }
    });
    const photos = (connection.readPhotos?.() ?? Promise.resolve(null)).then((catalog) => {
      if (!alive) return;
      // 사진을 읽은 것은 화면에 알리지 않는다(지도 시트의 사진 장수 안내는 없앴다). 문제가 있을 때만 남긴다.
      const photoNotice = !catalog ? '사진 공개 읽기 연결 정보가 없습니다.' : '';
      setState((old) => ({ ...old, catalog: catalog ?? EMPTY_PHOTO_CATALOG, photoNotice }));
    }, () => {
      if (alive) setState((old) => ({ ...old, catalog: EMPTY_PHOTO_CATALOG, photoNotice: '사진 서버에 연결하지 못했습니다. 사진 없이 지도와 문구로 안내합니다.' }));
    });
    void Promise.all([booths, photos]).then(() => {
      if (!alive) return;
      reloadPending.current = false;
      setReloading(false);
    });
    return () => { alive = false; };
  }, [connection, generation]);
  return { ...state, reload, reloading };
}

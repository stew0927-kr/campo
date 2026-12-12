import { createBoothEntriesReader, createReadOnlySource, type ReadConfig } from './remote.ts';
import { createPhotoReader } from './photos.ts';
import { createCampusMapReader, createFestivalCampusMapReader, type CampusMapReader } from '../../campus/remote.ts';
import type { ContentSource, FestivalBoothEntry } from './types.ts';
import type { PhotoCatalog } from '../../contracts.ts';
export interface AppConnection {
  source: ContentSource | null;
  readPhotos: (() => Promise<PhotoCatalog>) | null;
  /** 서버 캠퍼스 지도(campus_map_files, campus_id = hanyang-seoul). 연결 정보가 없거나 잘못됐으면 null(앱 번들 지도). */
  readCampus: CampusMapReader | null;
  /** 축제 탭 전용 서버 지도: 일반 지도(campus_id = hanyang-seoul) 최신 + hanyang-seoul-festival의 festival-overlay.json 행을 합친다. 없으면 앱 번들. */
  readCampusFestival: CampusMapReader | null;
  notice: string | null;
  /** 부스 날짜별 정보(festival_booth_entries). 없으면 부스 시트는 이름·위치만 보인다. */
  readBoothEntries?: (() => Promise<FestivalBoothEntry[]>) | null;
}
export function connectionFromValues(url?: string, publicKey?: string, fetcher: typeof fetch = fetch): AppConnection {
  if (!url || !publicKey) return { source: null, readPhotos: null, readCampus: null, readCampusFestival: null, notice: '서버에 연결할 수 없어 예시 정보를 표시합니다.' };
  try {
    const config: ReadConfig = { url, publicKey };
    return {
      source: createReadOnlySource(config, fetcher),
      readPhotos: createPhotoReader(config, fetcher),
      readCampus: createCampusMapReader(config, fetcher),
      readCampusFestival: createFestivalCampusMapReader(config, fetcher),
      readBoothEntries: createBoothEntriesReader(config, fetcher),
      notice: null,
    };
  } catch {
    return { source: null, readPhotos: null, readCampus: null, readCampusFestival: null, notice: '서버에 연결할 수 없어 예시 정보를 표시합니다.' };
  }
}

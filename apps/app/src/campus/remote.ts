// 서버(Supabase campus_map_files, supabase/migrations/0006_campus_maps.sql)의 캠퍼스 지도를 앱 번들 모양으로 받는다.
// 읽기 규칙은 콘텐츠와 같은 createPublicReader(HTTPS만, 공개 키만, GET, 5초 제한, 500행씩).
// 실패·오프라인·빈 응답·campus.json 없음·읽을 수 없는 지도면 앱에 들어 있는 지도(bundledCampus)로 돌아간다. 어떤 실패도 던지지 않는다.
import { FESTIVAL_OVERLAY_FILE, mergeFestivalCampus, type LoadedFile } from '@campo/core';
import { createPublicReader, type ReadConfig } from '../features/content/remote.ts';
import { resolveCampusData } from './resolve.ts';
import type { BundledCampus } from './types.ts';
import type { CampusData } from '../contracts.ts';

/** 팀이 매핑하는 캠퍼스(편집기·관리자 웹의 기본값과 같음). */
export const CAMPUS_ID = 'hanyang-seoul';
/**
 * 축제 탭 전용 지도의 id. 이 id의 폴더·서버 행에는 지도 데이터가 없다(campus.json 스텁 + festival-overlay.json만).
 * 축제 지도는 항상 일반 지도(CAMPUS_ID) 최신 위에 오버레이의 축제 전용 지점·구간(nodes/edges)을 합친 것이다
 * (createFestivalCampusMapReader, @campo/core mergeFestivalCampus). 일반 지도를 고치면 축제 지도에도 그대로 반영된다.
 */
export const FESTIVAL_CAMPUS_ID = 'hanyang-seoul-festival';
/** 합친 축제 지도의 campus.json 이름(축제 폴더 campus.json 스텁과 같은 값). */
export const FESTIVAL_NAME = '한양대학교 서울캠퍼스 (축제)';

/**
 * 서버가 두는 경로: 편집기 개발 서버(CAMPUS_PATH)·0008의 check와 같은 규칙.
 * `festival-overlay.json`은 지도 데이터가 아니라 축제 표시 전용 자료지만 같은 캠퍼스 폴더에 있으므로 함께 받는다(앱이 분리해 읽는다).
 */
const MAP_PATH = /^(campus\.json|outdoor\.geojson|connections\.geojson|festival-overlay\.json|buildings\/[A-Za-z0-9]+\/(building|L-?[1-9][0-9]*)\.geojson)$/;

export const NOTICE = {
  noConnection: '서버에 연결할 수 없어 앱에 들어 있는 지도를 보여 줍니다.',
  failed: '서버 지도를 받지 못해 앱에 들어 있는 지도를 보여 줍니다.',
  unreadable: '서버 지도를 읽지 못해 앱에 들어 있는 지도를 보여 줍니다.',
} as const;

/** 서버 지도 파일을 읽는 함수. 실패하면 던진다(loadRemoteCampus가 받아서 폴백한다). */
export type CampusMapReader = () => Promise<LoadedFile[]>;

export function createCampusMapReader(config: ReadConfig, fetcher: typeof fetch = fetch, campus: string = CAMPUS_ID): CampusMapReader {
  const read = createPublicReader(config, fetcher);
  return async () => {
    const rows = await read('campus_map_files', { campus_id: `eq.${campus}`, select: 'path,text', order: 'path.asc' });
    const files: LoadedFile[] = [];
    for (const row of rows) {
      if (row === null || typeof row !== 'object') throw new Error('지도 응답 형식이 올바르지 않습니다.');
      const { path, text } = row as Record<string, unknown>;
      if (typeof path !== 'string' || typeof text !== 'string' || !MAP_PATH.test(path)) throw new Error('지도 파일 항목이 올바르지 않습니다.');
      files.push({ path, text });
    }
    if (files.length === 0) throw new Error('서버에 지도가 없습니다.');
    if (!files.some((f) => f.path === 'campus.json')) throw new Error('서버 지도에 campus.json이 없습니다.');
    files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    return files;
  };
}

/**
 * 축제 지도 reader: 일반 지도(baseCampus) 최신 행 + 축제 캠퍼스의 festival-overlay.json 행을 읽어 합친다.
 * - 일반 지도를 못 읽으면 그대로 던진다(loadRemoteCampus가 앱 번들로 폴백한다).
 * - 축제 오버레이 행이 없거나 읽지 못하면 오버레이 없이 일반 지도만 돌려준다(오버레이 없음은 정상).
 */
export function createFestivalCampusMapReader(
  config: ReadConfig,
  fetcher: typeof fetch = fetch,
  baseCampus: string = CAMPUS_ID,
  festivalCampus: string = FESTIVAL_CAMPUS_ID,
): CampusMapReader {
  const readBase = createCampusMapReader(config, fetcher, baseCampus);
  const read = createPublicReader(config, fetcher);
  return async () => {
    const baseFiles = await readBase();
    let overlayText: string | null = null;
    try {
      const rows = await read('campus_map_files', {
        campus_id: `eq.${festivalCampus}`,
        path: `eq.${FESTIVAL_OVERLAY_FILE}`,
        select: 'path,text',
        order: 'path.asc',
      });
      for (const row of rows) {
        if (row === null || typeof row !== 'object') continue;
        const { path, text } = row as Record<string, unknown>;
        if (path === FESTIVAL_OVERLAY_FILE && typeof text === 'string') overlayText = text;
      }
    } catch {
      overlayText = null;
    }
    return mergeFestivalCampus(baseFiles, overlayText, { campusId: festivalCampus, name: FESTIVAL_NAME }).files;
  };
}

export interface RemoteCampus {
  /** 서버에서 받은 번들. 못 받았으면 null(그때는 앱 번들). */
  bundle: BundledCampus | null;
  source: 'server' | 'bundled';
  /** 지도 화면의 작은 안내 줄. 서버 지도를 받았으면 null. */
  message: string | null;
}

export async function loadRemoteCampus(read: CampusMapReader | null, campus: string = CAMPUS_ID): Promise<RemoteCampus> {
  if (!read) return { bundle: null, source: 'bundled', message: NOTICE.noConnection };
  try {
    return { bundle: { campus, files: await read() }, source: 'server', message: null };
  } catch {
    return { bundle: null, source: 'bundled', message: NOTICE.failed };
  }
}

/**
 * 화면에 줄 CampusData: 서버 번들이 있으면 그것을, 그 지도가 읽히지 않으면(깨진 저장 등) 앱 번들을 읽는다.
 * 앱 번들로 돌아간 이유는 issues 맨 앞의 안내 한 줄로만 알린다.
 */
export function campusDataWithFallback(remote: RemoteCampus | null, bundled: BundledCampus): CampusData {
  if (remote?.bundle) {
    const fromServer = resolveCampusData(remote.bundle);
    if (fromServer.status === 'ready') return fromServer;
    const fallback = resolveCampusData(bundled);
    return { ...fallback, issues: [NOTICE.unreadable, ...fallback.issues] };
  }
  const data = resolveCampusData(bundled);
  return remote?.message ? { ...data, issues: [remote.message, ...data.issues] } : data;
}

/**
 * 축제 전용 지도용 폴백: 서버에 축제 지도가 아직 없는 것은 정상(앱 번들을 씀)이라 "서버 지도를 받지 못했다" 안내를 달지 않는다.
 * 서버에 축제 지도가 있는데 읽지 못한 경우의 안내(unreadable)는 그대로 둔다.
 */
export function festivalCampusDataWithFallback(remote: RemoteCampus | null, bundled: BundledCampus): CampusData {
  const data = campusDataWithFallback(remote, bundled);
  const issues = data.issues.filter((line) => line !== NOTICE.failed && line !== NOTICE.noConnection);
  return issues.length === data.issues.length ? data : { ...data, issues };
}

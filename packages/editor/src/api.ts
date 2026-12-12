import { FESTIVAL_OVERLAY_FILE, mergeFestivalCampus, type LoadedFile } from '@campo/core';
import type { TerrainGrid, TerrainWall } from './model/terrain3d.ts';
import type { TerrainTile } from './model/terrainFootprint.ts';
import type { RoadSegmentJson } from './model/roadRibbon.ts';
import { loadFromServer, PC_ONLY, saveToServer, SERVER_MODE } from './storage.ts';

// In the server build (storage.ts SERVER_MODE) the campus comes from and goes to Supabase; every other call below needs
// this PC's dev server (elevation solver, 제보, 현장 기록) and stops with PC_ONLY before any request is sent.

// ---- 축제 지도 (hanyang-seoul-festival) ----
// 축제 캠퍼스에는 지도 데이터가 없다(campus.json 스텁 + festival-overlay.json). 화면에는 항상 일반 지도(hanyang-seoul) 최신을
// 보여 주고 그 위에 오버레이의 축제 전용 지점·구간(nodes/edges)을 합친다. 저장은 오버레이 한 파일만 한다.

/** 일반 지도(축제 지도의 바탕). */
export const BASE_CAMPUS_ID = 'hanyang-seoul';
/** 축제 지도 id: 이 id로는 오버레이만 저장한다. */
export const FESTIVAL_CAMPUS_ID = 'hanyang-seoul-festival';
/** 합친 축제 지도의 이름(축제 폴더 campus.json 스텁과 같은 값). */
export const FESTIVAL_NAME = '한양대학교 서울캠퍼스 (축제)';
/** 축제 지도에서 지도 파일을 저장하려 할 때의 안내. */
export const FESTIVAL_OVERLAY_ONLY = '축제 지도는 오버레이만 저장합니다. 건물·길·평지는 \'한양대 서울\' 지도에서 고쳐 주세요.';

/** 축제 지도를 열었을 때 화면 위에 늘 보이는 한 줄 안내(App.tsx). */
export const FESTIVAL_BANNER = '이 화면은 일반 지도 위에 축제 오버레이만 저장합니다. 건물·길·평지는 \'한양대 서울\' 지도에서 고쳐 주세요.';

export function isFestivalCampus(campusId: string): boolean {
  return campusId === FESTIVAL_CAMPUS_ID;
}

/** 일반 지도 파일 + 축제 캠퍼스 파일(그중 festival-overlay.json만 쓴다) → 편집 화면이 여는 축제 지도. */
export function festivalCampusFiles(baseFiles: readonly LoadedFile[], festivalFiles: readonly LoadedFile[]): LoadedFile[] {
  const overlayText = festivalFiles.find((file) => file.path === FESTIVAL_OVERLAY_FILE)?.text ?? null;
  return mergeFestivalCampus(baseFiles, overlayText, { campusId: FESTIVAL_CAMPUS_ID, name: FESTIVAL_NAME }).files;
}

/** 축제 지도 저장 묶음 검사: festival-overlay.json 하나뿐이어야 한다(지도 파일이 축제 id로 다시 쓰이는 사고를 막는다). */
export function checkFestivalSave(files: Record<string, string>): void {
  const paths = Object.keys(files);
  if (paths.length !== 1 || paths[0] !== FESTIVAL_OVERLAY_FILE) throw new Error(FESTIVAL_OVERLAY_ONLY);
}

async function fetchLocalCampus(campusId: string): Promise<LoadedFile[]> {
  const res = await fetch(`/api/campuses/${encodeURIComponent(campusId)}`);
  const body = (await res.json()) as { files?: LoadedFile[]; error?: string };
  if (!res.ok || !body.files) throw new Error(body.error ?? `불러오지 못했습니다 (HTTP ${res.status}).`);
  return body.files;
}

export async function fetchCampusFiles(campusId: string): Promise<LoadedFile[]> {
  if (isFestivalCampus(campusId)) {
    if (SERVER_MODE) {
      const base = await loadFromServer(BASE_CAMPUS_ID);
      // 축제 캠퍼스의 행 전체를 읽어 둔다: 저장(save_campus_map)의 p_expected가 그 캠퍼스의 모든 행과 맞아야 한다.
      const festival = await loadFromServer(FESTIVAL_CAMPUS_ID, { allowEmpty: true });
      return festivalCampusFiles(base, festival);
    }
    return festivalCampusFiles(await fetchLocalCampus(BASE_CAMPUS_ID), await fetchLocalCampus(FESTIVAL_CAMPUS_ID));
  }
  if (SERVER_MODE) return loadFromServer(campusId);
  return fetchLocalCampus(campusId);
}

/**
 * `skipped` (server build only): files of the save the server does not keep, such as overrides.json.
 * 축제 지도(hanyang-seoul-festival)는 festival-overlay.json 하나만 받는다(아니면 한국어 오류). 서버 저장의 p_prune과
 * PC 개발 서버의 정리가 그 캠퍼스에 남아 있던 복제 *.geojson을 지운다(campus.json·festival-overlay.json은 남는다).
 */
export async function saveCampus(campusId: string, files: Record<string, string>): Promise<{ written: string[]; removed: string[]; skipped?: string[] }> {
  if (isFestivalCampus(campusId)) checkFestivalSave(files);
  if (SERVER_MODE) return saveToServer(campusId, files);
  const res = await fetch(`/api/campuses/${encodeURIComponent(campusId)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ files }),
  });
  const body = (await res.json()) as { written?: string[]; removed?: string[]; error?: string };
  if (!res.ok || !body.written) throw new Error(body.error ?? `저장하지 못했습니다 (HTTP ${res.status}).`);
  return { written: body.written, removed: body.removed ?? [] };
}

// ---- 제보 and changesets (dev server only) ----

export interface ReportFileText {
  path: string;
  text: string;
}

export async function fetchReportFiles(): Promise<ReportFileText[]> {
  if (SERVER_MODE) throw new Error(PC_ONLY);
  const res = await fetch('/api/reports');
  const body = (await res.json()) as { reports?: ReportFileText[]; error?: string };
  if (!res.ok || !body.reports) throw new Error(body.error ?? `제보를 불러오지 못했습니다 (HTTP ${res.status}).`);
  return body.reports;
}

/** Rewrite report files that exist. */
export async function saveReportFiles(files: Record<string, string>): Promise<string[]> {
  if (SERVER_MODE) throw new Error(PC_ONLY);
  const res = await fetch('/api/reports', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ files }),
  });
  const body = (await res.json()) as { written?: string[]; error?: string };
  if (!res.ok || !body.written) throw new Error(body.error ?? `제보 파일을 저장하지 못했습니다 (HTTP ${res.status}).`);
  return body.written;
}

// ---- 현장 기록 (dev server only) ----

export async function fetchSurveyFiles(): Promise<{ id: string; text: string }[]> {
  if (SERVER_MODE) throw new Error(PC_ONLY);
  const res = await fetch('/api/surveys');
  const body = (await res.json()) as { surveys?: { id: string; text: string }[]; error?: string };
  if (!res.ok || !body.surveys) throw new Error(body.error ?? `현장 기록을 불러오지 못했습니다 (HTTP ${res.status}).`);
  return body.surveys;
}

/** Keep an imported survey under data/surveys/<id>/: survey.json and its photos (base64 by file name). */
/**
 * Keep an imported survey on this PC: survey.json first, then each photo in a request of its own as raw bytes (a walk's
 * photos as one base64 JSON body ran the tab and the dev server out of memory). A photo that fails stops the save with
 * an error that says how far it got; importing the same file again is a retry that sends the photos again.
 */
export async function saveSurvey(
  id: string,
  text: string,
  photos: { names: readonly string[]; read: (name: string) => Uint8Array } = { names: [], read: () => new Uint8Array() },
): Promise<string[]> {
  if (SERVER_MODE) throw new Error(PC_ONLY);
  const res = await fetch(`/api/surveys/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, photos: {} }),
  });
  const body = (await res.json().catch(() => ({}))) as { written?: string[]; error?: string };
  if (!res.ok || !body.written) throw new Error(body.error ?? `현장 기록을 저장하지 못했습니다 (HTTP ${res.status}).`);
  const written = [...body.written];
  let done = 0;
  const stopped = (why: string) => new Error(`${why} 사진 ${photos.names.length}장 중 ${done}장을 저장했습니다. 같은 파일을 다시 불러오면 이어서 저장합니다.`);
  for (const name of photos.names) {
    let bytes: Uint8Array;
    try {
      bytes = photos.read(name);
    } catch (err) {
      throw stopped(`사진 ${name}을(를) 파일에서 꺼내지 못했습니다(${(err as Error).message}).`);
    }
    let r: Response;
    try {
      r = await fetch(`/api/surveys/${encodeURIComponent(id)}/photos/${encodeURIComponent(name)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: new Blob([bytes as Uint8Array<ArrayBuffer>]),
      });
    } catch (err) {
      throw stopped(`사진 ${name}을(를) 보내지 못했습니다(${(err as Error).message}).`);
    }
    const b = (await r.json().catch(() => ({}))) as { written?: string[]; error?: string };
    if (!r.ok || !b.written) throw stopped(b.error ?? `사진 ${name}을(를) 저장하지 못했습니다 (HTTP ${r.status}).`);
    written.push(...b.written);
    done++;
  }
  return written;
}

/** Write changesets/<fileName>. */
export async function saveChangeset(fileName: string, text: string): Promise<{ written: boolean }> {
  if (SERVER_MODE) throw new Error(PC_ONLY);
  const res = await fetch(`/api/changesets/${encodeURIComponent(fileName)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  const body = (await res.json()) as { written?: boolean; error?: string };
  if (!res.ok || body.written === undefined) throw new Error(body.error ?? `changeset 파일을 저장하지 못했습니다 (HTTP ${res.status}).`);
  return { written: body.written };
}

// ---- 고도 (dev server only, server/elevation-api.ts) ----

export interface ElevationInfo {
  /** The elevation store text (break lines and measured Δh), or null when there is none yet. */
  store: string | null;
  solver: { ready: boolean; missing: string[] };
}

export type { TerrainWall } from './model/terrain3d.ts';

/**
 * 지형 3D's height grid: the solver's corrected grid, else the DEM, else null (the view then offers a sample); the 1 m
 * sections across the drawn retaining walls, the tiles round each plaza and road, and the solver's corridors (solve_report
 * roads[], drawn as ribbons) — none of the last three from an older server.
 */
export async function fetchTerrain(campusId: string): Promise<{
  grid: TerrainGrid | null; walls: TerrainWall[]; plazaHeights: Record<string, number>; tiles: TerrainTile[]; roads: RoadSegmentJson[];
}> {
  if (SERVER_MODE) throw new Error(PC_ONLY);
  const res = await fetch(`/api/elevation/${encodeURIComponent(campusId)}/terrain`);
  const body = (await res.json()) as {
    grid?: TerrainGrid | null; walls?: TerrainWall[]; plazaHeights?: Record<string, number>; tiles?: TerrainTile[]; roads?: RoadSegmentJson[];
    error?: string;
  };
  if (!res.ok) throw new Error(body.error ?? `고도 그리드를 불러오지 못했습니다 (HTTP ${res.status}).`);
  const plazaHeights = typeof body.plazaHeights === 'object' && body.plazaHeights !== null ? body.plazaHeights : {};
  return {
    grid: body.grid ?? null, walls: Array.isArray(body.walls) ? body.walls : [], plazaHeights, tiles: Array.isArray(body.tiles) ? body.tiles : [],
    roads: Array.isArray(body.roads) ? body.roads : [],
  };
}

export async function fetchElevation(campusId: string): Promise<ElevationInfo> {
  if (SERVER_MODE) throw new Error(PC_ONLY);
  const res = await fetch(`/api/elevation/${encodeURIComponent(campusId)}`);
  const body = (await res.json()) as Partial<ElevationInfo> & { error?: string };
  if (!res.ok || !body.solver) throw new Error(body.error ?? `고도 정보를 불러오지 못했습니다 (HTTP ${res.status}).`);
  return { store: body.store ?? null, solver: body.solver };
}

export async function saveElevationStore(campusId: string, text: string): Promise<void> {
  if (SERVER_MODE) throw new Error(PC_ONLY);
  const res = await fetch(`/api/elevation/${encodeURIComponent(campusId)}/store`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  const body = (await res.json()) as { written?: boolean; error?: string };
  if (!res.ok || !body.written) throw new Error(body.error ?? `고도 단절선을 저장하지 못했습니다 (HTTP ${res.status}).`);
}

/** One Δh edge out of the store on the server (DELETE). The updated store text comes back, with the edge's two ends. */
export async function deleteElevationEdge(campusId: string, edgeId: string): Promise<{ store: string; removed: { edgeId: string; from: string; to: string } }> {
  if (SERVER_MODE) throw new Error(PC_ONLY);
  const res = await fetch(`/api/elevation/${encodeURIComponent(campusId)}/edges/${encodeURIComponent(edgeId)}`, { method: 'DELETE' });
  const body = (await res.json().catch(() => ({}))) as { written?: boolean; store?: string; removed?: { edgeId: string; from: string; to: string }; error?: string };
  if (!res.ok || !body.written || typeof body.store !== 'string' || !body.removed) throw new Error(body.error ?? `높이 차를 지우지 못했습니다 (HTTP ${res.status}).`);
  return { store: body.store, removed: body.removed };
}

/** Send the recompute request and the campus as it would be saved; the solver's derived/elevation.json comes back. */
export async function requestRecompute(campusId: string, request: unknown, files: Record<string, string>): Promise<{ derived: unknown; mode: 'solved' | 'existing'; log: string }> {
  if (SERVER_MODE) throw new Error(PC_ONLY);
  const res = await fetch(`/api/elevation/${encodeURIComponent(campusId)}/recompute`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ request, files }),
  });
  const body = (await res.json()) as { derived?: unknown; mode?: 'solved' | 'existing'; log?: string; error?: string };
  if (!res.ok || body.derived === undefined || !body.mode) throw new Error(body.error ?? `고도를 다시 계산하지 못했습니다 (HTTP ${res.status}).`);
  return { derived: body.derived, mode: body.mode, log: body.log ?? '' };
}

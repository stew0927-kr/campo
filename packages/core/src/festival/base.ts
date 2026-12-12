// 축제 지도 = 일반 지도(base, 항상 최신) + 축제 오버레이의 그래프 추가분.
// 축제 폴더는 지도 데이터를 복제하지 않는다. 앱·편집기·테스트가 이 함수 하나로 같은 한 벌을 만든다.
// 순수 TypeScript다(React·Node 없음). 던지지 않고 문제는 한국어 문장으로 돌려준다.
import type { LoadedFile } from '../types.ts';
import type { FestivalGraphEdge, FestivalGraphNode } from './types.ts';

/** 축제 오버레이 파일 이름(캠퍼스 폴더 바로 아래). */
export const FESTIVAL_OVERLAY_FILE = 'festival-overlay.json';

const OUTDOOR_FILE = 'outdoor.geojson';
const CAMPUS_FILE = 'campus.json';

export interface FestivalCampusMerge {
  /** base 파일들(합쳐진 outdoor.geojson, id/name을 바꾼 campus.json) + festival-overlay.json(맨 뒤). */
  files: LoadedFile[];
  /** 한국어. 그래프를 못 합쳤을 때 이유. 비어 있으면 정상. */
  problems: string[];
}

/**
 * base 캠퍼스 파일(항상 hanyang-seoul 최신) 위에 축제 오버레이의 그래프 추가분만 합친다.
 * - outdoor.geojson의 FeatureCollection에 overlay.nodes/edges를 Feature로 만들어 덧붙인다.
 * - base에 같은 id가 이미 있으면 base가 이긴다(추가하지 않고 problems에 한 줄).
 * - campus.json은 base 것을 쓰되 id/name만 options 값으로 바꾼다(center/bbox/map_limits는 base 최신).
 * - overlayText가 null이면 그래프 추가 없이 base만 돌려준다(축제 오버레이가 아직 없는 정상 상태).
 * - 던지지 않는다. JSON이 깨졌으면 base만 + problems.
 */
export function mergeFestivalCampus(
  baseFiles: readonly LoadedFile[],
  overlayText: string | null,
  options: { campusId: string; name: string },
): FestivalCampusMerge {
  const problems: string[] = [];
  // base에 오버레이가 섞여 있어도 쓰지 않는다(축제 오버레이는 축제 쪽 한 파일만).
  const files: LoadedFile[] = baseFiles
    .filter((file) => file.path !== FESTIVAL_OVERLAY_FILE)
    .map((file) => ({ path: file.path, text: file.text }));

  const campusIndex = files.findIndex((file) => file.path === CAMPUS_FILE);
  if (campusIndex >= 0) {
    const renamed = renameCampus(files[campusIndex]!.text, options);
    if (renamed === null) problems.push('일반 지도의 campus.json을 읽지 못해 축제 이름으로 바꾸지 못했습니다.');
    else files[campusIndex] = { path: CAMPUS_FILE, text: renamed };
  } else {
    problems.push('일반 지도에 campus.json이 없습니다.');
  }

  if (overlayText === null) return { files, problems };

  let overlay: { nodes?: unknown; edges?: unknown } | null = null;
  try {
    const parsed: unknown = JSON.parse(overlayText);
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) overlay = parsed as { nodes?: unknown; edges?: unknown };
    else problems.push(`${FESTIVAL_OVERLAY_FILE}이 객체가 아니라 축제 지점·구간을 합치지 못했습니다.`);
  } catch (error) {
    problems.push(`${FESTIVAL_OVERLAY_FILE}을 읽지 못해 축제 지점·구간을 합치지 못했습니다: ${(error as Error).message}`);
  }
  if (overlay === null) return { files, problems };

  const nodes = Array.isArray(overlay.nodes) ? (overlay.nodes as FestivalGraphNode[]) : [];
  const edges = Array.isArray(overlay.edges) ? (overlay.edges as FestivalGraphEdge[]) : [];
  if (nodes.length + edges.length > 0) {
    const outdoorIndex = files.findIndex((file) => file.path === OUTDOOR_FILE);
    if (outdoorIndex < 0) {
      problems.push('일반 지도에 outdoor.geojson이 없어 축제 지점·구간을 합치지 못했습니다.');
    } else {
      const merged = mergeOutdoor(files[outdoorIndex]!.text, nodes, edges, problems);
      if (merged !== null) files[outdoorIndex] = { path: OUTDOOR_FILE, text: merged };
    }
  }

  files.push({ path: FESTIVAL_OVERLAY_FILE, text: overlayText });
  return { files, problems };
}

function renameCampus(text: string, options: { campusId: string; name: string }): string | null {
  try {
    const meta: unknown = JSON.parse(text);
    if (typeof meta !== 'object' || meta === null || Array.isArray(meta)) return null;
    return `${JSON.stringify({ ...(meta as Record<string, unknown>), id: options.campusId, name: options.name }, null, 2)}\n`;
  } catch {
    return null;
  }
}

function mergeOutdoor(text: string, nodes: readonly FestivalGraphNode[], edges: readonly FestivalGraphEdge[], problems: string[]): string | null {
  let collection: { features?: unknown } & Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(text);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      problems.push('일반 지도의 outdoor.geojson이 객체가 아니라 축제 지점·구간을 합치지 못했습니다.');
      return null;
    }
    collection = parsed as typeof collection;
  } catch (error) {
    problems.push(`일반 지도의 outdoor.geojson을 읽지 못해 축제 지점·구간을 합치지 못했습니다: ${(error as Error).message}`);
    return null;
  }
  if (!Array.isArray(collection.features)) {
    problems.push('일반 지도의 outdoor.geojson에 features 배열이 없어 축제 지점·구간을 합치지 못했습니다.');
    return null;
  }
  const features = [...(collection.features as unknown[])];
  const ids = new Set<string>();
  for (const feature of features) {
    const id = (feature as { id?: unknown } | null)?.id;
    if (typeof id === 'string') ids.add(id);
  }
  for (const node of nodes) {
    if (ids.has(node.id)) {
      problems.push(`축제 지점 "${node.id}"는 일반 지도에 이미 있어 일반 지도 것을 씁니다.`);
      continue;
    }
    ids.add(node.id);
    features.push({
      type: 'Feature',
      id: node.id,
      geometry: { type: 'Point', coordinates: [node.position[0], node.position[1]] },
      properties: {
        kind: 'node',
        node_type: node.node_type ?? 'poi',
        building_id: null,
        level: null,
        ...(node.name ? { name: node.name } : {}),
        source: 'estimate',
        rev: 1,
      },
    });
  }
  for (const edge of edges) {
    if (ids.has(edge.id)) {
      problems.push(`축제 구간 "${edge.id}"는 일반 지도에 이미 있어 일반 지도 것을 씁니다.`);
      continue;
    }
    ids.add(edge.id);
    features.push({
      type: 'Feature',
      id: edge.id,
      geometry: { type: 'LineString', coordinates: edge.coordinates.map((p) => [p[0], p[1]]) },
      properties: {
        kind: 'edge',
        highway: 'footway',
        step_free: null,
        edge_type: 'outdoor',
        from: edge.from,
        to: edge.to,
        bidirectional: true,
        source: 'estimate',
        rev: 1,
      },
    });
  }
  return `${JSON.stringify({ ...collection, features }, null, 2)}\n`;
}

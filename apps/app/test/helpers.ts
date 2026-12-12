// 테스트 도우미: 코어의 campus-basic fixture를 앱이 쓰는 번들 모양 그대로 읽는다.
// 앱은 assets/campus.generated.json을 쓰지만, 테스트는 생성된 파일에 기대지 않도록 같은 형식을 직접 만든다.
import { readFileSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mergeFestivalCampus, type LoadedFile } from '@campo/core';
import { loadBundledCampus } from '../src/campus/loadBundledCampus.ts';
import type { BundledCampus, CampusRuntime } from '../src/campus/types.ts';

/** packages/core/test/fixtures/campus-basic — 지점·구간·건물·층이 모두 있는 작은 캠퍼스. */
export const CORE_FIXTURE_DIR = fileURLToPath(new URL('../../../packages/core/test/fixtures/campus-basic', import.meta.url));

/** campus.json과 GeoJSON, 그리고 축제 표시 전용 오버레이(scripts/bundle-campus.mjs와 같은 규칙). */
export async function bundleOf(dir: string, campus = 'campus-basic'): Promise<BundledCampus> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  const files: LoadedFile[] = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const path = relative(dir, join(entry.parentPath, entry.name)).split(sep).join('/');
    if (path !== 'campus.json' && path !== 'festival-overlay.json' && !path.endsWith('.geojson')) continue;
    files.push({ path, text: await readFile(join(entry.parentPath, entry.name), 'utf8') });
  }
  files.sort((a, b) => (a.path < b.path ? -1 : 1));
  return { campus, files };
}

/** 일반 지도(data/campuses/hanyang-seoul)와 축제 오버레이 폴더(data/campuses/hanyang-seoul-festival). */
export const BASE_CAMPUS_DIR = fileURLToPath(new URL('../../../data/campuses/hanyang-seoul', import.meta.url));
export const FESTIVAL_CAMPUS_DIR = fileURLToPath(new URL('../../../data/campuses/hanyang-seoul-festival', import.meta.url));

/**
 * 앱이 만드는 축제 지도와 같은 번들: 일반 지도 폴더 + 축제 폴더의 festival-overlay.json을 mergeFestivalCampus로 합친다.
 * (축제 폴더에는 지도 데이터가 없으므로 bundleOf(FESTIVAL_CAMPUS_DIR)를 그대로 loadBundledCampus에 넘기지 않는다.)
 */
export async function festivalBundleOf(baseDir = BASE_CAMPUS_DIR, festivalDir = FESTIVAL_CAMPUS_DIR): Promise<BundledCampus> {
  const base = await bundleOf(baseDir, 'hanyang-seoul');
  let overlayText: string | null = null;
  try {
    overlayText = await readFile(join(festivalDir, 'festival-overlay.json'), 'utf8');
  } catch {
    overlayText = null;
  }
  const campus = 'hanyang-seoul-festival';
  return { campus, files: mergeFestivalCampus(base.files, overlayText, { campusId: campus, name: '한양대학교 서울캠퍼스 (축제)' }).files };
}

/**
 * 앱이 쓰는 축제 지도의 outdoor.geojson 텍스트(일반 지도 outdoor.geojson + 오버레이 nodes/edges, 동기).
 * 모듈 맨 위에서 보행 지점을 읽는 테스트용.
 */
export function festivalOutdoorText(baseDir = BASE_CAMPUS_DIR, festivalDir = FESTIVAL_CAMPUS_DIR): string {
  const base = ['campus.json', 'outdoor.geojson'].map((path) => ({ path, text: readFileSync(join(baseDir, path), 'utf8') }));
  const overlayText = readFileSync(join(festivalDir, 'festival-overlay.json'), 'utf8');
  const merged = mergeFestivalCampus(base, overlayText, { campusId: 'hanyang-seoul-festival', name: '한양대학교 서울캠퍼스 (축제)' });
  if (merged.problems.length > 0) throw new Error(merged.problems.join('\n'));
  return merged.files.find((file) => file.path === 'outdoor.geojson')!.text;
}

export async function fixtureRuntime(): Promise<CampusRuntime> {
  return loadBundledCampus(await bundleOf(CORE_FIXTURE_DIR));
}

/** 인라인 번들. 한 파일짜리 작은 캠퍼스를 만들 때 쓴다. */
export function bundleFrom(meta: Record<string, unknown>, features: unknown[]): BundledCampus {
  return {
    campus: typeof meta['id'] === 'string' ? meta['id'] : 'inline',
    files: [
      { path: 'campus.json', text: JSON.stringify(meta) },
      { path: 'outdoor.geojson', text: JSON.stringify({ type: 'FeatureCollection', features }) },
    ],
  };
}

export const nodeFeature = (id: string, lng: number, lat: number, props: Record<string, unknown> = {}) => ({
  type: 'Feature',
  id,
  geometry: { type: 'Point', coordinates: [lng, lat] },
  properties: { kind: 'node', node_type: 'outdoor', building_id: null, level: null, source: 'estimate', rev: 1, ...props },
});

export const edgeFeature = (id: string, from: string, to: string, lngLat: [number, number][], props: Record<string, unknown> = {}) => ({
  type: 'Feature',
  id,
  geometry: { type: 'LineString', coordinates: lngLat },
  properties: { kind: 'edge', highway: 'footway', edge_type: 'outdoor', from, to, bidirectional: true, step_free: true, source: 'estimate', rev: 1, ...props },
});

export const META = { id: 'inline', schema_version: '0.2', name: '테스트 캠퍼스', center: [127.0, 37.0], bbox: [126.9, 36.9, 127.1, 37.1] };

/** 평지(plaza). ring은 [경도, 위도] 꼭짓점이고 닫히지 않았으면 첫 점을 끝에 붙인다. name이 undefined면 이름 없는 평지. */
export const plazaFeature = (id: string, ring: [number, number][], name?: string) => {
  const closed = [...ring];
  const first = ring[0]!, last = ring[ring.length - 1]!;
  if (first[0] !== last[0] || first[1] !== last[1]) closed.push([first[0], first[1]]);
  return {
    type: 'Feature',
    id,
    geometry: { type: 'Polygon', coordinates: [closed] },
    properties: { kind: 'plaza', source: 'editor', rev: 1, ...(name !== undefined ? { name } : {}) },
  };
};

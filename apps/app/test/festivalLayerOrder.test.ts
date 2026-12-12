// 게이트·대기열·부스(축제 오버레이) 레이어는 지도 바탕·건물·평지·길·경로보다 항상 위, 건물 이름·장소 점보다 아래.
// CampusMap.tsx는 레이어를 한 번만 마운트하므로 JSX 등장 순서가 곧 그리기 순서다. 그 순서를 소스에서 뽑아 검사한다
// (RN을 import하지 않는다). 브라우저 검사(test/uiHarness/check.mjs)는 같은 밴드로 실제 MapLibre 순서를 본다.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  FESTIVAL_LAYER_IDS, FESTIVAL_MUST_BE_ABOVE, FESTIVAL_MUST_BE_BELOW, LAYER_BANDS, layerBand, layerOrderProblems,
} from '../src/features/map/layerStack.ts';
import { OSM_RASTER_STYLE } from '../src/map/style.ts';

const SOURCE = readFileSync(fileURLToPath(new URL('../src/features/map/CampusMap.tsx', import.meta.url)), 'utf8');

/** `<Layer id="…">` in source order. The building-name layers are one per zoom bucket (`app-building-name-${bucket}`): each bucket is listed. */
function campusMapLayerIds(buckets: readonly number[] = [4, 16, 17]): string[] {
  const ids: string[] = [];
  for (const m of SOURCE.matchAll(/<Layer\b[^>]*?\bid=(?:"([^"]+)"|\{`([^`$]+)\$\{)/g)) {
    if (m[1]) ids.push(m[1]);
    else for (const b of buckets) ids.push(`${m[2]}${b}`);
  }
  return ids;
}

/** What MapLibre draws: the base style's layers first, then every layer CampusMap mounts on top in JSX order. */
const STYLE_IDS = OSM_RASTER_STYLE.layers.map((l) => l.id);
const FULL_ORDER = [...STYLE_IDS, ...campusMapLayerIds()];

describe('CampusMap 소스의 레이어 순서', () => {
  it('축제 레이어 6개가 모두 있고 연속으로 붙어 있다', () => {
    const ids = campusMapLayerIds();
    const at = FESTIVAL_LAYER_IDS.map((id) => ids.indexOf(id));
    for (const [i, id] of FESTIVAL_LAYER_IDS.entries()) expect(at[i], id).toBeGreaterThanOrEqual(0);
    expect(at).toEqual(at.map((_, i) => at[0]! + i));
  });

  it('축제 레이어는 건물·평지·길·경로 전부보다 위, 건물 이름과 장소 점보다 아래', () => {
    const at = (id: string) => FULL_ORDER.indexOf(id);
    const festivalLow = Math.min(...FESTIVAL_LAYER_IDS.map(at));
    const festivalHigh = Math.max(...FESTIVAL_LAYER_IDS.map(at));
    for (const id of FESTIVAL_MUST_BE_ABOVE) {
      expect(at(id), `${id} missing`).toBeGreaterThanOrEqual(0);
      expect(at(id), `${id} must be under the festival layers`).toBeLessThan(festivalLow);
    }
    for (const id of FESTIVAL_MUST_BE_BELOW) {
      expect(at(id), `${id} missing`).toBeGreaterThanOrEqual(0);
      expect(at(id), `${id} must be over the festival layers`).toBeGreaterThan(festivalHigh);
    }
  });

  it('모든 레이어가 밴드 순서를 지킨다(layerOrderProblems가 비어 있다)', () => {
    expect(layerOrderProblems(FULL_ORDER)).toEqual([]);
    // 앱 레이어는 전부 어느 밴드엔가 속한다(새 레이어를 넣으면 layerStack.ts 밴드도 정한다).
    for (const id of campusMapLayerIds()) expect(layerBand(id), id).toBeGreaterThanOrEqual(0);
  });

  it('축제 레이어를 beforeId로 다른 곳에 끼워 넣지 않는다', () => {
    const lines = SOURCE.split('\n').filter((line) => line.includes('id="app-festival-'));
    expect(lines.length).toBeGreaterThanOrEqual(FESTIVAL_LAYER_IDS.length);
    for (const line of lines) expect(line).not.toContain('beforeId');
    // 건물 이름은 장소 점 아래에 붙인다(축제 위).
    expect(SOURCE).toContain("export const NAMES_BELOW = 'app-place-dots';");
  });
});

describe('layerOrderProblems (검사기가 실제로 잡는지)', () => {
  it('정상 순서는 문제 없음, 모르는 id는 무시', () => {
    expect(layerOrderProblems(['background', 'building', 'app-outdoor-way-walk', 'unknown-layer', 'app-route-line', 'app-festival-gate', 'app-building-name-4', 'app-place-dots'])).toEqual([]);
    expect(layerOrderProblems([])).toEqual([]);
    expect(LAYER_BANDS).toHaveLength(6);
  });

  it('축제 레이어를 건물 앞(아래)으로 옮기면 문제를 돌려준다', () => {
    const moved = FULL_ORDER.filter((id) => !FESTIVAL_LAYER_IDS.includes(id as (typeof FESTIVAL_LAYER_IDS)[number]));
    moved.splice(moved.indexOf('app-building-fill'), 0, ...FESTIVAL_LAYER_IDS);
    const problems = layerOrderProblems(moved);
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.some((p) => p.includes('app-festival-gate') && p.includes('app-building-fill'))).toBe(true);
    expect(problems.some((p) => p.includes('app-route-line'))).toBe(true);
  });

  it('축제 레이어가 장소 점 위로 올라가면 문제를 돌려준다', () => {
    const problems = layerOrderProblems(['app-route-line', 'app-place-dots', 'app-festival-queue-line']);
    expect(problems).toContain('축제 레이어 app-festival-queue-line가 app-place-dots보다 위에 그려집니다.');
  });
});

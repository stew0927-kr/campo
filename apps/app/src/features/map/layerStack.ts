// Draw order of the map layers, bottom → top (CampusMap.tsx mounts every source and layer once, so its JSX order is the draw
// order). The festival overlay (부스·대기열·게이트) must always be drawn over the map ground, buildings, walk areas, ways and
// the route, and under the building names and the place dots. test/festivalLayerOrder.test.ts (vitest) and
// test/uiHarness/check.mjs (Chromium) both hold CampusMap.tsx to this order. No React import: Node tests read it directly.

/** 아래→위 밴드. 같은 밴드 안 순서는 자유, 밴드끼리는 반드시 이 순서. */
export const LAYER_BANDS: readonly RegExp[] = [
  /^(background|landcover|landuse|park|water|waterway|road-|building$|building-outline$|road-name$|campus-name$)/, // 지도 바탕(MapLibre 스타일)
  /^app-(outdoor|indoor-mask|building-fill|building-border|3d-|mapped-|marked-)/, // 캠퍼스 바탕
  /^app-(alt-route|route-connector|route|route-highlight|floor-|nav-step)/, // 경로·안내
  /^app-festival-/, // 축제 오버레이
  /^app-building-name-/, // 건물 이름
  /^app-place-dots$/, // 장소 점
];

export const FESTIVAL_LAYER_IDS = [
  'app-festival-booth',
  'app-festival-booth-line',
  'app-festival-queue-line',
  'app-festival-queue-gap',
  'app-festival-queue-dot',
  'app-festival-gate',
] as const;

/** 게이트·대기열·부스가 반드시 위에 있어야 하는 레이어(지도 바탕·건물·평지·길·경로). */
export const FESTIVAL_MUST_BE_ABOVE = [
  'building',
  'building-outline',
  'app-outdoor-plaza-fill',
  'app-outdoor-plaza-line',
  'app-outdoor-way-walk',
  'app-building-fill',
  'app-building-border',
  'app-3d-floor-slabs',
  'app-mapped-building-fill',
  'app-route-line',
  'app-nav-step-line',
] as const;

/** 축제 위에 있어야 하는 것(이름표·장소 점). */
export const FESTIVAL_MUST_BE_BELOW = ['app-building-name-4', 'app-place-dots'] as const;

/** Index of the band `id` falls in, or -1 for a layer this list does not know (ignored: the style may grow). */
export function layerBand(id: string): number {
  return LAYER_BANDS.findIndex((re) => re.test(id));
}

/** 순서가 틀린 곳을 한국어 문장으로. 비어 있으면 정상. 모르는 id는 무시한다(던지지 않는다). */
export function layerOrderProblems(ids: readonly string[]): string[] {
  const problems: string[] = [];
  let highest = -1;
  let highestId = '';
  for (const id of ids) {
    const band = layerBand(id);
    if (band === -1) continue;
    if (band < highest) problems.push(`${id} 레이어가 ${highestId} 레이어보다 위에 그려집니다(밴드 순서 위반).`);
    else {
      highest = band;
      highestId = id;
    }
  }
  const at = new Map(ids.map((id, i) => [id, i] as const));
  for (const festival of FESTIVAL_LAYER_IDS) {
    const f = at.get(festival);
    if (f === undefined) continue;
    for (const below of FESTIVAL_MUST_BE_ABOVE) {
      const b = at.get(below);
      if (b !== undefined && b > f) problems.push(`축제 레이어 ${festival}가 ${below}보다 아래에 그려집니다.`);
    }
    for (const above of FESTIVAL_MUST_BE_BELOW) {
      const a = at.get(above);
      if (a !== undefined && a < f) problems.push(`축제 레이어 ${festival}가 ${above}보다 위에 그려집니다.`);
    }
  }
  return problems;
}

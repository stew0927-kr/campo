// Copies campus folders into the app as JSON assets, so the app opens its maps without a network.
//   node scripts/bundle-campus.mjs [campus id...]      (no argument: every campus the app ships)
// The app ships two bundles (data/campuses):
//   hanyang-seoul           → assets/campus.generated.json          (지도·길찾기 탭, 그리고 축제 지도의 바탕)
//   hanyang-seoul-festival  → assets/campus-festival.generated.json (축제 오버레이 festival-overlay.json 한 파일만)
// The festival folder holds no map data of its own: the festival map is always the base map (newest) plus the overlay's
// nodes/edges, merged in the app by @campo/core mergeFestivalCampus. So the festival bundle carries only the overlay file.
// CAMPO_CAMPUS replaces only the base map id (a dev build against another campus); the festival overlay is always bundled.
// The results are not committed: they are made again before every start, export and typecheck. Only the map itself goes
// in (campus.json and the GeoJSON layers, SPEC 4.3); overrides, observations, calibration and the editor's OSM import
// are not needed on a phone and are left out on purpose.
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const assets = join(here, '../assets');
const BASE_CAMPUS = process.env.CAMPO_CAMPUS ?? 'hanyang-seoul';
const FESTIVAL_CAMPUS = 'hanyang-seoul-festival';

/** A campus id goes to its own asset file; the festival map must not overwrite the base one. */
const outName = (campus) => (campus === FESTIVAL_CAMPUS ? 'campus-festival.generated.json' : 'campus.generated.json');

// The festival overlay (gate colours, queue lines, booth blocks, festival-only graph nodes/edges) is not a map layer:
// it goes only into the festival bundle, and the base bundle never carries it.
const OVERLAY_FILE = 'festival-overlay.json';
const wanted = (path) => path === 'campus.json' || path.endsWith('.geojson');

async function bundleFestival() {
  const abs = join(here, '../../../data/campuses', FESTIVAL_CAMPUS, OVERLAY_FILE);
  let text;
  try {
    text = await readFile(abs, 'utf8');
  } catch (error) {
    throw new Error(`${abs} is missing: the festival bundle is the festival overlay file only (${error.message})`);
  }
  const files = [{ path: OVERLAY_FILE, text }];
  const out = join(assets, outName(FESTIVAL_CAMPUS));
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, `${JSON.stringify({ campus: FESTIVAL_CAMPUS, files })}\n`, 'utf8');
  console.log(`bundled ${OVERLAY_FILE} of ${FESTIVAL_CAMPUS} into assets/${outName(FESTIVAL_CAMPUS)}`);
}

async function bundle(campus) {
  const dir = join(here, '../../../data/campuses', campus);
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const abs = join(entry.parentPath, entry.name);
    const path = relative(dir, abs).split(sep).join('/');
    if (wanted(path)) files.push({ path, text: await readFile(abs, 'utf8') });
  }
  files.sort((a, b) => (a.path < b.path ? -1 : 1));
  if (!files.some((f) => f.path === 'campus.json')) throw new Error(`${dir} has no campus.json`);
  const out = join(assets, outName(campus));
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, `${JSON.stringify({ campus, files })}\n`, 'utf8');
  console.log(`bundled ${files.length} files of ${campus} into assets/${outName(campus)}`);
}

const asked = process.argv.slice(2);
const campuses = asked.length > 0 ? asked : [BASE_CAMPUS, ...(BASE_CAMPUS === FESTIVAL_CAMPUS ? [] : [FESTIVAL_CAMPUS])];
for (const campus of campuses) await (campus === FESTIVAL_CAMPUS ? bundleFestival() : bundle(campus));

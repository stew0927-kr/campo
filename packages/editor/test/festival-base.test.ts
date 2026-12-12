// 축제 지도(hanyang-seoul-festival): 편집기는 일반 지도(hanyang-seoul) 최신 + 축제 오버레이를 합쳐 열고, 저장은 오버레이 한 파일만.
import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import type { LoadedFile } from '@campo/core';
import {
  BASE_CAMPUS_ID, FESTIVAL_BANNER, FESTIVAL_CAMPUS_ID, FESTIVAL_NAME, FESTIVAL_OVERLAY_ONLY, checkFestivalSave, festivalCampusFiles, isFestivalCampus,
} from '../src/api.ts';
import { createSession } from '../src/model/session.ts';
import { loadFromServer, saveToServer, setStoreClientForTests, type StoreClient } from '../src/storage.ts';

const DATA = fileURLToPath(new URL('../../../data/campuses', import.meta.url));

async function folder(id: string): Promise<LoadedFile[]> {
  const dir = join(DATA, id);
  const out: LoadedFile[] = [];
  const walk = async (d: string): Promise<void> => {
    for (const entry of await readdir(d, { withFileTypes: true })) {
      const abs = join(d, entry.name);
      if (entry.isDirectory()) await walk(abs);
      else {
        const path = relative(dir, abs).split(sep).join('/');
        if (path === 'campus.json' || path === 'festival-overlay.json' || path.endsWith('.geojson')) out.push({ path, text: await readFile(abs, 'utf8') });
      }
    }
  };
  await walk(dir);
  return out.sort((a, b) => a.path.localeCompare(b.path));
}

const FESTIVAL_NODES = ['n_out_5bi5v6', 'n_out_es2qym', 'n_out_etkix7', 'n_out_gbebq7', 'n_out_j0ij6x', 'n_out_okpk39'];

afterEach(() => setStoreClientForTests(null));

describe('축제 지도 열기: 일반 지도 + 오버레이', () => {
  it('ids와 안내 문구', () => {
    expect(BASE_CAMPUS_ID).toBe('hanyang-seoul');
    expect(FESTIVAL_CAMPUS_ID).toBe('hanyang-seoul-festival');
    expect(isFestivalCampus('hanyang-seoul-festival')).toBe(true);
    expect(isFestivalCampus('hanyang-seoul')).toBe(false);
    expect(FESTIVAL_BANNER).toContain('일반 지도 위에 축제 오버레이만 저장합니다');
    expect(FESTIVAL_OVERLAY_ONLY).toContain('축제 지도는 오버레이만 저장합니다');
  });

  it('실제 데이터: 일반 지도 건물 전부 + 축제 지점 6곳, 이름·id는 축제, 오버레이는 세션에 실린다', async () => {
    const base = await folder('hanyang-seoul');
    const festival = await folder('hanyang-seoul-festival');
    expect(festival.map((f) => f.path)).toEqual(['campus.json', 'festival-overlay.json']);
    const files = festivalCampusFiles(base, festival);
    // 일반 지도의 건물·층 파일은 바이트 그대로(복제가 아니라 최신 일반 지도를 읽는다).
    for (const file of base) {
      if (file.path === 'campus.json' || file.path === 'outdoor.geojson') continue;
      expect(files.find((f) => f.path === file.path)?.text, file.path).toBe(file.text);
    }
    expect(files.at(-1)!.path).toBe('festival-overlay.json');
    const session = createSession(FESTIVAL_CAMPUS_ID, files, 1);
    expect(session.meta.id).toBe(FESTIVAL_CAMPUS_ID);
    expect(session.meta.name).toBe(FESTIVAL_NAME);
    expect(session.festival?.text).toBe(festival.find((f) => f.path === 'festival-overlay.json')!.text);
    const state = session.history.current();
    for (const id of FESTIVAL_NODES) expect(state.nodes[id], id).toBeDefined();
    const baseSession = createSession(BASE_CAMPUS_ID, base, 1);
    expect(Object.keys(state.buildings).sort()).toEqual(Object.keys(baseSession.history.current().buildings).sort());
  });

  it('축제 캠퍼스에 행이 없거나 오버레이가 없으면 일반 지도만(오류 아님)', async () => {
    const base = await folder('hanyang-seoul');
    const files = festivalCampusFiles(base, []);
    expect(files.some((f) => f.path === 'festival-overlay.json')).toBe(false);
    expect(JSON.parse(files.find((f) => f.path === 'campus.json')!.text).id).toBe(FESTIVAL_CAMPUS_ID);
    // 복제 지도 행이 남아 있어도 쓰지 않는다(오버레이만 고른다).
    const stale = festivalCampusFiles(base, [{ path: 'outdoor.geojson', text: '{"type":"FeatureCollection","features":[]}' }]);
    expect(stale.find((f) => f.path === 'outdoor.geojson')!.text).toBe(base.find((f) => f.path === 'outdoor.geojson')!.text);
  });
});

describe('축제 지도 저장: 오버레이 한 파일만', () => {
  it('festival-overlay.json 하나면 통과, 지도 파일이 섞이면 한국어 오류', () => {
    expect(() => checkFestivalSave({ 'festival-overlay.json': '{}' })).not.toThrow();
    expect(() => checkFestivalSave({ 'festival-overlay.json': '{}', 'outdoor.geojson': '{}' })).toThrow(FESTIVAL_OVERLAY_ONLY);
    expect(() => checkFestivalSave({ 'campus.json': '{}' })).toThrow(FESTIVAL_OVERLAY_ONLY);
    expect(() => checkFestivalSave({})).toThrow(FESTIVAL_OVERLAY_ONLY);
  });

  it('서버: 축제 캠퍼스 행 전체로 p_expected를 채우고, 오버레이만 보내며 prune으로 복제 geojson을 정리한다', async () => {
    const rows = [
      { path: 'buildings/X/building.geojson', text: '{}', updated_at: 't1' },
      { path: 'campus.json', text: '{}', updated_at: 't2' },
      { path: 'festival-overlay.json', text: '{}', updated_at: 't3' },
      { path: 'outdoor.geojson', text: '{}', updated_at: 't4' },
    ];
    const rpc: Record<string, unknown>[] = [];
    const client = {
      from: () => {
        const q = { select: () => q, eq: () => q, order: () => q, range: async (a: number, b: number) => ({ data: rows.slice(a, b + 1), error: null }) };
        return q;
      },
      rpc: async (_name: string, args: Record<string, unknown>) => {
        rpc.push(args);
        return { data: { written: ['festival-overlay.json'], removed: ['buildings/X/building.geojson', 'outdoor.geojson'], state: {} }, error: null };
      },
      auth: { getSession: async () => ({ data: { session: { user: { id: 'u' } } } }) },
    } as unknown as StoreClient;
    setStoreClientForTests(client);
    await loadFromServer(FESTIVAL_CAMPUS_ID, { allowEmpty: true });
    const result = await saveToServer(FESTIVAL_CAMPUS_ID, { 'festival-overlay.json': '{"x":1}' });
    expect(result.removed).toEqual(['buildings/X/building.geojson', 'outdoor.geojson']);
    expect(rpc[0]).toEqual({
      p_campus_id: FESTIVAL_CAMPUS_ID,
      p_files: [{ path: 'festival-overlay.json', text: '{"x":1}' }],
      p_expected: { 'buildings/X/building.geojson': 't1', 'campus.json': 't2', 'festival-overlay.json': 't3', 'outdoor.geojson': 't4' },
      p_prune: true,
    });
  });

  it('서버: 축제 캠퍼스에 행이 없으면 allowEmpty로 빈 목록(일반 캠퍼스는 지금처럼 오류)', async () => {
    const client = {
      from: () => {
        const q = { select: () => q, eq: () => q, order: () => q, range: async () => ({ data: [], error: null }) };
        return q;
      },
      rpc: async () => ({ data: null, error: null }),
      auth: { getSession: async () => ({ data: { session: null } }) },
    } as unknown as StoreClient;
    setStoreClientForTests(client);
    await expect(loadFromServer(FESTIVAL_CAMPUS_ID, { allowEmpty: true })).resolves.toEqual([]);
    await expect(loadFromServer(BASE_CAMPUS_ID)).rejects.toThrow('폴더를 먼저 올려 주세요');
  });
});

describe('편집 화면 연결(소스)', () => {
  const src = (path: string) => readFile(fileURLToPath(new URL(path, import.meta.url)), 'utf8');
  it('App은 축제 지도에서 overlayOnly와 안내 배너를 띄우고, Workspace는 지도 편집이 있으면 저장을 막는다', async () => {
    const app = await src('../src/App.tsx');
    expect(app).toContain('isFestivalCampus(CAMPUS_ID)');
    expect(app).toContain('<Workspace session={session} overlayOnly />');
    expect(app).toContain('{FESTIVAL_BANNER}');
    const ws = await src('../src/app/Workspace.tsx');
    expect(ws).toContain('if (dataDirty || queued.length > 0 || session.pendingObservations.length > 0) throw new Error(FESTIVAL_OVERLAY_ONLY);');
    expect(ws).toContain('await saveCampus(session.campusId, { [overlayFile.path]: overlayFile.text });');
    expect(ws).toContain('서버에 축제 오버레이를 저장했습니다.');
  });
});

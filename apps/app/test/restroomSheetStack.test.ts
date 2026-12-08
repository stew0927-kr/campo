// S2-1 화장실 찾기 시트 스택 · S2-4 지도에 없는 장소 확정 차단.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SHEET_ROOT, pathForLevel, popLevel, pushLevel, sheetLevel, stackForPath } from '../src/features/map/sheetStack.ts';
import { TREE_ROOT } from '../src/features/map/placeTree.ts';
import { centerPickInfo, pickGuard, PICK_UNMAPPED_TEXT } from '../src/features/map/centerPick.ts';
import { fixtureRuntime } from './helpers.ts';

const source = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('restroom sheet stack (S2-1)', () => {
  it('push and pop move one level at a time', () => {
    const building = pushLevel(SHEET_ROOT, 'building');
    expect(sheetLevel(building)).toBe('building');
    expect(sheetLevel(popLevel(building))).toBe('list');
  });

  it('cancelling map-pick returns floor → building → list, and pop at the root stays', () => {
    const path = { building: 'b1', level: 2 };
    let stack = pushLevel(stackForPath(path), 'map-pick');
    expect(sheetLevel(stack)).toBe('map-pick');
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      stack = popLevel(stack);
      seen.push(sheetLevel(stack));
    }
    expect(seen).toEqual(['floor', 'building', 'list', 'list']);
    expect(popLevel(SHEET_ROOT)).toBe(SHEET_ROOT);
  });

  it('the restored list position matches each level', () => {
    const path = { building: 'b1', level: 2 };
    expect(pathForLevel(path, 'floor')).toEqual(path);
    expect(pathForLevel(path, 'building')).toEqual({ building: 'b1', level: null });
    expect(pathForLevel(path, 'list')).toEqual(TREE_ROOT);
    expect(sheetLevel(stackForPath({ building: 'b1', level: null }))).toBe('building');
    expect(sheetLevel(stackForPath(TREE_ROOT))).toBe('list');
  });

  it('the map screen reopens the previous sheet on cancel and finds the nearest restroom from the current location', () => {
    const screen = source('../src/features/map/MapScreen.tsx');
    expect(screen).toContain('onPress={cancelMapPick}');
    expect(screen).toContain('else if (mapPick !== null) cancelMapPick();');
    expect(screen).toContain("setSearchPath(path); setSearch('restroom');");
    expect(screen).toContain('<RestroomChip onPress={() => void findRestroomNearMe()} />');
    expect(screen).toContain('path={searchPath} onPath={setSearchPath}');
  });
});

describe('pick guard for unmapped places (S2-4)', () => {
  it('a registered place and a point on a walkway are ok; a point off campus is blocked with the message', async () => {
    const runtime = await fixtureRuntime();
    const gate = runtime.places.find((p) => p.id === 'n_out_0001')!;
    const onPlace = { lng: gate.lng, lat: gate.lat };
    expect(pickGuard(runtime.graph, onPlace, centerPickInfo(runtime.graph, runtime.places, onPlace))).toEqual({ ok: true, message: null });
    const nearPath = { lng: gate.lng + 0.0002, lat: gate.lat + 0.0002 };
    const nearInfo = centerPickInfo(runtime.graph, runtime.places, nearPath);
    expect(nearInfo.place).toBeNull();
    expect(pickGuard(runtime.graph, nearPath, nearInfo).ok).toBe(true);
    const off = { lng: 0, lat: 0 };
    expect(pickGuard(runtime.graph, off, centerPickInfo(runtime.graph, runtime.places, off))).toEqual({ ok: false, message: '이 장소는 아직 지도에 등록되지 않았습니다' });
    expect(pickGuard(null, onPlace, { title: '', detail: '', place: null }).message).toBe(PICK_UNMAPPED_TEXT);
  });

  it('confirmPick does not confirm a blocked pin and offers 건물·층에서 고르기', () => {
    const screen = source('../src/features/map/MapScreen.tsx');
    expect(screen).toContain('if (!guard.ok) { setPickBlocked(guard.message); return; }');
    expect(screen).toContain('title="건물·층에서 고르기" onPress={pickFromList}');
  });
});

// 화장실 찾기 시트의 단계 스택(목록 → 건물 → 층 → 지도에서 선택). React를 import하지 않는 순수 모듈.
// 「지도에서 선택」을 취소하면 한 단계만 내려가 직전 시트를 그대로 다시 연다(길찾기 화면으로 떨어지지 않는다).
import { TREE_ROOT, type TreePath } from './placeTree.ts';

export type SheetLevel = 'list' | 'building' | 'floor' | 'map-pick';
export interface SheetStack { levels: readonly SheetLevel[] }

/** 맨 아래(목록). 이 아래로는 내려가지 않는다. */
export const SHEET_ROOT: SheetStack = { levels: ['list'] };

export function pushLevel(stack: SheetStack, level: SheetLevel): SheetStack {
  return { levels: [...stack.levels, level] };
}

/** 한 단계만 내려간다. 루트에서는 그대로. */
export function popLevel(stack: SheetStack): SheetStack {
  return stack.levels.length <= 1 ? stack : { levels: stack.levels.slice(0, -1) };
}

export function sheetLevel(stack: SheetStack): SheetLevel {
  return stack.levels[stack.levels.length - 1] ?? 'list';
}

/** 검색 목록 위치(건물·층)에 해당하는 스택: 목록 / 목록·건물 / 목록·건물·층. */
export function stackForPath(path: TreePath): SheetStack {
  if (path.building === null) return SHEET_ROOT;
  const building = pushLevel(SHEET_ROOT, 'building');
  return path.level === null ? building : pushLevel(building, 'floor');
}

/** 스택 맨 위 단계로 돌아갈 때의 목록 위치: 보관한 위치를 그 단계까지 줄인다. */
export function pathForLevel(path: TreePath, level: SheetLevel): TreePath {
  if (level === 'list' || path.building === null) return TREE_ROOT;
  if (level === 'building') return { building: path.building, level: null };
  return path;
}

// 지도 탭 홈 시트: 접힌 채 시작하지만(#81), 안내 문구나 지도 오류가 새로 생기면 열어서 보이게 한다.
// 접힌 시트는 내용을 그리지 않아서, 그대로 두면 「위치 권한이 없어도 …」 같은 안내가 보이지 않는다.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { attentionOpens } from '../src/features/map/sheetModel.ts';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const SCREEN = read('../src/features/map/MapScreen.tsx');
const CHROME = read('../src/features/map/MapChrome.tsx');

describe('attentionOpens: 새 안내가 오면 접힌 시트를 한 번 연다', () => {
  it('접혀 있고 새 안내가 오면 연다', () => {
    expect(attentionOpens('collapsed', '위치 권한이 없어도 출발지와 목적지를 직접 선택할 수 있습니다.', null)).toBe(true);
    expect(attentionOpens('collapsed', '다른 안내', '위치 권한이 없어도 출발지와 목적지를 직접 선택할 수 있습니다.')).toBe(true);
  });
  it('안내가 없거나, 같은 안내가 남아 있거나(사용자가 다시 접음), 이미 열려 있으면 그대로', () => {
    expect(attentionOpens('collapsed', null, null)).toBe(false);
    expect(attentionOpens('collapsed', '', null)).toBe(false);
    expect(attentionOpens('collapsed', '같은 안내', '같은 안내')).toBe(false);
    expect(attentionOpens('default', '새 안내', null)).toBe(false);
    expect(attentionOpens('expanded', '새 안내', null)).toBe(false);
  });
});

describe('홈 시트와 시트 부품', () => {
  it('홈 시트는 여전히 접힌 채 시작하고(장소를 고르면 기본 높이), 안내·지도 오류를 openOn으로 넘긴다', () => {
    expect(SCREEN).toContain("initialSnap={selected ? 'default' : 'collapsed'}");
    expect(SCREEN).toContain("const homeAttention = message ?? (data.status === 'error' ? 'map-error' : null);");
    expect(SCREEN).toContain('openOn={homeAttention}');
  });
  it('Sheet는 openOn이 새 값으로 바뀔 때 attentionOpens로 기본 높이를 연다', () => {
    expect(CHROME).toContain("initialSnap = 'default', openOn = null }");
    expect(CHROME).toContain("if (attentionOpens(state.current.snap, openOn, lastAttention.current)) go('default');");
    expect(CHROME).toContain('lastAttention.current = openOn || null;');
  });
});

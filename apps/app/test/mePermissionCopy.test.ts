// 내정보 › 위치 권한: 상태 줄과 아래 안내 문단이 같은 말을 되풀이하지 않는다.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const ME = readFileSync(new URL('../src/features/me/MeScreen.tsx', import.meta.url), 'utf8');

describe('위치 권한 문구', () => {
  it('안내 문단은 언제 권한을 요청하는지 한 번만 말한다', () => {
    expect(ME.match(/권한을 요청합니다\./g)).toHaveLength(1);
    expect(ME).toContain('지도에서 현재 위치를 사용하거나 위치 안내를 시작할 때 위치 권한을 요청합니다.');
    expect(ME).not.toContain('지도에서 현재 위치 기능을 이용할 때 권한을 요청합니다.');
  });
  it('상태 줄은 지금 상태만 말한다(미허용·거절됨·설정 필요·허용됨)', () => {
    expect(ME).toContain("label: '미허용', tone: 'amber', detail: '아직 위치 권한을 요청하지 않았습니다.'");
    expect(ME).toContain("'위치 권한이 허용되지 않았습니다. 현재 위치 기능을 누르면 다시 요청합니다.'");
    expect(ME).toContain("'현재 위치 안내를 이용하려면 기기 설정에서 위치 권한을 허용해 주세요.'");
    expect(ME).toContain("'지도에서 현재 위치 안내를 사용할 수 있습니다.'");
  });
});

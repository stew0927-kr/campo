// 화면 코드에는 이모지를 쓰지 않는다(기기마다 그림이 다르고 "AI가 만든 화면"처럼 보인다). 아이콘은 src/ui/icons.tsx의 선 아이콘을 쓴다.
// 예시 콘텐츠 문구(mock.ts)는 사람이 쓴 부스 이름 그대로라 검사하지 않는다. ★☆✓·화살표 같은 글자 기호는 이모지가 아니라 검사 대상이 아니다.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const SRC = fileURLToPath(new URL('../src', import.meta.url));
const ICONS = readFileSync(join(SRC, 'ui', 'icons.tsx'), 'utf8');
const EMOJI = /\p{Extended_Pictographic}\uFE0F?/u;
const SYMBOLS_OK = new Set(['★', '☆', '✓', '✕', '©', '♡']);

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.(ts|tsx)$/.test(name) ? [path] : [];
  });
}

describe('no emoji in app screens', () => {
  it('uses drawn icons instead of emoji pictographs', () => {
    const hits: string[] = [];
    for (const path of files(SRC)) {
      if (path.endsWith('mock.ts')) continue;
      readFileSync(path, 'utf8').split('\n').forEach((line, index) => {
        for (const char of line.match(new RegExp(EMOJI.source, 'gu')) ?? []) {
          const bare = char.replace(/\uFE0F/g, '');
          // 화살표(←→↔↗ 등, U+2190–21FF)는 글자 기호라 허용한다.
          if (!SYMBOLS_OK.has(bare) && !/[\u2190-\u21FF]/u.test(bare)) hits.push(`${relative(SRC, path)}:${index + 1} ${char}`);
        }
      });
    }
    expect(hits).toEqual([]);
  });

  it('draws icons with Views only (no icon font, no SVG), like the map glyphs', () => {
    expect(ICONS).not.toMatch(/from 'react-native-svg'|expo-font|@expo\/vector-icons/);
    for (const name of ['bus', 'alert', 'info', 'gift', 'card', 'ban', 'ticket', 'siren', 'bag', 'lock', 'doc', 'mail', 'walk', 'ramp', 'wheelchair', 'pin', 'tent', 'calendar', 'star', 'clock']) {
      expect(ICONS).toContain(`case '${name}':`);
    }
  });
});

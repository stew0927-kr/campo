// 내정보 › 접근성 설정의 기기 저장(campo-a11y-v1.json). 파일 시스템은 메모리 Map으로 흉내 낸다.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const fsMock = vi.hoisted(() => {
  const files = new Map<string, string>();
  return {
    files,
    // The mocked module object itself; tests change `documentDirectory` on it.
    module: {
      documentDirectory: 'file:///docs/' as string | null,
      getInfoAsync: async (path: string) => ({ exists: files.has(path) }),
      readAsStringAsync: async (path: string) => files.get(path) ?? '',
      writeAsStringAsync: async (path: string, text: string) => { files.set(path, text); },
    },
  };
});
vi.mock('expo-file-system/legacy', () => fsMock.module);
import { DEFAULT_A11Y, deviceA11y, parseA11y } from '../src/state/deviceA11y.ts';

const PATH = 'file:///docs/campo-a11y-v1.json';
beforeEach(() => { fsMock.module.documentDirectory = 'file:///docs/'; fsMock.files.clear(); });

describe('deviceA11y', () => {
  it('returns null when nothing is saved yet', async () => {
    expect(await deviceA11y.read()).toBeNull();
  });
  it('writes JSON to campo-a11y-v1.json and reads the same settings back', async () => {
    const settings = { largeText: true, highContrast: false, reduceMotion: true, darkMode: false, language: 'ko' as const };
    await deviceA11y.write(settings);
    expect(JSON.parse(fsMock.files.get(PATH)!)).toEqual(settings);
    expect(await deviceA11y.read()).toEqual(settings);
  });
  it('treats a broken file or non-boolean values safely', async () => {
    for (const broken of ['{not json', '"largeText"', 'null', '[]', '{"largeText":"yes","highContrast":1}']) {
      fsMock.files.set(PATH, broken);
      expect(await deviceA11y.read()).toBeNull();
    }
    // Known boolean keys are kept; a bad or missing key falls back to the default.
    fsMock.files.set(PATH, '{"highContrast":true,"largeText":"yes"}');
    expect(await deviceA11y.read()).toEqual({ ...DEFAULT_A11Y, highContrast: true });
    expect(parseA11y('{"reduceMotion":false}')).toEqual(DEFAULT_A11Y);
  });
  it('throws the shared storage error without a document directory', async () => {
    fsMock.module.documentDirectory = null;
    await expect(deviceA11y.read()).rejects.toThrow('기기 저장 공간을 사용할 수 없습니다.');
    await expect(deviceA11y.write(DEFAULT_A11Y)).rejects.toThrow('기기 저장 공간을 사용할 수 없습니다.');
  });
});

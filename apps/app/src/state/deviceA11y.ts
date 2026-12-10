import { LANGS, type Lang } from '../i18n/strings.ts';

/** 화면 설정. `darkMode`·`language`는 2026-12-09에 더했다(예전 파일에는 없어서 꺼짐·한국어로 읽는다). */
export interface A11ySettings { largeText: boolean; highContrast: boolean; reduceMotion: boolean; darkMode: boolean; language: Lang }
export interface A11yStorage {
  read(): Promise<A11ySettings | null>;
  write(settings: A11ySettings): Promise<void>;
}
export const DEFAULT_A11Y: A11ySettings = { largeText: false, highContrast: false, reduceMotion: false, darkMode: false, language: 'ko' };
const KEYS = ['largeText', 'highContrast', 'reduceMotion', 'darkMode'] as const;

async function settingsFile() {
  const fs = await import('expo-file-system/legacy');
  if (!fs.documentDirectory) throw Error('기기 저장 공간을 사용할 수 없습니다.');
  return { fs, path: `${fs.documentDirectory}campo-a11y-v1.json` };
}

/** Saved JSON → settings. Keys that are missing or not boolean fall back to the default; a non-object or broken file is null. */
export function parseA11y(text: string): A11ySettings | null {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return null; }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const value = raw as Record<string, unknown>;
  const language = LANGS.find((lang) => lang === value.language);
  if (!KEYS.some((key) => typeof value[key] === 'boolean') && !language) return null;
  const settings = { ...DEFAULT_A11Y };
  for (const key of KEYS) if (typeof value[key] === 'boolean') settings[key] = value[key];
  if (language) settings.language = language;
  return settings;
}

export const deviceA11y: A11yStorage = {
  async read() {
    const { fs, path } = await settingsFile();
    if (!(await fs.getInfoAsync(path)).exists) return null;
    return parseA11y(await fs.readAsStringAsync(path));
  },
  async write(settings) {
    const { fs, path } = await settingsFile();
    const { largeText, highContrast, reduceMotion, darkMode, language } = settings;
    await fs.writeAsStringAsync(path, JSON.stringify({ largeText, highContrast, reduceMotion, darkMode, language }));
  },
};

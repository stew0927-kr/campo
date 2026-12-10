import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { LANGS, STRINGS, getLanguage, setLanguage, tr } from '../src/i18n/strings.ts';
import { parseA11y } from '../src/state/deviceA11y.ts';
import { appReducer, INITIAL_STATE } from '../src/state/model.ts';

const read = (path: string) => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');
const ME = read('../src/features/me/MeScreen.tsx');
const APP = read('../App.tsx');
const KIT = read('../src/ui/kit.tsx');

afterEach(() => setLanguage('ko'));

describe('language setting', () => {
  it('offers Korean, English, Chinese and Japanese; Korean by default and for old settings files', () => {
    expect(LANGS).toEqual(['ko', 'en', 'zh', 'ja']);
    expect(INITIAL_STATE.a11y.language).toBe('ko');
    expect(parseA11y('{"largeText":false,"highContrast":false,"reduceMotion":false}')?.language).toBe('ko');
    expect(parseA11y('{"language":"ja"}')?.language).toBe('ja');
    expect(parseA11y('{"language":"fr","largeText":true}')?.language).toBe('ko');
    expect(appReducer(INITIAL_STATE, { type: 'a11y', a11y: { language: 'zh' } }).a11y.language).toBe('zh');
  });

  it('is chosen in 내정보 › 화면 and remounts the screens when it changes', () => {
    expect(ME).toContain("dispatch({ type: 'a11y', a11y: { language: lang } })");
    expect(ME).toContain('{LANG_NAMES[lang]}');
    expect(APP).toContain('setLanguage(a11y.language);');
    expect(APP).toContain('key={`${mode}-${a11y.largeText}-${a11y.language}`}');
  });
});

describe('tr', () => {
  it('returns Korean unchanged, and any text without a translation unchanged (content, names)', () => {
    expect(tr('길찾기')).toBe('길찾기');
    expect(tr('2026 애국한양응원제 : 오름', 'en')).toBe('2026 애국한양응원제 : 오름');
    expect(tr('', 'en')).toBe('');
  });

  it('translates exact UI strings into each language', () => {
    expect(tr('길찾기', 'en')).toBe('Directions');
    expect(tr('길찾기', 'zh')).toBe('导航');
    expect(tr('길찾기', 'ja')).toBe('道案内');
    setLanguage('ja');
    expect(getLanguage()).toBe('ja');
    expect(tr('축제')).toBe('学園祭');
  });

  it('handles counts and dates', () => {
    expect(tr('13곳', 'en')).toBe('13 places');
    expect(tr('10팀', 'ja')).toBe('10組');
    expect(tr('전체 3개', 'zh')).toBe('全部 3个');
    expect(tr('부스 (13)', 'en')).toBe('Booth (13)');
    expect(tr('10/1(목) – 10/2(금) · 한양대학교 서울캠퍼스', 'en')).toBe('10/1(Thu) – 10/2(Fri) · Hanyang Univ. Seoul Campus');
  });

  it('has a non-empty translation in every language for every row', () => {
    for (const [ko, row] of Object.entries(STRINGS)) {
      expect(row, ko).toHaveLength(3);
      for (const text of row) expect(text.trim().length, ko).toBeGreaterThan(0);
    }
  });

  it('is applied by the shared kit (titles, buttons, badges, sections, empty states, switches)', () => {
    for (const snippet of ['title = tr(title);', 'label = tr(label);', '{tr(message)}', '{trNode(children)}', 'tr(labels?.[item] ?? item)']) {
      expect(KIT).toContain(snippet);
    }
  });
});

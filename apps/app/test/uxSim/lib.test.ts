import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SCROLL_PAGES,
  UsageError,
  actionFromFlags,
  checkRunId,
  indexIds,
  isMapEmpty,
  metrics,
  normaliseDate,
  parseFlags,
  renderReport,
  screenKey,
  verifyExpectation,
} from './lib.mjs';

const observed = (texts: string[], elements: Array<{ index: number; role: string; label: string }> = []) => ({
  visibleTexts: texts.map((text) => ({ text })),
  elements,
});

describe('parseFlags', () => {
  it('받는 플래그만 통과시킨다', () => {
    expect(parseFlags('init', ['--task', 'T1', '--persona', 'P1'])).toEqual({ task: 'T1', persona: 'P1' });
  });

  it('모르는 플래그·명령이 받지 않는 플래그를 거부한다', () => {
    expect(() => parseFlags('init', ['--nope', 'x'])).toThrow(UsageError);
    expect(() => parseFlags('init', ['--tap', '1'])).toThrow(/init does not take --tap/);
  });

  it('값 없는 플래그와 위치 인자를 거부한다', () => {
    expect(() => parseFlags('init', ['--task'])).toThrow(/--task needs a value/);
    expect(() => parseFlags('init', ['T1'])).toThrow(/unexpected argument/);
  });

  it('숫자·짝·타입 플래그를 해석한다', () => {
    expect(parseFlags('act', ['--tap', '7'])).toEqual({ tap: 7 });
    expect(parseFlags('act', ['--at', '10', '20'])).toEqual({ at: [10, 20] });
    expect(parseFlags('act', ['--type', '3', '주점'])).toEqual({ type: [3, '주점'] });
  });
});

describe('actionFromFlags', () => {
  it('행동 하나만 허용한다', () => {
    expect(actionFromFlags({ scroll: 'down' })).toEqual({ type: 'scroll', direction: 'down', pages: DEFAULT_SCROLL_PAGES });
    expect(() => actionFromFlags({ tap: 1, back: true })).toThrow(/one action at a time/);
    expect(() => actionFromFlags({})).toThrow(/act needs one of/);
  });

  it('행동에 붙지 않는 플래그를 거부한다', () => {
    expect(() => actionFromFlags({ tap: 1, enter: true })).toThrow(/--enter only goes with --type/);
    expect(() => actionFromFlags({ scroll: 'down', pages: 0 })).toThrow(/--pages must be > 0/);
    expect(() => actionFromFlags({ scroll: 'left' })).toThrow(/--scroll needs up or down/);
  });
});

describe('normaliseDate / checkRunId', () => {
  it('날짜만 주면 한국 시간 정오로 본다', () => {
    expect(normaliseDate('2026-11-21')).toBe('2026-11-21T12:00:00+09:00');
    expect(() => normaliseDate('어제')).toThrow(UsageError);
  });

  it('경로 문자는 실행 id가 될 수 없다', () => {
    expect(checkRunId('T1-P1-20261121')).toBe('T1-P1-20261121');
    expect(() => checkRunId('a/b')).toThrow(UsageError);
    expect(() => checkRunId('latest')).toThrow(UsageError);
  });
});

describe('재생 검증', () => {
  it('기록한 화면 서명과 다르면 이유를 돌려준다', () => {
    const action = { type: 'tap', index: 0, expect: { screen: screenKey(observed(['주점 목록'])), target: { role: 'button', label: '부스' } } };
    expect(verifyExpectation(action, observed(['주점 목록'], [{ index: 0, role: 'button', label: '부스' }]))).toBeNull();
    expect(verifyExpectation(action, observed(['지도']))).toMatch(/screen signature/);
  });

  it('인덱스가 가리키는 요소가 바뀌면 실패한다', () => {
    const action = { type: 'tap', index: 0, expect: { screen: screenKey(observed(['목록'])), target: { role: 'button', label: '부스' } } };
    const moved = observed(['목록'], [{ index: 0, role: 'button', label: '길찾기' }]);
    expect(verifyExpectation(action, moved)).toMatch(/recorded/);
  });

  it('기록이 없는 옛 행동은 검사하지 않는다', () => {
    expect(verifyExpectation({ type: 'tap', index: 0 }, observed(['무엇이든']))).toBeNull();
  });
});

describe('지표와 보고서', () => {
  const steps = [
    { step: 0, action: { type: 'init' }, visibleTexts: [{ text: '홈' }], screenshot: 'step-000.png' },
    { step: 1, action: { type: 'tap', index: 2 }, result: { element: { role: 'button', label: '부스' } }, visibleTexts: [{ text: '축제' }], screenshot: 'step-001.png', useful: true },
    { step: 2, action: { type: 'scroll', direction: 'down', pages: 0.8 }, result: { moved: 120, atEnd: false, container: 0 }, visibleTexts: [{ text: '축제' }], screenshot: 'step-002.png', mistake: true },
  ];

  it('행동 수와 반복 화면을 센다', () => {
    expect(metrics(steps)).toMatchObject({ actions: 2, taps: 1, scrolls: 1, wrongTaps: 1, stuckSteps: 1, firstUseful: 1 });
  });

  it('보고서의 스크린샷 링크가 실행 폴더를 가리키고 결과 칸이 비어 있지 않다', () => {
    const md = renderReport({
      meta: { id: 'T1-P1', task: 'T1', persona: 'P1', width: 390, height: 844, fontScale: 1, status: 'done', date: '2026-11-21T12:00:00+09:00' },
      steps,
      notes: [],
      imageBase: '../../apps/app/test/uxSim/runs/T1-P1',
    });
    expect(md).toContain('(../../apps/app/test/uxSim/runs/T1-P1/step-001.png)');
    expect(md).toContain('| 1 | tap #2 | 부스 |');
    expect(md).toContain('120px');
    expect(md).toContain('고정 시각: 2026-11-21T12:00:00+09:00');
    expect(md).not.toMatch(/undefined|\[png\]\(null\)/);
  });
});

describe('indexIds / isMapEmpty', () => {
  it('색인에서 중복과 깨진 줄을 걷어낸다', () => {
    expect(indexIds('{"id":"a"}\n{"id":"a"}\nnot json\n{"id":"b"}\n')).toEqual(['a', 'b']);
  });

  it('지도 대체물이 비었는지를 센다', () => {
    expect(isMapEmpty({ places: 0, buildings: 0, booths: 0, gates: 0 })).toBe(true);
    expect(isMapEmpty({ places: 3, buildings: 0, booths: 0, gates: 0 })).toBe(false);
    expect(isMapEmpty({ places: 0, buildings: 0, booths: 0, gates: 0, route: true })).toBe(false);
  });
});

// R3 Task 5(b): 회색 후보 경로 중간점 시간 pill(순수 함수).
import { describe, expect, it } from 'vitest';
import { PILL_CLEARANCE_M, altRoutePills, altRoutePillText, polylineMidpoint, polylinePointAt, routePill, type AltRoute } from '../src/features/map/altRoutePills.ts';

const P = (lng: number, lat: number) => ({ lng, lat });
const alt = (over: Partial<AltRoute>): AltRoute => ({ id: 'no_stairs', label: '계단 없는 길', polyline: [P(127, 37.5), P(127.002, 37.5)], timeMin: 29, ...over });

describe('altRoutePillText', () => {
  it('shows whole minutes and rounds a fraction up', () => {
    expect(altRoutePillText(29)).toBe('29분');
    expect(altRoutePillText(1)).toBe('1분');
    expect(altRoutePillText(1.2)).toBe('2분');
  });
  it('reads 1분 미만 for zero and under a minute', () => {
    expect(altRoutePillText(0)).toBe('1분 미만');
    expect(altRoutePillText(0.4)).toBe('1분 미만');
  });
  it('gives no text for negative or non-finite times', () => {
    expect(altRoutePillText(-1)).toBeNull();
    expect(altRoutePillText(Number.NaN)).toBeNull();
    expect(altRoutePillText(Number.POSITIVE_INFINITY)).toBeNull();
  });
});

describe('polylineMidpoint', () => {
  it('is the halfway point by length, not by point count', () => {
    // 짧은 첫 구간 + 긴 둘째 구간: 점 개수 기준 가운데(두 번째 점)가 아니라 길이 절반 지점.
    const [lng, lat] = polylineMidpoint([P(127, 37.5), P(127.001, 37.5), P(127.009, 37.5)])!;
    expect(lng).toBeCloseTo(127.0045, 6);
    expect(lat).toBeCloseTo(37.5, 9);
  });
  it('interpolates inside a two-point line', () => {
    expect(polylineMidpoint([P(127, 37.5), P(127, 37.502)])![1]).toBeCloseTo(37.501, 6);
  });
  it('returns the point itself for a zero-length line', () => {
    expect(polylineMidpoint([P(127, 37.5), P(127, 37.5)])).toEqual([127, 37.5]);
  });
  it('rejects empty, single-point and invalid-coordinate lines', () => {
    expect(polylineMidpoint([])).toBeNull();
    expect(polylineMidpoint([P(127, 37.5)])).toBeNull();
    expect(polylineMidpoint([P(127, 37.5), P(Number.NaN, 37.5)])).toBeNull();
    expect(polylineMidpoint([P(127, 37.5), P(127, 95)])).toBeNull();
  });
});

describe('altRoutePills', () => {
  it('makes one pill per drawable candidate with time text and a spoken label', () => {
    const pills = altRoutePills([alt({}), alt({ id: 'main_road', label: '큰길 위주', timeMin: 0 })]);
    expect(pills.map((p) => [p.id, p.text, p.label])).toEqual([['no_stairs', '29분', '계단 없는 길 29분'], ['main_road', '1분 미만', '큰길 위주 1분 미만']]);
    expect(pills[0]!.lngLat[0]).toBeCloseTo(127.001, 6);
  });
  it('skips empty, short, invalid and bad-time candidates', () => {
    const pills = altRoutePills([
      alt({ id: 'empty', polyline: [] }),
      alt({ id: 'one', polyline: [P(127, 37.5)] }),
      alt({ id: 'bad', polyline: [P(127, 37.5), P(Number.POSITIVE_INFINITY, 37.5)] }),
      alt({ id: 'neg', timeMin: -3 }),
      alt({ id: 'ok' }),
    ]);
    expect(pills.map((p) => p.id)).toEqual(['ok']);
  });
  it('returns nothing for no candidates', () => {
    expect(altRoutePills([])).toEqual([]);
  });
});

// 실기기 피드백 4차: 선택 경로 시간 말풍선.
describe('polylinePointAt', () => {
  const line = [P(127, 37.5), P(127.001, 37.5), P(127.009, 37.5)];
  it('0.5 is the midpoint by length', () => {
    expect(polylinePointAt(line, 0.5)).toEqual(polylineMidpoint(line));
    expect(polylinePointAt(line, 0.5)![0]).toBeCloseTo(127.0045, 6);
  });
  it('0 and 1 are the two ends, and a fraction outside 0~1 is clamped', () => {
    expect(polylinePointAt(line, 0)).toEqual([127, 37.5]);
    expect(polylinePointAt(line, 1)![0]).toBeCloseTo(127.009, 9);
    expect(polylinePointAt(line, -2)).toEqual([127, 37.5]);
    expect(polylinePointAt(line, 3)![0]).toBeCloseTo(127.009, 9);
    expect(polylinePointAt(line, 0.25)![0]).toBeCloseTo(127.00225, 6);
  });
  it('gives null for bad input', () => {
    expect(polylinePointAt([], 0.5)).toBeNull();
    expect(polylinePointAt([P(127, 37.5)], 0.5)).toBeNull();
    expect(polylinePointAt([P(127, 37.5), P(Number.NaN, 37.5)], 0.5)).toBeNull();
    expect(polylinePointAt(line, Number.NaN)).toBeNull();
    expect(polylinePointAt(line, Number.POSITIVE_INFINITY)).toBeNull();
  });
});

describe('routePill', () => {
  // 동서로 약 880m(127.000 → 127.010).
  const line = [P(127, 37.5), P(127.01, 37.5)];
  it('sits at the midpoint with the same text as the grey pills', () => {
    const pill = routePill(line, 12, '선택한 경로')!;
    expect(pill.id).toBe('route');
    expect(pill.text).toBe('12분');
    expect(pill.label).toBe('선택한 경로 12분');
    expect(pill.lngLat[0]).toBeCloseTo(127.005, 6);
  });
  it('moves to the next fraction when a grey pill sits too close', () => {
    const pill = routePill(line, 12, '선택한 경로', [[127.005, 37.5]])!;
    expect(pill.lngLat[0]).toBeCloseTo(127.0038, 6); // 0.38
    const twoNear = routePill(line, 12, '선택한 경로', [[127.005, 37.5], [127.0038, 37.5]])!;
    expect(twoNear.lngLat[0]).toBeCloseTo(127.0062, 6); // 0.62
  });
  it('keeps the midpoint when grey pills are far enough', () => {
    expect(routePill(line, 3, 'x', [[127.0009, 37.5]])!.lngLat[0]).toBeCloseTo(127.005, 6);
  });
  it('takes the farthest spot when every spot is close (a very short line)', () => {
    const short = [P(127, 37.5), P(127.0001, 37.5)]; // 약 9m
    expect(PILL_CLEARANCE_M).toBe(28);
    const pill = routePill(short, 1, 'x', [[127.0001, 37.5]])!;
    expect(pill.lngLat[0]).toBeCloseTo(127.00003, 7); // 0.3 — 회색 말풍선에서 가장 먼 후보
  });
  it('gives null for negative or non-finite times and for lines that cannot be drawn', () => {
    expect(routePill(line, -1, 'x')).toBeNull();
    expect(routePill(line, Number.NaN, 'x')).toBeNull();
    expect(routePill(line, Number.POSITIVE_INFINITY, 'x')).toBeNull();
    expect(routePill([], 5, 'x')).toBeNull();
    expect(routePill([P(127, 37.5)], 5, 'x')).toBeNull();
    expect(routePill([P(127, 37.5), P(127, 95)], 5, 'x')).toBeNull();
  });
});

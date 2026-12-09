import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { FESTIVAL_BAND, liveSlotIndex, showsLive } from '../src/features/festival/festivalBand.ts';
import { N2_THEME } from '../src/ui/theme.ts';

const FESTIVAL = readFileSync(fileURLToPath(new URL('../src/features/festival/FestivalScreen.tsx', import.meta.url)), 'utf8');

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
const contrast = (a: string, b: string) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi! + 0.05) / (lo! + 0.05); };

const slot = (startsAt: string, endsAt: string | null = null) => ({ startsAt, rows: [{ endsAt }] });

describe('festival colour band', () => {
  it('applies the 한양 블루 band now; the night band (live highlight) is built but off', () => {
    expect(FESTIVAL_BAND).toBe('blue');
    expect(showsLive('blue')).toBe(false);
    expect(showsLive('night')).toBe(true);
    expect(FESTIVAL).toContain('bandTone={FESTIVAL_BAND}');
  });

  it('keeps every band text colour at AA (4.5:1) on its band', () => {
    for (const band of Object.values(N2_THEME.band)) {
      for (const text of [band.fg, band.muted, band.tabOff]) expect(contrast(text, band.bg)).toBeGreaterThan(4.5);
      expect(contrast(band.segOnText, band.segOn)).toBeGreaterThan(4.5);
      expect(contrast(band.accentText, band.accent)).toBeGreaterThan(4.5);
    }
  });
});

describe('liveSlotIndex', () => {
  const slots = [slot('2026-10-01T16:30:00+09:00'), slot('2026-10-01T20:00:00+09:00', '2026-10-01T22:00:00+09:00')];
  const at = (time: string) => Date.parse(`2026-10-01T${time}:00+09:00`);

  it('finds the slot playing now (a slot runs until the next one starts)', () => {
    expect(liveSlotIndex(slots, at('16:30'))).toBe(0);
    expect(liveSlotIndex(slots, at('19:59'))).toBe(0);
    expect(liveSlotIndex(slots, at('20:00'))).toBe(1);
  });

  it('ends the last slot at its endsAt, or the day closing time, else not live', () => {
    expect(liveSlotIndex(slots, at('21:59'))).toBe(1);
    expect(liveSlotIndex(slots, at('22:00'))).toBe(-1);
    expect(liveSlotIndex([slot('2026-10-01T20:00:00+09:00')], at('21:00'), '2026-10-01T23:00:00+09:00')).toBe(0);
    expect(liveSlotIndex([slot('2026-10-01T20:00:00+09:00')], at('21:00'))).toBe(-1);
    expect(liveSlotIndex(slots, at('15:00'))).toBe(-1);
  });
});

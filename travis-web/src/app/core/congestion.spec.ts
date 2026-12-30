import { describe, expect, it } from 'vitest';
import { formatAgo, statusOf, suggestCode, travelAdvice } from './congestion';

describe('congestion helpers', () => {
  it('uses the given thresholds', () => {
    expect(statusOf(39, { free_max: 39, moderate_max: 74 })).toBe('Free Flow');
    expect(statusOf(75, { free_max: 39, moderate_max: 74 })).toBe('Heavy');
    expect(statusOf(75, { free_max: 39, moderate_max: 90 })).toBe('Moderate');
  });

  it('suggests a free location code', () => {
    expect(suggestCode('Canselori Junction', [])).toBe('C');
    expect(suggestCode('Canselori Junction', ['C'])).toBe('CJ');
    expect(suggestCode('Canselori Junction', ['C', 'CJ'])).toBe('CA');
    expect(suggestCode('  ', [])).toBe('');
  });

  it('gives travel advice from the usual levels', () => {
    const hours = [60, 55, 30].map((congestion, i) => ({ hour: 17 + i, congestion }));
    expect(travelAdvice(80, hours, 39)).toEqual([
      'Busier than usual for this hour (usually 60%).',
      'Usually quieter from 19:00 (30%).',
    ]);
    expect(travelAdvice(39, hours, 39)).toEqual(['Quieter than usual for this hour (usually 60%).']);
    expect(travelAdvice(50, [{ hour: 1, congestion: null }], 39)).toEqual([]);
  });

  it('formats elapsed time', () => {
    expect([null, 5, 125, 7300].map(formatAgo)).toEqual(['—', '5s ago', '2m ago', '2h ago']);
  });
});

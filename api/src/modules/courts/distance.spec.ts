import { describe, expect, it } from 'vitest';
import { roundedKm } from './distance.js';

describe('roundedKm', () => {
  it('rounds to the nearest 100 m, in km', () => {
    expect(roundedKm(0)).toBe(0);
    expect(roundedKm(40)).toBe(0);
    expect(roundedKm(60)).toBe(0.1);
    expect(roundedKm(1_249)).toBe(1.2);
    expect(roundedKm(1_250)).toBe(1.3);
    expect(roundedKm(12_345.6)).toBe(12.3);
  });
});

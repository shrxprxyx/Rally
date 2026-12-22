import { describe, expect, it } from 'vitest';
import { latitudeSchema, longitudeSchema } from '@rally/shared';
import { CITIES } from './places';

describe('CITIES', () => {
  it('has a valid place for every city, which the courts endpoint will accept', () => {
    for (const city of CITIES) {
      expect(latitudeSchema.safeParse(city.lat).success, city.name).toBe(true);
      expect(longitudeSchema.safeParse(city.lng).success, city.name).toBe(true);
    }
  });

  it('lists each city once', () => {
    expect(new Set(CITIES.map((c) => c.name)).size).toBe(CITIES.length);
  });
});

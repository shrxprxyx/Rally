import { describe, expect, it } from 'vitest';
import { homePlaceKey, parseHomePlace, serializeHomePlace } from './homePlace';

describe('home place', () => {
  it('reads back what was saved', () => {
    const place = { name: 'Bengaluru', lat: 12.9716, lng: 77.5946 };
    expect(parseHomePlace(serializeHomePlace(place))).toEqual(place);
  });
  it('treats nothing, damage and impossible coordinates as not saved', () => {
    expect(parseHomePlace(null)).toBeNull();
    expect(parseHomePlace('')).toBeNull();
    expect(parseHomePlace('{not json')).toBeNull();
    expect(parseHomePlace('{"name":"X","lat":120,"lng":77}')).toBeNull();
    expect(parseHomePlace('{"lat":12,"lng":77}')).toBeNull();
  });
  it('keys by person with only characters secure storage allows', () => {
    expect(homePlaceKey('11111111-1111-4111-8111-111111111111')).toMatch(/^[\w.-]+$/);
  });
});

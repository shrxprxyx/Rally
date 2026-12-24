import { describe, expect, it } from 'vitest';
import { changesFrom, nameError, sameSports, setSkill, toggleSport } from './profileEdit';

const saved = { name: 'Asha', sports: [{ sport: 'badminton' as const, skillLevel: 2 as const }] };

describe('sports list', () => {
  it('adds a sport at a middle level and removes it again', () => {
    const added = toggleSport(saved.sports, 'football');
    expect(added).toEqual([...saved.sports, { sport: 'football', skillLevel: 3 }]);
    expect(toggleSport(added, 'football')).toEqual(saved.sports);
  });
  it('changes one sport’s level and leaves the rest', () => {
    expect(setSkill([...saved.sports, { sport: 'football', skillLevel: 3 }], 'football', 5)).toEqual([...saved.sports, { sport: 'football', skillLevel: 5 }]);
  });
  it('compares by sport and level, not order', () => {
    const a = [{ sport: 'football' as const, skillLevel: 1 as const }, { sport: 'badminton' as const, skillLevel: 2 as const }];
    expect(sameSports(a, [a[1]!, a[0]!])).toBe(true);
    expect(sameSports(a, [a[0]!, { sport: 'badminton', skillLevel: 3 }])).toBe(false);
  });
});

describe('changesFrom', () => {
  it('is empty when nothing changed', () => expect(changesFrom(saved, { ...saved })).toEqual({}));
  it('sends only the name when only the name changed, trimmed', () => expect(changesFrom(saved, { ...saved, name: '  Asha K ' })).toEqual({ name: 'Asha K' }));
  it('sends the whole sports list when it changed', () => {
    const sports = toggleSport(saved.sports, 'football');
    expect(changesFrom(saved, { name: 'Asha', sports })).toEqual({ sports });
  });
  it('sends an empty list when every sport was removed', () => expect(changesFrom(saved, { name: 'Asha', sports: [] })).toEqual({ sports: [] }));
});

describe('nameError', () => {
  it('accepts a name and refuses a blank or long one', () => {
    expect(nameError('Asha')).toBeUndefined();
    expect(nameError('   ')).toBe('Enter your name');
    expect(nameError('x'.repeat(81))).toBe('Use at most 80 characters');
  });
});

import { describe, expect, it } from 'vitest';
import { initialsOf } from './initials';

describe('initialsOf', () => {
  it('takes the first letters of the first and last word', () => {
    expect(initialsOf('Asha Nair')).toBe('AN');
    expect(initialsOf('Ravi Kumar Singh')).toBe('RS');
    expect(initialsOf('priya sharma')).toBe('PS');
  });

  it('copes with one word, extra spaces, and nothing', () => {
    expect(initialsOf('Ravi')).toBe('R');
    expect(initialsOf('  Asha   Nair  ')).toBe('AN');
    expect(initialsOf('   ')).toBe('?');
    expect(initialsOf('')).toBe('?');
  });
});

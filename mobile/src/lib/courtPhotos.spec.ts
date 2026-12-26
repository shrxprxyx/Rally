import { describe, expect, it } from 'vitest';
import { MAX_PHOTOS, roomFor, uploadSummary } from './courtPhotos';

describe('roomFor', () => {
  it('counts what is left, never below zero', () => {
    expect(MAX_PHOTOS).toBe(10);
    expect(roomFor(0)).toBe(10);
    expect(roomFor(7)).toBe(3);
    expect(roomFor(10)).toBe(0);
    expect(roomFor(12)).toBe(0);
  });
});

describe('uploadSummary', () => {
  it('says how many were added', () => {
    expect(uploadSummary({ added: 1, failed: 0 })).toEqual({ tone: 'info', text: '1 photo added.' });
    expect(uploadSummary({ added: 3, failed: 0 })).toEqual({ tone: 'info', text: '3 photos added.' });
  });
  it('says when nothing went up, with the reason', () => {
    expect(uploadSummary({ added: 0, failed: 1, message: 'Check your connection.' })).toEqual({ tone: 'danger', text: 'The photo could not be added. Check your connection.' });
    expect(uploadSummary({ added: 0, failed: 2 }).text).toBe('2 photos could not be added.');
  });
  it('says when some went up and some did not', () => {
    expect(uploadSummary({ added: 2, failed: 1, message: 'A court can have up to 10 photos' }).text).toBe('2 photos added, 1 could not be. A court can have up to 10 photos');
  });
});

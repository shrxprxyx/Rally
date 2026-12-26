import { describe, expect, it } from 'vitest';
import { ApiError } from './apiClient';
import { blockBody, blockFailure, blockText, draftError, istInstant } from './maintenance';

describe('istInstant', () => {
  it('turns a Kolkata wall-clock time into the UTC instant', () => {
    expect(istInstant('2031-01-10', '10:00').toISOString()).toBe('2031-01-10T04:30:00.000Z');
    expect(istInstant('2031-01-10', '04:00').toISOString()).toBe('2031-01-09T22:30:00.000Z');
  });
});

describe('blockBody', () => {
  it('sends both ends as UTC', () => {
    expect(blockBody({ date: '2031-01-10', start: '14:00', end: '16:30' })).toEqual({ startTime: '2031-01-10T08:30:00.000Z', endTime: '2031-01-10T11:00:00.000Z' });
  });
});

describe('draftError', () => {
  const now = new Date('2031-01-10T08:00:00Z'); // 1:30 pm in Kolkata
  it('accepts a time that is still ahead', () => expect(draftError({ date: '2031-01-10', start: '14:00', end: '16:00' }, now)).toBeUndefined());
  it('refuses an end before or equal to the start', () => {
    expect(draftError({ date: '2031-01-10', start: '16:00', end: '14:00' }, now)).toBe('It must start before it ends');
    expect(draftError({ date: '2031-01-10', start: '14:00', end: '14:00' }, now)).toBe('It must start before it ends');
  });
  it('refuses a block that is already over, but not one that is still running', () => {
    expect(draftError({ date: '2031-01-10', start: '10:00', end: '12:00' }, now)).toBe('That time is already over');
    expect(draftError({ date: '2031-01-10', start: '12:00', end: '15:00' }, now)).toBeUndefined();
  });
});

describe('blockText', () => {
  it('shows one day with the times', () => {
    expect(blockText({ startTime: '2031-01-10T08:30:00Z', endTime: '2031-01-10T11:00:00Z' })).toBe('Fri, 10 Jan, 2:00 pm to 4:30 pm');
  });
  it('shows both ends when it crosses midnight', () => {
    expect(blockText({ startTime: '2031-01-10T14:30:00Z', endTime: '2031-01-10T20:30:00Z' })).toBe('Fri, 10 Jan, 8:00 pm to Sat, 11 Jan, 2:00 am');
  });
});

describe('blockFailure', () => {
  it('explains a clash with a booking and what to do', () => {
    const text = blockFailure(new ApiError('client', 'That time overlaps a booking or another block', 409, 'TIME_TAKEN'));
    expect(text).toContain('Decline or cancel the booking first');
  });
  it('shows the API’s own message for anything else', () => {
    expect(blockFailure(new ApiError('client', 'That time is already over', 422, 'BLOCK_IN_PAST'))).toBe('That time is already over');
  });
});

import { describe, expect, it } from 'vitest';
import { ApiError } from './apiClient';
import { AuthFailure } from './auth';
import { GENERIC_MESSAGE, userMessage } from './errors';

describe('userMessage', () => {
  it('shows the message of an auth or API error', () => {
    expect(userMessage(new AuthFailure("That email and password don't match."))).toBe("That email and password don't match.");
    expect(userMessage(new ApiError('client', 'That slot is already taken', 409, 'SLOT_TAKEN'))).toBe('That slot is already taken');
  });

  it('hides everything else, including technical text', () => {
    expect(userMessage(new Error('relation "profiles" does not exist'))).toBe(GENERIC_MESSAGE);
    expect(userMessage('oops')).toBe(GENERIC_MESSAGE);
    expect(userMessage(undefined)).toBe(GENERIC_MESSAGE);
  });
});

import type { Profile } from '@rally/shared';
import { describe, expect, it } from 'vitest';
import { authErrorMessage, deriveAuthStatus, NETWORK_MESSAGE, type ProfileLookup } from './auth';

describe('authErrorMessage', () => {
  it('says a wrong password plainly, without hinting which half is wrong', () => {
    const message = authErrorMessage({ code: 'invalid_credentials', status: 400, message: 'Invalid login credentials' });
    expect(message).toMatch(/email and password don't match/i);
    expect(authErrorMessage({ status: 400, message: 'Invalid login credentials' })).toBe(message);
  });

  it('reports a network failure however it arrives', () => {
    expect(authErrorMessage({ name: 'AuthRetryableFetchError', status: 0, message: 'Network request failed' })).toBe(NETWORK_MESSAGE);
    expect(authErrorMessage({ status: 0 })).toBe(NETWORK_MESSAGE);
    expect(authErrorMessage({ message: 'fetch failed: java.net.ConnectException' })).toBe(NETWORK_MESSAGE);
    expect(authErrorMessage({ message: 'Network request failed' })).toBe(NETWORK_MESSAGE);
  });

  it('gives each sign-up problem its own message', () => {
    expect(authErrorMessage({ code: 'user_already_exists' })).toMatch(/already exists/i);
    expect(authErrorMessage({ code: 'email_exists' })).toMatch(/already exists/i);
    expect(authErrorMessage({ code: 'weak_password' })).toMatch(/stronger password/i);
    expect(authErrorMessage({ code: 'email_address_invalid' })).toMatch(/valid email/i);
    expect(authErrorMessage({ code: 'over_request_rate_limit' })).toMatch(/too many attempts/i);
    expect(authErrorMessage({ code: 'email_not_confirmed' })).toMatch(/confirm your email/i);
  });

  it('never shows raw server text for something it does not know', () => {
    const message = authErrorMessage({ code: 'unexpected_failure', status: 500, message: 'relation "users" does not exist' });
    expect(message).toBe('Something went wrong. Please try again.');
  });
});

const profile: Profile = { id: '11111111-1111-4111-8111-111111111111', role: 'player', name: 'Asha', photoPath: null, photoUrl: null, sports: [] };
const lookup = (l: ProfileLookup) => l;

describe('deriveAuthStatus', () => {
  it('is loading while the saved session is being looked for, whatever else is known', () => {
    expect(deriveAuthStatus({ restoring: true, hasSession: false, profile: lookup({ state: 'pending' }) })).toBe('loading');
    expect(deriveAuthStatus({ restoring: true, hasSession: true, profile: lookup({ state: 'done', profile }) })).toBe('loading');
  });

  it('is signed out without a session', () => {
    expect(deriveAuthStatus({ restoring: false, hasSession: false, profile: lookup({ state: 'pending' }) })).toBe('signedOut');
  });

  it('is loading while the profile is being read', () => {
    expect(deriveAuthStatus({ restoring: false, hasSession: true, profile: lookup({ state: 'pending' }) })).toBe('loading');
  });

  it('keeps a failed profile read apart from a missing profile', () => {
    expect(deriveAuthStatus({ restoring: false, hasSession: true, profile: lookup({ state: 'error' }) })).toBe('profileError');
    expect(deriveAuthStatus({ restoring: false, hasSession: true, profile: lookup({ state: 'done', profile: null }) })).toBe('needsProfile');
  });

  it('is ready with a profile', () => {
    expect(deriveAuthStatus({ restoring: false, hasSession: true, profile: lookup({ state: 'done', profile }) })).toBe('ready');
  });
});

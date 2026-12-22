import { profileSetupSchema, registerSchema, signInSchema } from '@rally/shared';
import { describe, expect, it } from 'vitest';
import { validate } from './forms';

describe('sign-in form', () => {
  it('passes with an email and any password, and trims the email', () => {
    expect(validate(signInSchema, { email: '  asha@example.com ', password: 'x' })).toEqual({ ok: true, data: { email: 'asha@example.com', password: 'x' } });
  });

  it('asks for what is missing, in words a person can read', () => {
    const result = validate(signInSchema, { email: '', password: '' });
    expect(result).toEqual({ ok: false, errors: { email: 'Enter a valid email address', password: 'Enter your password' } });
  });

  it('refuses an email that is not one', () => {
    for (const email of ['asha', 'asha@', '@example.com', 'asha@example', 'a b@example.com']) {
      expect(validate(signInSchema, { email, password: 'x' })).toMatchObject({ ok: false, errors: { email: 'Enter a valid email address' } });
    }
  });
});

describe('register form', () => {
  const valid = { email: 'asha@example.com', password: 'longenough', role: 'player' };

  it('passes with a good email, password and role', () => {
    expect(validate(registerSchema, valid)).toMatchObject({ ok: true });
    expect(validate(registerSchema, { ...valid, role: 'court_owner' })).toMatchObject({ ok: true });
  });

  it('holds the password to 8 to 72 characters', () => {
    expect(validate(registerSchema, { ...valid, password: 'short' })).toEqual({ ok: false, errors: { password: 'Use at least 8 characters' } });
    expect(validate(registerSchema, { ...valid, password: 'a'.repeat(73) })).toEqual({ ok: false, errors: { password: 'Use at most 72 characters' } });
    expect(validate(registerSchema, { ...valid, password: 'a'.repeat(72) })).toMatchObject({ ok: true });
  });

  it('reports each broken field once', () => {
    const result = validate(registerSchema, { email: 'nope', password: 'x', role: 'player' });
    expect(result).toEqual({ ok: false, errors: { email: 'Enter a valid email address', password: 'Use at least 8 characters' } });
  });
});

describe('profile setup form', () => {
  it('needs a name, trims it, and caps its length', () => {
    expect(validate(profileSetupSchema, { role: 'player', name: '  Asha  ' })).toEqual({ ok: true, data: { role: 'player', name: 'Asha' } });
    expect(validate(profileSetupSchema, { role: 'player', name: '   ' })).toEqual({ ok: false, errors: { name: 'Enter your name' } });
    expect(validate(profileSetupSchema, { role: 'player', name: 'a'.repeat(81) })).toEqual({ ok: false, errors: { name: 'Use at most 80 characters' } });
  });

  it('refuses a role that does not exist', () => {
    expect(validate(profileSetupSchema, { role: 'admin', name: 'Asha' })).toMatchObject({ ok: false, errors: { role: expect.any(String) } });
  });
});

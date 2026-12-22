import { describe, expect, it } from 'vitest';
import { routeFor } from './routes';

describe('routeFor', () => {
  it('sends each state to its own screen', () => {
    expect(routeFor('loading', null)).toBe('/loading');
    expect(routeFor('signedOut', null)).toBe('/login');
    expect(routeFor('profileError', null)).toBe('/profile-error');
    expect(routeFor('needsProfile', null)).toBe('/profile-setup');
  });

  it('sends a ready account to the home of its role', () => {
    expect(routeFor('ready', 'court_owner')).toBe('/owner');
    expect(routeFor('ready', 'player')).toBe('/player');
  });

  it('never sends a signed-out or unfinished account to a home screen, whatever role is left over', () => {
    expect(routeFor('signedOut', 'court_owner')).toBe('/login');
    expect(routeFor('needsProfile', 'player')).toBe('/profile-setup');
  });
});

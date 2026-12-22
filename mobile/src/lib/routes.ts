import type { Role } from '@rally/shared';
import type { AuthStatus } from './auth';

export type HomeRoute = '/loading' | '/login' | '/profile-error' | '/profile-setup' | '/owner' | '/player';

// Which screen matches the app's state. The front door uses it to decide where the app opens, and the root layout uses it to
// move the person when the state changes (signing in, signing out, finishing setup). One place, so the two cannot disagree.
export function routeFor(status: AuthStatus, role: Role | null): HomeRoute {
  switch (status) {
    case 'loading':
      return '/loading';
    case 'signedOut':
      return '/login';
    case 'profileError':
      return '/profile-error';
    case 'needsProfile':
      return '/profile-setup';
    case 'ready':
      return role === 'court_owner' ? '/owner' : '/player';
  }
}

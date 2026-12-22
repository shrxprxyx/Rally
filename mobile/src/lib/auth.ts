import type { Profile } from '@rally/shared';

// The pure rules of signing in, kept apart from React so they can be tested in plain Node (auth.spec.ts).

// The parts of a Supabase AuthError that matter here. `code` is the stable name, `status` is the HTTP status
// (0 or missing when the request never got an answer), and `message` is for people only as a last resort.
export type AuthErrorLike = { name?: string; code?: string; status?: number; message?: string };

export const NETWORK_MESSAGE = "Can't reach Rally. Check your internet connection and try again.";

// Turns what Supabase says into one sentence a person can act on. Unknown problems get a plain, safe sentence
// rather than whatever text the server sent.
export function authErrorMessage(error: AuthErrorLike): string {
  const { name, code, status, message = '' } = error;
  if (name === 'AuthRetryableFetchError' || status === 0 || /network request failed|fetch failed|failed to fetch/i.test(message)) {
    return NETWORK_MESSAGE;
  }
  switch (code) {
    case 'invalid_credentials':
      return "That email and password don't match. Check them and try again.";
    case 'user_already_exists':
    case 'email_exists':
      return 'An account with this email already exists. Sign in instead.';
    case 'weak_password':
      return 'Choose a stronger password. Use at least 8 characters.';
    case 'email_not_confirmed':
      return 'Confirm your email first. We sent you a link.';
    case 'over_request_rate_limit':
    case 'over_email_send_rate_limit':
      return 'Too many attempts. Wait a minute and try again.';
    case 'validation_failed':
    case 'email_address_invalid':
      return 'Enter a valid email address.';
    case 'signup_disabled':
      return 'New accounts cannot be created right now.';
  }
  // Older answers carry the reason only in the text.
  if (/invalid login credentials/i.test(message)) return "That email and password don't match. Check them and try again.";
  if (/already registered/i.test(message)) return 'An account with this email already exists. Sign in instead.';
  return 'Something went wrong. Please try again.';
}

// What the app is doing, from the person's point of view.
//   loading      Looking for a saved session when the app starts.
//   signedOut    No session: show the login screen.
//   profileError Signed in, but the profile could not be read (offline, server down). Show a retry, never the setup screen.
//   needsProfile Signed in, and the API says there is no profile yet: show the role and name setup.
//   ready        Signed in with a profile: show the tabs for their role.
export type AuthStatus = 'loading' | 'signedOut' | 'profileError' | 'needsProfile' | 'ready';

export type ProfileLookup = { state: 'pending' } | { state: 'error' } | { state: 'done'; profile: Profile | null };

export function deriveAuthStatus(input: { restoring: boolean; hasSession: boolean; profile: ProfileLookup }): AuthStatus {
  if (input.restoring) return 'loading';
  if (!input.hasSession) return 'signedOut';
  if (input.profile.state === 'pending') return 'loading';
  if (input.profile.state === 'error') return 'profileError';
  return input.profile.profile ? 'ready' : 'needsProfile';
}

// Thrown by the sign-in and sign-up actions. Its message is already written for the person, so a screen shows it as it is.
export class AuthFailure extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AuthFailure';
  }
}

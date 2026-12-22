import { ApiError } from './apiClient';
import { AuthFailure } from './auth';

export const GENERIC_MESSAGE = 'Something went wrong. Please try again.';

// The one sentence to show a person for anything that went wrong. Auth and API errors already carry a message written
// for them. Anything else is a bug, and its text could be technical or private, so it is never shown.
export function userMessage(error: unknown): string {
  return error instanceof AuthFailure || error instanceof ApiError ? error.message : GENERIC_MESSAGE;
}

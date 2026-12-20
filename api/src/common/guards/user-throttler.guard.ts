import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { AuthedRequest } from './auth.guard.js';

// Counts requests per logged-in user, so players behind one shared IP do not block each other.
// Public routes (no user) are counted per IP. Counts live in this process's memory.
@Injectable()
export class UserThrottlerGuard extends ThrottlerGuard {
  protected override async getTracker(req: AuthedRequest): Promise<string> {
    return req.user?.id ?? req.ip ?? 'unknown';
  }
}

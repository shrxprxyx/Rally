import { type CanActivate, type ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';

export type AuthUser = { id: string };
export type AuthedRequest = Request & { user?: AuthUser };

const DEV_USER_HEADER = 'x-dev-user-id';
const uuid = z.uuid();

// TEMPORARY stand-in for login (phase 1, part 2). It trusts a header, so it refuses to run in production.
// Part 3 replaces this with Supabase token checking. Routes keep `@UseGuards(AuthGuard)` and `@CurrentUser()`.
@Injectable()
export class AuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const id = req.header(DEV_USER_HEADER);
    if (process.env.NODE_ENV === 'production' || !id || !uuid.safeParse(id).success) {
      throw new UnauthorizedException('Missing or invalid token');
    }
    req.user = { id };
    return true;
  }
}

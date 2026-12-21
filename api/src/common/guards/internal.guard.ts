import { type CanActivate, type ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import { loadEnv } from '../../config/env.js';

const digest = (value: string) => createHash('sha256').update(value).digest();

// For the cron job's routes, which have no user login. The caller must send the shared secret in `x-internal-secret`.
// With no secret configured, nobody gets in. The comparison takes the same time whatever the guess is.
@Injectable()
export class InternalGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const secret = loadEnv().INTERNAL_TICK_SECRET;
    const sent = context.switchToHttp().getRequest<Request>().header('x-internal-secret');
    if (!secret || !sent || !timingSafeEqual(digest(sent), digest(secret))) throw new UnauthorizedException('Missing or invalid secret');
    return true;
  }
}

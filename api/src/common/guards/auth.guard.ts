import { type CanActivate, type ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Role } from '@rally/shared';
import type { Request } from 'express';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { z } from 'zod';
import { loadEnv } from '../../config/env.js';
import { IS_PUBLIC } from '../decorators/public.decorator.js';

// `role` is filled in by RolesGuard, and only on routes that use @Roles().
export type AuthUser = { id: string; role?: Role };
export type AuthedRequest = Request & { user?: AuthUser };

const userId = z.uuid();

// Global guard: every route needs a valid Supabase access token unless it is marked @Public().
// Supabase signs tokens with its own key pair. We fetch the public keys (and cache them), so no secret is needed here.
@Injectable()
export class AuthGuard implements CanActivate {
  private readonly issuer = `${loadEnv().SUPABASE_URL.replace(/\/$/, '')}/auth/v1`;
  private readonly keys = createRemoteJWKSet(new URL(`${this.issuer}/.well-known/jwks.json`));

  constructor(private readonly reflector: Reflector) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride<boolean | undefined>(IS_PUBLIC, [context.getHandler(), context.getClass()])) {
      return true;
    }
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const [scheme, token] = (req.header('authorization') ?? '').split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !token) throw new UnauthorizedException('Missing or invalid token');

    try {
      const { payload } = await jwtVerify(token, this.keys, { issuer: this.issuer, audience: 'authenticated' });
      req.user = { id: userId.parse(payload.sub) };
      return true;
    } catch {
      throw new UnauthorizedException('Missing or invalid token');
    }
  }
}

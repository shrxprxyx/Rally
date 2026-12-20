import { type CanActivate, type ExecutionContext, ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Role } from '@rally/shared';
import { eq } from 'drizzle-orm';
import { type Database, DB } from '../../db/db.module.js';
import { profiles } from '../../db/schema/index.js';
import { ROLES_KEY } from '../decorators/roles.decorator.js';
import type { AuthedRequest } from './auth.guard.js';

// Global guard, runs after AuthGuard. Routes without @Roles() pass straight through.
// A user who has no profile yet has no role, so they get 403 on role-limited routes.
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(DB) private readonly db: Database,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const allowed = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, [context.getHandler(), context.getClass()]);
    if (!allowed) return true;

    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const [profile] = req.user ? await this.db.select({ role: profiles.role }).from(profiles).where(eq(profiles.id, req.user.id)) : [];
    if (!req.user || !profile || !allowed.includes(profile.role)) throw new ForbiddenException('You do not have access to this');
    req.user.role = profile.role;
    return true;
  }
}

import {
  BadRequestException,
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { type Database, DB } from '../../db/db.module.js';
import { bookings, courts, facilities } from '../../db/schema/index.js';
import { OWNED_RESOURCE_KEY, type OwnedResource } from '../decorators/owned-resource.decorator.js';
import type { AuthedRequest } from './auth.guard.js';

const id = z.uuid();
const NAMES = { facility: 'Facility', court: 'Court', booking: 'Booking' } as const;

// Used on `/owner/*` routes that take an `:id` (NFR-6). Add it with @OwnsResource('facility' | 'court' | 'booking').
// A booking is owned through its court. A maintenance block is not a booking, so its id is 404 here.
// A resource that does not exist is 404, and one that belongs to another owner is 403.
// The role check (owners only) is done by the global RolesGuard, so this only checks who owns the resource.
@Injectable()
export class CourtOwnerGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Inject(DB) private readonly db: Database,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const resource = this.reflector.getAllAndOverride<OwnedResource | undefined>(OWNED_RESOURCE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!resource) throw new Error('CourtOwnerGuard needs @OwnsResource() on the route');

    const req = context.switchToHttp().getRequest<AuthedRequest & { params: { id?: string } }>();
    const parsed = id.safeParse(req.params.id);
    if (!parsed.success) throw new BadRequestException('Invalid id');

    const ownerId = await this.findOwner(resource, parsed.data);
    if (!ownerId) throw new NotFoundException(`${NAMES[resource]} not found`);
    if (ownerId !== req.user?.id) throw new ForbiddenException('You do not own this');
    return true;
  }

  private async findOwner(resource: OwnedResource, resourceId: string): Promise<string | undefined> {
    if (resource === 'facility') {
      const [row] = await this.db.select({ ownerId: facilities.ownerId }).from(facilities).where(eq(facilities.id, resourceId));
      return row?.ownerId;
    }
    if (resource === 'booking') {
      const [row] = await this.db
        .select({ ownerId: facilities.ownerId })
        .from(bookings)
        .innerJoin(courts, eq(courts.id, bookings.courtId))
        .innerJoin(facilities, eq(facilities.id, courts.facilityId))
        .where(and(eq(bookings.id, resourceId), eq(bookings.kind, 'booking')));
      return row?.ownerId;
    }
    const [row] = await this.db
      .select({ ownerId: facilities.ownerId })
      .from(courts)
      .innerJoin(facilities, eq(facilities.id, courts.facilityId))
      .where(eq(courts.id, resourceId));
    return row?.ownerId;
  }
}

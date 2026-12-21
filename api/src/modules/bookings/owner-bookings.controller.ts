import { Controller, Get, Query } from '@nestjs/common';
import { ownerBookingsQuerySchema, type OwnerBookingsQuery } from '@rally/shared';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import type { AuthUser } from '../../common/guards/auth.guard.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { OwnerBookingsService } from './owner-bookings.service.js';

// Routes only. Owners only. The list is limited to the caller's own courts inside the query itself.
@Controller('owner/bookings')
@Roles('court_owner')
export class OwnerBookingsController {
  constructor(private readonly bookings: OwnerBookingsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query(new ZodValidationPipe(ownerBookingsQuerySchema)) query: OwnerBookingsQuery) {
    return this.bookings.list(user.id, query);
  }
}

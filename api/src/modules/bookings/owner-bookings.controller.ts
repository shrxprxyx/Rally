import { Controller, Get, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ownerBookingsQuerySchema, type OwnerBookingsQuery } from '@rally/shared';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { OwnsResource } from '../../common/decorators/owned-resource.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import type { AuthUser } from '../../common/guards/auth.guard.js';
import { CourtOwnerGuard } from '../../common/guards/court-owner.guard.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { OwnerBookingsService } from './owner-bookings.service.js';

// Routes only. Owners only. The list is limited to the caller's own courts inside the query itself,
// and every route with an `:id` checks the booking belongs to one of the caller's courts (NFR-6).
@Controller('owner/bookings')
@Roles('court_owner')
export class OwnerBookingsController {
  constructor(private readonly bookings: OwnerBookingsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query(new ZodValidationPipe(ownerBookingsQuerySchema)) query: OwnerBookingsQuery) {
    return this.bookings.list(user.id, query);
  }

  @Post(':id/approve')
  @OwnsResource('booking')
  @UseGuards(CourtOwnerGuard)
  @HttpCode(200)
  approve(@Param('id') id: string) {
    return this.bookings.approve(id);
  }

  @Post(':id/reject')
  @OwnsResource('booking')
  @UseGuards(CourtOwnerGuard)
  @HttpCode(200)
  reject(@Param('id') id: string) {
    return this.bookings.reject(id);
  }

  @Post(':id/cancel')
  @OwnsResource('booking')
  @UseGuards(CourtOwnerGuard)
  @HttpCode(200)
  cancel(@Param('id') id: string) {
    return this.bookings.cancel(id);
  }
}

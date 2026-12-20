import { Body, Controller, Get, Param, Post, Query, UseInterceptors } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { createBookingSchema, type CreateBookingInput, type Pagination, paginationSchema } from '@rally/shared';
import { z } from 'zod';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import type { AuthUser } from '../../common/guards/auth.guard.js';
import { IdempotencyInterceptor } from '../../common/interceptors/idempotency.interceptor.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { loadEnv } from '../../config/env.js';
import { BookingsService } from './bookings.service.js';

// Routes only. Rules live in the service. Login is checked by the global AuthGuard.
@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Post()
  @Throttle({ default: { ttl: 60_000, limit: () => loadEnv().BOOKING_RATE_LIMIT } })
  @UseInterceptors(IdempotencyInterceptor)
  create(@CurrentUser() user: AuthUser, @Body(new ZodValidationPipe(createBookingSchema)) body: CreateBookingInput) {
    return this.bookings.create(user.id, body);
  }

  @Get()
  list(@CurrentUser() user: AuthUser, @Query(new ZodValidationPipe(paginationSchema)) page: Pagination) {
    return this.bookings.list(user.id, page);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthUser, @Param('id', new ZodValidationPipe(z.uuid())) id: string) {
    return this.bookings.get(user.id, id);
  }
}

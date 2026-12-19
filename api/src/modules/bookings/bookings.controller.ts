import { Body, Controller, Get, Param, Post, Query, UseGuards, UseInterceptors } from '@nestjs/common';
import { createBookingSchema, type CreateBookingInput, type Pagination, paginationSchema } from '@rally/shared';
import { z } from 'zod';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { AuthGuard, type AuthUser } from '../../common/guards/auth.guard.js';
import { IdempotencyInterceptor } from '../../common/interceptors/idempotency.interceptor.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { BookingsService } from './bookings.service.js';

// Routes only. Rules live in the service.
@Controller('bookings')
@UseGuards(AuthGuard)
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Post()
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

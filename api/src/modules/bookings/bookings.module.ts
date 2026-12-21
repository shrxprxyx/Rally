import { Module } from '@nestjs/common';
import { BookingsController } from './bookings.controller.js';
import { BookingExpiryService } from './booking-expiry.service.js';
import { BookingsRepository } from './bookings.repository.js';
import { BookingsService } from './bookings.service.js';
import { OwnerBookingsController } from './owner-bookings.controller.js';
import { OwnerBookingsRepository } from './owner-bookings.repository.js';
import { OwnerBookingsService } from './owner-bookings.service.js';

@Module({
  controllers: [BookingsController, OwnerBookingsController],
  providers: [BookingsService, BookingsRepository, OwnerBookingsService, OwnerBookingsRepository, BookingExpiryService],
  exports: [BookingExpiryService],
})
export class BookingsModule {}

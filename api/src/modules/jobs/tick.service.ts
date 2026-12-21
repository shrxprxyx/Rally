import { Injectable } from '@nestjs/common';
import { BookingExpiryService } from '../bookings/booking-expiry.service.js';

// Everything that has to happen on a clock. Each job is safe to run twice, so a late or doubled tick does no harm.
// Later phases add their jobs here.
@Injectable()
export class TickService {
  constructor(private readonly expiry: BookingExpiryService) {}

  async run() {
    return { bookings: await this.expiry.expirePending() };
  }
}

import { Module } from '@nestjs/common';
import { DbModule } from './db/db.module.js';
import { BookingsModule } from './modules/bookings/bookings.module.js';
import { HealthController } from './modules/health/health.controller.js';

@Module({ imports: [DbModule, BookingsModule], controllers: [HealthController] })
export class AppModule {}

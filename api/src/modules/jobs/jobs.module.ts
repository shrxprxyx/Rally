import { Module } from '@nestjs/common';
import { BookingsModule } from '../bookings/bookings.module.js';
import { JobsController } from './jobs.controller.js';
import { TickService } from './tick.service.js';

@Module({
  imports: [BookingsModule],
  controllers: [JobsController],
  providers: [TickService],
})
export class JobsModule {}

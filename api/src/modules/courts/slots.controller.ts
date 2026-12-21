import { Controller, Get, Param, Query } from '@nestjs/common';
import { slotsQuerySchema, type SlotsQuery } from '@rally/shared';
import { z } from 'zod';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { SlotsService } from './slots.service.js';

// Routes only. Any logged-in user with a profile can look at slots; booking one is checked in the bookings module.
@Controller('courts')
@Roles('player', 'court_owner')
export class SlotsController {
  constructor(private readonly slots: SlotsService) {}

  @Get(':id/slots')
  list(@Param('id', new ZodValidationPipe(z.uuid())) id: string, @Query(new ZodValidationPipe(slotsQuerySchema)) query: SlotsQuery) {
    return this.slots.forDate(id, query.date);
  }
}

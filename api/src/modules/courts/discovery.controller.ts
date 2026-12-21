import { Controller, Get, Param, Query } from '@nestjs/common';
import { listCourtsQuerySchema, type ListCourtsQuery, slotsQuerySchema, type SlotsQuery } from '@rally/shared';
import { z } from 'zod';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { DiscoveryService } from './discovery.service.js';
import { SlotsService } from './slots.service.js';

const idParam = () => new ZodValidationPipe(z.uuid());

// Routes only. What players see of courts. Any logged-in user with a profile can look; booking is checked in the bookings module.
@Controller('courts')
@Roles('player', 'court_owner')
export class DiscoveryController {
  constructor(
    private readonly discovery: DiscoveryService,
    private readonly slots: SlotsService,
  ) {}

  @Get()
  list(@Query(new ZodValidationPipe(listCourtsQuerySchema)) query: ListCourtsQuery) {
    return this.discovery.list(query);
  }

  @Get(':id')
  detail(@Param('id', idParam()) id: string) {
    return this.discovery.detail(id);
  }

  @Get(':id/slots')
  slotsOn(@Param('id', idParam()) id: string, @Query(new ZodValidationPipe(slotsQuerySchema)) query: SlotsQuery) {
    return this.slots.forDate(id, query.date);
  }
}

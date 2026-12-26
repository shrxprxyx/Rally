import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import {
  createFacilitySchema,
  type CreateFacilityInput,
  type Pagination,
  paginationSchema,
  updateFacilitySchema,
  type UpdateFacilityInput,
} from '@rally/shared';
import { z } from 'zod';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { OwnsResource } from '../../common/decorators/owned-resource.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import type { AuthUser } from '../../common/guards/auth.guard.js';
import { CourtOwnerGuard } from '../../common/guards/court-owner.guard.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { FacilitiesService } from './facilities.service.js';

// Routes only. Owners only; routes with an `:id` also check the facility is theirs.
@Controller('owner/facilities')
@Roles('court_owner')
export class FacilitiesController {
  constructor(private readonly facilities: FacilitiesService) {}

  @Post()
  create(@CurrentUser() user: AuthUser, @Body(new ZodValidationPipe(createFacilitySchema)) body: CreateFacilityInput) {
    return this.facilities.create(user.id, body);
  }

  @Get()
  list(@CurrentUser() user: AuthUser, @Query(new ZodValidationPipe(paginationSchema)) page: Pagination) {
    return this.facilities.list(user.id, page);
  }

  @Get(':id')
  @UseGuards(CourtOwnerGuard)
  @OwnsResource('facility')
  get(@Param('id', new ZodValidationPipe(z.uuid())) id: string) {
    return this.facilities.get(id);
  }

  @Patch(':id')
  @UseGuards(CourtOwnerGuard)
  @OwnsResource('facility')
  update(@Param('id', new ZodValidationPipe(z.uuid())) id: string, @Body(new ZodValidationPipe(updateFacilitySchema)) body: UpdateFacilityInput) {
    return this.facilities.update(id, body);
  }
}

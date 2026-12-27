import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query, UseGuards } from '@nestjs/common';
import {
  addImageSchema,
  type AddImageInput,
  createBlockSchema,
  type CreateBlockInput,
  createCourtSchema,
  type CreateCourtInput,
  type Pagination,
  paginationSchema,
  requestUploadSchema,
  type RequestUploadInput,
  setHoursSchema,
  type SetHoursInput,
  setPricesSchema,
  type SetPricesInput,
  updateCourtSchema,
  type UpdateCourtInput,
} from '@rally/shared';
import { z } from 'zod';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { OwnsResource } from '../../common/decorators/owned-resource.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import type { AuthUser } from '../../common/guards/auth.guard.js';
import { CourtOwnerGuard } from '../../common/guards/court-owner.guard.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { CourtsService } from './courts.service.js';

const idParam = () => new ZodValidationPipe(z.uuid());

// Routes only. Owners only, and every route here checks the facility or court is the caller's.
@Controller('owner')
@Roles('court_owner')
@UseGuards(CourtOwnerGuard)
export class CourtsController {
  constructor(private readonly courts: CourtsService) {}

  @Post('facilities/:id/courts')
  @OwnsResource('facility')
  create(@Param('id', idParam()) id: string, @Body(new ZodValidationPipe(createCourtSchema)) body: CreateCourtInput) {
    return this.courts.create(id, body);
  }

  @Get('facilities/:id/courts')
  @OwnsResource('facility')
  list(@Param('id', idParam()) id: string, @Query(new ZodValidationPipe(paginationSchema)) page: Pagination) {
    return this.courts.list(id, page);
  }

  @Patch('courts/:id')
  @OwnsResource('court')
  update(@Param('id', idParam()) id: string, @Body(new ZodValidationPipe(updateCourtSchema)) body: UpdateCourtInput) {
    return this.courts.update(id, body);
  }

  @Put('courts/:id/prices')
  @OwnsResource('court')
  setPrices(@Param('id', idParam()) id: string, @Body(new ZodValidationPipe(setPricesSchema)) body: SetPricesInput) {
    return this.courts.setPrices(id, body);
  }

  @Post('courts/:id/blocks')
  @OwnsResource('court')
  createBlock(
    @CurrentUser() user: AuthUser,
    @Param('id', idParam()) id: string,
    @Body(new ZodValidationPipe(createBlockSchema)) body: CreateBlockInput,
  ) {
    return this.courts.createBlock(id, user.id, body);
  }

  @Post('courts/:id/uploads')
  @OwnsResource('court')
  requestUpload(@Param('id', idParam()) id: string, @Body(new ZodValidationPipe(requestUploadSchema)) body: RequestUploadInput) {
    return this.courts.requestUpload(id, body);
  }

  @Post('courts/:id/images')
  @OwnsResource('court')
  addImage(@Param('id', idParam()) id: string, @Body(new ZodValidationPipe(addImageSchema)) body: AddImageInput) {
    return this.courts.addImage(id, body);
  }

  @Delete('courts/:id/images/:imageId')
  @OwnsResource('court')
  @HttpCode(204)
  deleteImage(@Param('id', idParam()) id: string, @Param('imageId', idParam()) imageId: string) {
    return this.courts.deleteImage(id, imageId);
  }

  @Get('courts/:id/blocks')
  @OwnsResource('court')
  listBlocks(@Param('id', idParam()) id: string, @Query(new ZodValidationPipe(paginationSchema)) page: Pagination) {
    return this.courts.listBlocks(id, page);
  }

  @Delete('courts/:id/blocks/:blockId')
  @OwnsResource('court')
  @HttpCode(204)
  deleteBlock(@Param('id', idParam()) id: string, @Param('blockId', idParam()) blockId: string) {
    return this.courts.deleteBlock(id, blockId);
  }

  @Put('courts/:id/hours')
  @OwnsResource('court')
  setHours(@Param('id', idParam()) id: string, @Body(new ZodValidationPipe(setHoursSchema)) body: SetHoursInput) {
    return this.courts.setHours(id, body);
  }
}

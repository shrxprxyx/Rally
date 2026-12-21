import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module.js';
import { CourtsController } from './courts.controller.js';
import { CourtsRepository } from './courts.repository.js';
import { CourtsService } from './courts.service.js';
import { SlotsController } from './slots.controller.js';
import { SlotsRepository } from './slots.repository.js';
import { SlotsService } from './slots.service.js';

@Module({
  imports: [StorageModule],
  controllers: [CourtsController, SlotsController],
  providers: [CourtsService, CourtsRepository, SlotsService, SlotsRepository],
})
export class CourtsModule {}

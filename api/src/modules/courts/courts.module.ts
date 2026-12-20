import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module.js';
import { CourtsController } from './courts.controller.js';
import { CourtsRepository } from './courts.repository.js';
import { CourtsService } from './courts.service.js';

@Module({
  imports: [StorageModule],
  controllers: [CourtsController],
  providers: [CourtsService, CourtsRepository],
})
export class CourtsModule {}

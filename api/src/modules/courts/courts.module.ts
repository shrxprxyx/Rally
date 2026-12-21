import { Module } from '@nestjs/common';
import { StorageModule } from '../storage/storage.module.js';
import { CourtsController } from './courts.controller.js';
import { CourtsRepository } from './courts.repository.js';
import { CourtsService } from './courts.service.js';
import { DiscoveryController } from './discovery.controller.js';
import { DiscoveryRepository } from './discovery.repository.js';
import { DiscoveryService } from './discovery.service.js';
import { SlotsRepository } from './slots.repository.js';
import { SlotsService } from './slots.service.js';

@Module({
  imports: [StorageModule],
  controllers: [CourtsController, DiscoveryController],
  providers: [CourtsService, CourtsRepository, DiscoveryService, DiscoveryRepository, SlotsService, SlotsRepository],
})
export class CourtsModule {}

import { Module } from '@nestjs/common';
import { DbModule } from './db/db.module.js';
import { HealthController } from './modules/health/health.controller.js';

@Module({ imports: [DbModule], controllers: [HealthController] })
export class AppModule {}

import { Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { Public } from '../../common/decorators/public.decorator.js';
import { InternalGuard } from '../../common/guards/internal.guard.js';
import { TickService } from './tick.service.js';

// Called by cron every minute, not by users: no login, but the shared secret is required.
@Controller('internal')
@Public()
@UseGuards(InternalGuard)
export class JobsController {
  constructor(private readonly tick: TickService) {}

  @Post('tick')
  @HttpCode(200)
  run() {
    return this.tick.run();
  }
}

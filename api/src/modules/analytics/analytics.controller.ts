import { Controller, Get, Query } from '@nestjs/common';
import { analyticsQuerySchema, type AnalyticsQuery } from '@rally/shared';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import type { AuthUser } from '../../common/guards/auth.guard.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { AnalyticsService } from './analytics.service.js';

// Routes only. Owners only, and the numbers come from the caller's own courts alone.
@Controller('owner/analytics')
@Roles('court_owner')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Get()
  summary(@CurrentUser() user: AuthUser, @Query(new ZodValidationPipe(analyticsQuerySchema)) query: AnalyticsQuery) {
    return this.analytics.summary(user.id, query);
  }
}

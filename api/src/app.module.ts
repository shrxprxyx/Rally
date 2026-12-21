import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuthGuard } from './common/guards/auth.guard.js';
import { RolesGuard } from './common/guards/roles.guard.js';
import { UserThrottlerGuard } from './common/guards/user-throttler.guard.js';
import { loadEnv } from './config/env.js';
import { DbModule } from './db/db.module.js';
import { AnalyticsModule } from './modules/analytics/analytics.module.js';
import { BookingsModule } from './modules/bookings/bookings.module.js';
import { CourtsModule } from './modules/courts/courts.module.js';
import { FacilitiesModule } from './modules/facilities/facilities.module.js';
import { JobsModule } from './modules/jobs/jobs.module.js';
import { HealthController } from './modules/health/health.controller.js';
import { ProfilesModule } from './modules/profiles/profiles.module.js';
import { WalletModule } from './modules/wallet/wallet.module.js';

@Module({
  imports: [
    DbModule,
    ThrottlerModule.forRoot({ throttlers: [{ ttl: 60_000, limit: () => loadEnv().API_RATE_LIMIT }] }),
    ProfilesModule,
    WalletModule,
    FacilitiesModule,
    CourtsModule,
    BookingsModule,
    JobsModule,
    AnalyticsModule,
  ],
  controllers: [HealthController],
  // Order matters: log in first, so the rate limit can count per user, then check the role.
  providers: [
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: UserThrottlerGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}

import { Body, Controller, Get, Headers, Post, Query, UseInterceptors } from '@nestjs/common';
import { type Pagination, paginationSchema, topUpSchema, type TopUpInput } from '@rally/shared';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import type { AuthUser } from '../../common/guards/auth.guard.js';
import { Roles } from '../../common/decorators/roles.decorator.js';
import { IdempotencyInterceptor } from '../../common/interceptors/idempotency.interceptor.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { WalletService } from './wallet.service.js';

// Routes only. The wallet always belongs to the logged-in user. Either role, but a profile must exist first.
@Controller('me/wallet')
@Roles('player', 'court_owner')
export class WalletController {
  constructor(private readonly wallet: WalletService) {}

  @Get()
  get(@CurrentUser() user: AuthUser, @Query(new ZodValidationPipe(paginationSchema)) page: Pagination) {
    return this.wallet.get(user.id, page);
  }

  // Simulated "add money" for testing. No real payment happens.
  @Post('top-up')
  @UseInterceptors(IdempotencyInterceptor)
  topUp(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(topUpSchema)) body: TopUpInput,
    @Headers('idempotency-key') requestKey?: string,
  ) {
    return this.wallet.topUp(user.id, body.amountPaise, requestKey);
  }
}

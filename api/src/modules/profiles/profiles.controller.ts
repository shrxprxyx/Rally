import { Body, Controller, Get, Patch } from '@nestjs/common';
import { updateMeSchema, type UpdateMeInput } from '@rally/shared';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import type { AuthUser } from '../../common/guards/auth.guard.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { ProfilesService } from './profiles.service.js';

// Routes only. The profile always belongs to the logged-in user, so there is no id in the path.
@Controller('me')
export class ProfilesController {
  constructor(private readonly profiles: ProfilesService) {}

  @Get()
  get(@CurrentUser() user: AuthUser) {
    return this.profiles.get(user.id);
  }

  @Patch()
  update(@CurrentUser() user: AuthUser, @Body(new ZodValidationPipe(updateMeSchema)) body: UpdateMeInput) {
    return this.profiles.update(user.id, body);
  }
}

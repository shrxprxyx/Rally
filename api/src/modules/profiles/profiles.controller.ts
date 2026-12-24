import { Body, Controller, Get, Patch, Post } from '@nestjs/common';
import { requestUploadSchema, updateMeSchema, type RequestUploadInput, type UpdateMeInput } from '@rally/shared';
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

  // Step 1 of changing the photo: a one-time link to upload one file into the caller's own folder. Step 2 is PATCH /me with its path.
  @Post('photo-upload')
  requestPhotoUpload(@CurrentUser() user: AuthUser, @Body(new ZodValidationPipe(requestUploadSchema)) body: RequestUploadInput) {
    return this.profiles.requestPhotoUpload(user.id, body);
  }

  @Patch()
  update(@CurrentUser() user: AuthUser, @Body(new ZodValidationPipe(updateMeSchema)) body: UpdateMeInput) {
    return this.profiles.update(user.id, body);
  }
}

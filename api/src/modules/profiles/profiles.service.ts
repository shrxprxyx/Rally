import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { UpdateMeInput } from '@rally/shared';
import { ProfilesRepository } from './profiles.repository.js';

// Profile creation: the row is created lazily by the user's first PATCH /v1/me, which carries the role chosen
// in the app (ACC-2). A database trigger could not know that role. Once set, the role is locked.
@Injectable()
export class ProfilesService {
  constructor(private readonly repo: ProfilesRepository) {}

  async get(id: string) {
    const profile = await this.repo.find(id);
    if (!profile) throw new NotFoundException({ message: 'Profile not set up yet', code: 'PROFILE_NOT_FOUND' });
    return profile;
  }

  async update(id: string, { role, ...fields }: UpdateMeInput) {
    let current = await this.repo.findRole(id);
    if (!current) {
      if (!role || !fields.name) {
        throw new BadRequestException({ message: 'Choose a role and a name to set up your profile', code: 'PROFILE_INCOMPLETE' });
      }
      await this.repo.create(id, role, fields.name);
      current = await this.repo.findRole(id);
    }
    if (role && role !== current) {
      throw new ForbiddenException({ message: 'Your role cannot be changed', code: 'ROLE_LOCKED' });
    }
    await this.repo.update(id, fields);
    return this.get(id);
  }
}

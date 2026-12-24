import { BadRequestException, ForbiddenException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { IMAGE_EXTENSIONS, type RequestUploadInput, type UpdateMeInput } from '@rally/shared';
import { StorageService } from '../storage/storage.service.js';
import { ProfilesRepository } from './profiles.repository.js';

// Profile creation: the row is created lazily by the user's first PATCH /v1/me, which carries the role chosen
// in the app (ACC-2). A database trigger could not know that role. Once set, the role is locked.
@Injectable()
export class ProfilesService {
  constructor(
    private readonly repo: ProfilesRepository,
    private readonly storage: StorageService,
  ) {}

  async get(id: string) {
    const profile = await this.repo.find(id);
    if (!profile) throw new NotFoundException({ message: 'Profile not set up yet', code: 'PROFILE_NOT_FOUND' });
    return { ...profile, photoUrl: profile.photoPath ? this.storage.publicUrl(profile.photoPath) : null };
  }

  // The path is chosen here, under the caller's own folder, so nobody can write into another person's photos.
  requestPhotoUpload(id: string, { contentType }: RequestUploadInput) {
    return this.storage.createSignedUpload(`profiles/${id}/${randomUUID()}.${IMAGE_EXTENSIONS[contentType]}`);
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
    const previousPhoto = fields.photoPath === undefined ? undefined : (await this.repo.find(id))?.photoPath;
    if (fields.photoPath !== undefined) await this.checkPhoto(id, fields.photoPath);
    await this.repo.update(id, fields);
    // The old file is no longer used. Best effort: a failure only leaves an unused file behind.
    if (previousPhoto && previousPhoto !== fields.photoPath) await this.storage.remove(previousPhoto);
    return this.get(id);
  }

  // A photo must be a file this person uploaded with their own link, and it must really be there.
  private async checkPhoto(id: string, path: string) {
    if (!path.startsWith(`profiles/${id}/`)) {
      throw new BadRequestException({ message: 'That path belongs to someone else', code: 'INVALID_PHOTO_PATH' });
    }
    if (!(await this.storage.exists(path))) {
      throw new UnprocessableEntityException({ message: 'Upload the file first, then save it', code: 'PHOTO_NOT_UPLOADED' });
    }
  }
}

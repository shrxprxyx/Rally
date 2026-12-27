import { BadRequestException, ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { IMAGE_EXTENSIONS, RULES, type AddImageInput, type CreateBlockInput, type CreateCourtInput, type Pagination, type RequestUploadInput, type SetHoursInput, type SetPricesInput, type UpdateCourtInput } from '@rally/shared';
import { randomUUID } from 'node:crypto';
import { EXCLUSION_VIOLATION, pgErrorCode } from '../../db/pg-errors.js';
import { StorageService } from '../storage/storage.service.js';
import { CourtsRepository } from './courts.repository.js';

// Owners can set up courts while the facility is still `pending`. Players only see them once it is verified (SRS 8.3).
// Changing hours or sports never touches bookings that already exist, so no player is cancelled by an edit.
@Injectable()
export class CourtsService {
  constructor(
    private readonly repo: CourtsRepository,
    private readonly storage: StorageService,
  ) {}

  // Every court the owner sees carries its photos with a ready-to-use public link.
  private present<T extends { images: { path: string }[] }>(court: T) {
    return { ...court, images: court.images.map((image) => ({ ...image, url: this.storage.publicUrl(image.path) })) };
  }

  private async view(id: string) {
    const court = await this.repo.findOne(id);
    return court && this.present(court);
  }

  async create(facilityId: string, input: CreateCourtInput) {
    return this.view(await this.repo.insert(facilityId, input));
  }

  async update(id: string, input: UpdateCourtInput) {
    await this.repo.update(id, input);
    return this.view(id);
  }

  async setHours(id: string, { hours }: SetHoursInput) {
    await this.repo.setHours(id, hours);
    return this.view(id);
  }

  // Replaces all of the court's prices. A price for a sport the court does not offer is refused, so a typo
  // cannot leave a price that nothing can use. A slot with no price cannot be booked.
  async setPrices(id: string, { prices }: SetPricesInput) {
    const court = (await this.repo.findOne(id))!;
    const unknown = prices.find((p) => !court.sports.includes(p.sport));
    if (unknown) {
      throw new UnprocessableEntityException({ message: `This court does not offer ${unknown.sport}`, code: 'SPORT_NOT_OFFERED' });
    }
    await this.repo.setPrices(id, prices);
    return this.view(id);
  }

  // Blocks time for maintenance (OWN-6). It never cancels anyone: if a booking, a request waiting for approval
  // or another block is already in that time, the whole request fails with 409 and the owner decides what to do.
  async createBlock(courtId: string, ownerId: string, input: CreateBlockInput) {
    const startTime = new Date(input.startTime);
    const endTime = new Date(input.endTime);
    if (endTime <= new Date()) {
      throw new UnprocessableEntityException({ message: 'That time is already over', code: 'BLOCK_IN_PAST' });
    }
    try {
      return await this.repo.insertBlock(courtId, ownerId, startTime, endTime);
    } catch (error) {
      if (pgErrorCode(error) === EXCLUSION_VIOLATION) {
        throw new ConflictException({ message: 'That time overlaps a booking or another block', code: 'TIME_TAKEN' });
      }
      throw error;
    }
  }

  // Step 1 of adding a photo: a one-time link to upload one file of the given type. The path is chosen here, under
  // the court's own folder, so an owner can only ever write into their own court's photos.
  async requestUpload(courtId: string, { contentType }: RequestUploadInput) {
    if ((await this.repo.countImages(courtId)) >= RULES.court.maxImages) throw this.tooManyImages();
    return this.storage.createSignedUpload(`courts/${courtId}/${randomUUID()}.${IMAGE_EXTENSIONS[contentType]}`);
  }

  // Step 2, after the app has uploaded the file: add the photo to the court. The file must really be there.
  async addImage(courtId: string, { path }: AddImageInput) {
    if (!path.startsWith(`courts/${courtId}/`)) {
      throw new BadRequestException({ message: 'That path belongs to another court', code: 'INVALID_IMAGE_PATH' });
    }
    if (!(await this.storage.exists(path))) {
      throw new UnprocessableEntityException({ message: 'Upload the file first, then add it', code: 'IMAGE_NOT_UPLOADED' });
    }
    const result = await this.repo.addImage(courtId, path, RULES.court.maxImages);
    if ('full' in result) throw this.tooManyImages();
    const { id, position } = result.image;
    return { id, path, position, url: this.storage.publicUrl(path) };
  }

  async deleteImage(courtId: string, imageId: string) {
    const path = await this.repo.deleteImage(courtId, imageId);
    if (!path) throw new NotFoundException('Image not found');
    await this.storage.remove(path);
  }

  private tooManyImages() {
    return new UnprocessableEntityException({ message: `A court can have up to ${RULES.court.maxImages} photos`, code: 'TOO_MANY_IMAGES' });
  }

  async listBlocks(courtId: string, { limit, offset }: Pagination) {
    const items = await this.repo.listBlocks(courtId, new Date(), limit, offset);
    return { items, limit, offset };
  }

  // Takes the block away, which frees the time for players again.
  async deleteBlock(courtId: string, blockId: string) {
    if (!(await this.repo.deleteBlock(courtId, blockId))) throw new NotFoundException('Block not found');
  }

  async list(facilityId: string, { limit, offset }: Pagination) {
    const items = (await this.repo.listForFacility(facilityId, limit, offset)).map((court) => this.present(court));
    return { items, limit, offset };
  }
}

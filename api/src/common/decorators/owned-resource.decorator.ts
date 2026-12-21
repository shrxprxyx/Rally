import { SetMetadata } from '@nestjs/common';

export const OWNED_RESOURCE_KEY = 'ownedResource';
export type OwnedResource = 'facility' | 'court' | 'booking';

// Tells CourtOwnerGuard what the `:id` in the route is, so it can check the caller owns it.
export const OwnsResource = (resource: OwnedResource) => SetMetadata(OWNED_RESOURCE_KEY, resource);

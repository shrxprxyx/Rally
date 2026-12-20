import { SetMetadata } from '@nestjs/common';
import type { Role } from '@rally/shared';

export const ROLES_KEY = 'roles';

// Limits a route to these roles. The role is read from `profiles`, never from the token.
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

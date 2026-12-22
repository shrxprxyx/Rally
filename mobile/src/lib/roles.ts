import type { Role } from '@rally/shared';

// How the two roles are named and explained on the register and profile-setup screens. The role is chosen once and
// the API will not change it afterwards (ACC-2), so the screens say so.
export const ROLE_OPTIONS: { value: Role; label: string }[] = [
  { value: 'player', label: 'Player' },
  { value: 'court_owner', label: 'Court owner' },
];

export const ROLE_HELP: Record<Role, string> = {
  player: 'Find courts near you, book a slot and play.',
  court_owner: 'List your courts, set prices and manage bookings.',
};

export const ROLE_LOCKED_NOTE = 'You cannot change this later.';

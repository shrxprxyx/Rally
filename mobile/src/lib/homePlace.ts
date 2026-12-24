import { latitudeSchema, longitudeSchema } from '@rally/shared';
import { z } from 'zod';
import type { Coords } from './courts';

// The home location the player chose. The API keeps it but never returns it (NFR-10), so the phone keeps its own copy: the
// profile shows it, and the court list falls back to it when the phone's location is off. Plain TypeScript, tested in homePlace.spec.ts.
export type HomePlace = { name: string } & Coords;

const homePlaceSchema = z.object({ name: z.string().trim().min(1).max(80), lat: latitudeSchema, lng: longitudeSchema });

export const serializeHomePlace = (place: HomePlace) => JSON.stringify(place);

// What was saved, or null for nothing or anything unreadable. A damaged value must never stop the app from opening.
export function parseHomePlace(raw: string | null): HomePlace | null {
  if (!raw) return null;
  try {
    const parsed = homePlaceSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

// Kept per person, so a second account on the same phone does not inherit the first one's place. Secure-store keys allow letters,
// digits, dots, dashes and underscores, and a profile id is a UUID, which fits.
export const homePlaceKey = (profileId: string) => `rally.home.${profileId}`;

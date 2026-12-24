import { type Profile, type UpdateMeInput, nameSchema, type Sport } from '@rally/shared';

// Editing the profile: what the player has changed, as the body of PATCH /v1/me. Plain TypeScript, tested in profileEdit.spec.ts.
type PlayerSport = Profile['sports'][number];
export type SkillLevel = PlayerSport['skillLevel'];
export const SKILL_LEVELS: SkillLevel[] = [1, 2, 3, 4, 5];
export const DEFAULT_SKILL: SkillLevel = 3;

// Adds the sport at a middle skill level, or takes it off the list.
export function toggleSport(list: PlayerSport[], sport: Sport): PlayerSport[] {
  return list.some((s) => s.sport === sport) ? list.filter((s) => s.sport !== sport) : [...list, { sport, skillLevel: DEFAULT_SKILL }];
}

export const setSkill = (list: PlayerSport[], sport: Sport, skillLevel: SkillLevel): PlayerSport[] => list.map((s) => (s.sport === sport ? { ...s, skillLevel } : s));

// The same sports and levels, whatever the order.
export function sameSports(a: PlayerSport[], b: PlayerSport[]): boolean {
  if (a.length !== b.length) return false;
  const level = new Map(b.map((s) => [s.sport, s.skillLevel]));
  return a.every((s) => level.get(s.sport) === s.skillLevel);
}

export type Draft = { name: string; sports: PlayerSport[] };

// Only what differs from the saved profile, so a save never sends (or overwrites) something the player did not touch. The name
// is trimmed, like the API does. Empty when nothing changed. A blank name is the form's job to refuse first (nameError).
export function changesFrom(profile: Pick<Profile, 'name' | 'sports'>, draft: Draft): Omit<UpdateMeInput, 'role'> {
  const changes: Omit<UpdateMeInput, 'role'> = {};
  const name = draft.name.trim();
  if (name !== profile.name) changes.name = name;
  if (!sameSports(draft.sports, profile.sports)) changes.sports = draft.sports;
  return changes;
}

// The message under the name field, or undefined when the name is fine. The wording is the API's own.
export const nameError = (name: string): string | undefined => {
  const result = nameSchema.safeParse(name);
  return result.success ? undefined : result.error.issues[0]?.message;
};

export const SPORTS = ['badminton', 'football', 'basketball', 'tennis', 'pickleball'] as const;

export type Sport = (typeof SPORTS)[number];

export const SKILL_MIN = 1;
export const SKILL_MAX = 5;

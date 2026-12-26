import { RULES } from '@rally/shared';

// A court holds up to RULES.court.maxImages photos. Plain TypeScript, tested in courtPhotos.spec.ts.
export const MAX_PHOTOS = RULES.court.maxImages;

// How many more photos the court can take.
export const roomFor = (count: number) => Math.max(0, MAX_PHOTOS - count);

export type UploadResult = { added: number; failed: number; message?: string };

// What to tell the owner after a batch: how many went up, and why the others did not.
export function uploadSummary({ added, failed, message }: UploadResult): { tone: 'info' | 'danger'; text: string } {
  const photos = (n: number) => `${n} ${n === 1 ? 'photo' : 'photos'}`;
  if (failed === 0) return { tone: 'info', text: `${photos(added)} added.` };
  const why = message ? ` ${message}` : '';
  if (added === 0) return { tone: 'danger', text: `${failed === 1 ? 'The photo' : `${photos(failed)}`} could not be added.${why}` };
  return { tone: 'danger', text: `${photos(added)} added, ${failed} could not be.${why}` };
}

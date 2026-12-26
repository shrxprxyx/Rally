import { ApiError } from './apiClient';
import { userMessage } from './errors';
import { formatDate, formatDateTime, formatTime, kolkataDate } from './format';

// Maintenance blocks (OWN-6): time a court cannot be booked. The owner picks one day and a start and end time in Asia/Kolkata, and
// the API takes UTC instants. Plain TypeScript, tested in maintenance.spec.ts.
export type BlockItem = { id: string; courtId: string; startTime: string; endTime: string };
export type BlocksPage = { items: BlockItem[]; limit: number; offset: number };

// A wall-clock time on a calendar day in Asia/Kolkata, which has no daylight saving, as a UTC instant.
export const istInstant = (date: string, time: string) => new Date(`${date}T${time}:00+05:30`);

export type BlockDraft = { date: string; start: string; end: string };

// What the API wants for POST /owner/courts/:id/blocks.
export const blockBody = ({ date, start, end }: BlockDraft) => ({ startTime: istInstant(date, start).toISOString(), endTime: istInstant(date, end).toISOString() });

// What is wrong with the choice, or undefined. The API refuses the same two things, so the owner hears it before sending.
export function draftError({ date, start, end }: BlockDraft, now: Date): string | undefined {
  if (start >= end) return 'It must start before it ends';
  if (istInstant(date, end) <= now) return 'That time is already over';
  return undefined;
}

// "Mon, 28 Dec, 2:00 pm to 4:00 pm", or both ends in full when it runs past midnight.
export function blockText(b: Pick<BlockItem, 'startTime' | 'endTime'>): string {
  const sameDay = kolkataDate(b.startTime) === kolkataDate(b.endTime);
  return sameDay ? `${formatDate(b.startTime)}, ${formatTime(b.startTime)} to ${formatTime(b.endTime)}` : `${formatDateTime(b.startTime)} to ${formatDateTime(b.endTime)}`;
}

// The API refuses a block that overlaps a booking, a request waiting for an answer, or another block, and never cancels
// anyone itself (409 TIME_TAKEN). The owner is told what to do about it.
export function blockFailure(error: unknown): string {
  if (error instanceof ApiError && error.code === 'TIME_TAKEN') {
    return 'That time overlaps a booking, a request waiting for you, or another block. Decline or cancel the booking first, or choose another time.';
  }
  return userMessage(error);
}

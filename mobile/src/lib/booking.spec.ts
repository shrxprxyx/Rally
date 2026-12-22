import { describe, expect, it } from 'vitest';
import { createBookingSchema } from '@rally/shared';
import { ApiError } from './apiClient';
import { balanceAfter, bookingInput, bookingOutcome, bookingRequestId, cannotAfford, classifyBookingError } from './booking';

const slot = { startTime: '2030-03-05T01:30:00.000Z', endTime: '2030-03-05T02:30:00.000Z' };
const courtId = '00000000-0000-4000-8000-c00000000010';

describe('bookingInput', () => {
  it('is a body the API accepts', () => {
    expect(createBookingSchema.safeParse(bookingInput(courtId, 'tennis', slot)).success).toBe(true);
  });

  it('is the same request for the same court, sport and time, and a different one otherwise', () => {
    const a = bookingRequestId(bookingInput(courtId, 'tennis', slot));
    expect(bookingRequestId(bookingInput(courtId, 'tennis', { ...slot }))).toBe(a);
    expect(bookingRequestId(bookingInput(courtId, 'badminton', slot))).not.toBe(a);
    expect(bookingRequestId(bookingInput(courtId, 'tennis', { ...slot, startTime: '2030-03-05T02:30:00.000Z' }))).not.toBe(a);
  });
});

describe('classifyBookingError', () => {
  it('knows a slot that someone else took', () => {
    const error = new ApiError('client', 'That slot is already taken', 409, 'SLOT_TAKEN');
    expect(classifyBookingError(error).kind).toBe('taken');
  });

  it('knows a balance that is too low', () => {
    const error = new ApiError('client', 'Your wallet balance is too low', 422, 'INSUFFICIENT_BALANCE');
    expect(classifyBookingError(error)).toMatchObject({ kind: 'balance' });
  });

  it('treats no answer and a server failure as safe to retry, and keeps their message', () => {
    expect(classifyBookingError(new ApiError('network', "Can't reach Rally."))).toEqual({ kind: 'network', message: "Can't reach Rally." });
    expect(classifyBookingError(new ApiError('server', 'Something went wrong on our side.', 500)).kind).toBe('network');
  });

  it('treats any other refusal as final, and shows the API message', () => {
    const error = new ApiError('client', 'That slot cannot be booked', 422, 'SLOT_IN_PAST');
    expect(classifyBookingError(error)).toEqual({ kind: 'refused', message: 'That slot cannot be booked' });
    expect(classifyBookingError(new Error('boom')).kind).toBe('refused');
  });
});

describe('balance checks', () => {
  it('says what is left, or nothing when the balance is not known', () => {
    expect(balanceAfter(150_000, 70_000)).toBe(80_000);
    expect(balanceAfter(undefined, 70_000)).toBeNull();
  });

  it('only calls it unaffordable when the balance is known and short', () => {
    expect(cannotAfford(50_000, 70_000)).toBe(true);
    expect(cannotAfford(70_000, 70_000)).toBe(false);
    expect(cannotAfford(undefined, 70_000)).toBe(false);
  });
});

describe('bookingOutcome', () => {
  it('confirms a booking and says the payment is simulated', () => {
    const outcome = bookingOutcome({ status: 'confirmed', amountPaise: 70_000 });
    expect(outcome.title).toBe("You're booked");
    expect(outcome.message).toContain('₹700');
    expect(outcome.message).toContain('simulated');
  });

  it('says a pending booking waits for the owner, and that the money comes back if they decline', () => {
    const outcome = bookingOutcome({ status: 'pending', amountPaise: 35_000 });
    expect(outcome.title).toBe('Waiting for the owner');
    expect(outcome.message).toContain('30 minutes');
    expect(outcome.message).toContain('back');
  });
});

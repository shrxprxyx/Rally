import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { api } from '../lib/api';
import { isRetryable } from '../lib/apiClient';
import { type BookingDto, type BookingInput, bookingRequestId } from '../lib/booking';
import { createKeyHolder } from '../lib/idempotency';

// Books one slot. Money moves only once (NFR-8): the request carries an idempotency key, and a retry of the same slot after a
// network failure sends the same key, so the API answers with the first result instead of booking again. Keep this hook on the
// screen, not in the sheet: the sheet closes and reopens, and the key has to outlive it. Nothing here retries by itself. The
// player decides, and a refusal is never repeated.
export function useBook() {
  const queryClient = useQueryClient();
  const keys = useRef(createKeyHolder()).current;
  return useMutation({
    mutationFn: (input: BookingInput) => api.post<BookingDto>('/bookings', input, { idempotencyKey: keys.keyFor(bookingRequestId(input)) }),
    onSuccess: () => {
      keys.release();
    },
    onError: (error) => {
      // A refusal is final, so the next attempt is a new one. A lost connection is not: the request may have gone through.
      if (!isRetryable(error)) keys.release();
    },
    // Whatever happened, what the player sees is out of date: the slot is taken now (by them, or by someone else), the balance
    // has changed, and the bookings list has a new row. The lists load again in the background. They are not awaited: a mutation
    // stays pending until what onSettled returns is done, and with a dead connection that would keep the sheet spinning
    // instead of showing what went wrong.
    onSettled: (_booking, _error, input) => {
      void queryClient.invalidateQueries({ queryKey: ['slots', input.courtId] });
      void queryClient.invalidateQueries({ queryKey: ['wallet'] });
      void queryClient.invalidateQueries({ queryKey: ['bookings'] });
    },
  });
}

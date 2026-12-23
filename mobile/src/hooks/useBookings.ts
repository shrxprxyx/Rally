import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import { type BookingItem, type BookingsPage, type CancelResult } from '../lib/bookings';
import { nextOffset } from '../lib/paging';

// The player's bookings, latest first, a page at a time. Asked for again whenever the screen opens: a booking made, cancelled or
// answered by the owner since then changes the list, and live updates arrive in Phase 2.
export function useBookings() {
  return useInfiniteQuery({
    queryKey: ['bookings'],
    queryFn: ({ pageParam, signal }) => api.get<BookingsPage>('/bookings', { query: { limit: 20, offset: pageParam }, signal }),
    initialPageParam: 0,
    getNextPageParam: nextOffset,
    staleTime: 0,
  });
}

// One booking. Its own key, so the list can reload without the open screen flickering, and cancelling updates it directly.
export function useBooking(id: string) {
  return useQuery({
    queryKey: ['booking', id],
    queryFn: ({ signal }) => api.get<BookingItem>(`/bookings/${id}`, { signal }),
    staleTime: 0,
  });
}

// Cancels a booking. Cancelling twice is safe on the API (the second call refunds nothing more), so there is no key to keep. The
// refund went into the wallet inside the same transaction, so the wallet, the court's slots and both bookings queries are out of
// date afterwards. They load again in the background: awaiting them would keep the button spinning on a bad connection after the
// money has already moved (the same fix as useBook and useTopUp).
export function useCancelBooking() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<CancelResult>(`/bookings/${id}/cancel`, {}),
    onSettled: (result, _error, id) => {
      void queryClient.invalidateQueries({ queryKey: ['booking', id] });
      void queryClient.invalidateQueries({ queryKey: ['bookings'] });
      void queryClient.invalidateQueries({ queryKey: ['wallet'] });
      if (result) void queryClient.invalidateQueries({ queryKey: ['slots', result.courtId] });
    },
  });
}

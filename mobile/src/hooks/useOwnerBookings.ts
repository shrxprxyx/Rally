import { useInfiniteQuery, useMutation, useQueries, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { api } from '../lib/api';
import { nextOffset } from '../lib/paging';
import { type OwnerAction, type OwnerActionResult, type OwnerBookingsPage, type OwnerFilters, bookingsQuery } from '../lib/ownerBookings';
import { ownerCourtsQuery, useFacilities } from './useFacilities';

// Bookings on the owner's courts, newest start first, a page at a time. Each filter combination is its own cache entry.
export function useOwnerBookings(filters: OwnerFilters) {
  return useInfiniteQuery({
    queryKey: ['owner', 'bookings', filters],
    queryFn: ({ pageParam, signal }) => api.get<OwnerBookingsPage>('/owner/bookings', { query: bookingsQuery(filters, pageParam), signal }),
    initialPageParam: 0,
    getNextPageParam: nextOffset,
    staleTime: 0,
  });
}

// Accepts, declines or cancels one booking. The answer says what was refunded. Whatever happened, the lists are out of date (a
// request left the waiting list, a slot opened), so they load again in the background, not awaited: the sheet should show the
// result as soon as the API has answered.
export function useOwnerBookingAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: OwnerAction }) => api.post<OwnerActionResult>(`/owner/bookings/${id}/${action}`),
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ['owner', 'bookings'] });
      void queryClient.invalidateQueries({ queryKey: ['owner', 'dashboard'] });
    },
  });
}

// Every court the owner has, with its facility's name, for the court filter. Built from the facilities and their courts, which the
// facility screens already load.
export function useOwnerCourtOptions() {
  const facilities = useFacilities();
  const list = useMemo(() => facilities.data?.pages.flatMap((p) => p.items) ?? [], [facilities.data]);
  const courts = useQueries({ queries: list.map((f) => ownerCourtsQuery(f.id)) });
  return useMemo(
    () => list.flatMap((f, i) => (courts[i]?.data ?? []).map((c) => ({ value: c.id, label: list.length > 1 ? `${c.name}, ${f.name}` : c.name }))),
    [list, courts],
  );
}

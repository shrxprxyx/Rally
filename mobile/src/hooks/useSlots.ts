import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import type { SlotsResponse } from '../lib/slots';

// One court's slots on one day. Always asked for again when the screen opens, because a slot can be taken at any moment and live
// updates arrive in Phase 2. After a booking, drop the court's slots: queryClient.invalidateQueries({ queryKey: ['slots', courtId] }).
export function useSlots(courtId: string, date: string) {
  return useQuery({
    queryKey: ['slots', courtId, date],
    queryFn: ({ signal }) => api.get<SlotsResponse>(`/courts/${courtId}/slots`, { query: { date }, signal }),
    staleTime: 0,
  });
}

import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { type Analytics, type RangeKey, analyticsQuery } from '../lib/dashboard';

// Revenue and occupancy for a range, for all the owner's courts or one. Each choice is its own cache entry, and the key starts with
// ['owner', 'dashboard'] so that accepting, declining or cancelling a booking marks every one of them out of date.
export function useAnalytics(range: RangeKey, courtId: 'all' | string) {
  return useQuery({
    queryKey: ['owner', 'dashboard', range, courtId],
    queryFn: ({ signal }) => api.get<Analytics>('/owner/analytics', { query: analyticsQuery(range, courtId, new Date()), signal }),
    staleTime: 0,
  });
}

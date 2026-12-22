import { useInfiniteQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { type Coords, type CourtFilters, type CourtsPage, courtsQuery } from '../lib/courts';
import { nextOffset } from '../lib/paging';

// The court list, nearest first, a page at a time. It waits until the player's place is known. A change of place or filter is
// a different query, so the list starts again from the top.
export function useCourts(coords: Coords | null, filters: CourtFilters) {
  return useInfiniteQuery({
    queryKey: ['courts', coords && courtsQuery(coords, filters, 0)],
    queryFn: ({ pageParam, signal }) => api.get<CourtsPage>('/courts', { query: courtsQuery(coords as Coords, filters, pageParam), signal }),
    initialPageParam: 0,
    getNextPageParam: nextOffset,
    enabled: coords !== null,
  });
}

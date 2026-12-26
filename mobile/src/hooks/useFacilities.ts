import type { CreateCourtInput, CreateFacilityInput, UpdateFacilityInput } from '@rally/shared';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import type { FacilitiesPage, FacilityItem, OwnerCourt } from '../lib/facilities';
import { nextOffset } from '../lib/paging';

// The owner's facilities, newest first, a page at a time. Loaded again whenever a screen asks: the developer can verify or reject a
// facility in the Supabase dashboard at any time, and nothing tells the app.
export function useFacilities() {
  return useInfiniteQuery({
    queryKey: ['owner', 'facilities'],
    queryFn: ({ pageParam, signal }) => api.get<FacilitiesPage>('/owner/facilities', { query: { limit: 20, offset: pageParam }, signal }),
    initialPageParam: 0,
    getNextPageParam: nextOffset,
    staleTime: 0,
  });
}

export function useFacility(id: string) {
  return useQuery({ queryKey: ['owner', 'facility', id], queryFn: ({ signal }) => api.get<FacilityItem>(`/owner/facilities/${id}`, { signal }), staleTime: 0 });
}

// A new facility starts in review. The list is out of date after it, so it loads again in the background.
export function useCreateFacility() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateFacilityInput) => api.post<FacilityItem>('/owner/facilities', input),
    onSuccess: (facility) => {
      queryClient.setQueryData(['owner', 'facility', facility.id], facility);
      void queryClient.invalidateQueries({ queryKey: ['owner', 'facilities'] });
    },
  });
}

// Saving a rejected facility sends it back to review, so what comes back (status and reason) replaces what is shown.
export function useUpdateFacility(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (changes: UpdateFacilityInput) => api.patch<FacilityItem>(`/owner/facilities/${id}`, changes),
    onSuccess: (facility) => {
      queryClient.setQueryData(['owner', 'facility', id], facility);
      void queryClient.invalidateQueries({ queryKey: ['owner', 'facilities'] });
    },
  });
}

export function useOwnerCourts(facilityId: string) {
  return useQuery({ queryKey: ['owner', 'courts', facilityId], queryFn: ({ signal }) => api.get<OwnerCourt[]>(`/owner/facilities/${facilityId}/courts`, { signal }), staleTime: 0 });
}

export function useCreateCourt(facilityId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateCourtInput) => api.post<OwnerCourt>(`/owner/facilities/${facilityId}/courts`, input),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['owner', 'courts', facilityId] }),
  });
}

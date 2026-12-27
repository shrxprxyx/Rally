import type { CreateCourtInput, CreateFacilityInput, SetHoursInput, SetPricesInput, UpdateCourtInput, UpdateFacilityInput } from '@rally/shared';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../lib/api';
import type { FacilitiesPage, FacilityItem, OwnerCourt } from '../lib/facilities';
import { userMessage } from '../lib/errors';
import { nextOffset } from '../lib/paging';
import type { UploadResult } from '../lib/courtPhotos';
import type { BlockItem, BlocksPage } from '../lib/maintenance';
import { PhotoError, addCourtPhoto } from '../lib/photo';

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

// The API wraps the list in { items }. The app keeps just the courts. Shared by the facility screen and the bookings filter, so
// both read the same cache.
export const ownerCourtsQuery = (facilityId: string) => ({
  queryKey: ['owner', 'courts', facilityId] as const,
  queryFn: async ({ signal }: { signal?: AbortSignal }) => (await api.get<{ items: OwnerCourt[] }>(`/owner/facilities/${facilityId}/courts?limit=100`, { signal })).items,
  staleTime: 0,
});

export function useOwnerCourts(facilityId: string) {
  return useQuery(ownerCourtsQuery(facilityId));
}

export function useCreateCourt(facilityId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateCourtInput) => api.post<OwnerCourt>(`/owner/facilities/${facilityId}/courts`, input),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['owner', 'courts', facilityId] }),
  });
}

// Changes to one court. The API answers with the whole court, which replaces it in the facility's list, so the list and the
// manage screen agree at once without another request.
function useCourtChange<Input>(facilityId: string, courtId: string, send: (courtId: string, input: Input) => Promise<OwnerCourt>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input) => send(courtId, input),
    onSuccess: (court) => {
      queryClient.setQueryData<OwnerCourt[]>(['owner', 'courts', facilityId], (list) => list?.map((c) => (c.id === court.id ? court : c)));
      void queryClient.invalidateQueries({ queryKey: ['owner', 'courts', facilityId] });
    },
  });
}

export const useUpdateCourt = (facilityId: string, courtId: string) =>
  useCourtChange(facilityId, courtId, (id, input: UpdateCourtInput) => api.patch<OwnerCourt>(`/owner/courts/${id}`, input));
export const useSetHours = (facilityId: string, courtId: string) =>
  useCourtChange(facilityId, courtId, (id, input: SetHoursInput) => api.put<OwnerCourt>(`/owner/courts/${id}/hours`, input));
export const useSetPrices = (facilityId: string, courtId: string) =>
  useCourtChange(facilityId, courtId, (id, input: SetPricesInput) => api.put<OwnerCourt>(`/owner/courts/${id}/prices`, input));

// Adds the picked photos one after another. One failing does not stop the rest: the owner is told how many went up and why the
// others did not. The court's photos load again afterwards whatever happened, since some may have been added.
export function useAddCourtPhotos(facilityId: string, courtId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (assets: { uri: string; mimeType?: string | null }[]): Promise<UploadResult> => {
      const result: UploadResult = { added: 0, failed: 0 };
      for (const asset of assets) {
        try {
          await addCourtPhoto(courtId, asset);
          result.added += 1;
        } catch (error) {
          result.failed += 1;
          result.message ??= error instanceof PhotoError ? error.message : userMessage(error);
        }
      }
      return result;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['owner', 'courts', facilityId] }),
  });
}

export function useRemoveCourtPhoto(facilityId: string, courtId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (imageId: string) => api.delete<void>(`/owner/courts/${courtId}/images/${imageId}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['owner', 'courts', facilityId] }),
  });
}

// A court's maintenance blocks that have not ended yet, soonest first. 100 is the API's page limit and far more than anyone sets.
export function useBlocks(courtId: string) {
  return useQuery({
    queryKey: ['owner', 'blocks', courtId],
    queryFn: async ({ signal }) => (await api.get<BlocksPage>(`/owner/courts/${courtId}/blocks`, { query: { limit: 100, offset: 0 }, signal })).items,
    staleTime: 0,
  });
}

// A block changes what players can book, so the court's slots are out of date too. They load again by themselves whenever a
// player opens a court, so only the owner's own list is refreshed here.
export function useCreateBlock(courtId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { startTime: string; endTime: string }) => api.post<BlockItem>(`/owner/courts/${courtId}/blocks`, body),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['owner', 'blocks', courtId] }),
  });
}

export function useDeleteBlock(courtId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (blockId: string) => api.delete<void>(`/owner/courts/${courtId}/blocks/${blockId}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['owner', 'blocks', courtId] }),
  });
}

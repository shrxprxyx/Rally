import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import type { CourtDetail } from '../lib/courts';

// One court's details. A court that is gone or not verified answers 404, which the screen shows as an error with no retry.
export function useCourt(id: string) {
  return useQuery({ queryKey: ['court', id], queryFn: ({ signal }) => api.get<CourtDetail>(`/courts/${id}`, { signal }) });
}

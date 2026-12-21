import { QueryClient } from '@tanstack/react-query';
import { isRetryable } from './apiClient';

// One cache for the whole app. A failed read is tried again twice, but only when trying again could help: never after a
// refusal (not found, forbidden, taken), because the answer would be the same. A failed action (a booking, a payment)
// is never repeated automatically: the player decides, and money moves only once (NFR-8).
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (failureCount, error) => failureCount < 2 && isRetryable(error),
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
    mutations: { retry: false },
  },
});

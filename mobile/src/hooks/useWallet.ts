import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';
import { api } from '../lib/api';
import { createKeyHolder } from '../lib/idempotency';
import { nextOffset } from '../lib/paging';
import type { WalletPage } from '../lib/wallet';

// The balance and the history, newest first, a page at a time. Every page repeats the balance, so the first page's is the one shown.
export function useWallet() {
  return useInfiniteQuery({
    queryKey: ['wallet'],
    queryFn: ({ pageParam, signal }) => api.get<WalletPage>('/me/wallet', { query: { limit: 20, offset: pageParam }, signal }),
    initialPageParam: 0,
    getNextPageParam: nextOffset,
    staleTime: 0,
  });
}

// Adds simulated money. A retry of the same amount after a failure reuses the key, so the money is added once even when the first
// attempt reached the server and only the answer was lost. A different amount is a new request with a new key.
export function useTopUp() {
  const queryClient = useQueryClient();
  const keys = useRef(createKeyHolder()).current;
  return useMutation({
    mutationFn: (amountPaise: number) => api.post<{ simulated: true; balancePaise: number }>('/me/wallet/top-up', { amountPaise }, { idempotencyKey: keys.keyFor(`top-up ${amountPaise}`) }),
    onSuccess: () => {
      keys.release();
      // Loaded again in the background. Returning it would keep the button spinning until it is done, and on a bad connection
      // that is a long time for money that has already been added.
      void queryClient.invalidateQueries({ queryKey: ['wallet'] });
    },
  });
}

import { QueryClient } from '@tanstack/react-query';
import { useSessionStore } from './store/session';

/** Cancel requests and remove account data on identity changes, not token refresh. */
export function bindSessionCache(client: QueryClient): () => void {
  return useSessionStore.subscribe((state, previous) => {
    if (state.version !== previous.version) {
      void client.cancelQueries();
      client.clear();
    }
  });
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 60_000, retry: 1 },
    mutations: { retry: 0 },
  },
});
bindSessionCache(queryClient);

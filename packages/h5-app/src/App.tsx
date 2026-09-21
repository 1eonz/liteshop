import type { JSX } from 'react';
import { RouterProvider } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './query-client';
import { useSessionStore } from './store/session';
import { router } from './router';
import './styles.css';

/** H5 应用根组件，只负责装配全局路由和样式。 */
export function App(): JSX.Element {
  const sessionVersion = useSessionStore((state) => state.version);
  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider key={sessionVersion} router={router} />
    </QueryClientProvider>
  );
}

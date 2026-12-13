import type { ReactNode } from 'react';
import { StoreContext, useStoreLifecycleEffects, useStoreSubscription } from './useStore';

export function StoreProvider({ children }: { children: ReactNode }) {
  const store = useStoreSubscription();
  useStoreLifecycleEffects(store.state, store.cloudLoaded, store.activeUserId);

  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

import type { Store } from './store.ts';
import type { MediaStore } from './media.ts';
import type { StoryProvider } from './provider-contract.ts';
export interface ApplicationOptions {
  store: Store;
  provider: StoryProvider;
  password: string;
  origin?: string;
  secureCookies?: boolean;
  shutdownTimeoutMs?: number;
  media?: MediaStore;
  clientDirectory?: string;
}

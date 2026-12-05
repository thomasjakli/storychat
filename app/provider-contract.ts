import type { DiscoveryInput } from '../shared/discovery.ts';

/** Credentials stay inside the adapter. The HTTP layer only sees narrative requests. */
export interface StoryProvider {
  name: string;
  model?: string;
  unavailable?: unknown;
  generate(
    context: unknown,
    options?: { signal?: AbortSignal; onDelta?: (text: string) => void },
  ): Promise<unknown>;
  generateThought?(context: unknown): Promise<unknown>;
  generateDiscovery?(input: DiscoveryInput): Promise<unknown>;
  close?(): Promise<void> | void;
}

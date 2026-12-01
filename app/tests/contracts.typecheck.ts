/** Compile-only checks: application contracts must not silently become permissive again. */
import type { MemoryEntry, StateEntry, ThreadEntry } from '../../shared/contracts.ts';
import type { TransferData, DecodedMediaAsset } from '../domain.ts';
import type {
  splitBundle,
  validateItemBundle,
  stageValidatedItemBundle,
} from '../media-transfer.ts';

export function applicationContracts(
  entry: StateEntry,
  envelope: ReturnType<typeof splitBundle>,
  checked: Awaited<ReturnType<typeof validateItemBundle>>,
) {
  // @ts-expect-error A generic record does not establish a memory kind.
  const memory: MemoryEntry = entry;
  // @ts-expect-error A generic record does not establish a thread status.
  const thread: ThreadEntry = entry;
  // @ts-expect-error Splitting an envelope has not validated notebook contents.
  const data: TransferData = envelope.data;
  // @ts-expect-error Envelope assets have not been decoded or validated.
  const assets: DecodedMediaAsset[] = envelope.assets;
  // @ts-expect-error Staging an item requires the validated result, not an unchecked envelope.
  const uncheckedItem: Parameters<typeof stageValidatedItemBundle>[0] = envelope;
  const validatedData: TransferData = checked.data;
  const validatedAssets: DecodedMediaAsset[] = checked.assets;
  // @ts-expect-error Decoding an image does not validate its optional historical timestamp.
  const timestamp: string = checked.assets[0].meta.createdAt;
  return { memory, thread, data, assets, uncheckedItem, validatedData, validatedAssets, timestamp };
}

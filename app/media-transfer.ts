import type { TransferData, MediaBundle, MediaAsset } from './domain.ts';
import type { MediaStore } from './media.ts';
import { randomUUID } from 'node:crypto';
import { collectMediaReferences, MAX_MEDIA_BACKUP_BYTES } from './media.ts';
import { validateTransfer } from './transfer.ts';
import { validateItem } from './item-transfer.ts';
export async function exportBundle(
  data: TransferData,
  media?: MediaStore | null,
): Promise<TransferData | MediaBundle> {
  const refs = collectMediaReferences(data);
  if (!media) {
    if (refs.size) throw Error('Media storage is required.');
    return data;
  }
  return { format: 'storychat-media', version: 1, data, assets: await media.exportAssets(refs) };
}
/** An envelope is not yet a validated notebook or a set of decoded images. */
export function splitBundle(candidate: unknown): { data: unknown; assets: unknown } {
  const value = candidate as {
    format?: unknown;
    version?: unknown;
    data?: unknown;
    assets?: unknown;
  } | null;
  if (value?.format !== 'storychat-media') return { data: candidate, assets: [] };
  if (value.version !== 1 || Object.keys(value).sort().join(',') !== 'assets,data,format,version')
    throw Error('Invalid media backup.');
  if (Buffer.byteLength(JSON.stringify(value)) > MAX_MEDIA_BACKUP_BYTES)
    throw Error('Backup too large.');
  return { data: value.data, assets: value.assets };
}
export async function stageBundle(value: unknown, media?: MediaStore | null) {
  const envelope = splitBundle(value),
    data = validateTransfer(envelope.data),
    assets = envelope.assets,
    refs = collectMediaReferences(data);
  if (!media) {
    if (refs.size || !Array.isArray(assets) || assets.length)
      throw Error('Media storage is required.');
    return { data, rollback: async () => {} };
  }
  const staged = await media.restoreAssets(assets, refs);
  return { data, rollback: staged.rollback };
}

// Item previews decode/check all media without installing it. Item imports always
// allocate new media identities, so exported IDs cannot replace existing files.
export async function validateItemBundle(value: unknown, media?: MediaStore | null) {
  const envelope = splitBundle(value),
    data = validateItem(envelope.data),
    refs = collectMediaReferences(data);
  if (!media) {
    if (refs.size || !Array.isArray(envelope.assets) || envelope.assets.length)
      throw Object.assign(Error('Media storage is required.'), { code: 'invalid' });
    return { data, assets: [] as MediaAsset[] };
  }
  const { assets } = await media.restoreAssets(envelope.assets, refs, { validateOnly: true });
  return { data, assets };
}
export async function stageItemBundle(value: unknown, media?: MediaStore | null) {
  return stageValidatedItemBundle(await validateItemBundle(value, media), media);
}

/** Use the validated preview result; installing remapped media still enforces quota/collisions. */
export async function stageValidatedItemBundle(
  checked: Awaited<ReturnType<typeof validateItemBundle>>,
  media?: MediaStore | null,
) {
  const data = structuredClone(checked.data),
    assets = structuredClone(checked.assets);
  if (!media && (assets.length || collectMediaReferences(data).size))
    throw Object.assign(Error('Media storage is required.'), { code: 'invalid' });
  const ids = new Map(assets.map((a) => [a.meta.id, randomUUID()]));
  for (const asset of assets) asset.meta.id = ids.get(asset.meta.id)!;
  for (const entry of data.library)
    if (entry.data.cover) entry.data.cover = ids.get(entry.data.cover);
  const staged = media
    ? await media.restoreAssets(assets, collectMediaReferences(data))
    : { rollback: async () => {} };
  return { data, rollback: staged.rollback };
}

import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import { parsePostDraft, postDraftStorageKey, type PostDraft } from '@kurda/shared';
import { deviceStore, type DeviceStore } from '../keyboard/deviceStore';
import { decorWithStickers, renumberStickers } from '../letters/stickerKit';
import { isEmptyComposerDraft, readStoredDecor } from './model';

/**
 * The composer's draft, kept on this phone: one per person (`postDraftStorageKey`), saved a moment after each change
 * and cleared when the post goes up or the draft is deleted. Its paper, drawing, notes and stickers come back with it.
 */
export async function loadDraft(userId: string, store: DeviceStore = deviceStore): Promise<PostDraft | null> {
  const raw = await store.get(postDraftStorageKey(userId));
  const parsed = parsePostDraft(raw);
  if (!parsed) return null;
  const kept = storedOf(raw);
  const decor = readStoredDecor(kept?.decor);
  // A picture the shared reader left out takes its stickers with it, and those after it move up a place.
  const draft = { ...parsed, decor: decor ? decorWithStickers(decor, renumberStickers(decor.stickers, keptPictures(kept?.pictures, parsed.pictures.length))) : decor };
  return isEmptyComposerDraft(draft) ? null : draft;
}

/** What was kept, as an object, for the parts the shared reader leaves aside. */
function storedOf(raw: unknown): { decor?: unknown; pictures?: unknown } | null {
  try {
    const value: unknown = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return value && typeof value === 'object' ? (value as { decor?: unknown; pictures?: unknown }) : null;
  } catch {
    return null;
  }
}

/** The places of the kept pictures the shared reader keeps (one with a key or a file), up to how many it keeps. */
function keptPictures(pictures: unknown, count: number): number[] {
  const usable = (v: unknown): boolean => typeof v === 'string' && v.length > 0;
  return (Array.isArray(pictures) ? pictures : [])
    .flatMap((p: unknown, i) => (p && typeof p === 'object' && (usable((p as { mediaKey?: unknown }).mediaKey) || usable((p as { localUri?: unknown }).localUri)) ? [i] : []))
    .slice(0, count);
}

export async function saveDraft(userId: string, draft: PostDraft, store: DeviceStore = deviceStore): Promise<void> {
  if (isEmptyComposerDraft(draft)) await store.remove(postDraftStorageKey(userId));
  else await store.set(postDraftStorageKey(userId), JSON.stringify(draft));
}

export async function clearDraft(userId: string, store: DeviceStore = deviceStore): Promise<void> {
  await store.remove(postDraftStorageKey(userId));
}

/*
 * A picked picture lives in the picker's cache, which the system may empty at any time, so each is copied into the
 * app's documents first (and removed once no draft uses it). The web build has no such folder; the picture lasts as
 * long as the tab.
 */
const FOLDER = FileSystem.documentDirectory ? `${FileSystem.documentDirectory}composer/` : null;

/** Copy a picked picture, or a recording (`kind` is what it is when its name does not say), somewhere it stays; the original address if that cannot be done. */
export async function keepPicture(uri: string, kind = 'jpg'): Promise<string> {
  if (Platform.OS === 'web' || !FOLDER) return uri;
  try {
    await FileSystem.makeDirectoryAsync(FOLDER, { intermediates: true });
    const ext = /\.(jpe?g|png|webp|heic|heif|gif|m4a|aac)$/i.exec(uri)?.[1] ?? kind;
    const to = `${FOLDER}${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    await FileSystem.copyAsync({ from: uri, to });
    return to;
  } catch {
    return uri;
  }
}

/** Forget a kept copy (a picture removed, or a draft posted or deleted). Only ever our own folder. */
export async function dropPicture(uri: string | null): Promise<void> {
  if (!uri || !FOLDER || !uri.startsWith(FOLDER)) return;
  try {
    await FileSystem.deleteAsync(uri, { idempotent: true });
  } catch {
    // Already gone.
  }
}

/** Forget the draft of somebody whose account is closed, with every picture and recording kept for it. */
export async function forgetDraft(userId: string, store: DeviceStore = deviceStore): Promise<void> {
  await clearDraft(userId, store);
  if (!FOLDER) return;
  await FileSystem.deleteAsync(FOLDER, { idempotent: true }).catch(() => undefined);
}

/** Whether a kept picture is still there, so a draft does not bring back a blank tile. */
export async function pictureExists(uri: string | null): Promise<boolean> {
  if (!uri) return false;
  if (Platform.OS === 'web') return !uri.startsWith('blob:');
  if (!uri.startsWith('file:')) return true;
  try {
    return (await FileSystem.getInfoAsync(uri)).exists;
  } catch {
    return false;
  }
}

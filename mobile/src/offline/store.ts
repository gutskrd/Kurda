/**
 * Units downloaded for offline use, kept on this phone (docs/money/hevalo-plus.md "Offline"): each unit's lessons as one
 * file in the app's documents, which the system never empties, its recordings beside it, and a short list of what is
 * kept in the device store. A unit counts as whole only once every recording is saved at the size the server gave, so a
 * download cut short is resumed rather than played, and a damaged file is noticed by its length.
 */
import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import type { OfflineAudio, OfflineExercise, OfflineUnit } from '@kurda/shared';
import { deviceStore } from '../keyboard/deviceStore';

export interface KeptLesson {
  lessonId: string;
  title: string;
}

/** A unit as the list of downloads keeps it, without its lessons, which stay in their file until played. */
export interface KeptUnit {
  unitId: string;
  courseId: string;
  downloadId: string;
  title: string;
  lessons: KeptLesson[];
  bytes: number;
  downloadedAt: string;
  /** the saved lessons' length, to tell a whole file from a cut or damaged one */
  packLength: number;
  /** every recording saved; false while the download is under way or after it was cut short */
  whole: boolean;
}

/** What this phone keeps, and whose it is: downloads belong to the account that made them. */
export interface Kept {
  owner: string;
  units: KeptUnit[];
}

/** A download under way: bytes saved so far, of the whole. */
export interface Progress {
  done: number;
  total: number;
}

const KEPT_KEY = 'hevalo:offline:kept';

/** A recording whose size the server could not say, counted at about a sentence's length. */
const RECORDING_GUESS_BYTES = 40_000;

/** Recordings fetched at once: enough to keep a connection busy, few enough to be kind to a slow one. */
const LANES = 3;

const ROOT = FileSystem.documentDirectory ? `${FileSystem.documentDirectory}offline/` : null;

/** Downloads are for the phone app, which has a documents folder; the web build keeps none. */
export function offlineSupported(): boolean {
  return Platform.OS !== 'web' && ROOT !== null;
}

const unitDir = (unitId: string): string => `${ROOT}${unitId}/`;
const packFile = (unitId: string): string => `${unitDir(unitId)}lessons.json`;

/** Two 32-bit FNV-1a hashes side by side: a short, stable file name for a recording's address. */
function nameHash(text: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c, 0x811c9dc5) >>> 0;
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

/** Where a unit keeps one of its recordings. */
export function recordingFile(unitId: string, url: string): string {
  const ext = /\.(mp3|m4a|aac|wav|ogg|opus|webm)(?:[?#]|$)/i.exec(url)?.[1]?.toLowerCase() ?? 'audio';
  return `${unitDir(unitId)}${nameHash(url)}.${ext}`;
}

/** Only an address on the web can be fetched; anything else is left as it is. */
const fetchable = (url: string): boolean => /^https?:\/\//i.test(url);

export async function readKept(): Promise<Kept | null> {
  const raw = await deviceStore.get(KEPT_KEY);
  if (!raw) return null;
  try {
    const kept = JSON.parse(raw) as Kept;
    return typeof kept?.owner === 'string' && Array.isArray(kept.units) ? kept : null;
  } catch {
    return null;
  }
}

/** One change to the list at a time, so a download finishing while another is removed never writes over it. */
let changing: Promise<unknown> = Promise.resolve();
function changeKept(fn: (kept: Kept | null) => Kept | null): Promise<Kept | null> {
  const next = changing.then(async () => {
    const kept = fn(await readKept());
    if (kept && kept.units.length > 0) await deviceStore.set(KEPT_KEY, JSON.stringify(kept));
    else await deviceStore.remove(KEPT_KEY);
    return kept && kept.units.length > 0 ? kept : null;
  });
  changing = next.catch(() => undefined);
  return next;
}

function withUnit(kept: Kept | null, owner: string, unit: KeptUnit): Kept {
  const units = kept?.owner === owner ? kept.units.filter((u) => u.unitId !== unit.unitId) : [];
  return { owner, units: [...units, unit] };
}

/** A saved file at the size expected, or any size above nothing where none was given. */
async function savedWhole(file: string, bytes: number | null): Promise<boolean> {
  try {
    const info = await FileSystem.getInfoAsync(file);
    return info.exists && (bytes === null ? info.size > 0 : info.size === bytes);
  } catch {
    return false;
  }
}

/**
 * Every recording of a unit, those already saved whole skipped, so a download cut short goes on from where it stopped.
 * A file that arrives at the wrong size is removed and the download fails, to be tried again.
 */
async function fetchRecordings(unitId: string, audio: readonly OfflineAudio[], onProgress?: (p: Progress) => void): Promise<void> {
  const wanted = audio.filter((a) => fetchable(a.url));
  const total = wanted.reduce((sum, a) => sum + (a.bytes ?? RECORDING_GUESS_BYTES), 0);
  let done = 0;
  onProgress?.({ done, total });
  let next = 0;
  const lane = async (): Promise<void> => {
    while (next < wanted.length) {
      const a = wanted[next++]!;
      const file = recordingFile(unitId, a.url);
      if (!(await savedWhole(file, a.bytes))) {
        const res = await FileSystem.downloadAsync(a.url, file);
        if (res.status !== 200 || !(await savedWhole(file, a.bytes))) {
          await FileSystem.deleteAsync(file, { idempotent: true });
          throw new Error('a recording did not arrive whole');
        }
      }
      done += a.bytes ?? RECORDING_GUESS_BYTES;
      onProgress?.({ done, total });
    }
  };
  await Promise.all(Array.from({ length: LANES }, lane));
}

const summary = (pack: OfflineUnit, packLength: number, whole: boolean): KeptUnit => ({
  unitId: pack.unitId,
  courseId: pack.courseId,
  downloadId: pack.downloadId,
  title: pack.title,
  lessons: pack.lessons.map((l) => ({ lessonId: l.lessonId, title: l.title })),
  bytes: pack.bytes,
  downloadedAt: pack.downloadedAt,
  packLength,
  whole,
});

/**
 * Keeps a unit the server has just given: its lessons first, listed as not yet whole, then its recordings, then listed as
 * whole. A unit downloaded again replaces the old one, files and all.
 */
export async function keepUnit(owner: string, pack: OfflineUnit, onProgress?: (p: Progress) => void): Promise<KeptUnit> {
  const dir = unitDir(pack.unitId);
  await FileSystem.deleteAsync(dir, { idempotent: true });
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  const text = JSON.stringify(pack);
  await FileSystem.writeAsStringAsync(packFile(pack.unitId), text);
  await changeKept((kept) => withUnit(kept, owner, summary(pack, text.length, false)));
  await fetchRecordings(pack.unitId, pack.audio, onProgress);
  const whole = summary(pack, text.length, true);
  await changeKept((kept) => withUnit(kept, owner, whole));
  return whole;
}

/** Goes on with a download that was cut short, from its saved lessons; null when those are damaged. */
export async function resumeUnit(owner: string, unit: KeptUnit, onProgress?: (p: Progress) => void): Promise<KeptUnit | null> {
  const pack = await readPack(unit);
  if (!pack) return null;
  await fetchRecordings(unit.unitId, pack.audio, onProgress);
  const whole = { ...unit, whole: true };
  await changeKept((kept) => withUnit(kept, owner, whole));
  return whole;
}

async function readPack(unit: KeptUnit): Promise<OfflineUnit | null> {
  try {
    const text = await FileSystem.readAsStringAsync(packFile(unit.unitId));
    if (text.length !== unit.packLength) return null;
    const pack = JSON.parse(text) as OfflineUnit;
    return pack.downloadId === unit.downloadId && Array.isArray(pack.lessons) ? pack : null;
  } catch {
    return null;
  }
}

/** The recordings an exercise plays, each swapped for this phone's copy. */
function onThisPhone(ex: OfflineExercise, local: (url: string) => string): OfflineExercise {
  const swap = (url: string | undefined): string | undefined => (url ? local(url) : url);
  return {
    ...ex,
    ...(ex.audioUrl ? { audioUrl: swap(ex.audioUrl) } : {}),
    ...(ex.modelAudioUrl ? { modelAudioUrl: swap(ex.modelAudioUrl) } : {}),
    ...(ex.audio ? { audio: Object.fromEntries(Object.entries(ex.audio).map(([k, v]) => [k, local(v)])) } : {}),
    ...(ex.lineAudio ? { lineAudio: ex.lineAudio.map((v) => (v ? local(v) : v)) } : {}),
    ...(ex.afterAnswer ? { afterAnswer: { ...ex.afterAnswer, modelAudioUrl: local(ex.afterAnswer.modelAudioUrl) } } : {}),
  };
}

/** A whole unit's lessons as saved, playing its recordings from this phone; null when the file is missing or damaged. */
export async function loadUnit(unit: KeptUnit): Promise<OfflineUnit | null> {
  const pack = await readPack(unit);
  if (!pack) return null;
  const local = (url: string): string => (fetchable(url) ? recordingFile(unit.unitId, url) : url);
  return { ...pack, lessons: pack.lessons.map((l) => ({ ...l, exercises: l.exercises.map((ex) => onThisPhone(ex, local)) })) };
}

/** Removes one unit from this phone. */
export async function removeUnit(unitId: string): Promise<Kept | null> {
  const kept = await changeKept((k) => (k ? { ...k, units: k.units.filter((u) => u.unitId !== unitId) } : null));
  if (ROOT) await FileSystem.deleteAsync(unitDir(unitId), { idempotent: true }).catch(() => undefined);
  return kept;
}

/** Removes every download: at sign-out, when another account signs in, and once membership has ended. */
export async function removeAll(): Promise<void> {
  await changeKept(() => null);
  if (ROOT) await FileSystem.deleteAsync(ROOT, { idempotent: true }).catch(() => undefined);
}

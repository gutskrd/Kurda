/**
 * The composer's slideshow as it uploads. Pictures chosen together first set aside the day's checks they need, all or
 * none, then upload a few at a time, each with its own progress and error; their previews are let go with the picture
 * and when the composer closes.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PICTURE_CHECKS_PATH, checksLeftOf, limitConcurrency, pictureUploadPath, type PictureCheckAllowance } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { useT } from '../i18n/I18nProvider';
import { sniffPictureFormat } from '../images/decode';
import { composerErrorText } from './errors';
import { localId } from './initial';
import type { ComposerPicture } from './PictureTiles';
import type { UploadedPicture } from './types';

/** Pictures uploading at once; the rest of a slideshow waits its turn. */
const UPLOADS_AT_ONCE = 3;

export interface PictureUploads {
  pictures: ComposerPicture[];
  setPictures: React.Dispatch<React.SetStateAction<ComposerPicture[]>>;
  /** While the checks for pictures just chosen are being set aside, so a second choice waits for the first. */
  reserving: boolean;
  patchPicture: (id: string, patch: Partial<ComposerPicture>) => void;
  /** Adds chosen files, as far as there is room and the day's checks allow, and starts their uploads. */
  addFiles: (chosen: File[]) => Promise<void>;
  /** Moves a picture to another place in the slideshow. */
  movePicture: (from: number, to: number) => void;
  removePicture: (id: string) => void;
  /** "I made this" switched: the signature is added at upload, so the picture uploads again. */
  setOwnWork: (id: string, own: boolean) => void;
  /** A picture edited in place uploads as its new file. */
  replaceFile: (id: string, edited: File) => void;
  retry: (id: string) => void;
}

export function usePictureUploads({
  initial,
  maxPictures,
  onNote,
  onAdded,
  onEmptied,
}: {
  initial: () => ComposerPicture[];
  maxPictures: number;
  /** A word about the pictures just chosen (the slideshow is full, a GIF was left out, the day's checks ran out), or none. */
  onNote: (note: string | null) => void;
  /** Pictures were added. */
  onAdded: () => void;
  /** The last picture was removed. */
  onEmptied: () => void;
}): PictureUploads {
  const { client } = useAuth();
  const t = useT();
  const [pictures, setPictures] = useState<ComposerPicture[]>(initial);
  const [reserving, setReserving] = useState(false);

  const patchPicture = useCallback((id: string, patch: Partial<ComposerPicture>) => {
    setPictures((list) => list.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }, []);

  /** Object URLs made here, revoked with their picture and when the composer closes. */
  const urls = useRef(new Set<string>());
  useEffect(() => {
    const made = urls.current;
    return () => {
      for (const u of made) URL.revokeObjectURL(u);
    };
  }, []);
  const previewOf = (file: File): string | null => {
    try {
      const u = URL.createObjectURL(file);
      urls.current.add(u);
      return u;
    } catch {
      return null;
    }
  };

  const queue = useMemo(() => limitConcurrency(UPLOADS_AT_ONCE), []);
  const upload = useCallback(
    async (id: string, file: File, ownWork: boolean): Promise<void> => {
      patchPicture(id, { status: 'uploading', progress: 0, error: null, mediaKey: null, serverUrl: null, review: null, rejection: null });
      const res = await queue(() =>
        client.uploadWithProgress<UploadedPicture>(pictureUploadPath(ownWork), file, (progress) => patchPicture(id, { progress })),
      );
      // The picture may have been removed or replaced while it uploaded.
      setPictures((list) =>
        list.map((p) => {
          if (p.id !== id || p.file !== file || p.ownWork !== ownWork) return p;
          return res.ok
            ? { ...p, status: 'ready', progress: 1, mediaKey: res.data.imageMediaId, serverUrl: res.data.url ?? null, review: res.data.review ?? 'clear' }
            : { ...p, status: 'failed', error: composerErrorText(res.error, t), rejection: res.error.rejection ?? null };
        }),
      );
    },
    [client, patchPicture, queue, t],
  );

  async function addFiles(chosen: File[]): Promise<void> {
    const room = maxPictures - pictures.length;
    if (chosen.length === 0 || reserving) return;
    if (room <= 0) {
      onNote(t('composer.picturesFull', { max: maxPictures }));
      return;
    }
    setReserving(true);
    // The server takes no GIFs, so they are left out here, before they spend a daily check or fail an upload.
    const formats = await Promise.all(chosen.map((f) => (f.type === 'image/gif' ? 'gif' : sniffPictureFormat(f))));
    const files = chosen.filter((_, i) => formats[i] !== 'gif');
    const gifNote = files.length < chosen.length ? t('composer.noGif') : null;
    if (files.length === 0) {
      setReserving(false);
      onNote(gifNote);
      return;
    }
    const taking = files.slice(0, room);
    // The day's checks for all of them, or none are added: a slideshow is never left half uploaded by the limit.
    const checks = await client.post<PictureCheckAllowance>(PICTURE_CHECKS_PATH, { count: taking.length });
    setReserving(false);
    const left = checks.ok ? null : checksLeftOf(checks.error.details);
    if (!checks.ok && checks.error.status === 429 && left !== null) {
      onNote(left > 0 ? t('composer.checksLeft', { n: left }) : t('composer.checksNone'));
      return;
    }
    // Any other answer leaves each upload to be counted on its own, as the server does anyway.
    onNote(files.length > room ? t('composer.picturesFull', { max: maxPictures }) : gifNote);
    const added: ComposerPicture[] = taking.map((file) => ({
      id: localId(),
      file,
      previewUrl: previewOf(file),
      mediaKey: null,
      serverUrl: null,
      altText: '',
      ownWork: true,
      status: 'uploading',
      progress: 0,
      error: null,
      review: null,
      rejection: null,
      existing: false,
    }));
    setPictures((list) => [...list, ...added]);
    onAdded();
    for (const p of added) void upload(p.id, p.file!, p.ownWork);
  }

  function movePicture(from: number, to: number): void {
    setPictures((list) => {
      if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
      const next = [...list];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved!);
      return next;
    });
  }

  function removePicture(id: string): void {
    setPictures((list) => {
      const gone = list.find((p) => p.id === id);
      if (gone?.previewUrl && urls.current.has(gone.previewUrl)) {
        URL.revokeObjectURL(gone.previewUrl);
        urls.current.delete(gone.previewUrl);
      }
      const next = list.filter((p) => p.id !== id);
      if (next.length === 0) onEmptied();
      return next;
    });
  }

  function setOwnWork(id: string, own: boolean): void {
    const p = pictures.find((x) => x.id === id);
    if (!p || !p.file || p.existing) return;
    patchPicture(id, { ownWork: own });
    void upload(id, p.file, own);
  }

  function replaceFile(id: string, edited: File): void {
    const p = pictures.find((x) => x.id === id);
    if (!p) return;
    patchPicture(id, { file: edited, previewUrl: previewOf(edited) ?? p.previewUrl, existing: false });
    void upload(id, edited, p.ownWork);
  }

  function retry(id: string): void {
    const p = pictures.find((x) => x.id === id);
    if (p?.file) void upload(id, p.file, p.ownWork);
  }

  return { pictures, setPictures, reserving, patchPicture, addFiles, movePicture, removePicture, setOwnWork, replaceFile, retry };
}

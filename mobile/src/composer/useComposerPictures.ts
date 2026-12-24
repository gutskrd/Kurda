import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type RefObject, type SetStateAction } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { PICTURE_CHECKS_PATH, checksLeftOf, limitConcurrency, type PictureCheckAllowance } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { dropPicture, keepPicture } from './drafts';
import { movePicture, pictureId, roomForPictures, type ComposerPicture, type ComposerState } from './model';
import { uploadPicture } from './upload';
import { allowsPictureCheck, pictureCheckAllowed } from '../legal/pictureCheck';

/** The composer's pictures: chosen or taken, kept on the phone, checked against the day's allowance and uploaded. */

/** Pictures uploading at once; the rest of a slideshow waits its turn. */
const UPLOADS_AT_ONCE = 3;

/** A picture somebody picked, before it is kept and uploaded; its size when the picker or camera says it. */
export interface PickedPicture {
  uri: string;
  contentType: string;
  width?: number;
  height?: number;
}

/** The type a picture's file most likely is; the server reads the bytes and decides. */
export function typeOf(uri: string): string {
  const ext = /\.([a-z0-9]+)(?:\?|$)/i.exec(uri)?.[1]?.toLowerCase();
  if (ext === 'gif') return 'image/gif';
  return ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : 'application/octet-stream';
}

/**
 * The photo library, several at once, in the order tapped. No permission is asked first: the system picker runs outside
 * the app and hands back only the chosen pictures, and asking would block anyone who said no.
 */
export async function pickFromLibrary(room: number): Promise<PickedPicture[]> {
  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: room > 1,
    selectionLimit: room,
    orderedSelection: true,
    quality: 0.9,
    // An iPhone keeps its photos in a format only its own system reads, and hands them over so unless asked not to.
    preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  });
  if (picked.canceled) return [];
  return picked.assets.slice(0, room).map((a) => ({ uri: a.uri, contentType: a.mimeType ?? typeOf(a.uri), width: a.width, height: a.height }));
}

/**
 * Pictures chosen together set aside the day's checks they need first, all or none, so the daily limit never leaves a
 * slideshow half uploaded; they then upload a few at a time. `notice` is the quiet line under the form that says why
 * pictures were not added, and `shown` the print in front.
 */
export function useComposerPictures({
  state,
  setState,
  maxPictures,
  asMeme,
  pick,
  upload,
  drawnNow,
  unlessDrawn,
}: {
  state: ComposerState;
  setState: Dispatch<SetStateAction<ComposerState>>;
  maxPictures: number;
  /** Pictures added make the post a meme. */
  asMeme: boolean;
  pick: (room: number) => Promise<PickedPicture[]>;
  upload: typeof uploadPicture;
  /** Whether something is drawn or stuck on the sheet, which pictures cannot share a post with. */
  drawnNow: RefObject<boolean>;
  /** Runs `then` at once, or once the writer has let the drawing go. */
  unlessDrawn: (then: () => void) => void;
}) {
  const { client } = useAuth();
  const { t, locale } = useI18n();
  const [notice, setNotice] = useState<string | null>(null);
  const [shown, setShown] = useState(0);
  const maxRef = useRef(maxPictures);
  maxRef.current = maxPictures;
  // An upload that ends after the composer has closed changes nothing.
  const alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );

  const patchPicture = useCallback(
    (id: string, patch: Partial<ComposerPicture>) => {
      if (!alive.current) return;
      setState((s) => ({ ...s, pictures: s.pictures.map((p) => (p.id === id ? { ...p, ...patch } : p)) }));
    },
    [setState],
  );

  const queue = useMemo(() => limitConcurrency(UPLOADS_AT_ONCE), []);
  const startUpload = useCallback(
    async (picture: Pick<ComposerPicture, 'id' | 'localUri' | 'ownWork'>) => {
      if (!picture.localUri) return;
      patchPicture(picture.id, { status: 'uploading', progress: 0, error: null, mediaKey: null, review: undefined, rejection: null });
      const res = await queue(() =>
        upload(
          client,
          { uri: picture.localUri!, contentType: typeOf(picture.localUri!), ownWork: picture.ownWork },
          t,
          (progress) => patchPicture(picture.id, { progress }),
          undefined,
          locale,
        ),
      );
      if (res.ok) {
        patchPicture(picture.id, {
          status: 'done',
          progress: 1,
          mediaKey: res.mediaKey,
          review: res.review,
          // The stored picture's own shape, which its stickers are laid out on.
          ...(res.width && res.height ? { aspect: res.width / res.height } : {}),
          // The web build's picked file lives only as long as the tab; the uploaded copy outlasts it, unless it is held,
          // when its link is private and lasts minutes.
          ...(Platform.OS === 'web' && res.url && res.review === 'clear' ? { localUri: res.url } : {}),
        });
      } else patchPicture(picture.id, { status: 'failed', error: res.error, rejection: res.rejection ?? null });
    },
    [client, t, locale, upload, patchPicture, queue],
  );

  /** Pictures chosen or taken: the day's checks for them, then each kept on the phone and uploaded. */
  const addPicked = useCallback(
    async (chosen: PickedPicture[]): Promise<void> => {
      // A photo taken over a drawing (a draft brought back under the camera) waits for the writer to choose.
      if (drawnNow.current) return unlessDrawn(() => void addPicked(chosen));
      // The server takes no GIFs, so they are left out here, before they spend a daily check or fail an upload.
      const picked = chosen.filter((p) => p.contentType !== 'image/gif' && typeOf(p.uri) !== 'image/gif');
      if (picked.length < chosen.length && alive.current) setNotice(t('composer.noGif'));
      if (picked.length === 0) return;
      // The day's checks for all of them, or none are added: a slideshow is never left half uploaded by the limit.
      const checks = await client.post<PictureCheckAllowance>(PICTURE_CHECKS_PATH, { count: picked.length });
      const left = checks.ok ? null : checksLeftOf(checks.error.details);
      if (!checks.ok && checks.error.status === 429 && left !== null) {
        if (alive.current) setNotice(left > 0 ? t('composer.checksLeft', { count: left }) : t('composer.checksNone'));
        return;
      }
      for (const p of picked) {
        const localUri = await keepPicture(p.uri);
        const picture: ComposerPicture = {
          id: pictureId(),
          mediaKey: null,
          localUri,
          altText: '',
          ownWork: true,
          status: 'uploading',
          progress: 0,
          error: null,
          existing: false,
          ...(p.width && p.height ? { aspect: p.width / p.height } : {}),
        };
        setState((s) =>
          s.pictures.length >= maxRef.current ? s : { draft: asMeme ? { ...s.draft, meme: true } : s.draft, pictures: [...s.pictures, picture] },
        );
        void startUpload(picture);
        // The new print comes to the front.
        setShown(Number.MAX_SAFE_INTEGER);
      }
    },
    [startUpload, t, asMeme, client, unlessDrawn, drawnNow, setState],
  );

  const addPictures = useCallback(async () => {
    const room = roomForPictures(state, maxPictures);
    if (room === 0) {
      setNotice(t('composer.error.tooManyPictures', { max: maxPictures }));
      return;
    }
    setNotice(null);
    if (!pictureCheckAllowed() && !(await allowsPictureCheck(t))) return;
    await addPicked((await pick(room)).slice(0, room));
  }, [pick, addPicked, state, t, maxPictures]);

  /** Moves a picture, and tells a screen reader where it went. */
  const placePicture = useCallback(
    (from: number, to: number) => {
      setState((s) => movePicture(s, from, to));
      AccessibilityInfo.announceForAccessibility?.(t('composer.movedTo', { n: to + 1, total: state.pictures.length }));
    },
    [t, state.pictures.length, setState],
  );

  const removePicture = useCallback(
    (id: string) => {
      const gone = state.pictures.find((p) => p.id === id);
      setState((s) => {
        const pictures = s.pictures.filter((p) => p.id !== id);
        // A meme is a post with pictures; with the last one gone, it is a post again.
        return { draft: { ...s.draft, meme: s.draft.meme && pictures.length > 0 }, pictures };
      });
      if (gone && !gone.existing) void dropPicture(gone.localUri);
    },
    [state.pictures, setState],
  );

  return { notice, setNotice, shown, setShown, patchPicture, startUpload, addPicked, addPictures, placePicture, removePicture };
}

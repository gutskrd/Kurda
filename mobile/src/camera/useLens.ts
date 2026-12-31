import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, type RefObject } from 'react';
import type { CameraView } from 'expo-camera';
import { lensCamera, type LensShot, type LensSide, type LensZoom } from '../../modules/hevalo-lens';
import { reportLostPhoto } from '../errors/crashReporting';
import { useI18n } from '../i18n/I18nContext';
import { showNotice } from '../theme/notice';
import { SHOT } from './CameraParts';

/**
 * The camera behind every page that takes a photo. Hevalo's own (modules/hevalo-lens) shows both sides at once where
 * the phone can, zooms, sharpens where it is tapped and answers the volume buttons. When it will not start, or a build
 * has none, expo-camera takes the photo, one side at a time. A page asks for the sides it wants and draws each with
 * `LensPicture`; which camera is behind them is no concern of its own.
 */

/** A camera that has not started by then will not. */
const PATIENCE_MS = 6000;
const USUAL = { back: 1, front: 1 } as const;

export type LensShots = Partial<Record<LensSide, LensShot>>;

export interface Lens {
  /** Both sides show and are taken at the same moment. */
  together: boolean;
  /** The sides that are on now. */
  sides: readonly LensSide[];
  /** Every one of them shows. */
  ready: boolean;
  /** No camera starts on this phone. */
  broken: boolean;
  /** Too dark for a good photo without a light, as far as the phone says. */
  dark: boolean;
  /** How near each side looks, and may; none for a camera that cannot say. */
  near: Readonly<Record<LensSide, number>>;
  zooms: Partial<Record<LensSide, LensZoom>>;
  zoom: (side: LensSide, factor: number) => void;
  focus: (side: LensSide, x: number, y: number) => void;
  /** One photo from every side that is on; null while it is not ready or another is being taken. A photo that fails is said here. */
  take: () => Promise<LensShots | null>;
  /** For `LensPicture` only: expo-camera's view when that is the camera. */
  spare: { light: boolean; view: RefObject<CameraView | null>; onReady: (side: LensSide) => void; onBroken: () => void } | null;
}

export function useLens({
  live,
  side,
  both = false,
  light,
  onButton,
}: {
  /** The camera may run. */
  live: boolean;
  /** The side wanted when only one is, or can be. */
  side: LensSide;
  both?: boolean;
  /** Light up what is dark. */
  light: boolean;
  /** A volume button was pressed. */
  onButton: () => void;
}): Lens {
  const { t } = useI18n();
  const [own, setOwn] = useState(lensCamera !== null);
  /** The two would not run together after all. */
  const [apart, setApart] = useState(false);
  const together = own && !apart && lensCamera?.together === true;
  const key = both && together ? 'both' : side;
  const sides = useMemo<readonly LensSide[]>(() => (key === 'both' ? ['back', 'front'] : [key]), [key]);

  const [open, setOpen] = useState<{ key: string; zooms: Partial<Record<LensSide, LensZoom>> } | null>(null);
  const [near, setNear] = useState<Readonly<Record<LensSide, number>>>(USUAL);
  const [dark, setDark] = useState(false);
  const failed = useEffectEvent(() => {
    if (key === 'both') setApart(true);
    else setOwn(false);
  });
  const camera = live && own ? lensCamera : null;
  useEffect(() => {
    if (!camera) return undefined;
    let wanted = true;
    const giveUp = (): void => {
      if (wanted) failed();
      wanted = false;
    };
    const late = setTimeout(giveUp, PATIENCE_MS);
    camera.openAsync(sides).then((zooms) => {
      clearTimeout(late);
      if (!wanted) return;
      setNear(USUAL);
      setOpen({ key, zooms });
    }, giveUp);
    return () => {
      wanted = false;
      clearTimeout(late);
      setOpen(null);
    };
  }, [camera, key, sides]);
  const pressed = useEffectEvent(onButton);
  useEffect(() => {
    if (!camera) return undefined;
    const heard = [camera.addListener('onDark', (e) => setDark(e.dark)), camera.addListener('onButton', () => pressed()), camera.addListener('onLost', () => failed())];
    return () => {
      for (const one of heard) one.remove();
      setDark(false);
      void camera.closeAsync();
    };
  }, [camera]);

  const view = useRef<CameraView | null>(null);
  const [spareSide, setSpareSide] = useState<LensSide | null>(null);
  const [broken, setBroken] = useState(false);
  const spare = useMemo(() => (own ? null : { light, view, onReady: setSpareSide, onBroken: () => setBroken(true) }), [own, light]);

  const ready = live && !broken && (own ? open?.key === key : spareSide === side);
  const zooms = own && open ? open.zooms : {};
  const taking = useRef(false);
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  const take = useCallback(async (): Promise<LensShots | null> => {
    if (!ready || taking.current) return null;
    taking.current = true;
    try {
      if (camera) return await camera.takeAsync(light);
      const shot = await view.current?.takePictureAsync(SHOT);
      if (!shot?.uri) throw new Error('no photo');
      return { [side]: { uri: shot.uri, width: shot.width, height: shot.height } };
    } catch (error) {
      // A page that was left stops its camera, and with it the photo.
      if (here.current) {
        reportLostPhoto(error);
        showNotice(t('upload.notSaved'));
      }
      throw error;
    } finally {
      taking.current = false;
    }
  }, [ready, camera, light, side, t]);

  const zoom = (which: LensSide, factor: number): void => {
    const may = zooms[which];
    if (!camera || !may) return;
    const to = Math.min(may.most, Math.max(may.least, factor));
    camera.zoom(which, to);
    setNear((now) => (now[which] === to ? now : { ...now, [which]: to }));
  };
  const focus = (which: LensSide, x: number, y: number): void => {
    if (camera && ready) camera.focus(which, x, y);
  };
  return { together, sides, ready, broken, dark, near, zooms, zoom, focus, take, spare };
}

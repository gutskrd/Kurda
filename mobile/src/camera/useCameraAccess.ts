import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useCameraPermissions } from 'expo-camera';
import { useI18n } from '../i18n/I18nContext';
import { allowsPictureCheck, pictureCheckAllowed } from '../legal/pictureCheck';
import { useNewest } from '../theme/useNewest';

/**
 * Whether the camera may be used for a picture that will be shared. The person first agrees, once ever, to pictures
 * being checked (legal/pictureCheck.ts); then the phone asks its own question, with no screen of ours before it. A page
 * that is for more than photos `rests` until the first tap on its camera, so nobody who came to write is asked. Once
 * refused, the answer is read again each time the app is come back to, since it may have been changed in the settings.
 */
export interface CameraAccess {
  /** `resting` until it is opened for the first time, `waiting` while a question is open, `on`, or `off` once refused. */
  state: 'resting' | 'waiting' | 'on' | 'off';
  /** Refused, but the phone will still ask again; otherwise only its settings can change it. */
  mayAsk: boolean;
  ask: () => void;
  /** Opens a resting camera. */
  open: () => void;
}

export function useCameraAccess({
  wanted = true,
  rests = false,
  onNoCheck,
}: {
  wanted?: boolean;
  /** Asks nothing until `open`. */
  rests?: boolean;
  /** The picture check was refused, so there is nothing to use a camera for. */
  onNoCheck: () => void;
}): CameraAccess {
  const { t } = useI18n();
  const [permission, requestPermission, getPermission] = useCameraPermissions();
  const [checked, setChecked] = useState(pictureCheckAllowed);
  const [opened, setOpened] = useState(!rests);
  const asks = wanted && opened;
  const checking = useRef(false);
  const asked = useRef(false);
  const alive = useRef(true);
  const refusedCheck = useRef(onNoCheck);
  useNewest(refusedCheck, onNoCheck);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (!asks || checked || checking.current) return;
    checking.current = true;
    void allowsPictureCheck(t).then((allowed) => {
      checking.current = false;
      if (!alive.current) return;
      if (allowed) setChecked(true);
      else {
        setOpened(!rests);
        refusedCheck.current();
      }
    });
  }, [asks, rests, checked, t]);

  // Asked as the camera first opens: the tap that opened it is the reason.
  useEffect(() => {
    if (!asks || !checked || !permission || permission.granted || permission.status !== 'undetermined' || !permission.canAskAgain || asked.current) return;
    asked.current = true;
    void requestPermission();
  }, [asks, checked, permission, requestPermission]);

  // Back from the phone's settings, the camera may be on now.
  useEffect(() => {
    if (permission?.granted !== false) return undefined;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void getPermission();
    });
    return () => sub.remove();
  }, [permission?.granted, getPermission]);

  const refused = !!permission && !permission.granted && permission.status !== 'undetermined';
  const resting = wanted && !opened && !!permission && !refused && !(permission.granted && checked);
  return {
    state: resting ? 'resting' : permission?.granted ? (checked ? 'on' : 'waiting') : refused ? 'off' : 'waiting',
    mayAsk: permission?.canAskAgain ?? false,
    ask: () => void requestPermission(),
    open: () => setOpened(true),
  };
}

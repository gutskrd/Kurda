import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useCameraPermissions } from 'expo-camera';
import { useI18n } from '../i18n/I18nContext';
import { allowsPictureCheck, pictureCheckAllowed } from '../legal/pictureCheck';

/**
 * Whether the camera may be used for a picture that will be shared. The person first agrees, once ever, to pictures
 * being checked (legal/pictureCheck.ts); then the phone asks its own question, with no screen of ours before it. Once
 * refused, the answer is read again each time the app is come back to, since it may have been changed in the settings.
 */
export interface CameraAccess {
  /** `waiting` while a question is open, `on`, or `off` once refused. */
  state: 'waiting' | 'on' | 'off';
  /** Refused, but the phone will still ask again; otherwise only its settings can change it. */
  mayAsk: boolean;
  ask: () => void;
}

export function useCameraAccess({ wanted = true, onNoCheck }: { wanted?: boolean; /** The picture check was refused, so there is nothing to use a camera for. */ onNoCheck: () => void }): CameraAccess {
  const { t } = useI18n();
  const [permission, requestPermission, getPermission] = useCameraPermissions();
  const [checked, setChecked] = useState(pictureCheckAllowed);
  const checking = useRef(false);
  const asked = useRef(false);
  const alive = useRef(true);
  const refusedCheck = useRef(onNoCheck);
  refusedCheck.current = onNoCheck;
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (!wanted || checked || checking.current) return;
    checking.current = true;
    void allowsPictureCheck(t).then((allowed) => {
      checking.current = false;
      if (!alive.current) return;
      if (allowed) setChecked(true);
      else refusedCheck.current();
    });
  }, [wanted, checked, t]);

  // Asked as the camera first opens: the tap that opened it is the reason.
  useEffect(() => {
    if (!wanted || !checked || !permission || permission.granted || permission.status !== 'undetermined' || !permission.canAskAgain || asked.current) return;
    asked.current = true;
    void requestPermission();
  }, [wanted, checked, permission, requestPermission]);

  // Back from the phone's settings, the camera may be on now.
  useEffect(() => {
    if (permission?.granted !== false) return undefined;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void getPermission();
    });
    return () => sub.remove();
  }, [permission?.granted, getPermission]);

  const refused = !!permission && !permission.granted && permission.status !== 'undetermined';
  return { state: permission?.granted ? (checked ? 'on' : 'waiting') : refused ? 'off' : 'waiting', mayAsk: permission?.canAskAgain ?? false, ask: () => void requestPermission() };
}

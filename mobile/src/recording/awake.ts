import { useEffect, useId } from 'react';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';

/** Keeps the screen from going dark by itself while `on`: a voice is recorded or heard without touching the phone, and a locked phone ends both. */
export function useAwakeWhile(on: boolean): void {
  const tag = useId();
  useEffect(() => {
    if (!on) return undefined;
    void activateKeepAwakeAsync(tag).catch(() => undefined);
    return () => void deactivateKeepAwake(tag).catch(() => undefined);
  }, [on, tag]);
}

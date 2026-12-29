import { useEffect, useState } from 'react';
import { loadAsync } from 'expo-font';
import FACE from '../../assets/fonts/HevaloName-Black.ttf';

/** The letters of Hevalo's own name in the web preview, which has no app bundle to build them into: loaded once, under the phone's name. */
export const NAME_FACE = 'HevaloName-Black';

let loading: Promise<boolean> | null = null;
let loaded = false;

/** If they cannot load, the name stays in the page's own face, which still reads. */
const load = (): Promise<boolean> =>
  (loading ??= loadAsync({ [NAME_FACE]: FACE }).then(
    () => (loaded = true),
    () => false,
  ));

export function useNameFace(): boolean {
  const [ready, setReady] = useState(loaded);
  useEffect(() => {
    let live = true;
    void load().then((there) => live && setReady(there));
    return () => {
      live = false;
    };
  }, []);
  return ready;
}

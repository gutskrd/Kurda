/** Skia in the web preview, whose engine has to be fetched before anything that draws with it is so much as loaded. On a phone it is part of the app. */
import { LoadSkiaWeb } from '@shopify/react-native-skia/lib/module/web';
import { Asset } from 'expo-asset';
import { useEffect, useState, type ComponentType } from 'react';
import ENGINE from 'canvaskit-wasm/bin/full/canvaskit.wasm';

let loading: Promise<void> | null = null;

export function skiaLoaded(): Promise<void> {
  loading ??= LoadSkiaWeb({ locateFile: () => Asset.fromModule(ENGINE).uri }).then(() => undefined);
  return loading;
}

/** A component that draws with Skia: nothing until the engine is there, or where it cannot load. */
export function withSkia<P extends object>(load: () => Promise<ComponentType<P>>): (props: P) => React.JSX.Element | null {
  let ready: ComponentType<P> | null = null;
  return function Loaded(props) {
    const [Drawn, setDrawn] = useState<{ it: ComponentType<P> } | null>(ready && { it: ready });
    useEffect(() => {
      if (Drawn) return;
      let live = true;
      skiaLoaded()
        .then(load)
        .then(
          (it) => {
            ready = it;
            if (live) setDrawn({ it });
          },
          () => undefined,
        );
      return () => {
        live = false;
      };
    }, [Drawn]);
    return Drawn ? <Drawn.it {...props} /> : null;
  };
}

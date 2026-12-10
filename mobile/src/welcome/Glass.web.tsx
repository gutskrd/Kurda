/**
 * The welcome's glass in the web preview, where Skia's engine has to be fetched before anything is drawn: the glass
 * shows once it has loaded, and is simply missing until then or if it cannot load.
 */
import { LoadSkiaWeb } from '@shopify/react-native-skia/lib/module/web';
import { Asset } from 'expo-asset';
import { useEffect, useState, type RefObject } from 'react';
import type { View } from 'react-native';
import ENGINE from 'canvaskit-wasm/bin/full/canvaskit.wasm';
import type { LensProps, SkinProps, Snapshot } from './glassTypes';

type Drawn = typeof import('./GlassCanvas');

let drawn: Drawn | null = null;
let loading: Promise<Drawn> | null = null;

function load(): Promise<Drawn> {
  loading ??= LoadSkiaWeb({ locateFile: () => Asset.fromModule(ENGINE).uri })
    .then(() => import('./GlassCanvas'))
    .then((m) => (drawn = m));
  return loading;
}

function useDrawn(): Drawn | null {
  const [m, setM] = useState(drawn);
  useEffect(() => {
    if (m) return;
    let live = true;
    load().then(
      (loaded) => live && setM(loaded),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [m]);
  return m;
}

export function GlassSkin(props: SkinProps): React.JSX.Element | null {
  const m = useDrawn();
  return m ? <m.GlassSkin {...props} /> : null;
}

export function GlassLens(props: LensProps): React.JSX.Element | null {
  const m = useDrawn();
  return m ? <m.GlassLens {...props} /> : null;
}

/**
 * A picture of the words in a view, for the glass to carry: the browser has no way to photograph a view, so each line
 * of text is drawn again, where it stands, in its own face, size, spacing and colour.
 */
export async function snapshotOf(view: RefObject<View | null>): Promise<Snapshot | null> {
  const node = view.current as unknown as HTMLElement | null;
  if (!node || typeof document === 'undefined') return null;
  const { Skia } = await load().then(() => import('@shopify/react-native-skia'));
  const box = node.getBoundingClientRect();
  const scale = window.devicePixelRatio || 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(box.width * scale);
  canvas.height = Math.ceil(box.height * scale);
  const pen = canvas.getContext('2d');
  if (!pen) return null;
  pen.scale(scale, scale);
  const walk = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  for (let text = walk.nextNode(); text; text = walk.nextNode()) {
    const holder = text.parentElement;
    if (!holder || !text.textContent?.trim()) continue;
    const look = getComputedStyle(holder);
    if (look.visibility === 'hidden' || look.display === 'none') continue;
    pen.font = `${look.fontStyle} ${look.fontWeight} ${look.fontSize} ${look.fontFamily}`;
    pen.fillStyle = look.color;
    pen.letterSpacing = look.letterSpacing === 'normal' ? '0px' : look.letterSpacing;
    pen.textBaseline = 'alphabetic';
    const range = document.createRange();
    range.selectNodeContents(text);
    // A line at a time, so wrapped text lands where the browser set it.
    for (const line of range.getClientRects()) {
      const piece = lineText(text as Text, line);
      const ascent = pen.measureText(piece).fontBoundingBoxAscent;
      const descent = pen.measureText(piece).fontBoundingBoxDescent;
      pen.fillText(piece, line.left - box.left, line.top - box.top + (line.height - ascent - descent) / 2 + ascent);
    }
  }
  const image = Skia.Image.MakeImageFromNativeBuffer(canvas);
  return image ? { image } : null;
}

/** The part of a text node set on one line of the page. */
function lineText(text: Text, line: DOMRect): string {
  const whole = text.textContent ?? '';
  const range = document.createRange();
  let out = '';
  for (let i = 0; i < whole.length; i++) {
    range.setStart(text, i);
    range.setEnd(text, i + 1);
    const at = range.getBoundingClientRect();
    if (at.width > 0 && Math.abs(at.top - line.top) < line.height / 2) out += whole[i];
    else if (at.width === 0 && out) out += whole[i];
  }
  return out;
}

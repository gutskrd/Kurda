import { beforeAll, describe, expect, it } from 'vitest';
import CanvasKitInit, { type CanvasKit, type RuntimeEffect } from 'canvaskit-wasm';
import { GLASS_SKSL, seedOf } from './glassShader';

// The welcome's glass shader, compiled and run in Skia, the engine the phone draws it with.

const SIZE = 240;
const MID = SIZE / 2;
const RADIUS = 100;

let CK: CanvasKit;
let effect: RuntimeEffect;
const errors: string[] = [];

beforeAll(async () => {
  CK = await CanvasKitInit();
  effect = CK.RuntimeEffect.Make(GLASS_SKSL, (e) => errors.push(e))!;
});

/** A backdrop `paint(x, y)` colours, as an image. */
function backdrop(paint: (x: number, y: number) => readonly [number, number, number]) {
  const pixels = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = (y * SIZE + x) * 4;
      const [r, g, b] = paint(x, y);
      pixels.set([r, g, b, 255], i);
    }
  }
  const info = { width: SIZE, height: SIZE, alphaType: CK.AlphaType.Unpremul, colorType: CK.ColorType.RGBA_8888, colorSpace: CK.ColorSpace.SRGB };
  return CK.MakeImage(info, pixels, SIZE * 4)!;
}

/** The glass drawn alone, as premultiplied pixels: over a backdrop it carries (`see`, `bends`) or over nothing. */
function draw({ dark = 0, bends = 0, see = 0, behind }: { dark?: number; bends?: number; see?: number; behind?: ReturnType<typeof backdrop> }): Uint8Array {
  const child = (behind ?? backdrop(() => [0, 0, 0])).makeShaderOptions(CK.TileMode.Clamp, CK.TileMode.Clamp, CK.FilterMode.Nearest, CK.MipmapMode.None);
  // centre, radius, seed, dark, bends, see
  const shader = effect.makeShaderWithChildren([MID, MID, RADIUS, 1.3, dark, bends, see], [child]);
  const surface = CK.MakeSurface(SIZE, SIZE)!;
  const paint = new CK.Paint();
  paint.setShader(shader);
  surface.getCanvas().clear(CK.TRANSPARENT);
  surface.getCanvas().drawRect(CK.LTRBRect(0, 0, SIZE, SIZE), paint);
  const info = { width: SIZE, height: SIZE, alphaType: CK.AlphaType.Premul, colorType: CK.ColorType.RGBA_8888, colorSpace: CK.ColorSpace.SRGB };
  const out = surface.getCanvas().readPixels(0, 0, info)! as Uint8Array;
  surface.delete();
  return out;
}

const at = (px: Uint8Array, x: number, y: number) => {
  const i = (Math.round(y) * SIZE + Math.round(x)) * 4;
  return { r: px[i]!, g: px[i + 1]!, b: px[i + 2]!, a: px[i + 3]! };
};

describe('the welcome’s glass shader', () => {
  it('compiles in Skia', () => {
    expect(errors).toEqual([]);
    expect(effect).toBeTruthy();
  });

  it('leaves what it carries as it is outside the bubble', () => {
    const behind = backdrop((x, y) => [x, y, 90]);
    const px = draw({ bends: 1, see: 1, behind });
    expect(at(px, 4, 4)).toEqual({ r: 4, g: 4, b: 90, a: 255 });
    expect(at(px, 230, 12)).toEqual({ r: 230, g: 12, b: 90, a: 255 });
    expect(at(draw({}), 4, 4).a).toBe(0);
  });

  it('lets the picture under a clear bubble show through its middle', () => {
    expect(at(draw({}), MID + 10, MID + 10).a).toBeLessThan(40);
  });

  it('darkens what lies under the bubble the words stand in', () => {
    expect(at(draw({ dark: 1 }), MID + 10, MID + 10).a).toBeGreaterThan(110);
  });

  it('is coloured and bright toward the rim', () => {
    const px = draw({});
    const rim = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => at(px, MID + Math.cos((k * Math.PI) / 4) * RADIUS * 0.95, MID + Math.sin((k * Math.PI) / 4) * RADIUS * 0.95));
    for (const p of rim) expect(p.a).toBeGreaterThan(at(px, MID + 10, MID + 10).a);
    // The film tints the rim unevenly, not one grey all round.
    const spread = Math.max(...rim.map((p) => Math.max(p.r, p.g, p.b) - Math.min(p.r, p.g, p.b)));
    expect(spread).toBeGreaterThan(12);
  });

  // Eighteen whole frames drawn on the processor, which take longer than one test is usually given on a busy machine.
  it('bends what it carries without ever turning it over at the rim', () => {
    // A bright line under the bubble, moved across it: where it is seen must move the same way, all the way out. The
    // glass gathers it in toward the rim, so it is drawn a few points wide to stay in sight there.
    const plain = draw({ bends: 1, see: 1 });
    let last = -1;
    for (let x0 = MID; x0 <= MID + RADIUS - 6; x0 += 6) {
      const px = draw({ bends: 1, see: 1, behind: backdrop((x) => (x >= x0 && x < x0 + 4 ? [128, 128, 128] : [0, 0, 0])) });
      let best = -1;
      let most = 0;
      for (let x = MID; x < MID + RADIUS; x++) {
        const lit = at(px, x, MID).g - at(plain, x, MID).g;
        if (lit > most) {
          most = lit;
          best = x;
        }
      }
      if (best < 0) continue;
      expect(best).toBeGreaterThanOrEqual(last);
      last = best;
    }
    expect(last).toBeGreaterThan(MID + RADIUS * 0.8);
  }, 30_000);

  it('swirls each picture’s film its own way', () => {
    expect(seedOf('gift:cay')).not.toBe(seedOf('gift:gul'));
    expect(seedOf(undefined)).toBe(seedOf(undefined));
  });
});

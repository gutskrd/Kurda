/**
 * The flight as pictures, for a phone that cannot draw it in the round: the engine itself draws the valley once with nobody in
 * it, and the pigeon by itself as it holds its wings, through the same eye (engine/scene/still.ts lays them together).
 */
import { TAU } from '../../web/src/games/flight/engine/paint';
import { newPose, plumageOf, type Pose, type Tones } from '../../web/src/games/flight/engine/pigeon';
import { makeBirds } from '../../web/src/games/flight/engine/scene/bird';
import type { GL } from '../../web/src/games/flight/engine/scene/gl';
import { lightAt, makeAir } from '../../web/src/games/flight/engine/scene/light';
import { lens, place, times, turned, viewOf, type Frame, type Mat4 } from '../../web/src/games/flight/engine/scene/math';
import { type PictureName } from '../../web/src/games/flight/engine/scene/pictures';
import { CHASE, LENS, SURGE, closer, risen } from '../../web/src/games/flight/engine/scene/places';
import { makeScene } from '../../web/src/games/flight/engine/scene/scene';
import { CAST, FLAPS, FOLDED, FOLDING, GLIDING, VALLEY } from '../../web/src/games/flight/engine/scene/still';

const DAY = 0.25;
/** How long the flight has been under way when the valley's picture is taken, in seconds: the old bridge lies ahead. */
const TAKEN = 66;
const matrix = (): Mat4 => new Float32Array(16);

function penOn(canvas: HTMLCanvasElement): GL {
  return canvas.getContext('webgl2', { antialias: true, alpha: false, preserveDrawingBuffer: true })!;
}
const page = (width: number, height: number): HTMLCanvasElement => Object.assign(document.createElement('canvas'), { width, height });

/** The valley as the flight sees it, `sharp` dots to a unit of the page, laid with the other pictures. */
export async function valley(sources: Readonly<Record<PictureName, string>>, sharp: number, seconds = TAKEN): Promise<string> {
  // the way there is flown on a picture too small to take any time
  const canvas = page(5, 8);
  const scene = makeScene(penOn(canvas));
  for (const [name, src] of Object.entries(sources)) {
    const picture = new Image();
    picture.src = src;
    await picture.decode();
    scene.picture(name as PictureName, picture);
  }
  const nobody = { at: [0, 0, 400], pose: newPose(), size: 0.01, tones: plumageOf('grey') } as const;
  const draw = (dt: number): void =>
    scene.draw(dt, { view: 'play', opening: -1, hold: 0.4, lane: 195, reach: 0, birds: [nobody], clouds: [], dash: 0, bound: false, day: DAY, shake: 0, still: false });
  scene.resize(5, 8, CAST.tall, { film: false, rich: 0 });
  for (let t = 0; t < seconds; t += 0.1) draw(0.1);
  canvas.width = VALLEY * sharp * 2;
  canvas.height = CAST.tall * sharp * 2;
  scene.resize(canvas.width, canvas.height, CAST.tall, { film: false, rich: 1 });
  draw(0);
  const out = page(VALLEY * sharp, CAST.tall * sharp);
  const g = out.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(canvas, 0, 0, out.width, out.height);
  return out.toDataURL('image/png');
}

/** A pigeon all of one white, and the same with its marks, or its back, black: beside the first, those show where each lies. The head is black in both. */
const PALE: Tones = { ...plumageOf('grey'), ...Object.fromEntries(['head', 'back', 'rump', 'wing', 'prim', 'tail', 'beak', 'cere', 'ring', 'wingShade', 'second', 'backShade', 'edge', 'primEdge', 'primLine'].map((k) => [k, '#ffffff'])), bars: null, band: null, line: null };
const MARKED: Tones = { ...PALE, bars: ['#000000', 0.9], band: '#000000', prim: '#000000', primEdge: '#000000', primLine: '#000000', second: '#c4c4c4', tail: '#8a8a8a', head: '#000000' };
const BACKED: Tones = { ...PALE, head: '#000000', back: '#000000', rump: '#777777', backShade: '#000000' };

/** The pigeon at each stage of a wing beat, gliding, folding its wings and with them shut: the light on it in red, its marks in green, its back in blue. */
export function cast(): string {
  const more = 2;
  const [w, h] = [CAST.w * CAST.sharp * more, CAST.h * CAST.sharp * more];
  const gl = penOn(page(w, h));
  const birds = makeBirds(gl);
  const air = makeAir(gl);
  const light = lightAt(DAY);
  const flight: Frame = { right: [1, 0, 0], up: [0, 1, 0], back: [0, 0, 1], at: [0, 40, 0] };
  const out = page(CAST.w * CAST.columns * CAST.sharp, CAST.h * CAST.rows * CAST.sharp);
  const g = out.getContext('2d')!;
  g.imageSmoothingQuality = 'high';
  const bird = (room: number, pose: Partial<Pose>, dive: number): void => {
    const o = { ...newPose(), ...pose };
    // the eye looks straight at the pigeon, from as far as it stands while the pigeon waits
    const raised = risen(CHASE.above, dive);
    const at = place(flight, 0, 0, -SURGE * dive * dive);
    const away = Math.hypot(Math.sin(raised) * closer(CHASE.away, dive), Math.cos(raised) * closer(CHASE.away, dive) + SURGE * dive * dive);
    const slope = Math.atan2(Math.sin(raised) * closer(CHASE.away, dive), Math.cos(raised) * closer(CHASE.away, dive) + SURGE * dive * dive);
    const cam = turned({ ...flight, at: place({ ...flight, at }, 0, Math.sin(slope) * away, Math.cos(slope) * away) }, 0, -slope, 0);
    const half = (LENS * CAST.h * CHASE.away) / (CAST.tall * away);
    const lensView = times(lens(half, CAST.w / CAST.h, 0, 0.2, 400, matrix()), viewOf(cam, matrix()), matrix());
    const frame = turned({ ...flight, at }, 0, 0.07 - dive * 0.06, 0);
    const shot = (tones: Tones, ground: number): Uint8Array => {
      gl.viewport(0, 0, w, h);
      gl.clearColor(ground, ground, ground, 1);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      air(light);
      birds.draw(lensView, light, cam.at, [{ frame, size: 1, pose: o, level: 0, fan: 0.3 * (1 - o.fold * 0.45), tones }]);
      const dots = new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, dots);
      return dots;
    };
    const black = shot(PALE, 0);
    const white = shot(PALE, 1);
    const marked = shot(MARKED, 0);
    const backed = shot(BACKED, 0);
    const one = page(w, h);
    const pen = one.getContext('2d')!;
    const image = pen.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const from = ((h - 1 - y) * w + x) * 4;
        const to = (y * w + x) * 4;
        // what is the same before black and before white is the bird, and the rest is air
        const there = 1 - Math.max(0, white[from + 1]! - black[from + 1]!) / 255;
        if (there < 0.02) continue;
        const lit = (black[from]! * 0.3 + black[from + 1]! * 0.55 + black[from + 2]! * 0.15) / there;
        const less = (of: Uint8Array): number => Math.min(255, Math.max(0, (1 - of[from + 1]! / Math.max(1, black[from + 1]!)) * 1.2 * 255));
        image.data[to] = Math.min(255, lit);
        image.data[to + 1] = less(marked);
        image.data[to + 2] = less(backed);
        image.data[to + 3] = there * 255;
      }
    }
    pen.putImageData(image, 0, 0);
    g.drawImage(one, (room % CAST.columns) * CAST.w * CAST.sharp, Math.floor(room / CAST.columns) * CAST.h * CAST.sharp, CAST.w * CAST.sharp, CAST.h * CAST.sharp);
  };
  for (let i = 0; i < FLAPS; i++) bird(i, { phase: (i / FLAPS) * TAU, glide: 0 }, 0);
  bird(GLIDING, { glide: 0.74, phase: 1.3 }, 0);
  bird(FOLDING, { glide: 1, fold: 0.42 }, 0.5);
  bird(FOLDED, { glide: 1, fold: 0.86 }, 1);
  return out.toDataURL('image/png');
}

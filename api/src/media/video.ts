/**
 * What the server does with a video's file: reads what is in it, copies it clean, and takes pictures out of it to be checked.
 * All of it is done by ffmpeg in a process of its own, one file at a time, since the server is small. Nothing is encoded again:
 * the phone recorded it as it is played. The file comes from outside, so it is read as MP4 alone, from the disk alone, within
 * a size, a length and a time.
 */
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** How long one step may take before it is stopped, and the most it may print. */
const STEP_MS = 45_000;
const PRINTED_MAX = 1024 * 1024;
/** A frame's longer side, enough for the check, and the poster's. */
const FRAME_SIDE = 768;
const POSTER_SIDE = 1280;
/** The largest picture that is still read: full HD, upright or lying. */
const PIXELS_MAX = 1920 * 1088;
/** A recording ends a frame or two after its limit. */
const SPARE_MS = 700;

export interface CleanVideo {
  bytes: Buffer;
  ms: number;
  width: number;
  height: number;
}

export type VideoProblem = 'unreadable' | 'too-long' | 'too-large';
export type VideoCheck = ({ ok: true } & CleanVideo) | { ok: false; problem: VideoProblem };

/** The steps a video goes through, so a test can stand in for them. */
export interface VideoTool {
  /** The same pictures and sound without anything else in the file: no place, no phone, no title. It can be played as it loads. */
  clean(raw: Buffer, maxSeconds: number): Promise<VideoCheck>;
  /** Its very first picture, and `count` more spread over its length for the check, all as JPEG. */
  frames(video: Buffer, ms: number, count: number): Promise<{ first: Buffer; checked: Buffer[] }>;
}

/** Where ffmpeg is installed: the image's own packages, and a developer's. */
const PROGRAMS_IN = '/usr/local/bin:/usr/bin:/bin:/opt/homebrew/bin';

/** ffmpeg could not be started, or did not finish: the video may be fine, so whoever asked tries again. */
export class VideoToolError extends Error {}

function run(program: 'ffmpeg' | 'ffprobe', args: readonly string[]): Promise<{ code: number; out: string }> {
  return new Promise((resolve, reject) => {
    // nothing of the server's own environment, which holds its secrets
    const child = spawn(program, args, { stdio: ['ignore', 'pipe', 'ignore'], env: { PATH: PROGRAMS_IN } });
    const printed: Buffer[] = [];
    let size = 0;
    const timer = setTimeout(() => child.kill('SIGKILL'), STEP_MS);
    child.stdout.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > PRINTED_MAX) child.kill('SIGKILL');
      else printed.push(chunk);
    });
    child.on('error', (err) => {
      clearTimeout(timer);
      reject(new VideoToolError(`${program} could not be started: ${err.message}`));
    });
    child.on('close', (code, signal) => {
      clearTimeout(timer);
      if (signal) reject(new VideoToolError(`${program} was stopped (${signal})`));
      else resolve({ code: code ?? 1, out: Buffer.concat(printed).toString('utf8') });
    });
  });
}

let busy = false;
const soon: (() => void)[] = [];
const later: (() => void)[] = [];
/** One at a time in this process, and what somebody waits for before what nobody does. */
async function inTurn<T>(line: (() => void)[], work: () => Promise<T>): Promise<T> {
  if (busy) await new Promise<void>((resolve) => line.push(resolve));
  busy = true;
  try {
    return await work();
  } finally {
    const next = soon.shift() ?? later.shift();
    if (next) next();
    else busy = false;
  }
}

async function inFolder<T>(video: Buffer, work: (file: string, folder: string) => Promise<T>): Promise<T> {
  const folder = await mkdtemp(join(tmpdir(), 'video-'));
  try {
    const file = join(folder, 'in.mp4');
    await writeFile(file, video);
    return await work(file, folder);
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

const READ = ['-v', 'error', '-protocol_whitelist', 'file', '-f', 'mov'] as const;

interface Stream {
  codec_type?: string;
  codec_name?: string;
  width?: number;
  height?: number;
  color_space?: string;
  side_data_list?: { rotation?: number }[];
}

interface Probed {
  ms: number;
  width: number;
  height: number;
  pixels: number;
  /** It says how its colours are written; a player takes those of one that does not for a television's. */
  coloured: boolean;
}

/** What is in a file; null when it is no video a phone plays. */
async function probe(file: string): Promise<Probed | null> {
  const { code, out } = await run('ffprobe', [...READ, '-show_entries', 'format=duration:stream=codec_type,codec_name,width,height,color_space:stream_side_data=rotation', '-of', 'json', file]);
  if (code !== 0) return null;
  const found = JSON.parse(out) as { format?: { duration?: string }; streams?: Stream[] };
  const pictures = (found.streams ?? []).filter((s) => s.codec_type === 'video');
  const sounds = (found.streams ?? []).filter((s) => s.codec_type === 'audio');
  const video = pictures[0];
  const seconds = Number(found.format?.duration);
  if (pictures.length !== 1 || video?.codec_name !== 'h264' || sounds.length > 1 || sounds.some((s) => s.codec_name !== 'aac')) return null;
  if (!video.width || !video.height || !Number.isFinite(seconds) || seconds <= 0) return null;
  const lying = Math.abs(video.side_data_list?.find((d) => d.rotation !== undefined)?.rotation ?? 0) % 180 === 90;
  const [width, height] = lying ? [video.height, video.width] : [video.width, video.height];
  return { ms: Math.round(seconds * 1000), width, height, pixels: width * height, coloured: (video.color_space ?? 'unknown') !== 'unknown' };
}

export const videoTool: VideoTool = {
  clean: (raw, maxSeconds) =>
    inTurn(soon, () =>
      inFolder(raw, async (file, folder): Promise<VideoCheck> => {
        const before = await probe(file);
        if (!before) return { ok: false, problem: 'unreadable' };
        if (before.pixels > PIXELS_MAX) return { ok: false, problem: 'too-large' };
        if (before.ms > maxSeconds * 1000 + SPARE_MS) return { ok: false, problem: 'too-long' };
        const out = join(folder, 'out.mp4');
        const { code } = await run('ffmpeg', [
          ...READ, '-i', file, '-map', '0:v:0', '-map', '0:a:0?', '-c', 'copy', '-map_metadata', '-1', '-map_metadata:s', '-1', '-map_chapters', '-1',
          '-fflags', '+bitexact', '-flags:v', '+bitexact', '-movflags', '+faststart', '-f', 'mp4', '-y', out,
        ]);
        if (code !== 0) return { ok: false, problem: 'unreadable' };
        const after = await probe(out);
        return after ? { ok: true, bytes: await readFile(out), ms: after.ms, width: after.width, height: after.height } : { ok: false, problem: 'unreadable' };
      }),
    ),

  frames: (video, ms, count) =>
    inTurn(later, () =>
      inFolder(video, async (file, folder) => {
        // A picture file writes its colours another way than a video does, so without this they would jump as the video starts.
        const colours = `${(await probe(file))?.coloured ? '' : ':in_color_matrix=bt709'}:out_color_matrix=bt601:out_range=pc`;
        const fit = (side: number): string => `scale='if(gt(iw,ih),min(${side},iw),-2)':'if(gt(iw,ih),-2,min(${side},ih))'${colours}`;
        // every picture is decoded, not only the ones a player can start from, so nothing hides between two of them
        const { code } = await run('ffmpeg', [
          ...READ, '-threads', '1', '-i', file, '-an', '-filter_complex', `[0:v]split[a][b];[a]${fit(POSTER_SIDE)}[first];[b]fps=${count}/${ms / 1000},${fit(FRAME_SIDE)}[some]`,
          '-map', '[first]', '-frames:v', '1', '-q:v', '3', join(folder, 'first.jpg'),
          '-map', '[some]', '-frames:v', String(count), '-q:v', '4', join(folder, 'some-%02d.jpg'),
        ]);
        const made = (await readdir(folder)).filter((name) => name.startsWith('some-')).sort();
        if (code !== 0 || made.length === 0) throw new VideoToolError('no pictures could be taken out of the video');
        return { first: await readFile(join(folder, 'first.jpg')), checked: await Promise.all(made.map((name) => readFile(join(folder, name)))) };
      }),
    ),
};

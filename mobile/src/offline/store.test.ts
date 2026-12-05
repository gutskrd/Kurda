// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('expo-file-system/legacy', () => import('./testing/files'));
import type { OfflineUnit } from '@kurda/shared';
import { fetched, files, resetFiles, served } from './testing/files';
import { keepUnit, loadUnit, readKept, recordingFile, removeAll, removeUnit, resumeUnit } from './store';

const HEAR = 'https://media.test/navê-min.mp3';
const SAY = 'https://media.test/ez-baş-im.m4a';

const pack = (over: Partial<OfflineUnit> = {}): OfflineUnit => ({
  downloadId: 'd1',
  unitId: 'u1',
  courseId: 'c1',
  title: 'Greetings',
  dialect: 'kurmanji',
  lessonLang: 'en',
  downloadedAt: '2026-11-20T10:00:00.000Z',
  bytes: 9000,
  audio: [
    { url: HEAR, bytes: 4000 },
    { url: SAY, bytes: null },
  ],
  lessons: [
    {
      lessonId: 'l1',
      title: 'Hello',
      grammarMd: null,
      exercises: [
        { id: 'e1', type: 'listening', position: 1, audioUrl: HEAR, check: { type: 'listening', accepted: ['Navê min Hamo ye.'] } },
        { id: 'e2', type: 'speaking', position: 2, prompt: 'Say it', modelAudioUrl: SAY, check: { type: 'speaking', reference: 'Ez baş im' } },
      ],
    },
  ],
  ...over,
});

beforeEach(async () => {
  resetFiles();
  localStorage.clear();
  served.set(HEAR, 4000);
  served.set(SAY, 2500);
});

describe('downloads kept on this phone', () => {
  it('saves a unit’s lessons and recordings, listed as whole only once every recording is in, and plays them from the phone', async () => {
    const seen: number[] = [];
    const unit = await keepUnit('me', pack(), (p) => seen.push(p.done));
    expect(unit).toMatchObject({ unitId: 'u1', whole: true, lessons: [{ lessonId: 'l1', title: 'Hello' }] });
    expect(seen.at(-1)).toBe(44_000);
    expect(await readKept()).toMatchObject({ owner: 'me', units: [{ unitId: 'u1', whole: true }] });

    const played = await loadUnit(unit);
    const [hear, say] = played!.lessons[0]!.exercises;
    expect(hear!.audioUrl).toBe(recordingFile('u1', HEAR));
    expect(say!.modelAudioUrl).toBe(recordingFile('u1', SAY));
    expect(hear!.audioUrl!.startsWith('file:///docs/offline/u1/')).toBe(true);
  });

  it('fails a download whose recording arrives at the wrong size, and resumes it later fetching only what is missing', async () => {
    served.set(HEAR, 3999);
    await expect(keepUnit('me', pack())).rejects.toThrow();
    const cut = (await readKept())!.units[0]!;
    expect(cut.whole).toBe(false);
    // the cut file is not kept
    expect(files.has(recordingFile('u1', HEAR))).toBe(false);

    served.set(HEAR, 4000);
    fetched.length = 0;
    const whole = await resumeUnit('me', cut);
    expect(whole?.whole).toBe(true);
    expect(fetched).toEqual([HEAR]);
  });

  it('notices a damaged lessons file by its length', async () => {
    const unit = await keepUnit('me', pack());
    const file = [...files.keys()].find((k) => k.endsWith('lessons.json'))!;
    files.set(file, (files.get(file) as string).slice(0, -10));
    expect(await loadUnit(unit)).toBeNull();
    expect(await resumeUnit('me', unit)).toBeNull();
  });

  it('replaces a unit downloaded again, and removes one or all, files and all', async () => {
    await keepUnit('me', pack());
    await keepUnit('me', pack({ unitId: 'u2', downloadId: 'd2', title: 'Food' }));
    const again = await keepUnit('me', pack({ downloadId: 'd3' }));
    expect(again.downloadId).toBe('d3');
    expect((await readKept())!.units.map((u) => [u.unitId, u.downloadId])).toEqual([
      ['u2', 'd2'],
      ['u1', 'd3'],
    ]);

    await removeUnit('u1');
    expect([...files.keys()].some((k) => k.includes('/offline/u1/'))).toBe(false);
    expect((await readKept())!.units.map((u) => u.unitId)).toEqual(['u2']);

    await removeAll();
    expect(await readKept()).toBeNull();
    expect(files.size).toBe(0);
  });

  it('starts afresh for another account', async () => {
    await keepUnit('me', pack());
    await keepUnit('you', pack({ unitId: 'u2', downloadId: 'd2' }));
    expect(await readKept()).toMatchObject({ owner: 'you', units: [{ unitId: 'u2' }] });
  });
});

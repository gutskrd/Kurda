import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FIRE_STAGES, FIRE_STAGE_DAYS } from '@kurda/shared';
import rawAppJson from '../../app.json';
import { WIDGET_LOCALES, WIDGET_STRINGS, type WidgetLocale, type WidgetStringKey } from './strings';
import {
  NOTHING_OWN,
  WINDOW_KEYS,
  WINDOW_KIND,
  WINDOW_SCENES,
  readWindowDay,
  readWindowOwn,
  windowCount,
  windowLabel,
  windowLink,
  windowView,
  withPicture,
  type WindowDay,
  type WindowOwn,
} from './window';

/*
 * "Hevalo's window" on the home screen: what it shows at each hour of a learner's day, what the app leaves it, and that
 * the iPhone's Swift, which nothing compiles here, keeps to the same rules and finds the same pictures.
 */

const phone = vi.hoisted(() => ({ group: new Map<string, string>(), reloads: [] as string[], dropped: [] as string[] }));
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
vi.mock('expo-secure-store', () => ({}));
vi.mock('./android/task', () => ({ reloadAndroidWidget: async () => undefined, reloadAndroidWindow: async () => undefined }));
vi.mock('./ownPictures', () => ({ dropOwnPictures: async (names: string[]) => void phone.dropped.push(...names) }));
vi.mock('./appGroup', () => ({
  extensionStorage: () => ({
    get: (key: string) => phone.group.get(key) ?? null,
    setString: (key: string, value: string) => void phone.group.set(key, value),
    remove: (key: string) => void phone.group.delete(key),
    reloadWidget: (kind: string) => void phone.reloads.push(kind),
  }),
}));

const { clearWindowDay, leaveWindowDay, leaveWindowLesson, leaveWindowLocale, leaveWindowOwn } = await import('./windowDay');

interface Files {
  readFileSync(path: string, encoding: 'utf8'): string;
  existsSync(path: string): boolean;
}
const FILES = 'node:fs';
const { readFileSync, existsSync } = (await import(/* @vite-ignore */ FILES)) as Files;
const TARGET = new URL('../../targets/letter-widget/', import.meta.url).pathname;
const SWIFT = readFileSync(`${TARGET}WindowWidget.swift`, 'utf8');

const day = (over: Partial<WindowDay> = {}): WindowDay => ({ streak: 12, counts: true, activeOn: '2026-12-26', learnedOn: '2026-12-26', ...over });
const at = (hour: number, date = 27): Date => new Date(2026, 11, date, hour, 20);
/** The key of the line a view says, in English, so a test need not repeat the words. */
const keyOf = (line: string): string | undefined => Object.entries(WIDGET_STRINGS.en).find(([, said]) => said === line)?.[0];

describe('what Hevalo’s window shows', () => {
  it('follows the phone’s clock: the rooster, Hevalo, the tea, the pigeon that cannot sleep', () => {
    expect([6, 12, 18, 23].map((h) => windowView(day(), at(h), 'en').scene)).toEqual(['rooster', 'apple', 'tea', 'awake']);
    expect([6, 12, 18, 23].map((h) => keyOf(windowView(day(), at(h), 'en').line)?.replace(/\.\d$/, ''))).toEqual([
      'window.dawn.open',
      'window.day.open',
      'window.dusk.open',
      'window.night.open',
    ]);
  });

  it('is glad once today’s learning is done, and opens the app rather than another lesson', () => {
    const done = day({ activeOn: '2026-12-27', learnedOn: '2026-12-27', streak: 13 });
    expect([6, 12, 18, 23].map((h) => windowView(done, at(h), 'en').scene)).toEqual(['hen', 'pleased', 'pigeon', 'asleep']);
    expect(windowView(done, at(12), 'en')).toMatchObject({ done: true, count: 13 });
    expect(windowLink(windowView(done, at(12), 'en'))).toBe('hevalo://');
    expect(windowLink(windowView(day(), at(12), 'en'))).toBe('hevalo://app/learn/next');
  });

  it('turns to the open window at midnight, when a new day has nothing learned in it yet', () => {
    const late = day({ activeOn: '2026-12-26', learnedOn: '2026-12-26' });
    expect(windowView(late, new Date(2026, 11, 26, 23, 59), 'en').done).toBe(true);
    expect(windowView(late, new Date(2026, 11, 27, 0, 0), 'en')).toMatchObject({ done: false, count: 12, scene: 'awake' });
  });

  it('says its two lines in turn, day by day', () => {
    const [one, two, three] = [27, 28, 29].map((d) => windowView(day({ activeOn: '2026-12-31' }), at(12, d), 'en').line);
    expect(one).not.toBe(two);
    expect(one).toBe(three);
  });

  it('takes the number down after days away and says nothing of a streak lost', () => {
    const away = windowView(day({ activeOn: '2026-12-20', learnedOn: '2026-12-20' }), at(12), 'en');
    expect(away).toMatchObject({ done: false, count: null });
    expect(keyOf(away.line)).toMatch(/^window\.away\./);
  });

  it('keeps the number while a freeze or a rest day holds the streak', () => {
    expect(windowView(day({ activeOn: '2026-12-26', learnedOn: '2026-12-24' }), at(12), 'en').count).toBe(12);
  });

  it('shows no number to a learner who is shown no day count, but still when today is done', () => {
    const child = day({ counts: false, activeOn: '2026-12-27', learnedOn: '2026-12-27' });
    expect(windowView(child, at(12), 'en')).toMatchObject({ done: true, count: null });
  });

  it('welcomes whoever has not learned yet, or is signed out', () => {
    for (const nobody of [null, day({ streak: 0, activeOn: null, learnedOn: null })]) {
      const view = windowView(nobody, at(12), 'en');
      expect(view).toMatchObject({ done: false, count: null, scene: 'apple' });
      expect(keyOf(view.line)).toBe('window.hello');
    }
  });

  it('writes the number in the language’s digits and tells a screen reader the whole of it', () => {
    expect(windowCount(12, 'ckb').number).toBe('١٢');
    expect(windowCount(12, 'fa').number).toBe('۱۲');
    expect(windowCount(1, 'en')).toEqual({ number: '1', word: 'day' });
    const done = windowView(day({ activeOn: '2026-12-27', learnedOn: '2026-12-27' }), at(12), 'en');
    expect(windowLabel(done, 'en')).toBe(`12 days. Done for today. ${done.line}`);
  });

  it('runs a line right to left in a language written so, even when it opens with Hevalo’s name', () => {
    expect(windowView(day(), at(12), 'ckb').line.startsWith('\u200F')).toBe(true);
    expect(windowView(day(), at(12), 'ku').line.startsWith('\u200F')).toBe(false);
  });

  it('reads nothing into what it cannot read', () => {
    expect(readWindowDay(null)).toBeNull();
    expect(readWindowDay('{')).toBeNull();
    expect(readWindowDay('{"streak":"12"}')).toBeNull();
    expect(readWindowDay(JSON.stringify(day()))).toEqual(day());
  });
});

describe('the window’s words', () => {
  const lines = Object.keys(WIDGET_STRINGS.en).filter((k) => /^window\.(dawn|day|dusk|night|away|hello)\b.*/.test(k) && k !== 'window.day') as WidgetStringKey[];

  it('fit two lines of the smallest widget in every language', () => {
    for (const locale of WIDGET_LOCALES) for (const key of lines) expect(WIDGET_STRINGS[locale][key].length, `${locale} ${key}`).toBeLessThanOrEqual(47);
  });

  it('are each language’s own, and never the same line twice', () => {
    for (const locale of WIDGET_LOCALES as WidgetLocale[]) {
      const said = lines.map((key) => WIDGET_STRINGS[locale][key]);
      expect(new Set(said).size, locale).toBe(said.length);
      if (locale !== 'en') for (const key of lines) expect(WIDGET_STRINGS[locale][key], `${locale} ${key}`).not.toBe(WIDGET_STRINGS.en[key]);
    }
  });
});

describe('a window somebody makes their own', () => {
  const own = (over: Partial<WindowOwn> = {}): WindowOwn => ({ ...NOTHING_OWN, ...over });

  it('says their words instead of Hevalo’s, at every hour and once today is done', () => {
    for (const hour of [7, 12, 18, 23]) {
      const view = windowView(day(), at(hour), 'en', own({ words: 'For my grandmother' }));
      expect(view).toMatchObject({ line: 'For my grandmother', ownWords: true, picture: null, count: 12 });
    }
    expect(windowView(day(), at(12), 'en', own())).toEqual(windowView(day(), at(12), 'en'));
  });

  it('shows their pictures in turn, one a day, with a line that points at nobody in Hevalo’s window', () => {
    const pictures = ['a.jpg', 'b.jpg', 'c.jpg'];
    const seen = [27, 28, 29, 30].map((date) => windowView(day({ activeOn: '2026-12-31', learnedOn: '2026-12-26' }), at(23, date), 'en', own({ pictures })));
    expect(new Set(seen.slice(0, 3).map((v) => v.picture))).toEqual(new Set(pictures));
    expect(seen[3]!.picture).toBe(seen[0]!.picture);
    expect(new Set(seen.map((v) => keyOf(v.line)))).toEqual(new Set(['window.day.open.2']));
  });

  it('shows a picture on the day it is added, wherever the turns are', () => {
    for (const date of [24, 25, 26, 27]) {
      const pictures = withPicture(['a.jpg', 'b.jpg'], 'new.jpg', at(9, date));
      expect(pictures).toHaveLength(3);
      expect(windowView(day(), at(20, date), 'en', own({ pictures })).picture).toBe('new.jpg');
    }
  });

  it('reads nothing into what it cannot read', () => {
    for (const left of [null, '', '{', '[]', '7', '{"words":3,"pictures":"a"}', '{"words":"  ","pictures":[1,null]}']) expect(readWindowOwn(left), String(left)).toEqual(NOTHING_OWN);
    expect(readWindowOwn('{"words":" Dayê ","pictures":["a.jpg",2]}')).toEqual({ words: 'Dayê', pictures: ['a.jpg'] });
  });

  it('is left for the widget with one reload, its dropped pictures deleted, and is gone after a sign-out', async () => {
    await clearWindowDay();
    phone.reloads = [];
    phone.dropped = [];
    await leaveWindowOwn({ words: 'Dayê', pictures: ['a.jpg', 'b.jpg'] });
    await leaveWindowOwn({ words: 'Dayê', pictures: ['a.jpg', 'b.jpg'] });
    expect(readWindowOwn(phone.group.get(WINDOW_KEYS.own) ?? null)).toEqual({ words: 'Dayê', pictures: ['a.jpg', 'b.jpg'] });
    expect(phone.reloads).toEqual([WINDOW_KIND]);
    await leaveWindowOwn({ words: null, pictures: ['b.jpg'] });
    expect(phone.dropped).toEqual(['a.jpg']);
    await clearWindowDay();
    expect(phone.dropped).toEqual(['a.jpg', 'b.jpg']);
    expect(readWindowOwn(phone.group.get(WINDOW_KEYS.own) ?? null)).toEqual(NOTHING_OWN);
  });
});

describe('what the app leaves the window', () => {
  beforeEach(async () => {
    await clearWindowDay();
    phone.group.clear();
    phone.reloads = [];
  });

  it('is the day as Home hears it, with one reload, and none when nothing changed', async () => {
    await leaveWindowDay(day());
    await leaveWindowDay(day());
    expect(readWindowDay(phone.group.get(WINDOW_KEYS.day) ?? null)).toEqual(day());
    expect(phone.reloads).toEqual([WINDOW_KIND]);
  });

  it('is today at once when a lesson is finished, and shows no number to somebody who was shown none', async () => {
    await leaveWindowDay(day({ counts: false }));
    await leaveWindowLesson({ current: 13, lastActiveOn: '2026-12-27' });
    expect(readWindowDay(phone.group.get(WINDOW_KEYS.day) ?? null)).toEqual({ streak: 13, counts: false, activeOn: '2026-12-27', learnedOn: '2026-12-27' });
    expect(phone.reloads).toHaveLength(2);
  });

  it('is gone after a sign-out, and the language stays', async () => {
    await leaveWindowLocale('ku');
    await leaveWindowDay(day());
    await clearWindowDay();
    expect(phone.group.has(WINDOW_KEYS.day)).toBe(false);
    expect(phone.group.get(WINDOW_KEYS.locale)).toBe('ku');
  });
});

describe('the iPhone’s window', () => {
  it('is the kind the app reloads, reads what the app leaves, and is offered beside the letter widget', () => {
    expect(SWIFT).toContain(`let kind = "${WINDOW_KIND}"`);
    for (const key of Object.values(WINDOW_KEYS)) expect(SWIFT).toContain(`forKey: "${key}"`);
    for (const field of ['streak: Int', 'counts: Bool', 'activeOn: String?', 'learnedOn: String?', 'words: String?', 'pictures: [String]']) expect(SWIFT).toContain(`let ${field}`);
    expect(readFileSync(`${TARGET}LetterWidget.swift`, 'utf8')).toMatch(/WindowWidget\(\)\s+LetterWidget\(\)/);
  });

  it('has the same scene at each sky and the same fire at each length of streak', () => {
    const table = (state: 'open' | 'done'): string =>
      `static let ${state}Scenes = [${Object.entries(WINDOW_SCENES)
        .map(([sky, scenes]) => `"${sky}": "${scenes[state]}"`)
        .join(', ')}]`;
    expect(SWIFT).toContain(table('open'));
    expect(SWIFT).toContain(table('done'));
    for (const stage of FIRE_STAGES.slice(2)) expect(SWIFT).toContain(`case ${FIRE_STAGE_DAYS[stage]}...: return "fire-${stage}"`);
    expect(SWIFT).toContain('default: return "fire-spark"');
  });

  it('finds every picture in its catalogue, where Android’s widget finds the same ones', () => {
    const android = ['android/windowPictures.android', 'windowFires'].map((name) => readFileSync(new URL(`./${name}.ts`, import.meta.url).pathname, 'utf8')).join();
    const names = ['window-boards', ...Object.values(WINDOW_SCENES).flatMap((s) => [`window-${s.open}`, `window-${s.done}`]), ...FIRE_STAGES.slice(1).map((s) => `fire-${s}`)];
    for (const name of names) {
      const file = `${name}.${name.startsWith('fire') ? 'png' : 'jpg'}`;
      const set = `Window.xcassets/${name}.imageset`;
      expect(existsSync(`${TARGET}${set}/${file}`), file).toBe(true);
      expect(readFileSync(`${TARGET}${set}/Contents.json`, 'utf8')).toContain(`"filename": "${file}"`);
      expect(android).toContain(`targets/letter-widget/${set}/${file}'`);
    }
    // the flame on the Lock Screen, in whatever colour the phone gives it
    for (const name of ['fire-mark', 'fire-line']) {
      expect(readFileSync(`${TARGET}Window.xcassets/${name}.imageset/Contents.json`, 'utf8')).toContain('"template-rendering-intent": "template"');
      expect(existsSync(`${TARGET}Window.xcassets/${name}.imageset/${name}.png`)).toBe(true);
      expect(SWIFT).toContain(name);
    }
  });
});

describe('Android’s build', () => {
  it('offers the window under the name the app updates, named in its own words', () => {
    const plugins = (rawAppJson as unknown as { expo: { plugins: Array<string | [string, { widgets?: Array<Record<string, unknown>> }]> } }).expo.plugins;
    const entry = plugins.find((p) => Array.isArray(p) && p[0] === 'react-native-android-widget') as [string, { widgets: Array<Record<string, unknown>> }];
    const widget = entry[1].widgets.find((w) => w.name === WINDOW_KIND);
    expect(widget).toMatchObject({ label: '@string/window_widget_name', description: '@string/window_widget_description', updatePeriodMillis: 30 * 60 * 1000 });
    expect(existsSync(new URL(`../../${String(widget?.previewImage)}`, import.meta.url).pathname)).toBe(true);
  });
});

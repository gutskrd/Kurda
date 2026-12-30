import { describe, expect, it } from 'vitest';
import { APP_LOCALES, GAME_NAMES, STORY_LEVELS, WIN_LEAGUES, levelHintKey, levelNameKey, winLeagueName } from '@kurda/shared';
import { LOCALES, LOCALE_LABEL, TRANSLATIONS } from './translations.js';

describe('translation catalogs', () => {
  const enKeys = Object.keys(TRANSLATIONS.en).sort();

  it('every locale has exactly the English key set (no gaps, no extras)', () => {
    for (const locale of LOCALES) {
      expect(Object.keys(TRANSLATIONS[locale]).sort(), `locale ${locale}`).toEqual(enKeys);
    }
  });

  it('no locale leaves a string blank', () => {
    for (const locale of LOCALES) {
      for (const [key, value] of Object.entries(TRANSLATIONS[locale])) {
        expect(value.trim().length, `${locale}.${key}`).toBeGreaterThan(0);
      }
    }
  });

  /**
   * The dictionary is mostly from Wîkîferheng under CC BY-SA 4.0, which requires naming the source and the
   * licence. The sentence carries both as placeholders so each language keeps its word order; a translation
   * dropping one would silently breach the licence in that language.
   */
  it('keeps the source and the licence in the attribution, in every language', () => {
    for (const locale of LOCALES) {
      const sentence = TRANSLATIONS[locale]['dictionary.source'];
      expect(sentence, locale).toContain('{source}');
      expect(sentence, locale).toContain('{licence}');
    }
  });

  it('isolates Hevalo+ in the right-to-left languages, so its plus stays after the name', () => {
    for (const locale of ['ar', 'ckb', 'fa'] as const) {
      const loose = Object.entries(TRANSLATIONS[locale]).filter(([, value]) => /(?<!\u2068)Hevalo\+/.test(value));
      expect(loose.map(([key]) => key), locale).toEqual([]);
    }
  });

  it('keeps how much of how much in the order numbers are read in the right-to-left languages', () => {
    for (const locale of ['ar', 'ckb', 'fa'] as const) {
      const loose = Object.entries(TRANSLATIONS[locale]).filter(([, value]) => /\{\w+\} \/ \{/.test(value));
      expect(loose.map(([key]) => key), locale).toEqual([]);
    }
  });

  it('keeps a range before XP lowest first in Soranî, whose digits would turn round beside Latin letters', () => {
    const loose = Object.entries(TRANSLATIONS.ckb).filter(([, value]) => /\{\w+\}–\{\w+\} XP/.test(value));
    expect(loose.map(([key]) => key)).toEqual([]);
  });

  it('isolates a Kurdish line in Arabic and Persian, so its closing mark stays at its end', () => {
    for (const locale of ['ar', 'fa'] as const) {
      const loose = Object.entries(TRANSLATIONS[locale]).filter(([, value]) => /^[^\u0600-\u06ff\u2068]*[a-zêîûçş}][?!.]$/i.test(value));
      expect(loose.map(([key]) => key), locale).toEqual([]);
    }
  });

  /** The numbers put into a line are in the language's own digits, so one written into it must be too; a name keeps its own. */
  it('writes figures in the digits their language uses', () => {
    for (const locale of ['ckb', 'fa'] as const) {
      const latin = Object.entries(TRANSLATIONS[locale]).filter(([, value]) => /[0-9]/.test(value.replace(/\{\w+\}|Option\+\d|SM-\d|TT2020|License \d\.\d/g, '')));
      expect(latin.map(([key]) => key), locale).toEqual([]);
    }
  });

  it('has a display label for every locale', () => {
    for (const locale of LOCALES) expect(LOCALE_LABEL[locale]).toBeTruthy();
  });

  /** The phone and the website share one list of languages; this asserts the phone does not keep a second. */
  it('speaks every language the shared list declares, in its own native name', () => {
    expect([...LOCALES].sort()).toEqual(APP_LOCALES.map((l) => l.code).sort());
    expect(LOCALES).toContain('es');
    for (const { code, nativeName } of APP_LOCALES) expect(LOCALE_LABEL[code]).toBe(nativeName);
  });

  /** A shared win is named by the preview's own words (shared win-words.ts), which must be the names the app shows. */
  it('names the leagues as a shared win’s preview does', () => {
    for (const locale of LOCALES) for (const tier of WIN_LEAGUES) expect(winLeagueName(tier, locale), `${locale} ${tier}`).toBe(TRANSLATIONS[locale][`leagues.tier.${tier}`]);
  });

  it('names the one currency the same in the league, the shop and the gift sheet, and keeps the garden’s gems out of them', () => {
    for (const locale of LOCALES) {
      const c = TRANSLATIONS[locale];
      for (const key of ['shop.earnMoreZer', 'gift.picker.balance', 'leagues.zer'] as const) {
        expect(c[key], `${locale} ${key}`).toContain('Zêr');
      }
      // The garden's gems are earned by learning and never bought, sold or given, so where money and gifts are they are never named.
      for (const [key, text] of Object.entries(c)) {
        if (/^(shop|checkout|plus|gift|vault|rankings|leagues)\./.test(key)) {
          expect(text, `${locale} ${key}`).not.toMatch(/gewher|گەوهەر|\bgems\b|edelstein|\bgemas\b|mücevher|جوهرة|gemmes|edelstenen/i);
        }
      }
    }
  });

  /**
   * A level is always shown by its plain name (`levelNameKey`), five distinct names each with a line on what
   * reading at it is like, never the bare CEFR letter.
   */
  it('names the five levels plainly, each differently, and never by a CEFR letter', () => {
    for (const locale of LOCALES) {
      const names = STORY_LEVELS.map((l) => TRANSLATIONS[locale][levelNameKey(l)]);
      const hints = STORY_LEVELS.map((l) => TRANSLATIONS[locale][levelHintKey(l)]);
      expect(new Set(names).size, locale).toBe(5);
      expect(new Set(hints).size, locale).toBe(5);
      for (const text of [...names, ...hints]) expect(text, locale).not.toMatch(/\b[ABC][12]\b/);
    }
    expect(STORY_LEVELS.map((l) => TRANSLATIONS.en[levelNameKey(l)])).toEqual(['Starter', 'Beginner', 'Intermediate', 'Confident', 'Advanced']);
    expect(STORY_LEVELS.map((l) => TRANSLATIONS.ku[levelNameKey(l)])).toEqual(['Destpêk', 'Bingehîn', 'Navîn', 'Jêhatî', 'Pêşketî']);
  });

  /** An account is "tomar" in Kurmancî, so a recording there is "tomarkirin" and never a bare "tomar". */
  it('calls an account tomar in Kurmancî and keeps the word for nothing else', () => {
    const ku = TRANSLATIONS.ku;
    expect(ku['settings.group.account']).toBe('Tomar');
    for (const text of Object.values(ku)) expect(text).not.toMatch(/hesab/i);
    for (const key of ['lesson.listen.failed', 'recorder.remove', 'games.hear.play', 'error.code.audioTooLong'] as const) {
      expect(ku[key], key).toMatch(/tomarkirin/i);
    }
  });
});

/**
 * A game has one name, in Kurmancî (shared games/names.ts): "Peyvok" and "Xapînok" are never translated. Every
 * language shows the name with its meaning beside it; the Soranî interface names the games in its own variety.
 */
describe('the games’ names', () => {
  const NAME_KEY = {
    'wordle-battle': 'games.battle.name',
    rhyme: 'games.rhyme.name',
    'rhyme-match': 'games.rhymeMatch.name',
    race: 'games.race.name',
    'memory-thief': 'games.memory.name',
    detective: 'games.detective.name',
    'last-letter': 'games.lastLetter.name',
    impostor: 'games.impostor.name',
    'who-am-i': 'games.whoAmI.name',
    quiz: 'games.quiz.name',
  } as const;
  const MEANING_KEYS = ['games.battle', 'games.rhyme', 'games.rhymeMatch', 'games.race', 'games.memory', 'games.detective', 'games.lastLetter', 'games.impostor', 'games.whoAmI', 'games.quiz'] as const;

  it('are Kurmancî in every language but Soranî, which has its own', () => {
    for (const locale of LOCALES) {
      for (const [game, key] of Object.entries(NAME_KEY) as Array<[keyof typeof NAME_KEY, (typeof NAME_KEY)[keyof typeof NAME_KEY]]>) {
        if (locale === 'ckb') expect(TRANSLATIONS[locale][key], `${locale} ${key}`).not.toBe(GAME_NAMES[game]);
        else expect(TRANSLATIONS[locale][key].replace(/[\u2068\u2069]/g, ''), `${locale} ${key}`).toBe(GAME_NAMES[game]);
      }
    }
  });

  it('come with what they mean in the reader’s language, which only a Kurdish interface has no need of', () => {
    for (const locale of LOCALES) {
      for (const stem of MEANING_KEYS) {
        const [name, meaning] = [TRANSLATIONS[locale][`${stem}.name`], TRANSLATIONS[locale][`${stem}.meaning`]];
        if (locale === 'ku' || locale === 'ckb') expect(meaning, `${locale} ${stem}`).toBe(name);
        else expect(meaning, `${locale} ${stem}`).not.toBe(name);
      }
    }
  });

  it('never say that a game is Kurdish: every game here is', () => {
    const kurdish = /kurd|koerd|kürt|كرد|کورد/i;
    for (const locale of LOCALES) {
      for (const key of [...Object.values(NAME_KEY), 'games.wordle.name', 'games.sentence.name', 'games.hear.name', ...MEANING_KEYS.map((stem) => `${stem}.meaning` as const)] as const) {
        expect(TRANSLATIONS[locale][key], `${locale} ${key}`).not.toMatch(kurdish);
      }
    }
  });
});

/*
 * The text around the phone's own permission questions (notifications, microphone). Allowing is the system
 * prompt's choice: an app screen saying "Allow" before it is read at review as steering the answer, and a
 * post-refusal line telling people to allow is the same pressure again. So the app says where things stand, where
 * to change them and what else can be done, in every language, and describes only what the server actually sends.
 */
describe('the words round the phone’s own questions', () => {
  /** "Allow", in the stem each language's own prompt and the app's older lines used. */
  const ALLOW: Record<(typeof LOCALES)[number], RegExp> = {
    en: /allow/i,
    ku: /destûr/i,
    ckb: /ڕێگە/,
    de: /erlaub/i,
    es: /perm[ií]t|permiso/i,
    tr: /izin/i,
    ar: /سماح|اسمح|يسمح/,
    fa: /اجازه|مجاز/,
    fr: /autoris/i,
    nl: /toesta|toegesta|\bsta\b[^.]*\btoe\b/i,
    sv: /tillåt/i,
  };
  const BEFORE = ['lesson.reminder.title', 'lesson.reminder.body', 'lesson.reminder.note'] as const;
  const AFTER = [
    'lesson.speak.micOff',
    'recorder.micNeeded',
    'recorder.micHelp',
    'practice.hub.micOff',
    'learn.reminders.line',
    'notifications.device.notAsked',
    'notifications.device.off',
    'notifications.device.openSettings',
    'postCamera.off',
  ] as const;

  it('never say "allow", before the question or after a refusal, in any language', () => {
    for (const locale of LOCALES) {
      for (const key of [...BEFORE, ...AFTER]) expect(TRANSLATIONS[locale][key], `${locale} ${key}`).not.toMatch(ALLOW[locale]);
    }
  });

  /*
   * What is pushed to a phone (api notifications/streak-reminder-service.ts, letters/service.ts,
   * badges/service.ts): a streak reminder, a letter, a badge. Messages, gifts and game invites go only to the
   * in-app list, so the pre-prompt screen may not name them.
   */
  it('say what Hevalo sends before the phone asks, and nothing the server does not push', () => {
    const body = TRANSLATIONS.en['lesson.reminder.body'];
    for (const sent of [/reminder/i, /streak/i, /letter/i, /badge/i]) expect(body).toMatch(sent);
    expect(body).not.toMatch(/message|gift|invit|story|offer|news/i);
    // No reward for saying yes, and no pointing at the question's buttons.
    for (const key of BEFORE) expect(TRANSLATIONS.en[key], key).not.toMatch(/tap|press|choose|free|bonus|xp|gem|unlock|don’t miss|never miss/i);
  });

  it('say, before the phone asks, that it can be changed in Settings, by the name Settings has in each language', () => {
    for (const locale of LOCALES) {
      // The stem, since Kurmancî and Turkish put an ending on the word.
      const settings = TRANSLATIONS[locale]['settings.title'].slice(0, 6);
      expect(TRANSLATIONS[locale]['lesson.reminder.note'], locale).toContain(settings);
    }
  });

  it('say after a refused microphone that it is off for Hevalo, where it is turned on, and what can be done instead', () => {
    const off = 'The microphone is off for Hevalo.';
    expect(TRANSLATIONS.en['lesson.speak.micOff']).toBe(`${off} You can turn it on in your device settings, or skip this one.`);
    expect(TRANSLATIONS.en['recorder.micHelp']).toBe(`${off} You can turn it on in your phone’s settings, or write a comment instead.`);
    for (const locale of LOCALES) {
      for (const key of ['lesson.speak.micOff', 'recorder.micHelp', 'practice.hub.micOff'] as const) {
        expect(TRANSLATIONS[locale][key], `${locale} ${key}`).toContain('Hevalo');
      }
    }
  });
});

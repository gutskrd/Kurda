import { describe, it, expect, afterEach, vi } from 'vitest';
import { cleanup, render, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { APP_LOCALES, GAME_NAMES, KURDISH_MONTHS, STORY_LEVELS, WIN_LEAGUES, levelHintKey, levelNameKey, offeredLocales, winLeagueName, winWords, type AppLocale } from '@kurda/shared';
import { MONTH_KEY } from '../auth/BirthMonthFields';
import { I18nProvider, translator, useI18n, useT } from './I18nProvider';
import { preloadCatalogue } from './catalogues';
import { LanguagePicker } from './LanguagePicker';
import { en } from './en';
import { ku } from './ku';
import { ckb } from './ckb';
import { nl } from './nl';
import { de } from './de';
import { es } from './es';
import { fa } from './fa';
import { fr } from './fr';
import { tr } from './tr';
import { ar } from './ar';

afterEach(() => {
  localStorage.clear();
  document.documentElement.lang = '';
  document.documentElement.dir = '';
  vi.restoreAllMocks();
});

const CATALOGUES = { ku, ckb, nl, de, es, fr, tr, ar, fa };

function Probe(): React.JSX.Element {
  const { locale, setLocale } = useI18n();
  const t = useT();
  return (
    <>
      <span data-testid="civak">{t('nav.home')}</span>
      <span data-testid="games">{t('nav.games')}</span>
      <span data-testid="vars">{t('language.savedTo', { language: 'Kurdî' })}</span>
      <LanguagePicker value={locale} onChange={setLocale} />
    </>
  );
}

const show = (): void => {
  render(
    <I18nProvider>
      <Probe />
    </I18nProvider>,
  );
};

/** Leaf primitives and an error boundary above the provider must be able to read messages without it. */
describe('reading a message without a provider', () => {
  function Bare(): React.JSX.Element {
    const t = useT();
    return <span data-testid="bare">{t('common.retry')} · {t('language.savedTo', { language: 'X' })}</span>;
  }

  it('falls back to English rather than throwing', () => {
    render(<Bare />);
    expect(screen.getByTestId('bare')).toHaveTextContent('Try again · Hevalo is now in X.');
  });

  it('still refuses useI18n, which cannot mean anything without one', () => {
    function NeedsContext(): React.JSX.Element {
      useI18n();
      return <span />;
    }
    // React logs the thrown error; the assertion is that it throws at all
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<NeedsContext />)).toThrow(/I18nProvider/);
    quiet.mockRestore();
  });
});

describe('a number inside a message', () => {
  it('is written in the reader’s own digits, ungrouped, while a code stays as typed', () => {
    const soranî = translator({ 'x.count': '{n} لە {total}', 'x.code': '{code}' } as never, 'ckb');
    expect(soranî('x.count' as never, { n: 3, total: 12 })).toBe('٣ لە ١٢');
    expect(soranî('x.code' as never, { code: '1234' })).toBe('1234');
    expect(translator({ 'x.year': 'Since {year}' } as never, 'en')('x.year' as never, { year: 2026 })).toBe('Since 2026');
  });

  it('keeps its plus in front in the right-to-left languages', () => {
    expect(translator(fa, 'fa')('garden.harvested', { count: 16 })).toBe('\u200E+۱۶ گوهر');
    expect(translator(fa, 'fa')('quests.potion')).toBe('\u200E+۱ معجون');
    expect(translator(ar, 'ar')('quests.potion')).toBe('\u200E+1 جرعة');
    expect(translator(en, 'en')('quests.potion')).toMatch(/^\+1 /);
  });
});

describe('the catalogues', () => {
  /** English defines the key set, so a key found only in another catalogue is a typo that is never shown. */
  it('use no key English does not have', () => {
    const known = new Set(Object.keys(en));
    for (const [code, catalogue] of Object.entries(CATALOGUES)) {
      for (const key of Object.keys(catalogue)) {
        expect(known.has(key), `${code} has "${key}", which English does not`).toBe(true);
      }
    }
  });

  it('translate every key, in every language', () => {
    const keys = Object.keys(en);
    for (const [code, catalogue] of Object.entries(CATALOGUES)) {
      const missing = keys.filter((k) => !(k in catalogue));
      expect(missing, `${code} is missing ${missing.length} of ${keys.length}`).toEqual([]);
    }
  });

  /** A plus between a Latin name and Arabic script would fall before the name, so Hevalo+ is set apart. */
  it('isolate Hevalo+ in the right-to-left languages', () => {
    for (const code of ['ar', 'ckb', 'fa'] as const) {
      const loose = Object.entries(CATALOGUES[code]).filter(([, value]) => /(?<!\u2068)Hevalo\+/.test(String(value)));
      expect(loose.map(([key]) => key), code).toEqual([]);
    }
  });

  /** The numbers put into a line are in the language's own digits, so one written into it must be too; a name keeps its own. */
  it('write figures in the digits their language uses', () => {
    for (const code of ['ckb', 'fa'] as const) {
      const latin = Object.entries(CATALOGUES[code]).filter(([, value]) => /[0-9]/.test(String(value).replace(/\{\w+\}|Option\+\d|SM-\d|License \d\.\d/g, '')));
      expect(latin.map(([key]) => key), code).toEqual([]);
    }
  });

  /** Placeholders must match the English string, or a literal `{language}` shows up in the sentence. */
  it('keep the placeholders the English string uses', () => {
    const holes = (s: string): string[] => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!).sort();
    for (const [code, catalogue] of Object.entries(CATALOGUES)) {
      for (const [key, value] of Object.entries(catalogue)) {
        expect(holes(value as string), `${code} "${key}"`).toEqual(holes(en[key as keyof typeof en]));
      }
    }
  });

  /** Kurdish wordings that are easy to get wrong: a bare noun where a negation is needed, and two words for one thing. */
  describe('Kurdish', () => {
    it('says nobody, not a person', () => {
      // "Kes" and "کەس" on their own are "a person" — in a list that also offers
      // "Her kes" (anyone), reading one as the other inverts what the setting does
      expect(ku['settings.visibility.nobody']).toBe('Tu kes');
      expect(ckb['settings.visibility.nobody']).toBe('هیچ کەس');
      expect(ku['settings.visibility.everyone']).toContain('Her kes');
    });

    it('turns a section off to hide it, not on', () => {
      // this said "veke" — turn it ON — for the sentence that explains how to
      // hide a section, which is the opposite of what the switch does
      expect(ku['edit.sections.help']).toContain('bigire');
      expect(ku['edit.sections.help']).not.toContain('Beşekê veke');
    });

    it('uses one word per thing', () => {
      // each of these had two words for one idea, in screens a reader sees together
      const kuText = Object.values(ku).join(String.fromCharCode(10));
      for (const [wrong, why] of [
        ['ajimêr', 'account is tomar everywhere else'],
        ['hesab', 'account is tomar everywhere else, a Kurdish word'],
        ['Hesab', 'account is tomar everywhere else, a Kurdish word'],
        ['hevqafiye', 'rhyme is serwa everywhere else'],
        ['pesinand', 'like is ecibandin everywhere else'],
        ['Negirêdayî', 'offline is derhêl, the pair of serhêl'],
        ['şirove', 'the spelling is şîrove'],
      ] as const) {
        expect(kuText.includes(wrong), `ku still has "${wrong}" — ${why}`).toBe(false);
      }
    });
  });
  /** Zêr keeps one name on the boards, the purse and the gift picker; gems belong to the garden and never stand in for it. */
  it('name Zêr alike on the leaderboards, the purse and the gift picker', () => {
    for (const [code, catalogue] of Object.entries({ en, ...CATALOGUES })) {
      expect(catalogue['rankings.board.zer'], code).toBe('Zêr');
      for (const key of ['nav.yourPurse', 'gift.picker.balance', 'leagues.result.zer'] as const) {
        expect(catalogue[key], `${code} ${key}`).toContain('Zêr');
      }
    }
  });

  /**
   * Levels have five distinct plain names (`levelNameKey`), each with a description and never a bare CEFR letter; the
   * phone's catalogue uses the same names.
   */
  it('name the five levels plainly, each differently, and never by a CEFR letter', () => {
    for (const [code, catalogue] of Object.entries({ en, ...CATALOGUES })) {
      const names = STORY_LEVELS.map((l) => catalogue[levelNameKey(l)] ?? '');
      const hints = STORY_LEVELS.map((l) => catalogue[levelHintKey(l)] ?? '');
      expect(new Set(names).size, code).toBe(5);
      expect(new Set(hints).size, code).toBe(5);
      for (const text of [...names, ...hints]) expect(text, code).not.toMatch(/\b[ABC][12]\b/);
    }
    expect(STORY_LEVELS.map((l) => en[levelNameKey(l)])).toEqual(['Starter', 'Beginner', 'Intermediate', 'Confident', 'Advanced']);
    expect(STORY_LEVELS.map((l) => ku[levelNameKey(l)])).toEqual(['Destpêk', 'Bingehîn', 'Navîn', 'Jêhatî', 'Pêşketî']);
  });

  it('offer a native name for every language on the list', () => {
    for (const l of APP_LOCALES) {
      expect(l.nativeName.length, l.code).toBeGreaterThan(0);
      expect(CATALOGUES[l.code as keyof typeof CATALOGUES] ?? en, l.code).toBeDefined();
    }
  });
});

describe('choosing a language', () => {
  it('starts in English when nothing says otherwise', () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('en-GB');
    show();
    expect(screen.getByTestId('games')).toHaveTextContent('Games');
  });

  /** `de-AT` and `de-CH` are German as far as an interface is concerned. */
  it('takes the browser up on a language it speaks, region and all', async () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('de-AT');
    // what main.tsx does before it renders: fetch the one language in play
    await preloadCatalogue();
    show();
    expect(screen.getByTestId('games')).toHaveTextContent('Spiele');
  });

  it('ignores a browser language it does not have', () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('ja-JP');
    show();
    expect(screen.getByTestId('games')).toHaveTextContent('Games');
  });

  it('changes everything at once, and remembers', async () => {
    show();
    await userEvent.selectOptions(screen.getByRole('combobox'), 'ku');

    expect(screen.getByTestId('games')).toHaveTextContent('Lîstik');
    expect(screen.getByTestId('vars')).toHaveTextContent('Hevalo niha bi Kurdî dipeyive.');
    expect(localStorage.getItem('hevalo_locale')).toBe('ku');
  });

  it('picks up what this device chose last', async () => {
    localStorage.setItem('hevalo_locale', 'tr');
    await preloadCatalogue();
    show();
    expect(screen.getByTestId('games')).toHaveTextContent('Oyunlar');
  });

  it('ignores a stored value that is not a language it has', () => {
    localStorage.setItem('hevalo_locale', 'klingon');
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('en');
    show();
    expect(screen.getByTestId('games')).toHaveTextContent('Games');
  });

  /** `lang` picks the screen reader voice and `dir` the script direction. */
  it('tells the document what it is showing', async () => {
    show();
    await userEvent.selectOptions(screen.getByRole('combobox'), 'ar');
    expect(document.documentElement.lang).toBe('ar');
    expect(document.documentElement.dir).toBe('rtl');

    await userEvent.selectOptions(screen.getByRole('combobox'), 'fr');
    expect(document.documentElement.lang).toBe('fr');
    expect(document.documentElement.dir).toBe('ltr');
  });

  /** The static `index.html` description follows the language, while the title stays the app’s name. */
  it('translates the description and leaves the name alone', async () => {
    const meta = document.createElement('meta');
    meta.setAttribute('name', 'description');
    document.head.appendChild(meta);

    show();
    expect(document.title).toBe('Hevalo');

    await userEvent.selectOptions(screen.getByRole('combobox'), 'de');
    expect(document.title).toBe('Hevalo');
    expect(meta.getAttribute('content')).toContain('Lerne Kurdisch');

    meta.remove();
  });

  /** A private window throws on the first read; that is not a reason to fail. */
  it('still works where storage is unavailable', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('es');

    await preloadCatalogue();
    show();
    expect(screen.getByTestId('games')).toHaveTextContent('Juegos');
    await act(async () => {
      await userEvent.selectOptions(screen.getByRole('combobox'), 'nl');
    });
    // it applies for this session even though it cannot be remembered
    expect(screen.getByTestId('games')).toHaveTextContent('Spellen');
  });

  /** Kurmancî (Latin script) and Soranî (Arabic script) are both offered, together at the top, each named by variety. */
  it('offers both Kurdish varieties, together, at the top', () => {
    show();
    const options = screen.getAllByRole('option') as HTMLOptionElement[];

    expect(options[0]!.value).toBe('ku');
    expect(options[1]!.value).toBe('ckb');
    expect(options[0]).toHaveTextContent('Kurmancî');
    expect(options[1]).toHaveTextContent('سۆرانی');
  });

  it('runs Soranî right to left and Kurmancî left to right', async () => {
    show();
    await userEvent.selectOptions(screen.getByRole('combobox'), 'ckb');
    expect(document.documentElement.lang).toBe('ckb');
    expect(document.documentElement.dir).toBe('rtl');

    await userEvent.selectOptions(screen.getByRole('combobox'), 'ku');
    expect(document.documentElement.lang).toBe('ku');
    expect(document.documentElement.dir).toBe('ltr');
  });

  /** They are two languages here, not one with a switch: different words. */
  it('gives the two varieties their own words', async () => {
    show();
    await userEvent.selectOptions(screen.getByRole('combobox'), 'ku');
    expect(screen.getByTestId('games')).toHaveTextContent('Lîstik');

    await userEvent.selectOptions(screen.getByRole('combobox'), 'ckb');
    expect(screen.getByTestId('games')).toHaveTextContent('یاری');
  });

  it('names each language in its own language, and says so to a screen reader', () => {
    show();
    const options = screen.getAllByRole('option') as HTMLOptionElement[];
    const dutch = options.find((o) => o.value === 'nl')!;
    expect(dutch).toHaveTextContent('Nederlands');
    expect(dutch.lang).toBe('nl');
    expect(options.find((o) => o.value === 'ar')).toHaveTextContent('العربية');
  });

  it('leaves a language still being read by a native speaker to its own link', async () => {
    show();
    expect((screen.getAllByRole('option') as HTMLOptionElement[]).map((o) => o.value)).toEqual(offeredLocales().map((l) => l.code));
    cleanup();

    window.history.replaceState(null, '', '/?lang=fa');
    // the module keeps what a link asked for, so this visit gets a copy of its own
    vi.resetModules();
    const { linkedLocale, resolveLocale, LOCALE_STORAGE_KEY } = await import('./catalogues');
    expect(resolveLocale()).toBe('fa');
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('fa');
    window.history.replaceState(null, '', '/');
    expect(linkedLocale(), 'the rest of the visit stays in it').toBe('fa');
  });
});

/**
 * Games keep their Kurmancî names (shared games/names.ts) with a meaning beside them in every language; the Soranî
 * interface names them in its own variety.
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
  const all = { en, ...CATALOGUES };

  it('are Kurmancî in every language but Soranî, which has its own', () => {
    for (const [locale, catalogue] of Object.entries(all)) {
      for (const [game, key] of Object.entries(NAME_KEY) as Array<[keyof typeof NAME_KEY, (typeof NAME_KEY)[keyof typeof NAME_KEY]]>) {
        if (locale === 'ckb') expect(catalogue[key], `${locale} ${key}`).not.toBe(GAME_NAMES[game]);
        else expect(catalogue[key], `${locale} ${key}`).toBe(GAME_NAMES[game]);
      }
    }
    for (const locale of ['en', 'ku', 'de', 'es', 'fr', 'nl', 'tr'] as const) expect(all[locale]['games.wordle.name']).toBe(GAME_NAMES.peyvok);
  });

  it('come with what they mean in the reader’s language, which only a Kurdish interface has no need of', () => {
    for (const [locale, catalogue] of Object.entries(all)) {
      for (const stem of MEANING_KEYS) {
        const [name, meaning] = [catalogue[`${stem}.name`], catalogue[`${stem}.meaning`]];
        if (locale === 'ku' || locale === 'ckb') expect(meaning, `${locale} ${stem}`).toBe(name);
        else expect(meaning, `${locale} ${stem}`).not.toBe(name);
      }
    }
  });

  it('never say that a game is Kurdish: every game here is', () => {
    const kurdish = /kurd|koerd|kürt|كرد|کورد/i;
    for (const [locale, catalogue] of Object.entries(all)) {
      for (const key of [...Object.values(NAME_KEY), 'games.wordle.name', 'games.sentence.name', 'games.hear.name', ...MEANING_KEYS.map((stem) => `${stem}.meaning` as const)] as const) {
        expect(catalogue[key], `${locale} ${key}`).not.toMatch(kurdish);
      }
    }
  });
});

/** A win's card is written outside the catalogues (shared win-words.ts), as the edge script cannot carry them; it must still name things as they do. */
describe('the words on a shared win’s card', () => {
  const all = { en, ...CATALOGUES };

  it('name each league as the reader’s catalogue does', () => {
    for (const [locale, catalogue] of Object.entries(all) as Array<[AppLocale, typeof ku]>) {
      for (const tier of WIN_LEAGUES) expect(winLeagueName(tier, locale), `${locale} ${tier}`).toBe(catalogue[`leagues.tier.${tier}`] ?? en[`leagues.tier.${tier}`]);
    }
  });

  it('name the word game as the reader’s catalogue does', () => {
    for (const [locale, catalogue] of Object.entries(all) as Array<[AppLocale, typeof ku]>) {
      expect(winWords({ kind: 'peyvok', result: null }, locale).title, locale).toContain(catalogue['games.wordle.name']!);
      expect(winWords({ kind: 'peyvok', result: { tries: 4, of: 6, practice: false } }, locale).title, locale).toContain(catalogue['games.wordle.name']!);
    }
  });
});

describe('the birth month question', () => {
  it('names the months as Kurdish dates do everywhere else', () => {
    for (const locale of ['ku', 'ckb'] as const) expect(MONTH_KEY.map((key) => CATALOGUES[locale][key]), locale).toEqual(KURDISH_MONTHS[locale]);
  });
});

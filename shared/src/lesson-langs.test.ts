import { describe, expect, it } from 'vitest';
import {
  LESSON_LANGS,
  isLessonLang,
  lessonLangDir,
  lessonLangFromTags,
  lessonLangName,
  offeredLessonLangs,
  meaningKey,
  meaningLooseKey,
  resolveLessonLang,
} from './lesson-langs.js';
import { LOCALES_IN_REVIEW } from './locales.js';

describe('resolveLessonLang', () => {
  it('takes the learner’s own choice first', () => {
    expect(resolveLessonLang('de', 'fr')).toBe('de');
    expect(resolveLessonLang('ckb', 'ku')).toBe('ckb');
    expect(resolveLessonLang('en', 'tr')).toBe('en');
  });

  it('falls back to the app’s language when lessons come in it', () => {
    expect(resolveLessonLang(null, 'nl')).toBe('nl');
    expect(resolveLessonLang(undefined, 'ar')).toBe('ar');
    expect(resolveLessonLang(null, 'ckb')).toBe('ckb');
    expect(resolveLessonLang(null, 'en')).toBe('en');
  });

  it('has none yet for a Kurmancî app with no choice made, so the learner is asked', () => {
    expect(resolveLessonLang(null, 'ku')).toBeNull();
    expect(resolveLessonLang(undefined, undefined)).toBeNull();
  });

  it('ignores a stored value that is not a lesson language', () => {
    expect(resolveLessonLang('ku', 'de')).toBe('de');
    expect(resolveLessonLang('xx', 'ku')).toBeNull();
  });
});

describe('the lesson languages', () => {
  it('are English and those the course is translated into, never Kurmancî', () => {
    expect([...LESSON_LANGS].sort()).toEqual(['ar', 'ckb', 'de', 'en', 'es', 'fa', 'fr', 'nl', 'sv', 'tr']);
    expect(isLessonLang('ku')).toBe(false);
  });

  it('are each named in their own language and set in their own direction', () => {
    expect(lessonLangName('de')).toBe('Deutsch');
    expect(lessonLangName('ar')).toBe('العربية');
    expect(lessonLangDir('ar')).toBe('rtl');
    expect(lessonLangDir('ckb')).toBe('rtl');
    expect(lessonLangDir('tr')).toBe('ltr');
  });

  it('start a chooser on the first device language lessons come in', () => {
    expect(lessonLangFromTags(['de-AT', 'en-GB'])).toBe('de');
    expect(lessonLangFromTags(['ku-TR', 'tr-TR'])).toBe('tr');
    expect(lessonLangFromTags(['ckb-IQ'])).toBe('ckb');
    expect(lessonLangFromTags(['ja-JP', null])).toBe('en');
    expect(lessonLangFromTags([])).toBe('en');
  });

  it('are offered once their texts are checked, and to whoever already uses one', () => {
    expect(offeredLessonLangs()).toEqual(LESSON_LANGS.filter((lang) => !(LOCALES_IN_REVIEW as readonly string[]).includes(lang)));
    for (const lang of LOCALES_IN_REVIEW) if (isLessonLang(lang)) expect(offeredLessonLangs('en', lang)).toContain(lang);
  });
});

describe('meaningKey', () => {
  const same = (lang: Parameters<typeof meaningKey>[0], a: string, b: string): boolean => meaningKey(lang, a) === meaningKey(lang, b);
  const slip = (lang: Parameters<typeof meaningKey>[0], a: string, b: string): boolean => !same(lang, a, b) && meaningLooseKey(lang, a) === meaningLooseKey(lang, b);

  it('folds Turkish case with the dotted and dotless i kept apart', () => {
    expect(meaningKey('tr', 'IŞIK')).toBe('ışık');
    expect(meaningKey('tr', 'İstanbul')).toBe('istanbul');
    expect(same('tr', 'KIZ', 'kız')).toBe(true);
    expect(same('tr', 'kiz', 'kız')).toBe(false);
    // a missing dot or cedilla is a slip, forgiven with a nudge
    expect(slip('tr', 'kiz', 'kız')).toBe(true);
    expect(slip('tr', 'cay', 'çay')).toBe(true);
    // the circumflex is optional
    expect(same('tr', 'kar', 'kâr')).toBe(true);
  });

  it('ignores punctuation and spacing, Arabic and Spanish marks and French quotes included', () => {
    expect(same('es', '¡Hola!', 'hola')).toBe(true);
    expect(same('es', '¿Qué es esto?', 'que es esto')).toBe(true);
    expect(same('fr', '« Bonjour »  ,  Hevalo !', 'bonjour hevalo')).toBe(true);
    expect(same('ar', 'ما هذا؟', 'ما هذا')).toBe(true);
    expect(same('ar', 'نعم، شكرا', 'نعم شكرا')).toBe(true);
    expect(same('de', '„Guten Morgen“', 'guten morgen')).toBe(true);
  });

  it('reads German ß as ss and an umlaut as its spelled-out vowel', () => {
    expect(same('de', 'die Straße', 'Strasse')).toBe(true);
    expect(same('de', 'Äpfel', 'Aepfel')).toBe(true);
    expect(same('de', 'schön', 'schoen')).toBe(true);
    expect(slip('de', 'Apfel', 'Äpfel')).toBe(true);
  });

  it('makes French and Spanish accents optional, keeping ñ and the Swedish å ä ö letters of their own', () => {
    expect(same('fr', 'Où est l’école ?', 'Ou est l ecole')).toBe(true);
    expect(same('fr', 'déjà', 'deja')).toBe(true);
    expect(same('es', 'Él está aquí', 'El esta aqui')).toBe(true);
    expect(same('es', 'año', 'ano')).toBe(false);
    expect(slip('es', 'ano', 'año')).toBe(true);
    expect(same('sv', 'Jag har en idé', 'jag har en ide')).toBe(true);
    expect(same('sv', 'få', 'fa')).toBe(false);
    expect(slip('sv', 'fagel', 'fågel')).toBe(true);
  });

  it('leaves out a leading article, as English leaves out its own', () => {
    expect(same('de', 'Der Apfel', 'Apfel')).toBe(true);
    expect(same('de', 'eine Katze', 'Katze')).toBe(true);
    expect(same('nl', 'het huis', 'huis')).toBe(true);
    expect(same('nl', 'een appel', 'appel')).toBe(true);
    expect(same('fr', 'l’eau', 'eau')).toBe(true);
    expect(same('fr', 'Les pommes', 'pommes')).toBe(true);
    expect(same('fr', 'une pomme', 'pomme')).toBe(true);
    expect(same('es', 'Las manzanas', 'manzanas')).toBe(true);
    expect(same('es', 'un perro', 'perro')).toBe(true);
    expect(same('sv', 'Ett äpple', 'äpple')).toBe(true);
    // only a leading one, and never the whole answer
    expect(same('de', 'Ich esse den Apfel', 'Ich esse Apfel')).toBe(false);
    expect(meaningKey('de', 'die')).toBe('die');
  });

  it('reads Arabic without its short vowels and tatweel, with alef, yeh and ta marbuta in one form', () => {
    expect(same('ar', 'مَدْرَسَةٌ', 'مدرسة')).toBe(true);
    expect(same('ar', 'كتـــاب', 'كتاب')).toBe(true);
    expect(same('ar', 'أنا', 'انا')).toBe(true);
    expect(same('ar', 'إلى', 'الي')).toBe(true);
    expect(same('ar', 'آسف', 'اسف')).toBe(true);
    expect(same('ar', 'مدرسة', 'مدرسه')).toBe(true);
    expect(same('ar', '٣ تفاحات', '3 تفاحات')).toBe(true);
  });

  it('forgives a longer Arabic word’s accusative alef as a slip, and only that', () => {
    expect(slip('ar', 'هيفالو يشرب حليب', 'هيفالو يشرب حليبا')).toBe(true);
    expect(slip('ar', 'أنا', 'أن')).toBe(false);
    expect(same('ar', 'حليب', 'حليبا')).toBe(false);
  });

  it('reads Soranî with other keyboards’ yeh and kaf as its own, without the non-joiner, and keeps ە apart from ه', () => {
    expect(same('ckb', 'كوردي', 'کوردی')).toBe(true);
    expect(same('ckb', 'چاى', 'چای')).toBe(true);
    expect(same('ckb', 'دە\u200Cچم', 'دەچم')).toBe(true);
    expect(same('ckb', 'سێوه', 'سێوە')).toBe(false);
    expect(same('ckb', 'نامە', 'نامە')).toBe(true);
  });

  it('reads Persian with half-spaces, spaces and other keyboards’ letters as one spelling', () => {
    const key = (text: string): string => meaningKey('fa', text);
    for (const typed of ['می خورم', 'میخورم', 'مي‌خورم']) expect(key(typed), typed).toBe(key('می‌خورم'));
    for (const typed of ['کتاب ها', 'کتابها', 'كتاب‌ها']) expect(key(typed), typed).toBe(key('کتاب‌ها'));
    expect(key('خانه‌ی')).toBe(key('خانهٔ'));
    expect(key('یک سیب')).toBe(key('سیب'));
    expect(key('۱۲')).toBe(key('12'));
    // a letter that sounds the same is a slip, not another word
    expect(key('سابون')).not.toBe(key('صابون'));
    expect(meaningLooseKey('fa', 'سابون')).toBe(meaningLooseKey('fa', 'صابون'));
    expect(meaningLooseKey('fa', 'شیر')).not.toBe(meaningLooseKey('fa', 'سیر'));
  });

  it('keeps different words different', () => {
    expect(same('de', 'Ich trinke Tee', 'Ich trinke Wasser')).toBe(false);
    expect(same('fr', 'je bois', 'bois je')).toBe(false);
    expect(meaningKey('de', '  ')).toBe('');
  });
});

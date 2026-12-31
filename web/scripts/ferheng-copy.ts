/**
 * The dictionary's chrome in its two published languages. The words are Kurdish always; the bar, footer and labels
 * belong to the reader. Two sets, not nine, because each is about 3,360 files against a 20,000-file limit: Kurmancî for
 * a reader who chose it, English for everyone else, as emails do (`api/src/email/templates.ts`).
 *
 * The sets are sibling paths, `/ferheng/` and `/dictionary/`, not `/ferheng/en/`: everything under `/ferheng/` is a
 * letter or range named from the corpus, where `ku` or `en` could collide, and existing `/ferheng/` URLs stay put.
 */

import type { AppLocale } from '@kurda/shared';

export const FERHENG_LOCALES = ['ku', 'en'] as const;
export type FerhengLocale = (typeof FERHENG_LOCALES)[number];

export interface Copy {
  /** The single path segment these pages live under. */
  base: string;
  /** What `<html lang>` says; the words themselves are marked Kurdish inline. */
  htmlLang: string;
  nav: {
    home: string;
    dictionary: string;
    games: string;
    rankings: string;
    login: string;
    register: string;
    menu: string;
  };
  footer: {
    tagline: string;
    learn: string;
    lessons: string;
    /** The link to "How Hevalo teaches", in the app footer's words. */
    teach: string;
    community: string;
    join: string;
    app: string;
    ios: string;
    android: string;
    /** The CC BY-SA sentence, with {wiki} and {licence} as the two link slots. */
    licence: string;
    /** The imprint beside the copyright line, with {zagrosian} where the company's wordmark stands. */
    byZagrosian: string;
  };
  /** The three alphabets, in listing order. */
  alphabets: { hawar: string; sorani: string; other: string };
  index: {
    eyebrow: string;
    headline: string;
    lead: string;
    selected: string;
    about: string;
    aboutBody: string;
    /** The way from the letter index to the app's alphabet, where each letter's sound is explained. */
    alphabet: string;
    description: (total: string) => string;
  };
  /** The search box on every page. */
  search: {
    label: string;
    placeholder: (words: string) => string;
    more: string;
    none: string;
    /** Before a letter, linking to its page: "Every word under S". */
    letter: string;
  };
  letter: {
    title: (letter: string) => string;
    description: (words: string, letter: string) => string;
    count: (words: string, total: string) => string;
  };
  words: {
    count: (n: number) => string;
    all: (letter: string) => string;
    description: (n: number, first: string, last: string) => string;
  };
  notFound: { title: string; heading: string; body: string; action: string; here: string; description: string };
  /** The corpus's Kurmancî part-of-speech labels in this language; unlisted ones fall through as the source wrote them. */
  pos: Record<string, string>;
  /** The labelled rows under an entry that are ours rather than the corpus's. */
  rows: { sorani: string; arabic: string; synonyms: string };
  /** What the breadcrumb calls the dictionary's root. */
  root: string;
  /** The `· Ferhenga kurdî` tail every page title carries. */
  titleSuffix: string;
}

const KU: Copy = {
  base: 'ferheng',
  htmlLang: 'ku',
  nav: {
    home: 'Mal',
    dictionary: 'Ferheng',
    games: 'Lîstik',
    rankings: 'Rêzbendî',
    login: 'Têkeve',
    register: 'Dest pê bike',
    menu: 'Menû',
  },
  footer: {
    tagline: 'Fêrî kurdî bibe — ders, çîrok, helbest û lîstik.',
    learn: 'Fêrbûn',
    lessons: 'Ders',
    teach: 'Hevalo çawa hîn dike',
    community: 'Civak',
    join: 'Tevlî Hevalo bibe',
    app: 'Sepan',
    ios: 'iOS (di rê de)',
    android: 'Android (di rê de)',
    licence: 'Peyv ji {wiki}, bi lîsansa {licence}.',
    byZagrosian: 'Berhemeke {zagrosian}',
  },
  alphabets: { hawar: 'Alfabeya Hawarê', sorani: 'Alfabeya Soranî', other: 'Tîpên din' },
  index: {
    eyebrow: 'Ferhenga kurdî',
    headline: 'Hemû peyvên<br>kurmancî, li vir.',
    lead: 'Wate, beramberên soranî û erebî, hevwate. Belaş, bê tomar.',
    selected: 'Peyvên hilbijartî',
    about: 'Derbarê',
    aboutBody:
      'Ev ferheng ji Wîkîferhenga kurdî tê, û her peyv li vir wekî rûpeleke statîk tê weşandin — ji ber vê yekê ew her û her belaş e, çiqas kes jî wê bixwîne.',
    alphabet: 'Tîp ji te re nû ne? Bibîne her yek çawa tê gotin',
    description: (total) => `${total} peyvên kurdî bi wateyên wan. Belaş û bê tomar.`,
  },
  search: {
    label: 'Di ferhengê de bigere',
    placeholder: (n) => `Di nav ${n} peyvan de bigere`,
    more: 'Binivîse da ku kêmtir bibin',
    none: 'Tu peyv wiha dest pê nake. Rastnivîseke din biceribîne.',
    letter: 'Hemû peyvên tîpa',
  },
  letter: {
    title: (letter) => `Peyvên kurdî bi tîpa ${letter}`,
    description: (words, letter) => `${words} peyvên kurdî ku bi ${letter} dest pê dikin, bi wateyên wan.`,
    count: (words, total) => `${words} peyv ji ${total}`,
  },
  words: {
    count: (n) => `${n} peyv`,
    all: (letter) => `Hemû ${letter}`,
    description: (n, first, last) =>
      `${n} peyvên kurdî ji ${first} heta ${last}, bi wateyên wan — belaş û bê tomar.`,
  },
  notFound: {
    title: 'Ev rûpel nehat dîtin',
    heading: 'Ev rûpel nehat dîtin.',
    body: 'Dibe ku ev navnîşan kevn be: gava ferheng ji nû ve tê barkirin, peyv ji rûpelekê diçin rûpeleke din. Tîp her tim li cihê xwe dimînin.',
    action: 'Here ferhengê',
    here: 'Nehat dîtin',
    description: 'Ev navnîşan di ferhengê de nîne.',
  },
  // The source already writes them in Kurmancî.
  pos: {},
  rows: { sorani: 'Soranî', arabic: 'Erebî', synonyms: 'Hevmane' },
  root: 'Ferheng',
  titleSuffix: 'Ferhenga kurdî',
};

const EN: Copy = {
  base: 'dictionary',
  htmlLang: 'en',
  nav: {
    home: 'Home',
    dictionary: 'Dictionary',
    games: 'Games',
    rankings: 'Rankings',
    login: 'Log in',
    register: 'Get started',
    menu: 'Menu',
  },
  footer: {
    tagline: 'Learn Kurdish — lessons, stories, poems and play.',
    learn: 'Learn',
    lessons: 'Lessons',
    teach: 'How Hevalo teaches',
    community: 'Community',
    join: 'Join Hevalo',
    app: 'App',
    ios: 'iOS (coming soon)',
    android: 'Android (coming soon)',
    licence: 'Words from {wiki}, licensed {licence}.',
    byZagrosian: 'A product of {zagrosian}',
  },
  alphabets: { hawar: 'Hawar alphabet', sorani: 'Sorani alphabet', other: 'Other letters' },
  index: {
    eyebrow: 'Kurdish dictionary',
    headline: 'Every Kurmancî<br>word, in one place.',
    lead: 'Meanings, Soranî and Arabic forms, synonyms. Free, no account.',
    selected: 'Selected words',
    about: 'About',
    aboutBody:
      'This dictionary comes from the Kurdish Wiktionary, and every word here is published as a static page — which is why it stays free however many people read it.',
    alphabet: 'New to the letters? See how each one sounds',
    description: (total) => `${total} Kurdish words and what they mean. Free, no account needed.`,
  },
  search: {
    label: 'Search the dictionary',
    placeholder: (n) => `Search ${n} words`,
    more: 'Keep typing to narrow it down',
    none: 'No word starts like that. Try another spelling.',
    letter: 'Every word under',
  },
  letter: {
    title: (letter) => `Kurdish words beginning with ${letter}`,
    description: (words, letter) => `${words} Kurdish words beginning with ${letter}, and what they mean.`,
    count: (words, total) => `${words} words of ${total}`,
  },
  words: {
    count: (n) => `${n} words`,
    all: (letter) => `All ${letter}`,
    description: (n, first, last) =>
      `${n} Kurdish words from ${first} to ${last}, and what they mean — free and without an account.`,
  },
  notFound: {
    title: 'This page was not found',
    heading: 'This page was not found.',
    body: 'The address may be an old one: when the dictionary is re-imported, words move from one page to another. The letters never move.',
    action: 'Go to the dictionary',
    here: 'Not found',
    description: 'This address is not in the dictionary.',
  },
  /* Every label the corpus used across a 44,000-row sample; the two "Formeke" ones alone are 55% of it. */
  pos: {
    'Navdêr': 'Noun',
    'Formeke navdêrê': 'Noun form',
    'Lêker': 'Verb',
    'Formeke lêkerê': 'Verb form',
    'Rengdêr': 'Adjective',
    'Formeke rengdêrê': 'Adjective form',
    'Hoker': 'Adverb',
    'Cînav': 'Pronoun',
    'Daçek': 'Adposition',
    'Bazinedaçek': 'Circumposition',
    'Girêdek': 'Conjunction',
    'Baneşan': 'Interjection',
    'Hejmar': 'Numeral',
    'Pêşgir': 'Prefix',
    'Paşgir': 'Suffix',
    'Serenav': 'Proper noun',
    'Formeke serenavê': 'Proper-noun form',
    'Biwêj': 'Idiom',
    'Gotineke pêşiyan': 'Proverb',
    'Hevok': 'Sentence',
    'Kurtenav': 'Abbreviation',
    'Tîp': 'Letter',
    'Pirtik': 'Particle',
    'Sembol': 'Symbol',
    'Mane': 'Meaning',
  },
  rows: { sorani: 'Sorani', arabic: 'Arabic', synonyms: 'Synonyms' },
  root: 'Dictionary',
  titleSuffix: 'Kurdish dictionary',
};

export const COPY: Record<FerhengLocale, Copy> = { ku: KU, en: EN };

/** Which published set a reader gets: Kurmancî for Kurmancî readers, English for the rest. */
export function ferhengLocaleFor(locale: string | null | undefined): FerhengLocale {
  return locale === 'ku' ? 'ku' : 'en';
}

/**
 * The pages' own words in every app language: Kurmancî and English are published as files, and the others are
 * what chrome.js swaps in, so the page around the words is the reader's. Definitions stay as the corpus has them. The
 * published two are read from their copies, so files and swap cannot disagree; spellings follow the app's catalogues.
 */
export type PageText = Pick<Copy, 'alphabets' | 'index' | 'search' | 'letter' | 'words' | 'notFound' | 'pos' | 'rows' | 'root' | 'titleSuffix'> & {
  /** The CC BY-SA sentence, with {wiki} and {licence} as the two link slots. */
  licence: string;
};

function pageTextOf(c: Copy): PageText {
  const { alphabets, index, search, letter, words, notFound, pos, rows, root, titleSuffix } = c;
  return { alphabets, index, search, letter, words, notFound, pos, rows, root, titleSuffix, licence: c.footer.licence };
}

const DE: PageText = {
  alphabets: { hawar: 'Hawar-Alphabet', sorani: 'Sorani-Alphabet', other: 'Weitere Buchstaben' },
  index: {
    eyebrow: 'Kurdisches Wörterbuch',
    headline: 'Jedes Wort auf Kurmandschi,<br>an einem Ort.',
    lead: 'Bedeutungen, Sorani- und arabische Formen, Synonyme. Kostenlos, ohne Konto.',
    selected: 'Ausgewählte Wörter',
    about: 'Über das Wörterbuch',
    aboutBody:
      'Dieses Wörterbuch stammt aus dem kurdischen Wiktionary, und jedes Wort hier ist als statische Seite veröffentlicht — deshalb bleibt es kostenlos, ganz gleich, wie viele Menschen es lesen.',
    alphabet: 'Neu bei den Buchstaben? So klingt jeder einzelne',
    description: (total) => `${total} kurdische Wörter und ihre Bedeutungen. Kostenlos und ohne Konto.`,
  },
  search: {
    label: 'Wörterbuch durchsuchen',
    placeholder: (n) => `${n} Wörter durchsuchen`,
    more: 'Weiterschreiben, um einzugrenzen',
    none: 'Kein Wort beginnt so. Versuch eine andere Schreibweise.',
    letter: 'Alle Wörter unter',
  },
  letter: {
    title: (letter) => `Kurdische Wörter, die mit ${letter} beginnen`,
    description: (words, letter) => `${words} kurdische Wörter, die mit ${letter} beginnen, und ihre Bedeutungen.`,
    count: (words, total) => `${words} von ${total} Wörtern`,
  },
  words: {
    count: (n) => `${n} Wörter`,
    all: (letter) => `Alle mit ${letter}`,
    description: (n, first, last) => `${n} kurdische Wörter von ${first} bis ${last} und ihre Bedeutungen — kostenlos und ohne Konto.`,
  },
  notFound: {
    title: 'Diese Seite wurde nicht gefunden',
    heading: 'Diese Seite wurde nicht gefunden.',
    body: 'Vielleicht ist die Adresse veraltet: Wenn das Wörterbuch neu eingelesen wird, wandern Wörter von einer Seite auf eine andere. Die Buchstaben bleiben immer, wo sie sind.',
    action: 'Zum Wörterbuch',
    here: 'Nicht gefunden',
    description: 'Diese Adresse gibt es im Wörterbuch nicht.',
  },
  pos: {
    'Navdêr': 'Substantiv',
    'Formeke navdêrê': 'Substantivform',
    'Lêker': 'Verb',
    'Formeke lêkerê': 'Verbform',
    'Rengdêr': 'Adjektiv',
    'Formeke rengdêrê': 'Adjektivform',
    'Hoker': 'Adverb',
    'Cînav': 'Pronomen',
    'Daçek': 'Adposition',
    'Bazinedaçek': 'Zirkumposition',
    'Girêdek': 'Konjunktion',
    'Baneşan': 'Interjektion',
    'Hejmar': 'Numerale',
    'Pêşgir': 'Präfix',
    'Paşgir': 'Suffix',
    'Serenav': 'Eigenname',
    'Formeke serenavê': 'Eigennamenform',
    'Biwêj': 'Redewendung',
    'Gotineke pêşiyan': 'Sprichwort',
    'Hevok': 'Satz',
    'Kurtenav': 'Abkürzung',
    'Tîp': 'Buchstabe',
    'Pirtik': 'Partikel',
    'Sembol': 'Symbol',
    'Mane': 'Bedeutung',
  },
  rows: { sorani: 'Sorani', arabic: 'Arabisch', synonyms: 'Synonyme' },
  root: 'Wörterbuch',
  titleSuffix: 'Kurdisches Wörterbuch',
  licence: 'Wörter aus {wiki}, lizenziert unter {licence}.',
};

const NL: PageText = {
  alphabets: { hawar: 'Hawar-alfabet', sorani: 'Sorani-alfabet', other: 'Overige letters' },
  index: {
    eyebrow: 'Koerdisch woordenboek',
    headline: 'Elk Kurmanci-woord<br>op één plek.',
    lead: 'Betekenissen, Sorani- en Arabische vormen, synoniemen. Gratis, zonder account.',
    selected: 'Uitgelichte woorden',
    about: 'Over het woordenboek',
    aboutBody:
      'Dit woordenboek komt uit het Koerdische Wiktionary, en elk woord staat hier als statische pagina — daarom blijft het gratis, hoeveel mensen het ook lezen.',
    alphabet: 'Nieuw met de letters? Zo klinkt elke letter',
    description: (total) => `${total} Koerdische woorden en hun betekenis. Gratis en zonder account.`,
  },
  search: {
    label: 'Zoek in het woordenboek',
    placeholder: (n) => `Zoek in ${n} woorden`,
    more: 'Typ verder om te verfijnen',
    none: 'Geen woord begint zo. Probeer een andere spelling.',
    letter: 'Alle woorden onder',
  },
  letter: {
    title: (letter) => `Koerdische woorden die beginnen met ${letter}`,
    description: (words, letter) => `${words} Koerdische woorden die beginnen met ${letter}, en hun betekenis.`,
    count: (words, total) => `${words} van ${total} woorden`,
  },
  words: {
    count: (n) => `${n} woorden`,
    all: (letter) => `Alles met ${letter}`,
    description: (n, first, last) => `${n} Koerdische woorden van ${first} tot ${last}, en hun betekenis — gratis en zonder account.`,
  },
  notFound: {
    title: 'Deze pagina is niet gevonden',
    heading: 'Deze pagina is niet gevonden.',
    body: 'Misschien is het adres verouderd: als het woordenboek opnieuw wordt ingelezen, verhuizen woorden naar een andere pagina. De letters blijven altijd op hun plek.',
    action: 'Naar het woordenboek',
    here: 'Niet gevonden',
    description: 'Dit adres staat niet in het woordenboek.',
  },
  pos: {
    'Navdêr': 'Zelfstandig naamwoord',
    'Formeke navdêrê': 'Vorm van een zelfstandig naamwoord',
    'Lêker': 'Werkwoord',
    'Formeke lêkerê': 'Werkwoordsvorm',
    'Rengdêr': 'Bijvoeglijk naamwoord',
    'Formeke rengdêrê': 'Vorm van een bijvoeglijk naamwoord',
    'Hoker': 'Bijwoord',
    'Cînav': 'Voornaamwoord',
    'Daçek': 'Adpositie',
    'Bazinedaçek': 'Circumpositie',
    'Girêdek': 'Voegwoord',
    'Baneşan': 'Tussenwerpsel',
    'Hejmar': 'Telwoord',
    'Pêşgir': 'Voorvoegsel',
    'Paşgir': 'Achtervoegsel',
    'Serenav': 'Eigennaam',
    'Formeke serenavê': 'Vorm van een eigennaam',
    'Biwêj': 'Uitdrukking',
    'Gotineke pêşiyan': 'Spreekwoord',
    'Hevok': 'Zin',
    'Kurtenav': 'Afkorting',
    'Tîp': 'Letter',
    'Pirtik': 'Partikel',
    'Sembol': 'Symbool',
    'Mane': 'Betekenis',
  },
  rows: { sorani: 'Sorani', arabic: 'Arabisch', synonyms: 'Synoniemen' },
  root: 'Woordenboek',
  titleSuffix: 'Koerdisch woordenboek',
  licence: 'Woorden uit {wiki}, onder licentie {licence}.',
};

const ES: PageText = {
  alphabets: { hawar: 'Alfabeto hawar', sorani: 'Alfabeto sorani', other: 'Otras letras' },
  index: {
    eyebrow: 'Diccionario kurdo',
    headline: 'Cada palabra en kurmanji,<br>en un solo lugar.',
    lead: 'Significados, formas en sorani y árabe, sinónimos. Gratis y sin cuenta.',
    selected: 'Palabras destacadas',
    about: 'Sobre el diccionario',
    aboutBody:
      'Este diccionario procede del Wikcionario kurdo, y cada palabra se publica aquí como una página estática; por eso sigue siendo gratis, la lea quien la lea.',
    alphabet: '¿Nuevo con las letras? Mira cómo suena cada una',
    description: (total) => `${total} palabras kurdas y su significado. Gratis y sin cuenta.`,
  },
  search: {
    label: 'Buscar en el diccionario',
    placeholder: (n) => `Buscar entre ${n} palabras`,
    more: 'Sigue escribiendo para afinar',
    none: 'Ninguna palabra empieza así. Prueba otra grafía.',
    letter: 'Todas las palabras con',
  },
  letter: {
    title: (letter) => `Palabras kurdas que empiezan por ${letter}`,
    description: (words, letter) => `${words} palabras kurdas que empiezan por ${letter}, y su significado.`,
    count: (words, total) => `${words} de ${total} palabras`,
  },
  words: {
    count: (n) => `${n} palabras`,
    all: (letter) => `Todas con ${letter}`,
    description: (n, first, last) => `${n} palabras kurdas de ${first} a ${last}, y su significado — gratis y sin cuenta.`,
  },
  notFound: {
    title: 'No se ha encontrado esta página',
    heading: 'No se ha encontrado esta página.',
    body: 'Puede que la dirección sea antigua: cuando el diccionario se vuelve a importar, las palabras pasan de una página a otra. Las letras nunca cambian de sitio.',
    action: 'Ir al diccionario',
    here: 'No encontrada',
    description: 'Esta dirección no está en el diccionario.',
  },
  pos: {
    'Navdêr': 'Sustantivo',
    'Formeke navdêrê': 'Forma de sustantivo',
    'Lêker': 'Verbo',
    'Formeke lêkerê': 'Forma verbal',
    'Rengdêr': 'Adjetivo',
    'Formeke rengdêrê': 'Forma de adjetivo',
    'Hoker': 'Adverbio',
    'Cînav': 'Pronombre',
    'Daçek': 'Adposición',
    'Bazinedaçek': 'Circumposición',
    'Girêdek': 'Conjunción',
    'Baneşan': 'Interjección',
    'Hejmar': 'Numeral',
    'Pêşgir': 'Prefijo',
    'Paşgir': 'Sufijo',
    'Serenav': 'Nombre propio',
    'Formeke serenavê': 'Forma de nombre propio',
    'Biwêj': 'Locución',
    'Gotineke pêşiyan': 'Refrán',
    'Hevok': 'Oración',
    'Kurtenav': 'Abreviatura',
    'Tîp': 'Letra',
    'Pirtik': 'Partícula',
    'Sembol': 'Símbolo',
    'Mane': 'Significado',
  },
  rows: { sorani: 'Sorani', arabic: 'Árabe', synonyms: 'Sinónimos' },
  root: 'Diccionario',
  titleSuffix: 'Diccionario kurdo',
  licence: 'Palabras de {wiki}, con licencia {licence}.',
};

const FR: PageText = {
  alphabets: { hawar: 'Alphabet hawar', sorani: 'Alphabet sorani', other: 'Autres lettres' },
  index: {
    eyebrow: 'Dictionnaire kurde',
    headline: 'Chaque mot kurmandji,<br>au même endroit.',
    lead: 'Sens, formes sorani et arabes, synonymes. Gratuit, sans compte.',
    selected: 'Mots choisis',
    about: 'À propos du dictionnaire',
    aboutBody:
      'Ce dictionnaire provient du Wiktionnaire kurde, et chaque mot y est publié sous forme de page statique — c’est pourquoi il reste gratuit, quel que soit le nombre de lecteurs.',
    alphabet: 'Vous découvrez les lettres ? Voyez comment chacune se prononce',
    description: (total) => `${total} mots kurdes et leur sens. Gratuit et sans compte.`,
  },
  search: {
    label: 'Rechercher dans le dictionnaire',
    placeholder: (n) => `Rechercher parmi ${n} mots`,
    more: 'Continuez à taper pour affiner',
    none: 'Aucun mot ne commence ainsi. Essayez une autre orthographe.',
    letter: 'Tous les mots en',
  },
  letter: {
    title: (letter) => `Mots kurdes commençant par ${letter}`,
    description: (words, letter) => `${words} mots kurdes commençant par ${letter}, et leur sens.`,
    count: (words, total) => `${words} mots sur ${total}`,
  },
  words: {
    count: (n) => `${n} mots`,
    all: (letter) => `Tous les mots en ${letter}`,
    description: (n, first, last) => `${n} mots kurdes de ${first} à ${last}, et leur sens — gratuit et sans compte.`,
  },
  notFound: {
    title: 'Page introuvable',
    heading: 'Cette page est introuvable.',
    body: 'L’adresse est peut-être ancienne : quand le dictionnaire est réimporté, les mots changent de page. Les lettres, elles, ne bougent jamais.',
    action: 'Aller au dictionnaire',
    here: 'Introuvable',
    description: 'Cette adresse n’existe pas dans le dictionnaire.',
  },
  pos: {
    'Navdêr': 'Nom',
    'Formeke navdêrê': 'Forme nominale',
    'Lêker': 'Verbe',
    'Formeke lêkerê': 'Forme verbale',
    'Rengdêr': 'Adjectif',
    'Formeke rengdêrê': 'Forme adjectivale',
    'Hoker': 'Adverbe',
    'Cînav': 'Pronom',
    'Daçek': 'Adposition',
    'Bazinedaçek': 'Circumposition',
    'Girêdek': 'Conjonction',
    'Baneşan': 'Interjection',
    'Hejmar': 'Numéral',
    'Pêşgir': 'Préfixe',
    'Paşgir': 'Suffixe',
    'Serenav': 'Nom propre',
    'Formeke serenavê': 'Forme de nom propre',
    'Biwêj': 'Locution',
    'Gotineke pêşiyan': 'Proverbe',
    'Hevok': 'Phrase',
    'Kurtenav': 'Abréviation',
    'Tîp': 'Lettre',
    'Pirtik': 'Particule',
    'Sembol': 'Symbole',
    'Mane': 'Sens',
  },
  rows: { sorani: 'Sorani', arabic: 'Arabe', synonyms: 'Synonymes' },
  root: 'Dictionnaire',
  titleSuffix: 'Dictionnaire kurde',
  licence: 'Mots issus de {wiki}, sous licence {licence}.',
};

const SV: PageText = {
  alphabets: { hawar: 'Hawar-alfabetet', sorani: 'Soranî-alfabetet', other: 'Övriga bokstäver' },
  index: {
    eyebrow: 'Kurdiskt lexikon',
    headline: 'Alla ord på Kurmancî,<br>på ett ställe.',
    lead: 'Betydelser, former på Soranî och arabiska, synonymer. Gratis, utan konto.',
    selected: 'Utvalda ord',
    about: 'Om ordboken',
    aboutBody:
      'Den här ordboken kommer från kurdiska Wiktionary, och varje ord här publiceras som en statisk sida — därför är den gratis hur många som än läser den.',
    alphabet: 'Ny på bokstäverna? Se hur var och en låter',
    description: (total) => `Kurdisk ordbok med ${total} kurdiska ord och vad de betyder. Gratis, inget konto behövs.`,
  },
  search: {
    label: 'Sök i ordboken',
    placeholder: (n) => `Sök bland ${n} ord`,
    more: 'Skriv mer för att begränsa sökningen',
    none: 'Inget ord börjar så. Prova en annan stavning.',
    letter: 'Alla ord på',
  },
  letter: {
    title: (letter) => `Kurdiska ord som börjar på ${letter}`,
    description: (words, letter) => `${words} kurdiska ord som börjar på ${letter}, och vad de betyder.`,
    count: (words, total) => `${words} av ${total} ord`,
  },
  words: {
    count: (n) => `${n} ord`,
    all: (letter) => `Alla på ${letter}`,
    description: (n, first, last) => `${n} kurdiska ord från ${first} till ${last}, och vad de betyder — gratis och utan konto.`,
  },
  notFound: {
    title: 'Sidan hittades inte',
    heading: 'Sidan hittades inte.',
    body: 'Adressen kan vara gammal: när ordboken läses in på nytt flyttas ord från en sida till en annan. Bokstäverna flyttas aldrig.',
    action: 'Till ordboken',
    here: 'Hittades inte',
    description: 'Den här adressen finns inte i ordboken.',
  },
  pos: {
    'Navdêr': 'Substantiv',
    'Formeke navdêrê': 'Substantivform',
    'Lêker': 'Verb',
    'Formeke lêkerê': 'Verbform',
    'Rengdêr': 'Adjektiv',
    'Formeke rengdêrê': 'Adjektivform',
    'Hoker': 'Adverb',
    'Cînav': 'Pronomen',
    'Daçek': 'Adposition',
    'Bazinedaçek': 'Cirkumposition',
    'Girêdek': 'Konjunktion',
    'Baneşan': 'Interjektion',
    'Hejmar': 'Räkneord',
    'Pêşgir': 'Prefix',
    'Paşgir': 'Suffix',
    'Serenav': 'Egennamn',
    'Formeke serenavê': 'Egennamnsform',
    'Biwêj': 'Idiom',
    'Gotineke pêşiyan': 'Ordspråk',
    'Hevok': 'Mening',
    'Kurtenav': 'Förkortning',
    'Tîp': 'Bokstav',
    'Pirtik': 'Partikel',
    'Sembol': 'Symbol',
    'Mane': 'Betydelse',
  },
  rows: { sorani: 'Soranî', arabic: 'Arabiska', synonyms: 'Synonymer' },
  root: 'Ordbok',
  titleSuffix: 'Kurdisk ordbok',
  licence: 'Orden kommer från {wiki}, licens {licence}.',
};

const TR: PageText = {
  alphabets: { hawar: 'Hawar alfabesi', sorani: 'Soranice alfabesi', other: 'Diğer harfler' },
  index: {
    eyebrow: 'Kürtçe sözlük',
    headline: 'Bütün Kurmanci kelimeler<br>tek bir yerde.',
    lead: 'Anlamlar, Soranice ve Arapça karşılıklar, eş anlamlılar. Ücretsiz, hesapsız.',
    selected: 'Seçme kelimeler',
    about: 'Sözlük hakkında',
    aboutBody:
      'Bu sözlük Kürtçe Vikisözlük’ten gelir ve buradaki her kelime statik bir sayfa olarak yayımlanır — bu yüzden kaç kişi okursa okusun ücretsiz kalır.',
    alphabet: 'Harflerde yeni misin? Her birinin nasıl okunduğuna bak',
    description: (total) => `${total} Kürtçe kelime ve anlamları. Ücretsiz ve hesapsız.`,
  },
  search: {
    label: 'Sözlükte ara',
    placeholder: (n) => `${n} kelimede ara`,
    more: 'Daraltmak için yazmaya devam et',
    none: 'Böyle başlayan kelime yok. Başka bir yazım dene.',
    letter: 'Harfin tüm kelimeleri:',
  },
  letter: {
    title: (letter) => `${letter} ile başlayan Kürtçe kelimeler`,
    description: (words, letter) => `${letter} ile başlayan ${words} Kürtçe kelime ve anlamları.`,
    count: (words, total) => `${total} kelimeden ${words}`,
  },
  words: {
    count: (n) => `${n} kelime`,
    all: (letter) => `${letter} harfinin tümü`,
    description: (n, first, last) => `${first} ile ${last} arasındaki ${n} Kürtçe kelime ve anlamları — ücretsiz ve hesapsız.`,
  },
  notFound: {
    title: 'Bu sayfa bulunamadı',
    heading: 'Bu sayfa bulunamadı.',
    body: 'Adres eski olabilir: sözlük yeniden içe aktarıldığında kelimeler bir sayfadan diğerine taşınır. Harfler ise hep yerinde kalır.',
    action: 'Sözlüğe git',
    here: 'Bulunamadı',
    description: 'Bu adres sözlükte yok.',
  },
  pos: {
    'Navdêr': 'İsim',
    'Formeke navdêrê': 'İsim biçimi',
    'Lêker': 'Fiil',
    'Formeke lêkerê': 'Fiil biçimi',
    'Rengdêr': 'Sıfat',
    'Formeke rengdêrê': 'Sıfat biçimi',
    'Hoker': 'Zarf',
    'Cînav': 'Zamir',
    'Daçek': 'İlgeç',
    'Bazinedaçek': 'Çevreleyen ilgeç',
    'Girêdek': 'Bağlaç',
    'Baneşan': 'Ünlem',
    'Hejmar': 'Sayı',
    'Pêşgir': 'Önek',
    'Paşgir': 'Sonek',
    'Serenav': 'Özel isim',
    'Formeke serenavê': 'Özel isim biçimi',
    'Biwêj': 'Deyim',
    'Gotineke pêşiyan': 'Atasözü',
    'Hevok': 'Cümle',
    'Kurtenav': 'Kısaltma',
    'Tîp': 'Harf',
    'Pirtik': 'Parçacık',
    'Sembol': 'Sembol',
    'Mane': 'Anlam',
  },
  rows: { sorani: 'Soranice', arabic: 'Arapça', synonyms: 'Eş anlamlılar' },
  root: 'Sözlük',
  titleSuffix: 'Kürtçe sözlük',
  licence: 'Kelimeler {wiki} kaynaklıdır, {licence} lisanslıdır.',
};

const AR: PageText = {
  alphabets: { hawar: 'أبجدية هاوار', sorani: 'الأبجدية السورانية', other: 'حروف أخرى' },
  index: {
    eyebrow: 'قاموس كردي',
    headline: 'كل كلمات الكرمانجية<br>في مكان واحد.',
    lead: 'المعاني، والصيغ السورانية والعربية، والمرادفات. مجاني وبلا حساب.',
    selected: 'كلمات مختارة',
    about: 'عن القاموس',
    aboutBody: 'هذا القاموس مأخوذ من ويكاموس الكردي، وكل كلمة فيه منشورة كصفحة ثابتة — ولهذا يبقى مجانيًا مهما كثر قرّاؤه.',
    alphabet: 'جديد على الحروف؟ تعرّف على نطق كل حرف',
    description: (total) => `${total} كلمة كردية ومعانيها. مجاني وبلا حساب.`,
  },
  search: {
    label: 'ابحث في القاموس',
    placeholder: (n) => `ابحث في ${n} كلمة`,
    more: 'تابع الكتابة لتضييق النتائج',
    none: 'لا توجد كلمة تبدأ هكذا. جرّب تهجئة أخرى.',
    letter: 'كل الكلمات بحرف',
  },
  letter: {
    title: (letter) => `كلمات كردية تبدأ بحرف ${letter}`,
    description: (words, letter) => `${words} كلمة كردية تبدأ بحرف ${letter}، ومعانيها.`,
    count: (words, total) => `${words} كلمة من ${total}`,
  },
  words: {
    count: (n) => `${n} كلمة`,
    all: (letter) => `كل كلمات ${letter}`,
    description: (n, first, last) => `${n} كلمة كردية من ${first} إلى ${last}، ومعانيها — مجانًا وبلا حساب.`,
  },
  notFound: {
    title: 'لم يتم العثور على هذه الصفحة',
    heading: 'لم يتم العثور على هذه الصفحة.',
    body: 'ربما يكون العنوان قديمًا: عند إعادة استيراد القاموس تنتقل الكلمات من صفحة إلى أخرى. أما الحروف فلا تتغير أماكنها أبدًا.',
    action: 'اذهب إلى القاموس',
    here: 'غير موجودة',
    description: 'هذا العنوان غير موجود في القاموس.',
  },
  pos: {
    'Navdêr': 'اسم',
    'Formeke navdêrê': 'صيغة اسمية',
    'Lêker': 'فعل',
    'Formeke lêkerê': 'صيغة فعلية',
    'Rengdêr': 'صفة',
    'Formeke rengdêrê': 'صيغة الصفة',
    'Hoker': 'ظرف',
    'Cînav': 'ضمير',
    'Daçek': 'حرف جر',
    'Bazinedaçek': 'حرف جر محيط',
    'Girêdek': 'حرف عطف',
    'Baneşan': 'أداة تعجب',
    'Hejmar': 'عدد',
    'Pêşgir': 'سابقة',
    'Paşgir': 'لاحقة',
    'Serenav': 'اسم علم',
    'Formeke serenavê': 'صيغة اسم العلم',
    'Biwêj': 'تعبير اصطلاحي',
    'Gotineke pêşiyan': 'مثل شعبي',
    'Hevok': 'جملة',
    'Kurtenav': 'اختصار',
    'Tîp': 'حرف',
    'Pirtik': 'أداة',
    'Sembol': 'رمز',
    'Mane': 'معنى',
  },
  rows: { sorani: 'السورانية', arabic: 'العربية', synonyms: 'مرادفات' },
  root: 'القاموس',
  titleSuffix: 'قاموس كردي',
  licence: 'الكلمات من {wiki}، بترخيص {licence}.',
};

const FA: PageText = {
  alphabets: { hawar: 'الفبای هاوار', sorani: 'الفبای سورانی', other: 'حرف‌های دیگر' },
  index: {
    eyebrow: 'واژه‌نامهٔ کردی',
    headline: 'همهٔ واژه‌های کرمانجی،<br>یک‌جا.',
    lead: 'معنی‌ها، شکل سورانی و عربی واژه‌ها و هم‌معنی‌هایشان. رایگان و بدون حساب.',
    selected: 'واژه‌های برگزیده',
    about: 'دربارهٔ واژه‌نامه',
    aboutBody: 'این واژه‌نامه از ویکی‌واژهٔ کردی گرفته شده و هر واژه‌اش یک صفحهٔ ثابت دارد؛ برای همین هر چند نفر هم که آن را بخوانند، رایگان می‌ماند.',
    alphabet: 'با حرف‌ها آشنا نیستید؟ ببینید هر حرف چه صدایی دارد',
    description: (total) => `${total} واژهٔ کردی و معنی‌هایشان. رایگان و بدون حساب.`,
  },
  search: {
    label: 'جستجو در واژه‌نامه',
    placeholder: (n) => `جستجو در ${n} واژه`,
    more: 'برای دقیق‌تر شدن نتیجه‌ها، به نوشتن ادامه دهید',
    none: 'هیچ واژه‌ای این‌طور شروع نمی‌شود. املای دیگری را امتحان کنید.',
    letter: 'همهٔ واژه‌ها با حرف',
  },
  letter: {
    title: (letter) => `واژه‌های کردی که با ${letter} شروع می‌شوند`,
    description: (words, letter) => `${words} واژهٔ کردی که با ${letter} شروع می‌شوند، همراه با معنی‌هایشان.`,
    count: (words, total) => `${words} واژه از ${total}`,
  },
  words: {
    count: (n) => `${n} واژه`,
    all: (letter) => `همهٔ واژه‌های ${letter}`,
    description: (n, first, last) => `${n} واژهٔ کردی از ${first} تا ${last}، همراه با معنی‌هایشان؛ رایگان و بدون حساب.`,
  },
  notFound: {
    title: 'این صفحه پیدا نشد',
    heading: 'این صفحه پیدا نشد.',
    body: 'شاید این نشانی قدیمی باشد: وقتی واژه‌نامه را از نو وارد می‌کنیم، واژه‌ها از صفحه‌ای به صفحهٔ دیگر می‌روند. جای حرف‌ها هیچ‌وقت عوض نمی‌شود.',
    action: 'رفتن به واژه‌نامه',
    here: 'پیدا نشد',
    description: 'این نشانی در واژه‌نامه نیست.',
  },
  pos: {
    'Navdêr': 'اسم',
    'Formeke navdêrê': 'صورت صرفی اسم',
    'Lêker': 'فعل',
    'Formeke lêkerê': 'صورت صرفی فعل',
    'Rengdêr': 'صفت',
    'Formeke rengdêrê': 'صورت صرفی صفت',
    'Hoker': 'قید',
    'Cînav': 'ضمیر',
    'Daçek': 'حرف اضافه',
    'Bazinedaçek': 'حرف اضافهٔ دوجزئی',
    'Girêdek': 'حرف ربط',
    'Baneşan': 'صوت',
    'Hejmar': 'عدد',
    'Pêşgir': 'پیشوند',
    'Paşgir': 'پسوند',
    'Serenav': 'اسم خاص',
    'Formeke serenavê': 'صورت صرفی اسم خاص',
    'Biwêj': 'اصطلاح',
    'Gotineke pêşiyan': 'ضرب‌المثل',
    'Hevok': 'جمله',
    'Kurtenav': 'کوته‌نوشت',
    'Tîp': 'حرف الفبا',
    'Pirtik': 'ادات',
    'Sembol': 'نماد',
    'Mane': 'معنی',
  },
  rows: { sorani: 'سورانی', arabic: 'عربی', synonyms: 'هم‌معنی‌ها' },
  root: 'واژه‌نامه',
  titleSuffix: 'واژه‌نامهٔ کردی',
  licence: 'واژه‌ها از {wiki}، با مجوز {licence}.',
};

const CKB: PageText = {
  alphabets: { hawar: 'ئەلفوبێی هاوار', sorani: 'ئەلفوبێی سۆرانی', other: 'پیتەکانی تر' },
  index: {
    eyebrow: 'فەرهەنگی کوردی',
    headline: 'هەموو وشەکانی کورمانجی<br>لە یەک شوێندا.',
    lead: 'واتا، شێوەی سۆرانی و عەرەبی، هاوواتا. بێبەرامبەر، بێ هەژمار.',
    selected: 'وشە هەڵبژێردراوەکان',
    about: 'دەربارەی فەرهەنگ',
    aboutBody:
      'ئەم فەرهەنگە لە ویکیفەرهەنگی کوردییەوە هاتووە، و هەموو وشەیەک لێرە وەک پەڕەیەکی جێگیر بڵاو دەکرێتەوە — بۆیە بێبەرامبەر دەمێنێتەوە، هەرچەند کەس بیخوێنێتەوە.',
    alphabet: 'پیتەکان بۆ تۆ نوێن؟ ببینە هەر یەکەیان چۆن دەگوترێت',
    description: (total) => `${total} وشەی کوردی و واتاکانیان. بێبەرامبەر و بێ هەژمار.`,
  },
  search: {
    label: 'لە فەرهەنگدا بگەڕێ',
    placeholder: (n) => `لە ناو ${n} وشەدا بگەڕێ`,
    more: 'بەردەوام بە لە نووسین بۆ کەمکردنەوە',
    none: 'هیچ وشەیەک بەم شێوەیە دەست پێ ناکات. ڕێنووسێکی تر تاقی بکەرەوە.',
    letter: 'هەموو وشەکانی پیتی',
  },
  letter: {
    title: (letter) => `وشە کوردییەکان کە بە ${letter} دەست پێ دەکەن`,
    description: (words, letter) => `${words} وشەی کوردی کە بە ${letter} دەست پێ دەکەن، و واتاکانیان.`,
    count: (words, total) => `${words} وشە لە ${total}`,
  },
  words: {
    count: (n) => `${n} وشە`,
    all: (letter) => `هەموو ${letter}`,
    description: (n, first, last) => `${n} وشەی کوردی لە ${first} تا ${last}، و واتاکانیان — بێبەرامبەر و بێ هەژمار.`,
  },
  notFound: {
    title: 'ئەم پەڕەیە نەدۆزرایەوە',
    heading: 'ئەم پەڕەیە نەدۆزرایەوە.',
    body: 'لەوانەیە ئەم ناونیشانە کۆن بێت: کاتێک فەرهەنگەکە دووبارە هاوردە دەکرێتەوە، وشەکان لە پەڕەیەکەوە دەچنە پەڕەیەکی تر. پیتەکان هەرگیز جێیان ناگۆڕێت.',
    action: 'بڕۆ بۆ فەرهەنگ',
    here: 'نەدۆزرایەوە',
    description: 'ئەم ناونیشانە لە فەرهەنگدا نییە.',
  },
  pos: {
    'Navdêr': 'ناو',
    'Formeke navdêrê': 'شێوەی ناو',
    'Lêker': 'کردار',
    'Formeke lêkerê': 'شێوەی کردار',
    'Rengdêr': 'ئاوەڵناو',
    'Formeke rengdêrê': 'شێوەی ئاوەڵناو',
    'Hoker': 'ئاوەڵکردار',
    'Cînav': 'جێناو',
    'Daçek': 'ئامراز',
    'Bazinedaçek': 'ئامرازی دەوروبەر',
    'Girêdek': 'ئامرازی پەیوەندی',
    'Baneşan': 'ئامرازی سەرسوڕمان',
    'Hejmar': 'ژمارە',
    'Pêşgir': 'پێشگر',
    'Paşgir': 'پاشگر',
    'Serenav': 'ناوی تایبەت',
    'Formeke serenavê': 'شێوەی ناوی تایبەت',
    'Biwêj': 'دەستەواژە',
    'Gotineke pêşiyan': 'پەندی پێشینان',
    'Hevok': 'ڕستە',
    'Kurtenav': 'کورتکراوە',
    'Tîp': 'پیت',
    'Pirtik': 'وردە ئامراز',
    'Sembol': 'هێما',
    'Mane': 'واتا',
  },
  rows: { sorani: 'سۆرانی', arabic: 'عەرەبی', synonyms: 'هاوواتاکان' },
  root: 'فەرهەنگ',
  titleSuffix: 'فەرهەنگی کوردی',
  licence: 'وشەکان لە {wiki}ەوەن، بە مۆڵەتی {licence}.',
};

export const PAGE_TEXT: Record<AppLocale, PageText> = {
  ku: pageTextOf(KU),
  ckb: CKB,
  en: pageTextOf(EN),
  nl: NL,
  de: DE,
  es: ES,
  fr: FR,
  sv: SV,
  tr: TR,
  ar: AR,
  fa: FA,
};

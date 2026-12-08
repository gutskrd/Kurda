/**
 * The words the owner picked in the Peyvok word review, made game words in their dialect so every level holds more
 * answers before a word comes back. They include verbs and everyday function words, which the owner chose to allow.
 *
 * The Kurmancî words are new to the dictionary. A Soranî word already there (as a guess only, written with ه or ھ) is
 * flagged rather than added again and keeps its senses; a new one is written as the course writes it, with ه. The lists
 * are literals so the migration means the same thing on every database. Every word is on the owner's native-speaker
 * review list.
 */

/** @kurda/shared `letterKey`: lower case, NFC, letters only (ê and e stay different letters). */
function letterKey(word) {
  return word.toLowerCase().normalize('NFC').replace(/[^\p{L}]/gu, '');
}

const FOLD = { ê: 'e', î: 'i', û: 'u', ç: 'c', ş: 's', Ê: 'E', Î: 'I', Û: 'U', Ç: 'C', Ş: 'S' };

/** @kurda/shared `dictionaryKey`: the same letters with the Kurmancî marks folded, which is how an entry is found. */
function dictionaryKey(word) {
  return letterKey(word.normalize('NFC').trim().replace(/[êîûçşÊÎÛÇŞ]/g, (ch) => FOLD[ch] ?? ch));
}

/** @kurda/shared `letterCount`: how many letters a word has, which decides its Peyvok band. */
function letterCount(word) {
  return Array.from(word.normalize('NFC').replace(/[^\p{L}]/gu, '')).length;
}

// [headword, part of speech, short English meaning]

/** Kurmancî words picked for easy (four letters), medium (five) and hard (six to eight). */
export const KMR_PICKS = [
  ['anîn', 'verb', 'to bring'], ['hemû', 'pronoun', 'all'], ['tenê', 'adverb', 'only; alone'], ['çawa', 'adverb', 'how'], ['çima', 'adverb', 'why'],
  ['heta', 'conjunction', 'until'], ['cêwî', 'noun', 'twin'], ['xelk', 'noun', 'people'], ['bask', 'noun', 'arm; wing'], ['mîde', 'noun', 'stomach'],
  ['saet', 'noun', 'hour; clock'], ['adar', 'noun', 'March'], ['îlon', 'noun', 'September'], ['çile', 'noun', 'midwinter'], ['bext', 'noun', 'luck; fate'],
  ['aştî', 'noun', 'peace'], ['pêçî', 'noun', 'finger'], ['belê', 'particle', 'yes'], ['îşev', 'adverb', 'tonight'], ['derd', 'noun', 'trouble, sorrow'],
  ['gazî', 'noun', 'call, shout'], ['berî', 'preposition', 'before'], ['pelg', 'noun', 'leaf'], ['saxî', 'noun', 'health'],
  ['stûn', 'noun', 'pillar, column'], ['êşîn', 'verb', 'to hurt'], ['pêşî', 'noun', 'mosquito'], ['çêşt', 'noun', 'meal, cooked food'],
  ['qise', 'noun', 'word, talk'], ['nêrî', 'noun', 'billy goat'], ['gilî', 'noun', 'complaint'], ['mîna', 'preposition', 'like, as'],
  ['zend', 'noun', 'wrist, forearm'], ['gwîz', 'noun', 'walnut'], ['teşt', 'noun', 'washbasin, tub'], ['dezî', 'noun', 'thread'], ['hirî', 'noun', 'wool'],
  ['kofî', 'noun', 'headscarf (traditional)'], ['kezî', 'noun', 'braid'], ['strî', 'noun', 'thorn'], ['kurm', 'noun', 'worm'], ['kulî', 'noun', 'locust'],
  ['egîd', 'adjective', 'brave'], ['merd', 'adjective', 'generous, noble'], ['qenc', 'adjective', 'good, kind'], ['sist', 'adjective', 'loose, slack'],
  ['axîn', 'noun', 'sigh'], ['goşe', 'noun', 'corner'], ['çerx', 'noun', 'wheel'], ['pare', 'noun', 'piece; part'], ['parî', 'noun', 'morsel, bite'],
  ['pîne', 'noun', 'patch'], ['lûle', 'noun', 'pipe, tube'], ['kerb', 'noun', 'grief'], ['bela', 'noun', 'trouble, misfortune'], ['hîle', 'noun', 'trick'],
  ['kurk', 'noun', 'fur coat'], ['berû', 'noun', 'acorn'], ['çêre', 'noun', 'grazing, pasture'], ['dims', 'noun', 'grape molasses'],
  ['timî', 'adverb', 'always'], ['bêrî', 'noun', 'longing, missing someone'], ['kunc', 'noun', 'corner'], ['keko', 'noun', 'big brother (address)'],
  ['hema', 'adverb', 'just, simply'], ['heke', 'conjunction', 'if'], ['pehn', 'adjective', 'flat, wide'], ['hatin', 'verb', 'to come'],
  ['kirin', 'verb', 'to do, to make'], ['dîtin', 'verb', 'to see'], ['gotin', 'verb', 'to say; word'], ['zanîn', 'verb', 'to know'],
  ['rabûn', 'verb', 'to get up'], ['kenîn', 'verb', 'to laugh'], ['girîn', 'verb', 'to cry'], ['meşîn', 'verb', 'to walk'], ['bezîn', 'verb', 'to run'],
  ['ketin', 'verb', 'to fall; to go in'], ['kirîn', 'verb', 'to buy'], ['danîn', 'verb', 'to put down'], ['gelek', 'adjective', 'many, very'],
  ['hinek', 'adjective', 'some, a little'], ['kengî', 'adverb', 'when'], ['kîjan', 'pronoun', 'which'], ['çiqas', 'adverb', 'how much'],
  ['çimkî', 'conjunction', 'because'], ['piştî', 'preposition', 'after'], ['razan', 'verb', 'to sleep'], ['dayîn', 'verb', 'to give'],
  ['kalik', 'noun', 'grandfather'], ['pîrik', 'noun', 'grandmother'], ['pitik', 'noun', 'baby'], ['xezûr', 'noun', 'father-in-law'],
  ['xwesû', 'noun', 'mother-in-law'], ['qirik', 'noun', 'throat'], ['xurme', 'noun', 'date (fruit)'], ['salon', 'noun', 'living room'],
  ['dolab', 'noun', 'cupboard'], ['qazan', 'noun', 'cauldron, big pot'], ['kasik', 'noun', 'bowl'], ['satil', 'noun', 'bucket'], ['sabûn', 'noun', 'soap'],
  ['perde', 'noun', 'curtain'], ['doşek', 'noun', 'mattress'], ['serîn', 'noun', 'pillow'], ['cizme', 'noun', 'boot'], ['berîk', 'noun', 'pocket'],
  ['xweza', 'noun', 'nature'], ['golik', 'noun', 'calf'], ['dewar', 'noun', 'cattle'], ['xirab', 'adjective', 'bad'], ['qelew', 'adjective', 'fat, plump'],
  ['feqîr', 'adjective', 'poor'], ['bilez', 'adjective', 'fast'], ['sibat', 'noun', 'February'], ['nîsan', 'noun', 'April'], ['tebax', 'noun', 'August'],
  ['kanûn', 'noun', 'December'], ['kovar', 'noun', 'magazine'], ['avahî', 'noun', 'building'], ['navçe', 'noun', 'district'], ['zilam', 'noun', 'man'],
  ['rêber', 'noun', 'guide'], ['nêrîn', 'verb', 'to look'], ['mayîn', 'verb', 'to stay'], ['karîn', 'verb', 'to be able'], ['bêtir', 'adverb', 'more'],
  ['nîşan', 'noun', 'sign, mark'], ['bawer', 'noun', 'belief, trust'], ['firîn', 'verb', 'to fly'], ['dotin', 'verb', 'to milk'],
  ['barîn', 'verb', 'to fall (rain, snow)'], ['helîn', 'verb', 'to melt'], ['revîn', 'verb', 'to run away'], ['nasîn', 'verb', 'to know (a person)'],
  ['kelîn', 'verb', 'to boil'], ['pîvan', 'verb', 'to measure'], ['avdan', 'verb', 'to water (plants)'], ['çinîn', 'verb', 'to pick, to harvest'],
  ['pişik', 'noun', 'lung'], ['kezeb', 'noun', 'liver'], ['tirşî', 'noun', 'pickles'], ['mêwîj', 'noun', 'raisin'], ['qapax', 'noun', 'lid'],
  ['qayîş', 'noun', 'belt'], ['bazin', 'noun', 'bracelet'], ['xunav', 'noun', 'dew'], ['girik', 'noun', 'small hill'],
  ['çêlik', 'noun', 'young animal, cub'], ['bêkar', 'adjective', 'idle, unemployed'], ['qencî', 'noun', 'kindness'], ['sîwan', 'noun', 'umbrella'],
  ['tûrik', 'noun', 'small bag'], ['tofan', 'noun', 'storm, flood'], ['pepûk', 'noun', 'cuckoo'], ['belek', 'adjective', 'spotted, many-coloured'],
  ['rûgeş', 'adjective', 'cheerful'], ['melûl', 'adjective', 'sad, gloomy'], ['bêxem', 'adjective', 'carefree'], ['kenar', 'noun', 'edge; shore'],
  ['perav', 'noun', 'shore, beach'], ['sotin', 'verb', 'to burn'], ['potîn', 'noun', 'boots'], ['çadir', 'noun', 'tent'],
  ['kîsik', 'noun', 'small bag, purse'], ['dîmen', 'noun', 'scene, view'], ['darik', 'noun', 'stick'], ['dever', 'noun', 'place, area'],
  ['guman', 'noun', 'doubt'], ['jorîn', 'adjective', 'upper'], ['morîk', 'noun', 'bead'], ['gulîk', 'noun', 'braid, plait'],
  ['gopal', 'noun', 'walking stick'], ['çeqel', 'noun', 'jackal'], ['hejar', 'adjective', 'poor; humble'], ['bêkes', 'adjective', 'lonely, without family'],
  ['dîlan', 'noun', 'folk dance'], ['tîrêj', 'noun', 'ray'], ['hozan', 'noun', 'poet'], ['darîn', 'adjective', 'wooden'], ['tucar', 'adverb', 'never'],
  ['şeşem', 'numeral', 'sixth'], ['dehem', 'numeral', 'tenth'], ['hogir', 'noun', 'companion, friend'], ['golav', 'noun', 'pond'],
  ['dirûn', 'verb', 'to reap'], ['çêrîn', 'verb', 'to graze'], ['kişîn', 'verb', 'to be pulled; to pass'], ['hêşîn', 'adjective', 'green; blue'],
  ['çûçik', 'noun', 'sparrow'], ['dêrîn', 'adjective', 'old, ancient'], ['gulav', 'noun', 'rose water'], ['sosin', 'noun', 'lily'],
  ['rihan', 'noun', 'basil'], ['rûniştin', 'verb', 'to sit down'], ['derketin', 'verb', 'to go out'], ['vegerîn', 'verb', 'to come back'],
  ['nivîsîn', 'verb', 'to write'], ['pirsîn', 'verb', 'to ask'], ['xebitîn', 'verb', 'to work'], ['girtin', 'verb', 'to take, to hold; to close'],
  ['şûştin', 'verb', 'to wash'], ['fêrbûn', 'verb', 'to learn'], ['vexwarin', 'verb', 'to drink'], ['firotin', 'verb', 'to sell'],
  ['xwestin', 'verb', 'to want'], ['axaftin', 'verb', 'to speak'], ['lîstin', 'verb', 'to play'], ['vekirin', 'verb', 'to open'],
  ['bihîstin', 'verb', 'to hear'], ['hînbûn', 'verb', 'to learn'], ['beybûn', 'noun', 'chamomile'], ['nêrgiz', 'noun', 'narcissus'],
  ['pêxwas', 'adjective', 'barefoot'], ['bêjing', 'noun', 'sieve'], ['pincar', 'noun', 'wild greens'], ['çîvanok', 'noun', 'tale'],
  ['pêkenok', 'noun', 'joke'], ['pirîsk', 'noun', 'spark'], ['gulîstan', 'noun', 'rose garden'], ['wijdan', 'noun', 'conscience'],
  ['hergav', 'adverb', 'always'], ['herdem', 'adverb', 'always'], ['sîsirk', 'noun', 'cricket (insect)'], ['xêrxwaz', 'adjective', 'charitable'],
  ['dilpak', 'adjective', 'sincere'], ['dildar', 'noun', 'lover, sweetheart'], ['nazdar', 'adjective', 'dainty, beloved'],
  ['dilnerm', 'adjective', 'soft-hearted'], ['dûpişk', 'noun', 'scorpion'], ['kendal', 'noun', 'ravine, cliff'], ['çeqmaq', 'noun', 'lighter'],
  ['dendik', 'noun', 'seed, stone (of fruit)'], ['qewimîn', 'verb', 'to happen'], ['dirûtin', 'verb', 'to sew'], ['lêbelê', 'conjunction', 'but, however'],
  ['dilgeş', 'adjective', 'joyful'], ['bizmar', 'noun', 'nail (metal)'], ['lezgîn', 'adjective', 'quick'], ['pêşkêş', 'noun', 'gift, offering'],
  ['gerdûn', 'noun', 'universe'], ['piyale', 'noun', 'glass, cup'], ['bijartin', 'verb', 'to choose'], ['nivistin', 'verb', 'to sleep'],
  ['rawestan', 'verb', 'to stop, to stand still'], ['rêzdar', 'adjective', 'respected'], ['lêkolîn', 'noun', 'research'], ['kalemêr', 'noun', 'old man'],
  ['kêmasî', 'noun', 'shortcoming'], ['serhişk', 'adjective', 'stubborn'], ['xebatkar', 'adjective', 'hard-working'],
  ['belengaz', 'adjective', 'poor, wretched'], ['aqilmend', 'adjective', 'wise'], ['dûrbîn', 'noun', 'binoculars'], ['pîrîtî', 'noun', 'old age'],
  ['xirabî', 'noun', 'badness, harm'], ['kargeh', 'noun', 'workshop'], ['bêhêvî', 'adjective', 'hopeless'], ['durist', 'adjective', 'honest'],
  ['bextiyar', 'adjective', 'happy, fortunate'], ['dilfireh', 'adjective', 'generous'], ['serbest', 'adjective', 'free'], ['dilşad', 'adjective', 'happy'],
  ['bijang', 'noun', 'eyelash'], ['rakirin', 'verb', 'to lift; to remove'], ['domandin', 'verb', 'to continue'], ['xapandin', 'verb', 'to trick'],
  ['xistin', 'verb', 'to put; to drop'], ['hiştin', 'verb', 'to leave, to let'], ['şikestin', 'verb', 'to break'], ['şewitîn', 'verb', 'to burn'],
  ['lêgerîn', 'verb', 'to search; research'], ['jimartin', 'verb', 'to count'], ['zewicîn', 'verb', 'to marry'], ['westîn', 'verb', 'to get tired'],
  ['bîranîn', 'verb', 'to remember; memory'], ['vegotin', 'verb', 'to tell (a story)'], ['kelandin', 'verb', 'to boil (something)'],
  ['ajotin', 'verb', 'to drive'], ['berdan', 'verb', 'to let go, to release'], ['hilanîn', 'verb', 'to lift'], ['fêrkirin', 'verb', 'to teach'],
  ['hînkirin', 'verb', 'to teach'], ['naskirin', 'verb', 'to recognise'], ['daketin', 'verb', 'to go down'], ['hilkişîn', 'verb', 'to climb'],
  ['parastin', 'verb', 'to protect'], ['guhertin', 'verb', 'to change'], ['şandin', 'verb', 'to send'], ['avêtin', 'verb', 'to throw'],
  ['peyivîn', 'verb', 'to speak, to talk'], ['tevahî', 'noun', 'the whole'], ['hundir', 'adverb', 'inside'], ['tirsîn', 'verb', 'to be afraid'],
  ['lêxistin', 'verb', 'to play (an instrument)'], ['vêxistin', 'verb', 'to light (a fire)'], ['çêkirin', 'verb', 'to make, to build'],
  ['kişandin', 'verb', 'to pull; to draw'], ['gihîştin', 'verb', 'to arrive'], ['veşartin', 'verb', 'to hide'], ['sekinîn', 'verb', 'to stop; to wait'],
  ['çandin', 'verb', 'to plant'], ['duçerx', 'noun', 'bicycle'], ['makîne', 'noun', 'machine'], ['dersxane', 'noun', 'classroom'],
  ['êstgeh', 'noun', 'station'], ['berber', 'noun', 'barber'], ['hevser', 'noun', 'spouse'], ['hevjîn', 'noun', 'spouse'], ['pêncem', 'numeral', 'fifth'],
  ['kêrhatî', 'adjective', 'useful'], ['balkêş', 'adjective', 'interesting'], ['sêgoşe', 'noun', 'triangle'], ['çargoşe', 'noun', 'square'],
  ['girover', 'adjective', 'round'], ['tembel', 'adjective', 'lazy'], ['zengîn', 'adjective', 'rich'], ['pêşeroj', 'noun', 'future'],
  ['zanist', 'noun', 'science'], ['baxçevan', 'noun', 'gardener'], ['karxane', 'noun', 'factory'], ['nivîsgeh', 'noun', 'office'],
  ['rojname', 'noun', 'newspaper'], ['rêziman', 'noun', 'grammar'], ['hejmar', 'noun', 'number'], ['şagirt', 'noun', 'pupil, apprentice'],
  ['zanîngeh', 'noun', 'university'], ['donzdeh', 'numeral', 'twelve'], ['mijdar', 'noun', 'November'], ['cotmeh', 'noun', 'October'],
  ['tîrmeh', 'noun', 'July'], ['hezîran', 'noun', 'June'], ['reşemî', 'noun', 'February'], ['rêbendan', 'noun', 'January'], ['demsal', 'noun', 'season'],
  ['nîvşev', 'noun', 'midnight'], ['kêfxweş', 'adjective', 'glad, pleased'], ['hezkirin', 'verb', 'to love; love'], ['birazî', 'noun', 'brother’s child'],
  ['dotmam', 'noun', 'cousin (uncle’s daughter)'], ['gurçik', 'noun', 'kidney'], ['şeftalî', 'noun', 'peach'], ['piling', 'noun', 'tiger'],
  ['meymûn', 'noun', 'monkey'], ['kêvroşk', 'noun', 'rabbit'], ['hindik', 'adjective', 'few, little'], ['saxlem', 'adjective', 'healthy'],
];

/** Soranî words picked, in the course's spelling. */
export const CKB_PICKS = [
  ['هاتن', 'verb', 'to come'], ['کردن', 'verb', 'to do, to make'], ['خەڵک', 'noun', 'people'], ['بوون', 'verb', 'to be, to become'],
  ['مرۆڤ', 'noun', 'human being'], ['هێواش', 'adjective', 'slow'], ['زانین', 'verb', 'to know'], ['شەممە', 'noun', 'Saturday'], ['سوپاس', 'noun', 'thanks'],
  ['هەموو', 'noun', 'all, everyone'], ['نەخێر', 'particle', 'no'], ['خوێندن', 'verb', 'to read, to study'], ['ئاخاوتن', 'verb', 'to speak'],
  ['فێرکردن', 'verb', 'to teach'], ['قسەکردن', 'verb', 'to talk'], ['دانیشتن', 'verb', 'to sit'],
];

const lit = (s) => `'${s.replace(/'/g, "''")}'`;

function values(words) {
  return words
    .map(([word, pos, en]) => `(${lit(word)}, ${lit(letterKey(word))}, ${lit(dictionaryKey(word))}, ${letterCount(word)}, ${lit(pos)}, ${lit(en)})`)
    .join(',\n       ');
}

/**
 * How an entry is the same word: by its exact Kurmancî headword, or for Soranî by its letters with the Arabic ه and ك
 * read as the keyboard's ھ and ک, the way the games compare them.
 */
function same(dialect) {
  return dialect === 'sorani'
    ? `e.dialect = 'sorani' AND translate(e.headword, 'هك', 'ھک') = translate(v.hw, 'هك', 'ھک')`
    : `e.dialect = 'kurmanji' AND e.headword_folded = v.folded AND e.headword = v.hw`;
}

/** Flags the words already there, adds the rest, and gives a meaning where an entry has none. */
function addWords(pgm, dialect, words) {
  const v = `(VALUES ${values(words)}) AS v(hw, norm, folded, letters, pos, en)`;
  pgm.sql(`UPDATE dict_entries e SET in_games = true FROM ${v} WHERE ${same(dialect)} AND NOT e.in_games;`);
  pgm.sql(
    `INSERT INTO dict_entries (headword, headword_normalized, headword_folded, dialect, in_games, letter_count)
     SELECT v.hw, v.norm, v.folded, ${lit(dialect)}, true, v.letters FROM ${v}
      WHERE NOT EXISTS (SELECT 1 FROM dict_entries e WHERE ${same(dialect)});`,
  );
  pgm.sql(
    `INSERT INTO dict_senses (entry_id, position, pos, definition_en)
     SELECT e.id, 1, v.pos, v.en FROM ${v} JOIN dict_entries e ON ${same(dialect)}
      WHERE NOT EXISTS (SELECT 1 FROM dict_senses s WHERE s.entry_id = e.id);`,
  );
}

export const up = (pgm) => {
  addWords(pgm, 'kurmanji', KMR_PICKS);
  addWords(pgm, 'sorani', CKB_PICKS);
};

/**
 * Undo takes the words out of the games again. The entries and meanings this added stay as guesses only, since the
 * database cannot tell them from ones that were already there and deleting by a match would take those too.
 */
export const down = (pgm) => {
  for (const [dialect, words] of [['kurmanji', KMR_PICKS], ['sorani', CKB_PICKS]]) {
    const v = `(VALUES ${values(words)}) AS v(hw, norm, folded, letters, pos, en)`;
    pgm.sql(`UPDATE dict_entries e SET in_games = false FROM ${v} WHERE ${same(dialect)};`);
  }
};

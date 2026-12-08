/**
 * More game words in both dialects, from the course, the Impostor and Who am I? decks and the stories, so each game has
 * more than enough to play in Kurmancî and in Soranî.
 *
 * - Kurmancî: lemmas the course and the decks teach that were not game words yet, words the stories use (glossed here),
 *   and the first words that begin with i and u, which Hevalo could not answer in The Last Letter.
 * - Soranî game words (`in_games`): the Soranî words of the decks, the Soranî meanings the decks give their Kurmancî
 *   cards, and the Soranî glosses of the course's Kurmancî words, each with its English meaning. They are Soranî
 *   Peyvok's answers, Hevalo's words and rhyme partners: nouns, adjectives, numerals and clear adverbs of three to nine
 *   letters, never a verb, a place or a name.
 * - Soranî guesses only (`in_games` false): the decks' and the course's other Soranî words (verbs, names, function
 *   words), words the stories' own glossaries explain, and lemmas the Soranî stories and course use that the open
 *   Soranî dictionary confirms. A guess of one is a word in Peyvok, a rhyme and a chain, but none is ever an answer or
 *   a prompt; the ones without a meaning from our own content get none.
 * - Rhyme prompts (`is_rhyme_prompt`): every game word with at least eight perfect partners among the game words by its
 *   dialect's rule, so rounds range over many more endings.
 *
 * Soranî is written as the course and the stories write it, with the Arabic ه for h; the games read it as ھ. As in
 * 1751000580000, a word already in the dictionary with the same spelling is flagged rather than added again and keeps
 * its senses, and the lists are literals so the migration means the same thing on every database. Every word here is
 * on the owner's native-speaker review list.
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

/** Kurmancî words the course and the decks teach, with the meaning they give. */
export const KMR_TAUGHT = [
  ['mih', 'noun', 'ewe'], ['dîk', 'noun', 'rooster'], ['beq', 'noun', 'frog'], ['mêş', 'noun', 'fly'], ['mêşhingiv', 'noun', 'bee'],
  ['rûn', 'noun', 'cooking oil, ghee'], ['xox', 'noun', 'peach'], ['mûz', 'noun', 'banana'], ['tû', 'noun', 'mulberry'], ['beh', 'noun', 'quince'],
  ['sîr', 'noun', 'garlic'], ['nok', 'noun', 'chickpeas'], ['dê', 'noun', 'mother'], ['kurxal', 'noun', 'cousin (mother’s brother’s son)'],
  ['keçmet', 'noun', 'cousin (father’s sister’s daughter)'], ['rû', 'noun', 'face'], ['por', 'noun', 'hair'], ['kum', 'noun', 'cap, hat'],
  ['piştên', 'noun', 'sash (worn at the waist)'], ['lîstikvan', 'noun', 'actor, player'], ['quntar', 'noun', 'mountainside, foothill'],
  ['pel', 'noun', 'leaf'], ['ax', 'noun', 'soil'], ['herî', 'noun', 'mud'], ['ba', 'noun', 'wind'], ['mij', 'noun', 'fog, mist'], ['pir', 'noun', 'bridge'],
  ['rê', 'noun', 'road, way'], ['tax', 'noun', 'neighbourhood'], ['rawestgeh', 'noun', 'stop, station'], ['mor', 'noun', 'purple'],
  ['porteqalî', 'adjective', 'orange (the colour)'], ['xwendekar', 'noun', 'student'], ['bawername', 'noun', 'certificate, diploma'],
  ['par', 'adverb', 'last year'], ['ciwanî', 'noun', 'youth (the time of being young)'], ['du', 'numeral', 'two'], ['sê', 'numeral', 'three'],
  ['sî', 'numeral', 'thirty'], ['nod', 'numeral', 'ninety'], ['aş', 'noun', 'mill'], ['rez', 'noun', 'vineyard'], ['ceh', 'noun', 'barley'],
  ['gom', 'noun', 'sheepfold'], ['gog', 'noun', 'ball'], ['dergevan', 'noun', 'goalkeeper'], ['bêr', 'noun', 'spade, shovel'], ['das', 'noun', 'sickle'],
  ['mix', 'noun', 'nail'], ['gel', 'noun', 'people, a nation'], ['gotegot', 'noun', 'rumour'], ['dêw', 'noun', 'giant, ogre'],
  ['mîr', 'noun', 'prince, lord'], ['şûr', 'noun', 'sword'], ['tac', 'noun', 'crown'], ['dilgiran', 'adjective', 'upset, hurt'],
  ['bextewarî', 'noun', 'happiness'], ['dilxweşî', 'noun', 'good mood, cheerfulness'], ['serbilind', 'adjective', 'proud'], ['tî', 'adjective', 'thirsty'],
  ['êş', 'noun', 'pain'], ['wêrekî', 'noun', 'courage'], ['nû', 'adjective', 'new'], ['pîr', 'adjective', 'old (of people)'],
  ['pîs', 'adjective', 'nasty, awful'], ['bêkêmasî', 'adjective', 'flawless, complete'], ['kevneşopî', 'adjective', 'traditional'],
  ['dilniya', 'adjective', 'sure, certain'], ['bêhiş', 'adjective', 'foolish, senseless'], ['şor', 'adjective', 'salty'], ['tûj', 'adjective', 'spicy, hot'],
  ['ked', 'noun', 'labour, effort'], ['sûc', 'noun', 'fault, blame'], ['zindan', 'noun', 'dungeon, prison'], ['ala', 'noun', 'flag'],
  ['hêstir', 'noun', 'mule'], ['aşxane', 'noun', 'kitchen'], ['darbir', 'noun', 'woodcutter'], ['masîgir', 'noun', 'fisherman'],
  ['bazirgan', 'noun', 'merchant, trader'], ['ajel', 'noun', 'animal'], ['niha', 'adverb', 'now'], ['dîsa', 'adverb', 'again'],
  ['zû', 'adverb', 'early; quickly'], ['carinan', 'adverb', 'sometimes'], ['rasterast', 'adverb', 'straight on'], ['firax', 'noun', 'dishes'],
  ['piştre', 'adverb', 'afterwards, later'], ['berdewam', 'adverb', 'continuously, on and on'],
  ['kûp', 'noun', 'jar, pot'], ['piyan', 'noun', 'glass (for tea)'], ['hingê', 'adverb', 'then, at that moment'], ['paşê', 'adverb', 'then, later'],
  ['yekser', 'adverb', 'at once, straight away'], ['kevirî', 'adjective', 'made of stone'], ['herwiha', 'adverb', 'also, likewise'],
  ['erk', 'noun', 'task, duty'], ['kêm', 'adjective', 'less, little'], ['agahdar', 'adjective', 'informed'], ['çarşem', 'noun', 'Wednesday'],
  ['duşem', 'noun', 'Monday'], ['în', 'noun', 'Friday'], ['kelecan', 'noun', 'excitement'], ['paşîn', 'adjective', 'last'], ['pêncşem', 'noun', 'Thursday'],
  ['pêşîn', 'adjective', 'first'], ['pîroz', 'adjective', 'blessed'], ['sêşem', 'noun', 'Tuesday'], ['şal', 'noun', 'trousers of the suit'],
  ['şapik', 'noun', 'jacket of the suit'], ['şaşî', 'noun', 'mistake'], ['şemî', 'noun', 'Saturday'], ['winda', 'adjective', 'lost'],
  ['xem', 'noun', 'worry'], ['xêr', 'noun', 'good, goodness'],
];

/** Kurmancî words the stories use, glossed here. */
export const KMR_STORY = [
  ['cuda', 'adjective', 'different, separate'], ['bedew', 'adjective', 'beautiful'], ['dîrok', 'noun', 'history'], ['cîhan', 'noun', 'world'],
  ['nêçîr', 'noun', 'hunt, hunting'], ['zemîn', 'noun', 'ground, floor'], ['dijmin', 'noun', 'enemy'], ['leşker', 'noun', 'soldier; army'],
  ['ferman', 'noun', 'order, decree'], ['rizgar', 'adjective', 'free, saved'], ['zordar', 'noun', 'tyrant'], ['şervan', 'noun', 'fighter'],
  ['rengîn', 'adjective', 'colourful'], ['xurt', 'adjective', 'strong'], ['tijî', 'adjective', 'full'], ['qels', 'adjective', 'weak'],
  ['sade', 'adjective', 'plain, simple'], ['jehr', 'noun', 'poison'], ['hilm', 'noun', 'breath, steam'], ['bang', 'noun', 'call, shout'],
  ['çand', 'noun', 'culture'], ['dolme', 'noun', 'dolma (stuffed vine leaves)'], ['meriv', 'noun', 'person, human being'],
  ['newal', 'noun', 'valley, ravine'], ['nazik', 'adjective', 'delicate, gentle'], ['nenas', 'adjective', 'unknown, stranger'],
  ['ziyan', 'noun', 'harm, damage'], ['zindî', 'adjective', 'alive'], ['hevok', 'noun', 'sentence'], ['laçik', 'noun', 'headscarf'],
  ['qelen', 'noun', 'bride price'], ['birîndar', 'adjective', 'wounded'], ['helbestvan', 'noun', 'poet'], ['şahid', 'noun', 'witness'],
  ['sêwî', 'noun', 'orphan'], ['seyr', 'adjective', 'strange'], ['qerf', 'noun', 'joke, mockery'], ['raz', 'noun', 'secret'], ['kok', 'noun', 'root'],
  ['maf', 'noun', 'right (a person’s right)'], ['kîn', 'noun', 'grudge, hatred'], ['dor', 'noun', 'turn; surroundings'], ['çep', 'adjective', 'left'],
  ['qul', 'noun', 'hole'], ['gor', 'noun', 'grave'], ['ken', 'noun', 'laugh, smile'], ['tov', 'noun', 'seed'], ['hûr', 'adjective', 'small, fine'],
  ['saz', 'noun', 'saz (long-necked lute)'], ['tas', 'noun', 'bowl'], ['şer', 'noun', 'war, fight'], ['şil', 'adjective', 'wet'],
  ['çal', 'noun', 'pit, hollow'], ['beg', 'noun', 'bey, lord'], ['cam', 'noun', 'glass, window pane'], ['kas', 'noun', 'glass, cup'],
  ['mis', 'noun', 'copper'], ['barût', 'noun', 'gunpowder'], ['êrîş', 'noun', 'attack'], ['xapînok', 'adjective', 'deceitful'],
  ['zîvîn', 'adjective', 'silver, made of silver'], ['kevirîn', 'adjective', 'made of stone'], ['jêrîn', 'adjective', 'lower'],
  ['navîn', 'adjective', 'middle'], ['sêyem', 'numeral', 'third'], ['hempa', 'noun', 'equal, match'], ['devkî', 'adjective', 'oral, spoken'],
  ['gîsin', 'noun', 'ploughshare'], ['pûlik', 'noun', 'stamp; scale (of a fish)'], ['dorpêç', 'noun', 'siege'], ['sûcdar', 'adjective', 'guilty'],
  ['gelêrî', 'adjective', 'folk, popular'], ['xwefiroş', 'noun', 'traitor'], ['hûrgilî', 'noun', 'detail'], ['derewîn', 'adjective', 'lying, false'],
  ['gundî', 'noun', 'villager'], ['gavan', 'noun', 'cowherd'], ['xatir', 'noun', 'sake; regard'], ['der', 'noun', 'place'],
  ['nexweşxane', 'noun', 'hospital'], ['dermanxane', 'noun', 'pharmacy'], ['pirtûkxane', 'noun', 'library'], ['şelale', 'noun', 'waterfall'],
  ['şelwar', 'noun', 'baggy trousers'], ['çaket', 'noun', 'jacket'], ['hemam', 'noun', 'bathhouse'], ['kebab', 'noun', 'kebab'], ['park', 'noun', 'park'],
  ['klaş', 'noun', 'woven cloth shoes'], ['eba', 'noun', 'cloak'], ['bend', 'noun', 'dam; bond'], ['koşk', 'noun', 'mansion, palace'],
  ['herêm', 'noun', 'region'], ['kêlek', 'noun', 'side'], ['rûpel', 'noun', 'page'], ['birc', 'noun', 'tower'], ['bijîşk', 'noun', 'doctor'],
  ['çerm', 'noun', 'skin, leather'], ['text', 'noun', 'throne; bed'], ['sedsal', 'noun', 'century'], ['nivîs', 'noun', 'writing, text'],
  ['alîkar', 'noun', 'helper'], ['hizir', 'noun', 'thought'], ['kurs', 'noun', 'course (of lessons)'], ['dîwan', 'noun', 'court, gathering hall'],
  ['têl', 'noun', 'wire, string'], ['germav', 'noun', 'hot spring'], ['mûm', 'noun', 'candle'], ['stêr', 'noun', 'star'],
  ['daxwaz', 'noun', 'request, wish'], ['bakur', 'noun', 'north'], ['başûr', 'noun', 'south'], ['nêçîrvan', 'noun', 'hunter'], ['balinde', 'noun', 'bird'],
  ['sîng', 'noun', 'chest, breast'], ['ocax', 'noun', 'hearth'], ['derdor', 'noun', 'surroundings'], ['komir', 'noun', 'coal'],
  ['comerd', 'adjective', 'generous'], ['piştrast', 'adjective', 'certain, sure'], ['parêzvan', 'noun', 'defender'], ['beş', 'noun', 'part, section'],
  ['civat', 'noun', 'community, gathering'], ['serdem', 'noun', 'era, age'], ['zanyar', 'noun', 'scholar'], ['muzîk', 'noun', 'music'],
  ['çewt', 'adjective', 'wrong, crooked'], ['motor', 'noun', 'motor, engine'], ['înternet', 'noun', 'internet'], ['kulm', 'noun', 'fist'],
  ['hilbijêr', 'noun', 'voter'], ['nêr', 'adjective', 'male'], ['ten', 'noun', 'body'], ['tam', 'noun', 'taste'], ['zor', 'noun', 'force; hard'],
];

/** Everyday Kurmancî words for the letters i and u, which no game word began with. */
export const KMR_EVERYDAY = [
  ['izin', 'noun', 'permission'], ['ilm', 'noun', 'knowledge, science'], ['umêd', 'noun', 'hope'], ['umêdewar', 'adjective', 'hopeful'],
  ['ustû', 'noun', 'neck'],
];

/** Soranî game words, with the meaning the deck or the course gives. */
export const CKB_GAME = [
  ['پشیلە', 'noun', 'cat'], ['سەگ', 'noun', 'dog'], ['ئەسپ', 'noun', 'horse'], ['ئێستر', 'noun', 'mule'], ['مانگا', 'noun', 'cow'], ['بزن', 'noun', 'goat'],
  ['مەڕ', 'noun', 'sheep'], ['بەرخ', 'noun', 'lamb'], ['مریشک', 'noun', 'hen'], ['کەڵەشێر', 'noun', 'rooster'], ['مراوی', 'noun', 'duck'],
  ['کۆتر', 'noun', 'pigeon, dove'], ['کەو', 'noun', 'partridge'], ['ورچ', 'noun', 'bear'], ['گورگ', 'noun', 'wolf'], ['ڕێوی', 'noun', 'fox'],
  ['شێر', 'noun', 'lion'], ['مشک', 'noun', 'mouse'], ['بۆق', 'noun', 'frog'], ['کیسەڵ', 'noun', 'tortoise'], ['وشتر', 'noun', 'camel'],
  ['هەنگ', 'noun', 'bee'], ['پەپوولە', 'noun', 'butterfly'], ['ئاسک', 'noun', 'deer'], ['سێو', 'noun', 'apple'], ['هەرمێ', 'noun', 'pear'],
  ['ترێ', 'noun', 'grapes'], ['شووتی', 'noun', 'watermelon'], ['کاڵەک', 'noun', 'melon'], ['گێلاس', 'noun', 'cherry'], ['قەیسی', 'noun', 'apricot'],
  ['قۆخ', 'noun', 'peach'], ['لیمۆ', 'noun', 'lemon'], ['مۆز', 'noun', 'banana'], ['هەڵووژە', 'noun', 'plum'], ['توو', 'noun', 'mulberry'],
  ['بەهێ', 'noun', 'quince'], ['گوێ', 'noun', 'ear'], ['لووت', 'noun', 'nose'], ['لێو', 'noun', 'lip'], ['دەست', 'noun', 'hand'], ['قاچ', 'noun', 'leg'],
  ['پەنجە', 'noun', 'finger'], ['ئەژنۆ', 'noun', 'knee'], ['برۆ', 'noun', 'eyebrow'], ['مێشک', 'noun', 'brain'], ['دەرگا', 'noun', 'door'],
  ['پەنجەرە', 'noun', 'window'], ['کلیل', 'noun', 'key'], ['کورسی', 'noun', 'chair'], ['مێز', 'noun', 'table'], ['ڕایەخ', 'noun', 'carpet, rug'],
  ['چرا', 'noun', 'lamp'], ['حەوشە', 'noun', 'yard, courtyard'], ['پلیکانە', 'noun', 'stairs'], ['ئاوێنە', 'noun', 'mirror'], ['کەوچک', 'noun', 'spoon'],
  ['چەقۆ', 'noun', 'knife'], ['پەرداخ', 'noun', 'drinking glass'], ['مەنجەڵ', 'noun', 'cooking pot'], ['تاوە', 'noun', 'frying pan'],
  ['قۆری', 'noun', 'teapot'], ['ساج', 'noun', 'saj (the domed griddle for bread)'], ['مەشکە', 'noun', 'goatskin churn'], ['نەخۆشخانە', 'noun', 'hospital'],
  ['بازاڕ', 'noun', 'market'], ['شەقام', 'noun', 'street'], ['پارک', 'noun', 'park'], ['چایخانە', 'noun', 'tea house, café'],
  ['قەڵا', 'noun', 'castle, fortress'], ['کتێبخانە', 'noun', 'library'], ['ئۆتۆمبێل', 'noun', 'car'], ['پاس', 'noun', 'bus'], ['فڕۆکە', 'noun', 'aeroplane'],
  ['پاسکیل', 'noun', 'bicycle'], ['تەکسی', 'noun', 'taxi'], ['کەشتی', 'noun', 'ship'], ['تراکتۆر', 'noun', 'tractor'], ['سەوز', 'adjective', 'green'],
  ['ڕەش', 'adjective', 'black'], ['سپی', 'adjective', 'white'], ['مۆر', 'noun', 'purple'], ['خۆڵەمێشی', 'noun', 'grey'], ['قاوەیی', 'noun', 'brown'],
  ['پرتەقاڵی', 'noun', 'orange (the colour)'], ['پەمەیی', 'noun', 'pink'], ['شاخ', 'noun', 'mountain'], ['گوڵ', 'noun', 'flower'], ['دەریا', 'noun', 'sea'],
  ['دەریاچە', 'noun', 'lake'], ['ئەستێرە', 'noun', 'star'], ['دۆڵ', 'noun', 'valley'], ['تاڤگە', 'noun', 'waterfall'], ['ئەشکەوت', 'noun', 'cave'],
  ['مێرگ', 'noun', 'meadow'], ['هەڵدێر', 'noun', 'cliff, precipice'], ['ڕەگ', 'noun', 'root'], ['گیا', 'noun', 'grass, plant'], ['گەڵا', 'noun', 'leaf'],
  ['بەفر', 'noun', 'snow'], ['ڕەشەبا', 'noun', 'storm'], ['بروسکە', 'noun', 'lightning'], ['تەرزە', 'noun', 'hail'], ['سەهۆڵ', 'noun', 'ice'],
  ['زەماوەند', 'noun', 'wedding'], ['ئاگر', 'noun', 'fire'], ['دیاری', 'noun', 'present, gift'], ['بووک', 'noun', 'bride'], ['زاوا', 'noun', 'bridegroom'],
  ['کولیچە', 'noun', 'kulîçe (a round festive biscuit)'], ['خەنە', 'noun', 'henna'], ['مامۆستا', 'noun', 'teacher'], ['پزیشک', 'noun', 'doctor'],
  ['نانەوا', 'noun', 'baker'], ['شۆفێر', 'noun', 'driver'], ['بەرگدروو', 'noun', 'tailor'], ['پۆلیس', 'noun', 'police officer'], ['ئاشپەز', 'noun', 'cook'],
  ['دەف', 'noun', 'frame drum'], ['دەهۆڵ', 'noun', 'big drum'], ['لاوک', 'noun', 'lawik (a sung tale of love or longing)'], ['لایەلایە', 'noun', 'lullaby'],
  ['چەپڵە', 'noun', 'clapping'], ['زوڕنا', 'noun', 'zurna (the shawm)'], ['کراس', 'noun', 'shirt, dress'], ['گۆرەوی', 'noun', 'sock'],
  ['پانتۆڵ', 'noun', 'trousers'], ['چاکەت', 'noun', 'jacket'], ['پشتێن', 'noun', 'belt, sash'], ['چاویلکە', 'noun', 'glasses'],
  ['ملوانکە', 'noun', 'necklace'], ['گوارە', 'noun', 'earring'], ['کەوا', 'noun', 'kewa (the long traditional coat)'],
  ['کلاش', 'noun', 'klash (hand-woven cotton shoes)'], ['عەبا', 'noun', 'cloak (a long, wide outer cloak)'], ['دایک', 'noun', 'mother'],
  ['باوک', 'noun', 'father'], ['برا', 'noun', 'brother'], ['خوشک', 'noun', 'sister'], ['داپیرە', 'noun', 'grandmother'],
  ['مام', 'noun', 'uncle (father’s brother)'], ['خاڵە', 'noun', 'aunt (mother’s sister)'], ['کوڕ', 'noun', 'son, boy'], ['نەوە', 'noun', 'grandchild'],
  ['ماست', 'noun', 'yoghurt'], ['هێلکە', 'noun', 'egg'], ['گۆشت', 'noun', 'meat'], ['برنج', 'noun', 'rice'], ['کەرە', 'noun', 'butter'],
  ['خوێ', 'noun', 'salt'], ['شەکر', 'noun', 'sugar'], ['زەیتوون', 'noun', 'olive'], ['گوێز', 'noun', 'walnut'],
  ['دۆڵمە', 'noun', 'dolma (stuffed vegetables and vine leaves)'], ['کەباب', 'noun', 'kebab'], ['شۆربا', 'noun', 'soup'], ['قاوە', 'noun', 'coffee'],
  ['ئێوارە', 'noun', 'evening'], ['نیوەڕۆ', 'noun', 'noon'], ['بەرەبەیان', 'noun', 'dawn'], ['هەفتە', 'noun', 'week'], ['پاییز', 'noun', 'autumn'],
  ['دوێنێ', 'adverb', 'yesterday'], ['ئەمڕۆ', 'adverb', 'today'], ['کاتژمێر', 'noun', 'hour; clock'], ['خولەک', 'noun', 'minute'],
  ['پار', 'adverb', 'last year'], ['چەکوش', 'noun', 'hammer'], ['بێڵ', 'noun', 'spade, shovel'], ['داس', 'noun', 'sickle'], ['پەت', 'noun', 'rope'],
  ['سەبەتە', 'noun', 'basket'], ['پەیژە', 'noun', 'ladder'], ['تۆپ', 'noun', 'ball'], ['زۆرانبازی', 'noun', 'wrestling'],
  ['پێشبڕکێ', 'noun', 'contest, race'], ['خەڵات', 'noun', 'prize'], ['سوارچاکی', 'noun', 'horse riding'], ['شەترەنج', 'noun', 'chess'],
  ['گۆڵپارێز', 'noun', 'goalkeeper'], ['یاریزان', 'noun', 'player'], ['گەنج', 'adjective', 'young person'], ['هاوڕێ', 'noun', 'friend'],
  ['دراوسێ', 'noun', 'neighbour'], ['درۆزن', 'noun', 'liar'], ['پیرێژن', 'noun', 'old woman'], ['دێو', 'noun', 'giant, ogre'], ['پاشا', 'noun', 'king'],
  ['شمشێر', 'noun', 'sword'], ['تاج', 'noun', 'crown'], ['گەنجینە', 'noun', 'treasure'], ['چیرۆکبێژ', 'noun', 'storyteller'],
  ['تینوو', 'adjective', 'thirsty'], ['برسی', 'adjective', 'hungry'], ['دڵتەنگ', 'adjective', 'sad, heavy-hearted'], ['ماندوو', 'adjective', 'tired'],
  ['تووڕە', 'noun', 'angry'], ['ترس', 'noun', 'fear'], ['شەرم', 'noun', 'shame, shyness'], ['ئازایەتی', 'noun', 'courage'], ['هیوا', 'noun', 'hope'],
  ['ڕاستگۆ', 'adjective', 'honest'], ['کۆڵەپشت', 'noun', 'backpack'], ['ڕاز', 'noun', 'secret'], ['زیندان', 'noun', 'dungeon, prison'],
  ['شکۆ', 'noun', 'dignity, honour'], ['سوێند', 'noun', 'oath'], ['زێڕ', 'noun', 'gold'], ['ئاڵا', 'noun', 'flag'], ['بەران', 'noun', 'ram'],
  ['کارژۆڵە', 'noun', 'kid (a young goat)'], ['قاز', 'noun', 'goose'], ['چۆلەکە', 'noun', 'little bird, sparrow'], ['ماسی', 'noun', 'fish'],
  ['غەزاڵ', 'noun', 'gazelle'], ['مێش', 'noun', 'fly'], ['گەنمەشامی', 'noun', 'maize, corn'], ['ڕۆن', 'noun', 'cooking oil, ghee'],
  ['ئارد', 'noun', 'flour'], ['هەویر', 'noun', 'dough'], ['کەشک', 'noun', 'dried curd'], ['شەربەت', 'noun', 'sherbet (a sweet cold drink)'],
  ['تەماتە', 'noun', 'tomato'], ['پەتاتە', 'noun', 'potato'], ['گێزەر', 'noun', 'carrot'], ['پیاز', 'noun', 'onion'], ['سیر', 'noun', 'garlic'],
  ['خەیار', 'noun', 'cucumber'], ['کەلەم', 'noun', 'cabbage'], ['کولەکە', 'noun', 'courgette, squash'], ['نیسک', 'noun', 'lentils'],
  ['نۆک', 'noun', 'chickpeas'], ['پونگ', 'noun', 'wild mint'], ['خوشکەزا', 'noun', 'niece, nephew (a sister’s child)'],
  ['ئامۆزا', 'noun', 'cousin (father’s brother’s son)'], ['خاڵۆزا', 'noun', 'cousin (mother’s brother’s son)'],
  ['پوورزا', 'noun', 'cousin (father’s sister’s daughter)'], ['سمێڵ', 'noun', 'moustache'], ['ناوچەوان', 'noun', 'forehead'],
  ['نینۆک', 'noun', 'fingernail'], ['سنگ', 'noun', 'chest'], ['پشت', 'noun', 'back (of the body)'], ['ئێسک', 'noun', 'bone'], ['خوێن', 'noun', 'blood'],
  ['فرمێسک', 'noun', 'tear (from the eye)'], ['قایش', 'noun', 'belt'], ['دەسماڵ', 'noun', 'handkerchief'], ['خانوو', 'noun', 'house'],
  ['دەروازە', 'noun', 'gate'], ['نهۆم', 'noun', 'floor, storey'], ['حەمام', 'noun', 'bathroom'], ['لێفە', 'noun', 'quilt'], ['لباد', 'noun', 'felt rug'],
  ['سۆپا', 'noun', 'stove'], ['شووشە', 'noun', 'bottle, jar'], ['قوتوو', 'noun', 'box, tin'], ['سەلاجە', 'noun', 'fridge'],
  ['شیردۆش', 'noun', 'milkmaid (who milks the flock at the pasture)'], ['دادوەر', 'noun', 'judge'], ['پارێزەر', 'noun', 'lawyer'],
  ['فرۆشیار', 'noun', 'seller'], ['وەستا', 'noun', 'craftsman, builder'], ['کرێکار', 'noun', 'worker'], ['وەرگێڕ', 'noun', 'translator'],
  ['گۆرانیبێژ', 'noun', 'singer'], ['دەنگبێژ', 'noun', 'dengbêj (a singer of the old sung tales)'], ['هونەرمەند', 'noun', 'artist'],
  ['وێنەگر', 'noun', 'photographer'], ['بەڕێوەبەر', 'noun', 'director, head (of an office or a school)'], ['دەشت', 'noun', 'plain (flat land)'],
  ['کێڵگە', 'noun', 'field'], ['بنار', 'noun', 'mountainside, foothills'], ['نەمام', 'noun', 'sapling'], ['قوڕ', 'noun', 'mud'], ['زەوی', 'noun', 'ground'],
  ['مانگ', 'noun', 'moon'], ['دڵۆپ', 'noun', 'drop (of water)'], ['گەرما', 'noun', 'warmth, heat'], ['مۆزەخانە', 'noun', 'museum'],
  ['شانۆ', 'noun', 'theatre'], ['ڕێگا', 'noun', 'road, way'], ['گۆڕەپان', 'noun', 'square (in a town)'], ['ناوەند', 'noun', 'centre'],
  ['گەڕەک', 'noun', 'neighbourhood'], ['وێستگە', 'noun', 'stop, station'], ['هاتوچۆ', 'noun', 'traffic, coming and going'], ['مینیپاس', 'noun', 'minibus'],
  ['ماتۆڕ', 'noun', 'motorbike'], ['بارهەڵگر', 'noun', 'lorry, truck'], ['زێڕین', 'noun', 'golden'], ['کتێب', 'noun', 'book'], ['پێنووس', 'noun', 'pen'],
  ['سڕەوە', 'noun', 'eraser'], ['ڕاستە', 'noun', 'ruler'], ['جانتا', 'noun', 'bag, schoolbag'], ['قوتابی', 'noun', 'student'],
  ['هاوپۆل', 'noun', 'classmate'], ['پۆل', 'noun', 'class (the group, the room)'], ['وانە', 'noun', 'lesson'], ['پرسیار', 'noun', 'question'],
  ['وەڵام', 'noun', 'answer'], ['پیت', 'noun', 'letter (of the alphabet)'], ['لیست', 'noun', 'list'], ['بابەت', 'noun', 'subject, topic'],
  ['بڕوانامە', 'noun', 'certificate, diploma'], ['زانیاری', 'noun', 'information'], ['فێربوون', 'noun', 'learning'], ['ڕۆژ', 'noun', 'day'],
  ['شەو', 'noun', 'night'], ['سبەینێ', 'noun', 'tomorrow'], ['منداڵی', 'noun', 'childhood'], ['گەنجی', 'noun', 'youth (the time of being young)'],
  ['سەرەتا', 'noun', 'beginning'], ['کۆتایی', 'noun', 'end'], ['یەک', 'numeral', 'one'], ['دوو', 'numeral', 'two'], ['چوار', 'numeral', 'four'],
  ['پێنج', 'numeral', 'five'], ['شەش', 'numeral', 'six'], ['حەوت', 'numeral', 'seven'], ['هەشت', 'numeral', 'eight'], ['یازدە', 'numeral', 'eleven'],
  ['دوازدە', 'numeral', 'twelve'], ['سیازدە', 'numeral', 'thirteen'], ['چواردە', 'numeral', 'fourteen'], ['پازدە', 'numeral', 'fifteen'],
  ['شازدە', 'numeral', 'sixteen'], ['حەڤدە', 'numeral', 'seventeen'], ['هەژدە', 'numeral', 'eighteen'], ['نۆزدە', 'numeral', 'nineteen'],
  ['بیست', 'numeral', 'twenty'], ['پەنجا', 'numeral', 'fifty'], ['شەست', 'numeral', 'sixty'], ['حەفتا', 'numeral', 'seventy'],
  ['هەشتا', 'numeral', 'eighty'], ['نەوەد', 'numeral', 'ninety'], ['سەد', 'numeral', 'a hundred'], ['هەزار', 'numeral', 'a thousand'],
  ['نیو', 'numeral', 'half'], ['چارەک', 'numeral', 'a quarter'], ['ئاش', 'noun', 'mill'], ['ڕەز', 'noun', 'vineyard'],
  ['بەرهەم', 'noun', 'harvest, produce'], ['گەنم', 'noun', 'wheat'], ['گوڵەگەنم', 'noun', 'ear of wheat'], ['جۆخین', 'noun', 'threshing floor'],
  ['مێگەل', 'noun', 'flock'], ['گەوڕ', 'noun', 'sheepfold'], ['ئاخوڕ', 'noun', 'stable'], ['ڕەشماڵ', 'noun', 'tent (of the herders at the summer pasture)'],
  ['هێزم', 'noun', 'firewood'], ['شادی', 'noun', 'joy, festivity'], ['پیرۆزبایی', 'noun', 'congratulations'],
  ['بەیت', 'noun', 'kilam (a dengbêj’s sung tale)'], ['ئاواز', 'noun', 'tune, melody'], ['کۆپلە', 'noun', 'verse, stanza'], ['دەنگ', 'noun', 'voice, sound'],
  ['هەلهەلە', 'noun', 'ululation (the women’s joyful trill)'], ['سندووق', 'noun', 'box, chest'], ['تەلەفۆن', 'noun', 'phone'],
  ['کۆمپیوتەر', 'noun', 'computer'], ['تەلەفزیۆن', 'noun', 'television'], ['ڕادیۆ', 'noun', 'radio'], ['وێنە', 'noun', 'picture, photo'],
  ['نامە', 'noun', 'letter (that you post)'], ['زەرف', 'noun', 'envelope'], ['کاغەز', 'noun', 'paper'], ['گوونی', 'noun', 'sack'],
  ['گوێگر', 'noun', 'listener'], ['گەل', 'noun', 'people, a nation'], ['ببورە', 'noun', 'sorry, excuse me'], ['وشە', 'noun', 'word'],
  ['گاڵتە', 'noun', 'joke'], ['پەیام', 'noun', 'message'], ['پێشنیار', 'noun', 'proposal, offer'], ['ڕاستی', 'noun', 'truth'], ['درۆ', 'noun', 'lie'],
  ['ئامۆژگاری', 'noun', 'advice'], ['بەڵێن', 'noun', 'promise'], ['گلەیی', 'noun', 'complaint'], ['دەنگۆ', 'noun', 'rumour'], ['مانا', 'noun', 'meaning'],
  ['بێدەنگی', 'noun', 'silence'], ['ماڵئاوایی', 'noun', 'farewell'], ['دڵخۆش', 'adjective', 'glad, pleased'], ['خەمبار', 'noun', 'sad'],
  ['دڵگران', 'noun', 'upset, hurt'], ['دڵشکاو', 'noun', 'heartbroken'], ['تووڕەیی', 'noun', 'anger'], ['هیوادار', 'noun', 'hopeful'],
  ['باوەڕ', 'noun', 'trust; belief'], ['بەختەوەری', 'noun', 'happiness'], ['خۆشی', 'noun', 'joy'], ['دڵخۆشی', 'noun', 'good mood, cheerfulness'],
  ['خۆشەویستی', 'noun', 'love'], ['ئارام', 'adjective', 'calm'], ['ڕازی', 'adjective', 'content, agreeing'], ['سەربەرز', 'noun', 'proud'],
  ['سەرسام', 'adjective', 'amazed'], ['بێزار', 'noun', 'bored, fed up'], ['دڵگەرمی', 'noun', 'enthusiasm, warm-heartedness'], ['خەون', 'noun', 'dream'],
  ['باش', 'adjective', 'good, well'], ['خۆش', 'noun', 'nice, pleasant'], ['گەورە', 'adjective', 'big'], ['بچووک', 'adjective', 'small'],
  ['درێژ', 'adjective', 'long'], ['کورت', 'adjective', 'short'], ['بەرز', 'noun', 'high, tall'], ['نزم', 'noun', 'low'], ['قورس', 'noun', 'heavy'],
  ['سووک', 'adjective', 'light (not heavy)'], ['قووڵ', 'noun', 'deep'], ['نزیک', 'adjective', 'near'], ['نوێ', 'noun', 'new'],
  ['کۆن', 'adjective', 'old (of things)'], ['پاک', 'noun', 'clean'], ['پیس', 'noun', 'dirty'], ['ناخۆش', 'noun', 'nasty, awful'],
  ['تاریک', 'adjective', 'dark'], ['ڕووناک', 'noun', 'bright, light'], ['گەرم', 'adjective', 'hot, warm'], ['سارد', 'adjective', 'cold'],
  ['بەتاڵ', 'adjective', 'empty'], ['تێر', 'noun', 'full (after eating)'], ['کراوە', 'adjective', 'open'], ['داخراو', 'adjective', 'closed'],
  ['دژوار', 'noun', 'difficult'], ['بەهێز', 'adjective', 'strong'], ['بێهێز', 'noun', 'weak'], ['لاواز', 'adjective', 'thin, frail'],
  ['نەرم', 'adjective', 'soft, gentle'], ['بێدەنگ', 'adjective', 'quiet'], ['ڕاست', 'adjective', 'true, right'], ['هەڵە', 'adjective', 'wrong'],
  ['کێوی', 'adjective', 'wild'], ['ناودار', 'adjective', 'famous'], ['پێویست', 'adjective', 'necessary'], ['قەدەغە', 'adjective', 'forbidden'],
  ['شاراوە', 'noun', 'hidden'], ['بێکۆتایی', 'noun', 'endless'], ['نەریتی', 'noun', 'traditional'], ['ڕوون', 'noun', 'clear (of water or sky)'],
  ['زیرەک', 'noun', 'clever'], ['زانا', 'adjective', 'wise, learned'], ['وریا', 'noun', 'alert, careful'], ['ئازا', 'noun', 'brave'],
  ['دلێر', 'noun', 'brave, gallant'], ['ترسنۆک', 'adjective', 'cowardly; a coward'], ['میهرەبان', 'noun', 'kind'], ['دڵسۆز', 'noun', 'loyal'],
  ['خۆبەخش', 'noun', 'willing, a volunteer'], ['گاڵتەچی', 'noun', 'funny; a joker'], ['بەرپرسیار', 'noun', 'responsible'],
  ['بێتاوان', 'adjective', 'innocent'], ['توند', 'noun', 'stern, strict'], ['ڕەوان', 'noun', 'fluent'], ['دڵنیا', 'noun', 'sure, certain'],
  ['نەفام', 'noun', 'foolish, senseless'], ['ترش', 'noun', 'sour'], ['تاڵ', 'adjective', 'bitter'], ['سوێر', 'noun', 'salty'], ['تیژ', 'noun', 'spicy, hot'],
  ['تازە', 'noun', 'fresh'], ['بێتام', 'adjective', 'tasteless'], ['بۆن', 'noun', 'smell'], ['نەخۆش', 'noun', 'ill'], ['ساغ', 'noun', 'healthy, well'],
  ['نەخۆشی', 'noun', 'illness'], ['حەب', 'noun', 'pill'], ['دەرزی', 'noun', 'injection; needle'], ['برین', 'noun', 'wound'], ['کۆکە', 'noun', 'cough'],
  ['سەرئێشە', 'noun', 'headache'], ['سکئێشە', 'noun', 'stomach ache'], ['گەشت', 'noun', 'trip, journey'], ['گەشتیار', 'noun', 'tourist'],
  ['ڕێبوار', 'noun', 'passenger, traveller'], ['بلیت', 'noun', 'ticket'], ['پاسپۆرت', 'noun', 'passport'], ['فڕۆکەخانە', 'noun', 'airport'],
  ['ئوتێل', 'noun', 'hotel'], ['سەردان', 'noun', 'visit'], ['دووری', 'noun', 'distance'], ['نەخشە', 'noun', 'map'], ['ئامانج', 'noun', 'goal, aim'],
  ['بەرنامە', 'noun', 'programme, plan'], ['کۆبوونەوە', 'noun', 'meeting, council'], ['دەرفەت', 'noun', 'opportunity, chance'], ['ئەنجام', 'noun', 'result'],
  ['ئەزموون', 'noun', 'experience'], ['هەنگاو', 'noun', 'step'], ['ڕەنج', 'noun', 'labour, effort'], ['گرێبەست', 'noun', 'contract, agreement'],
  ['کێشە', 'noun', 'problem'], ['چارەسەر', 'noun', 'solution'], ['پێشکەوتن', 'noun', 'progress'], ['بارودۆخ', 'noun', 'situation, condition'],
  ['سەرکەوتن', 'noun', 'success'], ['تاوان', 'noun', 'fault, blame'], ['بەرەکەت', 'noun', 'blessing, plenty'],
  ['برایەتی', 'noun', 'brotherhood, fellowship'], ['یادگار', 'noun', 'memory, keepsake'], ['هاوڕێیەتی', 'noun', 'friendship'],
  ['نەریت', 'noun', 'tradition'], ['داب', 'noun', 'custom'], ['میرات', 'noun', 'heritage'], ['وەچە', 'noun', 'generation'], ['ڕێزگرتن', 'noun', 'respect'],
  ['شەونشینی', 'noun', 'a winter evening of stories by the fire'], ['نرخ', 'noun', 'price, value'], ['حیساب', 'noun', 'bill'], ['قەرز', 'noun', 'debt'],
  ['کرێ', 'noun', 'rent'], ['مووچە', 'noun', 'salary'], ['کیلۆ', 'noun', 'kilo'], ['بەخۆڕایی', 'noun', 'free (of charge)'], ['قازانج', 'noun', 'profit'],
  ['ڕووداو', 'noun', 'event'], ['بەسەرهات', 'noun', 'adventure, what happened to someone'], ['فێڵ', 'noun', 'trick'], ['نهێنی', 'noun', 'secret'],
  ['جادوو', 'noun', 'magic spell'], ['مەتەڵ', 'noun', 'riddle'], ['وڵات', 'noun', 'country, homeland'], ['سنوور', 'noun', 'border'],
  ['پایتەخت', 'noun', 'capital (city)'], ['کیشوەر', 'noun', 'continent'], ['هەسارە', 'noun', 'planet'], ['ئۆقیانووس', 'noun', 'ocean'],
  ['نەتەوە', 'noun', 'nation'], ['چێشتخانە', 'noun', 'kitchen'], ['گوند', 'noun', 'village'], ['قوتابخانە', 'noun', 'school'],
  ['گەرماو', 'noun', 'bathhouse (hammam)'], ['کوێستان', 'noun', 'summer pasture in the mountains'], ['داربڕ', 'noun', 'woodcutter'], ['خۆر', 'noun', 'sun'],
  ['فنجان', 'noun', 'cup'], ['گوریس', 'noun', 'rope'], ['خێوەت', 'noun', 'tent'], ['نوێن', 'noun', 'bed, bedding'], ['باخچە', 'noun', 'garden, orchard'],
  ['چیا', 'noun', 'mountain'], ['کۆڵان', 'noun', 'street'], ['ماسیگر', 'noun', 'fisherman'], ['بازرگان', 'noun', 'merchant, trader'],
  ['گوڵەباخ', 'noun', 'rose'], ['خۆڵ', 'noun', 'soil, earth'], ['تاشەبەرد', 'noun', 'cliff, big rock'], ['دووکەڵ', 'noun', 'smoke'],
  ['ئاژەڵ', 'noun', 'animal'], ['ئاژۆکار', 'noun', 'driver'], ['یارمەتی', 'noun', 'help'], ['ئامادە', 'adjective', 'ready'], ['چێشتلێنەر', 'noun', 'cook'],
  ['خاک', 'noun', 'soil'], ['زریان', 'noun', 'storm'], ['متمانە', 'noun', 'trust'], ['باخ', 'noun', 'garden'], ['بەردەوام', 'adverb', 'on and on'],
  ['پشوو', 'noun', 'holiday'], ['بەختەوەر', 'adjective', 'happy'], ['بێهاوتا', 'adjective', 'unique'], ['پشوودرێژ', 'adjective', 'patient'],
  ['دڵخواز', 'adjective', 'favourite'], ['برووسکە', 'noun', 'lightning'], ['ڕابردوو', 'adjective', 'last'], ['جار', 'noun', 'time'],
  ['جەژن', 'noun', 'festival'], ['چیرۆک', 'noun', 'story'], ['کات', 'noun', 'time'], ['دەنگخۆش', 'adjective', 'with a fine voice'],
  ['درەنگ', 'adjective', 'late'], ['هەل', 'noun', 'opportunity'], ['ڕێگە', 'noun', 'way, road; permission'], ['خوێندنگە', 'noun', 'school'],
  ['ئەفسانە', 'noun', 'legend'], ['ئەرک', 'noun', 'task'], ['میوە', 'noun', 'fruit'], ['دەفر', 'noun', 'dishes'], ['گەرمی', 'noun', 'warmth'],
  ['گرنگ', 'adjective', 'important'], ['گاڵتەجاڕ', 'adjective', 'funny'], ['هەروەها', 'adverb', 'also'], ['هەست', 'noun', 'feeling'],
  ['هاوبەش', 'adjective', 'shared'], ['شایان', 'adjective', 'worthwhile'], ['هێز', 'noun', 'strength'], ['وشیار', 'adjective', 'awake'],
  ['ئەمساڵ', 'adverb', 'this year'], ['کاریلە', 'noun', 'kid (a young goat)'], ['کچۆڵە', 'noun', 'young girl'], ['کەس', 'noun', 'person'],
  ['بەردین', 'adjective', 'made of stone'], ['لەش', 'noun', 'body'], ['یاری', 'noun', 'game'], ['خێزان', 'noun', 'family'],
  ['سەرسوڕماو', 'adjective', 'amazed'], ['میوانداری', 'noun', 'hospitality'], ['مینیبوس', 'noun', 'minibus'], ['ئێستا', 'adverb', 'now'],
  ['نیگەران', 'adjective', 'worried, anxious'], ['دەنگوباس', 'noun', 'news'], ['پارە', 'noun', 'money'], ['پەڕتووک', 'noun', 'book'],
  ['پشتوێن', 'noun', 'sash'], ['پیاڵە', 'noun', 'glass (for tea)'], ['ئاهەنگ', 'noun', 'celebration'], ['پیشە', 'noun', 'profession'],
  ['پلان', 'noun', 'plan'], ['بیرۆکە', 'noun', 'thought'], ['ڕەنگ', 'noun', 'colour'], ['ڕۆڵ', 'noun', 'role'], ['سەرکەوتوو', 'adjective', 'successful'],
  ['سۆبە', 'noun', 'stove'], ['ڕانک', 'noun', 'trousers of the suit'], ['چۆغە', 'noun', 'jacket of the suit'], ['شەرمن', 'adjective', 'shy'],
  ['تایبەت', 'adjective', 'special'], ['تەندروستی', 'noun', 'health'], ['تەنک', 'adjective', 'thin'], ['تورەکە', 'noun', 'sack'],
  ['وێران', 'adjective', 'ruined'], ['خەو', 'noun', 'sleep'], ['خوارزا', 'noun', 'niece'], ['خاوەن', 'noun', 'owner'],
  ['یەکسەر', 'adverb', 'at once, straight away'], ['زیرەکی', 'noun', 'cleverness'], ['زۆزان', 'noun', 'summer pasture'], ['زوو', 'adverb', 'early'],
];

/** Soranî words accepted as guesses but never set: [headword, part of speech, English meaning or null]. */
export const CKB_GUESSES = [
  ['قژ', 'noun', 'hair'], ['مل', 'noun', 'neck'], ['سک', 'noun', 'belly'], ['دڵ', 'noun', 'heart'], ['سفرە', 'noun', 'the cloth a meal is laid on'],
  ['دەرمانخانە', 'noun', 'pharmacy'], ['نانەواخانە', 'noun', 'bakery'], ['پەلکەزێڕینە', 'noun', 'rainbow'],
  ['نەورۆز', 'noun', 'Newroz (the Kurdish new year, 21 March)'], ['هەڵپەڕکێ', 'noun', 'the Kurdish circle dance'],
  ['ئەنگوستیلە', 'noun', 'ring (worn on the finger)'], ['جامانە', 'noun', 'the fringed head scarf'], ['کچ', 'noun', 'daughter, girl'], ['چا', 'noun', 'tea'],
  ['دۆ', 'noun', 'ayran (salted yoghurt drink)'], ['ژن', 'noun', 'woman'], ['دز', 'noun', 'thief'], ['ئامەد', 'noun', 'Amed (Diyarbakır)'],
  ['هەولێر', 'noun', 'Hewlêr (Erbil)'], ['سلێمانی', 'noun', 'Silêmanî (Sulaymaniyah)'], ['کەرکووک', 'noun', 'Kerkûk (Kirkuk)'], ['دهۆک', 'noun', 'Duhok'],
  ['زاخۆ', 'noun', 'Zaxo (Zakho)'], ['قامیشلۆ', 'noun', 'Qamişlo (Qamishli)'], ['کۆبانێ', 'noun', 'Kobanî'], ['عەفرین', 'noun', 'Efrîn (Afrin)'],
  ['مەهاباد', 'noun', 'Mehabad (Mahabad)'], ['سنە', 'noun', 'Sine (Sanandaj)'], ['وان', 'noun', 'Wan (Van), the city by its lake'],
  ['دیجلە', 'noun', 'the river Dîcle (Tigris)'], ['فورات', 'noun', 'the river Ferat (Euphrates)'], ['زاگرۆس', 'noun', 'the Zagros mountains'],
  ['جوودی', 'noun', 'Mount Cûdî (Judi)'], ['ئاگری', 'noun', 'Mount Agirî (Ararat)'], ['کاوە', 'noun', 'Kawa (the blacksmith of the Newroz legend)'],
  ['شاماران', 'noun', 'Şahmaran (the queen of the snakes)'], ['مەم', 'noun', 'Mem (of Mem and Zîn)'], ['زین', 'noun', 'Zîn (of Mem and Zîn)'],
  ['سیابەند', 'noun', 'Siyabend (of Siyabend and Xecê)'], ['خەجێ', 'noun', 'Xecê (of Siyabend and Xecê)'],
  ['دمدم', 'noun', 'Dimdim (the fortress of the legend)'], ['پێ', 'noun', 'foot'], ['بان', 'noun', 'the flat roof'], ['ڕۆژنامەنووس', 'noun', 'journalist'],
  ['با', 'noun', 'wind'], ['سەرما', 'noun', 'the cold'], ['هەلیکۆپتەر', 'noun', 'helicopter'], ['تاقیکردنەوە', 'noun', 'exam'],
  ['دووشەممە', 'noun', 'Monday'], ['سێشەممە', 'noun', 'Tuesday'], ['چوارشەممە', 'noun', 'Wednesday'], ['پێنجشەممە', 'noun', 'Thursday'],
  ['هەینی', 'noun', 'Friday'], ['شەممە', 'noun', 'Saturday'], ['یەکشەممە', 'noun', 'Sunday'], ['شوبات', 'noun', 'February'], ['ئازار', 'noun', 'March'],
  ['نیسان', 'noun', 'April'], ['ئایار', 'noun', 'May'], ['حوزەیران', 'noun', 'June'], ['تەممووز', 'noun', 'July'], ['ئاب', 'noun', 'August'],
  ['ئەیلوول', 'noun', 'September'], ['پێرێ', 'adverb', 'the day before yesterday'], ['دووسبەی', 'adverb', 'the day after tomorrow'],
  ['داهاتوو', 'noun', 'the future'], ['سێ', 'numeral', 'three'], ['نۆ', 'numeral', 'nine'], ['دە', 'numeral', 'ten'], ['سی', 'numeral', 'thirty'],
  ['چل', 'numeral', 'forty'], ['جۆ', 'noun', 'barley'], ['سڵاو', 'particle', 'hello'], ['سوپاس', 'particle', 'thanks'],
  ['کوردی', 'noun', 'Kurdish (the language)'], ['ڕاکردن', 'verb', 'to run'], ['کەوتن', 'verb', 'to fall; to go in'],
  ['دابەزین', 'verb', 'to go down, to get off'], ['وەستان', 'verb', 'to stop; to wait'], ['گریان', 'verb', 'to cry'], ['پێکەنین', 'verb', 'to laugh'],
  ['خەوتن', 'verb', 'to sleep'], ['سەماکردن', 'verb', 'to dance'], ['بیرکردنەوە', 'verb', 'to think'], ['هەڵبژاردن', 'verb', 'to choose'],
  ['گۆڕین', 'verb', 'to change'], ['بەردەوامبوون', 'verb', 'to continue, to keep going'], ['شاردنەوە', 'verb', 'to hide'], ['فریودان', 'verb', 'to trick'],
  ['پاراستن', 'verb', 'to guard, to protect'], ['دروستکردن', 'verb', 'to make, to build'], ['ڕازاندنەوە', 'verb', 'to decorate'],
  ['چاندن', 'verb', 'to plant'], ['دوورین', 'verb', 'to sew'], ['ناردن', 'verb', 'to send'], ['لێدان', 'verb', 'to beat (of the heart)'],
  ['ژەنین', 'verb', 'to play (an instrument)'], ['هەڵکردن', 'verb', 'to light (a fire)'], ['ئێشان', 'verb', 'to hurt'],
  ['سوپاسگوزار', 'adjective', 'grateful, thankful'], ['پڕ', 'adjective', 'full (of something)'], ['بێکەموکووڕی', 'noun', 'flawless, complete'],
  ['میوانپەروەر', 'adjective', 'hospitable'], ['تا', 'noun', 'fever'], ['ئامادەکاری', 'noun', 'preparations'],
  ['چاوپێکەوتن', 'noun', 'a meeting (of two people)'], ['میواندارێتی', 'noun', 'hospitality'], ['دەستخۆش', 'noun', 'well done!'], ['یان', 'pronoun', 'or'],
  ['واتە', 'conjunction', 'that is'], ['هێنان', 'verb', 'to bring'], ['بەڵێ', 'particle', 'yes'], ['پێشتر', 'adverb', 'before'], ['بەس', 'adverb', 'enough'],
  ['زیاتر', 'adverb', 'more'], ['بیستن', 'verb', 'to hear'], ['بوون', 'verb', 'to be, to become'], ['چۆن', 'pronoun', 'how'],
  ['چەند', 'pronoun', 'how many'], ['چی', 'pronoun', 'what'], ['بۆچی', 'pronoun', 'why'], ['چونکە', 'conjunction', 'because'], ['چوون', 'verb', 'to go'],
  ['دان', 'verb', 'to give'], ['دانان', 'verb', 'to put'], ['دروون', 'verb', 'to sew'], ['بینین', 'verb', 'to see'], ['دۆشین', 'verb', 'to milk'],
  ['ئەگەر', 'conjunction', 'if'], ['ئێمە', 'pronoun', 'we'], ['ئەو', 'pronoun', 'he, she, it'], ['فەرموو', 'particle', 'here you are'],
  ['فرۆشتن', 'verb', 'to sell'], ['زۆر', 'adjective', 'very, a lot, many'], ['ئاخۆ', 'adverb', 'I wonder'], ['گەیشتن', 'verb', 'to arrive'],
  ['گرتن', 'verb', 'to take, to hold'], ['گوتن', 'verb', 'to say'], ['هاتن', 'verb', 'to come'], ['هەبوون', 'verb', 'to be, to exist'],
  ['توانەوە', 'verb', 'to melt'], ['هەموو', 'pronoun', 'all, everyone'], ['هەڵگرتن', 'verb', 'to carry'], ['هیچ', 'adverb', '(not) at all'],
  ['ئێوە', 'pronoun', 'you (all)'], ['کەواتە', 'noun', 'so'], ['خوارەوە', 'adverb', 'down'], ['لە', 'preposition', 'from, in'],
  ['سەرەوە', 'adverb', 'up, upstairs'], ['توانین', 'verb', 'can'], ['کەی', 'pronoun', 'when'], ['کردن', 'verb', 'to do'], ['کڕین', 'verb', 'to buy'],
  ['کێ', 'pronoun', 'who'], ['کام', 'pronoun', 'which'], ['کە', 'conjunction', 'that, which'], ['بەڵام', 'conjunction', 'but'],
  ['بۆیە', 'conjunction', 'so'], ['مانەوە', 'verb', 'to stay'], ['وەک', 'preposition', 'like, as'], ['ڕوانین', 'verb', 'to look'],
  ['نووسین', 'verb', 'to write'], ['پرسین', 'verb', 'to ask'], ['دوای', 'preposition', 'after'], ['ڕوودان', 'verb', 'to happen'],
  ['هەستان', 'verb', 'to get up'], ['ڕاستەوڕاست', 'adverb', 'straight on'], ['دانیشتن', 'verb', 'to sit'], ['سووتاندن', 'verb', 'to burn'],
  ['شوشتن', 'verb', 'to wash'], ['تەنها', 'adverb', 'only'], ['تر', 'particle', 'more, -er'], ['ترسان', 'verb', 'to be afraid'], ['شت', 'noun', 'thing'],
  ['تۆ', 'pronoun', 'you'], ['گەڕانەوە', 'verb', 'to return'], ['گێڕانەوە', 'verb', 'to tell (a story)'], ['کردنەوە', 'verb', 'to open'],
  ['خواردنەوە', 'verb', 'to drink'], ['ئێرە', 'adverb', 'here'], ['ئای', 'particle', 'oh!'], ['ون', 'adjective', 'lost'], ['ئەوێ', 'adverb', 'there'],
  ['خواردن', 'noun', 'food; to eat'], ['خۆ', 'pronoun', 'own (my, your, his…)'], ['خوا', 'noun', 'God'], ['ویستن', 'verb', 'to want'],
  ['هی', 'pronoun', 'the one (of)'], ['زانین', 'verb', 'to know'], ['ماڵەوە', 'noun', null], ['لەناکاو', 'adverb', 'suddenly'], ['خاڵی', 'adjective', null],
  ['هێرۆ', 'noun', null], ['مێو', 'noun', null], ['پوورە', 'noun', null], ['ڕیز', 'noun', null], ['پێش', 'adverb', null], ['دەزوو', 'noun', null],
  ['کوێ', 'adverb', null], ['خێرا', 'adjective', null], ['خوار', 'adjective', null], ['خوڕ', 'adjective', null], ['زانکۆ', 'noun', null],
  ['مۆبایل', 'noun', null], ['مێژوو', 'noun', null], ['شوێن', 'noun', null], ['زیندوو', 'noun', null], ['سەیر', 'adjective', null],
  ['نامۆ', 'adjective', null], ['ئیتر', 'adverb', null], ['شۆڕ', 'adverb', null], ['کۆشک', 'noun', null], ['چرپە', 'noun', null], ['هەڵگەڕان', 'verb', null],
  ['ئازادی', 'noun', null], ['بەپێی', 'adverb', null], ['باو', 'noun', null], ['سەرباز', 'noun', null], ['ڕۆیشتن', 'verb', null], ['باوەش', 'noun', null],
  ['مس', 'noun', null], ['باریک', 'adjective', null], ['زیوین', 'adjective', null], ['دیو', 'noun', null], ['وشک', 'adjective', null],
  ['جاران', 'adverb', null], ['کاسە', 'noun', null], ['بڵاو', 'adjective', null], ['هەڵم', 'noun', null], ['زیان', 'noun', null],
  ['چاک', 'adjective', 'good'], ['پەلە', 'noun', null], ['میری', 'noun', null], ['ناسک', 'adjective', null], ['بەردەم', 'adjective', null],
  ['سێبەر', 'noun', null], ['هەڵات', 'noun', null], ['مۆم', 'noun', null], ['ئاشکرا', 'adjective', null], ['بڵێسە', 'noun', null],
  ['لەوانەیە', 'adverb', null], ['ئازاد', 'adjective', null], ['شیوەن', 'noun', null], ['ئەوین', 'noun', null], ['لەت', 'noun', null],
  ['مردن', 'verb', null], ['هەتیو', 'noun', null], ['هەڵاتن', 'verb', null], ['گیر', 'noun', null], ['لق', 'noun', null], ['جیاواز', 'adjective', null],
  ['ئاسن', 'noun', null], ['تەنانەت', 'adverb', null], ['دوژمن', 'noun', null], ['سۆرانی', 'noun', null], ['عەرەبی', 'noun', null], ['لم', 'noun', null],
  ['سفر', 'numeral', null], ['کەچی', 'adverb', null], ['کل', 'adjective', null], ['ڕۆژژمێر', 'noun', null], ['خاڵۆ', 'noun', null], ['تەپڵ', 'noun', null],
  ['بانگ', 'noun', null], ['مێ', 'adjective', null], ['ئینگلیزی', 'noun', null], ['شێو', 'noun', null], ['جێگە', 'noun', null], ['پێخەف', 'noun', null],
  ['سەوزە', 'noun', null], ['باڵندە', 'noun', null], ['وتن', 'verb', null], ['یاد', 'noun', null], ['بێدار', 'adjective', null], ['نووستن', 'verb', null],
  ['چەپ', 'noun', null], ['داخستن', 'verb', null], ['بارین', 'verb', 'to fall (of rain or snow)'], ['هەوا', 'noun', null], ['چیلکە', 'noun', null],
  ['داگیرساندن', 'verb', null], ['بلوێر', 'noun', null], ['دکتۆر', 'noun', null], ['زەردەخەنە', 'noun', null], ['گۆزە', 'noun', null], ['کوڵ', 'noun', null],
  ['لاو', 'adjective', null], ['برژاندن', 'verb', null], ['جگە', 'adverb', null], ['ڕاکێشان', 'verb', 'to pull'], ['بردن', 'verb', null],
  ['قیژاندن', 'verb', null], ['شەتڵ', 'noun', null], ['کۆڕ', 'noun', null], ['چێشت', 'noun', null], ['ژمارە', 'noun', null], ['جووت', 'noun', null],
  ['ئاوات', 'noun', null], ['نموونە', 'noun', null], ['سەرنجڕاکێش', 'adjective', null], ['ڕوو', 'noun', null], ['شیرە', 'noun', null], ['دێ', 'noun', null],
  ['سیانزە', 'numeral', null], ['دوانزە', 'numeral', null], ['شانزە', 'numeral', null], ['لەپڕ', 'adverb', null], ['سکاڵا', 'noun', null],
  ['یەکسانی', 'noun', null], ['هەردەم', 'adverb', 'always'], ['تێگەیشتن', 'verb', 'to understand'], ['ئەویندار', 'adjective', 'in love'],
  ['هەتاهەتایە', 'adverb', 'for ever'], ['ستەمکار', 'noun', 'tyrant, oppressor'], ['ساڕێژ', 'adjective', 'healed (of a wound)'], ['وەزیر', 'noun', 'vizier'],
  ['حەکیم', 'noun', 'healer, physician; a wise man'], ['لەرزۆک', 'adjective', 'trembling'], ['دایەن', 'noun', 'nanny'],
  ['لێهاتوو', 'adjective', 'skilled, able'], ['شیربایی', 'noun', 'bride price'], ['شایەت', 'noun', 'witness'], ['جەنگاوەر', 'noun', 'fighter, warrior'],
  ['گەمارۆ', 'noun', 'siege, encirclement'], ['مێژوونووس', 'noun', 'historian, chronicler'], ['سەربەخۆیی', 'noun', 'independence'],
  ['خۆڕاگری', 'noun', 'resistance'], ['خۆڵاوی', 'adjective', 'dusty, unpaved (of a road)'], ['لەمەودوا', 'adverb', 'from now on'],
  ['بۆنخۆش', 'adjective', 'fragrant'], ['بێهۆش', 'adjective', 'unconscious'], ['بەگ', 'noun', 'bey, lord'], ['بۆشایی', 'noun', 'emptiness, void'],
  ['بریندار', 'adjective', 'wounded'], ['بەیتبێژ', 'noun', 'singer of ballads'], ['ناپاک', 'noun', 'traitor'], ['باروت', 'noun', 'gunpowder'],
  ['هێمن', 'other', null], ['بەش', 'other', null], ['تکایە', 'other', null], ['هەرگیز', 'other', null], ['هێشتا', 'other', null], ['ژێر', 'other', null],
  ['کۆنە', 'other', null], ['هەمیشە', 'other', null], ['هەردوو', 'other', null], ['هەمان', 'other', null], ['ئەوەندە', 'other', null],
  ['هێدی', 'other', null], ['ئاستەم', 'other', null], ['ئاڵتوون', 'other', null], ['ماوە', 'other', null], ['چۆڵ', 'other', null], ['گەڕان', 'verb', null],
  ['ژوورەوە', 'other', null], ['گۆڕستان', 'other', null], ['لاوازی', 'other', null], ['هێواش', 'other', null], ['گشتی', 'other', null],
  ['هەڵبەست', 'other', null], ['کرمانجی', 'other', null], ['لەپ', 'other', null], ['کۆچ', 'other', null], ['ئامێر', 'other', null], ['تەواو', 'other', null],
  ['وتار', 'other', null], ['بژاردە', 'other', null], ['هۆکار', 'other', null], ['فریو', 'other', null], ['ژیری', 'other', null],
  ['بەناوبانگ', 'other', null], ['بوێر', 'other', null], ['وتووێژ', 'other', null], ['گوتە', 'other', null], ['پێکەنیناوی', 'other', null],
  ['هێژا', 'other', null], ['چاکە', 'other', null], ['کەمتر', 'other', null], ['کۆمەڵ', 'other', null], ['نیشانە', 'other', null], ['ئاپۆرە', 'other', null],
  ['قیژە', 'other', null], ['زیادە', 'other', null], ['گیرفان', 'other', null], ['بەڵا', 'other', null], ['ڕاهێنەر', 'other', null],
  ['هاوتەمەن', 'other', null], ['پرس', 'other', null], ['کلک', 'other', null], ['گۆچان', 'other', null], ['هێڵ', 'other', null], ['کێو', 'other', null],
  ['تیر', 'other', null], ['پەرتووک', 'other', null], ['قەلەڕەش', 'other', null], ['فەرمان', 'other', null], ['گاسن', 'other', null],
  ['نۆرە', 'other', null], ['چەرم', 'other', null], ['لووتکە', 'other', null], ['ژەهر', 'other', null], ['پێست', 'other', null], ['بیانوو', 'other', null],
  ['ساکار', 'other', null], ['کەنار', 'other', null], ['ڕەنگاوڕەنگ', 'other', null], ['جۆر', 'other', null], ['خوان', 'other', null],
  ['فراوان', 'other', null], ['خۆڵەمێش', 'other', null], ['دڕک', 'other', null], ['باکوور', 'other', null], ['ناوچە', 'other', null], ['تاق', 'other', null],
  ['گلێنە', 'other', null], ['لێوار', 'other', null], ['کوچک', 'other', null], ['باشوور', 'other', null], ['چاڵ', 'other', null], ['شارۆچکە', 'other', null],
  ['دەوروبەر', 'other', null], ['واتا', 'other', null], ['پشکۆ', 'other', null], ['سوپا', 'other', null], ['هێرش', 'other', null], ['لایەن', 'other', null],
  ['پاداشت', 'other', null], ['فەقێ', 'other', null], ['کرمانج', 'other', null], ['گا', 'other', null], ['دەنک', 'other', null], ['زگ', 'other', null],
  ['ئامراز', 'other', null], ['فێنک', 'other', null], ['خول', 'other', null], ['بڕوا', 'other', null], ['ئاگا', 'other', null], ['لەوەڕگا', 'other', null],
  ['خۆشەویست', 'other', null], ['ئەستوور', 'other', null], ['مەل', 'other', null], ['گەش', 'other', null], ['کاسبی', 'other', null], ['ڕام', 'other', null],
  ['بەد', 'other', null], ['کەڵک', 'other', null], ['ئاسایی', 'other', null], ['بەستن', 'verb', null], ['یاسا', 'other', null], ['هیلاک', 'other', null],
  ['لایلایە', 'other', null], ['هاوتا', 'other', null], ['ڕیشە', 'other', null], ['داد', 'other', null],
];

/** New Kurmancî rhyme prompts, each with at least eight perfect partners by the rime. */
export const KMR_PROMPTS = [
  'soranî', 'ronî', 'sibe', 'hesin', 'welatî', 'kal', 'zêr', 'biratî', 'pencere', 'zimannas', 'reş', 'qelem', 'mezin', 'gulan', 'roman', 'sor', 'bira',
  'xwendin', 'bahar', 'mamoste', 'çiya', 'kurmancî', 'çem', 'çar', 'mêr', 'şîr', 'zik', 'çok', 'ker', 'mar', 'dem', 'jin', 'mam', 'xal', 'xwê', 'jîr', 'spî',
  'dûr', 'tilî', 'zava', 'şahî', 'zana', 'aram', 'razî', 'mêwe', 'mase', 'çira', 'sobe', 'şûşe', 'nûçe', 'spas', 'wane', 'wêne', 'pere', 'biha', 'pîşe',
  'awaz', 'lorî', 'gelî', 'giya', 'hewa', 'kûvî', 'tarî', 'tije', 'vala', 'xweş', 'hêdî', 'hêja', 'dûrî', 'bizin', 'çêlek', 'dawet', 'wêrek', 'kiras',
  'rûmet', 'bapîr', 'dapîr', 'xaltî', 'birçî', 'hevîr', 'penîr', 'taştê', 'derzî', 'kuxik', 'kulav', 'hosta', 'sifre', 'tenûr', 'peyam', 'rastî', 'şîret',
  'çewtî', 'bilûr', 'kilam', 'zirne', 'pêncî', 'yekem', 'duyem', 'xwedî', 'girtî', 'lawaz', 'amade', 'tenik', 'çêtir', 'bêtam', 'hefte', 'xulek', 'firne',
  'taksî', 'nexşe', 'pîvaz', 'baxçe', 'serma', 'sersal', 'xwarzî', 'bawerî', 'nexweş', 'doktor', 'wergêr', 'tilîlî', 'hejdeh', 'hivdeh', 'nozdeh', 'sêzdeh',
  'guhdar', 'qedexe', 'vekirî', 'taybet', 'bijare', 'efsane', 'seyran', 'berhem', 'derfet', 'destûr', 'rêwîtî', 'xwarin', 'bêguneh', 'bereket', 'hevaltî',
  'dilxweş', 'matmayî', 'hemşîre', 'panzdeh', 'şanzdeh', 'germahî', 'bername', 'alîkarî', 'betlane', 'bêhempa', 'serçopî', 'henekbaz', 'dilgermî',
  'hesinkar', 'pêşniyar', 'demjimêr', 'zarokatî', 'nêrdewan', 'bacansor', 'çareserî', 'dibistan', 'bextewar', 'dengxweş', 'serkeftî', 'şêr', 'kêr', 'têr',
  'kûr', 'mejî', 'xwîn', 'kûsî', 'gore', 'puşî', 'nevî', 'qutî', 'sênî', 'tawe', 'wate', 'name', 'kirê', 'mûçe', 'qeşa', 'teze', 'dawî', 'kêlî', 'kela',
  'rêwî', 'kevan', 'nînok', 'zîrek', 'rewan', 'pembe', 'mîras', 'bêzar', 'qehwe', 'şorbe', 'gêlas', 'hejîr', 'zebeş', 'birîn', 'terzî', 'gazin', 'henek',
  'derya', 'heftê', 'heştê', 'fireh', 'zirav', 'jêbir', 'lîste', 'çente', 'kelem', 'bêder', 'encam', 'sînor', 'werdek', 'kulîçe', 'şîranî', 'baldar',
  'mêrxas', 'pismam', 'poşman', 'şerbet', 'betanî', 'serşok', 'xalîçe', 'bêpere', 'tembûr', 'çaryek', 'sindan', 'kundir', 'peyman', 'netewe', 'bêdawî',
  'dilxwaz', 'gerdenî', 'qehweyî', 'hêvîdar', 'nexweşî', 'pêlekan', 'bêrîvan', 'parêzer', 'bêdengî', 'gencîne', 'pîrejin', 'veşartî', 'zanyarî', 'traktor',
  'geştyar', 'endezyar', 'kompîter', 'muzexane', 'bisîklet', 'bacanreş', 'keskesor', 'parzemîn', 'borî', 'ejdeha', 'reh', 'bîr', 'veger', 'alav',
  'bêhnfireh', 'wêje', 'fêkî', 'tal', 'yar', 'zîrekî', 'îsal', 'wêran', 'kin', 'diwanzdeh', 'erebe', 'lawik', 'fistan', 'pîrozbahî', 'wir', 'malik', 'eywan',
  'jêr', 'derewker', 'ajal', 'lehî', 'vîn', 'yekşem', 'nîgeran', 'ode', 'hevpar', 'car', 'lûtke', 'pêr', 'amadekarî', 'tirsonek', 'met', 'lîstok', 'şeş',
  'plan', 'zêde', 'elok', 'yekîtî', 'jor', 'tûr', 'valahî', 'yadigar', 'dusibe', 'neh', 'mêvandarî', 'jêhatî', 'jûjî', 'deh', 'serpêhatî', 'yek', 'wezîr',
  'qehwexane', 'eşkere', 'enî', 'şaşmayî', 'jimar', 'endam', 'vir', 'yarî', 'amûr', 'dek', 'qaz', 'westiyayî', 'jan', 'beh', 'sîr', 'nok', 'kurxal',
  'keçmet', 'por', 'lîstikvan', 'quntar', 'herî', 'pir', 'rawestgeh', 'mor', 'porteqalî', 'xwendekar', 'bawername', 'par', 'ciwanî', 'ceh', 'dergevan',
  'bêr', 'das', 'mîr', 'şûr', 'dilgiran', 'bextewarî', 'dilxweşî', 'wêrekî', 'pîr', 'bêkêmasî', 'kevneşopî', 'dilniya', 'şor', 'zindan', 'ala', 'hêstir',
  'aşxane', 'darbir', 'masîgir', 'bazirgan', 'niha', 'dîsa', 'carinan', 'piştre', 'berdewam', 'piyan', 'hingê', 'paşê', 'yekser', 'kevirî', 'herwiha',
  'agahdar', 'çarşem', 'duşem', 'kelecan', 'paşîn', 'pêncşem', 'pêşîn', 'sêşem', 'şal', 'şapik', 'şaşî', 'şemî', 'winda', 'xem', 'xêr', 'cuda', 'dîrok',
  'cîhan', 'nêçîr', 'zemîn', 'dijmin', 'leşker', 'ferman', 'rizgar', 'zordar', 'şervan', 'rengîn', 'tijî', 'sade', 'dolme', 'newal', 'nazik', 'nenas',
  'ziyan', 'zindî', 'hevok', 'laçik', 'birîndar', 'helbestvan', 'sêwî', 'raz', 'kok', 'kîn', 'dor', 'gor', 'hûr', 'saz', 'tas', 'şer', 'çal', 'cam', 'kas',
  'xapînok', 'zîvîn', 'kevirîn', 'jêrîn', 'navîn', 'sêyem', 'hempa', 'devkî', 'gîsin', 'pûlik', 'sûcdar', 'gelêrî', 'hûrgilî', 'derewîn', 'gundî', 'gavan',
  'xatir', 'der', 'nexweşxane', 'dermanxane', 'pirtûkxane', 'şelale', 'şelwar', 'çaket', 'hemam', 'eba', 'kêlek', 'sedsal', 'alîkar', 'hizir', 'dîwan',
  'germav', 'stêr', 'daxwaz', 'başûr', 'nêçîrvan', 'balinde', 'derdor', 'komir', 'parêzvan', 'beş', 'serdem', 'zanyar', 'motor', 'înternet', 'hilbijêr',
  'nêr', 'tam', 'zor', 'izin', 'umêdewar',
];

/** New Soranî rhyme prompts, each with at least eight perfect partners by the last two letters. */
export const CKB_PROMPTS = [
  'یار', 'یەکەم', 'مار', 'سندان', 'تەمبوور', 'پەشیمان', 'ساوەر', 'ڕەفتار', 'کەم', 'ژین', 'شین', 'بزمار', 'گران', 'نوور', 'کەر', 'میر', 'خاڵ', 'ئاگادار',
  'دوور', 'خۆشحاڵ', 'خەرمان', 'کڵاو', 'بیر', 'شیر', 'سینی', 'مەلەوانی', 'هاوسەر', 'بەتانی', 'پیرەمێرد', 'سەرد', 'شەڕواڵ', 'چەم', 'شان', 'خەم', 'پوور',
  'دوکاندار', 'مشار', 'تەور', 'شیرینی', 'پیاو', 'خەمگین', 'پەرستار', 'ئەندازیار', 'ڕاو', 'زێڕنگەر', 'سەیران', 'سەرین', 'ورد', 'داستان', 'دووەم', 'بەرین',
  'کەمان', 'مێرد', 'مەلەوان', 'هەرزان', 'کورد', 'ژیر', 'گوڵاو', 'پیر', 'بەر', 'هاوار', 'میوانی', 'چەتاڵ', 'کەڵەشێر', 'شێر', 'هەنگ', 'شووتی', 'توو', 'دەست',
  'پەنجەرە', 'پلیکانە', 'ئاوێنە', 'تاوە', 'مەشکە', 'نەخۆشخانە', 'شەقام', 'چایخانە', 'کتێبخانە', 'فڕۆکە', 'کەشتی', 'قاوەیی', 'پەمەیی', 'ئەستێرە', 'هەڵدێر',
  'بروسکە', 'خەنە', 'شۆفێر', 'بەرگدروو', 'چاویلکە', 'ملوانکە', 'گوارە', 'داپیرە', 'مام', 'نەوە', 'ماست', 'هێلکە', 'کەرە', 'قاوە', 'ئێوارە', 'بەرەبەیان',
  'کاتژمێر', 'پار', 'یاریزان', 'شمشێر', 'گەنجینە', 'تینوو', 'دڵتەنگ', 'ماندوو', 'ئازایەتی', 'زیندان', 'بەران', 'چۆلەکە', 'غەزاڵ', 'ئارد', 'هەویر', 'گێزەر',
  'سیر', 'خەیار', 'کەلەم', 'کولەکە', 'پونگ', 'ناوچەوان', 'سنگ', 'دەسماڵ', 'خانوو', 'حەمام', 'قوتوو', 'دادوەر', 'پارێزەر', 'فرۆشیار', 'کرێکار', 'بەڕێوەبەر',
  'بنار', 'نەمام', 'مانگ', 'مۆزەخانە', 'گۆڕەپان', 'زێڕین', 'سڕەوە', 'وانە', 'پرسیار', 'وەڵام', 'لیست', 'کۆتایی', 'دوو', 'چوار', 'یازدە', 'دوازدە', 'سیازدە',
  'چواردە', 'پازدە', 'شازدە', 'حەڤدە', 'هەژدە', 'نۆزدە', 'بیست', 'شەست', 'هەزار', 'بەرهەم', 'جۆخین', 'ڕەشماڵ', 'پیرۆزبایی', 'دەنگ', 'کۆمپیوتەر', 'وێنە',
  'گوونی', 'ببورە', 'پەیام', 'پێشنیار', 'ڕاستی', 'گلەیی', 'ماڵئاوایی', 'خەمبار', 'دڵگران', 'دڵشکاو', 'تووڕەیی', 'هیوادار', 'خۆشەویستی', 'ئارام', 'سەرسام',
  'بێزار', 'گەورە', 'سارد', 'بەتاڵ', 'تێر', 'کراوە', 'داخراو', 'دژوار', 'بێدەنگ', 'ڕاست', 'ناودار', 'پێویست', 'شاراوە', 'بێکۆتایی', 'نەریتی', 'دلێر',
  'میهرەبان', 'بەرپرسیار', 'بێتاوان', 'ڕەوان', 'نەفام', 'تاڵ', 'سوێر', 'بێتام', 'برین', 'کۆکە', 'گەشتیار', 'ڕێبوار', 'فڕۆکەخانە', 'سەردان', 'کۆبوونەوە',
  'ئەنجام', 'هەنگاو', 'گرێبەست', 'چارەسەر', 'تاوان', 'برایەتی', 'یادگار', 'هاوڕێیەتی', 'شەونشینی', 'بەخۆڕایی', 'ڕووداو', 'نهێنی', 'جادوو', 'سنوور', 'کیشوەر',
  'هەسارە', 'نەتەوە', 'چێشتخانە', 'قوتابخانە', 'گەرماو', 'کوێستان', 'فنجان', 'کۆڵان', 'بازرگان', 'تاشەبەرد', 'ئاژۆکار', 'یارمەتی', 'ئامادە', 'چێشتلێنەر',
  'زریان', 'متمانە', 'بەردەوام', 'پشوو', 'بەختەوەر', 'برووسکە', 'ڕابردوو', 'جار', 'درەنگ', 'ئەفسانە', 'میوە', 'گرنگ', 'هەست', 'شایان', 'وشیار', 'ئەمساڵ',
  'بەردین', 'خێزان', 'سەرسوڕماو', 'نیگەران', 'پارە', 'ئاهەنگ', 'پلان', 'بیرۆکە', 'ڕەنگ', 'سەرکەوتوو', 'تەندروستی', 'تورەکە', 'وێران', 'یەکسەر', 'زۆزان',
  'زوو',
];

const MIGRATION = '1751001041000_game-words-both-dialects';

const lit = (s) => (s === null ? 'NULL' : `'${s.replace(/'/g, "''")}'`);

function values(words) {
  return words
    .map(([word, pos, en]) => `(${lit(word)}, ${lit(letterKey(word))}, ${lit(dictionaryKey(word))}, ${letterCount(word)}, ${lit(pos)}, ${lit(en)})`)
    .join(',\n       ');
}

const list = (words) => words.map(lit).join(', ');

/** Adds words, flags the ones already there (in the games or not, as `inGames` says), and gives a meaning where an entry has none. */
function addWords(pgm, dialect, words, inGames) {
  const v = `(VALUES ${values(words)}) AS v(hw, norm, folded, letters, pos, en)`;
  const same = `e.dialect = ${lit(dialect)} AND e.headword_folded = v.folded AND e.headword = v.hw`;
  if (inGames) pgm.sql(`UPDATE dict_entries e SET in_games = true FROM ${v} WHERE ${same} AND NOT e.in_games;`);
  pgm.sql(
    `INSERT INTO dict_entries (headword, headword_normalized, headword_folded, dialect, in_games, letter_count)
     SELECT v.hw, v.norm, v.folded, ${lit(dialect)}, ${inGames}, v.letters FROM ${v}
      WHERE NOT EXISTS (SELECT 1 FROM dict_entries e WHERE ${same});`,
  );
  pgm.sql(
    `INSERT INTO dict_senses (entry_id, position, pos, definition_en)
     SELECT e.id, 1, v.pos, v.en FROM ${v} JOIN dict_entries e ON ${same}
      WHERE v.en IS NOT NULL AND NOT EXISTS (SELECT 1 FROM dict_senses s WHERE s.entry_id = e.id);`,
  );
}

const KMR = () => [...KMR_TAUGHT, ...KMR_STORY, ...KMR_EVERYDAY];

export const up = (pgm) => {
  addWords(pgm, 'kurmanji', KMR(), true);
  addWords(pgm, 'sorani', CKB_GAME, true);
  addWords(pgm, 'sorani', CKB_GUESSES, false);
  pgm.sql(`UPDATE dict_entries SET is_rhyme_prompt = true WHERE in_games AND dialect = 'kurmanji' AND headword IN (${list(KMR_PROMPTS)});`);
  pgm.sql(`UPDATE dict_entries SET is_rhyme_prompt = true WHERE in_games AND dialect = 'sorani' AND headword IN (${list(CKB_PROMPTS)});`);
};

/**
 * Undo, as far as the database can say what this did: the entries it inserted (stamped with this migration's run) go
 * with their senses, the meanings it gave entries already there go if they are still exactly these, the new prompts are
 * no longer curated, and the words it flagged leave the games again.
 */
export const down = (pgm) => {
  for (const [dialect, words, prompts] of [['kurmanji', KMR(), KMR_PROMPTS], ['sorani', [...CKB_GAME, ...CKB_GUESSES], CKB_PROMPTS]]) {
    const v = `(VALUES ${values(words)}) AS v(hw, norm, folded, letters, pos, en)`;
    pgm.sql(`UPDATE dict_entries SET is_rhyme_prompt = false WHERE dialect = ${lit(dialect)} AND headword IN (${list(prompts)});`);
    pgm.sql(
      `DELETE FROM dict_senses s USING dict_entries e, ${v}
        WHERE s.entry_id = e.id AND e.dialect = ${lit(dialect)} AND e.headword_folded = v.folded AND e.headword = v.hw
          AND s.position = 1 AND s.pos = v.pos AND s.definition_en = v.en AND s.definition_ku IS NULL;`,
    );
    pgm.sql(
      `DELETE FROM dict_entries e USING ${v}, pgmigrations m
        WHERE m.name = ${lit(MIGRATION)} AND e.dialect = ${lit(dialect)} AND e.headword_folded = v.folded AND e.headword = v.hw
          AND e.created_at BETWEEN m.run_on - interval '1 minute' AND m.run_on
          AND NOT EXISTS (SELECT 1 FROM dict_senses s WHERE s.entry_id = e.id)
          AND NOT EXISTS (SELECT 1 FROM dict_audio a WHERE a.entry_id = e.id);`,
    );
  }
  pgm.sql(`UPDATE dict_entries SET in_games = false WHERE dialect = 'kurmanji' AND headword IN (${list(KMR().map(([w]) => w))});`);
  pgm.sql(`UPDATE dict_entries SET in_games = false WHERE dialect = 'sorani' AND headword IN (${list(CKB_GAME.map(([w]) => w))});`);
};

/**
 * The words of the larger card decks as game words in both dialects, with everyday words of four and five letters, so
 * every Peyvok level can set a new word each day for more than a year and rhymes and chains have more to draw on.
 *
 * - `KMR_GAME` and `CKB_GAME` (`in_games`): nouns, adjectives, adverbs and numerals, each with its English meaning.
 *   Kurmancî words have two to ten letters, Soranî words three to nine.
 * - `KMR_GUESSES` and `CKB_GUESSES` (`in_games` false): verbs, function words, day and month names, and words too short or
 *   too long to be set. A guess of one is a word, but none is ever an answer or a prompt.
 * - `KMR_PROMPTS` and `CKB_PROMPTS` (`is_rhyme_prompt`): new game words with at least eight perfect partners among the
 *   game words by their dialect's rule.
 * - `RETIRED_CKB` leaves the games: the sack is فەردە, a word nobody can misread.
 *
 * As in 1751001041000, a word already in the dictionary with the same spelling is flagged rather than added again and
 * keeps its senses, and the lists are literals so the migration means the same thing on every database.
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

/** Kurmancî answers: the new cards, then everyday words. */
export const KMR_GAME = [
  ['pê', 'noun', 'foot'], ['rojnamevan', 'noun', 'journalist'], ['çûnûhatin', 'noun', 'traffic, coming and going'], ['helîkopter', 'noun', 'helicopter'],
  ['kerî', 'noun', 'flock'], ['hespsiwarî', 'noun', 'horse riding'], ['televizyon', 'noun', 'television'], ['dilşikestî', 'adjective', 'heartbroken'],
  ['ta', 'noun', 'fever'], ['balafirgeh', 'noun', 'airport'], ['hevdîtin', 'noun', 'a meeting (of two people)'], ['pêşkeftin', 'noun', 'progress'],
  ['serkeftin', 'noun', 'success'], ['rêzgirtin', 'noun', 'respect'], ['ga', 'noun', 'ox'], ['kîvroşk', 'noun', 'rabbit, hare'],
  ['sihor', 'noun', 'squirrel'], ['eylo', 'noun', 'eagle'], ['bilbil', 'noun', 'nightingale'], ['tûtî', 'noun', 'parrot'], ['tawis', 'noun', 'peacock'],
  ['mûrî', 'noun', 'ant'], ['tevnpîrk', 'noun', 'spider'], ['cûcik', 'noun', 'chick'], ['delfîn', 'noun', 'dolphin'], ['timsah', 'noun', 'crocodile'],
  ['qelareşk', 'noun', 'crow'], ['canhêştir', 'noun', 'giraffe'], ['sîxur', 'noun', 'porcupine'], ['canî', 'noun', 'foal'], ['mehîn', 'noun', 'mare'],
  ['baz', 'noun', 'hawk, falcon'], ['legleg', 'noun', 'stork'], ['quling', 'noun', 'crane (bird)'], ['hechecik', 'noun', 'swallow (bird)'],
  ['kelmêş', 'noun', 'mosquito'], ['perçemk', 'noun', 'bat (animal)'], ['marmêlke', 'noun', 'lizard'], ['gamêş', 'noun', 'water buffalo'],
  ['kevjal', 'noun', 'crab'], ['pezkovî', 'noun', 'wild goat'], ['şeytanok', 'noun', 'snail'], ['cird', 'noun', 'rat'], ['neheng', 'noun', 'whale'],
  ['qû', 'noun', 'swan'], ['keftar', 'noun', 'hyena'], ['volkan', 'noun', 'volcano'], ['girav', 'noun', 'island'], ['beyaban', 'noun', 'desert'],
  ['bendav', 'noun', 'dam'], ['pêl', 'noun', 'wave'], ['xwelî', 'noun', 'ash'], ['şax', 'noun', 'branch'], ['gulberoj', 'noun', 'sunflower'],
  ['binefş', 'noun', 'violet (flower)'], ['gezgezk', 'noun', 'nettle'], ['qamîş', 'noun', 'reed'], ['spîndar', 'noun', 'poplar'],
  ['bî', 'noun', 'willow'], ['çinar', 'noun', 'plane tree'], ['kac', 'noun', 'pine'], ['gupik', 'noun', 'bud'], ['çirûsk', 'noun', 'spark'],
  ['elmas', 'noun', 'diamond'], ['mirarî', 'noun', 'pearl'], ['kevz', 'noun', 'moss, algae'], ['kezwan', 'noun', 'terebinth (tree)'],
  ['çirav', 'noun', 'swamp, marsh'], ['nizar', 'noun', 'shady slope'], ['beroj', 'noun', 'sunny slope'], ['ka', 'noun', 'straw'],
  ['pûş', 'noun', 'hay, dry grass'], ['kox', 'noun', 'hut'], ['embar', 'noun', 'storehouse'], ['bostan', 'noun', 'vegetable garden'],
  ['cihok', 'noun', 'irrigation channel'], ['muxtar', 'noun', 'village headman'], ['karwan', 'noun', 'caravan'], ['nal', 'noun', 'horseshoe'],
  ['garan', 'noun', 'cattle herd'], ['kadîn', 'noun', 'straw barn'], ['kepir', 'noun', 'leafy shelter'], ['kewar', 'noun', 'beehive'],
  ['hêvên', 'noun', 'yoghurt starter'], ['destar', 'noun', 'hand mill'], ['nîr', 'noun', 'yoke'], ['mêw', 'noun', 'grapevine'],
  ['çêrgeh', 'noun', 'pasture'], ['heban', 'noun', 'skin bag'], ['kurtan', 'noun', 'packsaddle'], ['hevsar', 'noun', 'halter'],
  ['lixav', 'noun', 'bridle'], ['sergîn', 'noun', 'dried dung (fuel)'], ['karêz', 'noun', 'qanat (water tunnel)'], ['beyar', 'noun', 'fallow land'],
  ['toz', 'noun', 'dust'], ['sîber', 'noun', 'shade, shadow'], ['termometre', 'noun', 'thermometer'], ['gurmîn', 'noun', 'thunder'],
  ['xûsar', 'noun', 'hoarfrost'], ['seqem', 'noun', 'hard frost'], ['bager', 'noun', 'snowstorm, blizzard'], ['babelîsk', 'noun', 'whirlwind'],
  ['aşît', 'noun', 'avalanche'], ['hişkesalî', 'noun', 'drought'], ['sirwe', 'noun', 'breeze'], ['heyveron', 'noun', 'moonlight'],
  ['şilope', 'noun', 'sleet'], ['leylan', 'noun', 'mirage'], ['qesab', 'noun', 'butcher'], ['necar', 'noun', 'carpenter'],
  ['postevan', 'noun', 'postman'], ['agirkuj', 'noun', 'firefighter'], ['balafirvan', 'noun', 'pilot'], ['garson', 'noun', 'waiter'],
  ['gulfiroş', 'noun', 'florist'], ['çayçî', 'noun', 'tea seller'], ['kebabçî', 'noun', 'kebab seller'], ['dermansaz', 'noun', 'pharmacist'],
  ['derhêner', 'noun', 'film director'], ['rahêner', 'noun', 'sports coach'], ['muzîkvan', 'noun', 'musician'], ['sêrbaz', 'noun', 'magician'],
  ['aşvan', 'noun', 'miller'], ['nalbend', 'noun', 'farrier'], ['goşkar', 'noun', 'cobbler'], ['hemal', 'noun', 'porter'], ['beytar', 'noun', 'vet'],
  ['nûçegihan', 'noun', 'reporter'], ['wênesaz', 'noun', 'painter (artist)'], ['peykersaz', 'noun', 'sculptor'], ['stêrnas', 'noun', 'astronomer'],
  ['dîroknas', 'noun', 'historian'], ['deryavan', 'noun', 'sailor'], ['mêşvan', 'noun', 'beekeeper'], ['çerçî', 'noun', 'pedlar'],
  ['hakem', 'noun', 'referee'], ['zêrker', 'noun', 'goldsmith'], ['mîmar', 'noun', 'architect'], ['xwaringeh', 'noun', 'restaurant'],
  ['sînema', 'noun', 'cinema'], ['postexane', 'noun', 'post office'], ['bank', 'noun', 'bank (for money)'], ['peyker', 'noun', 'statue'],
  ['stadyum', 'noun', 'stadium'], ['fabrîka', 'noun', 'factory'], ['bajarok', 'noun', 'small town'], ['pêşangeh', 'noun', 'exhibition'],
  ['klînîk', 'noun', 'clinic'], ['garaj', 'noun', 'garage (for cars)'], ['sîrk', 'noun', 'circus'], ['asansor', 'noun', 'lift, elevator'],
  ['dadgeh', 'noun', 'court (of law)'], ['melevangeh', 'noun', 'swimming pool'], ['hewz', 'noun', 'water basin, pool'], ['afîş', 'noun', 'poster'],
  ['çapxane', 'noun', 'printing house'], ['enstîtu', 'noun', 'institute'], ['laboratûar', 'noun', 'laboratory'], ['kavil', 'noun', 'ruin'],
  ['peyarê', 'noun', 'pavement, sidewalk'], ['teker', 'noun', 'wheel'], ['metro', 'noun', 'underground, metro'], ['tramway', 'noun', 'tram'],
  ['ambulans', 'noun', 'ambulance'], ['benzîn', 'noun', 'petrol'], ['tunel', 'noun', 'tunnel'], ['siwar', 'noun', 'horseman, rider'],
  ['korna', 'noun', 'horn (of a car)'], ['fayton', 'noun', 'horse carriage'], ['kelek', 'noun', 'raft'], ['lenger', 'noun', 'anchor'],
  ['qamçî', 'noun', 'whip'], ['zengû', 'noun', 'stirrup'], ['xurc', 'noun', 'saddlebag'], ['sûkan', 'noun', 'steering wheel'], ['firên', 'noun', 'brake'],
  ['vagon', 'noun', 'wagon (of a train)'], ['paraşût', 'noun', 'parachute'], ['teleferîk', 'noun', 'cable car'], ['şiverê', 'noun', 'narrow path'],
  ['xaçerê', 'noun', 'crossroads'], ['vîze', 'noun', 'visa'], ['nasname', 'noun', 'identity card'], ['kelûpel', 'noun', 'belongings'],
  ['xan', 'noun', 'caravanserai, old inn'], ['mêvanxane', 'noun', 'guest house'], ['şûnwar', 'noun', 'ancient site'],
  ['zewade', 'noun', 'food for the journey'], ['gumrik', 'noun', 'customs (at a border)'], ['bender', 'noun', 'harbour, port'],
  ['kutilk', 'noun', 'kibbeh (stuffed balls)'], ['selete', 'noun', 'salad'], ['rîçal', 'noun', 'jam'], ['helaw', 'noun', 'halva'],
  ['peqlewe', 'noun', 'baklava'], ['pîza', 'noun', 'pizza'], ['meqarne', 'noun', 'pasta'], ['sandwîç', 'noun', 'sandwich'],
  ['hamburger', 'noun', 'hamburger'], ['çîps', 'noun', 'crisps'], ['çoklata', 'noun', 'chocolate'], ['bestenî', 'noun', 'ice cream'],
  ['kêk', 'noun', 'cake'], ['biskuwît', 'noun', 'biscuit'], ['benîşt', 'noun', 'chewing gum'], ['sirke', 'noun', 'vinegar'],
  ['hêkerûn', 'noun', 'fried eggs'], ['şîrbirinc', 'noun', 'rice pudding'], ['qeymax', 'noun', 'clotted cream'], ['darçîn', 'noun', 'cinnamon'],
  ['xoşav', 'noun', 'compote'], ['serûpê', 'noun', 'head and trotters soup'], ['mehîr', 'noun', 'yoghurt soup'], ['bastêq', 'noun', 'grape leather'],
  ['simaq', 'noun', 'sumac'], ['zencefîl', 'noun', 'ginger'], ['mêxek', 'noun', 'clove (spice)'], ['hêl', 'noun', 'cardamom'],
  ['zeferan', 'noun', 'saffron'], ['kuncî', 'noun', 'sesame'], ['hevîrtirş', 'noun', 'sourdough'], ['qelî', 'noun', 'preserved fried meat'],
  ['rişte', 'noun', 'noodles'], ['şorbenîsk', 'noun', 'lentil soup'], ['toraq', 'noun', 'whey cheese'], ['zak', 'noun', 'beestings (first milk)'],
  ['gezo', 'noun', 'manna (tree honeydew)'], ['reşreşk', 'noun', 'nigella seeds'], ['hesk', 'noun', 'ladle'], ['tîrok', 'noun', 'rolling pin'],
  ['xwêdank', 'noun', 'salt shaker'], ['şekirdank', 'noun', 'sugar bowl'], ['firaxşok', 'noun', 'dishwasher'], ['semawer', 'noun', 'samovar'],
  ['termos', 'noun', 'thermos flask'], ['teyfik', 'noun', 'plate'], ['îskan', 'noun', 'tea glass'], ['bervank', 'noun', 'apron'],
  ['derxûn', 'noun', 'pot lid'], ['şîş', 'noun', 'skewer'], ['kefgîr', 'noun', 'skimmer'], ['qulp', 'noun', 'handle (of a cup)'],
  ['cer', 'noun', 'clay water jug'], ['dîz', 'noun', 'clay cooking pot'], ['maşe', 'noun', 'fire tongs'], ['manqel', 'noun', 'brazier'],
  ['teneke', 'noun', 'tin can (for oil)'], ['misîn', 'noun', 'ewer (metal water jug)'], ['dûstan', 'noun', 'cooking tripod'], ['behîv', 'noun', 'almond'],
  ['findiq', 'noun', 'hazelnut'], ['fistiq', 'noun', 'pistachio'], ['tûreşk', 'noun', 'blackberry'], ['tûfirengî', 'noun', 'strawberry'],
  ['mewîj', 'noun', 'raisin'], ['kîwî', 'noun', 'kiwi (fruit)'], ['ananas', 'noun', 'pineapple'], ['mandarîn', 'noun', 'tangerine'],
  ['mango', 'noun', 'mango'], ['avokado', 'noun', 'avocado'], ['qalik', 'noun', 'peel, shell'], ['guhîj', 'noun', 'hawthorn berry'],
  ['şîlan', 'noun', 'rosehip'], ['narinc', 'noun', 'bitter orange'], ['gûşî', 'noun', 'bunch of grapes'], ['kakil', 'noun', 'walnut kernel'],
  ['besîre', 'noun', 'unripe grapes'], ['şemamok', 'noun', 'small scented melon'], ['karçîn', 'noun', 'wild pear'], ['kestane', 'noun', 'chestnut'],
  ['spînax', 'noun', 'spinach'], ['bamye', 'noun', 'okra'], ['fasûlî', 'noun', 'beans'], ['baqil', 'noun', 'broad bean'], ['tivir', 'noun', 'radish'],
  ['şêlim', 'noun', 'turnip'], ['kerefs', 'noun', 'celery'], ['bexdenûs', 'noun', 'parsley'], ['kahû', 'noun', 'lettuce'], ['kuvark', 'noun', 'mushroom'],
  ['silk', 'noun', 'beetroot'], ['polik', 'noun', 'peas'], ['qernebît', 'noun', 'cauliflower'], ['brokolî', 'noun', 'broccoli'],
  ['kereng', 'noun', 'gundelia (thistle)'], ['nane', 'noun', 'mint'], ['maş', 'noun', 'mung beans'], ['şiwît', 'noun', 'dill'],
  ['gijnîj', 'noun', 'coriander'], ['rêvas', 'noun', 'rhubarb'], ['tirozî', 'noun', 'Armenian cucumber'], ['pirpar', 'noun', 'purslane'],
  ['tolik', 'noun', 'mallow'], ['tirşo', 'noun', 'sorrel'], ['cehter', 'noun', 'thyme'], ['kurad', 'noun', 'leek'], ['soya', 'noun', 'soya bean'],
  ['kardî', 'noun', 'arum (wild greens)'], ['siping', 'noun', 'meadow salsify'], ['çarşef', 'noun', 'bed sheet'], ['gêzî', 'noun', 'broom'],
  ['qenepe', 'noun', 'sofa'], ['ref', 'noun', 'shelf'], ['landik', 'noun', 'cradle'], ['balkon', 'noun', 'balcony'], ['pêjgîr', 'noun', 'towel'],
  ['ûtî', 'noun', 'iron (for clothes)'], ['cilşok', 'noun', 'washing machine'], ['jêrzemîn', 'noun', 'cellar, basement'], ['qifil', 'noun', 'padlock'],
  ['guldank', 'noun', 'vase'], ['rîs', 'noun', 'woollen yarn'], ['teşî', 'noun', 'spindle'], ['tevn', 'noun', 'loom'],
  ['kilîm', 'noun', 'kilim (flat-woven rug)'], ['cacim', 'noun', 'jajim (striped cover)'], ['hesîr', 'noun', 'straw mat'], ['dûkêş', 'noun', 'chimney'],
  ['kulek', 'noun', 'skylight (roof hole)'], ['fanos', 'noun', 'lantern'], ['dîwanxane', 'noun', 'guest hall'], ['xişt', 'noun', 'brick'],
  ['mermer', 'noun', 'marble (stone)'], ['cizdan', 'noun', 'wallet'], ['kamera', 'noun', 'camera'], ['pîl', 'noun', 'battery'],
  ['balon', 'noun', 'balloon'], ['robot', 'noun', 'robot'], ['laptop', 'noun', 'laptop'], ['ekran', 'noun', 'screen'], ['klavye', 'noun', 'keyboard'],
  ['salname', 'noun', 'calendar'], ['tablo', 'noun', 'painting'], ['şeh', 'noun', 'comb'], ['bûkik', 'noun', 'doll'], ['qefes', 'noun', 'cage'],
  ['parfûm', 'noun', 'perfume'], ['pûl', 'noun', 'postage stamp'], ['kibrît', 'noun', 'matches (for fire)'], ['hûrbîn', 'noun', 'microscope'],
  ['maske', 'noun', 'mask'], ['nînokbir', 'noun', 'nail clippers'], ['çaper', 'noun', 'printer'], ['kaset', 'noun', 'cassette'],
  ['qeytan', 'noun', 'shoelace, cord'], ['meqes', 'noun', 'scissors'], ['firçe', 'noun', 'brush'], ['tor', 'noun', 'net'], ['boyax', 'noun', 'paint'],
  ['pompe', 'noun', 'pump'], ['zincîr', 'noun', 'chain'], ['texte', 'noun', 'plank, board'], ['terazî', 'noun', 'scales (for weighing)'],
  ['metre', 'noun', 'tape measure'], ['ben', 'noun', 'string'], ['girêk', 'noun', 'knot'], ['tevir', 'noun', 'pickaxe'], ['tevşo', 'noun', 'adze'],
  ['kelbetan', 'noun', 'pincers'], ['rende', 'noun', 'plane (for wood)'], ['burxî', 'noun', 'screw'], ['dernefîs', 'noun', 'screwdriver'],
  ['melhêb', 'noun', 'pitchfork'], ['şûjin', 'noun', 'big sewing needle'], ['kêlendî', 'noun', 'scythe'], ['hesan', 'noun', 'whetstone'],
  ['mengene', 'noun', 'vice (tool)'], ['pergel', 'noun', 'compass (for circles)'], ['çîmento', 'noun', 'cement'], ['gûzan', 'noun', 'razor'],
  ['jenerator', 'noun', 'generator'], ['destik', 'noun', 'handle (of a tool)'], ['qalib', 'noun', 'mould (for shaping)'], ['bişkok', 'noun', 'button'],
  ['pembû', 'noun', 'cotton'], ['palto', 'noun', 'coat'], ['pîjama', 'noun', 'pyjamas'], ['tîşort', 'noun', 'T-shirt'], ['êlek', 'noun', 'waistcoat'],
  ['qedîfe', 'noun', 'velvet'], ['hevrîşim', 'noun', 'silk'], ['şimik', 'noun', 'slipper'], ['morî', 'noun', 'bead'], ['kil', 'noun', 'kohl'],
  ['soravk', 'noun', 'lipstick'], ['şewqe', 'noun', 'brimmed hat'], ['derpê', 'noun', 'underpants'], ['berstûk', 'noun', 'collar'],
  ['xişir', 'noun', 'jewellery'], ['kitan', 'noun', 'linen'], ['çarox', 'noun', 'rawhide shoe'], ['xeftan', 'noun', 'kaftan'],
  ['lewendî', 'noun', 'long trailing sleeve'], ['mircan', 'noun', 'coral'], ['yaqût', 'noun', 'ruby'], ['xirxal', 'noun', 'anklet'],
  ['xizêm', 'noun', 'nose ring'], ['hinarik', 'noun', 'cheek'], ['çene', 'noun', 'chin'], ['rih', 'noun', 'beard'], ['gewrî', 'noun', 'throat'],
  ['enîşk', 'noun', 'elbow'], ['xwêdan', 'noun', 'sweat'], ['navik', 'noun', 'belly button'], ['ran', 'noun', 'thigh'], ['pehnî', 'noun', 'heel'],
  ['gede', 'noun', 'stomach'], ['masûlke', 'noun', 'muscle'], ['gûzek', 'noun', 'ankle'], ['parsû', 'noun', 'rib'], ['bisk', 'noun', 'lock of hair'],
  ['pidû', 'noun', 'gum (of the teeth)'], ['çîp', 'noun', 'shin'], ['melhem', 'noun', 'ointment'], ['reçete', 'noun', 'prescription'],
  ['vîtamîn', 'noun', 'vitamin'], ['vaksîn', 'noun', 'vaccine'], ['persîv', 'noun', 'cold (illness)'], ['bawişk', 'noun', 'yawn'],
  ['bêhnijîn', 'noun', 'sneeze'], ['pizik', 'noun', 'pimple'], ['vîrûs', 'noun', 'virus'], ['mîkrob', 'noun', 'germ'], ['alerjî', 'noun', 'allergy'],
  ['parêz', 'noun', 'diet'], ['keman', 'noun', 'violin'], ['gîtar', 'noun', 'guitar'], ['piyano', 'noun', 'piano'], ['org', 'noun', 'keyboard (music)'],
  ['flût', 'noun', 'concert flute'], ['mîkrofon', 'noun', 'microphone'], ['konser', 'noun', 'concert'], ['nota', 'noun', 'musical note'],
  ['albûm', 'noun', 'album (music)'], ['kemançe', 'noun', 'spike fiddle'], ['ûd', 'noun', 'oud'], ['ney', 'noun', 'reed flute'],
  ['hoparlor', 'noun', 'loudspeaker'], ['orkestra', 'noun', 'orchestra'], ['koro', 'noun', 'choir'], ['akordiyon', 'noun', 'accordion'],
  ['sentûr', 'noun', 'hammered dulcimer'], ['çeng', 'noun', 'harp'], ['plak', 'noun', 'vinyl record'], ['gramofon', 'noun', 'gramophone'],
  ['tenîs', 'noun', 'tennis'], ['basketbol', 'noun', 'basketball'], ['voleybol', 'noun', 'volleyball'], ['medalya', 'noun', 'medal'],
  ['kûpa', 'noun', 'cup (trophy)'], ['tîm', 'noun', 'team'], ['werzişvan', 'noun', 'athlete'], ['colan', 'noun', 'swing'], ['boks', 'noun', 'boxing'],
  ['karate', 'noun', 'karate'], ['jîmnastîk', 'noun', 'gymnastics'], ['maraton', 'noun', 'marathon'], ['çiyager', 'noun', 'mountain climber'],
  ['zar', 'noun', 'dice'], ['domîno', 'noun', 'dominoes'], ['tawle', 'noun', 'backgammon'], ['dame', 'noun', 'draughts'],
  ['xar', 'noun', 'marble (for games)'], ['bafirok', 'noun', 'kite'], ['fîq', 'noun', 'whistle'], ['bîlardo', 'noun', 'billiards'],
  ['veşartok', 'noun', 'hide-and-seek'], ['zîzok', 'noun', 'spinning top'], ['cirîd', 'noun', 'jereed (horse game)'], ['alfabe', 'noun', 'alphabet'],
  ['çember', 'noun', 'circle'], ['textereş', 'noun', 'blackboard'], ['tebeşîr', 'noun', 'chalk'], ['matematîk', 'noun', 'maths'],
  ['berg', 'noun', 'book cover'], ['hibir', 'noun', 'ink'], ['lakêşe', 'noun', 'rectangle'], ['pîramîd', 'noun', 'pyramid'],
  ['nimre', 'noun', 'mark (at school)'], ['erdnîgarî', 'noun', 'geography'], ['teleskop', 'noun', 'telescope'], ['destnivîs', 'noun', 'manuscript'],
  ['dergistî', 'noun', 'fiancé(e)'], ['xêlî', 'noun', 'bridal veil'], ['festîval', 'noun', 'festival'], ['aheng', 'noun', 'party'],
  ['dawetname', 'noun', 'invitation card'], ['baq', 'noun', 'bouquet'], ['cejnane', 'noun', 'feast-day gift'], ['meşale', 'noun', 'torch (with a flame)'],
  ['berbû', 'noun', 'bride’s escort'], ['birazava', 'noun', 'best man'], ['sergovend', 'noun', 'leader of the dance'], ['cihêz', 'noun', 'trousseau'],
  ['şabaş', 'noun', 'wedding dance tip'], ['awir', 'noun', 'glance'], ['avis', 'adjective', 'pregnant'], ['belg', 'noun', 'document, proof'],
  ['cade', 'noun', 'street, avenue'], ['çarx', 'noun', 'wheel'], ['dehl', 'noun', 'thicket'], ['dexl', 'noun', 'grain, cereals'],
  ['edeb', 'noun', 'good manners'], ['gulî', 'noun', 'braid'], ['keşe', 'noun', 'priest'], ['kuçe', 'noun', 'alley'], ['kulp', 'noun', 'handle'],
  ['lome', 'noun', 'reproach'], ['merc', 'noun', 'condition, term'], ['mizd', 'noun', 'wage'], ['mode', 'noun', 'fashion'],
  ['nexş', 'noun', 'pattern, design'], ['pale', 'noun', 'worker'], ['para', 'noun', 'share, part'], ['perî', 'noun', 'fairy'], ['pola', 'noun', 'steel'],
  ['qeyd', 'noun', 'record, note'], ['qirş', 'noun', 'litter, scraps'], ['rejî', 'noun', 'charcoal'], ['rojî', 'noun', 'fast (going without food)'],
  ['sebr', 'noun', 'patience'], ['sekû', 'noun', 'raised platform'], ['stûr', 'adjective', 'thick'], ['şekl', 'noun', 'shape'],
  ['şert', 'noun', 'condition, bet'], ['şewq', 'noun', 'glow, light'], ['şifa', 'noun', 'healing, cure'], ['tehm', 'noun', 'taste'],
  ['terî', 'noun', 'tail of a sheep'], ['terz', 'noun', 'style, manner'], ['teyr', 'noun', 'big bird'], ['tund', 'adjective', 'strict, tough'],
  ['wext', 'noun', 'time'], ['xefk', 'noun', 'trap'], ['xuya', 'adjective', 'visible'], ['zexm', 'adjective', 'sturdy'], ['zehf', 'adverb', 'much, many'],
  ['ziwa', 'adjective', 'dry'], ['zext', 'noun', 'pressure'], ['ders', 'noun', 'lesson'], ['kîte', 'noun', 'syllable'], ['koçk', 'noun', 'mansion'],
  ['nobe', 'noun', 'turn (in a line)'], ['paşa', 'noun', 'pasha'], ['xalî', 'adjective', 'empty, deserted'], ['zewq', 'noun', 'pleasure, taste'],
  ['azad', 'adjective', 'free'], ['ecêb', 'adjective', 'strange, odd'], ['benî', 'noun', 'walnuts strung in grape syrup'], ['sipî', 'adjective', 'white'],
  ['behr', 'noun', 'sea'], ['kopî', 'noun', 'copy'], ['film', 'noun', 'film'], ['test', 'noun', 'test'], ['şilî', 'noun', 'rainy weather'],
  ['sarî', 'noun', 'cold, coldness'], ['sorî', 'noun', 'redness'], ['tenî', 'noun', 'soot'], ['bîrî', 'noun', 'longing, yearning'],
  ['gurz', 'noun', 'mace, bundle'], ['pace', 'noun', 'small window'], ['peya', 'noun', 'on foot; man'], ['qelş', 'noun', 'crack, split'],
  ['qewl', 'noun', 'promise, agreement'], ['semt', 'noun', 'direction, side'], ['sinc', 'noun', 'oleaster'], ['tajî', 'noun', 'greyhound'],
  ['temî', 'noun', 'advice, order'], ['tele', 'noun', 'trap'], ['tepe', 'noun', 'hill'], ['tûjî', 'noun', 'sharpness'], ['xulî', 'noun', 'ash, dust'],
  ['zeng', 'noun', 'bell, rust'], ['zîvî', 'adjective', 'silver (in colour)'], ['zuha', 'adjective', 'dry'], ['alîk', 'noun', 'fodder'],
  ['bazû', 'noun', 'upper arm'], ['dewr', 'noun', 'era, turn'], ['dirî', 'noun', 'blackberry bush'], ['dudu', 'numeral', 'two'],
  ['gêjî', 'noun', 'dizziness'], ['jîrî', 'noun', 'cleverness'], ['kelk', 'noun', 'benefit, use'], ['kend', 'noun', 'ravine, slope'],
  ['merx', 'noun', 'juniper'], ['neqş', 'noun', 'embroidery, pattern'], ['pûrt', 'noun', 'down, fluff'], ['qeda', 'noun', 'misfortune'],
  ['reşî', 'noun', 'blackness; ink'], ['rîtm', 'noun', 'rhythm'], ['serî', 'noun', 'head, top'], ['tasa', 'noun', 'worry'],
  ['tore', 'noun', 'manners, tradition'], ['zilm', 'noun', 'injustice, cruelty'], ['zorî', 'noun', 'difficulty'],
];

/** Kurmancî words that only a guess may be. */
export const KMR_GUESSES = [
  ['motorsîklet', 'noun', 'motorbike'], ['hevxwendekar', 'noun', 'classmate'], ['bibore', 'other', 'sorry, excuse me'],
  ['xatirxwestin', 'noun', 'farewell'], ['reqisîn', 'verb', 'to dance'], ['hizirîn', 'verb', 'to think'], ['hilbijartin', 'verb', 'to choose'],
  ['xemilandin', 'verb', 'to decorate'], ['lêdan', 'verb', 'to beat (of the heart)'], ['xeyidîn', 'verb', 'to sulk'],
  ['mêvanperwer', 'adjective', 'hospitable'], ['berpirsiyar', 'adjective', 'responsible'], ['supermarket', 'noun', 'supermarket'],
  ['pirtûkfiroşî', 'noun', 'bookshop'], ['hemî', 'pronoun', 'all'],
];

/** Soranî answers: the new cards, then everyday words. */
export const CKB_GAME = [
  ['سفرە', 'noun', 'the cloth a meal is laid on'], ['نەورۆز', 'noun', 'Newroz (the Kurdish new year, 21 March)'],
  ['هەڵپەڕکێ', 'noun', 'the Kurdish circle dance'], ['جامانە', 'noun', 'the fringed head scarf'], ['پێرێ', 'adverb', 'the day before yesterday'],
  ['دووسبەی', 'adverb', 'the day after tomorrow'], ['داهاتوو', 'noun', 'the future'], ['باینجان', 'noun', 'aubergine'],
  ['بیبەر', 'noun', 'pepper (vegetable)'], ['دەموچاو', 'noun', 'face'], ['سەربان', 'noun', 'the flat roof'],
  ['بێری', 'noun', 'milkmaid (who milks the flock at the pasture)'], ['ئەکتەر', 'noun', 'actor'], ['سەرما', 'noun', 'the cold'],
  ['ماتۆڕسکیل', 'noun', 'motorbike'], ['سێزدە', 'numeral', 'thirteen'], ['تەویلە', 'noun', 'stable'], ['تۆپانێ', 'noun', 'football'],
  ['فەردە', 'noun', 'sack'], ['سڵاو', 'noun', 'hello'], ['کوردی', 'noun', 'Kurdish (the language)'], ['گوێرەکە', 'noun', 'calf (animal)'],
  ['کەروێشک', 'noun', 'rabbit, hare'], ['ژیشک', 'noun', 'hedgehog'], ['سمۆرە', 'noun', 'squirrel'], ['فیل', 'noun', 'elephant'],
  ['مەیموون', 'noun', 'monkey'], ['پڵنگ', 'noun', 'leopard'], ['هەڵۆ', 'noun', 'eagle'], ['بولبول', 'noun', 'nightingale'], ['تووتی', 'noun', 'parrot'],
  ['تاووس', 'noun', 'peacock'], ['مێروولە', 'noun', 'ant'], ['جاڵجاڵۆکە', 'noun', 'spider'], ['کرم', 'noun', 'worm'], ['جووجەڵە', 'noun', 'chick'],
  ['دۆلفین', 'noun', 'dolphin'], ['تیمساح', 'noun', 'crocodile'], ['قەلەڕەش', 'noun', 'crow'], ['زەڕافە', 'noun', 'giraffe'],
  ['سیخوڕ', 'noun', 'porcupine'], ['جوانوو', 'noun', 'foal'], ['ماین', 'noun', 'mare'], ['باز', 'noun', 'hawk, falcon'], ['لەقلەق', 'noun', 'stork'],
  ['قوڵینگ', 'noun', 'crane (bird)'], ['پەڕەسێلکە', 'noun', 'swallow (bird)'], ['دووپشک', 'noun', 'scorpion'], ['کوللە', 'noun', 'grasshopper, locust'],
  ['مێشوولە', 'noun', 'mosquito'], ['مارمێلکە', 'noun', 'lizard'], ['چەقەڵ', 'noun', 'jackal'], ['گامێش', 'noun', 'water buffalo'],
  ['قرژاڵ', 'noun', 'crab'], ['بزنەکێوی', 'noun', 'wild goat'], ['شەیتانۆکە', 'noun', 'snail'], ['جرج', 'noun', 'rat'], ['نەهەنگ', 'noun', 'whale'],
  ['قوو', 'noun', 'swan'], ['کەمتیار', 'noun', 'hyena'], ['گڕکان', 'noun', 'volcano'], ['دوورگە', 'noun', 'island'], ['بیابان', 'noun', 'desert'],
  ['لووتکە', 'noun', 'summit, peak'], ['کەناراو', 'noun', 'shore, coast'], ['بەنداو', 'noun', 'dam'], ['شەپۆل', 'noun', 'wave'],
  ['خۆڵەمێش', 'noun', 'ash'], ['تۆو', 'noun', 'seed'], ['هێلانە', 'noun', 'nest'], ['دڕک', 'noun', 'thorn'], ['نێرگز', 'noun', 'daffodil, narcissus'],
  ['بەڕوو', 'noun', 'oak'], ['وەنەوشە', 'noun', 'violet (flower)'], ['سوێسن', 'noun', 'iris (flower)'], ['بەیبوون', 'noun', 'chamomile'],
  ['گەزنە', 'noun', 'nettle'], ['قامیش', 'noun', 'reed'], ['سپیندار', 'noun', 'poplar'], ['چنار', 'noun', 'plane tree'], ['کاژ', 'noun', 'pine'],
  ['خونچە', 'noun', 'bud'], ['پریشک', 'noun', 'spark'], ['بڵێسە', 'noun', 'flame'], ['ئەڵماس', 'noun', 'diamond'], ['مرواری', 'noun', 'pearl'],
  ['قەوزە', 'noun', 'moss, algae'], ['قەزوان', 'noun', 'terebinth (tree)'], ['زەلکاو', 'noun', 'swamp, marsh'], ['نسار', 'noun', 'shady slope'],
  ['بەرۆژ', 'noun', 'sunny slope'], ['پووش', 'noun', 'hay, dry grass'], ['خوری', 'noun', 'wool'], ['زەنگۆڵە', 'noun', 'small bell'],
  ['کۆخ', 'noun', 'hut'], ['عەمبار', 'noun', 'storehouse'], ['بێستان', 'noun', 'vegetable garden'], ['جۆگە', 'noun', 'irrigation channel'],
  ['کوێخا', 'noun', 'village headman'], ['ناڵ', 'noun', 'horseshoe'], ['گاڕان', 'noun', 'cattle herd'], ['گۆپاڵ', 'noun', 'shepherd’s stick'],
  ['کادێن', 'noun', 'straw barn'], ['کەپر', 'noun', 'leafy shelter'], ['پلوورە', 'noun', 'beehive'], ['هەوێن', 'noun', 'yoghurt starter'],
  ['دەستاڕ', 'noun', 'hand mill'], ['گاسن', 'noun', 'ploughshare'], ['نیر', 'noun', 'yoke'], ['مێو', 'noun', 'grapevine'], ['لەوەڕگە', 'noun', 'pasture'],
  ['هەنبانە', 'noun', 'skin bag'], ['کورتان', 'noun', 'packsaddle'], ['هەوسار', 'noun', 'halter'], ['لغاو', 'noun', 'bridle'],
  ['تەپاڵە', 'noun', 'dried dung (fuel)'], ['کارێز', 'noun', 'qanat (water tunnel)'], ['بەیار', 'noun', 'fallow land'], ['هەوا', 'noun', 'air'],
  ['تۆز', 'noun', 'dust'], ['تیشک', 'noun', 'ray, sunbeam'], ['سێبەر', 'noun', 'shade, shadow'], ['چەتر', 'noun', 'umbrella'], ['لافاو', 'noun', 'flood'],
  ['هەڵم', 'noun', 'steam, vapour'], ['گەرمیپێو', 'noun', 'thermometer'], ['هەورەگرمە', 'noun', 'thunder'], ['شەونم', 'noun', 'dew'],
  ['زوقم', 'noun', 'hoarfrost'], ['شەختە', 'noun', 'hard frost'], ['کڕێوە', 'noun', 'snowstorm, blizzard'], ['گەردەلوول', 'noun', 'whirlwind'],
  ['هەرەس', 'noun', 'avalanche'], ['وشکەساڵی', 'noun', 'drought'], ['سروە', 'noun', 'breeze'], ['مانگەشەو', 'noun', 'moonlight'],
  ['شلێوە', 'noun', 'sleet'], ['تراویلکە', 'noun', 'mirage'], ['قەساب', 'noun', 'butcher'], ['سەرتاش', 'noun', 'barber'], ['دارتاش', 'noun', 'carpenter'],
  ['باخەوان', 'noun', 'gardener'], ['پۆستەچی', 'noun', 'postman'], ['فڕۆکەوان', 'noun', 'pilot'], ['گارسۆن', 'noun', 'waiter'],
  ['گوڵفرۆش', 'noun', 'florist'], ['چایچی', 'noun', 'tea seller'], ['کەبابچی', 'noun', 'kebab seller'], ['دەرمانساز', 'noun', 'pharmacist'],
  ['دەرهێنەر', 'noun', 'film director'], ['ڕاهێنەر', 'noun', 'sports coach'], ['شاعیر', 'noun', 'poet'], ['مۆسیقاژەن', 'noun', 'musician'],
  ['جادووگەر', 'noun', 'magician'], ['گاوان', 'noun', 'cowherd'], ['ئاشەوان', 'noun', 'miller'], ['ناڵبەند', 'noun', 'farrier'],
  ['پینەچی', 'noun', 'cobbler'], ['حەماڵ', 'noun', 'porter'], ['بەیتار', 'noun', 'vet'], ['پەیامنێر', 'noun', 'reporter'],
  ['نیگارکێش', 'noun', 'painter (artist)'], ['پەیکەرتاش', 'noun', 'sculptor'], ['مێژوونووس', 'noun', 'historian'], ['دەریاوان', 'noun', 'sailor'],
  ['هەنگەوان', 'noun', 'beekeeper'], ['چەرچی', 'noun', 'pedlar'], ['ناوبژیوان', 'noun', 'referee'], ['زێڕینگەر', 'noun', 'goldsmith'],
  ['تەلارساز', 'noun', 'architect'], ['زانکۆ', 'noun', 'university'], ['خواردنگە', 'noun', 'restaurant'], ['سینەما', 'noun', 'cinema'],
  ['پۆستەخانە', 'noun', 'post office'], ['بانک', 'noun', 'bank (for money)'], ['پەیکەر', 'noun', 'statue'], ['یاریگا', 'noun', 'stadium'],
  ['باڵەخانە', 'noun', 'building'], ['کۆشک', 'noun', 'palace'], ['کارگە', 'noun', 'factory'], ['نووسینگە', 'noun', 'office'],
  ['شارۆچکە', 'noun', 'small town'], ['پێشانگا', 'noun', 'exhibition'], ['کلینیک', 'noun', 'clinic'], ['گەراج', 'noun', 'garage (for cars)'],
  ['سێرک', 'noun', 'circus'], ['کتێبفرۆشی', 'noun', 'bookshop'], ['ئاسانسۆر', 'noun', 'lift, elevator'], ['دادگا', 'noun', 'court (of law)'],
  ['مەلەوانگە', 'noun', 'swimming pool'], ['حەوز', 'noun', 'water basin, pool'], ['پۆستەر', 'noun', 'poster'], ['چاپخانە', 'noun', 'printing house'],
  ['پەیمانگا', 'noun', 'institute'], ['ستوون', 'noun', 'pillar, column'], ['تاقیگە', 'noun', 'laboratory'], ['هۆڵ', 'noun', 'hall (for events)'],
  ['کەلاوە', 'noun', 'ruin'], ['شۆستە', 'noun', 'pavement, sidewalk'], ['تایە', 'noun', 'wheel'], ['بزوێنەر', 'noun', 'engine'],
  ['میترۆ', 'noun', 'underground, metro'], ['ترام', 'noun', 'tram'], ['ئەمبوڵانس', 'noun', 'ambulance'], ['بەنزین', 'noun', 'petrol'],
  ['تونێل', 'noun', 'tunnel'], ['هۆڕن', 'noun', 'horn (of a car)'], ['گالیسکە', 'noun', 'horse carriage'], ['کەلەک', 'noun', 'raft'],
  ['لەنگەر', 'noun', 'anchor'], ['قامچی', 'noun', 'whip'], ['ئاوزەنگی', 'noun', 'stirrup'], ['هەگبە', 'noun', 'saddlebag'],
  ['سوکان', 'noun', 'steering wheel'], ['برێک', 'noun', 'brake'], ['فارگۆن', 'noun', 'wagon (of a train)'], ['پەڕەشووت', 'noun', 'parachute'],
  ['تەلەفریک', 'noun', 'cable car'], ['تووڵەڕێ', 'noun', 'narrow path'], ['چوارڕێ', 'noun', 'crossroads'], ['دووربین', 'noun', 'binoculars'],
  ['ڤیزا', 'noun', 'visa'], ['ناسنامە', 'noun', 'identity card'], ['کەلوپەل', 'noun', 'belongings'], ['میوانخانە', 'noun', 'guest house'],
  ['شوێنەوار', 'noun', 'ancient site'], ['توێشوو', 'noun', 'food for the journey'], ['گومرگ', 'noun', 'customs (at a border)'],
  ['بەندەر', 'noun', 'harbour, port'], ['چادر', 'noun', 'tent (for camping)'], ['کوبە', 'noun', 'kibbeh (stuffed balls)'], ['زەڵاتە', 'noun', 'salad'],
  ['ترشیات', 'noun', 'pickles'], ['مرەبا', 'noun', 'jam'], ['دۆشاو', 'noun', 'grape molasses'], ['حەڵوا', 'noun', 'halva'],
  ['پاقلاوە', 'noun', 'baklava'], ['پیتزا', 'noun', 'pizza'], ['مەعکەرۆنی', 'noun', 'pasta'], ['ساندویچ', 'noun', 'sandwich'],
  ['هەمبەرگەر', 'noun', 'hamburger'], ['چپس', 'noun', 'crisps'], ['چوکلێت', 'noun', 'chocolate'], ['ئایسکرێم', 'noun', 'ice cream'],
  ['کێک', 'noun', 'cake'], ['پسکیت', 'noun', 'biscuit'], ['بنێشت', 'noun', 'chewing gum'], ['سرکە', 'noun', 'vinegar'],
  ['هێلکەوڕۆن', 'noun', 'fried eggs'], ['شیربرنج', 'noun', 'rice pudding'], ['قەیماخ', 'noun', 'clotted cream'], ['دارچین', 'noun', 'cinnamon'],
  ['خۆشاو', 'noun', 'compote'], ['سەروپێ', 'noun', 'head and trotters soup'], ['دۆخەوا', 'noun', 'yoghurt soup'], ['باسووق', 'noun', 'grape leather'],
  ['سماق', 'noun', 'sumac'], ['زەنجەفیل', 'noun', 'ginger'], ['مێخەک', 'noun', 'clove (spice)'], ['هێل', 'noun', 'cardamom'],
  ['زەعفەران', 'noun', 'saffron'], ['کونجی', 'noun', 'sesame'], ['هەویرترش', 'noun', 'sourdough'], ['قاورمە', 'noun', 'preserved fried meat'],
  ['ڕشتە', 'noun', 'noodles'], ['نیسکێنە', 'noun', 'lentil soup'], ['لۆرک', 'noun', 'whey cheese'], ['ژەک', 'noun', 'beestings (first milk)'],
  ['گەزۆ', 'noun', 'manna (tree honeydew)'], ['ڕەشکە', 'noun', 'nigella seeds'], ['ئەسکوێ', 'noun', 'ladle'], ['بێژنگ', 'noun', 'sieve'],
  ['تیرۆک', 'noun', 'rolling pin'], ['خوێدان', 'noun', 'salt shaker'], ['شەکردان', 'noun', 'sugar bowl'], ['قاپشۆر', 'noun', 'dishwasher'],
  ['سەماوەر', 'noun', 'samovar'], ['تێرمۆس', 'noun', 'thermos flask'], ['کاسە', 'noun', 'bowl'], ['قاپ', 'noun', 'plate'],
  ['ئیستیکان', 'noun', 'tea glass'], ['بەروانکە', 'noun', 'apron'], ['سەرقاپ', 'noun', 'pot lid'], ['شیش', 'noun', 'skewer'],
  ['کەوگیر', 'noun', 'skimmer'], ['قوڵپ', 'noun', 'handle (of a cup)'], ['گۆزە', 'noun', 'clay water jug'], ['کووپە', 'noun', 'large clay jar'],
  ['قازان', 'noun', 'cauldron'], ['دیزە', 'noun', 'clay cooking pot'], ['ماشە', 'noun', 'fire tongs'], ['مەنقەڵ', 'noun', 'brazier'],
  ['تەنەکە', 'noun', 'tin can (for oil)'], ['مەسینە', 'noun', 'ewer (metal water jug)'], ['سێپا', 'noun', 'cooking tripod'], ['بادەم', 'noun', 'almond'],
  ['فندق', 'noun', 'hazelnut'], ['فستق', 'noun', 'pistachio'], ['تووتڕک', 'noun', 'blackberry'], ['شلیک', 'noun', 'strawberry'],
  ['خورما', 'noun', 'date (fruit)'], ['مێوژ', 'noun', 'raisin'], ['کیوی', 'noun', 'kiwi (fruit)'], ['ئەنەناس', 'noun', 'pineapple'],
  ['لالەنگی', 'noun', 'tangerine'], ['مانگۆ', 'noun', 'mango'], ['ئەڤۆکادۆ', 'noun', 'avocado'], ['توێکڵ', 'noun', 'peel, shell'],
  ['گۆیژ', 'noun', 'hawthorn berry'], ['شیلان', 'noun', 'rosehip'], ['نارنج', 'noun', 'bitter orange'], ['هێشوو', 'noun', 'bunch of grapes'],
  ['کاکڵە', 'noun', 'walnut kernel'], ['بەرسیلە', 'noun', 'unripe grapes'], ['شەمامە', 'noun', 'small scented melon'], ['کرۆسک', 'noun', 'wild pear'],
  ['کەستانە', 'noun', 'chestnut'], ['سپێناخ', 'noun', 'spinach'], ['بامێ', 'noun', 'okra'], ['فاسۆلیا', 'noun', 'beans'], ['پاقلە', 'noun', 'broad bean'],
  ['توور', 'noun', 'radish'], ['شێلم', 'noun', 'turnip'], ['کەرەوز', 'noun', 'celery'], ['مەعدەنووس', 'noun', 'parsley'], ['کاهوو', 'noun', 'lettuce'],
  ['ڕێحانە', 'noun', 'basil'], ['قارچک', 'noun', 'mushroom'], ['چەوەندەر', 'noun', 'beetroot'], ['پۆلکە', 'noun', 'peas'],
  ['قەڕنابیت', 'noun', 'cauliflower'], ['برۆکۆلی', 'noun', 'broccoli'], ['کەنگر', 'noun', 'gundelia (thistle)'], ['نەعنا', 'noun', 'mint'],
  ['ماش', 'noun', 'mung beans'], ['شویت', 'noun', 'dill'], ['گژنیژ', 'noun', 'coriander'], ['ڕێواس', 'noun', 'rhubarb'],
  ['ترۆزی', 'noun', 'Armenian cucumber'], ['پەڵپینە', 'noun', 'purslane'], ['تۆڵەکە', 'noun', 'mallow'], ['ترشۆکە', 'noun', 'sorrel'],
  ['جاترە', 'noun', 'thyme'], ['کەوەر', 'noun', 'leek'], ['سۆیا', 'noun', 'soya bean'], ['کاردوو', 'noun', 'arum (wild greens)'],
  ['شنگ', 'noun', 'meadow salsify'], ['پەردە', 'noun', 'curtain'], ['دۆشەک', 'noun', 'mattress'], ['چەرچەف', 'noun', 'bed sheet'],
  ['گەسک', 'noun', 'broom'], ['قەنەفە', 'noun', 'sofa'], ['دۆڵاب', 'noun', 'cupboard'], ['ڕەفە', 'noun', 'shelf'], ['بێشکە', 'noun', 'cradle'],
  ['باڵکۆن', 'noun', 'balcony'], ['سابوون', 'noun', 'soap'], ['خاولی', 'noun', 'towel'], ['ئوتوو', 'noun', 'iron (for clothes)'],
  ['مۆم', 'noun', 'candle'], ['جلشۆر', 'noun', 'washing machine'], ['ژێرزەمین', 'noun', 'cellar, basement'], ['قفڵ', 'noun', 'padlock'],
  ['گوڵدان', 'noun', 'vase'], ['ڕیس', 'noun', 'woollen yarn'], ['تەشی', 'noun', 'spindle'], ['تەون', 'noun', 'loom'],
  ['بەڕە', 'noun', 'kilim (flat-woven rug)'], ['جاجم', 'noun', 'jajim (striped cover)'], ['حەسیر', 'noun', 'straw mat'],
  ['هەیوان', 'noun', 'porch, veranda'], ['کوانوو', 'noun', 'hearth'], ['دووکەڵکێش', 'noun', 'chimney'], ['ڕۆچنە', 'noun', 'skylight (roof hole)'],
  ['تەشت', 'noun', 'washtub'], ['فانۆس', 'noun', 'lantern'], ['دیوەخان', 'noun', 'guest hall'], ['خشت', 'noun', 'brick'],
  ['مەڕمەڕ', 'noun', 'marble (stone)'], ['جزدان', 'noun', 'wallet'], ['کامێرا', 'noun', 'camera'], ['پاتری', 'noun', 'battery'],
  ['باڵۆن', 'noun', 'balloon'], ['ڕۆبۆت', 'noun', 'robot'], ['لاپتۆپ', 'noun', 'laptop'], ['شاشە', 'noun', 'screen'], ['کیبۆرد', 'noun', 'keyboard'],
  ['ڕۆژنامە', 'noun', 'newspaper'], ['گۆڤار', 'noun', 'magazine'], ['ڕۆژژمێر', 'noun', 'calendar'], ['تابلۆ', 'noun', 'painting'],
  ['شانە', 'noun', 'comb'], ['بووکەڵە', 'noun', 'doll'], ['قەفەز', 'noun', 'cage'], ['عەتر', 'noun', 'perfume'], ['پوول', 'noun', 'postage stamp'],
  ['شقارتە', 'noun', 'matches (for fire)'], ['وردبین', 'noun', 'microscope'], ['دەمامک', 'noun', 'mask'], ['کیسە', 'noun', 'pouch, small bag'],
  ['نینۆکبڕ', 'noun', 'nail clippers'], ['چاپکەر', 'noun', 'printer'], ['کاسێت', 'noun', 'cassette'], ['قەیتان', 'noun', 'shoelace, cord'],
  ['مەقەست', 'noun', 'scissors'], ['فڵچە', 'noun', 'brush'], ['دەزوو', 'noun', 'thread'], ['تۆڕ', 'noun', 'net'], ['تەل', 'noun', 'wire'],
  ['بۆیاخ', 'noun', 'paint'], ['سەتڵ', 'noun', 'bucket'], ['پەمپ', 'noun', 'pump'], ['بۆڕی', 'noun', 'pipe (for water)'], ['زنجیر', 'noun', 'chain'],
  ['تەختە', 'noun', 'plank, board'], ['تەرازوو', 'noun', 'scales (for weighing)'], ['مەتر', 'noun', 'tape measure'], ['بەن', 'noun', 'string'],
  ['گرێ', 'noun', 'knot'], ['پاچ', 'noun', 'pickaxe'], ['تەشوێ', 'noun', 'adze'], ['کەلبەتان', 'noun', 'pincers'], ['ڕەندە', 'noun', 'plane (for wood)'],
  ['بورغی', 'noun', 'screw'], ['دەرنەفیس', 'noun', 'screwdriver'], ['شەن', 'noun', 'pitchfork'], ['سووژن', 'noun', 'big sewing needle'],
  ['مەڵەغان', 'noun', 'scythe'], ['هەسان', 'noun', 'whetstone'], ['مەنگەنە', 'noun', 'vice (tool)'], ['پەرگار', 'noun', 'compass (for circles)'],
  ['چیمەنتۆ', 'noun', 'cement'], ['گوێزان', 'noun', 'razor'], ['مۆلیدە', 'noun', 'generator'], ['دەسک', 'noun', 'handle (of a tool)'],
  ['قاڵب', 'noun', 'mould (for shaping)'], ['شاڵ', 'noun', 'shawl'], ['دوگمە', 'noun', 'button'], ['گیرفان', 'noun', 'pocket'],
  ['لۆکە', 'noun', 'cotton'], ['قوماش', 'noun', 'fabric'], ['زیو', 'noun', 'silver'], ['پاڵتۆ', 'noun', 'coat'], ['دەستبەند', 'noun', 'bracelet'],
  ['بێجامە', 'noun', 'pyjamas'], ['تیشێرت', 'noun', 'T-shirt'], ['دەستکێش', 'noun', 'glove'], ['لەچک', 'noun', 'headscarf'],
  ['ئێلەک', 'noun', 'waistcoat'], ['مەخمەڵ', 'noun', 'velvet'], ['ئاوریشم', 'noun', 'silk'], ['پۆتین', 'noun', 'boot'], ['نەعل', 'noun', 'slipper'],
  ['مووروو', 'noun', 'bead'], ['سووراو', 'noun', 'lipstick'], ['شەپقە', 'noun', 'brimmed hat'], ['دەرپێ', 'noun', 'underpants'],
  ['یەخە', 'noun', 'collar'], ['خشڵ', 'noun', 'jewellery'], ['کەتان', 'noun', 'linen'], ['کاڵە', 'noun', 'rawhide shoe'], ['خەفتان', 'noun', 'kaftan'],
  ['فەقیانە', 'noun', 'long trailing sleeve'], ['شەپک', 'noun', 'Kurdish jacket'], ['مەرجان', 'noun', 'coral'], ['یاقووت', 'noun', 'ruby'],
  ['پاوانە', 'noun', 'anklet'], ['لووتەوانە', 'noun', 'nose ring'], ['گۆنا', 'noun', 'cheek'], ['چەناگە', 'noun', 'chin'], ['ڕیش', 'noun', 'beard'],
  ['برژانگ', 'noun', 'eyelash'], ['گەروو', 'noun', 'throat'], ['ئانیشک', 'noun', 'elbow'], ['پێست', 'noun', 'skin'], ['ئارەقە', 'noun', 'sweat'],
  ['مست', 'noun', 'fist'], ['ناوک', 'noun', 'belly button'], ['ڕان', 'noun', 'thigh'], ['پاژنە', 'noun', 'heel'], ['جگەر', 'noun', 'liver'],
  ['گورچیلە', 'noun', 'kidney'], ['گەدە', 'noun', 'stomach'], ['ماسوولکە', 'noun', 'muscle'], ['مەچەک', 'noun', 'wrist'], ['کەزی', 'noun', 'braid'],
  ['گوێزینگ', 'noun', 'ankle'], ['پەراسوو', 'noun', 'rib'], ['بسک', 'noun', 'lock of hair'], ['پووک', 'noun', 'gum (of the teeth)'],
  ['لوولاق', 'noun', 'shin'], ['مەڵهەم', 'noun', 'ointment'], ['ڕەچەتە', 'noun', 'prescription'], ['ڤیتامین', 'noun', 'vitamin'],
  ['ڤاکسین', 'noun', 'vaccine'], ['هەڵامەت', 'noun', 'cold (illness)'], ['باوێشک', 'noun', 'yawn'], ['پژمین', 'noun', 'sneeze'],
  ['زیپکە', 'noun', 'pimple'], ['ڤایرۆس', 'noun', 'virus'], ['میکرۆب', 'noun', 'germ'], ['هەستیاری', 'noun', 'allergy'], ['پارێز', 'noun', 'diet'],
  ['گیتار', 'noun', 'guitar'], ['پیانۆ', 'noun', 'piano'], ['ئۆرگ', 'noun', 'keyboard (music)'], ['فلووت', 'noun', 'concert flute'],
  ['مایکرۆفۆن', 'noun', 'microphone'], ['کۆنسێرت', 'noun', 'concert'], ['نۆتە', 'noun', 'musical note'], ['ئەلبووم', 'noun', 'album (music)'],
  ['کەمانچە', 'noun', 'spike fiddle'], ['عوود', 'noun', 'oud'], ['نەی', 'noun', 'reed flute'], ['بڵندگۆ', 'noun', 'loudspeaker'],
  ['ئۆرکێسترا', 'noun', 'orchestra'], ['کۆرس', 'noun', 'choir'], ['ئەکۆردیۆن', 'noun', 'accordion'], ['سەنتوور', 'noun', 'hammered dulcimer'],
  ['چەنگ', 'noun', 'harp'], ['قەوان', 'noun', 'vinyl record'], ['گرامافۆن', 'noun', 'gramophone'], ['تێنس', 'noun', 'tennis'],
  ['باسکە', 'noun', 'basketball'], ['باڵە', 'noun', 'volleyball'], ['مەدالیا', 'noun', 'medal'], ['جام', 'noun', 'cup (trophy)'], ['تیپ', 'noun', 'team'],
  ['وەرزشوان', 'noun', 'athlete'], ['جۆلانە', 'noun', 'swing'], ['بۆکسێن', 'noun', 'boxing'], ['کاراتێ', 'noun', 'karate'],
  ['جیمناستیک', 'noun', 'gymnastics'], ['ماراسۆن', 'noun', 'marathon'], ['شاخەوان', 'noun', 'mountain climber'], ['زار', 'noun', 'dice'],
  ['دۆمینە', 'noun', 'dominoes'], ['تاوڵە', 'noun', 'backgammon'], ['دامە', 'noun', 'draughts'], ['هەڵمات', 'noun', 'marble (for games)'],
  ['کۆلارە', 'noun', 'kite'], ['فیکە', 'noun', 'whistle'], ['بلیارد', 'noun', 'billiards'], ['چاوشارکێ', 'noun', 'hide-and-seek'],
  ['مزراح', 'noun', 'spinning top'], ['جلیت', 'noun', 'jereed (horse game)'], ['فەرهەنگ', 'noun', 'dictionary'], ['ژمارە', 'noun', 'number'],
  ['ئەلفوبێ', 'noun', 'alphabet'], ['ڕستە', 'noun', 'sentence'], ['لاپەڕە', 'noun', 'page'], ['سێگۆشە', 'noun', 'triangle'],
  ['چوارگۆشە', 'noun', 'square'], ['بازنە', 'noun', 'circle'], ['تەختەڕەش', 'noun', 'blackboard'], ['تەباشیر', 'noun', 'chalk'],
  ['بیرکاری', 'noun', 'maths'], ['ڕۆمان', 'noun', 'novel'], ['بەرگ', 'noun', 'book cover'], ['مەرەکەب', 'noun', 'ink'], ['لاکێشە', 'noun', 'rectangle'],
  ['هەرەم', 'noun', 'pyramid'], ['نمرە', 'noun', 'mark (at school)'], ['جوگرافیا', 'noun', 'geography'], ['تەلەسکۆپ', 'noun', 'telescope'],
  ['دەستنووس', 'noun', 'manuscript'], ['دەستگیران', 'noun', 'fiancé(e)'], ['تارا', 'noun', 'bridal veil'], ['فێستیڤاڵ', 'noun', 'festival'],
  ['چەپک', 'noun', 'bouquet'], ['جەژنانە', 'noun', 'feast-day gift'], ['مەشخەڵ', 'noun', 'torch (with a flame)'], ['بەربووک', 'noun', 'bride’s escort'],
  ['برازاوا', 'noun', 'best man'], ['جیازی', 'noun', 'trousseau'], ['شاباش', 'noun', 'wedding dance tip'], ['ئاسن', 'noun', 'iron'],
  ['ئاست', 'noun', 'level'], ['ئالا', 'noun', 'flag'], ['ئەرز', 'noun', 'ground, land'], ['باڵا', 'noun', 'height, stature'],
  ['بازن', 'noun', 'bracelet'], ['بانگ', 'noun', 'call'], ['بەخت', 'noun', 'luck'], ['بەند', 'noun', 'string, tie'],
  ['بەڵا', 'noun', 'trouble, misfortune'], ['بەزم', 'noun', 'fun, merriment'], ['بوار', 'noun', 'field, chance'], ['بنکە', 'noun', 'base, centre'],
  ['بەها', 'noun', 'value'], ['چاکە', 'noun', 'goodness, good deed'], ['چەرم', 'noun', 'leather'], ['چرکە', 'noun', 'second (of time)'],
  ['چێشت', 'noun', 'dish, cooked food'], ['داوا', 'noun', 'request'], ['دانە', 'noun', 'grain, piece'], ['دەرس', 'noun', 'lesson'],
  ['دەرد', 'noun', 'pain, sorrow'], ['دۆست', 'noun', 'friend'], ['دراو', 'noun', 'money, coin'], ['دیار', 'adjective', 'visible, clear'],
  ['فریا', 'noun', 'help, rescue'], ['گۆشە', 'noun', 'corner, angle'], ['گرفت', 'noun', 'problem'], ['گڵۆپ', 'noun', 'light bulb'],
  ['هێمن', 'adjective', 'calm'], ['هێما', 'noun', 'sign, symbol'], ['جەرگ', 'noun', 'liver'], ['جووت', 'noun', 'pair'], ['جێگا', 'noun', 'place'],
  ['کاوڕ', 'noun', 'ram'], ['کارگ', 'noun', 'mushroom'], ['کەرت', 'noun', 'section, piece'], ['کەڵک', 'noun', 'benefit, use'],
  ['کەوڵ', 'noun', 'fur, hide'], ['کۆتا', 'noun', 'last, end'], ['کۆنە', 'adjective', 'old, worn'], ['لەقە', 'noun', 'kick'],
  ['ماوە', 'noun', 'period, distance'], ['مەرج', 'noun', 'condition, term'], ['مەشق', 'noun', 'exercise, drill'], ['مەلە', 'noun', 'swimming'],
  ['ناسک', 'adjective', 'delicate'], ['نەوت', 'noun', 'oil, petroleum'], ['نیوە', 'noun', 'half'], ['نێرە', 'adjective', 'male'],
  ['نۆرە', 'noun', 'turn (in a line)'], ['پایز', 'noun', 'autumn'], ['پەند', 'noun', 'proverb, lesson'], ['پەڕە', 'noun', 'page'],
  ['پەلە', 'noun', 'hurry'], ['پەنا', 'noun', 'shelter'], ['پەست', 'adjective', 'upset, low'], ['پەری', 'noun', 'fairy'], ['قاپی', 'noun', 'door'],
  ['قەند', 'noun', 'lump sugar'], ['قوڕگ', 'noun', 'throat'], ['قوفڵ', 'noun', 'lock'], ['ڕادە', 'noun', 'degree, extent'],
  ['ڕەوە', 'noun', 'herd, flock'], ['ڕەوش', 'noun', 'conduct, situation'], ['سادە', 'adjective', 'simple'], ['ساوا', 'noun', 'baby'],
  ['سەما', 'noun', 'dance'], ['سەیر', 'adjective', 'strange'], ['سەخت', 'adjective', 'hard, difficult'], ['سەدە', 'noun', 'century'],
  ['سوود', 'noun', 'benefit'], ['سووچ', 'noun', 'corner'], ['شایی', 'noun', 'wedding party'], ['شێوە', 'noun', 'shape, form'], ['شیعر', 'noun', 'poem'],
  ['شوێن', 'noun', 'place'], ['شاخە', 'noun', 'branch'], ['تاقە', 'adjective', 'single, only'], ['تەنگ', 'adjective', 'narrow, tight'],
  ['تەپڵ', 'noun', 'drum'], ['تەخت', 'noun', 'bed, throne'], ['تیرە', 'noun', 'clan, tribe'], ['تۆڵە', 'noun', 'revenge'], ['توڕە', 'adjective', 'angry'],
  ['توێژ', 'noun', 'layer'], ['واتا', 'noun', 'meaning'], ['واژۆ', 'noun', 'signature'], ['وێژە', 'noun', 'literature'], ['وەرز', 'noun', 'season'],
  ['وشکی', 'noun', 'dryness'], ['وتار', 'noun', 'article, speech'], ['خێرا', 'adjective', 'fast'], ['خوان', 'noun', 'spread table, meal'],
  ['خراپ', 'adjective', 'bad'], ['زەنگ', 'noun', 'bell'], ['زیرە', 'noun', 'cumin'], ['زیان', 'noun', 'harm, loss'], ['زیاد', 'adjective', 'more'],
  ['ژەنگ', 'noun', 'rust'], ['ژیری', 'noun', 'cleverness, wisdom'], ['یاسا', 'noun', 'law'], ['یانە', 'noun', 'club'], ['یەکە', 'noun', 'unit'],
  ['ئاسۆ', 'noun', 'horizon'], ['ئێرە', 'adverb', 'here'], ['شۆڕش', 'noun', 'revolution'], ['شکست', 'noun', 'defeat'], ['وەها', 'adverb', 'such, so'],
  ['هەوڵ', 'noun', 'effort, try'], ['تەلە', 'noun', 'trap'], ['تەپە', 'noun', 'mound'], ['لانە', 'noun', 'nest, den'], ['شەوق', 'noun', 'light, shine'],
  ['کاتی', 'adjective', 'temporary'], ['کینە', 'noun', 'grudge'], ['پاکی', 'noun', 'cleanness, purity'], ['نزمی', 'noun', 'lowness'],
  ['ترشی', 'noun', 'pickles, sourness'], ['تاڵی', 'noun', 'bitterness'], ['گەشە', 'noun', 'growth'], ['گەمە', 'noun', 'game, play'],
  ['کایە', 'noun', 'game, sphere'], ['لادێ', 'noun', 'countryside, village'], ['شاژن', 'noun', 'queen'], ['ئاغا', 'noun', 'landlord, agha'],
  ['خانم', 'noun', 'lady'], ['کاکە', 'noun', 'big brother (polite)'], ['باجی', 'noun', 'aunt, older sister (polite)'], ['مامە', 'noun', 'uncle (polite)'],
  ['پیری', 'noun', 'old age'], ['لاوی', 'noun', 'youth'], ['سینە', 'noun', 'chest'], ['باسک', 'noun', 'arm'],
  ['هزری', 'adjective', 'intellectual, mental'], ['جزمە', 'noun', 'boots'], ['کوپە', 'noun', 'large clay jar'], ['سەکۆ', 'noun', 'platform'],
  ['ئەوین', 'noun', 'love'], ['ئامێر', 'noun', 'device, tool'], ['خەیاڵ', 'noun', 'imagination'], ['زانست', 'noun', 'science'],
  ['سەرۆک', 'noun', 'leader, president'], ['مێژوو', 'noun', 'history'], ['بەڵگە', 'noun', 'proof, document'], ['تەمەن', 'noun', 'age'],
  ['نیشان', 'noun', 'sign, mark'], ['ئاشتی', 'noun', 'peace'], ['ئازاد', 'adjective', 'free'], ['ژینگە', 'noun', 'environment'],
  ['کەناڵ', 'noun', 'channel'], ['وەرزش', 'noun', 'sport'], ['گومان', 'noun', 'doubt'], ['ڕابەر', 'noun', 'guide, leader'], ['بەهرە', 'noun', 'talent'],
  ['کۆچەر', 'noun', 'nomad, migrant'], ['بەیان', 'noun', 'dawn'], ['خزمەت', 'noun', 'service'], ['گەڕان', 'noun', 'search, wandering'],
  ['پڕۆژە', 'noun', 'project'],
];

/** Soranî words that only a guess may be. */
export const CKB_GUESSES = [
  ['قژ', 'noun', 'hair'], ['مل', 'noun', 'neck'], ['سک', 'noun', 'belly'], ['دڵ', 'noun', 'heart'], ['دەرمانخانە', 'noun', 'pharmacy'],
  ['نانەواخانە', 'noun', 'bakery'], ['پەلکەزێڕینە', 'noun', 'rainbow'], ['ئەنگوستیلە', 'noun', 'ring (worn on the finger)'],
  ['کچ', 'noun', 'daughter, girl'], ['چا', 'noun', 'tea'], ['دۆ', 'noun', 'ayran (salted yoghurt drink)'], ['ژن', 'noun', 'woman'],
  ['دز', 'noun', 'thief'], ['دووشەممە', 'noun', 'Monday'], ['سێشەممە', 'noun', 'Tuesday'], ['چوارشەممە', 'noun', 'Wednesday'],
  ['پێنجشەممە', 'noun', 'Thursday'], ['هەینی', 'noun', 'Friday'], ['یەکشەممە', 'noun', 'Sunday'], ['شوبات', 'noun', 'February'],
  ['نیسان', 'noun', 'April'], ['ئایار', 'noun', 'May'], ['حوزەیران', 'noun', 'June'], ['تەممووز', 'noun', 'July'], ['ئاب', 'noun', 'August'],
  ['ئەیلوول', 'noun', 'September'], ['ڕاکردن', 'verb', 'to run'], ['کەوتن', 'verb', 'to fall; to go in'], ['دابەزین', 'verb', 'to go down, to get off'],
  ['وەستان', 'verb', 'to stop; to wait'], ['گریان', 'verb', 'to cry'], ['پێکەنین', 'verb', 'to laugh'], ['خەوتن', 'verb', 'to sleep'],
  ['سەماکردن', 'verb', 'to dance'], ['بیرکردنەوە', 'verb', 'to think'], ['هەڵبژاردن', 'verb', 'to choose'], ['گۆڕین', 'verb', 'to change'],
  ['بەردەوامبوون', 'verb', 'to continue, to keep going'], ['شاردنەوە', 'verb', 'to hide'], ['فریودان', 'verb', 'to trick'],
  ['پاراستن', 'verb', 'to guard, to protect'], ['دروستکردن', 'verb', 'to make, to build'], ['ڕازاندنەوە', 'verb', 'to decorate'],
  ['چاندن', 'verb', 'to plant'], ['دوورین', 'verb', 'to sew'], ['ناردن', 'verb', 'to send'], ['لێدان', 'verb', 'to beat (of the heart)'],
  ['ژەنین', 'verb', 'to play (an instrument)'], ['هەڵکردن', 'verb', 'to light (a fire)'], ['ئێشان', 'verb', 'to hurt'],
  ['سوپاسگوزار', 'adjective', 'grateful, thankful'], ['پڕ', 'adjective', 'full (of something)'], ['بێکەموکووڕی', 'adjective', 'flawless, complete'],
  ['میوانپەروەر', 'adjective', 'hospitable'], ['تا', 'noun', 'fever'], ['ئامادەکاری', 'noun', 'preparations'],
  ['چاوپێکەوتن', 'noun', 'a meeting (of two people)'], ['میواندارێتی', 'noun', 'hospitality'], ['پێ', 'noun', 'foot'],
  ['ڕۆژنامەنووس', 'noun', 'journalist'], ['با', 'noun', 'wind'], ['هەلیکۆپتەر', 'noun', 'helicopter'], ['تاقیکردنەوە', 'noun', 'exam'],
  ['سێ', 'numeral', 'three'], ['نۆ', 'numeral', 'nine'], ['دە', 'numeral', 'ten'], ['سی', 'numeral', 'thirty'], ['چل', 'numeral', 'forty'],
  ['جۆ', 'noun', 'barley'], ['گا', 'noun', 'ox'], ['کوندەپەپوو', 'noun', 'owl'], ['شەمشەمەکوێرە', 'noun', 'bat (animal)'], ['لم', 'noun', 'sand'],
  ['لق', 'noun', 'branch'], ['گوڵەبەڕۆژە', 'noun', 'sunflower'], ['بی', 'noun', 'willow'], ['کا', 'noun', 'straw'],
  ['ئاگرکوژێنەوە', 'noun', 'firefighter'], ['ئەستێرەناس', 'noun', 'astronomer'], ['سوپەرمارکێت', 'noun', 'supermarket'],
  ['کاروانسەرا', 'noun', 'caravanserai, old inn'], ['کل', 'noun', 'kohl'], ['بانگهێشتنامە', 'noun', 'invitation card'],
  ['سەرچۆپیکێش', 'noun', 'leader of the dance'], ['بەڵێ', 'particle', 'yes'], ['چەند', 'pronoun', 'how many'], ['ئێمە', 'pronoun', 'we'],
  ['ئێوە', 'pronoun', 'you (plural)'],
];

/** New Kurmancî rhyme prompts. */
export const KMR_PROMPTS = [
  'rojnamevan', 'çûnûhatin', 'helîkopter', 'kerî', 'hespsiwarî', 'televizyon', 'dilşikestî', 'balafirgeh', 'hevdîtin', 'pêşkeftin', 'serkeftin',
  'rêzgirtin', 'sihor', 'eylo', 'bilbil', 'tûtî', 'mûrî', 'cûcik', 'delfîn', 'canhêştir', 'canî', 'mehîn', 'baz', 'hechecik', 'kelmêş', 'marmêlke',
  'gamêş', 'kevjal', 'pezkovî', 'şeytanok', 'neheng', 'keftar', 'volkan', 'girav', 'beyaban', 'bendav', 'xwelî', 'şax', 'spîndar', 'çinar', 'gupik',
  'elmas', 'mirarî', 'kezwan', 'çirav', 'nizar', 'embar', 'bostan', 'cihok', 'muxtar', 'karwan', 'nal', 'garan', 'kadîn', 'kepir', 'kewar', 'destar',
  'nîr', 'çêrgeh', 'heban', 'kurtan', 'hevsar', 'lixav', 'sergîn', 'beyar', 'sîber', 'termometre', 'gurmîn', 'xûsar', 'seqem', 'bager', 'hişkesalî',
  'sirwe', 'heyveron', 'şilope', 'leylan', 'necar', 'postevan', 'balafirvan', 'garson', 'çayçî', 'kebabçî', 'dermansaz', 'derhêner', 'rahêner',
  'muzîkvan', 'sêrbaz', 'aşvan', 'nalbend', 'goşkar', 'hemal', 'beytar', 'nûçegihan', 'wênesaz', 'peykersaz', 'stêrnas', 'dîroknas', 'deryavan', 'mêşvan',
  'çerçî', 'hakem', 'zêrker', 'mîmar', 'xwaringeh', 'sînema', 'postexane', 'peyker', 'fabrîka', 'bajarok', 'pêşangeh', 'klînîk', 'asansor', 'dadgeh',
  'melevangeh', 'çapxane', 'laboratûar', 'kavil', 'peyarê', 'teker', 'metro', 'benzîn', 'tunel', 'siwar', 'korna', 'fayton', 'kelek', 'lenger', 'qamçî',
  'zengû', 'sûkan', 'vagon', 'teleferîk', 'şiverê', 'xaçerê', 'vîze', 'nasname', 'kelûpel', 'xan', 'mêvanxane', 'şûnwar', 'zewade', 'gumrik', 'bender',
  'selete', 'rîçal', 'peqlewe', 'pîza', 'meqarne', 'hamburger', 'çoklata', 'bestenî', 'sirke', 'hêkerûn', 'qeymax', 'darçîn', 'xoşav', 'serûpê', 'mehîr',
  'mêxek', 'zeferan', 'kuncî', 'qelî', 'rişte', 'gezo', 'tîrok', 'firaxşok', 'semawer', 'teyfik', 'îskan', 'derxûn', 'kefgîr', 'cer', 'maşe', 'manqel',
  'teneke', 'misîn', 'dûstan', 'tûfirengî', 'kîwî', 'ananas', 'mandarîn', 'mango', 'avokado', 'qalik', 'şîlan', 'gûşî', 'kakil', 'besîre', 'şemamok',
  'karçîn', 'kestane', 'spînax', 'bamye', 'fasûlî', 'baqil', 'tivir', 'kahû', 'polik', 'brokolî', 'kereng', 'nane', 'rêvas', 'tirozî', 'pirpar', 'tolik',
  'tirşo', 'cehter', 'soya', 'kardî', 'gêzî', 'qenepe', 'landik', 'balkon', 'pêjgîr', 'ûtî', 'cilşok', 'jêrzemîn', 'qifil', 'teşî', 'hesîr', 'dûkêş',
  'kulek', 'dîwanxane', 'mermer', 'cizdan', 'kamera', 'balon', 'ekran', 'klavye', 'salname', 'tablo', 'şeh', 'bûkik', 'hûrbîn', 'maske', 'nînokbir',
  'çaper', 'kaset', 'qeytan', 'firçe', 'tor', 'boyax', 'pompe', 'zincîr', 'texte', 'terazî', 'metre', 'tevir', 'tevşo', 'kelbetan', 'rende', 'burxî',
  'şûjin', 'kêlendî', 'hesan', 'mengene', 'pergel', 'çîmento', 'gûzan', 'jenerator', 'destik', 'bişkok', 'pembû', 'palto', 'pîjama', 'êlek', 'qedîfe',
  'şimik', 'morî', 'kil', 'şewqe', 'derpê', 'xişir', 'kitan', 'xeftan', 'lewendî', 'mircan', 'xirxal', 'hinarik', 'çene', 'gewrî', 'xwêdan', 'navik',
  'ran', 'pehnî', 'gede', 'masûlke', 'gûzek', 'parsû', 'pidû', 'melhem', 'reçete', 'vîtamîn', 'vaksîn', 'bêhnijîn', 'pizik', 'alerjî', 'keman', 'gîtar',
  'piyano', 'mîkrofon', 'konser', 'nota', 'kemançe', 'hoparlor', 'orkestra', 'koro', 'akordiyon', 'sentûr', 'çeng', 'gramofon', 'medalya', 'kûpa',
  'werzişvan', 'colan', 'karate', 'jîmnastîk', 'maraton', 'çiyager', 'zar', 'domîno', 'tawle', 'dame', 'xar', 'bafirok', 'bîlardo', 'veşartok', 'zîzok',
  'alfabe', 'çember', 'textereş', 'tebeşîr', 'matematîk', 'hibir', 'lakêşe', 'nimre', 'erdnîgarî', 'dergistî', 'xêlî', 'festîval', 'aheng', 'dawetname',
  'cejnane', 'meşale', 'berbû', 'birazava', 'sergovend', 'awir', 'cade', 'gulî', 'keşe', 'kuçe', 'lome', 'mode', 'pale', 'para', 'perî', 'pola', 'rejî',
  'rojî', 'sekû', 'stûr', 'şifa', 'terî', 'xuya', 'ziwa', 'kîte', 'nobe', 'paşa', 'xalî', 'benî', 'sipî', 'kopî', 'şilî', 'sarî', 'sorî', 'tenî', 'bîrî',
  'pace', 'peya', 'tajî', 'temî', 'tele', 'tepe', 'tûjî', 'xulî', 'zeng', 'zîvî', 'zuha', 'alîk', 'bazû', 'dirî', 'gêjî', 'jîrî', 'kend', 'qeda', 'reşî',
  'serî', 'tasa', 'tore', 'zorî',
];

/** New Soranî rhyme prompts. */
export const CKB_PROMPTS = [
  'سفرە', 'جامانە', 'داهاتوو', 'باینجان', 'بیبەر', 'دەموچاو', 'سەربان', 'بێری', 'ئەکتەر', 'سێزدە', 'تەویلە', 'فەردە', 'سڵاو', 'گوێرەکە', 'کەروێشک',
  'ژیشک', 'سمۆرە', 'مەیموون', 'پڵنگ', 'تووتی', 'مێروولە', 'جاڵجاڵۆکە', 'جووجەڵە', 'دۆلفین', 'جوانوو', 'ماین', 'باز', 'قوڵینگ', 'پەڕەسێلکە', 'دووپشک',
  'کوللە', 'مێشوولە', 'مارمێلکە', 'چەقەڵ', 'قرژاڵ', 'شەیتانۆکە', 'نەهەنگ', 'قوو', 'کەمتیار', 'گڕکان', 'دوورگە', 'بیابان', 'لووتکە', 'کەناراو', 'بەنداو',
  'هێلانە', 'بەڕوو', 'وەنەوشە', 'بەیبوون', 'گەزنە', 'سپیندار', 'چنار', 'پریشک', 'ئەڵماس', 'مرواری', 'قەزوان', 'زەلکاو', 'نسار', 'خوری', 'زەنگۆڵە',
  'عەمبار', 'بێستان', 'جۆگە', 'ناڵ', 'گاڕان', 'گۆپاڵ', 'کادێن', 'پلوورە', 'هەوێن', 'نیر', 'لەوەڕگە', 'هەنبانە', 'کورتان', 'هەوسار', 'لغاو', 'تەپاڵە',
  'بەیار', 'هەوا', 'تیشک', 'سێبەر', 'لافاو', 'هەورەگرمە', 'شەختە', 'کڕێوە', 'سروە', 'شلێوە', 'تراویلکە', 'سەرتاش', 'دارتاش', 'باخەوان', 'فڕۆکەوان',
  'گارسۆن', 'دەرمانساز', 'دەرهێنەر', 'ڕاهێنەر', 'شاعیر', 'جادووگەر', 'گاوان', 'ئاشەوان', 'ناڵبەند', 'حەماڵ', 'بەیتار', 'پەیامنێر', 'پەیکەرتاش',
  'دەریاوان', 'هەنگەوان', 'ناوبژیوان', 'زێڕینگەر', 'تەلارساز', 'خواردنگە', 'پۆستەخانە', 'پەیکەر', 'باڵەخانە', 'کۆشک', 'کارگە', 'نووسینگە', 'شارۆچکە',
  'مەلەوانگە', 'پۆستەر', 'چاپخانە', 'ستوون', 'تاقیگە', 'کەلاوە', 'شۆستە', 'بزوێنەر', 'ترام', 'بەنزین', 'گالیسکە', 'کەلەک', 'لەنگەر', 'سوکان', 'فارگۆن',
  'دووربین', 'ناسنامە', 'میوانخانە', 'شوێنەوار', 'توێشوو', 'بەندەر', 'زەڵاتە', 'دۆشاو', 'حەڵوا', 'پاقلاوە', 'مەعکەرۆنی', 'هەمبەرگەر', 'بنێشت', 'سرکە',
  'هێلکەوڕۆن', 'شیربرنج', 'دارچین', 'خۆشاو', 'دۆخەوا', 'مێخەک', 'زەعفەران', 'قاورمە', 'ڕشتە', 'نیسکێنە', 'ژەک', 'ڕەشکە', 'بێژنگ', 'خوێدان', 'شەکردان',
  'سەماوەر', 'ئیستیکان', 'بەروانکە', 'کەوگیر', 'قازان', 'ماشە', 'مەنقەڵ', 'تەنەکە', 'مەسینە', 'بادەم', 'ئەنەناس', 'شیلان', 'نارنج', 'هێشوو', 'کاکڵە',
  'بەرسیلە', 'شەمامە', 'کرۆسک', 'کەستانە', 'فاسۆلیا', 'پاقلە', 'توور', 'کاهوو', 'ڕێحانە', 'چەوەندەر', 'پۆلکە', 'ماش', 'ڕێواس', 'پەڵپینە', 'تۆڵەکە',
  'ترشۆکە', 'جاترە', 'کەوەر', 'سۆیا', 'کاردوو', 'شنگ', 'پەردە', 'دۆشەک', 'گەسک', 'بێشکە', 'باڵکۆن', 'سابوون', 'ئوتوو', 'ژێرزەمین', 'گوڵدان', 'تەون',
  'حەسیر', 'هەیوان', 'کوانوو', 'ڕۆچنە', 'تەشت', 'دیوەخان', 'خشت', 'جزدان', 'پاتری', 'باڵۆن', 'شاشە', 'کیبۆرد', 'ڕۆژنامە', 'گۆڤار', 'ڕۆژژمێر', 'شانە',
  'بووکەڵە', 'شقارتە', 'وردبین', 'چاپکەر', 'قەیتان', 'مەقەست', 'دەزوو', 'زنجیر', 'تەختە', 'تەرازوو', 'کەلبەتان', 'ڕەندە', 'مەڵەغان', 'هەسان', 'مەنگەنە',
  'پەرگار', 'گوێزان', 'مۆلیدە', 'دەسک', 'شاڵ', 'دوگمە', 'گیرفان', 'لۆکە', 'قوماش', 'دەستبەند', 'بێجامە', 'ئێلەک', 'مەخمەڵ', 'پۆتین', 'مووروو', 'سووراو',
  'کەتان', 'کاڵە', 'خەفتان', 'فەقیانە', 'مەرجان', 'پاوانە', 'لووتەوانە', 'چەناگە', 'برژانگ', 'گەروو', 'ئانیشک', 'پێست', 'مست', 'ناوک', 'ڕان', 'پاژنە',
  'جگەر', 'گورچیلە', 'گەدە', 'ماسوولکە', 'مەچەک', 'گوێزینگ', 'پەراسوو', 'بسک', 'پووک', 'مەڵهەم', 'ڕەچەتە', 'ڤیتامین', 'ڤاکسین', 'هەڵامەت', 'باوێشک',
  'پژمین', 'زیپکە', 'هەستیاری', 'گیتار', 'مایکرۆفۆن', 'نۆتە', 'ئەکۆردیۆن', 'سەنتوور', 'چەنگ', 'قەوان', 'گرامافۆن', 'باسکە', 'باڵە', 'مەدالیا', 'جام',
  'وەرزشوان', 'جۆلانە', 'بۆکسێن', 'ماراسۆن', 'شاخەوان', 'زار', 'دۆمینە', 'تاوڵە', 'دامە', 'کۆلارە', 'فیکە', 'بلیارد', 'فەرهەنگ', 'ژمارە', 'ڕستە',
  'سێگۆشە', 'چوارگۆشە', 'بازنە', 'تەباشیر', 'بیرکاری', 'ڕۆمان', 'لاکێشە', 'هەرەم', 'نمرە', 'جوگرافیا', 'دەستگیران', 'فێستیڤاڵ', 'جەژنانە', 'مەشخەڵ',
  'بەربووک', 'برازاوا', 'شاباش', 'ئاست', 'بانگ', 'بەند', 'بوار', 'بنکە', 'چاکە', 'چرکە', 'چێشت', 'داوا', 'دانە', 'دەرد', 'دۆست', 'دراو', 'دیار', 'فریا',
  'گۆشە', 'کۆتا', 'کۆنە', 'ماوە', 'مەلە', 'ناسک', 'نیوە', 'نێرە', 'نۆرە', 'پەند', 'پەلە', 'پەست', 'پەری', 'قەند', 'ڕادە', 'ڕەوە', 'سادە', 'ساوا', 'سەیر',
  'سەدە', 'شایی', 'شێوە', 'شوێن', 'تەنگ', 'تیرە', 'تۆڵە', 'واتا', 'وتار', 'خوان', 'زەنگ', 'زیرە', 'زیان', 'ژەنگ', 'ژیری', 'یانە', 'یەکە', 'ئێرە', 'شکست',
  'تەلە', 'لانە', 'کاتی', 'کینە', 'گەشە', 'گەمە', 'کاکە', 'مامە', 'پیری', 'سینە', 'باسک', 'هزری', 'جزمە', 'ئەوین', 'ئامێر', 'خەیاڵ', 'زانست', 'مێژوو',
  'بەڵگە', 'نیشان', 'ئاشتی', 'ژینگە', 'کەناڵ', 'گومان', 'ڕابەر', 'بەهرە', 'کۆچەر', 'بەیان', 'خزمەت', 'گەڕان',
];

/** Soranî words that leave the games; they stay in the dictionary. */
export const RETIRED_CKB = ['گوونی'];

const MIGRATION = '1751001230000_new-word-cards';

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

const SETS = [
  ['kurmanji', KMR_GAME, KMR_GUESSES, KMR_PROMPTS],
  ['sorani', CKB_GAME, CKB_GUESSES, CKB_PROMPTS],
];

export const up = (pgm) => {
  for (const [dialect, game, guesses, prompts] of SETS) {
    addWords(pgm, dialect, game, true);
    addWords(pgm, dialect, guesses, false);
    pgm.sql(`UPDATE dict_entries SET is_rhyme_prompt = true WHERE in_games AND dialect = ${lit(dialect)} AND headword IN (${list(prompts)});`);
  }
  pgm.sql(`UPDATE dict_entries SET in_games = false, is_rhyme_prompt = false WHERE dialect = 'sorani' AND headword IN (${list(RETIRED_CKB)});`);
};

/**
 * Undo, as far as the database can say what this did: the entries it inserted (stamped with this migration's run) go
 * with their senses, the meanings it gave entries already there go if they are still exactly these, the new prompts are
 * no longer curated, and the words it flagged leave the games again.
 */
export const down = (pgm) => {
  pgm.sql(`UPDATE dict_entries SET in_games = true, is_rhyme_prompt = true WHERE dialect = 'sorani' AND headword IN (${list(RETIRED_CKB)});`);
  for (const [dialect, game, guesses, prompts] of SETS) {
    const v = `(VALUES ${values([...game, ...guesses])}) AS v(hw, norm, folded, letters, pos, en)`;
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
    pgm.sql(`UPDATE dict_entries SET in_games = false WHERE dialect = ${lit(dialect)} AND headword IN (${list(game.map(([w]) => w))});`);
  }
};

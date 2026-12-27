/**
 * The starter categories Impostor's word cards are sorted into, for the admin's starter word card import
 * (content-admin.ts): each a slug, its name in each variety, its meaning in the interface languages, and the English
 * meanings of the published words that belong in it.
 *
 * The import never writes a learner's word: card words and meanings are copied from published vocabulary and only the
 * category is added, matched by English meaning. The category names are the one new Kurdish (the impostor's hint), so
 * every row made from them is a 'starter' draft for native review before publishing.
 *
 * A meaning is listed once, under its first-fitting category. A verb ("to run") is matched against a category's `verbs`
 * first, so the verb "to light" and the adjective "light" each find their own; a word with several meanings ("box,
 * chest") goes where its first, taught meaning goes.
 *
 * The same categories name the curated deck's cards (impostor-deck.ts, api/content/games/impostor.json) by slug, and
 * each hint is built from the name here, so renaming a category renames its hints. Drinks are folded into food ("food
 * and drink") and play into sports, as the deck does. Meanings that misfiled words are not listed at all (saw, scales,
 * spring), so such words wait for a person.
 *
 * [native-speaker review] every `kmr` and `ckb` name below.
 */
import type { Meanings } from '@kurda/shared';

export interface StarterCategory {
  slug: string;
  /** the category's name in each variety, as the impostor's hint */
  name: { kmr: string; ckb: string };
  meanings: Meanings;
  /** English meanings of the words that belong in it, lower case, without "a", "the" or "to" */
  words: readonly string[];
  /** English verbs that belong in it, as their infinitive without "to": matched only by a meaning given as "to …" */
  verbs?: readonly string[];
}

export const STARTER_CATEGORIES: readonly StarterCategory[] = [
  {
    slug: 'animals',
    // ajal, as the legends and riddles write it: heywan is the Arabic loan
    name: { kmr: 'ajal', ckb: 'ئاژەڵ' },
    meanings: { en: 'animal', de: 'Tier', es: 'animal', fr: 'animal', nl: 'dier', sv: 'djur', tr: 'hayvan', ar: 'حيوان', fa: 'حیوان' },
    words: [
      'cat', 'dog', 'horse', 'cow', 'sheep', 'goat', 'bird', 'fish', 'chicken', 'hen', 'rooster', 'donkey', 'mouse', 'wolf', 'bear', 'fox', 'lion',
      'snake', 'bee', 'butterfly', 'rabbit', 'camel', 'duck', 'frog', 'deer', 'lamb', 'calf', 'ox', 'eagle', 'partridge', 'pigeon', 'mule', 'goose',
      'ewe', 'ram', 'kid', 'gazelle', 'dove', 'turtle', 'tortoise', 'hedgehog', 'ant', 'spider', 'fly', 'mosquito', 'turkey', 'pig', 'squirrel',
      'elephant', 'monkey', 'tiger', 'bull', 'foal', 'puppy', 'kitten', 'crow', 'owl', 'stork', 'lizard', 'scorpion', 'worm', 'sparrow', 'falcon',
      'buffalo', 'leopard', 'boar', 'jackal', 'hare', 'grasshopper', 'ladybird', 'snail',
    ],
  },
  {
    slug: 'food',
    name: { kmr: 'xwarin û vexwarin', ckb: 'خواردن و خواردنەوە' },
    meanings: { en: 'food and drink', de: 'Essen und Trinken', es: 'comida y bebida', fr: 'nourriture et boissons', nl: 'eten en drinken', sv: 'mat och dryck', tr: 'yiyecek ve içecek', ar: 'طعام وشراب', fa: 'خوراکی و نوشیدنی' },
    words: [
      'bread', 'cheese', 'rice', 'meat', 'egg', 'soup', 'yoghurt', 'yogurt', 'butter', 'honey', 'salt', 'sugar', 'oil', 'cake', 'flour', 'bulgur',
      'kebab', 'dolma', 'dinner', 'breakfast', 'lunch', 'meal', 'olive', 'walnut', 'maize', 'corn', 'nut', 'almond', 'pistachio', 'chickpeas',
      'pasta', 'jam', 'molasses', 'spice', 'biscuit', 'chocolate', 'ice cream', 'sandwich', 'stew', 'pilaf', 'flatbread', 'food', 'cream', 'sausage',
      'omelette', 'pie', 'pancake', 'dough', 'sesame', 'raisin', 'hazelnut', 'water', 'tea', 'coffee', 'milk', 'juice', 'ayran', 'sherbet',
      'lemonade', 'buttermilk', 'syrup', 'compote', 'mineral water', 'hot chocolate', 'drink', 'herbal tea',
    ],
  },
  {
    slug: 'fruit',
    name: { kmr: 'fêkî', ckb: 'میوە' },
    meanings: { en: 'fruit', de: 'Obst', es: 'fruta', fr: 'fruit', nl: 'fruit', sv: 'frukt', tr: 'meyve', ar: 'فاكهة', fa: 'میوه' },
    words: [
      'apple', 'pear', 'grape', 'grapes', 'melon', 'watermelon', 'pomegranate', 'fig', 'cherry', 'apricot', 'peach', 'orange', 'lemon', 'banana',
      'plum', 'mulberry', 'strawberry', 'quince', 'date', 'tangerine', 'mandarin', 'kiwi', 'pineapple', 'berry', 'blackberry', 'raspberry',
      'grapefruit', 'mango', 'coconut', 'fruit',
    ],
  },
  {
    slug: 'vegetables',
    name: { kmr: 'zebze', ckb: 'سەوزە' },
    meanings: { en: 'vegetable', de: 'Gemüse', es: 'verdura', fr: 'légume', nl: 'groente', sv: 'grönsak', tr: 'sebze', ar: 'خضار', fa: 'سبزی' },
    words: [
      'tomato', 'potato', 'onion', 'cucumber', 'carrot', 'pepper', 'garlic', 'aubergine', 'eggplant', 'lettuce', 'beans', 'lentils', 'cabbage',
      'pumpkin', 'spinach', 'parsley', 'mint', 'courgette', 'zucchini', 'okra', 'radish', 'beetroot', 'leek', 'peas', 'mushroom', 'celery', 'chilli',
      'vegetable', 'turnip', 'cauliflower', 'dill', 'basil',
    ],
  },
  {
    slug: 'family',
    name: { kmr: 'malbat', ckb: 'خێزان' },
    meanings: { en: 'family', de: 'Familie', es: 'familia', fr: 'famille', nl: 'familie', sv: 'familj', tr: 'aile', ar: 'عائلة', fa: 'خانواده' },
    words: [
      'mother', 'father', 'brother', 'sister', 'son', 'daughter', 'grandmother', 'grandfather', 'uncle', 'aunt', 'cousin', 'wife', 'husband',
      'child', 'baby', 'grandchild', 'mum', 'mom', 'dad', 'niece', 'nephew', 'grandpa', 'grandma', 'parents', 'twin', 'daughter-in-law',
      'son-in-law', 'mother-in-law', 'father-in-law', 'relative', 'sibling', 'granddaughter', 'grandson', 'family', 'boy', 'stepmother',
      'stepfather', 'fiancé', 'fiancée', 'ancestor', 'orphan',
    ],
  },
  {
    slug: 'body',
    name: { kmr: 'laş', ckb: 'لەش' },
    meanings: { en: 'body', de: 'Körper', es: 'cuerpo', fr: 'corps', nl: 'lichaam', sv: 'kropp', tr: 'vücut', ar: 'جسم', fa: 'بدن' },
    words: [
      'head', 'hand', 'foot', 'leg', 'arm', 'eye', 'nose', 'mouth', 'tooth', 'hair', 'face', 'heart', 'finger', 'knee', 'shoulder', 'neck',
      'tongue', 'lip', 'stomach', 'belly', 'chest', 'bone', 'back', 'blood', 'tear', 'moustache', 'beard', 'skin', 'thumb', 'elbow', 'wrist',
      'ankle', 'cheek', 'chin', 'forehead', 'eyebrow', 'eyelash', 'throat', 'lung', 'brain', 'palm', 'heel', 'toe', 'waist', 'body', 'rib', 'vein',
      'muscle', 'jaw', 'liver', 'kidney',
    ],
  },
  {
    slug: 'clothes',
    name: { kmr: 'cil', ckb: 'جل' },
    meanings: { en: 'clothes', de: 'Kleidung', es: 'ropa', fr: 'vêtements', nl: 'kleding', sv: 'kläder', tr: 'giysi', ar: 'ملابس', fa: 'لباس' },
    words: [
      'shirt', 'dress', 'shoe', 'shoes', 'hat', 'coat', 'trousers', 'scarf', 'sock', 'socks', 'skirt', 'jacket', 'belt', 'glove', 'gloves', 'boots',
      'cap', 'garment', 'clothes', 'sash', 'necklace', 'handkerchief', 'glasses', 'ring', 'earring', 'bracelet', 'headscarf', 'shawl', 'vest',
      'waistcoat', 'sandals', 'slippers', 'pocket', 'button', 'sleeve', 'collar', 'tie', 'suit', 'pyjamas', 'sweater', 'jumper', 'uniform', 'apron',
      'veil', 'turban', 'cloak', 'raincoat',
    ],
  },
  {
    slug: 'home',
    name: { kmr: 'mal', ckb: 'ماڵ' },
    meanings: { en: 'home', de: 'Zuhause', es: 'casa', fr: 'maison', nl: 'thuis', sv: 'hem', tr: 'ev', ar: 'بيت', fa: 'خانه' },
    words: [
      'door', 'window', 'wall', 'roof', 'room', 'kitchen', 'table', 'chair', 'bed', 'carpet', 'lamp', 'cupboard', 'key', 'stairs', 'sofa', 'mirror',
      'pillow', 'blanket', 'house', 'home', 'yard', 'bathroom', 'floor', 'storey', 'gate', 'bedding', 'balcony', 'garage', 'cellar', 'ceiling',
      'corridor', 'bedroom', 'living room', 'toilet', 'shower', 'tap', 'curtain', 'rug', 'shelf', 'drawer', 'wardrobe', 'chimney', 'building',
      'threshold', 'courtyard', 'mattress', 'quilt', 'heater', 'fireplace', 'doorbell',
    ],
  },
  {
    slug: 'jobs',
    name: { kmr: 'pîşe', ckb: 'پیشە' },
    meanings: { en: 'job', de: 'Beruf', es: 'oficio', fr: 'métier', nl: 'beroep', sv: 'yrke', tr: 'meslek', ar: 'مهنة', fa: 'شغل' },
    words: [
      'teacher', 'doctor', 'farmer', 'shepherd', 'baker', 'driver', 'nurse', 'cook', 'tailor', 'engineer', 'police officer', 'policeman', 'worker',
      'shopkeeper', 'writer', 'singer', 'carpenter', 'merchant', 'blacksmith', 'judge', 'journalist', 'lawyer', 'translator', 'craftsman', 'builder',
      'seller', 'milkmaid', 'actor', 'director', 'pilot', 'soldier', 'dentist', 'painter', 'butcher', 'barber', 'hairdresser', 'waiter', 'mechanic',
      'electrician', 'plumber', 'postman', 'fisherman', 'hunter', 'miller', 'weaver', 'potter', 'guard', 'firefighter', 'scientist', 'artist',
      'musician', 'poet', 'secretary', 'manager', 'gardener', 'profession', 'trade', 'job', 'vet', 'grocer', 'jeweller', 'shoemaker', 'mason',
      'clerk', 'architect', 'photographer', 'professor', 'imam',
    ],
  },
  {
    slug: 'nature',
    name: { kmr: 'xweza', ckb: 'سروشت' },
    meanings: { en: 'nature', de: 'Natur', es: 'naturaleza', fr: 'nature', nl: 'natuur', sv: 'natur', tr: 'doğa', ar: 'طبيعة', fa: 'طبیعت' },
    words: [
      'mountain', 'river', 'tree', 'flower', 'sea', 'lake', 'sun', 'moon', 'star', 'sky', 'rain', 'snow', 'wind', 'cloud', 'forest', 'stone', 'rock',
      'field', 'grass', 'valley', 'hill', 'leaf', 'ground', 'earth', 'soil', 'mud', 'sapling', 'root', 'summer pastures', 'slope', 'cave',
      'waterfall', 'island', 'desert', 'beach', 'shore', 'sand', 'plain', 'meadow', 'bush', 'branch', 'seed', 'oak', 'pine', 'stream', 'pond',
      'wave', 'summit', 'peak', 'cliff', 'nature', 'thorn', 'blossom', 'moss', 'reed', 'poplar', 'willow', 'horizon', 'volcano', 'glacier',
    ],
  },
  {
    slug: 'town',
    name: { kmr: 'bajar', ckb: 'شار' },
    meanings: { en: 'town', de: 'Stadt', es: 'ciudad', fr: 'ville', nl: 'stad', sv: 'stad', tr: 'şehir', ar: 'مدينة', fa: 'شهر' },
    words: [
      'school', 'market', 'shop', 'hospital', 'mosque', 'street', 'road', 'bridge', 'bank', 'park', 'bakery', 'cafe', 'restaurant', 'station',
      'library', 'pharmacy', 'city', 'town', 'square', 'tea house', 'citadel', 'castle', 'centre', 'center', 'neighbourhood', 'neighborhood',
      'theatre', 'theater', 'cinema', 'museum', 'hotel', 'post office', 'police station', 'church', 'factory', 'office', 'pavement', 'traffic',
      'traffic light', 'university', 'stop', 'bus stop', 'tower', 'fountain', 'statue', 'bazaar', 'inn', 'prison', 'court', 'town hall', 'kiosk',
      'car park', 'alley', 'crossroads', 'petrol station',
    ],
  },
  {
    slug: 'transport',
    name: { kmr: 'veguhastin', ckb: 'گواستنەوە' },
    meanings: { en: 'transport', de: 'Verkehrsmittel', es: 'transporte', fr: 'transport', nl: 'vervoer', sv: 'transport', tr: 'ulaşım', ar: 'مواصلات', fa: 'وسیلهٔ نقلیه' },
    words: [
      'car', 'bus', 'train', 'plane', 'aeroplane', 'airplane', 'bicycle', 'bike', 'taxi', 'boat', 'ship', 'lorry', 'truck', 'motorbike', 'tractor',
      'minibus', 'helicopter', 'tram', 'metro', 'underground', 'ferry', 'cart', 'wagon', 'ambulance', 'scooter', 'van', 'wheel', 'engine', 'petrol',
      'transport', 'sledge', 'rocket', 'raft',
    ],
  },
  {
    slug: 'colours',
    name: { kmr: 'reng', ckb: 'ڕەنگ' },
    meanings: { en: 'colour', de: 'Farbe', es: 'color', fr: 'couleur', nl: 'kleur', sv: 'färg', tr: 'renk', ar: 'لون', fa: 'رنگ' },
    words: [
      'red', 'blue', 'green', 'yellow', 'white', 'black', 'purple', 'pink', 'brown', 'grey', 'gray', 'colourful', 'colour', 'turquoise', 'navy',
      'beige', 'violet', 'dark blue', 'light blue', 'dark green',
    ],
  },
  {
    slug: 'school',
    name: { kmr: 'dibistan', ckb: 'قوتابخانە' },
    meanings: { en: 'school', de: 'Schule', es: 'escuela', fr: 'école', nl: 'school', sv: 'skola', tr: 'okul', ar: 'مدرسة', fa: 'مدرسه' },
    words: [
      'book', 'pen', 'pencil', 'notebook', 'lesson', 'class', 'classroom', 'student', 'pupil', 'blackboard', 'board', 'desk', 'bag', 'paper',
      'homework', 'exam', 'ruler', 'eraser', 'question', 'answer', 'page', 'classmate', 'certificate', 'diploma', 'learning', 'list',
      'dictionary', 'chalk', 'grade', 'break', 'alphabet', 'text', 'exercise', 'subject', 'topic', 'information', 'knowledge', 'schoolbag',
      'timetable', 'headteacher', 'calculator', 'compass',
    ],
  },
  {
    slug: 'time',
    name: { kmr: 'dem', ckb: 'کات' },
    meanings: { en: 'time', de: 'Zeit', es: 'tiempo', fr: 'temps', nl: 'tijd', sv: 'tid', tr: 'zaman', ar: 'وقت', fa: 'وقت' },
    words: [
      'day', 'night', 'morning', 'evening', 'noon', 'afternoon', 'week', 'month', 'year', 'hour', 'minute', 'today', 'tomorrow', 'yesterday',
      'summer', 'autumn', 'winter', 'season', 'clock', 'saturday', 'sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday',
      'january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december', 'dawn',
      'day after tomorrow', 'day before yesterday', 'last year', 'future', 'now', 'early', 'late', 'later', 'sometimes', 'before', 'always', 'never',
      'often', 'soon', 'second', 'century', 'calendar', 'midnight', 'sunrise', 'sunset', 'weekend', 'time', 'past', 'moment', 'age', 'youth',
      'childhood', 'beginning', 'end',
    ],
  },
  {
    slug: 'kitchen',
    name: { kmr: 'aşxane', ckb: 'چێشتخانە' },
    meanings: { en: 'kitchen', de: 'Küche', es: 'cocina', fr: 'cuisine', nl: 'keuken', sv: 'kök', tr: 'mutfak', ar: 'مطبخ', fa: 'آشپزخانه' },
    words: [
      'plate', 'spoon', 'fork', 'knife', 'glass', 'cup', 'pot', 'pan', 'kettle', 'teapot', 'bowl', 'tray', 'oven', 'stove', 'fridge', 'bottle',
      'jug', 'clay bread oven', 'saj', 'griddle', 'goatskin churn', 'churn', 'tin', 'sieve', 'ladle', 'grater', 'lid', 'napkin', 'tablecloth',
      'cloth a meal is laid on', 'rolling pin', 'mortar', 'samovar', 'cauldron', 'dish', 'saucer', 'chopping board', 'sink', 'sponge',
    ],
  },
  {
    slug: 'feelings',
    name: { kmr: 'hest', ckb: 'هەست' },
    meanings: { en: 'feeling', de: 'Gefühl', es: 'sentimiento', fr: 'sentiment', nl: 'gevoel', sv: 'känsla', tr: 'duygu', ar: 'شعور', fa: 'احساس' },
    words: [
      'love', 'joy', 'fear', 'anger', 'hope', 'happiness', 'sadness', 'shame', 'longing', 'pain', 'laughter', 'smile', 'dream', 'peace', 'patience',
      'courage', 'feeling', 'sad', 'glad', 'pleased', 'tired', 'hungry', 'thirsty', 'bored', 'annoyed', 'upset', 'hurt', 'heartbroken', 'amazed',
      'fed up', 'homesick', 'hopeful', 'proud', 'grateful', 'calm', 'content', 'happy', 'angry', 'afraid', 'surprised', 'worried', 'lonely',
      'jealous', 'excited', 'trust', 'belief', 'enthusiasm', 'wish', 'grief', 'sorrow', 'regret', 'pity', 'pride', 'relief', 'comfort',
    ],
  },
  {
    slug: 'music',
    name: { kmr: 'muzîk', ckb: 'مۆسیقا' },
    meanings: { en: 'music', de: 'Musik', es: 'música', fr: 'musique', nl: 'muziek', sv: 'musik', tr: 'müzik', ar: 'موسيقى', fa: 'موسیقی' },
    words: [
      'song', 'drum', 'flute', 'voice', 'music', 'saz', 'tambur', 'melody', 'instrument', 'violin', 'guitar', 'frame drum', 'zurna', 'shawm',
      'kilam', 'tembûr', 'dengbêj', 'govend', 'big drum', 'verse', 'stanza', 'clapping', 'applause', 'ululation', 'tune', 'sound', 'rhythm', 'choir',
      'concert', 'lute', 'pipe', 'horn', 'bell', 'piano', 'whistle', 'lullaby', 'anthem', 'note', 'chorus', 'band', 'harp', 'accordion',
    ],
  },
  {
    slug: 'celebrations',
    name: { kmr: 'cejn', ckb: 'جەژن' },
    meanings: { en: 'celebration', de: 'Fest', es: 'fiesta', fr: 'fête', nl: 'feest', sv: 'fest', tr: 'bayram', ar: 'عيد', fa: 'جشن' },
    words: [
      'wedding', 'newroz', 'feast', 'festival', 'gift', 'present', 'guest', 'birthday', 'holiday', 'party', 'fire', 'bride', 'groom', 'new year',
      'celebration', 'circle dance', 'candle', 'invitation', 'congratulations', 'picnic', 'bonfire', 'costume', 'parade', 'fireworks', 'engagement',
      'anniversary', 'henna', 'ribbon', 'decoration', 'toast', 'dowry', 'lantern', 'procession',
    ],
  },
  {
    slug: 'tools',
    name: { kmr: 'amûr', ckb: 'ئامێر' },
    meanings: { en: 'tool', de: 'Werkzeug', es: 'herramienta', fr: 'outil', nl: 'gereedschap', sv: 'verktyg', tr: 'alet', ar: 'أداة', fa: 'ابزار' },
    words: [
      'hammer', 'axe', 'shovel', 'rope', 'ladder', 'needle', 'scissors', 'broom', 'lock', 'nail', 'bucket', 'basket', 'plough', 'sickle',
      'pump', 'wheelbarrow', 'pickaxe', 'drill', 'screwdriver', 'pliers', 'spade', 'rake', 'chain', 'hook', 'brush', 'tape', 'glue', 'thread',
      'wire', 'tool', 'machine', 'net', 'whip', 'stick', 'cane', 'anvil', 'chisel', 'file', 'spanner', 'hoe', 'pitchfork', 'bellows', 'loom',
      'spindle',
    ],
  },
  {
    slug: 'village',
    name: { kmr: 'gund', ckb: 'گوند' },
    meanings: { en: 'village', de: 'Dorf', es: 'pueblo', fr: 'village', nl: 'dorp', sv: 'by', tr: 'köy', ar: 'قرية', fa: 'روستا' },
    words: [
      'village', 'mill', 'flock', 'barn', 'tent', 'harvest', 'wheat', 'garden', 'orchard', 'vineyard', 'fence', 'hay', 'pasture', 'neighbour',
      'neighbor', 'firewood', 'haystack', 'stable', 'coop', 'beehive', 'threshing floor', 'granary', 'path', 'crop', 'barley', 'straw', 'grain',
      'herd', 'fold', 'water well', 'scarecrow', 'trough', 'yoke', 'dung', 'dairy', 'hut', 'plot', 'furrow',
    ],
  },
  {
    slug: 'numbers',
    name: { kmr: 'hejmar', ckb: 'ژمارە' },
    meanings: { en: 'number', de: 'Zahl', es: 'número', fr: 'nombre', nl: 'getal', sv: 'tal', tr: 'sayı', ar: 'رقم', fa: 'عدد' },
    words: [
      'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen',
      'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety', 'hundred',
      'thousand', 'million', '30', '40', '50', '60', '70', '80', '90', '100', '1000', 'half', 'quarter', 'zero', 'number', 'double', 'pair', 'dozen',
    ],
  },
  {
    slug: 'weather',
    name: { kmr: 'hewa', ckb: 'کەشوهەوا' },
    meanings: { en: 'weather', de: 'Wetter', es: 'clima', fr: 'météo', nl: 'weer', sv: 'väder', tr: 'hava', ar: 'طقس', fa: 'آب‌وهوا' },
    words: [
      'weather', 'sunshine', 'cold', 'ice', 'storm', 'cloudy', 'fog', 'mist', 'thunder', 'lightning', 'rainbow', 'hail', 'frost', 'heat',
      'hot', 'warm', 'shade', 'shadow', 'drop', 'flood', 'drought', 'breeze', 'snowstorm', 'temperature', 'degree', 'humid', 'dry', 'wet',
      'sunny', 'rainy', 'windy', 'snowy', 'dew', 'drizzle', 'sleet', 'thaw',
    ],
  },
  {
    slug: 'health',
    name: { kmr: 'tenduristî', ckb: 'تەندروستی' },
    meanings: { en: 'health', de: 'Gesundheit', es: 'salud', fr: 'santé', nl: 'gezondheid', sv: 'hälsa', tr: 'sağlık', ar: 'صحة', fa: 'سلامتی، تندرستی' },
    words: [
      'illness', 'medicine', 'fever', 'cough', 'wound', 'pill', 'health', 'ill', 'healthy', 'injection', 'flu', 'headache', 'toothache', 'bandage',
      'plaster', 'clinic', 'operation', 'vaccine', 'diet', 'sleep', 'rest', 'vitamin', 'allergy', 'sneeze', 'pulse', 'thermometer',
      'prescription', 'cure', 'wheelchair', 'crutch', 'ointment', 'stitches', 'bruise', 'burn', 'swelling',
    ],
  },
  {
    slug: 'people',
    name: { kmr: 'mirov', ckb: 'مرۆڤ' },
    meanings: { en: 'person', de: 'Mensch', es: 'persona', fr: 'personne', nl: 'mens', sv: 'person', tr: 'insan', ar: 'إنسان', fa: 'آدم' },
    words: [
      'friend', 'girl', 'woman', 'man', 'person', 'people', 'thief', 'old man', 'old woman', 'liar', 'coward', 'stranger', 'kurd', 'lady',
      'gentleman', 'teenager', 'adult', 'crowd', 'enemy', 'visitor', 'citizen', 'villager', 'listener', 'audience', 'joker', 'leader', 'member',
      'companion', 'human', 'anyone', 'nobody', 'everybody', 'bachelor', 'widow', 'traveller', 'beggar', 'expert', 'beginner', 'fool', 'genius',
    ],
  },
  {
    slug: 'taste',
    name: { kmr: 'tam', ckb: 'تام' },
    meanings: { en: 'taste', de: 'Geschmack', es: 'sabor', fr: 'goût', nl: 'smaak', sv: 'smak', tr: 'tat', ar: 'طعم', fa: 'مزه' },
    words: [
      'sweet', 'sour', 'bitter', 'tasteless', 'tasty', 'fresh', 'salty', 'spicy', 'delicious', 'smell', 'taste', 'flavour', 'ripe', 'raw', 'cooked',
      'juicy', 'crispy', 'greasy', 'mild', 'stale', 'rotten', 'scent', 'aroma', 'appetite', 'bite', 'sip',
    ],
  },
  {
    slug: 'stories',
    name: { kmr: 'çîrok', ckb: 'چیرۆک' },
    meanings: { en: 'story', de: 'Märchen', es: 'cuento', fr: 'conte', nl: 'verhaal', sv: 'berättelse', tr: 'masal', ar: 'حكاية', fa: 'قصه' },
    words: ['story', 'tale', 'adventure', 'secret', 'trick', 'fable', 'epic', 'poem', 'event', 'riddle', 'dungeon', 'mystery', 'hero tale'],
  },
  {
    slug: 'legends',
    name: { kmr: 'efsane', ckb: 'ئەفسانە' },
    meanings: { en: 'legend', de: 'Sage', es: 'leyenda', fr: 'légende', nl: 'legende', sv: 'sägen', tr: 'efsane', ar: 'أسطورة', fa: 'افسانه' },
    words: [
      'legend', 'king', 'prince', 'lord', 'giant', 'ogre', 'treasure', 'storyteller', 'hero', 'princess', 'queen', 'dragon', 'magic', 'sword',
      'shield', 'crown', 'spell', 'monster', 'myth', 'palace', 'throne', 'knight', 'wizard', 'genie',
    ],
  },
  {
    slug: 'money',
    name: { kmr: 'pere', ckb: 'پارە' },
    meanings: { en: 'money', de: 'Geld', es: 'dinero', fr: 'argent', nl: 'geld', sv: 'pengar', tr: 'para', ar: 'مال', fa: 'پول' },
    words: [
      'money', 'price', 'bill', 'debt', 'salary', 'rent', 'kilo', 'expensive', 'cheap', 'gold', 'silver', 'coin', 'banknote', 'wallet', 'purse',
      'cash', 'loan', 'profit', 'loss', 'tax', 'discount', 'receipt', 'customer', 'bargain', 'wage', 'savings', 'cost', 'rich', 'poor',
      'weight', 'measure', 'gram', 'litre', 'metre',
    ],
  },
  {
    slug: 'qualities',
    name: { kmr: 'taybetmendî', ckb: 'تایبەتمەندی' },
    meanings: { en: 'quality', de: 'Eigenschaft', es: 'cualidad', fr: 'caractéristique', nl: 'eigenschap', sv: 'egenskap', tr: 'özellik', ar: 'صفة', fa: 'ویژگی' },
    words: [
      'big', 'small', 'new', 'old', 'young', 'long', 'short', 'clean', 'dirty', 'heavy', 'light', 'empty', 'full', 'easy', 'difficult', 'hard',
      'deep', 'high', 'tall', 'low', 'far', 'near', 'beautiful', 'pretty', 'nice', 'quiet', 'soft', 'open', 'closed', 'dark', 'wild', 'hidden',
      'strong', 'weak', 'thin', 'fat', 'thick', 'wide', 'narrow', 'fast', 'slow', 'round', 'straight', 'sharp', 'smooth', 'rough', 'broken', 'bad',
      'good', 'better', 'special', 'famous', 'equal', 'same', 'different', 'important', 'necessary', 'true', 'right', 'wrong', 'obvious', 'complete',
      'flawless', 'endless', 'unknown', 'ugly', 'strange', 'simple', 'main', 'traditional', 'shared', 'common', 'comfortable', 'serious',
      'forbidden', 'possible', 'ready', 'safe', 'dangerous', 'alone', 'together', 'bigger', 'more', 'enough', 'few', 'many', 'less',
    ],
  },
  {
    slug: 'character',
    name: { kmr: 'kesayetî', ckb: 'کەسایەتی' },
    meanings: { en: 'character', de: 'Charakter', es: 'carácter', fr: 'caractère', nl: 'karakter', sv: 'karaktär', tr: 'karakter', ar: 'شخصية', fa: 'خلق‌وخو' },
    words: [
      'clever', 'brave', 'gallant', 'cowardly', 'honest', 'loyal', 'kind', 'wise', 'learned', 'foolish', 'funny', 'careful', 'attentive', 'alert',
      'stern', 'strict', 'innocent', 'responsible', 'willing', 'hospitable', 'dear', 'fluent', 'lazy', 'hardworking', 'polite', 'rude', 'generous',
      'stingy', 'shy', 'stubborn', 'friendly', 'curious', 'modest', 'cheerful', 'naughty', 'mind', 'good sense', 'cleverness', 'strength',
      'trustworthy', 'selfish', 'gentle', 'sure', 'certain',
    ],
  },
  {
    slug: 'actions',
    // lêker and کردار are the grammar's word for a verb, and every card in it is one
    name: { kmr: 'lêker', ckb: 'کردار' },
    meanings: { en: 'verb', de: 'Verb', es: 'verbo', fr: 'verbe', nl: 'werkwoord', sv: 'verb', tr: 'fiil', ar: 'فعل', fa: 'فعل' },
    words: [],
    verbs: [
      'run', 'stop', 'wait', 'hide', 'make', 'build', 'sew', 'play', 'light', 'decorate', 'continue', 'keep going', 'cry', 'hurt', 'beat', 'walk',
      'guard', 'protect', 'choose', 'fall', 'enter', 'think', 'go down', 'get off', 'plant', 'send', 'change', 'trick', 'deceive', 'sulk', 'return',
      'eat', 'drink', 'sleep', 'read', 'write', 'speak', 'say', 'see', 'look', 'hear', 'listen', 'go', 'come', 'give', 'take', 'buy', 'sell', 'work',
      'open', 'close', 'sit', 'stand', 'jump', 'swim', 'fly', 'cook', 'wash', 'clean', 'laugh', 'smile', 'sing', 'dance', 'love', 'want', 'know',
      'learn', 'teach', 'ask', 'answer', 'help', 'find', 'lose', 'win', 'carry', 'bring', 'throw', 'catch', 'push', 'pull', 'cut', 'break', 'fix',
      'draw', 'paint', 'count', 'climb', 'ride', 'drive', 'travel', 'visit', 'call', 'meet', 'wake up', 'get up', 'forget', 'remember', 'live',
      'die', 'grow', 'milk', 'bake', 'knit', 'weave', 'pray', 'fight', 'kiss', 'hug',
    ],
  },
  {
    slug: 'culture',
    name: { kmr: 'çand', ckb: 'کولتوور' },
    meanings: { en: 'culture', de: 'Kultur', es: 'cultura', fr: 'culture', nl: 'cultuur', sv: 'kultur', tr: 'kültür', ar: 'ثقافة', fa: 'فرهنگ' },
    words: [
      'culture', 'tradition', 'custom', 'habit', 'heritage', 'hospitality', 'blessing', 'plenty', 'brotherhood', 'friendship', 'honour', 'respect',
      'generation', 'proverb', 'folklore', 'kilim', 'handicraft', 'embroidery', 'history', 'identity', 'religion', 'prayer', 'pilgrimage', 'tribe',
      'keepsake', 'memory', 'art', 'winter evening of stories', 'greeting', 'gratitude', 'mourning', 'vow',
    ],
  },
  {
    slug: 'language',
    name: { kmr: 'ziman', ckb: 'زمان' },
    meanings: { en: 'language', de: 'Sprache', es: 'lengua', fr: 'langue', nl: 'taal', sv: 'språk', tr: 'dil', ar: 'لغة', fa: 'زبان' },
    words: [
      'language', 'word', 'name', 'meaning', 'news', 'message', 'joke', 'rumour', 'lie', 'truth', 'advice', 'complaint', 'sentence', 'speech',
      'conversation', 'hello', 'thanks', 'goodbye', 'welcome', 'please', 'kurdish', 'dialect', 'grammar', 'translation', 'accent',
      'silence', 'promise', 'oath', 'shout', 'whisper', 'thought', 'idea', 'opinion', 'offer', 'farewell', 'syllable', 'vowel', 'consonant',
    ],
  },
  {
    slug: 'work',
    name: { kmr: 'kar', ckb: 'کار' },
    meanings: { en: 'work', de: 'Arbeit', es: 'trabajo', fr: 'travail', nl: 'werk', sv: 'arbete', tr: 'iş', ar: 'عمل', fa: 'کار' },
    words: [
      'work', 'contract', 'experience', 'labour', 'effort', 'meeting', 'council', 'opportunity', 'chance', 'goal', 'aim', 'plan', 'programme',
      'success', 'progress', 'problem', 'solution', 'result', 'step', 'task', 'duty', 'project', 'company', 'boss', 'colleague', 'career',
      'interview', 'skill', 'load', 'situation', 'condition', 'preparations', 'service', 'order', 'mistake', 'fault', 'shift', 'strike', 'pension',
      'apprentice', 'workshop',
    ],
  },
  {
    slug: 'travel',
    name: { kmr: 'rêwîtî', ckb: 'گەشت' },
    meanings: { en: 'travel', de: 'Reise', es: 'viaje', fr: 'voyage', nl: 'reis', sv: 'resor', tr: 'yolculuk', ar: 'سفر', fa: 'سفر' },
    words: [
      'trip', 'journey', 'ticket', 'passenger', 'tourist', 'airport', 'visit', 'outing in the open', 'outing', 'distance', 'suitcase', 'luggage',
      'passport', 'visa', 'map', 'guide', 'souvenir', 'direction', 'arrival', 'departure', 'backpack', 'customs', 'platform', 'harbour', 'port',
      'campsite',
    ],
  },
  {
    slug: 'things',
    name: { kmr: 'tişt', ckb: 'شت' },
    meanings: { en: 'thing', de: 'Ding', es: 'cosa', fr: 'chose', nl: 'ding', sv: 'sak', tr: 'eşya', ar: 'شيء', fa: 'چیز' },
    words: [
      'phone', 'box', 'photo', 'picture', 'thing', 'umbrella', 'newspaper', 'magazine', 'computer', 'television', 'tv', 'radio', 'camera', 'battery',
      'comb', 'soap', 'towel', 'toothbrush', 'matches', 'lighter', 'envelope', 'stamp', 'screen', 'charger', 'cradle', 'walking stick',
      'prayer beads', 'beads', 'bead', 'string', 'parcel', 'cushion', 'vase', 'frame', 'torch',
    ],
  },
  {
    slug: 'sports',
    name: { kmr: 'werziş', ckb: 'وەرزش' },
    meanings: { en: 'sport', de: 'Sport', es: 'deporte', fr: 'sport', nl: 'sport', sv: 'sport', tr: 'spor', ar: 'رياضة', fa: 'ورزش' },
    words: [
      'goalkeeper', 'football', 'race', 'contest', 'match', 'team', 'player', 'referee', 'swimming', 'wrestling', 'running', 'basketball',
      'volleyball', 'tennis', 'boxing', 'skiing', 'cycling', 'gymnastics', 'medal', 'champion', 'trophy', 'stadium', 'score', 'coach', 'sport',
      'horse riding', 'archery', 'marathon', 'penalty', 'ball', 'game', 'chess', 'toy', 'kite', 'swing', 'backgammon', 'doll', 'puzzle',
      'hide and seek', 'dice', 'cards', 'skipping rope', 'seesaw', 'balloon', 'playground', 'board game', 'dominoes', 'spinning top', 'prize',
    ],
  },
  {
    slug: 'world',
    name: { kmr: 'cîhan', ckb: 'جیهان' },
    meanings: { en: 'world', de: 'Welt', es: 'mundo', fr: 'monde', nl: 'wereld', sv: 'världen', tr: 'dünya', ar: 'عالم', fa: 'جهان' },
    words: [
      'country', 'homeland', 'world', 'border', 'flag', 'nation', 'capital', 'continent', 'region', 'ocean', 'planet', 'north', 'south', 'east',
      'west', 'europe', 'asia', 'equator', 'pole', 'province', 'state', 'abroad',
    ],
  },
  {
    slug: 'kurdistan',
    name: { kmr: 'Kurdistan', ckb: 'کوردستان' },
    meanings: { en: 'Kurdistan', de: 'Kurdistan', es: 'Kurdistán', fr: 'Kurdistan', nl: 'Koerdistan', sv: 'Kurdistan', tr: 'Kürdistan', ar: 'كردستان', fa: 'کردستان' },
    words: [
      'kurdistan', 'amed', 'diyarbakir', 'erbil', 'hewler', 'sulaymaniyah', 'kirkuk', 'duhok', 'qamishli', 'kobani', 'afrin', 'mahabad',
      'sanandaj', 'sine', 'wan', 'zakho', 'tigris', 'euphrates', 'zagros', 'mount judi', 'mount ararat', 'ararat',
    ],
  },
];

/** One alternative of a published word's English meaning: what the categories list, and whether it was given as a verb ("to …"). */
interface MeaningPart {
  key: string;
  verb: boolean;
}

/** A meaning's alternatives in the order it gives them, each as the categories list it. */
function meaningParts(en: string): MeaningPart[] {
  return en
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .split(/[/,;]| or /)
    .map((part) => {
      const plain = part.replace(/[.!?"“”‘’']/g, ' ').trim();
      return {
        key: plain
          .replace(/^(a|an|the|to|my|your|some)\s+/, '')
          .replace(/\s+/g, ' ')
          .trim(),
        verb: /^to\s+/.test(plain),
      };
    })
    .filter((part) => part.key !== '');
}

/**
 * A published word's English meaning as the categories list it: lower case, without article, "to" or anything in
 * brackets, each alternative ("cat / kitten", "the cat, a cat") separately.
 */
export function meaningKeys(en: string): string[] {
  return meaningParts(en).map((part) => part.key);
}

/**
 * The starter category a published word belongs in by English meaning, or null: the category of its first alternative
 * that has one. A verb looks among categories' verbs first, then their words (a category listing "dance" takes "to
 * dance" where none lists the verb).
 */
export function starterCategoryOf(en: string | undefined): StarterCategory | null {
  if (!en) return null;
  for (const part of meaningParts(en)) {
    const asVerb = part.verb ? STARTER_CATEGORIES.find((c) => c.verbs?.includes(part.key)) : undefined;
    const found = asVerb ?? STARTER_CATEGORIES.find((c) => c.words.includes(part.key));
    if (found) return found;
  }
  return null;
}

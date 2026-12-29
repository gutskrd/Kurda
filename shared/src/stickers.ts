/**
 * The stickers a sheet, a post's picture or a day may carry, and that can be sent by themselves: cut paper, stamps, flowers,
 * animals and words in Kurdish, painted by scripts/generate-stickers.mjs as see-through pictures. Being the app's own
 * pictures they need no picture check. Here are their names, what the worded ones say, and the trays they are laid out in.
 */

/** Stickers that are words, each with what it says and in which Kurdish: it is called by its own words in every language. */
export const STICKER_SAYS = {
  wordLoveSorani: { says: 'خۆشم دەوێیت', dialect: 'ckb' },
  wordKurdi: { says: 'Jiyan bi kurdî xweştir e', dialect: 'ku' },
  wordMiss: { says: 'Bêriya te dikim!', dialect: 'ku' },
  wordLove: { says: 'Ez ji te hez dikim', dialect: 'ku' },
  wordSmile: { says: 'Bikene, ken li te tê', dialect: 'ku' },
  wordThanksSorani: { says: 'زۆر سوپاس', dialect: 'ckb' },
  wordCheers: { says: 'Pîroz be!', dialect: 'ku' },
  wordFine: { says: 'Her tişt dê baş bibe', dialect: 'ku' },
  wordPast: { says: 'Tiştê çû nede dû', dialect: 'ku' },
  wordJin: { says: 'Jin, Jiyan, Azadî', dialect: 'ku' },
  wordJinSorani: { says: 'ژن، ژیان، ئازادی', dialect: 'ckb' },
  wordSun: { says: 'Zarokên Rojê', dialect: 'ku' },
  wordFriends: { says: 'Hevalên min', dialect: 'ku' },
  wordWorld: { says: 'Hevaltiya te dinyaya min e.', dialect: 'ku' },
  wordStars: { says: 'Tu roja min î, heyva min î û stêrkên min î.', dialect: 'ku' },
  wordHands: { says: 'Tu dilê min î', dialect: 'ku' },
  wordBloom: { says: 'Gava tu têyî bîra min, kulîlk vedibin.', dialect: 'ku' },
  wordDear: { says: 'Dilê min,', dialect: 'ku' },
  wordMe: { says: 'Ev ez im', dialect: 'ku' },
  wordHuman: { says: 'Ez ne robot im', dialect: 'ku' },
  wordDream: { says: 'Ev bîranîn e an xewn e?', dialect: 'ku' },
  board: { says: '2 + 2 = 1', dialect: 'ku' },
  postcard: { says: 'Ji bo tiştên ku dilê te şad dikin, dem veqetîne!', dialect: 'ku' },
  labelMorning: { says: 'Roj baş', dialect: 'ku' },
  labelThanks: { says: 'Spas!', dialect: 'ku' },
  labelLove: { says: 'Bi evînê hatiye çêkirin', dialect: 'ku' },
  cardboard: { says: 'Jiyan bi hev re xweş e', dialect: 'ku' },
  ticketMemories: { says: 'Bîranîn', dialect: 'ku' },
  ticketRemember: { says: 'Ji bîr neke: tu pir hêja yî.', dialect: 'ku' },
  dictFriend: { says: 'heval, hevaltî', dialect: 'ku' },
  dictLove: { says: 'evîn', dialect: 'ku' },
  moth: { says: 'hîn jî di dilê min de ye', dialect: 'ku' },
} as const satisfies Record<string, { says: string; dialect: 'ku' | 'ckb' }>;

/** The stickers without words, or with too few to be called by them, each with its English name. */
const PICTURED = {
  logo: 'Hevalo peeking in from the side',
  logoNewroz: 'Hevalo at Newroz, his antlers burning like torches',
  logoYelda: 'Hevalo with a mouthful of pomegranate',
  logoZiman: 'Hevalo sticking his tongue out',
  logoAla: 'Hevalo with the flag of Kurdistan on his cheeks',
  logoBehar: 'Hevalo in blossom, a butterfly on his nose',
  logoBerf: 'Hevalo in the snow',
  logoXew: 'Hevalo asleep',
  logoSev: 'Hevalo with an apple in his mouth',
  three: 'Hamo, Xezo and Hevalo peeking in',
  threeCut: 'Hamo, Xezo and Hevalo, cut out',
  hamo: 'Hamo',
  xezo: 'Xezo',
  peek: 'Hevalo looking round the corner',
  peekHamo: 'Hamo looking round the corner',
  peekXezo: 'Xezo looking over the edge',
  daisyPrint: 'Printed daisy',
  lily: 'Lily',
  tulips: 'Tulips',
  bouquetNews: 'Flowers in newspaper',
  bouquetPainted: 'Painted bunch of flowers',
  bouquetDaisies: 'Bunch of daisies',
  breathNews: 'White flowers on newspaper',
  daisyScrap: 'Daisies on torn paper',
  lineFlowers: 'Flowers in one line',
  blossoms: 'Five blossoms',
  fernPage: 'Fern on a page',
  ladybirds: 'Flower with ladybirds',
  goose: 'Goose with a kerchief',
  friends: 'Bear and lamb',
  penguins: 'Penguins',
  fawns: 'Two sleeping fawns',
  sleepingFawn: 'Sleeping fawn and a bird',
  bee: 'Bee',
  birds: 'Birds in flight',
  gardenBirds: 'Four little birds',
  paws: 'Paw prints',
  noteLined: 'Lined note',
  noteGrid: 'Squared note',
  strip: 'Strip of paper',
  news: 'Scrap of newspaper',
  taped: 'Taped paper',
  tape: 'Sticky tape',
  kilimTape: 'Kilim tape',
  stamp: 'Postage stamp',
  stampFlower: 'Flower stamp',
  stampBlock: 'Printed stamp',
  stampHeart: 'Heart stamp',
  collage: 'Stamp, letter and flowers',
  sealCard: 'Letter with a wax seal',
  ribbon: 'Ribbon',
  laceBow: 'Lace bow',
  laceMat: 'Lace mat',
  arrowRight: 'Arrow to the side',
  arrowDown: 'Arrow down',
  arrowTurn: 'Curved arrow',
  crayonHearts: 'Crayon hearts',
  pixelHeart: 'Heart of little squares',
  starScraps: 'Paper stars',
  paperSun: 'Paper sun',
  paperStar: 'Paper star',
  smile: 'Smiling face',
  sky: 'Scrap of sky',
  hevalo: 'Hevalo the deer',
  streak: 'Streak flame',
  zer: 'Zêr coin',
  gift: 'Gift',
  chest: 'Treasure chest',
  pigeon: 'Pigeon with a letter',
  book: 'Open book',
  trophy: 'Trophy',
  tea: 'Glass of tea',
  saz: 'Tembûr',
  narcissus: 'Narcissus',
  pomegranate: 'Pomegranate',
  mountains: 'Mountains',
  newroz: 'Newroz fire',
  kilim: 'Kilim',
  rose: 'Rose',
  heart: 'Heart',
  star: 'Star',
  sparkle: 'Little stars',
  moon: 'Moon and stars',
  rainbow: 'Rainbow',
  cloud: 'Smiling cloud',
} as const;

type WordedSticker = keyof typeof STICKER_SAYS;
export type PicturedSticker = keyof typeof PICTURED;
export type StickerKind = WordedSticker | PicturedSticker;

export const STICKERS = [...Object.keys(STICKER_SAYS), ...Object.keys(PICTURED)] as readonly StickerKind[];
const STUCK: ReadonlySet<string> = new Set(STICKERS);
export const isStickerKind = (kind: unknown): kind is StickerKind => typeof kind === 'string' && STUCK.has(kind);

/** What a sticker of words says; undefined for one that is a picture. */
export const stickerSays = (kind: string): { says: string; dialect: 'ku' | 'ckb' } | undefined =>
  Object.hasOwn(STICKER_SAYS, kind) ? STICKER_SAYS[kind as WordedSticker] : undefined;

/** A sticker's English name, or its own words. */
export const stickerLabel = (kind: StickerKind): string => stickerSays(kind)?.says ?? PICTURED[kind as PicturedSticker];

/** Stickers cut straight at one edge, made to look in from the edge of what they are stuck on; each says from which. */
export const PEEKING: Readonly<Partial<Record<StickerKind, 'right' | 'left' | 'bottom'>>> = { peek: 'right', peekHamo: 'left', peekXezo: 'bottom' };

/** Stickers that say nothing sent alone: those cut to look in from an edge, and blank paper and tape for under others. */
const FOR_PAGES: ReadonlySet<string> = new Set<StickerKind>([...(Object.keys(PEEKING) as StickerKind[]), 'noteLined', 'noteGrid', 'strip', 'taped', 'news', 'tape', 'kilimTape', 'laceMat']);
/** Whether a sticker is offered where it is sent by itself, in a chat or as a comment. */
export const sendsAlone = (kind: StickerKind): boolean => !FOR_PAGES.has(kind);

/** How the phone lays every sticker out: what it is of, the newest and best liked first. */
export const STICKER_TRAYS = {
  hevalo: [
    'logo', 'logoNewroz', 'logoYelda', 'logoZiman', 'logoAla', 'logoBehar', 'logoBerf', 'logoXew', 'logoSev',
    'three', 'threeCut', 'hamo', 'xezo', 'peek', 'peekHamo', 'peekXezo', 'hevalo', 'pigeon', 'streak', 'zer', 'gift', 'chest', 'book', 'trophy',
  ],
  words: Object.keys(STICKER_SAYS) as WordedSticker[],
  flowers: ['tulips', 'bouquetNews', 'daisyPrint', 'lily', 'bouquetPainted', 'bouquetDaisies', 'blossoms', 'lineFlowers', 'ladybirds', 'fernPage', 'breathNews', 'daisyScrap', 'rose', 'narcissus'],
  animals: ['sleepingFawn', 'goose', 'friends', 'fawns', 'penguins', 'gardenBirds', 'birds', 'bee', 'paws'],
  kurdish: ['tea', 'saz', 'pomegranate', 'mountains', 'newroz', 'kilim', 'kilimTape', 'stamp'],
  paper: ['noteLined', 'noteGrid', 'strip', 'taped', 'news', 'tape', 'sealCard', 'collage', 'stampFlower', 'stampBlock', 'stampHeart', 'ribbon', 'laceBow', 'laceMat'],
  mood: ['smile', 'crayonHearts', 'paperSun', 'paperStar', 'starScraps', 'pixelHeart', 'sky', 'arrowRight', 'arrowDown', 'arrowTurn', 'heart', 'star', 'moon', 'rainbow', 'cloud'],
} as const satisfies Record<string, readonly StickerKind[]>;
export type StickerTray = keyof typeof STICKER_TRAYS;

/** The website's three trays: Hevalo's own things, Kurdish ones, and a few for any mood. */
export const STICKER_SETS = {
  hevalo: ['hevalo', 'streak', 'zer', 'gift', 'chest', 'pigeon', 'book', 'trophy'],
  kurdish: ['tea', 'saz', 'narcissus', 'pomegranate', 'mountains', 'newroz', 'kilim', 'rose'],
  mood: ['heart', 'star', 'moon', 'rainbow', 'cloud'],
} as const satisfies Record<string, readonly StickerKind[]>;
export type StickerSet = keyof typeof STICKER_SETS;

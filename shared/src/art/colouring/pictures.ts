/**
 * The colouring game's pictures: each one's name in both kinds of Kurdish, its drawing, its parts, and the looks it may be
 * asked in. A look is chosen by eye as a whole, so that a picture is pretty whichever is dealt; nothing with a face on it
 * is ever black, which would swallow the face.
 */
import type { GameDifficulty } from '../../games/solo.js';
import type { Pt } from '../svg.js';
import { BIRDS, CHICK, CRAB, DINOSAUR, ELEPHANT, HEDGEHOG, LADYBIRD, LION, MOUSE, OCTOPUS, PENGUIN, RABBIT, ROOSTER, SHEEP, TURTLE } from './animals.js';
import type { Layer } from './draw.js';
import { BALLOON, BASKET, BUTTERFLY, CAT, FLOWERS, HEN, HEVALO, KILIM, TEA } from './groups.js';
import { BALL, BEE, CAKE, CATERPILLAR, DUCK, FISH, FROG, ICE_CREAM, MELON, POMEGRANATE, SNAIL } from './ones.js';
import { BREAKFAST, BRIDGE, GARDEN, MUSHROOMS, PICNIC, TRAIN, WINDOW } from './places.js';
import { BEAR, BOAT, FOX, HOUSE, TENT, WELL } from './scenes.js';
import { CACTUS, FISHBOWL, GIFT, MOON, PENCIL, RAINBOW, SUNFLOWER, TRACTOR, WASHING } from './things.js';
import { APPLE, CHOCOLATE, EGGS, HONEY, JAM, JUICE, SAMOVAR, SLICE, STRAWBERRY, TOMATO } from './treats.js';

export const PAINT_IDS = ['red', 'blue', 'green', 'yellow', 'black', 'white', 'brown', 'orange', 'purple', 'pink', 'grey'] as const;
export type PaintId = (typeof PAINT_IDS)[number];

export interface ColouringPart {
  id: string;
  /** Where its paint is poured, and where a mark about it stands. */
  at: Pt;
}

export interface ColouringPicture {
  id: string;
  level: GameDifficulty;
  /** How wide its outline is. */
  line: number;
  name: { kmr: string; ckb: string };
  /** What the paper turns into once the picture is finished. */
  sky: string;
  layers: readonly Layer[];
  /** In the order they are asked for. */
  parts: readonly ColouringPart[];
  /** The colours of its parts, in their order. */
  looks: ReadonlyArray<readonly PaintId[]>;
  /** Small parts that are painted from the start. */
  given?: Readonly<Partial<Record<string, PaintId>>>;
}

const part = (id: string, x: number, y: number): ColouringPart => ({ id, at: [x, y] });
const looks = (...of: string[]): ReadonlyArray<readonly PaintId[]> => of.map((look) => look.split(' ') as PaintId[]);

const ONE = { level: 'beginner', line: 8 } as const;
const GROUP = { level: 'intermediate', line: 6.5 } as const;
const SCENE = { level: 'advanced', line: 5.5 } as const;

export const COLOURING_PICTURES: readonly ColouringPicture[] = [
  {
    ...ONE, id: 'frog', sky: '#d9f0f7', name: { kmr: 'Beq', ckb: 'بۆق' }, layers: FROG,
    parts: [part('skin', 170, 196), part('belly', 170, 250), part('flower', 170, 72), part('pad', 60, 316)],
    looks: looks('green yellow red blue', 'yellow white blue green', 'blue white yellow green', 'green white yellow blue', 'red yellow white green'),
  },
  {
    ...ONE, id: 'ball', sky: '#fdeccb', name: { kmr: 'Top', ckb: 'تۆپ' }, layers: BALL,
    parts: [part('one', 100, 236), part('two', 196, 236), part('three', 70, 160), part('cap', 138, 112)],
    looks: looks('red white blue yellow', 'yellow white red blue', 'blue yellow white red', 'green white yellow red', 'red yellow blue white'),
  },
  {
    ...ONE, id: 'fish', sky: '#d3ecfb', name: { kmr: 'Masî', ckb: 'ماسی' }, layers: FISH,
    parts: [part('body', 110, 266), part('fins', 196, 88), part('side', 200, 246), part('bubbles', 46, 78)],
    looks: looks('yellow red white blue', 'blue yellow red white', 'red white yellow blue', 'green yellow red blue', 'white red yellow blue'),
  },
  {
    ...ONE, id: 'bee', sky: '#e0f3dc', name: { kmr: 'Mêşa hingiv', ckb: 'هەنگ' }, layers: BEE, given: { heart: 'yellow' },
    parts: [part('body', 104, 254), part('stripes', 178, 212), part('wings', 150, 72), part('flower', 270, 294)],
    looks: looks('yellow black white red', 'yellow black blue white', 'yellow red white blue', 'blue white yellow red', 'yellow green white red'),
  },
  {
    ...ONE, id: 'cake', sky: '#fde3ea', name: { kmr: 'Kek', ckb: 'کێک' }, layers: CAKE, given: { flame: 'orange' },
    parts: [part('cake', 96, 268), part('icing', 92, 172), part('candle', 170, 116), part('plate', 170, 326)],
    looks: looks('white red yellow blue', 'yellow red white blue', 'blue white red yellow', 'red white blue yellow', 'green white red yellow'),
  },
  {
    ...ONE, id: 'duck', sky: '#e3f2fb', name: { kmr: 'Werdek', ckb: 'مراوی' }, layers: DUCK,
    parts: [part('body', 178, 176), part('beak', 76, 134), part('wing', 200, 240), part('water', 170, 324)],
    looks: looks('yellow red white blue', 'white yellow blue green', 'blue yellow white green', 'green yellow red blue', 'red yellow white blue'),
  },
  {
    ...ONE, id: 'melon', sky: '#dff3ea', name: { kmr: 'Zebeş', ckb: 'شووتی' }, layers: MELON,
    parts: [part('flesh', 170, 250), part('white', 112, 295), part('rind', 228, 331)],
    looks: looks('red white green', 'yellow white green', 'red yellow green'),
  },
  {
    ...ONE, id: 'snail', sky: '#e9e4fa', name: { kmr: 'Şeytanok', ckb: 'شەیتانۆکە' }, layers: SNAIL,
    parts: [part('body', 118, 246), part('shell', 284, 160), part('swirl', 212, 218), part('tips', 72, 54)],
    looks: looks('yellow red white blue', 'green yellow red white', 'blue yellow red white', 'white blue yellow red', 'yellow green white red'),
  },
  {
    ...ONE, id: 'ice-cream', sky: '#fde3ea', name: { kmr: 'Bestenî', ckb: 'ئایسکرێم' }, layers: ICE_CREAM, given: { cone: 'orange' },
    parts: [part('top', 206, 144), part('left', 106, 182), part('right', 234, 182), part('cherry', 170, 58)],
    looks: looks('white yellow blue red', 'yellow white green red', 'blue white yellow red', 'green white red yellow', 'white green yellow red'),
  },
  {
    ...ONE, id: 'sheep', sky: '#d6ecfb', name: { kmr: 'Mî', ckb: 'مەڕ' }, layers: SHEEP, given: { face: 'pink' },
    parts: [part('fleece', 247, 195), part('legs', 272, 282), part('flower', 22, 274), part('grass', 101, 336)],
    looks: looks('white black red green', 'yellow white blue green', 'blue white yellow green', 'white blue yellow green', 'red white yellow green'),
  },
  {
    ...ONE, id: 'pomegranate', sky: '#fdeccb', name: { kmr: 'Hinar', ckb: 'هەنار' }, layers: POMEGRANATE,
    parts: [part('fruit', 170, 296), part('crown', 166, 98), part('leaf', 252, 82)],
    looks: looks('red yellow green', 'yellow red green', 'red green yellow'),
  },
  {
    ...ONE, id: 'caterpillar', sky: '#d9f0f7', name: { kmr: 'Kurm', ckb: 'کرم' }, layers: CATERPILLAR,
    parts: [
      part('head', 100, 218), part('first', 156, 268), part('second', 214, 268), part('third', 264, 240), part('fourth', 298, 200), part('leaf', 170, 338),
    ],
    looks: looks(
      'yellow red white blue yellow green', 'green yellow red white blue green', 'blue yellow white red yellow green', 'red yellow green blue white green',
    ),
  },
  {
    ...ONE, id: 'crab', sky: '#d3ecfb', name: { kmr: 'Kêvjal', ckb: 'قرژاڵ' }, layers: CRAB, given: { eyes: 'white' },
    parts: [part('body', 169, 197), part('claws', 63, 103), part('legs', 63, 284), part('sand', 147, 337)],
    looks: looks('red yellow red white', 'blue yellow blue white', 'yellow red yellow white', 'red white red yellow', 'white red white yellow'),
  },
  {
    ...ONE, id: 'dinosaur', sky: '#fde9ee', name: { kmr: 'Dînozor', ckb: 'دایناسۆر' }, layers: DINOSAUR,
    parts: [part('skin', 169, 169), part('belly', 169, 277), part('plates', 169, 48), part('spots', 223, 96)],
    looks: looks('green yellow red blue', 'blue white yellow red', 'yellow white red green', 'red yellow blue white', 'green white yellow red'),
  },
  {
    ...ONE, id: 'turtle', sky: '#e0f3dc', name: { kmr: 'Kûsî', ckb: 'کیسەڵ' }, layers: TURTLE,
    parts: [part('skin', 66, 184), part('shell', 275, 164), part('spots', 207, 164), part('rim', 113, 244), part('grass', 196, 321)],
    looks: looks(
      'green red yellow white yellow', 'yellow green white red green', 'green blue white yellow yellow',
      'blue yellow red white green', 'green yellow red blue yellow',
    ),
  },
  {
    ...ONE, id: 'elephant', sky: '#fdeccb', name: { kmr: 'Fîl', ckb: 'فیل' }, layers: ELEPHANT,
    parts: [part('skin', 168, 90), part('ears', 55, 148), part('flower', 277, 183), part('grass', 169, 345)],
    looks: looks('blue white red green', 'blue yellow red green', 'yellow white red green', 'white yellow red green', 'red white yellow green'),
  },
  {
    ...ONE, id: 'chick', sky: '#e3f2fb', name: { kmr: 'Cûcik', ckb: 'جووجەڵە' }, layers: CHICK,
    parts: [part('chick', 169, 128), part('shell', 169, 264), part('beak', 169, 174), part('spots', 221, 275)],
    looks: looks('yellow white red blue', 'yellow blue red white', 'white yellow red green', 'yellow green red white', 'white blue red yellow'),
  },
  {
    ...ONE, id: 'octopus', sky: '#d3ecfb', name: { kmr: 'Heştpê', ckb: 'هەشتپێ' }, layers: OCTOPUS,
    parts: [part('skin', 160, 100), part('spots', 217, 69), part('bow', 75, 59), part('bubbles', 301, 41)],
    looks: looks('red yellow blue white', 'blue yellow red white', 'yellow red green white', 'green yellow red white', 'red white yellow white'),
  },
  {
    ...ONE, id: 'ladybird', sky: '#e3f2fb', name: { kmr: 'Xalxalok', ckb: 'خاڵخاڵۆکە' }, layers: LADYBIRD,
    parts: [part('shell', 183, 102), part('spots', 229, 213), part('head', 89, 184), part('leaf', 127, 315)],
    looks: looks('red black yellow green', 'yellow black red green', 'red white yellow green', 'yellow red blue green', 'blue white yellow green'),
  },
  {
    ...ONE, id: 'penguin', sky: '#d6ecfb', name: { kmr: 'Pengûen', ckb: 'پەنگوین' }, layers: PENGUIN,
    parts: [part('coat', 169, 56), part('front', 161, 277), part('beak', 166, 150), part('scarf', 148, 212)],
    looks: looks('black white yellow red', 'blue white yellow red', 'black white red blue', 'blue white yellow green', 'red white yellow blue'),
  },
  {
    ...ONE, id: 'tomato', sky: '#e0f3dc', name: { kmr: 'Bacanê sor', ckb: 'تەماتە' }, layers: TOMATO, given: { stem: 'green' },
    parts: [part('fruit', 170, 288), part('leaves', 126, 93), part('flower', 248, 62)],
    looks: looks('red green yellow', 'red green white', 'red green blue'),
  },
  {
    ...ONE, id: 'strawberry', sky: '#fdeccb', name: { kmr: 'Çîlek', ckb: 'شلیک' }, layers: STRAWBERRY,
    parts: [part('fruit', 169, 260), part('seeds', 93, 171), part('leaves', 171, 99), part('flower', 248, 62)],
    looks: looks('red yellow green white', 'red white green yellow', 'red yellow green blue', 'red black green white'),
  },
  {
    ...ONE, id: 'jam', sky: '#fde9ee', name: { kmr: 'Rîçal', ckb: 'مرەبا' }, layers: JAM, given: { dots: 'white' },
    parts: [part('jam', 257, 142), part('label', 169, 262), part('cloth', 171, 101), part('ribbon', 89, 65)],
    looks: looks('red white blue yellow', 'yellow white red blue', 'blue white yellow red', 'red yellow blue green', 'yellow blue red green'),
  },
  {
    ...ONE, id: 'juice', sky: '#d3ecfb', name: { kmr: 'Ava sêvan', ckb: 'شەربەتی سێو' }, layers: JUICE,
    parts: [part('box', 106, 321), part('top', 117, 117), part('straw', 204, 53), part('fruit', 169, 275), part('leaf', 198, 167)],
    looks: looks(
      'yellow white red red green', 'red white blue yellow green', 'green white yellow red green',
      'blue yellow white red green', 'white yellow blue red green',
    ),
  },
  {
    ...ONE, id: 'cake-slice', sky: '#fde3ea', name: { kmr: 'Parçeyek kek', ckb: 'پارچەیەک کێک' }, layers: SLICE,
    parts: [part('sponge', 230, 244), part('cream', 84, 314), part('icing', 251, 144), part('berry', 154, 94), part('leaf', 177, 42)],
    looks: looks('yellow white blue red green', 'white red yellow red green', 'yellow red white red green', 'white blue yellow red green'),
  },
  {
    ...ONE, id: 'apple', sky: '#e3f2fb', name: { kmr: 'Sêv û kurm', ckb: 'سێو و کرم' }, layers: APPLE,
    parts: [part('apple', 126, 270), part('leaf', 90, 78), part('worm', 269, 167)],
    looks: looks('red green yellow', 'yellow green red', 'green yellow red', 'red green blue'),
  },
  {
    ...ONE, id: 'cactus', sky: '#fdeccb', name: { kmr: 'Kaktûs', ckb: 'کاکتوس' }, layers: CACTUS,
    parts: [part('plant', 170, 128), part('flower', 151, 51), part('pot', 96, 272), part('band', 180, 318)],
    looks: looks('green red white blue', 'green yellow red white', 'green red yellow blue', 'green white blue yellow'),
  },
  {
    ...ONE, id: 'pencil', sky: '#e9e4fa', name: { kmr: 'Qelem', ckb: 'قەڵەم' }, layers: PENCIL, given: { wood: 'white' },
    parts: [part('body', 169, 252), part('lead', 169, 55), part('rubber', 135, 343), part('band', 115, 307), part('stars', 47, 103)],
    looks: looks('red red blue yellow yellow', 'blue blue red yellow white', 'green green yellow blue red', 'yellow yellow red green blue'),
  },
  {
    ...ONE, id: 'gift', sky: '#fde9ee', name: { kmr: 'Diyarî', ckb: 'دیاری' }, layers: GIFT,
    parts: [part('box', 169, 217), part('dots', 85, 211), part('lid', 64, 150), part('ribbon', 102, 79)],
    looks: looks('blue white yellow red', 'red yellow white blue', 'green white red yellow', 'yellow red blue white', 'white blue red yellow'),
  },
  {
    ...ONE, id: 'moon', sky: '#c9d8f5', name: { kmr: 'Heyv', ckb: 'مانگ' }, layers: MOON,
    parts: [part('moon', 91, 195), part('cap', 188, 76), part('brim', 298, 165), part('cloud', 203, 329)],
    looks: looks('yellow blue white white', 'yellow green white blue', 'yellow white blue white', 'yellow blue green white'),
  },
  {
    ...GROUP, id: 'cat', sky: '#e6eefb', name: { kmr: 'Pisîk', ckb: 'پشیلە' }, layers: CAT, given: { ears: 'pink', chest: 'white' },
    parts: [part('cat', 116, 268), part('collar', 126, 208), part('bell', 170, 228), part('cushion', 170, 370), part('rhombs', 70, 345)],
    looks: looks(
      'orange blue yellow pink white', 'grey red yellow blue white', 'white pink yellow purple pink', 'brown green yellow orange yellow',
      'yellow purple pink blue yellow',
    ),
  },
  {
    ...GROUP, id: 'balloon', sky: '#d3ecfb', name: { kmr: 'Balon', ckb: 'باڵۆن' }, layers: BALLOON,
    parts: [
      part('outer', 66, 126), part('inner', 110, 126), part('middle', 170, 126), part('collar', 170, 252), part('basket', 148, 354),
      part('clouds', 52, 268),
    ],
    looks: looks(
      'pink yellow white purple brown blue', 'red orange yellow blue brown white', 'blue white pink purple orange white',
      'green yellow orange red brown blue', 'purple pink yellow blue brown white',
    ),
  },
  {
    ...GROUP, id: 'hedgehog', sky: '#fdeccb', name: { kmr: 'Jûjî', ckb: 'ژیژک' }, layers: HEDGEHOG,
    parts: [part('spines', 169, 85), part('skin', 140, 213), part('apple', 166, 285), part('leaf', 200, 231), part('grass', 75, 339)],
    looks: looks(
      'brown orange red green green', 'purple pink yellow green green', 'blue white red green green',
      'orange yellow red green green', 'grey pink red green green',
    ),
  },
  {
    ...GROUP, id: 'flowers', sky: '#fde9ee', name: { kmr: 'Kulîlk', ckb: 'گوڵ' }, layers: FLOWERS,
    parts: [
      part('daisy', 88, 50), part('blossom', 172, 206), part('tulip', 254, 98), part('hearts', 88, 92), part('leaves', 78, 214), part('vase', 170, 290),
      part('band', 170, 326),
    ],
    looks: looks(
      'white pink red yellow green blue white', 'yellow purple pink orange green white blue', 'pink orange purple yellow green blue yellow',
      'orange pink yellow brown green purple white', 'red yellow pink orange green white purple',
    ),
  },
  {
    ...GROUP, id: 'hen', sky: '#e0f3dc', name: { kmr: 'Mirîşk û cûcik', ckb: 'مریشک و جووجەڵە' }, layers: HEN,
    parts: [
      part('body', 114, 222), part('wing', 172, 230), part('tail', 262, 146), part('comb', 128, 58), part('beak', 58, 132), part('chick', 284, 266),
      part('nest', 170, 340),
    ],
    looks: looks(
      'white pink blue red orange yellow brown', 'brown orange green red yellow white orange', 'orange yellow purple red yellow white brown',
      'pink white purple red orange yellow green', 'blue white yellow red orange yellow brown',
    ),
  },
  {
    ...GROUP, id: 'tea', sky: '#fdeccb', name: { kmr: 'Çay', ckb: 'چا' }, layers: TEA, given: { middle: 'yellow', glass: 'white' },
    parts: [part('pot', 196, 252), part('lid', 152, 108), part('flower', 140, 174), part('tea', 254, 250), part('saucer', 254, 291), part('tray', 92, 320)],
    looks: looks(
      'white blue pink red blue orange', 'orange yellow white red white blue', 'pink white purple red white yellow', 'green yellow pink red white brown',
      'purple pink white red yellow blue',
    ),
  },
  {
    ...GROUP, id: 'butterfly', sky: '#dff3ea', name: { kmr: 'Perperok', ckb: 'پەپوولە' }, layers: BUTTERFLY,
    parts: [part('upper', 116, 184), part('upper-spots', 72, 130), part('lower', 116, 230), part('lower-spots', 92, 258), part('body', 170, 290)],
    looks: looks(
      'orange yellow pink white purple', 'blue white purple pink yellow', 'pink yellow orange white purple', 'yellow red orange white brown',
      'purple pink blue yellow orange',
    ),
  },
  {
    ...GROUP, id: 'hevalo', sky: '#d6f0da', name: { kmr: 'Hevalo û sêv', ckb: 'هەڤالۆ و سێو' }, layers: HEVALO, given: { bough: 'brown' },
    parts: [part('fur', 170, 220), part('bib', 170, 360), part('antlers', 112, 166), part('left', 72, 80), part('right', 268, 78), part('leaves', 120, 62)],
    looks: looks(
      'brown white orange red yellow green', 'brown yellow white green red orange', 'brown white yellow pink red green',
      'brown orange white yellow red green',
    ),
  },
  {
    ...GROUP, id: 'basket', sky: '#e6eefb', name: { kmr: 'Fêkî', ckb: 'میوە' }, layers: BASKET,
    parts: [
      part('apple', 92, 206), part('pear', 158, 176), part('grapes', 256, 178), part('leaves', 186, 68), part('handle', 84, 98), part('basket', 170, 317),
    ],
    looks: looks(
      'red yellow purple green orange brown', 'green yellow purple orange red white', 'pink yellow blue green white brown',
      'red green purple green yellow orange',
    ),
  },
  {
    ...GROUP, id: 'kilim', sky: '#f7e6cf', name: { kmr: 'Kilîm', ckb: 'بەڕە' }, layers: KILIM,
    parts: [
      part('border', 57, 156), part('stars', 170, 57), part('field', 92, 190), part('corners', 252, 90), part('big', 170, 98), part('middle', 170, 142),
      part('heart', 170, 190),
    ],
    looks: looks(
      'red yellow blue orange white red yellow', 'blue white red yellow orange blue white', 'green yellow red white orange purple yellow',
      'purple pink white blue yellow red white', 'orange white brown yellow red green white', 'black yellow red white orange blue yellow',
    ),
  },
  {
    ...GROUP, id: 'rabbit', sky: '#e0f3dc', name: { kmr: 'Kîvroşk', ckb: 'کەروێشک' }, layers: RABBIT,
    parts: [part('skin', 169, 137), part('ears', 113, 75), part('carrot', 166, 288), part('leaf', 241, 261), part('grass', 260, 346)],
    looks: looks(
      'white pink orange green green', 'grey pink orange green green', 'brown yellow orange green green',
      'yellow white orange green green', 'pink white orange green green',
    ),
  },
  {
    ...GROUP, id: 'birds', sky: '#fde9ee', name: { kmr: 'Du çivîk', ckb: 'دوو باڵندە' }, layers: BIRDS,
    parts: [
      part('left', 116, 232), part('right', 223, 232), part('wings', 47, 227), part('beaks', 109, 178), part('leaves', 304, 335), part('branch', 38, 297),
      part('heart', 169, 59),
    ],
    looks: looks(
      'blue yellow white orange green brown red', 'yellow blue orange red green brown pink', 'pink purple white orange green brown red',
      'orange green white red pink brown yellow', 'grey pink white orange green brown red', 'purple yellow white orange green brown pink',
    ),
  },
  {
    ...GROUP, id: 'rooster', sky: '#fdeccb', name: { kmr: 'Dîk', ckb: 'کەڵەشێر' }, layers: ROOSTER, given: { grass: 'green' },
    parts: [
      part('body', 156, 108), part('wing', 157, 221), part('comb', 107, 47), part('beak', 81, 116), part('high', 249, 125), part('middle', 289, 157),
      part('low', 285, 219),
    ],
    looks: looks(
      'orange white red yellow blue purple green', 'brown yellow red orange green blue purple', 'white orange red yellow blue green pink',
      'yellow brown red orange purple blue green',
    ),
  },
  {
    ...GROUP, id: 'lion', sky: '#d6ecfb', name: { kmr: 'Şêr', ckb: 'شێر' }, layers: LION, given: { muzzle: 'white' },
    parts: [part('skin', 169, 125), part('mane', 67, 175), part('crown', 169, 51), part('grass', 79, 347)],
    looks: looks('yellow brown red green', 'orange red yellow green', 'yellow orange purple green', 'pink purple yellow green', 'white brown blue green'),
  },
  {
    ...GROUP, id: 'mouse', sky: '#e9e4fa', name: { kmr: 'Mişk û penîr', ckb: 'مشک و پەنیر' }, layers: MOUSE,
    parts: [part('skin', 169, 125), part('ears', 85, 90), part('cheese', 142, 329), part('top', 160, 252), part('holes', 251, 321)],
    looks: looks(
      'grey pink yellow yellow orange', 'white pink orange yellow brown', 'brown orange yellow white orange',
      'purple pink yellow white orange', 'blue white orange yellow brown',
    ),
  },
  {
    ...GROUP, id: 'chocolate', sky: '#fde9ee', name: { kmr: 'Çîkolata', ckb: 'چوکلێت' }, layers: CHOCOLATE,
    parts: [part('bar', 146, 206), part('squares', 112, 58), part('foil', 121, 226), part('wrapper', 84, 328), part('heart', 169, 319)],
    looks: looks(
      'brown brown grey pink red', 'brown brown yellow purple pink', 'white white yellow red pink',
      'brown brown white blue yellow', 'brown white grey green orange',
    ),
  },
  {
    ...GROUP, id: 'honey', sky: '#d3ecfb', name: { kmr: 'Hingiv', ckb: 'هەنگوین' }, layers: HONEY, given: { wings: 'white' },
    parts: [part('pot', 67, 197), part('label', 165, 273), part('honey', 128, 147), part('rim', 74, 109), part('bee', 265, 69)],
    looks: looks(
      'orange white yellow brown yellow', 'blue white orange yellow yellow', 'pink white yellow purple yellow',
      'red white orange yellow yellow', 'green white yellow brown yellow',
    ),
  },
  {
    ...GROUP, id: 'eggs', sky: '#e0f3dc', name: { kmr: 'Hêkên rengîn', ckb: 'هێلکەی ڕەنگاوڕەنگ' }, layers: EGGS,
    parts: [
      part('middle', 169, 108), part('left', 78, 124), part('zigzag', 40, 178), part('right', 288, 198), part('dots', 257, 125), part('straw', 104, 236),
      part('bowl', 153, 305),
    ],
    looks: looks(
      'orange blue yellow pink white green brown', 'pink red white blue yellow green orange', 'green purple pink orange white yellow brown',
      'purple green white yellow red green orange', 'yellow red white purple pink green blue',
    ),
  },
  {
    ...GROUP, id: 'samovar', sky: '#fdeccb', name: { kmr: 'Semawer', ckb: 'سەماوەر' }, layers: SAMOVAR, given: { glass: 'white' },
    parts: [part('body', 151, 230), part('metal', 132, 295), part('teapot', 143, 51), part('tea', 259, 302), part('tray', 35, 331)],
    looks: looks(
      'orange yellow white red blue', 'yellow orange blue red brown', 'grey yellow pink red purple',
      'grey white orange red blue', 'blue yellow white red brown',
    ),
  },
  {
    ...GROUP, id: 'sunflower', sky: '#d3ecfb', name: { kmr: 'Gulberojk', ckb: 'گوڵەبەڕۆژە' }, layers: SUNFLOWER, given: { stem: 'green' },
    parts: [part('petals', 86, 179), part('heart', 169, 181), part('leaves', 103, 302), part('butterfly', 273, 47), part('grass', 105, 363)],
    looks: looks(
      'yellow orange green purple green', 'orange yellow green blue green', 'yellow brown green pink green',
      'red yellow green white green', 'orange brown green yellow green',
    ),
  },
  {
    ...GROUP, id: 'rainbow', sky: '#e3f2fb', name: { kmr: 'Keskesor', ckb: 'پەلکەزێڕینە' }, layers: RAINBOW,
    parts: [
      part('one', 105, 124), part('two', 166, 126), part('three', 124, 157), part('four', 167, 164), part('five', 141, 191), part('six', 169, 202),
      part('clouds', 84, 283),
    ],
    looks: looks(
      'red orange yellow green blue purple white', 'red orange yellow green blue purple pink', 'red orange yellow green blue purple grey',
      'red orange yellow green blue purple blue',
    ),
  },
  {
    ...GROUP, id: 'fishbowl', sky: '#fde9ee', name: { kmr: 'Mala masî', ckb: 'ماڵی ماسی' }, layers: FISHBOWL, given: { glass: 'white' },
    parts: [part('fish', 168, 219), part('fins', 223, 226), part('water', 59, 192), part('plant', 257, 274), part('stones', 124, 323), part('rim', 93, 61)],
    looks: looks(
      'orange red blue green grey yellow', 'yellow orange blue green brown red', 'red yellow blue green pink purple',
      'purple pink blue green yellow orange', 'white orange blue green grey pink',
    ),
  },
  {
    ...GROUP, id: 'winter-clothes', sky: '#e3f2fb', name: { kmr: 'Cilên zivistanê', ckb: 'جلی زستان' }, layers: WASHING,
    parts: [
      part('hat', 58, 97), part('pompom', 70, 48), part('mitten', 292, 95), part('sock', 96, 294), part('heel', 135, 341), part('rhombs', 86, 257),
      part('cuffs', 29, 143),
    ],
    looks: looks(
      'red yellow green blue orange white white', 'blue red orange green yellow white white', 'purple yellow blue pink orange white white',
      'pink blue purple red yellow white white', 'orange white brown purple pink yellow white',
    ),
  },
  {
    ...GROUP, id: 'tractor', sky: '#fdeccb', name: { kmr: 'Traktor', ckb: 'تراکتۆر' }, layers: TRACTOR, given: { smoke: 'white', pipe: 'grey' },
    parts: [part('body', 93, 229), part('roof', 155, 81), part('window', 203, 141), part('tyres', 235, 212), part('hubs', 235, 267), part('field', 128, 355)],
    looks: looks(
      'red yellow blue black yellow green', 'green yellow white black yellow brown', 'blue white yellow black red green',
      'orange red blue black white green', 'yellow red blue black orange green',
    ),
  },
  {
    ...SCENE, id: 'fox', sky: '#c3cdf0', name: { kmr: 'Rovî', ckb: 'ڕێوی' }, layers: FOX, given: { trunks: 'brown' },
    parts: [part('fox', 140, 170), part('white', 140, 276), part('moon', 294, 92), part('cloud', 92, 58), part('trees', 288, 186), part('hill', 40, 304)],
    looks: looks(
      'orange white yellow pink blue green', 'red white orange yellow green blue', 'grey white yellow pink purple green',
      'orange white yellow blue green purple', 'brown white orange yellow blue green',
    ),
  },
  {
    ...SCENE, id: 'tent', sky: '#d3ecfb', name: { kmr: 'Kon', ckb: 'چادر' }, layers: TENT, given: { trunks: 'brown', snow: 'white', ember: 'yellow' },
    parts: [
      part('tent', 98, 304), part('stripe', 100, 273), part('door', 156, 304), part('fire', 262, 322), part('mountains', 50, 214), part('trees', 296, 190),
      part('grass', 90, 360), part('sun', 270, 78),
    ],
    looks: looks(
      'red yellow white orange purple blue green yellow', 'blue white pink red grey orange green yellow', 'purple pink white red blue green yellow orange',
      'white red blue orange grey green brown yellow', 'pink purple white red blue orange green yellow',
    ),
  },
  {
    ...SCENE, id: 'bear', sky: '#c9d6f3', name: { kmr: 'Hirç', ckb: 'ورچ' }, layers: BEAR, given: { trunks: 'brown', stem: 'white', muzzle: 'white' },
    parts: [
      part('bear', 230, 246), part('cave', 90, 176), part('inside', 190, 188), part('trees', 36, 192), part('cap', 288, 334), part('grass', 116, 346),
      part('moon', 286, 58), part('clouds', 58, 76),
    ],
    looks: looks(
      'brown grey purple blue red green yellow pink', 'white blue purple green pink yellow orange grey', 'orange purple blue green red brown yellow white',
      'grey brown black green orange yellow white pink',
    ),
  },
  {
    ...SCENE, id: 'well', sky: '#d3ecfb', name: { kmr: 'Bîr', ckb: 'بیر' }, layers: WELL, given: { middles: 'yellow' },
    parts: [
      part('roof', 170, 65), part('posts', 89, 180), part('bucket', 170, 226), part('rim', 122, 250), part('stones', 170, 318), part('petals', 34, 296),
      part('grass', 170, 362),
    ],
    looks: looks(
      'red brown blue white grey pink green', 'blue white red yellow orange pink green', 'orange brown yellow blue white purple green',
      'purple brown red pink white orange green', 'green red blue white yellow pink brown',
    ),
  },
  {
    ...SCENE, id: 'house', sky: '#d3ecfb', name: { kmr: 'Mal', ckb: 'ماڵ' },
    layers: HOUSE, given: { trunk: 'brown', path: 'yellow', chimney: 'grey', grass: 'green' },
    parts: [
      part('wall', 126, 202), part('roof', 68, 164), part('door', 84, 292), part('window', 152, 250), part('tree', 252, 204), part('apples', 298, 178),
      part('clouds', 256, 60),
    ],
    looks: looks(
      'white red blue yellow green orange pink', 'yellow blue red white green red pink', 'pink purple white yellow green red blue',
      'orange brown green yellow pink white blue', 'blue orange yellow white green red pink',
    ),
  },
  {
    ...SCENE, id: 'boat', sky: '#dcf0fb', name: { kmr: 'Keştî', ckb: 'کەشتی' }, layers: BOAT, given: { clouds: 'white' },
    parts: [
      part('hull', 72, 296), part('stripe', 170, 265), part('left', 122, 190), part('right', 216, 184), part('flag', 192, 38), part('sea', 260, 336),
      part('fish', 130, 356), part('sun', 58, 62),
    ],
    looks: looks(
      'red white yellow orange purple blue pink orange', 'brown yellow red white green blue orange yellow',
      'purple pink white yellow red blue orange yellow', 'blue white pink red yellow green orange yellow',
    ),
  },
  {
    ...SCENE, id: 'window', sky: '#fdeccb', name: { kmr: 'Pisîk û pencere', ckb: 'پشیلە و پەنجەرە' },
    layers: WINDOW, given: { frame: 'white', leaves: 'green' },
    parts: [
      part('cat', 178, 268), part('curtain', 77, 93), part('ties', 47, 210), part('sill', 22, 319), part('pot', 258, 282), part('flower', 245, 201),
      part('hill', 207, 208), part('sky', 134, 157),
    ],
    looks: looks(
      'orange pink yellow brown red purple green blue', 'grey red yellow brown blue orange green blue', 'white purple yellow brown orange pink green blue',
      'brown yellow orange blue white red green blue', 'yellow blue white brown red pink purple orange',
    ),
  },
  {
    ...SCENE, id: 'breakfast', sky: '#e0f3dc', name: { kmr: 'Taştê', ckb: 'نانی بەیانی' },
    layers: BREAKFAST, given: { egg: 'white', bowl: 'white', saucer: 'white' },
    parts: [
      part('bread', 170, 298), part('tea', 173, 187), part('yolk', 97, 111), part('olives', 255, 85), part('tomato', 65, 205), part('cucumber', 266, 190),
      part('pan', 101, 159), part('tray', 171, 57),
    ],
    looks: looks(
      'orange red yellow green red green black blue', 'brown red orange black red green grey yellow', 'orange red yellow purple red green black pink',
      'brown red yellow green red green orange purple',
    ),
  },
  {
    ...SCENE, id: 'garden', sky: '#d3ecfb', name: { kmr: 'Baxçe', ckb: 'باخچە' }, layers: GARDEN, given: { cloud: 'white', grass: 'green', leaves: 'green' },
    parts: [
      part('can', 152, 331), part('rose', 108, 244), part('water', 22, 316), part('petals', 255, 64), part('heart', 255, 137), part('butterfly', 33, 133),
      part('fence', 140, 197),
    ],
    looks: looks(
      'purple pink blue yellow orange red white', 'red yellow blue orange brown pink white', 'orange white blue yellow brown purple pink',
      'pink purple blue yellow orange red brown', 'yellow orange blue pink red purple white',
    ),
  },
  {
    ...SCENE, id: 'bridge', sky: '#e3f2fb', name: { kmr: 'Pir', ckb: 'پرد' },
    layers: BRIDGE, given: { cloud: 'white', snow: 'white', trunk: 'brown', bank: 'green' },
    parts: [
      part('bridge', 26, 235), part('river', 101, 345), part('duck', 152, 309), part('beak', 124, 287), part('crown', 291, 117), part('hill', 158, 220),
      part('peak', 213, 142),
    ],
    looks: looks(
      'orange blue yellow orange red green purple', 'red blue white orange yellow green grey', 'grey blue yellow red pink green purple',
      'brown blue white yellow orange green blue', 'purple blue yellow orange pink green grey',
    ),
  },
  {
    ...SCENE, id: 'picnic', sky: '#e3f2fb', name: { kmr: 'Seyran', ckb: 'سەیران' },
    layers: PICNIC, given: { grass: 'green', trunk: 'brown', crown: 'green', rind: 'green' },
    parts: [
      part('kilim', 194, 330), part('rhombs', 75, 307), part('teapot', 161, 257), part('basket', 271, 235), part('melon', 232, 310),
      part('apples', 81, 57), part('hill', 203, 156),
    ],
    looks: looks(
      'red yellow blue brown red red purple', 'blue white orange brown red yellow purple', 'purple yellow white orange red red blue',
      'orange white blue brown red red pink', 'pink purple yellow brown red orange grey',
    ),
  },
  {
    ...SCENE, id: 'mushrooms', sky: '#fdeccb', name: { kmr: 'Kivark', ckb: 'قارچک' },
    layers: MUSHROOMS, given: { fern: 'green', stalks: 'white', stem: 'white' },
    parts: [
      part('cap', 116, 67), part('spots', 169, 65), part('left', 88, 223), part('right', 260, 246), part('snail', 241, 346), part('shell', 284, 331),
      part('grass', 133, 352),
    ],
    looks: looks(
      'red white purple blue pink orange green', 'blue white orange pink yellow red green', 'orange yellow red purple pink blue green',
      'purple pink yellow orange blue red green', 'pink white blue yellow orange brown green',
    ),
  },
  {
    ...SCENE, id: 'train', sky: '#fde9ee', name: { kmr: 'Trên', ckb: 'شەمەندەفەر' }, layers: TRAIN, given: { smoke: 'white', grass: 'green', pane: 'white' },
    parts: [
      part('engine', 173, 212), part('roof', 137, 85), part('wagon', 283, 235), part('load', 296, 157), part('chimney', 72, 101), part('belt', 30, 304),
      part('wheels', 163, 277),
    ],
    looks: looks(
      'blue red yellow red black orange black', 'red yellow blue orange black white grey', 'green orange red yellow brown yellow black',
      'purple yellow pink orange grey white black', 'orange blue green red black yellow black',
    ),
  },
];

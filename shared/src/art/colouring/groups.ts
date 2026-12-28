/** The middling pictures: something with its friends round it. */
import { HEVALO_EARS_IN, HEVALO_FIGURE } from '../../characters/hevalo.js';
import { curve as knotted } from '../../characters/pen.js';
import type { Pt } from '../svg.js';
import { OUTLINE, both, face, oval, petals, puffs, put, slab, straight, type Layer } from './draw.js';

const APPLE = 'M0 -20C22 -36 46 -20 44 8C42 36 22 50 8 46C2 44 -2 44 -8 46C-22 50 -42 36 -44 8C-46 -20 -22 -36 0 -20Z';
const apple = (part: string, x: number, y: number, s = 1): Layer[] => put([{ ink: 'M0 -18C-1 -30 3 -38 8 -44' }, { part, d: APPLE }], x, y, s);

// Hevalo as he is drawn everywhere, his neck running out of the sheet.
const [, , front, bib, , antlers, head, muzzle] = HEVALO_FIGURE.map((f) => f.shapes.map((k) => knotted(k)));
const eyes = (dx: number, dy: number, rx: number, ry: number): string => oval(178.5 + dx, 281 + dy, rx, ry) + oval(328.5 + dx, 281 + dy, rx, ry);
export const HEVALO: readonly Layer[] = [
  ...put(
    [
      { part: 'fur', d: front!.join('') },
      { part: 'bib', d: bib!.join('') },
      ...antlers!.map((d): Layer => ({ part: 'antlers', d })),
      ...head!.map((d): Layer => ({ part: 'fur', d })),
      { fill: '#f0d8b0', d: HEVALO_EARS_IN.join('') },
      { part: 'bib', d: muzzle!.join('') },
      { fill: '#ffffff', d: eyes(0, 0, 52.4, 60.6) },
      { ink: eyes(0, 0, 52.4, 60.6), width: 4.5 },
      { fill: OUTLINE, d: oval(193.5, 281.8, 24, 36) + oval(313.5, 281.8, 24, 36) },
      { fill: '#ffffff', d: oval(183, 266, 10, 12) + oval(303, 266, 10, 12) },
      { fill: OUTLINE, d: 'M255 361C232 363 212 370 211 386C213 402 236 418 255 419C274 418 297 402 299 386C298 370 278 363 255 361Z' },
      { ink: 'M255 416V430M209 434q22 12 46 -4q24 16 46 4', width: 4.5 },
    ],
    51.6,
    134,
    0.464,
  ),
  { part: 'bough', d: 'M-10 12C60 0 120 26 180 12S300 0 352 18V34C300 18 240 14 180 28S60 16 -10 28Z' },
  { part: 'leaves', d: 'M34 28C12 42 8 72 22 94C44 80 50 50 34 28ZM118 28C100 44 98 70 110 90C130 78 134 50 118 28ZM236 24C216 40 212 66 224 86C244 74 250 46 236 24ZM312 24C292 40 290 68 302 88C324 76 330 46 312 24Z' },
  ...apple('left', 72, 76),
  ...apple('right', 268, 74),
];

export const FLOWERS: readonly Layer[] = [
  { ink: 'M92 124C104 200 140 230 156 270M250 124C240 190 204 236 186 270M172 184V270', width: 9 },
  // They grow out of the vase's mouth, as the stems do, and lean out over its edge.
  { part: 'leaves', d: both('M142 264C122 202 74 176 22 196C36 236 112 218 126 264Z') },
  { ink: both('M50 206C80 204 106 216 122 238'), width: 5 },
  ...petals('daisy', 88, 92, 8, 42, 25, 17),
  { part: 'hearts', d: oval(88, 92, 24) },
  { part: 'tulip', d: 'M206 44L232 64L254 32L276 66L304 48C312 100 292 138 254 138C216 138 198 98 206 44Z' },
  ...petals('blossom', 172, 166, 5, 31, 28, 25),
  { part: 'hearts', d: oval(172, 166, 19) },
  { part: 'vase', d: 'M116 268C76 288 74 346 122 366H218C266 346 264 288 224 268Z' },
  { part: 'band', d: 'M87 304C140 320 200 320 253 304C257 316 256 328 252 338C200 352 140 352 88 338C84 328 83 316 87 304Z' },
  { ink: 'M100 324L120 312M124 332L144 318M150 334L170 320M176 334L196 318M202 332L222 314M228 328L244 316', width: 4.5 },
  { part: 'vase', d: slab(102, 254, 136, 24, 11) },
];

export const HEN: readonly Layer[] = [
  { part: 'comb', d: 'M96 78C84 52 106 40 116 56C118 34 144 34 144 56C158 44 176 58 162 82Z' },
  { part: 'tail', d: 'M204 176C198 116 226 82 258 90C248 102 250 110 256 114C278 106 296 122 294 142C278 138 270 144 270 154C284 158 288 172 280 184L236 214Z' },
  { part: 'body', d: 'M76 124C76 82 104 62 132 64C166 66 184 92 186 128C186 152 202 164 226 162C264 170 274 238 250 284C210 318 116 318 82 278C52 238 76 172 76 124Z' },
  { part: 'beak', d: 'M80 112C58 112 40 122 32 136C46 146 66 150 82 146Z' },
  { part: 'comb', d: 'M76 150C62 158 62 182 76 186C90 182 92 160 86 148Z' },
  { fill: OUTLINE, d: oval(116, 114, 11, 13) },
  { fill: '#ffffff', d: oval(119, 108, 3.6) },
  { part: 'wing', d: 'M130 206C162 188 210 192 224 208C230 216 222 224 216 226C220 236 210 246 202 246C194 264 160 268 142 256C122 244 116 220 130 206Z' },
  ...put(
    [
      { part: 'chick', d: 'M240 254C238 216 262 198 284 200C308 202 324 222 322 254C322 286 306 304 280 304C254 304 240 286 240 254Z' },
      { fill: OUTLINE, d: oval(266, 238, 7, 8.5) + oval(300, 238, 7, 8.5) },
      { part: 'beak', d: 'M274 250H292L283 264Z' },
    ],
    14,
    31,
    0.88,
  ),
  { part: 'nest', d: 'M36 282C64 296 232 300 300 280C312 330 280 362 232 362H104C56 362 26 332 36 282Z' },
  { ink: 'M66 306L104 324M96 344L138 322M150 306L188 330M196 348L232 320M240 304L272 324M254 346L282 328', width: 5 },
];

const envelope = (w: number): string => `M170 26C${170 - w * 1.32} 26 ${170 - w * 1.24} 140 ${170 - w * 0.5} 236H${170 + w * 0.5}C${170 + w * 1.24} 140 ${170 + w * 1.32} 26 170 26Z`;
export const BALLOON: readonly Layer[] = [
  { part: 'clouds', d: `${puffs(52, 268, 34, 14, 6, 0, 0.6)}${puffs(288, 312, 34, 14, 6, 0, 0.6)}` },
  { ink: 'M134 258L142 306M206 258L198 306' },
  { part: 'outer', d: envelope(122) },
  { part: 'inner', d: envelope(76) },
  { part: 'middle', d: envelope(32) },
  { part: 'collar', d: 'M106 232C150 242 190 242 234 232L226 262C190 270 150 270 114 262Z' },
  { part: 'basket', d: 'M128 306H212L206 348C204 358 198 362 188 362H152C142 362 136 358 134 348Z' },
  { part: 'collar', d: slab(120, 296, 100, 20, 9) },
  ...face(170, 334, 34, 6.5),
];

const GRAPES: Pt[] = [[206, 152], [238, 146], [270, 156], [222, 178], [254, 178], [284, 184], [206, 202], [236, 206], [268, 208]];
export const BASKET: readonly Layer[] = [
  { part: 'handle', d: 'M36 224C36 92 92 26 170 26C248 26 304 92 304 224H276C276 112 234 54 170 54C106 54 64 112 64 224Z' },
  { part: 'pear', d: 'M150 82C168 78 184 90 186 112C188 138 222 158 220 200C218 240 184 254 150 254C116 254 90 236 92 198C94 158 122 140 126 112C128 94 136 84 150 82Z' },
  { ink: 'M152 82C150 72 154 64 160 58' },
  { part: 'leaves', d: 'M160 74C170 56 192 50 212 58C202 78 180 86 160 74Z' },
  ...GRAPES.map(([x, y]): Layer => ({ part: 'grapes', d: oval(x, y, 19) })),
  { part: 'leaves', d: 'M230 134C220 112 236 100 250 108C260 96 278 102 276 118C288 124 284 140 270 140C256 146 240 146 230 134Z' },
  ...put([{ ink: 'M0 -18C-1 -30 3 -38 8 -44' }, { part: 'apple', d: APPLE }], 92, 196, 1.14),
  { part: 'basket', d: 'M44 236H296L272 344C268 356 260 360 248 360H92C80 360 72 356 68 344Z' },
  { ink: 'M52 270H288M60 302H280M66 332H272M110 240V270M170 240V270M230 240V270M84 270V302M140 270V302M200 270V302M256 270V302M112 302V332M170 302V332M228 302V332', width: 5 },
  { part: 'handle', d: slab(28, 214, 284, 30, 14) },
];

export const TEA: readonly Layer[] = put([
  { part: 'tray', d: 'M14 320H326C326 344 306 354 282 354H58C34 354 14 344 14 320Z' },
  { part: 'pot', d: 'M224 150C268 138 300 160 296 200C292 240 262 262 228 258L232 232C254 232 268 220 270 198C272 178 254 170 230 178Z' },
  { part: 'pot', d: 'M70 212C46 208 38 190 40 168L18 158C20 144 34 138 48 142C66 146 68 158 68 168C68 176 74 180 84 180Z' },
  { part: 'pot', d: 'M112 290H192L204 320H100Z' },
  { part: 'pot', d: 'M152 130C214 130 244 172 244 220C244 270 212 304 152 304C92 304 60 270 60 220C60 172 90 130 152 130Z' },
  { part: 'lid', d: 'M96 142C96 112 120 96 152 96C184 96 208 112 208 142C208 152 96 152 96 142Z' },
  { part: 'lid', d: oval(152, 82, 16) },
  ...petals('flower', 140, 216, 6, 24, 18, 14),
  { part: 'middle', d: oval(140, 216, 13) },
  { part: 'saucer', d: 'M184 298H322C318 314 300 321 284 321H224C206 321 188 314 184 298Z' },
  { part: 'glass', d: 'M216 194H292C296 222 278 232 278 246C278 264 296 272 290 298H218C212 272 230 264 230 246C230 232 212 222 216 194Z' },
  { part: 'tea', d: 'M218 214C242 222 266 222 291 214C288 228 278 236 278 246C278 264 296 272 290 298H218C212 272 230 264 230 246C230 236 220 228 218 214Z' },
], 0, -18);

export const CAT: readonly Layer[] = [
  { part: 'cat', d: 'M236 268C284 272 300 244 286 216C276 196 284 178 301 182C326 190 332 244 310 278C294 306 262 312 234 304Z' },
  { part: 'cat', d: 'M116 190C86 226 78 280 90 326H250C262 280 254 226 224 190Z' },
  { part: 'chest', d: 'M138 210C128 246 142 276 170 276C198 276 212 246 202 210Z' },
  { part: 'cat', d: 'M128 326C116 326 110 314 116 306C122 298 144 296 154 304C162 312 156 326 144 326ZM212 326C224 326 230 314 224 306C218 298 196 296 186 304C178 312 184 326 196 326Z' },
  { part: 'cat', d: 'M72 124L64 44C64 34 74 32 80 38L122 66C152 56 188 56 218 66L260 38C266 32 276 34 276 44L268 124C274 178 232 208 170 208C108 208 66 178 72 124Z' },
  { part: 'ears', d: both('M84 92L82 60L106 78Z') },
  { ink: 'M170 60V88M146 64L150 84M194 64L190 84' },
  { ink: both('M62 140L34 134M62 156L36 160'), width: 5 },
  { fill: OUTLINE, d: oval(124, 128, 13, 16) + oval(216, 128, 13, 16) },
  { fill: '#ffffff', d: oval(128, 121, 4.6) + oval(220, 121, 4.6) },
  { fill: OUTLINE, d: 'M158 150H182C184 156 176 164 170 164C164 164 156 156 158 150Z' },
  { ink: 'M170 162V168C166 180 150 180 146 170M170 168C174 180 190 180 194 170', width: 5 },
  { part: 'collar', d: 'M112 194C148 212 192 212 228 194L232 210C196 230 144 230 108 210Z' },
  { part: 'bell', d: oval(170, 228, 13) },
  { part: 'cushion', d: 'M36 324C100 316 240 316 304 324C322 332 322 360 304 366C240 374 100 374 36 366C18 360 18 332 36 324Z' },
  { part: 'rhombs', d: 'M50 345L70 331L90 345L70 359ZM117 345L137 331L157 345L137 359ZM183 345L203 331L223 345L203 359ZM250 345L270 331L290 345L270 359Z' },
];

const UPPER = 'M182 156C196 84 244 32 296 44C338 56 336 120 306 158C280 188 220 186 182 172Z';
const LOWER = 'M182 172C232 172 290 184 300 226C306 270 262 300 224 280C198 264 184 226 182 194Z';
export const BUTTERFLY: readonly Layer[] = put([
  { part: 'lower', d: both(LOWER) },
  { part: 'lower-spots', d: both(oval(248, 232, 25)) },
  { part: 'upper', d: both(UPPER) },
  { part: 'upper-spots', d: both(oval(268, 104, 34, 29, -28)) },
  { part: 'body', d: 'M154 150C154 134 186 134 186 150V244C186 268 178 280 170 284C162 280 154 268 154 244Z' },
  { ink: 'M156 206H184M156 232H184', width: 5 },
  { ink: both('M182 104C186 82 198 68 214 66') },
  { fill: OUTLINE, d: both(oval(216, 65, 8)) },
  { part: 'body', d: oval(170, 128, 32) },
  ...face(170, 124, 26, 6.5),
], 0, 26);

const rhomb = (x: number, y: number, w: number, h: number): string => `M${x} ${y - h}L${x + w} ${y}L${x} ${y + h}L${x - w} ${y}Z`;
/** A stepped rhomb, as kilims have them: steps of `w` by `h` from its points to its middle. */
const stepped = (x: number, y: number, w: number, h: number, steps: number): string => {
  const side = Array.from({ length: steps }, (_, i): Pt[] => [[i * w, -(steps - i) * h], [(i + 1) * w, -(steps - i) * h]]).flat();
  const right = [...side, ...side.map(([a, b]): Pt => [a, -b]).reverse()];
  return straight([...right, ...right.map(([a, b]): Pt => [-a, b]).reverse()].map(([a, b]): Pt => [x + a, y + b]));
};
export const KILIM: readonly Layer[] = [
  { ink: Array.from({ length: 13 }, (_, i) => `M${56 + i * 19} 40V22M${56 + i * 19} 340V358`).join('') },
  { part: 'border', d: 'M40 40H300V340H40Z' },
  { part: 'field', d: 'M74 74H266V306H74Z' },
  { part: 'stars', d: [57, 113.5, 170, 226.5, 283].flatMap((x) => [rhomb(x, 57, 10, 10), rhomb(x, 323, 10, 10)]).join('') + [123.5, 190, 256.500].flatMap((y) => [rhomb(57, y, 10, 10), rhomb(283, y, 10, 10)]).join('') },
  { part: 'corners', d: both('M74 74L128 74L74 142Z') + both('M74 306L128 306L74 238Z') },
  { part: 'big', d: stepped(170, 190, 19, 27, 4) },
  { part: 'middle', d: stepped(170, 190, 16, 21, 3) },
  { part: 'heart', d: rhomb(170, 190, 20, 26) },
];

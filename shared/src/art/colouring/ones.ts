/** The easy pictures: one friendly thing each, in a few large parts. */
import { BLUSH, OUTLINE, both, face, oval, petals, put, slab, type Layer } from './draw.js';

export const FROG: readonly Layer[] = put(
  [
    { part: 'pad', d: oval(170, 336, 146, 40) },
    { part: 'skin', d: both('M118 246C86 230 54 250 56 284C57 298 64 308 74 314C56 314 44 326 50 338C56 350 74 350 84 344C94 354 118 354 128 342L142 300Z') },
    { part: 'belly', d: 'M108 214C96 262 102 326 128 340C148 350 192 350 212 340C238 326 244 262 232 214Z' },
    { part: 'skin', d: both('M132 288C132 272 160 272 160 288L158 322C168 328 170 342 160 348C154 352 148 350 146 348C142 352 134 352 130 348C120 350 112 343 114 335C116 328 124 324 131 322Z') },
    { part: 'skin', d: 'M96 112C68 102 48 130 57 157C60 166 65 172 68 176C36 198 38 238 76 255C130 277 210 277 264 255C302 238 304 198 272 176C275 172 280 166 283 157C292 130 272 102 244 112C230 117 222 128 218 142C188 134 152 134 122 142C118 128 110 117 96 112Z' },
    { fill: BLUSH, d: both(oval(96, 212, 17, 11)) },
    { fill: OUTLINE, d: both(oval(90, 146, 15, 17)) },
    { fill: '#ffffff', d: oval(95, 139, 5) + oval(255, 139, 5) },
    { ink: 'M144 192C148 218 192 218 196 192' },
    ...petals('flower', 170, 116, 5, 17, 14, 12),
    { fill: '#ffcf3d', d: oval(170, 116, 9) },
  ],
  0,
  -26,
);

export const FISH: readonly Layer[] = [
  { part: 'fins', d: 'M96 136C96 84 142 58 186 68C222 78 240 112 232 152Z' },
  { ink: 'M136 108C142 98 148 92 156 88M168 114C174 104 180 98 190 94', width: 5 },
  { part: 'fins', d: 'M234 190C250 142 306 124 320 160C326 180 314 196 304 206C316 216 328 234 322 254C308 290 252 274 234 230Z' },
  { ink: 'M266 190L290 174M268 208H292M266 226L288 240', width: 5 },
  { part: 'body', d: oval(142, 210, 112, 98) },
  { part: 'side', d: 'M178 226C196 206 230 210 232 232C233 242 226 247 219 249C225 260 216 275 200 273C184 271 169 258 169 244C169 236 172 231 178 226Z' },
  ...face(108, 194, 78, 13),
  { part: 'bubbles', d: oval(46, 78, 20) + oval(82, 40, 13) },
];

export const DUCK: readonly Layer[] = [
  { ink: 'M160 58C158 44 166 34 176 34M172 58C176 48 184 42 192 44' },
  { part: 'body', d: 'M92 142C86 92 120 56 162 58C206 60 232 96 224 140C220 162 210 174 208 190C230 202 266 194 288 168C300 158 312 168 311 184C308 246 272 306 196 308C128 310 80 280 80 232C80 204 100 188 108 176C100 168 94 156 92 142Z' },
  { part: 'beak', d: 'M104 112C84 108 56 118 40 134C32 143 38 156 52 158C74 162 98 160 112 148Z' },
  { ink: 'M52 142C70 146 88 144 100 138', width: 5 },
  { fill: OUTLINE, d: oval(140, 112, 12, 14) },
  { fill: '#ffffff', d: oval(144, 106, 4) },
  { part: 'wing', d: 'M160 222C190 206 240 206 262 216C270 222 260 232 252 234C258 244 246 254 236 253C228 270 194 274 172 262C152 252 146 232 160 222Z' },
  { part: 'water', d: 'M18 290C38 270 60 270 80 286C100 302 122 302 142 286C162 270 182 270 202 286C222 302 244 302 264 286C282 270 304 270 322 290C324 326 304 346 274 346H66C36 346 16 326 18 290Z' },
  { ink: 'M70 322C82 314 92 314 102 322M196 322C208 314 218 314 228 322', width: 5 },
];

/** The part of the bee's round body between two lines across it. */
const band = (from: number, to: number): string => {
  const y = (x: number): number => 86 * Math.sqrt(1 - ((x - 170) / 118) ** 2);
  const [a, b] = [y(from), y(to)];
  return `M${from} ${(226 - a).toFixed(1)}A118 86 0 0 1 ${to} ${(226 - b).toFixed(1)}C${to + 14} ${(226 - b * 0.4).toFixed(1)} ${to + 14} ${(226 + b * 0.4).toFixed(1)} ${to} ${(226 + b).toFixed(1)}A118 86 0 0 1 ${from} ${(226 + a).toFixed(1)}C${from + 14} ${(226 + a * 0.4).toFixed(1)} ${from + 14} ${(226 - a * 0.4).toFixed(1)} ${from} ${(226 - a).toFixed(1)}Z`;
};
const BEE_ALONE: readonly Layer[] = [
  { part: 'wings', d: 'M168 152C130 130 104 82 128 54C158 28 204 76 200 146Z' },
  { part: 'wings', d: 'M196 150C192 92 236 40 274 58C304 82 268 138 220 160Z' },
  { ink: 'M282 226L306 228', width: 10 },
  { part: 'body', d: oval(170, 226, 118, 86) },
  { part: 'stripes', d: band(156, 192) + band(224, 254) },
  { ink: 'M92 162C82 146 70 138 56 138M120 148C116 130 108 116 94 110', width: 6 },
  { fill: OUTLINE, d: oval(54, 138, 8) + oval(92, 109, 8) },
  ...face(104, 214, 50, 11),
];

export const BEE: readonly Layer[] = [
  { ink: 'M270 336C268 352 268 364 270 392', width: 9 },
  ...petals('flower', 270, 322, 7, 28, 20, 15),
  { part: 'heart', d: oval(270, 322, 17) },
  ...put(BEE_ALONE, -4, -14),
];

export const MELON: readonly Layer[] = [
  { part: 'rind', d: 'M40 292C112 334 228 334 300 292L312 318C234 366 106 366 28 318Z' },
  { part: 'white', d: 'M50 270C118 308 222 308 290 270L300 292C228 334 112 334 40 292Z' },
  { part: 'flesh', d: 'M154 60C160 46 180 46 186 60L290 270C222 308 118 308 50 270Z' },
  { fill: OUTLINE, d: [[170, 100], [140, 160], [200, 160], [170, 142], [96, 258], [244, 258], [170, 276]].map(([x, y]) => oval(x!, y!, 5.5, 9)).join('') },
  ...face(170, 212, 72, 12),
];

export const ICE_CREAM: readonly Layer[] = [
  { ink: 'M172 50C172 34 182 24 198 22', width: 6 },
  { part: 'left', d: oval(134, 180, 48, 50) },
  { part: 'right', d: oval(206, 180, 48, 50) },
  { part: 'cherry', d: oval(170, 60, 19) },
  { part: 'top', d: 'M112 138C106 96 134 72 170 72C206 72 234 96 228 138C224 158 204 158 198 146C192 164 174 166 168 150C160 166 144 164 142 148C134 160 114 156 112 138Z' },
  { part: 'cone', d: 'M96 226L159 350C164 359 176 359 181 350L244 226Z' },
  { ink: 'M132 232L192 316M168 232L208 284M208 232L148 316M172 232L132 284', width: 5 },
  { part: 'cone', d: slab(80, 206, 180, 28, 13) },
  ...face(170, 112, 52, 10),
];

export const SNAIL: readonly Layer[] = [
  { ink: 'M84 112L74 66M122 110L136 66', width: 8 },
  { part: 'tips', d: oval(72, 54, 16) + oval(140, 54, 16) },
  { part: 'shell', d: oval(220, 180, 88) },
  { part: 'swirl', d: oval(212, 186, 52) },
  { ink: 'M212 186C218 178 230 184 228 196C224 212 200 212 194 196C188 176 204 158 222 160' },
  { part: 'body', d: 'M44 158C44 120 72 98 102 98C134 98 156 122 154 160C152 200 158 236 192 252C226 262 278 258 312 272C332 282 328 304 308 308C250 316 150 316 104 306C62 296 42 256 44 206Z' },
  ...face(98, 156, 52, 11),
];

export const POMEGRANATE: readonly Layer[] = [
  { part: 'crown', d: 'M134 122L116 58L148 80L170 44L192 80L224 58L206 122Z' },
  { part: 'fruit', d: 'M170 108C246 104 298 156 296 226C294 298 240 342 170 342C100 342 46 298 44 226C42 156 94 104 170 108Z' },
  { part: 'leaf', d: 'M196 104C214 62 262 44 316 58C304 106 252 130 196 104Z' },
  { ink: 'M214 98C242 90 268 80 288 70', width: 5 },
  ...face(170, 218, 92, 14),
];

export const CATERPILLAR: readonly Layer[] = [
  { part: 'leaf', d: 'M16 320C70 268 236 262 324 312C262 366 92 372 16 320Z' },
  { ink: 'M44 320C130 306 220 304 290 312', width: 5 },
  { part: 'fourth', d: oval(292, 206, 32) },
  { part: 'third', d: oval(254, 242, 40) },
  { part: 'second', d: oval(202, 260, 46) },
  { part: 'first', d: oval(148, 252, 50) },
  { ink: 'M76 108C70 84 60 72 46 68M126 106C130 82 142 68 158 66', width: 7 },
  { fill: OUTLINE, d: oval(44, 67, 10) + oval(160, 65, 10) },
  { part: 'head', d: oval(100, 172, 72) },
  ...face(94, 168, 58, 12),
];

export const CAKE: readonly Layer[] = [
  { part: 'plate', d: 'M26 306H314C312 334 284 346 258 346H82C56 346 28 334 26 306Z' },
  { part: 'cake', d: 'M64 190H276V288C276 300 268 306 256 306H84C72 306 64 300 64 288Z' },
  { part: 'candle', d: slab(158, 82, 24, 84, 8) },
  { ink: 'M160 118L180 106M160 140L180 128', width: 5 },
  { part: 'flame', d: 'M170 26C188 44 192 56 186 68C180 80 160 80 154 68C148 56 154 44 170 26Z' },
  { part: 'icing', d: 'M52 184C50 154 100 144 170 144C240 144 290 154 288 184V198C288 218 262 218 262 200C262 190 246 190 246 202C246 226 216 226 216 204C216 192 200 192 200 204C200 220 172 220 172 204C172 192 156 192 156 204C156 230 124 230 124 204C124 192 106 192 106 202C106 220 78 220 78 202C78 194 52 210 52 192Z' },
  ...face(170, 252, 72, 12),
];

/** A piece of the ball between two seams, from its cap to the edge: the angles are the edge's, clockwise from the right. */
const CAP = [138, 112] as const;
const seam = (deg: number): { x: number; y: number; cx: number; cy: number } => {
  const a = (deg * Math.PI) / 180;
  const [x, y] = [170 + Math.cos(a) * 132, 196 + Math.sin(a) * 132];
  const [dx, dy] = [x - CAP[0], y - CAP[1]];
  // Bent outwards on either side of the cap, as lines over a round thing are.
  const bend = Math.sin(((deg - 60) * Math.PI) / 180) * 0.24;
  return { x, y, cx: CAP[0] + dx / 2 - dy * bend, cy: CAP[1] + dy / 2 + dx * bend };
};
const gore = (from: number, to: number): string => {
  const [a, b] = [seam(from), seam(to)];
  const p = (v: number): string => v.toFixed(1);
  return `M${CAP[0]} ${CAP[1]}Q${p(a.cx)} ${p(a.cy)} ${p(a.x)} ${p(a.y)}A132 132 0 0 1 ${p(b.x)} ${p(b.y)}Q${p(b.cx)} ${p(b.cy)} ${CAP[0]} ${CAP[1]}Z`;
};
export const BALL: readonly Layer[] = [
  { part: 'one', d: gore(-70, -8) },
  { part: 'two', d: gore(-8, 42) },
  { part: 'three', d: gore(42, 88) },
  { part: 'one', d: gore(88, 140) },
  { part: 'two', d: gore(140, 212) },
  { part: 'three', d: gore(212, 290) },
  { part: 'cap', d: oval(CAP[0], CAP[1], 24, 19, -24) },
];

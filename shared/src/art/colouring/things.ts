/** Things about the house and in the sky. */
import { BLUSH, OUTLINE, arch, asleep, both, face, flipped, oval, petals, puffs, put, slab, star, type Layer } from './draw.js';

export const CACTUS: readonly Layer[] = put(
  [
    { part: 'plant', d: 'M112 272V222H94C66 222 50 204 50 176V152C50 130 84 130 84 152V170C84 182 92 188 102 188H112V136C112 84 138 52 171 52C204 52 230 84 230 136V196H240C252 196 258 188 258 176V146C258 124 292 124 292 146V180C292 210 276 230 248 230H230V272Z' },
    { ink: 'M136 104L145 112M206 104L197 112M136 236L145 228M206 236L197 228M67 164V176M275 158V170', width: 5 },
    ...petals('flower', 171, 42, 5, 20, 18, 15),
    { fill: '#ffcf3d', d: oval(171, 42, 11) },
    { part: 'pot', d: 'M92 282H250L236 346C234 354 228 358 220 358H122C114 358 108 354 106 346Z' },
    { part: 'band', d: 'M98 304L112 322L126 304L140 322L154 304L168 322L182 304L196 322L210 304L224 322L244 304L238 332L224 346L210 330L196 346L182 330L168 346L154 330L140 346L126 330L112 346L104 332Z' },
    { part: 'pot', d: slab(76, 254, 190, 34, 13) },
    ...face(171, 162, 66, 13),
  ],
  10,
  18,
  0.94,
);

export const PENCIL: readonly Layer[] = [
  { part: 'stars', d: star(48, 104, 32) + star(296, 156, 28) + star(52, 262, 24) },
  { part: 'wood', d: 'M108 138L160 40H180L232 138V160H108Z' },
  { part: 'lead', d: 'M145 70L166 28C168 24 172 24 174 28L195 70C186 78 178 66 170 74C162 66 154 78 145 70Z' },
  { part: 'body', d: 'M108 140C120 124 138 124 148 138C158 124 182 124 192 138C202 124 220 124 232 140V300H108Z' },
  { ink: 'M148 140V160M192 140V160M148 272V296M192 272V296', width: 5 },
  { part: 'rubber', d: 'M112 318H228V338C228 354 216 364 202 364H138C124 364 112 354 112 338Z' },
  { part: 'band', d: slab(100, 292, 140, 32, 10) },
  { ink: 'M124 300V316M147 300V316M170 300V316M193 300V316M216 300V316', width: 4.5 },
  ...face(170, 206, 62, 12),
];

export const GIFT: readonly Layer[] = [
  { part: 'box', d: 'M54 168H286V332C286 346 278 354 264 354H76C62 354 54 346 54 332Z' },
  { part: 'dots', d: oval(86, 212, 15) + oval(254, 212, 15) + oval(88, 316, 15) + oval(252, 316, 15) + oval(170, 322, 15) },
  { part: 'lid', d: slab(36, 122, 268, 58, 14) },
  { part: 'ribbon', d: slab(146, 122, 48, 58, 3) },
  { part: 'ribbon', d: both('M168 118C132 128 76 120 64 86C56 56 88 32 118 48C146 62 162 90 168 118Z') },
  { ink: both('M148 104C130 98 112 88 100 76'), width: 5 },
  { part: 'ribbon', d: slab(146, 88, 48, 42, 15) },
  ...face(170, 244, 80, 14),
];

/** No star beside it: a crescent with a star is a flag. The cap's brim ends where the moon does, on both sides. */
export const MOON: readonly Layer[] = [
  { part: 'moon', d: 'M197 74A140 140 0 1 0 288 261A104 104 0 0 1 197 74Z' },
  { fill: BLUSH, d: oval(48, 236, 15, 10) + oval(130, 242, 15, 10) },
  ...asleep(88, 212, 72, 15),
  { ink: 'M76 238C80 253 100 253 104 238', width: 6.5 },
  { part: 'cap', d: 'M48 128C64 78 112 44 168 42C234 40 290 82 298 152C276 120 248 104 220 106C196 108 178 114 160 126Z' },
  { part: 'brim', d: oval(299, 166, 21) },
  { part: 'brim', d: 'M44 118C76 104 112 96 148 94C176 94 178 128 152 132C118 134 88 142 56 154C28 164 16 130 44 118Z' },
  { part: 'cloud', d: puffs(206, 328, 78, 24, 9, 10) },
];

export const SUNFLOWER: readonly Layer[] = [
  { part: 'stem', d: 'M160 190H180V356H160Z' },
  { part: 'leaves', d: both('M166 326C140 270 84 256 42 280C62 330 118 350 166 326Z') },
  { ink: both('M78 292C104 296 128 306 146 320'), width: 5 },
  { part: 'grass', d: 'M-10 392V354C20 340 44 354 66 350C100 340 140 344 170 348C200 344 240 340 274 350C296 354 320 340 350 354V392Z' },
  ...petals('petals', 170, 148, 13, 84, 40, 21),
  { part: 'heart', d: oval(170, 148, 68) },
  ...face(170, 142, 62, 13),
  { ink: 'M292 34C290 26 284 22 278 22M298 34C300 26 306 22 312 22', width: 4.5 },
  { part: 'butterfly', d: both(oval(278, 76, 12, 14, 24), 295) },
  { part: 'butterfly', d: both(oval(274, 48, 19, 16, 32), 295) },
  { fill: OUTLINE, d: oval(295, 60, 5.5, 27) },
];

/** Its bands end inside the clouds, which are wide enough to hide all six ends. */
export const RAINBOW: readonly Layer[] = [
  { part: 'one', d: arch(170, 238, 140, 121) },
  { part: 'two', d: arch(170, 238, 121, 102) },
  { part: 'three', d: arch(170, 238, 102, 83) },
  { part: 'four', d: arch(170, 238, 83, 64) },
  { part: 'five', d: arch(170, 238, 64, 45) },
  { part: 'six', d: arch(170, 238, 45, 26) },
  { part: 'clouds', d: puffs(84, 256, 66, 46, 8, 22) },
  { part: 'clouds', d: puffs(256, 256, 66, 46, 8, 22) },
  ...face(84, 252, 56, 12),
  ...face(256, 252, 56, 12),
];

export const FISHBOWL: readonly Layer[] = [
  { part: 'glass', d: 'M94 70H246C244 90 252 100 266 110C308 146 322 200 306 256C294 306 262 346 240 352H100C78 346 46 306 34 256C18 200 32 146 74 110C88 100 96 90 94 70Z' },
  { part: 'water', d: 'M34 166C68 150 96 178 134 164C172 150 200 178 238 164C264 154 288 160 306 166C316 196 316 224 306 256C294 306 262 346 240 352H100C78 346 46 306 34 256C24 224 24 196 34 166Z' },
  { part: 'plant', d: 'M238 330C222 304 256 288 238 262C222 238 248 222 252 200C270 224 256 240 268 262C282 288 254 306 266 330Z' },
  { part: 'stones', d: 'M60 312C70 294 92 294 100 308C110 290 138 288 148 306C160 292 186 292 194 308C204 292 228 294 236 308C248 296 270 298 280 312C266 334 252 348 240 352H100C88 348 74 334 60 312Z' },
  { part: 'fins', d: 'M196 232C214 200 246 196 250 214C252 226 244 234 238 238C246 244 252 254 246 264C236 276 210 264 196 246Z' },
  { part: 'fins', d: 'M112 200C116 176 150 170 170 184L174 206Z' },
  { part: 'fish', d: oval(140, 236, 66, 46) },
  { part: 'fins', d: 'M160 250C172 238 192 242 192 254C192 266 174 272 162 264Z' },
  ...face(122, 230, 38, 9),
  { ink: `${oval(62, 206, 9)}${oval(76, 186, 6)}`, width: 5 },
  { part: 'rim', d: slab(78, 48, 184, 28, 13) },
];

const HAT: readonly Layer[] = [
  { part: 'hat', d: 'M22 196C22 128 46 100 80 100C114 100 138 128 138 196Z' },
  { ink: 'M30 168L48 150L66 168L82 150L98 168L116 150L132 168', width: 5.5 },
  { part: 'cuffs', d: slab(12, 184, 136, 36, 15) },
  { part: 'pompom', d: puffs(80, 92, 20, 20, 7, 0, 0.6) },
];
const MITTEN = 'M28 16H92V90C92 128 28 128 28 90V78C10 86 -8 72 -2 54C4 40 18 38 28 44Z';
const SOCK: readonly Layer[] = [
  { part: 'sock', d: 'M0 0H60V76C60 90 68 96 86 104C110 114 108 150 78 152H38C14 152 0 136 0 118Z' },
  { part: 'heel', d: 'M0 80C24 80 40 104 36 152C14 152 0 136 0 118Z' },
  { part: 'heel', d: 'M68 152C58 134 64 114 84 103C110 114 108 150 78 152Z' },
  { part: 'rhombs', d: 'M30 20L46 42L30 64L14 42Z' },
  { part: 'cuffs', d: slab(-10, -16, 80, 30, 12) },
];
export const WASHING: readonly Layer[] = [
  { ink: 'M-10 34C90 56 250 56 350 30', width: 6 },
  { ink: 'M-10 200C90 222 250 222 350 196', width: 6 },
  ...put(HAT, 2, -30, 0.86),
  ...put([{ part: 'mitten', d: flipped(MITTEN, 58) }, { part: 'cuffs', d: slab(14, -2, 84, 32, 12) }], 160, 52, 0.72),
  ...put([{ part: 'mitten', d: MITTEN }, { part: 'cuffs', d: slab(18, -2, 84, 32, 12) }], 250, 50, 0.72),
  ...put(SOCK, 58, 218, 0.94),
  ...put(SOCK, 202, 218, 0.94),
];

export const TRACTOR: readonly Layer[] = [
  { part: 'field', d: 'M-10 392V336C60 326 280 326 350 336V392Z' },
  { ink: 'M20 366H70M130 362H190M250 366H306', width: 5.5 },
  { part: 'smoke', d: puffs(74, 60, 26, 16, 7, 0) },
  { part: 'pipe', d: slab(64, 96, 22, 70, 6) },
  { part: 'window', d: 'M160 194V92H270L286 194Z' },
  { part: 'body', d: 'M36 176C36 162 46 154 60 154H160V186H288C304 186 312 196 312 210V262H36Z' },
  { part: 'roof', d: slab(140, 66, 156, 32, 13) },
  { part: 'tyres', d: oval(236, 268, 74) + oval(82, 302, 44) },
  { part: 'hubs', d: oval(236, 268, 36) + oval(82, 302, 20) },
  { ink: 'M236 194V210M236 326V342M162 268H178M294 268H310M184 216L195 227M277 309L288 320M288 216L277 227M195 309L184 320', width: 6 },
  ...face(94, 200, 56, 11),
];

/**
 * The drawing tools as they stand in a jar: a pen, a pencil, a crayon, a marker, a brush, a watercolour brush, a bucket of
 * paint and an eraser, flat and painted, each with its tip in the colour it draws. They go on below the picture's foot, so
 * one that is picked up can stand higher.
 */
import type { DrawTool } from '../letter-paper.js';
import { mix } from './svg.js';

export type ToolPicture = DrawTool | 'bucket' | 'eraser';
/** A tool's picture is this wide and tall, its tip at the top. */
export const TOOL_PICTURE = { width: 44, height: 110 } as const;

const DARK = '#2c2430';
const flat = (d: string, fill: string): string => `<path d="${d}" fill="${fill}"/>`;
/** A colour's own edge, so white paint shows on a pale tray. */
const edged = (d: string, fill: string): string => `<path d="${d}" fill="${fill}" stroke="${mix(fill, DARK, 0.22)}" stroke-width="1" stroke-linejoin="round"/>`;

const TOOLS: Readonly<Record<ToolPicture, (ink: string) => string>> = {
  pen: (ink) =>
    edged('M20.6 14.5 Q22 9.6 23.4 14.5 L24.4 22 H19.6 Z', ink) +
    flat('M18.6 21 H25.4 L28.6 37 H15.4 Z', '#c3c9cd') +
    flat('M22.6 21 H25.4 L28.6 37 H23.6 Z', '#a3abb1') +
    flat('M14.4 36 H29.6 L30.6 42 V110 H13.4 V42 Z', '#33485c') +
    flat('M24.6 36 H29.6 L30.6 42 V110 H25.2 V42 Z', '#26384a') +
    flat('M13.4 52 H30.6 V60 H13.4 Z', ink) +
    flat('M16.4 64 H18.6 V110 H16.4 Z', '#536b81'),
  pencil: (ink) =>
    flat('M22 8 L29.8 36 H14.2 Z', '#ecd0a4') +
    flat('M22 8 L29.8 36 H24 Z', '#d9b482') +
    edged('M22 7.4 L25 18.4 Q22 20.4 19 18.4 Z', ink) +
    flat('M13.4 36 Q15.6 31.6 17.8 36 Q22 30.6 26.2 36 Q28.4 31.6 30.6 36 V110 H13.4 Z', '#4e9a63') +
    flat('M13.4 36 Q15.6 31.6 17.8 36 V110 H13.4 Z', '#6cb27c') +
    flat('M26.2 36 Q28.4 31.6 30.6 36 V110 H26.2 Z', '#377a4b'),
  crayon: (ink) =>
    edged('M18.4 12.6 Q22 9.6 25.6 12.6 L28.4 30 H15.6 Z', ink) +
    flat('M22.8 11.2 Q24.6 11.4 25.6 12.6 L28.4 30 H24.2 Z', mix(ink, DARK, 0.14)) +
    edged('M13.2 29 H30.8 V36 H13.2 Z', ink) +
    edged('M12 35 H32 V112 H12 Z', mix(ink, '#ffffff', 0.2)) +
    flat('M26.4 35 H32 V110 H26.4 Z', mix(ink, DARK, 0.1)) +
    flat('M12 42 H32 V45 H12 Z M12 48 H32 V50.4 H12 Z', mix(ink, DARK, 0.62)) +
    flat('M15.4 56 H18 V110 H15.4 Z', mix(ink, '#ffffff', 0.42)),
  marker: (ink) =>
    edged('M16.8 17.4 L26 9.4 Q27.4 8.8 27.4 10.6 V26 H16.8 Z', ink) +
    flat('M14 25 H30 L31 34 H13 Z', '#5b5560') +
    flat('M24.4 25 H30 L31 34 H25 Z', '#454049') +
    edged('M10.8 33 H33.2 V112 H10.8 Z', '#f3efe6') +
    flat('M26.8 33 H33.2 V110 H26.8 Z', '#ddd6c8') +
    flat('M10.8 46 H33.2 V72 H10.8 Z', ink) +
    flat('M26.8 46 H33.2 V72 H26.8 Z', mix(ink, DARK, 0.16)),
  brush: (ink) =>
    edged('M22.4 5.4 Q25 13.4 30 20 Q33.4 26.6 29.4 35.4 H14.6 Q10.6 26.6 14.4 20 Q20 13.6 22.4 5.4 Z', ink) +
    flat('M22.4 5.4 Q25 13.4 30 20 Q33.4 26.6 29.4 35.4 H24.6 Q28.6 21 22.4 5.4 Z', mix(ink, DARK, 0.15)) +
    flat('M17.4 23.6 Q18.6 20 20.8 17.4 Q18.8 25 19.4 33 H17.6 Q16.4 28 17.4 23.6 Z', mix(ink, '#ffffff', 0.26)) +
    flat('M13.8 34.6 H30.2 L28.8 55 H15.2 Z', '#c3c9cd') +
    flat('M24.8 34.6 H30.2 L28.8 55 H24.4 Z', '#a3abb1') +
    flat('M14 39.4 H30 L29.8 41.6 H14.2 Z M14.8 48.6 H29.2 L29.1 50.6 H14.9 Z', '#8b949b') +
    flat('M15.6 54.6 H28.4 Q30.6 76 27.4 110 H16.6 Q13.4 76 15.6 54.6 Z', '#a5512f') +
    flat('M24.4 54.6 H28.4 Q30.6 76 27.4 110 H23.6 Q26 80 24.4 54.6 Z', '#863d21'),
  watercolour: (ink) =>
    edged('M21.6 4 Q24.2 14 27.4 21 Q30.4 30 26.4 40.4 H17.6 Q13.6 30 16.6 21 Q19.4 14 21.6 4 Z', mix(ink, '#ffffff', 0.34)) +
    flat('M21.6 4 Q24.2 14 27.4 21 Q28.4 24.4 28.2 28 Q22 32 15.8 27 Q15.6 24 16.6 21 Q19.4 14 21.6 4 Z', ink) +
    flat('M16.8 39.6 H27.2 L26.2 57 H17.8 Z', '#d9bd7c') +
    flat('M23.8 39.6 H27.2 L26.2 57 H23.4 Z', '#bd9d58') +
    flat('M18 56.6 H26 Q28.4 80 25 110 H19 Q15.6 80 18 56.6 Z', '#3d8f95') +
    flat('M23.6 56.6 H26 Q28.4 80 25 110 H22.6 Q25.2 82 23.6 56.6 Z', '#2c7378') +
    edged('M34.6 25.6 Q38.8 31.6 34.6 34.4 Q30.4 31.6 34.6 25.6 Z', mix(ink, '#ffffff', 0.34)),
  bucket: (ink) =>
    `<path d="M7 36 C7 8 37 8 37 36" fill="none" stroke="#8b949b" stroke-width="2.4" stroke-linecap="round"/>` +
    flat('M4 38 H40 L36.6 110 H7.4 Z', '#b9c1c6') +
    flat('M30 38 H40 L36.6 110 H28.8 Z', '#9aa4ab') +
    `<ellipse cx="22" cy="38" rx="18" ry="6.4" fill="#d5dade"/>` +
    `<ellipse cx="22" cy="38.8" rx="15.4" ry="4.7" fill="${ink}" stroke="${mix(ink, DARK, 0.22)}" stroke-width="1"/>` +
    edged('M9 41.6 Q14 45 21 45 V56 Q21 59.6 18.4 59.6 Q15.8 59.6 15.8 56 V52 Q15.8 49.6 13.8 49.6 Q12 49.6 12 52.4 V67 Q12 70 9.8 70 Q7.4 70 7.2 66.6 L6.2 41.4 Z', ink) +
    flat('M7 78 H37.9 L37.6 84 H7.3 Z', '#8b949b'),
  eraser: () =>
    flat('M11 24 Q11 17.6 17 17.6 H27 Q33 17.6 33 24 V46 H11 Z', '#ee9aa0') +
    flat('M26.6 17.6 H27 Q33 17.6 33 24 V46 H26.6 Z', '#d97d84') +
    flat('M14.4 24.4 Q14.4 21 17.4 21 H19 V46 H14.4 Z', '#f6b8bc') +
    flat('M9 44 H35 V110 H9 Z', '#4f86b8') +
    flat('M27.6 44 H35 V110 H27.6 Z', '#3b6d9b') +
    flat('M9 54 H35 V60 H9 Z M9 66 H35 V69 H9 Z', '#f3efe6'),
};

/** A tool with its tip in `ink` (`#rrggbb`), as SVG. */
export function drawToolSvg(tool: ToolPicture, ink: string): string {
  const { width, height } = TOOL_PICTURE;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">${TOOLS[tool](ink)}</svg>`;
}

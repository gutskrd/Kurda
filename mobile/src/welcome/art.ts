/** The welcome's pictures: the gift paintings and Hevalo's head as SVG from shared, and two photographs of the owner's own. */
import type { ImageSourcePropType } from 'react-native';
import { characterSvg, giftArtSvg, type CharacterId, type GiftArtId } from '@kurda/shared';
import CHILDREN from '../../assets/welcome/for-children.jpg';
import MYSELF from '../../assets/welcome/for-myself.jpg';

/** A picture in a bubble: a gift painting, one of the characters' heads, or one of the two photographs. */
export type Picture = `gift:${GiftArtId}` | `head:${CharacterId}` | 'photo:children' | 'photo:myself';

/** Each picture on a round plate of its own colour, under it where the painting leaves room. */
const PLATE: Partial<Record<Picture, string>> = {
  'gift:cay': '#f3dfc0',
  'gift:semawer': '#cfe0ea',
  'gift:mal': '#bcd8ec',
  'gift:kevok': '#f5d8cf',
  'gift:saz': '#eadcc4',
  'gift:def': '#d8c6e6',
  'gift:lale': '#f5e6c4',
  'gift:pet': '#2a2140',
  'gift:sev-mexek': '#f0e0c2',
  'gift:pisik': '#f2d4b6',
  'gift:kew': '#d6e5c6',
  'gift:roj': '#b9ddf2',
  'gift:gul': '#f6e0da',
  'gift:qehwe': '#e5d0b8',
  'gift:keleh': '#c6def0',
  'gift:nergiz': '#dbe6f2',
  'gift:hesp': '#e8dfc5',
  'gift:sev': '#f3e4d0',
  'gift:gemi': '#c9e6e1',
  'gift:sahmaran': '#f2d8d2',
  'gift:kawa': '#f6d3b8',
  'head:hevalo': '#cfe3c4',
  'photo:children': '#f5efe3',
  'photo:myself': '#f5eee4',
};
const PLAIN_PLATE = '#e9dcc8';

/** The round paintings fill their plate, cropped to their own circle: its centre and radius in the painting's 120 units, and the ground round it. */
const DISC: Partial<Record<Picture, readonly [number, number, number, string]>> = {
  'gift:ask': [60, 56, 45.5, '#e3eadb'],
  'gift:heyv': [60, 59, 49, '#232a5c'],
  'gift:sterk': [60, 60, 49, '#232a5c'],
};

/** Where a picture sits on its plate, as shares of the plate: left, top, width and height. */
export interface Placed {
  plate: string;
  box: readonly [number, number, number, number];
}

export function placeOf(picture: Picture): Placed {
  const disc = DISC[picture];
  if (disc) {
    const [cx, cy, r, ground] = disc;
    const k = 120 / (2 * r);
    return { plate: ground, box: [-(cx - r) / (2 * r), -(cy - r) / (2 * r), k, k] };
  }
  const plate = PLATE[picture] ?? PLAIN_PLATE;
  if (picture.startsWith('photo:')) return { plate, box: [0, 0, 1, 1] };
  if (picture.startsWith('head:')) return { plate, box: [0.08, 0.1, 0.84, 0.94] };
  return { plate, box: [0.11, 0.11, 0.78, 0.78] };
}

const PHOTOS: Record<'children' | 'myself', ImageSourcePropType> = { children: CHILDREN, myself: MYSELF };

/** A picture's drawing: SVG markup for a painting or a head, an image for a photograph. Built once each and kept. */
export type Drawn = { svg: string } | { image: ImageSourcePropType };
const drawn = new Map<Picture, Drawn>();

/**
 * `scope` gives the drawing ids of its own, for a picture drawn in several places at once: on a page the ids are
 * shared, and a copy hidden elsewhere would take the others' shading with it. Scoped drawings are not kept.
 */
export function drawingOf(picture: Picture, scope = ''): Drawn {
  const kept = scope ? undefined : drawn.get(picture);
  if (kept) return kept;
  const [kind, id] = picture.split(':') as [string, string];
  const prefix = `wb${scope}${id.replace('-', '')}`;
  const made: Drawn =
    kind === 'photo'
      ? { image: PHOTOS[id as 'children' | 'myself'] }
      : kind === 'head'
        ? { svg: characterSvg(id as CharacterId, { crop: 'head', idPrefix: prefix, title: '' }) }
        : { svg: giftArtSvg({ id: id as GiftArtId, size: 240, idPrefix: prefix, title: '' }) };
  if (!scope) drawn.set(picture, made);
  return made;
}

/** A scope for drawingOf from a React id, kept to the letters and digits an SVG id may hold. */
export function scopeOf(reactId: string): string {
  return reactId.replace(/[^A-Za-z0-9]/g, '');
}

/** The pictures that fly out of the welcome's middle, in turn. */
export const FIELD_PICTURES: readonly Picture[] = [
  'gift:mal',
  'gift:kevok',
  'gift:cay',
  'gift:gemi',
  'gift:kawa',
  'gift:lale',
  'gift:semawer',
  'gift:saz',
  'gift:pet',
  'gift:sterk',
  'gift:kew',
  'gift:pisik',
  'gift:gul',
  'gift:sahmaran',
  'gift:sev-mexek',
  'gift:qehwe',
  'gift:keleh',
  'gift:nergiz',
  'gift:hesp',
  'gift:def',
];

/** The ring that gathers round the oak at the end. */
export const RING_PICTURES: readonly Picture[] = [
  'gift:cay',
  'gift:gemi',
  'gift:kevok',
  'gift:mal',
  'gift:lale',
  'gift:sahmaran',
  'gift:semawer',
  'gift:kawa',
  'gift:saz',
  'gift:pet',
  'gift:sev-mexek',
  'gift:gul',
];

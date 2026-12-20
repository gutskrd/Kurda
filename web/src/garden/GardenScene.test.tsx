import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { GARDEN_MIDDLE } from '@kurda/shared';
import { GardenScene, type SceneThing } from './GardenScene';

/* Which thing a click on the web garden's signs answers for, where two neighbours' signs come close; and its styles' animations. */

/** The stylesheet, read from disk beside this file, since an imported stylesheet arrives empty in tests. */
interface FileSystem {
  readFileSync(file: URL, encoding: 'utf8'): string;
}
const fileSystem = 'node:fs';
const { readFileSync } = (await import(/* @vite-ignore */ fileSystem)) as FileSystem;
// Held apart from the URL, which would otherwise be rewritten as a served file's.
const here = import.meta.url;
const gardenCss = readFileSync(new URL('./garden.css', here), 'utf8');

const CABBAGE: SceneThing = { id: 'cab', kind: 'cabbage', u: GARDEN_MIDDLE - 1, v: GARDEN_MIDDLE, stage: 2, ready: true, level: 1, pays: 2 };
const OAK: SceneThing = { id: 'oak', kind: 'beru', u: GARDEN_MIDDLE, v: GARDEN_MIDDLE, stage: 2, ready: true, level: 1, pays: 3 };

/** Places a sign's disc on the page, `x` and `y` its middle, 30 wide as drawn for a finger. */
const at = (el: Element, x: number, y: number): void => {
  vi.spyOn(el, 'getBoundingClientRect').mockReturnValue({ left: x - 15, top: y - 15, width: 30, height: 30, right: x + 15, bottom: y + 15, x: x - 15, y: y - 15, toJSON: () => ({}) });
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('signs on the web garden', () => {
  it('gives a click on a sign that shows to its own thing, even where the sign in front reaches over it', () => {
    const onThing = vi.fn();
    const { container } = render(<GardenScene level={1} things={[CABBAGE, OAK]} label="garden" onThing={onThing} thingLabel={(t) => t.kind} />);
    const cabbage = container.querySelector('.garden-ready[data-thing="cab"]')!;
    const oak = container.querySelector('.garden-ready[data-thing="oak"]')!;
    at(cabbage, 100, 100);
    at(oak, 124, 100);
    // On the cabbage's disc, inside the oak's reach: the oak's sign is what the browser finds there.
    fireEvent.click(oak, { detail: 1, clientX: 96, clientY: 100 });
    expect(onThing).toHaveBeenLastCalledWith('cab');
    // Where the two discs overlap, the one drawn in front answers.
    fireEvent.click(oak, { detail: 1, clientX: 112, clientY: 100 });
    expect(onThing).toHaveBeenLastCalledWith('oak');
    // A key press on a thing's button keeps to that thing.
    fireEvent.click(oak.closest('button')!, { detail: 0 });
    expect(onThing).toHaveBeenLastCalledWith('oak');
  });
});

describe('the garden’s animations', () => {
  it('gives every animation its own name, as a later one of the same name replaces the first everywhere', () => {
    const names = [...gardenCss.matchAll(/@keyframes\s+([\w-]+)/g)].map((m) => m[1]);
    expect(names.length).toBeGreaterThan(10);
    expect(names.filter((name, i) => names.indexOf(name) !== i)).toEqual([]);
  });
});

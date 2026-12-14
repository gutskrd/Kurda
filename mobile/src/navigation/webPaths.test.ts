import { describe, expect, it } from 'vitest';
import { getPathFromState, getStateFromPath } from '@react-navigation/core';
import { WEB_PATH_LINKS } from './webPaths';

/** The screen and params an address opens, through this part of the app's linking. */
function opens(path: string): { name: string; params?: object } | undefined {
  const route = getStateFromPath(path, { screens: WEB_PATH_LINKS })?.routes.at(-1);
  return route ? { name: route.name, ...(route.params ? { params: route.params } : {}) } : undefined;
}

describe('the website’s addresses', () => {
  it('opens search, a lesson and the words where the website has them', () => {
    expect(opens('app/search?q=dar')).toEqual({ name: 'Search', params: { q: 'dar' } });
    expect(opens('app/learn/lesson/l1')).toEqual({ name: 'Lesson', params: { lessonId: 'l1' } });
    expect(opens('app/learn/words')).toEqual({ name: 'Words' });
    expect(opens('app/learn/words/months?script=ckb')).toEqual({ name: 'WordSet', params: { set: 'months', script: 'ckb' } });
  });

  it('opens practice’s hub, the profile menu’s places and the dictionary where the website has them', () => {
    expect(opens('app/learn/practice')).toEqual({ name: 'PracticeHub' });
    expect(opens('app/shop')).toEqual({ name: 'Shop' });
    expect(opens('app/settings')).toEqual({ name: 'Settings' });
    expect(opens('app/badges')).toEqual({ name: 'Badges' });
    expect(opens('app/friends')).toEqual({ name: 'Friends' });
    expect(opens('app/together')).toEqual({ name: 'Together' });
    expect(opens('app/saved')).toEqual({ name: 'Saved' });
    expect(opens('app/garden')).toEqual({ name: 'Garden' });
    expect(opens('app/tree')).toEqual({ name: 'Garden' });
    expect(opens('app/events')).toEqual({ name: 'EventQuests' });
    expect(opens('app/dictionary')).toEqual({ name: 'Dictionary' });
  });

  it('opens the solo games and a story game where the website has them', () => {
    expect(opens('app/games/peyvok')).toEqual({ name: 'Wordle' });
    expect(opens('app/games/rhyme')).toEqual({ name: 'Rhyme' });
    expect(opens('app/games/race')).toEqual({ name: 'Race' });
    expect(opens('app/games/memory-thief')).toEqual({ name: 'MemoryThief' });
    expect(opens('app/games/detective')).toEqual({ name: 'Detective' });
    expect(opens('app/games/stories/play/g7')).toEqual({ name: 'StoryGame', params: { id: 'g7' } });
    // Beside a story's own address, as the app's linking has it, a game is still a game.
    const beside = getStateFromPath('app/games/stories/play/g7', { screens: { ...WEB_PATH_LINKS, StoryReader: 'app/games/stories/:slug' } });
    expect(beside?.routes.at(-1)).toMatchObject({ name: 'StoryGame', params: { id: 'g7' } });
  });

  it('opens a riddle at its own address and at its answer’s, so a link never shows the answer unasked', () => {
    expect(opens('app/learn/riddles/kmr-pira')).toEqual({ name: 'Riddle', params: { slug: 'kmr-pira' } });
    expect(opens('app/learn/riddles/kmr-pira/answer')).toEqual({ name: 'Riddle', params: { slug: 'kmr-pira' } });
  });

  it('still opens the phone’s older addresses', () => {
    expect(opens('search')).toEqual({ name: 'Search' });
    expect(opens('lesson/l1')).toEqual({ name: 'Lesson', params: { lessonId: 'l1' } });
    expect(opens('practice')).toEqual({ name: 'PracticeHub' });
    expect(opens('app/words')).toEqual({ name: 'Words' });
    expect(opens('app/words/colours')).toEqual({ name: 'WordSet', params: { set: 'colours' } });
    // And Peyvok under the name it had before, as the website still reads it.
    expect(opens('app/games/wordle')).toEqual({ name: 'Wordle' });
  });

  it('writes the website’s address when the app names a screen', () => {
    const state = { routes: [{ name: 'WordSet', params: { set: 'days' } }] };
    expect(getPathFromState(state, { screens: WEB_PATH_LINKS })).toBe('/app/learn/words/days');
  });
});

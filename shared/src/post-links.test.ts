import { describe, expect, it } from 'vitest';
import { aboutPost, postLinkOf, postLinkPath } from './post-links.js';

const ID = '0b6f6b1e-3a7c-4c55-9a51-6f1f3f2a9d10';

describe('post links in a chat message', () => {
  it('reads a shared post’s title and link', () => {
    expect(postLinkOf(`Which word do you like most?\nhttps://hevalo.app/app/library/${ID}`)).toEqual({
      link: { type: 'library', id: ID },
      rest: 'Which word do you like most?',
      answers: false,
    });
  });

  it('reads a picture post, a bare path and the www origin', () => {
    expect(postLinkOf(`https://hevalo.app/app/dimen/${ID}`)).toEqual({ link: { type: 'image', id: ID }, rest: '', answers: false });
    expect(postLinkOf(`/app/library/${ID}/`)?.link).toEqual({ type: 'library', id: ID });
    expect(postLinkOf(`look https://www.hevalo.app/app/dimen/${ID.toUpperCase()} now`)).toEqual({ link: { type: 'image', id: ID }, rest: 'look  now', answers: false });
  });

  it('leaves look-alike links on other sites, other paths and glued words as text', () => {
    expect(postLinkOf(`https://elsewhere.example/app/library/${ID}`)).toBeNull();
    expect(postLinkOf(`http://hevalo.app/app/library/${ID}`)).toBeNull();
    expect(postLinkOf(`https://hevalo.app/app/library/${ID}?x=1`)).toBeNull();
    expect(postLinkOf(`https://hevalo.app/app/games/${ID}`)).toBeNull();
    expect(postLinkOf(`see:https://hevalo.app/app/library/${ID}`)).toBeNull();
    expect(postLinkOf('no link here')).toBeNull();
    expect(postLinkOf(null)).toBeNull();
  });

  it('turns the first link into the card and keeps any second one as words', () => {
    const other = ID.replace('0b6f', '1c7a');
    expect(postLinkOf(`/app/library/${ID} /app/dimen/${other}`)).toEqual({ link: { type: 'library', id: ID }, rest: `/app/dimen/${other}`, answers: true });
  });

  it('knows words that answer a post from the post’s own line sent along with it', () => {
    const url = `https://hevalo.app/app/library/${ID}`;
    expect(postLinkOf(aboutPost(url, 'So true!'))).toEqual({ link: { type: 'library', id: ID }, rest: 'So true!', answers: true });
    expect(aboutPost(url, '')).toBe(url);
  });

  it('reads somebody’s day, passed on', () => {
    expect(postLinkOf(`https://hevalo.app/app/day/${ID}`)).toEqual({ link: { type: 'day', id: ID }, rest: '', answers: false });
    expect(postLinkPath({ type: 'day', id: ID })).toBe(`/app/day/${ID}`);
  });

  it('gives back the path the link carries', () => {
    expect(postLinkPath({ type: 'library', id: ID })).toBe(`/app/library/${ID}`);
    expect(postLinkPath({ type: 'image', id: ID })).toBe(`/app/dimen/${ID}`);
  });
});

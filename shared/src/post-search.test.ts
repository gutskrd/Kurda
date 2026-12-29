import { describe, expect, it } from 'vitest';
import { findsPosts, isShortWord, needsCare, postSearchWords } from './post-search.js';

describe('postSearchWords', () => {
  it('takes the words apart, each once, and keeps what is written inside one', () => {
    expect(postSearchWords('  Newroz, pîroz be! Newroz ')).toEqual(['Newroz', 'pîroz', 'be']);
    expect(postSearchWords('Amed’ê #çay @dilan_1')).toEqual(['Amed’ê', 'çay', 'dilan', '1']);
    expect(postSearchWords('هه‌ڤاڵ، ڕۆژباش')).toEqual(['هه‌ڤاڵ', 'ڕۆژباش']);
    expect(postSearchWords('a b c d e f g h')).toHaveLength(6);
    expect(postSearchWords(' … % _ ')).toEqual([]);
  });

  it('looks once a word has two letters, and for a short one as a whole word', () => {
    expect(findsPosts('a')).toBe(false);
    expect(findsPosts('a b')).toBe(false);
    expect(findsPosts('av')).toBe(true);
    expect([isShortWord('av'), isShortWord('ava')]).toEqual([true, false]);
  });
});

describe('needsCare', () => {
  it('hears somebody who may want to hurt themselves, however it is typed', () => {
    for (const said of ['suicide', 'I want to KILL MYSELF', 'xwekustin', 'Xwe bikujim', 'خۆکوشتن', 'intihar', 'Selbstmord', 'självmord', 'انتحار', 'خودکشی', 'zelfmoord', 'je veux mourir', 'quiero morir']) {
      expect(needsCare(said), said).toBe(true);
    }
  });

  it('leaves other searches alone', () => {
    for (const said of ['Newroz', 'xwe', 'kuştî', 'çay', 'dil', 'mirin', 'Geschwister', 'spritzen', 'cut paper', 'die Suppe']) expect(needsCare(said), said).toBe(false);
  });
});

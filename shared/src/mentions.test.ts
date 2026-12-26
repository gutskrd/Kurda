import { describe, expect, it } from 'vitest';
import { MENTIONS_MAX, mentionNames, mentionParts, mentionTyped, putMention, withoutMentions } from './mentions.js';

const berfin = { name: 'berfin', userId: 'b' };
const hamo = { name: 'hamo.k', userId: 'h' };

describe('the names in a text', () => {
  it('finds a username after an @, wherever a sentence puts one', () => {
    expect(mentionNames('@Berfin û @hamo.k, werin!')).toEqual(['berfin', 'hamo.k']);
    expect(mentionNames('Spas (@berfin).\n@şêrîn_1?')).toEqual(['berfin', 'şêrîn_1']);
    expect(mentionNames('@berfin @berfin @BERFIN')).toEqual(['berfin']);
  });

  it('finds one that Arabic letters stand against, as words do in Soranî', () => {
    expect(mentionNames('لەگەڵ @berfin و@hamo.k هاتین، @zelalیش')).toEqual(['berfin', 'hamo.k', 'zelal']);
  });

  it('leaves an email address, a longer word and a name no username can be', () => {
    for (const text of ['rojda@example.org', 'a@@berfin', '@berfinö', '@ab', '@ berfin', '@berfin__x', '@berfin.k@example.org', `@${'a'.repeat(31)}`]) expect(mentionNames(text), text).toEqual([]);
    // a letter with its mark apart is the same letter
    expect(mentionNames('@s\u0327e\u0302ri\u0302n')).toEqual(['şêrîn']);
  });

  it('counts only so many', () => {
    expect(mentionNames(Array.from({ length: 30 }, (_, i) => `@heval${i}`).join(' '))).toHaveLength(MENTIONS_MAX);
  });
});

describe('a text in stretches', () => {
  it('sets apart the names it mentions, as they were written', () => {
    expect(mentionParts('Ez û @Berfin û @kes.', [berfin])).toEqual([{ text: 'Ez û ' }, { text: '@Berfin', userId: 'b' }, { text: ' û @kes.' }]);
    expect(mentionParts('@berfin@hamo.k', [berfin, hamo])).toEqual([{ text: '@berfin@hamo.k' }]);
    expect(mentionParts('@berfin @hamo.k', [berfin, hamo])).toEqual([{ text: '@berfin', userId: 'b' }, { text: ' ' }, { text: '@hamo.k', userId: 'h' }]);
  });

  it('is one stretch as it stands without any', () => {
    expect(mentionParts('Ez û @kes', [])).toEqual([{ text: 'Ez û @kes' }]);
    expect(mentionParts('Ez û @kes', [berfin])).toEqual([{ text: 'Ez û @kes' }]);
    expect(mentionParts('', undefined)).toEqual([{ text: '' }]);
  });

  it('takes known names out for a check on the rest', () => {
    expect(withoutMentions('@Berfin û @kes', ['berfin'])).toBe('  û @kes');
    expect(withoutMentions('@Berfin', [])).toBe('@Berfin');
  });
});

describe('typing one', () => {
  it('knows the @ the caret is in, and what follows it', () => {
    expect(mentionTyped('Silav @', 7)).toEqual({ from: 6, query: '' });
    expect(mentionTyped('Silav @ber û', 10)).toEqual({ from: 6, query: 'ber' });
    expect(mentionTyped('سڵاو @بەر', 9)).toEqual({ from: 5, query: 'بەر' });
    expect(mentionTyped('Silav @ber û', 12)).toBeNull();
    expect(mentionTyped('rojda@ex', 8)).toBeNull();
    expect(mentionTyped('Silav', 5)).toBeNull();
  });

  it('puts the chosen name and a space where the typing was', () => {
    const typed = mentionTyped('Silav @ber', 10)!;
    expect(putMention('Silav @ber', typed, 'berfin')).toEqual({ text: 'Silav @berfin ', caret: 14 });
    expect(putMention('Silav @ber û', typed, 'berfin')).toEqual({ text: 'Silav @berfin û', caret: 14 });
  });
});

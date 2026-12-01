/**
 * Guards what the course, the games and the book print: the names of the owner's own family are never among them. The
 * names are held only as SHA-256 digests of their lower-case spelling, so they are written nowhere, not even here.
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { AUTHOR, FRIENDS, LETTER } from '../books/prose.js';

const KEPT_OUT = new Set([
  'be3a4d030d7b46fef0e0f12e6cd5c5d24a9c0d4e11fc9bcd25da6002e83c655e',
  'dad324542bab2ccda79ed23379f1a783907d434dc77d1ff5b101ba51b3721a9b',
  '9711bcc773b67df9d02c1adc26240b1332048ab8ec17a23732ace9e0c030e0bd',
  '9775a60172a4cae88d9fade3a2502f0b3d3b5a80a14dd3a79a3174b084841d79',
  '2201116f2e54d8161fc605fffc676a517c757efc8c45671af1db54e0905bc5ad',
  '0d4d3473f5ba49092fb2c05b278d9251dac33e574903e278b345b8b6a2c9121e',
  '94a6db4238eef93b2643e7e0f93ab7994023fd99dd799bd2ac7ef3c1dfe531ea',
  'c373fb43ff5271a13b423bfd0fe7e52ede3f3bc0fb7d8b23390c3c17bf737636',
  'de53192651549f9c27c5fb4057aa01afe29fc541d18fed228e308c0a89033701',
  'ee5319c4ea946d3324f4c6696235f658ae289ef0000ad9f538f22d4a6dc30024',
  '86b3df6b00b13f67654d986cc00d561ce076b528b1d61b7aa98d9fffe5906eaf',
  '460f4fc30c2e497f800324c26f17d377073269165a24096d70bafea364d190bc',
]);

const digest = (word: string): string => createHash('sha256').update(word.normalize('NFC').toLowerCase()).digest('hex');

/**
 * The names a text prints that are kept out. A name is capitalised and may carry an ending ("…ê", "…a"), so each
 * capitalised word is tried whole and by every beginning of four letters or more; a lower-case word is an ordinary word.
 */
export function keptOutIn(text: string, digests: ReadonlySet<string> = KEPT_OUT): string[] {
  const found: string[] = [];
  for (const word of text.normalize('NFC').match(/\p{Lu}\p{L}{3,}/gu) ?? []) {
    for (let end = word.length; end >= 4; end -= 1) {
      if (digests.has(digest(word.slice(0, end)))) {
        found.push(word);
        break;
      }
    }
  }
  return found;
}

/** Every JSON file under a folder. */
function jsonFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? jsonFiles(path) : name.endsWith('.json') ? [path] : [];
  });
}

describe('names kept out', () => {
  it('appear nowhere in the course, its translations, the stories, the games or the book’s own words', () => {
    const content = fileURLToPath(new URL('../../content/', import.meta.url));
    const files = jsonFiles(content);
    expect(files.length).toBeGreaterThan(20);
    for (const file of files) expect(keptOutIn(readFileSync(file, 'utf8')), file).toEqual([]);
    expect(keptOutIn(JSON.stringify({ AUTHOR, FRIENDS, LETTER }))).toEqual([]);
  });

  it('are found with an ending, but an ordinary lower-case word never is', () => {
    const made = new Set([digest('Zîlan')]);
    expect(keptOutIn('Zîlanê û Hamo', made)).toEqual(['Zîlanê']);
    expect(keptOutIn('zîlan û Zîl', made)).toEqual([]);
    expect(keptOutIn('cîhan û cihan, Hamo, Hevalo, Xezo, Nazê')).toEqual([]);
  });
});

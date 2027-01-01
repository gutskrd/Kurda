import { describe, expect, it, vi } from 'vitest';
import { filterText } from '../moderation/filter.js';
import { wordsOf } from '../test/words-of.js';
import { gateFreeText, type FreeTextDeps } from './free-text.js';

/**
 * The chat pipeline with every check passing, each one replaceable; `restrictions` is the rows the mute check reads, and
 * `ages` whether the writer and anyone reading are not known to be adults.
 */
function deps(
  over: Partial<FreeTextDeps> = {},
  restrictions: unknown[] = [],
  ages = { writer: false, reader: false },
): FreeTextDeps & { offenses: string[] } {
  const offenses: string[] = [];
  const query = vi.fn(async (asked: string | { text: string }) => (wordsOf(asked).includes('AS writer') ? { rows: [ages], rowCount: 1 } : { rows: restrictions, rowCount: restrictions.length }));
  return {
    db: { query } as unknown as FreeTextDeps['db'],
    moderation: {
      flagContactDetails: vi.fn(async () => undefined),
      isChatMuted: async () => false,
      filter: (text: string) => filterText(text),
      recordOffense: async (id: string) => {
        offenses.push(id);
        return { count: 1, mutedUntil: null, perm: false };
      },
    },
    trust: {
      checkAction: async () => ({ allowed: true }) as never,
      assessContent: async () => ({ enforced: false }) as never,
      recordAction: vi.fn(async () => undefined),
    },
    aiMod: { moderate: async () => ({ blocked: false }) as never },
    ...over,
    offenses,
  };
}

const opts = { maxLength: 40, contentRef: 'last-letter:abc', readersSql: 'SELECT $2::uuid', params: ['u2'] };

describe('the free-text gate', () => {
  it('passes a clean text, tidied, and counts it against the sender’s velocity', async () => {
    const d = deps();
    await expect(gateFreeText(d, 'u1', '  Ev   ji  bo  xwarinê \u0007', opts)).resolves.toBe('Ev ji bo xwarinê');
    expect(d.trust!.recordAction).toHaveBeenCalledWith('u1', 'message');
  });

  it('refuses nothing, and too much', async () => {
    await expect(gateFreeText(deps(), 'u1', '   ', opts)).rejects.toMatchObject({ code: 'EMPTY_TEXT', statusCode: 400 });
    await expect(gateFreeText(deps(), 'u1', 'x'.repeat(41), opts)).rejects.toMatchObject({ code: 'TEXT_TOO_LONG', statusCode: 400 });
  });

  it('refuses a player muted from chat, by a sanction or by the offense ladder', async () => {
    const sanctioned = deps({}, [{ column_until: null, column_forever: false, forever: true, until: null }]);
    await expect(gateFreeText(sanctioned, 'u1', 'silav', opts)).rejects.toMatchObject({ statusCode: 403 });
    const laddered = deps({ moderation: { ...deps().moderation, isChatMuted: async () => true } });
    await expect(gateFreeText(laddered, 'u1', 'silav', opts)).rejects.toMatchObject({ code: 'CHAT_MUTED', statusCode: 403 });
  });

  it('refuses a sender over their velocity cap, and spam', async () => {
    const fast = deps({ trust: { ...deps().trust!, checkAction: async () => ({ allowed: false }) as never } });
    await expect(gateFreeText(fast, 'u1', 'silav', opts)).rejects.toMatchObject({ code: 'TRUST_VELOCITY', statusCode: 429 });
    const spam = deps({ trust: { ...deps().trust!, assessContent: async () => ({ enforced: true }) as never } });
    await expect(gateFreeText(spam, 'u1', 'silav', opts)).rejects.toMatchObject({ code: 'AUTO_MODERATED', statusCode: 403 });
  });

  it('refuses a flagged text outright and records the offense', async () => {
    const d = deps();
    await expect(gateFreeText(d, 'u1', 'you s.h.i.t', opts)).rejects.toMatchObject({ code: 'TEXT_NOT_ALLOWED', statusCode: 422 });
    expect(d.offenses).toEqual(['u1']);
  });

  it('refuses what the classifier blocks, telling it where the text was', async () => {
    const moderate = vi.fn(async () => ({ blocked: true }) as never);
    await expect(gateFreeText(deps({ aiMod: { moderate } }), 'u1', 'silav', opts)).rejects.toMatchObject({ code: 'CONTENT_BLOCKED' });
    expect(moderate).toHaveBeenCalledWith(expect.objectContaining({ surface: 'chat', contentType: 'game', contentRef: 'last-letter:abc', authorId: 'u1' }));
  });

  it('refuses contact details from anyone, adults among adults too, without an offense or a flag', async () => {
    for (const text of ['mail me at ro@mail.de', 'zeng bike 06 12 34 56 78', 'li ser @kurd_boy im', 'were kurd.com']) {
      const d = deps();
      await expect(gateFreeText(d, 'u1', text, opts)).rejects.toMatchObject({ code: 'GAME_CONTACT', statusCode: 422 });
      expect(d.moderation.flagContactDetails).not.toHaveBeenCalled();
      expect(d.offenses).toEqual([]);
      expect(d.trust!.recordAction).not.toHaveBeenCalled();
    }
  });

  it('shows a moderator the try when someone at the table is not known to be an adult', async () => {
    const reading = deps({}, [], { writer: false, reader: true });
    await expect(gateFreeText(reading, 'u1', 'zeng bike 06 12 34 56 78', opts)).rejects.toMatchObject({ code: 'GAME_CONTACT' });
    expect(reading.db.query).toHaveBeenCalledWith(expect.stringContaining('SELECT $2::uuid'), ['u1', 'u2']);
    expect(reading.moderation.flagContactDetails).toHaveBeenCalledWith('u1', {
      targetType: 'game_text',
      kinds: ['phone'],
      minorTarget: true,
      contentRef: 'last-letter:abc',
    });
    const writing = deps({}, [], { writer: true, reader: false });
    await expect(gateFreeText(writing, 'u1', 'li ser @kurd_boy im', opts)).rejects.toMatchObject({ code: 'GAME_CONTACT' });
    expect(writing.moderation.flagContactDetails).toHaveBeenCalledWith('u1', expect.objectContaining({ kinds: ['handle'], minorTarget: false }));
  });

  it('still refuses when the flag cannot be written', async () => {
    const d = deps({}, [], { writer: true, reader: true });
    d.moderation.flagContactDetails = vi.fn(async () => {
      throw new Error('down');
    });
    await expect(gateFreeText(d, 'u1', 'ro@mail.de', opts)).rejects.toMatchObject({ code: 'GAME_CONTACT' });
  });
});

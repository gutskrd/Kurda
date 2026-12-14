// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
import { NOTES_MAX, NOTE_MAX, STICKERS_MAX } from '@kurda/shared';
import type { ApiError } from '../api/types';
import type { TranslationKey } from '../i18n/translations';
import { TRANSLATIONS } from '../i18n/translations';
import { interpolate } from '../i18n/format';
import { blockerText, describePostError } from './errors';

/** Says which sentence was chosen, and with what. */
const t = (key: TranslationKey, params?: Record<string, string | number>): string => (params ? `${key} ${JSON.stringify(params)}` : key);
const refused = (over: Partial<ApiError>): ApiError => ({ kind: 'client', status: 422, message: 'refused', ...over });

describe('a post refused for its paper', () => {
  it('says what to change in the drawing, notes or stickers, by the codes the server uses', () => {
    expect(describePostError(refused({ code: 'DECOR_NOTE_LINK' }), t)).toContain('composer.paper.noteLink');
    expect(describePostError(refused({ code: 'DECOR_NOTE_CONTACT' }), t)).toContain('composer.paper.noteContact');
    expect(describePostError(refused({ code: 'DECOR_TOO_MANY_NOTES' }), t)).toBe(`composer.paper.notesFull ${JSON.stringify({ max: NOTES_MAX, most: NOTE_MAX })}`);
    expect(describePostError(refused({ code: 'DECOR_TOO_MANY_STICKERS' }), t)).toBe(`composer.paper.stickersFull ${JSON.stringify({ max: STICKERS_MAX })}`);
    expect(describePostError(refused({ code: 'DECOR_TOO_MANY_POINTS' }), t)).toContain('letters.paper.full');
    expect(describePostError(refused({ code: 'DECOR_DRAWING_NOT_HERE' }), t)).toContain('composer.error.drawingWithPictures');
  });

  it('says a drawing’s checks ran out for the day only when the post has a drawing', () => {
    const limited = refused({ code: 'RATE_LIMITED', kind: 'rate_limited', status: 429 });
    expect(describePostError(limited, t, 10, true)).toBe('composer.error.drawingsToday');
    expect(describePostError(limited, t, 10, false)).not.toBe('composer.error.drawingsToday');
  });

  it('says why a drawing was refused as a picture’s refusal is said', () => {
    const rejection = { code: 'IMAGE_REJECTED' as const, message: 'rejected', reason: 'violence' as const, reviewId: 'rv9' };
    expect(describePostError(refused({ code: 'IMAGE_REJECTED', rejection }), t, 10, true)).toBe('picture.refused.violence');
  });
});

describe('a poll or a quote refused, or held back', () => {
  /** The English the composer shows. */
  const en = (key: TranslationKey, params?: Record<string, string | number>): string => interpolate(TRANSLATIONS.en[key], params);

  it('says what the poll still needs, over Post and when the server refuses it, by the same problems', () => {
    const said = {
      count: 'A poll needs at least two choices.',
      empty: 'Fill in every choice or remove it.',
      'too-long': 'A choice can be up to 40 characters.',
      repeated: 'Each choice needs to be different.',
      days: 'Choose how long the poll stays open.',
    } as const;
    for (const [problem, text] of Object.entries(said)) {
      expect(blockerText({ code: 'POLL_INVALID', problem: problem as keyof typeof said }, en), problem).toBe(text);
      expect(describePostError(refused({ code: 'POLL_INVALID', problem }), en), problem).toBe(text);
    }
    expect(blockerText({ code: 'POLL_NEEDS_QUESTION' }, en)).toBe('Write your question above the choices.');
    expect(blockerText({ code: 'POLL_WITH_PICTURES' }, en)).toBe('A post can have pictures or a poll, not both.');
    expect(describePostError(refused({ code: 'POLL_NEEDS_QUESTION' }), en)).toBe('Write your question above the choices.');
    expect(describePostError(refused({ code: 'POLL_WITH_PICTURES' }), en)).toBe('A post can have pictures or a poll, not both.');
    // What is not about a poll is left to the button’s own word.
    expect(blockerText({ code: 'EMPTY_POST' }, en)).toBeNull();
  });

  it('says a quoted post is gone, or that its author keeps it from being quoted', () => {
    expect(describePostError(refused({ code: 'QUOTE_NOT_FOUND', status: 404 }), en)).toBe('That post is no longer there to quote.');
    expect(describePostError(refused({ code: 'QUOTE_NOT_ALLOWED', status: 403 }), en)).toBe('Its author has limited who can quote it.');
  });
});

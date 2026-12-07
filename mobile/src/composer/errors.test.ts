// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
import { NOTES_MAX, NOTE_MAX, STICKERS_MAX } from '@kurda/shared';
import type { ApiError } from '../api/types';
import type { TranslationKey } from '../i18n/translations';
import { describePostError } from './errors';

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

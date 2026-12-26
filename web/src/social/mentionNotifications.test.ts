import { describe, expect, it } from 'vitest';
import { translator } from '../i18n/I18nProvider';
import { en } from '../i18n/en';
import { ckb } from '../i18n/ckb';
import { mentionNotification } from './mentionNotifications';

const t = translator(en);
const note = (data: Record<string, unknown> | null) => ({ title: 'English from the server', body: 'body', data });
const by = { kind: 'mention', fromUserId: 'u2', fromName: 'Rojîn' };

describe('mentionNotification', () => {
  it('names who it was and opens the post, also for a comment under it', () => {
    const post = mentionNotification(note({ ...by, where: 'post', postId: 'p1', postType: 'library' }), t);
    expect(post).toEqual({ title: en['notify.mention.title'], body: 'Rojîn mentioned you in a post.', to: '/app/library/p1' });
    expect(mentionNotification(note({ ...by, where: 'comment', postId: 'i1', postType: 'image' }), t)?.to).toBe('/app/dimen/i1');
  });

  it('opens the profile the name stands on, in the reader’s language', () => {
    const view = mentionNotification(note({ ...by, where: 'bio' }), translator({ ...en, ...ckb }));
    expect(view).toMatchObject({ title: ckb['notify.mention.title'], to: '/app/users/u2' });
    expect(view?.body).toContain('Rojîn');
  });

  it('leaves other notices and nameless mentions to the server’s words', () => {
    for (const data of [null, { kind: 'gift' }, { kind: 'mention', where: 'post', postId: 'p1' }, { ...by, where: 'elsewhere' }]) expect(mentionNotification(note(data), t)).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { translator } from '../i18n/I18nProvider';
import { en } from '../i18n/en';
import { ckb } from '../i18n/ckb';
import { mentionNotification, postNotification } from './mentionNotifications';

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

describe('postNotification', () => {
  it('says who commented, answered or reacted, and opens the post', () => {
    const about = { fromUserId: 'u2', fromName: 'Rojîn', postId: 'p1', postType: 'library' };
    expect(postNotification(note({ kind: 'commented', ...about }), t)).toEqual({ title: 'Rojîn on your post 💬', body: 'Come and read it.', to: '/app/library/p1' });
    expect(postNotification(note({ kind: 'reacted', where: 'post', emoji: '😍', ...about }), t)?.title).toBe('Rojîn reacted 😍');
    expect(postNotification(note({ kind: 'reacted', where: 'day', emoji: 'now', fromName: 'Rojîn' }), t)).toMatchObject({ title: 'Rojîn reacted 🤳', to: undefined });
    expect(postNotification(note({ kind: 'joint_posted', ...about }), t)).toMatchObject({ title: en['notify.jointPosted.title'].replace('{name}', 'Rojîn'), to: '/app/library/p1' });
    expect(postNotification(note({ kind: 'joint_joined', boardId: 'b1', fromUserId: 'u2', fromName: 'Rojîn' }), t)?.title).toBe(en['notify.jointJoined.title'].replace('{name}', 'Rojîn'));
    expect(postNotification(note({ kind: 'joint_declined', boardId: 'b1', fromUserId: 'u2', fromName: 'Rojîn' }), t)?.title).toBe(en['notify.jointDeclined.title'].replace('{name}', 'Rojîn'));
    expect(postNotification(note({ kind: 'joint_ask', boardId: 'b1', fromUserId: 'u2', fromName: 'Rojîn' }), t)?.to).toBeUndefined();
    for (const data of [null, { kind: 'mention', ...about }, { kind: 'commented', postId: 'p1' }, { kind: 'reacted', where: 'post', ...about }]) expect(postNotification(note(data), t)).toBeNull();
  });
});

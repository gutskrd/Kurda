import { describe, expect, it } from 'vitest';
import { HELPLINE_URL } from '@kurda/shared';
import {
  OUTSIDE_REDRESS,
  appealDecidedNotice,
  caringMessage,
  formatUtc,
  pictureReviewNotice,
  reportOutcomeNotice,
  sanctionLiftedNotice,
  sanctionNotice,
} from './notices.js';

describe('sanction notices (the statement of reasons)', () => {
  const base = {
    sanctionId: 's1',
    policy: 'harassment' as const,
    statement: 'You sent the same insult to several people.',
    origin: 'report' as const,
    reviewedByPerson: true,
  };

  it('says what, which rule, until when, where it came from, and how to ask for a review', () => {
    const n = sanctionNotice({ ...base, kind: 'chat_mute', endsAt: new Date('2026-10-14T18:00:00Z') });
    expect(n.title).toBe("You can't send messages for a while");
    expect(n.body).toContain('You sent the same insult to several people.');
    expect(n.body).toContain("You can't send direct or group messages until 14 Oct 2026, 18:00 UTC.");
    expect(n.body).toContain('The rule: Bullying or harassment.');
    expect(n.body).toContain('This came from a report by another member, and a person reviewed it.');
    expect(n.body).toContain('ask for a review');
    expect(n.data).toEqual({ kind: 'sanction', sanctionId: 's1', sanction: 'chat_mute', policy: 'harassment', until: '2026-10-14T18:00:00.000Z' });
  });

  it('says when nobody has looked yet, and when there is no end', () => {
    const n = sanctionNotice({ ...base, kind: 'post_mute', endsAt: null, origin: 'automatic', reviewedByPerson: false });
    expect(n.body).toContain('with no end date');
    expect(n.body).toContain('This came from our automatic checks. No person has reviewed it yet.');
    expect(n.data).toMatchObject({ until: null });
  });

  it('tells someone whose post was taken down for copyright about the counter-notice', () => {
    const n = sanctionNotice({ ...base, policy: 'copyright', kind: 'content_removal', endsAt: null });
    expect(n.body).toContain('The rule: Copies someone else’s work.');
    expect(n.body).toContain('This came from a copyright complaint, and a person reviewed it.');
    expect(n.body).toContain('counter-notice from hevalo.app/copyright');
    expect(n.body).not.toContain('another member');
  });

  it('offers no counter-notice for a copyright decision that took nothing down', () => {
    const n = sanctionNotice({ ...base, policy: 'copyright', kind: 'warning', endsAt: null });
    expect(n.body).not.toContain('counter-notice');
    expect(n.body).toContain('ask for a review from Account standing');
  });

  it('names a court and a certified out-of-court body besides the review, last, for every kind', () => {
    expect(OUTSIDE_REDRESS).toMatch(/court/);
    expect(OUTSIDE_REDRESS).toMatch(/certified out-of-court dispute settlement body/);
    for (const kind of ['warning', 'content_removal', 'chat_mute', 'post_mute', 'feature_limit', 'suspension', 'permanent_ban'] as const) {
      for (const policy of ['harassment', 'copyright'] as const) {
        const n = sanctionNotice({ ...base, policy, kind, endsAt: null });
        expect(n.body.endsWith(OUTSIDE_REDRESS), `${kind} ${policy}`).toBe(true);
      }
    }
  });

  it('has a title and plain words for every kind', () => {
    for (const kind of ['warning', 'content_removal', 'feature_limit', 'suspension', 'permanent_ban'] as const) {
      const n = sanctionNotice({ ...base, kind, endsAt: kind === 'suspension' ? new Date('2026-10-20T00:00:00Z') : null });
      expect(n.title.length, kind).toBeGreaterThan(5);
      expect(n.body, kind).toContain('The rule:');
    }
  });
});

describe('what a reporter is told', () => {
  it('never says what the other person got', () => {
    const actioned = reportOutcomeNotice('actioned', ['r1']);
    expect(actioned.body).toBe('We took action. Thanks for keeping Hevalo safe.');
    expect(actioned.data).toEqual({ kind: 'report_outcome', reportIds: ['r1'], outcome: 'actioned' });
    const none = reportOutcomeNotice('no_violation', ['r2']);
    expect(none.body).toContain("doesn't break our rules");
    expect(none.body).toContain('block or mute');
    for (const n of [actioned, none]) expect(n.body).not.toMatch(/mute(d)? for|banned|suspended/i);
  });
});

describe('the caring message', () => {
  it('points to a helpline, with the admin’s own words first', () => {
    const n = caringMessage('We read your message and we are worried about you.');
    expect(n.body.startsWith('We read your message')).toBe(true);
    expect(n.body).toContain(HELPLINE_URL);
    expect(n.data).toEqual({
      kind: 'caring_message',
      helplineUrl: HELPLINE_URL,
      message: 'We read your message and we are worried about you.',
    });
    expect(caringMessage(null).body).toContain(HELPLINE_URL);
    expect(caringMessage(null).data).toEqual({ kind: 'caring_message', helplineUrl: HELPLINE_URL });
    expect(caringMessage('   ').data).toEqual({ kind: 'caring_message', helplineUrl: HELPLINE_URL });
  });
});

describe('other notices', () => {
  it('tells a person about a lifted restriction and an answered appeal', () => {
    expect(sanctionLiftedNotice('s9').data).toEqual({ kind: 'sanction_lifted', sanctionId: 's9' });
    const n = appealDecidedNotice('a1', 'overturned', 'The message was a quote.');
    expect(n.body).toContain('reversed our decision');
    expect(n.body).toContain('The message was a quote.');
    expect(appealDecidedNotice('a1', 'upheld', 'x').body).toContain('Our decision stands');
  });

  it('names the redress outside Hevalo again when a decision still stands after a review, and not once it is reversed', () => {
    expect(appealDecidedNotice('a1', 'upheld', 'x').body.endsWith(OUTSIDE_REDRESS)).toBe(true);
    expect(appealDecidedNotice('a1', 'modified', 'x').body.endsWith(OUTSIDE_REDRESS)).toBe(true);
    expect(appealDecidedNotice('a1', 'overturned', 'x').body).not.toContain(OUTSIDE_REDRESS);
  });

  it('formats a time without depending on the server’s zone', () => {
    expect(formatUtc(new Date('2026-01-05T07:03:00Z'))).toBe('5 Jan 2026, 07:03 UTC');
  });
});

describe('picture review notices', () => {
  it('tells the owner an approved picture is showing, by where it is shown', () => {
    const post = pictureReviewNotice('approved', 'post', { type: 'image_post', id: 'p1' });
    expect(post.body).toBe('Your picture was checked and it’s fine. Your post is now visible.');
    expect(post.data).toEqual({ kind: 'picture_review', outcome: 'approved', surface: 'post', asked: false, target: { type: 'image_post', id: 'p1' } });
    expect(pictureReviewNotice('approved', 'profile_photo', null).body).toContain('Your new photo is now on your profile.');
    expect(pictureReviewNotice('approved', 'group_photo', { type: 'group', id: 'g1' }).body).toContain('The new group photo is now showing.');
    expect(pictureReviewNotice('approved', 'letter', { type: 'letter_thread', id: 't1' }).body).toContain('Your letter is on its way.');
  });

  it('says of a face only that friends see it with a reaction, never that a day or a post is up', () => {
    const face = pictureReviewNotice('approved', 'post', { type: 'roj_face', id: 'f1' });
    expect(face.body).toBe('Your picture was checked and it’s fine. Friends you react to with it can see it now.');
    expect(pictureReviewNotice('approved', 'post', { type: 'roj', id: 'r1' }).body).toContain('Your friends can see your Roj');
  });

  it('says a refusal its owner asked about can be shared now, or that it stays', () => {
    const asked = pictureReviewNotice('approved', 'post', null, true);
    expect(asked.body).toContain('You can share it now.');
    expect(asked.data).toMatchObject({ asked: true, target: null });
    // a post picture that never made it onto a post can be shared too
    expect(pictureReviewNotice('approved', 'post', null).body).toContain('You can share it now.');
    expect(pictureReviewNotice('upheld', 'post', null, true).body).toBe(`A person checked your picture. It can’t be shared on Hevalo.\n\n${OUTSIDE_REDRESS}`);
    const why = pictureReviewNotice('upheld', 'post', null, true, 'violence');
    expect(why.body).toContain('This picture looks violent or gory, which isn’t allowed on Hevalo.');
    expect(why.data).toMatchObject({ outcome: 'upheld', reason: 'violence' });
    expect(pictureReviewNotice('approved', 'post', null, true).body).not.toContain(OUTSIDE_REDRESS);
  });
});

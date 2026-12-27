import { existsSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import type { TemplateFamily } from '../notifications/reminder-copy.js';
import { REMINDER_PICTURES, reminderMessage, templateIds } from '../notifications/streak-reminder.js';
import { PUSH_PICTURES, pushPicture, pushPictureUrl, type PushPicture } from './pictures.js';

const repo = (path: string): URL => new URL(`../../../${path}`, import.meta.url);

describe('the pictures that go with a push', () => {
  it('travel with the iPhone app, square, and stand on the website for Android', async () => {
    const packed = readdirSync(repo('mobile/targets/push-picture')).filter((file) => file.endsWith('.jpg'));
    expect(packed.sort()).toEqual(PUSH_PICTURES.map((picture) => `${picture}.jpg`).sort());
    for (const picture of PUSH_PICTURES) {
      const { width, height } = await sharp(repo(`mobile/targets/push-picture/${picture}.jpg`).pathname).metadata();
      expect(width, picture).toBe(height);
      expect(existsSync(repo(`web/public${new URL(pushPictureUrl(picture)).pathname}`)), picture).toBe(true);
    }
  });

  it('are named by the data, or by what the notice is about, and never by anything unknown', () => {
    expect(pushPicture({ picture: 'tea' })).toBe('tea');
    expect(pushPicture({ kind: 'letter', letterId: 'x' })).toBe('pigeon-letter');
    expect(pushPicture({ picture: '../secret' })).toBeNull();
    expect(pushPicture({ kind: 'dm' })).toBeNull();
    expect(pushPicture(undefined)).toBeNull();
  });

  it('belong to wordings that exist', () => {
    for (const [template] of REMINDER_PICTURES) {
      expect(templateIds(template.split('.')[0] as TemplateFamily), template).toContain(template);
    }
    // the words and the picture tell the same joke
    const said = (id: string): string => Object.values(reminderMessage(id, 5)).join(' ');
    const about: Partial<Record<PushPicture, RegExp>> = { rooster: /doodle/i, tea: /tea/i, apple: /apple/i, hen: /hen/i, fire: /fire|chair|wood/i, village: /door|moon|night/i };
    for (const [template, picture] of REMINDER_PICTURES) expect(said(template), template).toMatch(about[picture]!);
  });
});

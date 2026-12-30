import { afterEach, describe, expect, it } from 'vitest';
import { screen, within } from '@testing-library/react';
import { APP_LOCALES, POLICY_VERSION } from '@kurda/shared';
import { preloadCatalogue } from '../i18n/catalogues';
import type { Catalogue } from '../i18n/en';
import { en } from '../i18n/en';
import { ku } from '../i18n/ku';
import { ckb } from '../i18n/ckb';
import { de } from '../i18n/de';
import { es } from '../i18n/es';
import { fr } from '../i18n/fr';
import { nl } from '../i18n/nl';
import { sv } from '../i18n/sv';
import { tr } from '../i18n/tr';
import { ar } from '../i18n/ar';
import { fa } from '../i18n/fa';
import { renderSite } from '../test/utils';
import { Privacy } from './Privacy';

afterEach(() => localStorage.clear());

const CATALOGUES: Record<string, Catalogue> = { en, ku, ckb, de, es, fr, nl, sv, tr, ar, fa };

describe('the privacy policy on keeping banned people out', () => {
  it('is written for every language the app speaks, in that language', () => {
    expect(Object.keys(CATALOGUES).sort()).toEqual(APP_LOCALES.map((l) => l.code).sort());
    for (const [code, catalogue] of Object.entries(CATALOGUES)) {
      const text = catalogue['privacy.safety.returns'];
      expect(text, code).toBeTruthy();
      if (code !== 'en') expect(text, code).not.toBe(en['privacy.safety.returns']);
      // Hashed, and named so: the word is kept beside each language's own.
      expect(text, code).toMatch(/hash|hach|هش/i);
      // The retention it points to is the section that states it, by that section's own title.
      expect(text, code).toContain(catalogue['privacy.retention.title']!);
    }
  });

  it('says that an address alone never decides, a person does when unsure, and how long it is kept', () => {
    const text = en['privacy.safety.returns'];
    expect(text).toMatch(/internet address alone is never enough/);
    expect(text).toMatch(/whenever a match is unclear, a person decides/);
    expect(text).toMatch(/only while the ban or suspension lasts/);
    expect(text).toMatch(/download a copy of your data or delete your account/);
    // The times it points to are the ones the policy already states.
    expect(en['privacy.retention.security']).toMatch(/90 days.*a year for anything suspicious.*30 days.*180 days/);
  });

  it('sits under Keeping it safe, after how content is checked and when messages are read', () => {
    renderSite(<Privacy />);
    const section = screen.getByRole('heading', { name: 'Keeping it safe' }).closest('section')!;
    const paragraphs = within(section).getAllByText(/./, { selector: 'p' });
    expect(paragraphs.map((p) => p.textContent)).toEqual([en['privacy.safety.body'], en['privacy.safety.messages'], en['privacy.safety.returns']]);
  });

  it('reads in Soranî on the page itself', async () => {
    localStorage.setItem('hevalo_locale', 'ckb');
    await preloadCatalogue();
    renderSite(<Privacy />);
    expect(await screen.findByText(ckb['privacy.safety.returns']!)).toBeInTheDocument();
  });
});

describe('the privacy policy on reading letters and messages', () => {
  it('says when the safety team may read one, in every language the app speaks', () => {
    for (const [code, catalogue] of Object.entries(CATALOGUES)) {
      const text = catalogue['privacy.safety.messages'];
      expect(text, code).toBeTruthy();
      if (code !== 'en') expect(text, code).not.toBe(en['privacy.safety.messages']);
    }
  });

  it('names the only times, that each is recorded, and that it is never for anything else', () => {
    const text = en['privacy.safety.messages'];
    expect(text).toMatch(/only when someone in the conversation reports it, when an automatic safety check flags it, or for a specific safety or legal reason/);
    expect(text).toMatch(/Each time our staff open one, it is recorded/);
    expect(text).toMatch(/never read for anything else, and never for advertising/);
  });

  it('says how long a flagged letter or message is kept, in every language', () => {
    expect(en['privacy.retention.safety']).toMatch(/A letter or message flagged by an automatic safety check: until a year after its case is decided, or until your account is deleted, if that is sooner/);
    for (const [code, catalogue] of Object.entries(CATALOGUES)) {
      if (code !== 'en') expect(catalogue['privacy.retention.safety'], code).not.toBe(en['privacy.retention.safety']);
    }
  });

  it('reads in Kurmancî on the page itself', async () => {
    localStorage.setItem('hevalo_locale', 'ku');
    await preloadCatalogue();
    renderSite(<Privacy />);
    expect(await screen.findByText(ku['privacy.safety.messages']!)).toBeInTheDocument();
  });
});

describe('the privacy policy on children', () => {
  it('has its own section, linked to directly, with what a child profile holds and how long', () => {
    const { container } = renderSite(<Privacy />);
    const section = container.querySelector('#children')!;
    expect(section).not.toBeNull();
    const paragraphs = within(section as HTMLElement).getAllByText(/./, { selector: 'p' }).map((p) => p.textContent);
    expect(paragraphs).toEqual([
      en['privacy.children.teens'],
      en['privacy.children.profiles'],
      en['privacy.children.use'],
      en['privacy.children.parents'],
    ]);
  });

  it('states the promises the product keeps for children', () => {
    expect(en['privacy.children.profiles']).toMatch(/child of 6 to 12/);
    expect(en['privacy.children.profiles']).toMatch(/never asks a child for an email address, phone number, photo, voice recording or location/);
    expect(en['privacy.children.use']).toMatch(/never used for advertising, never sold/);
    expect(en['privacy.children.use']).toMatch(/Nothing can be bought on a child profile/);
    expect(en['privacy.children.use']).toMatch(/plays online only in games without chat: games someone in their family hosts/);
    expect(en['privacy.children.use']).toMatch(/Anyone outside the family sees only the child’s moves, never their name or picture/);
    expect(en['privacy.children.parents']).toMatch(/unused for 12 months is deleted/);
  });

  it('names where the data is kept, how long, and the right to complain', () => {
    expect(en['privacy.processors.hosting']).toMatch(/United States/);
    expect(en['privacy.processors.transfers']).toMatch(/standard contractual clauses/);
    expect(en['privacy.control.complain']).toMatch(/Autoriteit Persoonsgegevens/);
    expect(en['privacy.retention.deletion']).toMatch(/14-day grace period/);
    // the hold on a deleted account's username (api gdpr/service.ts DELETED_USERNAME_HOLD_DAYS)
    expect(en['privacy.retention.deletion']).toMatch(/username.*reserved for up to 60 days, linked to nothing else/);
  });
});

describe('the privacy policy on what Home has shown', () => {
  it('says how long that is kept, what for, and that nobody’s looking is timed', () => {
    const text = en['privacy.collect.home'];
    // the days a reader’s record is kept (api feed/homeSeen.ts SEEN_KEPT_DAYS)
    expect(text).toMatch(/kept for 30 days so you do not see them twice/);
    expect(text).toMatch(/if you are 18 or over, counted to decide the order of Home/);
    expect(text).toMatch(/never how long you looked/);
    // what lifts a tag is done openly, and by grown-ups alone (api feed/homeOrder.ts taste)
    expect(text).toMatch(/If you are 18 or over, you also see a little more with the same tags as posts you react to, comment on, save or repost\./);
    // what a reader turned down (api feed/quiet.ts) shapes only their own pages, and its author never hears of it
    expect(text).toMatch(/mute or want to see less of: kept until you undo it or delete your account.*Those people are never told/);
  });

  it('is written for every language the app speaks, naming Home as its tab does, in its own digits', () => {
    // The app's own word for the tab (mobile/src/i18n/catalogues, `nav.home`).
    const HOME = { en: 'Home', ku: 'Mal', ckb: 'سەرەتا', nl: 'Start', de: 'Start', es: 'Inicio', fr: 'Accueil', sv: 'Hem', tr: 'Ana sayfa', ar: 'الرئيسية', fa: 'خانه' };
    for (const [code, catalogue] of Object.entries(CATALOGUES)) {
      const text = catalogue['privacy.collect.home'];
      expect(text, code).toContain(HOME[code as keyof typeof HOME]);
      expect(text, code).toMatch(code === 'ckb' ? /٣٠/ : code === 'fa' ? /۳۰/ : /30/);
      if (code !== 'en') expect(text, code).not.toBe(en['privacy.collect.home']);
    }
  });

  it('stands on the page, after what people post', () => {
    renderSite(<Privacy />);
    const paragraphs = screen.getAllByText(/./, { selector: 'p' }).map((p) => p.textContent);
    expect(paragraphs[paragraphs.indexOf(en['privacy.collect.content']) + 1]).toBe(en['privacy.collect.home']);
  });
});

describe('the privacy policy on what the law asks to be stated', () => {
  it('sets the right to object apart, in its own box', () => {
    const { container } = renderSite(<Privacy />);
    const box = container.querySelector('#object')!;
    expect(box).toHaveClass('doc-section--callout');
    expect(within(box as HTMLElement).getByText(en['privacy.object.body'])).toBeInTheDocument();
  });

  it('says which decisions are automatic and that a person can always look again', () => {
    expect(en['privacy.auto.pictures']).toMatch(/refused without a person looking; when it is unsure, a person decides/);
    expect(en['privacy.auto.accounts']).toMatch(/flag an account for a person to check/);
    expect(en['privacy.auto.accounts']).toMatch(/on their own they never block or punish an account/);
    expect(en['privacy.auto.review']).toMatch(/ask for a person to review/);
  });

  it('says what the browser keeps: no cookies, and a device id only once signed in', () => {
    expect(en['privacy.storage.body']).toMatch(/sets no cookies/);
    expect(en['privacy.storage.body']).toMatch(/once you sign in, a random device id/);
  });

  it('says what the rankings show, who is on them, and how to leave them', () => {
    expect(en['privacy.visibility.rankings']).toMatch(/a score: XP this week, this season or of all time/);
    expect(en['privacy.visibility.rankings']).toMatch(/only adults whose profile is visible to Hevalo learners/);
    expect(en['privacy.visibility.rankings']).toMatch(/Turning off Weekly leagues in Settings takes you off every ranking/);
  });

  it('says what is needed to make an account, where data comes from, and the age for sensitive tags', () => {
    expect(en['privacy.collect.required']).toMatch(/needed to make an account/);
    expect(en['privacy.collect.sources']).toMatch(/Apple or Google.*parent.*learners who report.*app stores/);
    expect(en['privacy.collect.profile']).toMatch(/only if you are 16 or over/);
  });

  it('shows the date it last changed, and lists its sections to jump to', () => {
    renderSite(<Privacy />);
    expect(screen.getByText(/^Last updated /).closest('time')).toHaveAttribute('dateTime', POLICY_VERSION);
    const contents = screen.getByRole('navigation', { name: 'On this page' });
    for (const link of within(contents).getAllByRole('link')) expect(document.querySelector(link.getAttribute('href')!)).not.toBeNull();
  });
});

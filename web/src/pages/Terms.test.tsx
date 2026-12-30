import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import { POLICY_VERSION, PROVIDER } from '@kurda/shared';
import { preloadCatalogue } from '../i18n/catalogues';
import { jsonResponse, renderSite } from '../test/utils';
import { Terms } from './Terms';
import { About } from './About';
import { Privacy } from './Privacy';
import { Footer } from '../components/Footer';
import { ckb } from '../i18n/ckb';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

const signedOut = () => vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(401, {})));
const section = (name: string) => screen.getByRole('heading', { level: 2, name }).closest('section')!;

describe('Terms', () => {
  it('opens with the rules in a few short lines', () => {
    signedOut();
    renderSite(<Terms />, ['/terms']);
    const summary = section('In short');
    expect(within(summary).getAllByRole('listitem')).toHaveLength(6);
    expect(within(summary).getByText(/can’t be cashed out or moved outside Hevalo/)).toBeInTheDocument();
  });

  it('says who provides Hevalo, from the one config file', () => {
    signedOut();
    renderSite(<Terms />, ['/terms']);
    const provider = section('Who provides Hevalo');
    for (const value of [PROVIDER.legalName, PROVIDER.address, PROVIDER.kvk]) {
      expect(within(provider).getByText(value)).toBeInTheDocument();
    }
    expect(within(provider).getByText(`trading as ${PROVIDER.tradingName}`)).toBeInTheDocument();
    // The registered email and telephone, each as a link that opens it.
    expect(within(provider).getByRole('link', { name: PROVIDER.email })).toHaveAttribute('href', `mailto:${PROVIDER.email}`);
    expect(within(provider).getByRole('link', { name: PROVIDER.phone })).toHaveAttribute('href', 'tel:+31638066158');
    // The VAT line only once the btw-id is issued, never an empty one.
    if (PROVIDER.vat) expect(within(provider).getByText(PROVIDER.vat)).toBeInTheDocument();
    else expect(within(provider).queryByText('VAT number')).toBeNull();
    // Nothing still waiting to be filled in.
    expect(provider.querySelector('[data-placeholder]')).toBeNull();
  });

  it('has the promise, the narrow licence, notices, repeat infringers, shop art, contacts and the law', () => {
    signedOut();
    renderSite(<Terms />, ['/terms']);
    expect(within(section('Only post what you may')).getByText(/you promise that you made it/)).toBeInTheDocument();
    expect(within(section('What you let us do with it')).getByText(/we don’t sell it or use it in advertising/)).toBeInTheDocument();
    expect(within(section('Reporting illegal content')).getByRole('link', { name: 'Go to the Copyright page' })).toHaveAttribute('href', '/copyright');
    expect(within(section('Repeated copying')).getByText(/three copyright notices/)).toBeInTheDocument();
    expect(within(section('Shop items')).getByText(/Items you own stay yours/)).toBeInTheDocument();
    // Nothing bought with Zêr can be handed back, save through the vault, and the law still applies.
    expect(within(section('Items from the shop')).getByText(/can’t be returned or turned back into Zêr.*doesn’t affect your rights under the law/)).toBeInTheDocument();
    // Buying in the phone app: adults only, through the app store, nothing on a child profile, with the law’s rights kept.
    const buying = section('Buying Zêr and Hevalo+');
    expect(
      within(buying).getByText(/^Zêr and Hevalo\+ are sold only in the Hevalo app.*only to people of 18 or over.*A child profile can’t buy anything\..*the right to withdraw where it applies, are not affected/),
    ).toBeInTheDocument();
    // Hevalo+: the free week, the family plan, and gifts that wait in the gift bag.
    expect(within(section('Hevalo+')).getByText(/free week.*up to five others.*gift bag.*can’t be given to a child profile/)).toBeInTheDocument();
    const contact = section('How to reach us');
    expect(within(contact).getByText('For learners')).toBeInTheDocument();
    expect(within(contact).getByText(`Write in: ${PROVIDER.authorityContact.languages.join(', ')}`)).toBeInTheDocument();
    expect(within(section('Which law applies, and where to go')).getByText(/Dutch law.*the court where you live/)).toBeInTheDocument();
  });

  it('says what may not be posted, how moderation decides, and how to ask for a review or go to court', () => {
    signedOut();
    renderSite(<Terms />, ['/terms']);
    const rules = within(section('Be a good heval'));
    expect(rules.getAllByRole('listitem')).toHaveLength(8);
    expect(rules.getByText(/suicide, self-harm or eating disorders/)).toBeInTheDocument();
    expect(rules.getByText(/reported to the authorities/)).toBeInTheDocument();
    const safety = within(section('How we keep Hevalo safe'));
    expect(safety.getByText(/refused without a person looking, and a person decides when it is unsure/)).toBeInTheDocument();
    const review = within(section('If we act on your post or account'));
    expect(review.getByText(/whether it was decided automatically.*within six months.*a person who did not make the first decision.*to court/)).toBeInTheDocument();
    // Anyone may report illegal content, not only members.
    expect(within(section('Reporting illegal content')).getByText(/also without an account/)).toBeInTheDocument();
    // Where Hevalo is not offered, and how someone with an account there still reaches their data.
    const regions = within(section('Where Hevalo is offered'));
    expect(regions.getByText(/isn’t offered in the United Kingdom, Brazil, Indonesia, Vietnam or North Korea for now.*for a copy of your data or to delete your account/)).toBeInTheDocument();
  });

  it('keeps the consumer’s rights: notice before changes, refunds on closing, and the date it last changed', () => {
    signedOut();
    renderSite(<Terms />, ['/terms']);
    expect(within(section('Changes to Hevalo')).getByText(/at least 30 days before.*end the agreement for free/)).toBeInTheDocument();
    expect(within(section('If Hevalo closes')).getByText(/at least 60 days before.*refund/)).toBeInTheDocument();
    expect(within(section('Changes to these terms')).getByText(/at least 30 days before the change applies/)).toBeInTheDocument();
    expect(screen.getByText(/^Last updated /).closest('time')).toHaveAttribute('dateTime', POLICY_VERSION);
    // Every section can be jumped to from the list at the top.
    const contents = screen.getByRole('navigation', { name: 'On this page' });
    for (const link of within(contents).getAllByRole('link')) expect(document.querySelector(link.getAttribute('href')!)).not.toBeNull();
  });

  it('reads in Soranî too', async () => {
    localStorage.setItem('hevalo_locale', 'ckb');
    await preloadCatalogue();
    signedOut();
    renderSite(<Terms />, ['/terms']);
    expect(screen.getByRole('heading', { level: 2, name: 'بە کورتی' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: ckb['terms.law.title'] })).toBeInTheDocument();
  });
});

describe('About', () => {
  it('names the provider and the contact points, and points to the Copyright page', () => {
    signedOut();
    renderSite(<About />, ['/about']);
    const provider = section('Who provides Hevalo');
    expect(within(provider).getByText(PROVIDER.kvk)).toBeInTheDocument();
    expect(within(provider).getByText('For authorities')).toBeInTheDocument();
    expect(within(provider).getByRole('link', { name: 'Copyright' })).toHaveAttribute('href', '/copyright');
  });
});

describe('Privacy', () => {
  it('opens by naming who is responsible for the data and how to reach them', () => {
    signedOut();
    renderSite(<Privacy />, ['/privacy']);
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings[0]).toBe('Who is responsible');
    const controller = section('Who is responsible');
    expect(within(controller).getByText(/the “controller” under the GDPR/)).toBeInTheDocument();
    for (const value of [PROVIDER.legalName, PROVIDER.address, PROVIDER.kvk]) {
      expect(within(controller).getByText(value)).toBeInTheDocument();
    }
    expect(within(controller).getByRole('link', { name: PROVIDER.email })).toHaveAttribute('href', `mailto:${PROVIDER.email}`);
    // The single points of contact the DSA asks for, one for learners and one for authorities (Arts 11–12).
    const contacts = within(controller).getByText(/single point of contact/);
    expect(contacts).toHaveTextContent(PROVIDER.userContact.email);
    expect(contacts).toHaveTextContent(PROVIDER.authorityContact.email);
  });
});

describe('Footer', () => {
  it('carries the business and its KvK number on every public page, linked to the full details', () => {
    signedOut();
    renderSite(<Footer />, ['/']);
    const imprint = screen.getByRole('link', { name: `${PROVIDER.legalName} · KvK ${PROVIDER.kvk}` });
    expect(imprint).toHaveAttribute('href', '/about#provider');
  });
});

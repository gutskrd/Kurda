import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PROVIDER } from '@kurda/shared';
import { jsonResponse, renderSite } from '../test/utils';
import { en } from '../i18n/en';
import { CopyrightPage } from './CopyrightPage';

const POST_LINK = 'https://hevalo.app/app/library/0b7a1c2e-3d4f-4a5b-8c6d-7e8f9a0b1c2d';

interface Call {
  method: string;
  path: string;
  body: unknown;
}

function serve(opts: { noticeAnswer?: () => Response } = {}) {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const path = url.replace(/^https?:\/\/[^/]+/, '');
      const method = init?.method ?? 'GET';
      calls.push({ method, path, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      return opts.noticeAnswer ? opts.noticeAnswer() : jsonResponse(201, { reference: 'CN-1A2B3C4D', receivedAt: '2026-10-14T10:00:00Z' });
    }),
  );
  return calls;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

const show = () => renderSite(<CopyrightPage />, ['/copyright']);
const form = () => screen.getByRole('form', { name: 'Copyright notice' });

/** Fills in a complete notice, as a rights holder would. */
async function fillIn(): Promise<void> {
  const f = form();
  await userEvent.type(within(f).getByLabelText('Your full name'), 'Rojda Amed');
  await userEvent.type(within(f).getByLabelText('Email'), 'rojda@example.com');
  await userEvent.type(within(f).getByLabelText('Postal address'), 'Kerkstraat 1, Amsterdam');
  await userEvent.click(within(f).getByRole('radio', { name: 'The rights holder: the work is mine' }));
  await userEvent.type(within(f).getByLabelText('Your work that was copied'), 'My photo of Mount Ararat at dawn');
  await userEvent.type(within(f).getByLabelText('Link to the post or profile on Hevalo'), POST_LINK);
  await userEvent.type(within(f).getByLabelText('Why it copies your work'), 'It is my photo, posted without asking.');
  await userEvent.click(within(f).getByRole('checkbox', { name: /in good faith that this use is not allowed/ }));
  await userEvent.click(within(f).getByRole('checkbox', { name: /under penalty of perjury, I am the rights holder/ }));
  await userEvent.type(within(f).getByLabelText('Signature'), 'Rojda Amed');
}

describe('the copyright notice form', () => {
  it('is there for anyone, with nobody asked to sign in', () => {
    const calls = serve();
    show();
    expect(screen.getByRole('heading', { level: 1, name: 'Your work, respected.' })).toBeInTheDocument();
    expect(form()).toBeInTheDocument();
    expect(calls).toEqual([]);
  });

  it('says nothing about a field until it has been left, then clears the moment it is fixed', async () => {
    serve();
    show();
    const email = within(form()).getByLabelText('Email');
    await userEvent.type(email, 'not-an-email');
    expect(screen.queryByText('This doesn’t look like an email address.')).toBeNull();
    await userEvent.tab();
    expect(screen.getByText('This doesn’t look like an email address.')).toBeInTheDocument();
    expect(email).toHaveAttribute('aria-invalid', 'true');
    expect(email.getAttribute('aria-describedby')).toContain('cn-email-error');

    await userEvent.clear(email);
    await userEvent.type(email, 'rojda@example.com');
    expect(screen.queryByText('This doesn’t look like an email address.')).toBeNull();
    expect(email).not.toHaveAttribute('aria-invalid');
  });

  it('sent empty, shows every problem and goes to the first, without sending anything', async () => {
    const calls = serve();
    show();
    await userEvent.click(within(form()).getByRole('button', { name: 'Send notice' }));

    expect(within(form()).getByLabelText('Your full name')).toHaveFocus();
    expect(within(form()).getAllByText('Fill this in.').length).toBeGreaterThan(4);
    expect(within(form()).getByText('Choose one.')).toBeInTheDocument();
    expect(within(form()).getAllByText('Tick this to send it.')).toHaveLength(2);
    expect(calls.some((c) => c.path === '/copyright/notices')).toBe(false);
  });

  it('asks for the rights holder’s name only from someone acting for them', async () => {
    serve();
    show();
    expect(within(form()).queryByLabelText('The rights holder’s name')).toBeNull();
    await userEvent.click(within(form()).getByRole('radio', { name: 'Allowed to act for the rights holder' }));
    expect(within(form()).getByLabelText('The rights holder’s name')).toBeInTheDocument();
  });

  it('only takes a link to something on Hevalo', async () => {
    serve();
    show();
    const link = within(form()).getByLabelText('Link to the post or profile on Hevalo');
    expect(link).toHaveAttribute('dir', 'ltr');
    await userEvent.type(link, 'https://example.com/some/page');
    await userEvent.tab();
    expect(screen.getByText('Paste a link to a post or a profile on Hevalo.')).toBeInTheDocument();
  });

  it('sends a complete notice and shows the reference', async () => {
    const calls = serve();
    show();
    await fillIn();
    await userEvent.click(within(form()).getByRole('button', { name: 'Send notice' }));

    const receipt = await screen.findByRole('status');
    expect(within(receipt).getByText('CN-1A2B3C4D')).toBeInTheDocument();
    expect(within(receipt).getByText(/A receipt is on its way to rojda@example.com/)).toBeInTheDocument();
    expect(receipt).toHaveFocus();

    const sent = calls.find((c) => c.path === '/copyright/notices');
    expect(sent?.method).toBe('POST');
    expect(sent?.body).toMatchObject({
      name: 'Rojda Amed',
      email: 'rojda@example.com',
      role: 'owner',
      rightsHolder: null,
      contentUrl: POST_LINK,
      goodFaith: true,
      accurate: true,
      signature: 'Rojda Amed',
      phone: null,
      workUrl: null,
      locale: 'en',
    });

    // Another one starts from an empty form.
    await userEvent.click(screen.getByRole('button', { name: 'Send another notice' }));
    expect(within(form()).getByLabelText('Your full name')).toHaveValue('');
  });

  it('says so when too many notices came from one place', async () => {
    serve({ noticeAnswer: () => jsonResponse(429, { code: 'RATE_LIMITED', message: 'slow down' }) });
    show();
    await fillIn();
    await userEvent.click(within(form()).getByRole('button', { name: 'Send notice' }));
    expect(await within(form()).findByRole('alert')).toBeInTheDocument();
    // What they typed is still there to send later.
    expect(within(form()).getByLabelText('Your full name')).toHaveValue('Rojda Amed');
  });
});

describe('the provider details', () => {
  it('names the DMCA agent once one is registered, and shows the contact points', () => {
    serve();
    show();
    const agent = screen.queryByRole('heading', { name: 'DMCA designated agent' });
    if (PROVIDER.dmcaAgent.name.startsWith('[')) {
      // No agent registered yet, so no section of placeholders on a live page.
      expect(agent).toBeNull();
    } else {
      expect(within(agent!.closest('section')!).getByText(PROVIDER.dmcaAgent.name)).toBeInTheDocument();
    }
    const contact = screen.getByRole('heading', { name: 'Other questions' }).closest('section')!;
    expect(within(contact).getByText('For authorities')).toBeInTheDocument();
    expect(within(contact).getByRole('link', { name: 'Terms' })).toHaveAttribute('href', '/terms');
  });
});

describe('counter-notices', () => {
  it('says where somebody whose post was removed answers: in the app, or by email', () => {
    serve();
    show();
    const answer = screen.getByRole('heading', { level: 2, name: en['copyright.counter.title'] }).closest('section')!;
    expect(answer).toHaveTextContent(en['copyright.counter.where']);
    expect(within(answer).getByRole('link', { name: PROVIDER.copyrightEmail })).toHaveAttribute('href', `mailto:${PROVIDER.copyrightEmail}`);
  });
});

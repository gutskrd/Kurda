/** Building a road on /start: five choices, each on its own screen, then sealed to the account or kept for the first lesson’s guest. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes, useLocation } from 'react-router-dom';
import { Start } from './Start';
import { renderApp, jsonResponse } from '../test/utils';
import { en } from '../i18n/en';
import { peekRoadDraft } from '../road/draft';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

function Where(): React.JSX.Element {
  const location = useLocation();
  return <div>at {location.pathname}</div>;
}

function renderStart() {
  return renderApp(
    <Routes>
      <Route path="/start" element={<Start />} />
      <Route path="*" element={<Where />} />
    </Routes>,
    ['/start'],
  );
}

const continueButton = () => screen.getByRole('button', { name: en['start.next'] });

async function chooseKurdish(name: string, reply: string): Promise<void> {
  expect(await screen.findByRole('heading', { name: en['start.dialect.title'] })).toBeInTheDocument();
  expect(continueButton()).toBeDisabled();
  await userEvent.click(screen.getByRole('radio', { name: new RegExp(`^${name}`) }));
  expect(screen.getByText(reply)).toBeInTheDocument();
  await userEvent.click(continueButton());
}

async function chooseUpToName(level = 'road.level.some' as const, dialect = 'kmr' as 'kmr' | 'ckb'): Promise<void> {
  await chooseKurdish(en[`road.dialect.${dialect}`], en[`road.dialect.${dialect}Reply`]);
  expect(continueButton()).toBeDisabled();
  await userEvent.click(screen.getByRole('radio', { name: en['landing.who.family'] }));
  expect(screen.getByText(en['landing.who.reply.family'])).toBeInTheDocument();
  await userEvent.click(continueButton());

  expect(await screen.findByRole('heading', { name: en['start.level.title'] })).toBeInTheDocument();
  expect(continueButton()).toBeDisabled();
  await userEvent.click(screen.getByRole('radio', { name: new RegExp(en[level]) }));
  expect(screen.getByText(en['start.level.someReply'])).toBeInTheDocument();
  await userEvent.click(continueButton());

  expect(await screen.findByRole('heading', { name: en['start.goal.title'] })).toBeInTheDocument();
  // No goal is chosen for them: the one they pick is theirs.
  expect(screen.getAllByRole('radio').every((r) => !(r as HTMLInputElement).checked)).toBe(true);
  await userEvent.click(screen.getByRole('radio', { name: new RegExp(en['road.goal.two']) }));
  await userEvent.click(continueButton());

  // When in their day: a moment they already have, none chosen for them.
  expect(await screen.findByRole('heading', { name: en['start.when.title'] })).toBeInTheDocument();
  expect(continueButton()).toBeDisabled();
  await userEvent.click(screen.getByRole('radio', { name: en['road.when.dinner'] }));
  await userEvent.click(continueButton());
  expect(await screen.findByRole('heading', { name: en['start.name.title'] })).toBeInTheDocument();
}

describe('Start', () => {
  it('builds a visitor’s road step by step, keeps it, and opens a first lesson before any account', async () => {
    renderStart();
    expect(screen.getByRole('list', { name: 'Step 1 of 6' })).toBeInTheDocument();
    await chooseUpToName();

    const seal = screen.getByRole('button', { name: en['start.seal'] });
    expect(seal).toBeDisabled();
    await userEvent.type(screen.getByLabelText(en['start.name.label']), 'Rojda');
    // The card takes their name and their choices as they type.
    const card = screen.getByRole('region', { name: en['road.label'] });
    expect(card).toHaveTextContent('Rojda’s path');
    expect(card).toHaveTextContent(`${en['road.goal.two']} · ${en['road.for.family']}`);

    await userEvent.click(seal);
    expect(await screen.findByRole('button', { name: en['start.sealed'] })).toBeInTheDocument();
    expect(peekRoadDraft()).toEqual({ name: 'Rojda', title: null, dialect: 'kmr', for: 'family', level: 'some', goal: 20, when: 'dinner' });
    expect(await screen.findByText('at /try', undefined, { timeout: 3000 })).toBeInTheDocument();
  });

  it('goes back a step with what was chosen still chosen', async () => {
    renderStart();
    await chooseKurdish(en['road.dialect.kmr'], en['road.dialect.kmrReply']);
    await userEvent.click(screen.getByRole('radio', { name: en['landing.who.children'] }));
    await userEvent.click(continueButton());
    await userEvent.click(await screen.findByRole('button', { name: en['common.back'] }));
    expect(await screen.findByRole('radio', { name: en['landing.who.children'] })).toBeChecked();
  });

  it('takes a road name of their own, and refuses one that is not words', async () => {
    renderStart();
    await chooseUpToName();
    await userEvent.type(screen.getByLabelText(en['start.name.label']), 'Rojda');
    await userEvent.click(screen.getByRole('button', { name: en['start.title.change'] }));
    const title = screen.getByLabelText(en['start.title.label']);
    expect(title).toHaveAttribute('placeholder', 'Rojda’s path');
    await userEvent.type(title, '<b>mine</b>');
    await userEvent.click(screen.getByRole('button', { name: en['start.seal'] }));
    expect(await screen.findByRole('alert')).toHaveTextContent(en['start.title.invalid']);
    expect(peekRoadDraft()).toBeNull();

    await userEvent.clear(title);
    await userEvent.type(title, 'For my grandmother');
    expect(screen.getByRole('region', { name: en['road.label'] })).toHaveTextContent('For my grandmother');
  });

  it('seals a signed-in learner’s road to their account and opens Learn', async () => {
    localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'b' }));
    const user = { id: 'u1', username: 'rojda', displayName: 'Rojda Azad', emailVerified: true, road: null };
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/me/road')) return jsonResponse(200, { road: { ...JSON.parse(String(init?.body)), sealedAt: '2026-12-04T10:00:00Z' }, goal: { goal: 20 } });
      if (url.endsWith('/me')) return jsonResponse(200, { user });
      return jsonResponse(200, {});
    });
    vi.stubGlobal('fetch', fetchMock);
    renderStart();
    // The first word of their name is offered; it stays theirs to change.
    await waitFor(() => expect(screen.queryByRole('link', { name: en['start.haveAccount'] })).not.toBeInTheDocument());
    await chooseUpToName();
    expect(screen.getByLabelText(en['start.name.label'])).toHaveValue('Rojda');
    await userEvent.click(screen.getByRole('button', { name: en['start.seal'] }));

    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/me/road'))).toBe(true));
    const put = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/me/road'))!;
    expect(put[1]?.method).toBe('PUT');
    expect(JSON.parse(String(put[1]?.body))).toEqual({ name: 'Rojda', title: null, dialect: 'kmr', for: 'family', level: 'some', goal: 20, when: 'dinner' });
    expect(peekRoadDraft()).toBeNull();
    expect(await screen.findByText('at /app/learn', undefined, { timeout: 3000 })).toBeInTheDocument();
  });

  it('tells a Soranî learner plainly that their lessons are Kurmancî for now, and keeps what they asked for', async () => {
    renderStart();
    await chooseUpToName('road.level.some', 'ckb');
    await userEvent.type(screen.getByLabelText(en['start.name.label']), 'Rojda');
    await userEvent.click(screen.getByRole('button', { name: en['start.seal'] }));
    await waitFor(() => expect(peekRoadDraft()).toMatchObject({ dialect: 'ckb' }));
    expect(localStorage.getItem('hevalo.road.dialect')).toBe('sorani');
  });

  it('helps someone who is not sure which Kurdish, and offers the test to someone who already speaks some', async () => {
    renderStart();
    expect(await screen.findByText(en['road.dialect.unsureNote'])).toBeInTheDocument();
    await chooseKurdish(en['road.dialect.unsure'], en['road.dialect.unsureReply']);
    await userEvent.click(screen.getByRole('radio', { name: en['landing.who.self'] }));
    await userEvent.click(continueButton());
    await userEvent.click(await screen.findByRole('radio', { name: new RegExp(en['road.level.talk']) }));
    expect(screen.getByText(en['start.level.jump'])).toBeInTheDocument();
  });
});

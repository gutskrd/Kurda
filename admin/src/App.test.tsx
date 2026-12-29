// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { screen, waitFor, within } from '@testing-library/dom';
import userEvent from '@testing-library/user-event';
import { rolePreset, type ModerationSummary } from '@kurda/shared';
import { setToken } from './api';
import { App } from './App';
import { fakeApi, json, on } from './test/fetch';
import { renderUi } from './test/render';

const SUMMARY: ModerationSummary = {
  open: 7,
  byPriority: { 0: 1, 1: 2, 2: 3, 3: 1 },
  byStatus: { open: 7 },
  oldestOpenAgeSeconds: 3 * 3600,
  slaBreaches: 1,
  slaBreachesByPriority: { 0: 1, 1: 0, 2: 0, 3: 0 },
  appealsWaiting: 2,
  pendingApprovals: 1,
  openEscalations: 0,
  picturesWaiting: 4,
  picturesUrgent: 0,
};

// Each session holds exactly its roles’ presets, as the API reports them after the second factor.
function session(staffRoles: string[]) {
  const permissions = [...new Set(staffRoles.flatMap(rolePreset))];
  return on('GET', '/admin/session', json({ roles: staffRoles.filter((r) => r !== 'admin' && r !== 'founder'), staffRoles, permissions, owner: staffRoles.includes('superadmin'), needsEnrollment: false, needsVerification: false }));
}

const me = (username: string) => on('GET', '/me', json({ user: { id: 'me-1', username, roles: [] } }));

async function openAt(hash: string): Promise<void> {
  location.hash = hash;
  renderUi(<App />, { kit: false });
  await screen.findAllByRole('navigation', { name: 'Admin pages' });
}

function sidebarLinks(): string[] {
  const nav = screen.getAllByRole('navigation', { name: 'Admin pages' })[0]!;
  return within(nav)
    .getAllByRole('link')
    .map((a) => a.querySelector('.navlink-label')?.textContent ?? '');
}

// The console's code, fetched in the background while the sign-in is on screen in the app (pages/SignIn): here, before the tests.
beforeAll(async () => {
  await import('./Console');
}, 60_000);

beforeEach(() => {
  setToken('tok');
});

afterEach(() => {
  setToken(null);
  vi.unstubAllGlobals();
  location.hash = '';
});

describe('the admin’s navigation', () => {
  it('shows a moderator only the pages the API lets them open, grouped, and starts them on the dashboard', async () => {
    fakeApi(
      session(['moderator']),
      me('rojda'),
      on('GET', '/admin/moderation/summary', json(SUMMARY)),
      on('GET', '/admin/moderation/sla', json({ medianSeconds: 5400, resolved: 12 })),
      on('GET', '/admin/feedback/summary', json({ total: { count: 0, averageStars: null, distribution: [0, 0, 0, 0, 0] }, last30Days: { count: 3, averageStars: 4.3, distribution: [0, 0, 1, 0, 2] }, daily: [], byStatus: { new: 3, read: 0, archived: 0 }, byCategory: {} })),
    );
    await openAt('');
    await waitFor(() => expect(location.hash).toBe('#/dashboard'));
    expect(sidebarLinks()).toEqual([
      'Dashboard',
      'Notes',
      'Users',
      'First posts',
      'Queue',
      'Videos',
      'Picture checks',
      'Appeals',
      'Ban approvals',
      'Possible returns',
      'Automated flags',
      'Feedback',
      'Playbook',
      'Safety reviews',
      'My security',
    ]);
    const nav = screen.getAllByRole('navigation', { name: 'Admin pages' })[0]!;
    expect(within(nav).getByRole('heading', { name: 'Moderation' })).toBeInTheDocument();
    expect(within(nav).queryByRole('heading', { name: 'Economy' })).not.toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: /dashboard/i })).toHaveAttribute('aria-current', 'page');

    // The queue's size is beside its link, and said to be urgent.
    await waitFor(() => expect(within(nav).getByRole('link', { name: /queue/i })).toHaveTextContent('7'));
    expect(within(nav).getByRole('link', { name: /queue/i })).toHaveTextContent('7 open, urgent');
    // And the pictures waiting for a person beside theirs, not urgent while none is a child-safety hit.
    await waitFor(() => expect(within(nav).getByRole('link', { name: /picture checks/i })).toHaveTextContent('4 waiting'));
    expect(within(nav).getByRole('link', { name: /picture checks/i })).not.toHaveTextContent('urgent');

    // And the dashboard has the queue by priority, with links into it.
    const urgent = within(await screen.findByRole('list', { name: 'Open cases by priority' })).getByRole('link', { name: /urgent/i });
    expect(urgent).toHaveAttribute('href', '#/moderation?priority=0');
    expect(urgent).toHaveTextContent('decide within 1 h');
    expect(urgent).toHaveTextContent('1 late');
    const needs = within(screen.getByRole('region', { name: 'Needs you' }));
    expect(needs.getByRole('link', { name: /appeals? waiting/ })).toHaveAttribute('href', '#/appeals');
    expect(needs.getByRole('link', { name: /bans? waiting for a second admin/ })).toHaveAttribute('href', '#/ban-approvals');
    // How long a decision typically takes.
    expect((await screen.findByText('Usual time to a decision')).nextElementSibling).toHaveTextContent('1 h 30 min');
  });

  it('tells a role it cannot open a page it reached by its address', async () => {
    fakeApi(session(['moderator']), me('rojda'), on('GET', '/admin/moderation/summary', json(SUMMARY)));
    await openAt('#/shop');
    expect(await screen.findByText('Your role can’t open this page')).toBeInTheDocument();
  });

  it('says when there is no page at an address', async () => {
    fakeApi(session(['superadmin', 'admin']), me('owner'), on('GET', '/admin/moderation/summary', json(SUMMARY)));
    await openAt('#/nowhere');
    expect(await screen.findByText('There is no page here')).toBeInTheDocument();
  });

  it('puts recording in a group of its own, in plain words, and keeps the old address working', async () => {
    fakeApi(
      session(['content_editor']),
      me('dilan'),
      on('GET', '/admin/alphabet/audio', json({ recordings: [] })),
      on('GET', '/admin/lesson-audio', json({ items: [], summary: { needed: 0, recorded: 0, missing: 0, unused: 0 } })),
    );
    await openAt('#/alphabet');
    const nav = screen.getAllByRole('navigation', { name: 'Admin pages' })[0]!;
    const group = within(nav).getByRole('list', { name: 'Record audio' });
    expect(within(group).getAllByRole('link').map((a) => a.textContent)).toEqual([
      'By person',
      'Alphabet and words',
      'Lesson sentences',
      'Conversations',
      'Story sentences',
      'Dictionary pronunciations',
      'Characters',
    ]);
    expect(within(group).getByRole('link', { name: 'Alphabet and words' })).toHaveAttribute('aria-current', 'page');
    expect(within(group).getByRole('link', { name: 'Lesson sentences' })).toHaveAttribute('href', '#/audio/lessons');
    expect(within(group).getByRole('link', { name: 'Characters' })).toHaveAttribute('href', '#/audio/characters');
  });

  it('folds the groups a long list does not need every day, and keeps them as they were left', async () => {
    const user = userEvent.setup();
    fakeApi(session(['superadmin', 'admin']), me('owner'), on('GET', '/admin/moderation/summary', json(SUMMARY)));
    await openAt('#/users');
    const nav = screen.getAllByRole('navigation', { name: 'Admin pages' })[0]!;
    expect(within(nav).getByRole('link', { name: 'Users' })).toHaveAttribute('aria-current', 'page');
    expect(within(nav).queryByRole('link', { name: 'Shop' })).not.toBeInTheDocument();
    const economy = within(nav).getByRole('button', { name: 'Economy' });
    expect(economy).toHaveAttribute('aria-expanded', 'false');
    await user.click(economy);
    expect(within(nav).getByRole('link', { name: 'Shop' })).toHaveAttribute('href', '#/shop');
    // The page one is on stays in sight when its group is folded.
    await user.click(within(nav).getByRole('button', { name: 'People' }));
    expect(within(nav).getByRole('link', { name: 'Users' })).toBeInTheDocument();
    expect(within(nav).queryByRole('link', { name: 'Team' })).not.toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('hevalo_admin_nav')!)).toEqual({ economy: true, people: false });
  });

  it('finds a page by what it is for from search, and opens it with Enter', async () => {
    const user = userEvent.setup();
    fakeApi(
      session(['content_editor']),
      me('dilan'),
      on('GET', '/admin/alphabet/audio', json({ recordings: [] })),
      on('GET', '/admin/lesson-audio', json({ items: [], summary: { needed: 0, recorded: 0, missing: 0, unused: 0 } })),
    );
    await openAt('#/dashboard');
    await user.keyboard('/');
    const search = screen.getByRole('combobox', { name: 'Search pages, people and actions' });
    await waitFor(() => expect(search).toHaveFocus());
    await user.type(search, 'microphone');
    const pages = within(screen.getByRole('listbox', { name: 'Results' })).getByRole('group', { name: 'Pages' });
    expect(within(pages).getAllByRole('option').map((o) => o.querySelector('.palette-item-label')?.textContent)).toEqual([
      'Record the alphabet and words',
      'Record lesson sentences',
      'Record conversations',
      'Record story sentences',
    ]);
    await user.clear(search);
    await user.type(search, 'race{Enter}');
    await waitFor(() => expect(location.hash).toBe('#/race'));
    expect(screen.queryByRole('dialog', { name: 'Search' })).not.toBeInTheDocument();
  });

  it('opens a user or a case from a pasted id, and offers the pages opened last before anything is typed', async () => {
    const user = userEvent.setup();
    fakeApi(session(['moderator']), me('rojda'), on('GET', '/admin/moderation/summary', json(SUMMARY)));
    await openAt('#/appeals');
    await user.keyboard('{Control>}k{/Control}');
    expect(within(screen.getByRole('listbox', { name: 'Results' })).getByRole('group', { name: 'Recent' })).toHaveTextContent('Appeals');
    const id = '0b6f3a52-9a4c-4c1e-8f43-2d1b6c7e9a10';
    await user.type(screen.getByRole('combobox', { name: 'Search pages, people and actions' }), id);
    const jump = within(screen.getByRole('listbox', { name: 'Results' })).getByRole('group', { name: 'Jump to' });
    expect(within(jump).getAllByRole('option').map((o) => o.textContent)).toEqual(['Open the user with this idUsers', 'Open the case with this idModeration']);
    await user.keyboard('{ArrowDown}{Enter}');
    await waitFor(() => expect(location.hash).toBe(`#/moderation/${id}`));
  });

  it('goes to a page with g and its letter, and lists the keys with ?', async () => {
    const user = userEvent.setup();
    fakeApi(session(['moderator']), me('rojda'), on('GET', '/admin/moderation/summary', json(SUMMARY)));
    await openAt('#/dashboard');
    await user.keyboard('gq');
    await waitFor(() => expect(location.hash).toBe('#/moderation'));
    await user.keyboard('?');
    const keys = screen.getByRole('dialog', { name: 'Keyboard shortcuts' });
    expect(keys).toHaveTextContent('Go to Moderation queue');
    // A page this role cannot open has no key on the list.
    expect(keys).not.toHaveTextContent('Go to Lessons');
  });

  it('puts the phone’s main pages in a tab bar with the queue’s count, and every other page under More', async () => {
    const user = userEvent.setup();
    fakeApi(session(['moderator']), me('rojda'), on('GET', '/admin/moderation/summary', json(SUMMARY)));
    await openAt('#/dashboard');
    const tabs = screen.getByRole('navigation', { name: 'Main' });
    expect(within(tabs).getAllByRole('link').map((a) => a.querySelector('.tabbar-label')?.textContent)).toEqual(['Home', 'Queue', 'Users']);
    expect(within(tabs).getByRole('link', { name: /home/i })).toHaveAttribute('aria-current', 'page');
    await waitFor(() => expect(within(tabs).getByRole('link', { name: /queue/i })).toHaveTextContent('7 open, urgent'));
    // The pictures waiting are on a page behind More, so More carries their count.
    const more = within(tabs).getByRole('button', { name: /more/i });
    expect(more).toHaveTextContent('4 waiting on other pages');
    await user.click(more);
    const sheet = screen.getByRole('dialog', { name: 'All pages' });
    expect(more).toHaveAttribute('aria-expanded', 'true');
    await user.click(within(sheet).getByRole('link', { name: /appeals/i }));
    await act(async () => {
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(location.hash).toBe('#/appeals');
    expect(screen.getByRole('button', { name: /more/i })).toHaveClass('is-current');
  });

  it('keeps the keyboard inside the More sheet, finds a page in it, and Escape closes it back onto its button', async () => {
    const user = userEvent.setup();
    fakeApi(session(['founder']), me('ferhad'), on('GET', '/tags', json({ tags: [] })));
    await openAt('#/dashboard');
    const more = screen.getByRole('button', { name: 'More' });
    expect(more).not.toHaveAttribute('aria-controls');
    await user.click(more);
    const sheet = screen.getByRole('dialog', { name: 'All pages' });
    expect(more).toHaveAttribute('aria-controls', sheet.id);
    // Round the sheet and past its ends: focus never reaches the page behind it.
    for (let i = 0; i < 14; i++) {
      await user.tab();
      expect(sheet).toContainElement(document.activeElement as HTMLElement);
    }
    await user.tab({ shift: true });
    expect(sheet).toContainElement(document.activeElement as HTMLElement);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(more).toHaveFocus();
    expect(more).toHaveAttribute('aria-expanded', 'false');

    await user.click(more);
    await user.type(within(screen.getByRole('dialog', { name: 'All pages' })).getByRole('searchbox', { name: 'Find a page' }), 'identity{Enter}');
    await waitFor(() => expect(location.hash).toBe('#/tags'));
  });

  it('steps the tab bar aside on a record and offers Back to where the record was opened from', async () => {
    const user = userEvent.setup();
    const id = '0b6f3a52-9a4c-4c1e-8f43-2d1b6c7e9a10';
    fakeApi(session(['moderator']), me('rojda'), on('GET', '/admin/moderation/summary', json(SUMMARY)));
    await openAt('#/moderation');
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
    expect(document.documentElement).toHaveClass('has-tabbar');
    await act(async () => {
      location.hash = `#/moderation/${id}`;
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    await waitFor(() => expect(screen.queryByRole('navigation', { name: 'Main' })).not.toBeInTheDocument());
    expect(document.documentElement).not.toHaveClass('has-tabbar');
    const back = vi.spyOn(history, 'back').mockImplementation(() => undefined);
    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(back).toHaveBeenCalledOnce();
  });

  it('keeps the light or dark look chosen in the account sheet, and signs out from it', async () => {
    const user = userEvent.setup();
    fakeApi(session(['founder']), me('ferhad'));
    await openAt('#/dashboard');
    await user.click(screen.getByRole('button', { name: 'Account' }));
    const sheet = screen.getByRole('dialog', { name: 'Account' });
    expect(sheet).toHaveTextContent('@ferhad');
    await user.click(within(sheet).getByRole('radio', { name: 'Light' }));
    expect(document.documentElement).toHaveAttribute('data-theme', 'light');
    expect(localStorage.getItem('hevalo-admin-theme')).toBe('light');
    await user.click(within(sheet).getByRole('radio', { name: 'System' }));
    expect(localStorage.getItem('hevalo-admin-theme')).toBeNull();
    await user.click(within(sheet).getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(screen.queryByRole('navigation', { name: 'Admin pages' })).not.toBeInTheDocument());
    // The sign-in gets its own night look back.
    expect(document.documentElement).not.toHaveAttribute('data-theme');
  });

  it('names the page in the phone’s top bar and the tab, where the nav’s label alone would not', async () => {
    fakeApi(session(['admin']), me('ferhad'));
    await openAt('#/economy');
    // The Economy group's "Overview" is the economy's, not the dashboard.
    expect(document.querySelector('.topbar-title')).toHaveTextContent(/^Economy$/);
    await waitFor(() => expect(document.title).toBe('Economy · Hevalo Admin'));
  });
});

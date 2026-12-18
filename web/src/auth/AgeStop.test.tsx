import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { en } from '../i18n/en';
import { AgeStop } from './AgeStop';
import { rememberAgeStop } from './ageStopMemory';

function renderStop(accountClosed = false) {
  return render(
    <MemoryRouter>
      <AgeStop accountClosed={accountClosed} />
    </MemoryRouter>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  // Back to the plain line, which the page keeps in memory as well as in storage.
  rememberAgeStop('refused');
  localStorage.clear();
});

describe('asking a parent, under 13', () => {
  it('says who accounts are for, the three steps a parent takes, and that nothing was kept', () => {
    renderStop();
    expect(screen.getByRole('heading', { name: en['age.parent.title'] })).toBeInTheDocument();
    expect(screen.getByText(en['age.parent.lead'])).toBeInTheDocument();
    const steps = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(steps).toEqual([en['age.parent.step.signIn'], en['age.parent.step.add'], en['age.parent.step.code']]);
    expect(screen.getByText(en['age.parent.nothingKept'])).toBeInTheDocument();
    expect(screen.getByRole('link', { name: en['age.stop.alphabet'] })).toHaveAttribute('href', '/app/alphabet');
    // Nothing to fill in, and no way back to the age question.
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('sends a parent the steps and the page on child profiles', async () => {
    const share = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', { ...navigator, share });
    renderStop();
    await userEvent.click(screen.getByRole('button', { name: en['age.parent.share'] }));
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    const [{ text }] = share.mock.calls[0] as unknown as [{ text: string }];
    expect(text).toContain('open Settings › Family › Add a child');
    expect(text).toMatch(/\/privacy#children$/);
  });

  it('copies the message where the browser cannot share, and says so', async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', { ...navigator, share: undefined, clipboard: { writeText } });
    renderStop();
    await userEvent.click(screen.getByRole('button', { name: en['age.parent.share'] }));
    expect(await screen.findByText(en['age.parent.copied'])).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining('/privacy#children'));
  });

  it('copies nothing when the share sheet is dismissed', async () => {
    const share = vi.fn(async () => {
      throw Object.assign(new Error('dismissed'), { name: 'AbortError' });
    });
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', { ...navigator, share, clipboard: { writeText } });
    renderStop();
    await userEvent.click(screen.getByRole('button', { name: en['age.parent.share'] }));
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    expect(writeText).not.toHaveBeenCalled();
    expect(screen.queryByText(en['age.parent.copied'])).not.toBeInTheDocument();
  });

  it('says the account was closed when the birth month closed it', () => {
    renderStop(true);
    expect(screen.getByText(en['age.stop.closed'])).toBeInTheDocument();
    expect(screen.queryByText(en['age.parent.nothingKept'])).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: en['age.parent.share'] })).toBeInTheDocument();
  });
});

describe('a country that sets the age higher', () => {
  it('names the age and keeps the parent’s child profile where it covers the years between', () => {
    rememberAgeStop('refused', Date.now(), { minimumAge: 14, parentMakes: true });
    renderStop();
    expect(screen.getByRole('heading', { name: en['age.parent.title'] })).toBeInTheDocument();
    expect(screen.getByText(en['age.here.refusedParent'].replace('{age}', '14'))).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
  });

  it('leaves the parent’s steps out where no child profile covers the years between', () => {
    rememberAgeStop('refused', Date.now(), { minimumAge: 18, parentMakes: false });
    renderStop();
    expect(screen.getByRole('heading', { name: en['age.here.title'] })).toBeInTheDocument();
    expect(screen.getByText(en['age.here.refused'].replace('{age}', '18'))).toBeInTheDocument();
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: en['age.parent.share'] })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: en['age.stop.alphabet'] })).toHaveAttribute('href', '/app/alphabet');
  });
});

import { describe, expect, it, vi, afterEach } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { HumanCheck } from './HumanCheck';
import { onHumanCheck } from '../lib/api';
import { en } from '../i18n/en';
import { I18nProvider } from '../i18n/I18nProvider';

const shown = () =>
  render(
    <I18nProvider>
      <HumanCheck />
    </I18nProvider>,
  );

let passHumanCheck: () => Promise<boolean> = async () => false;
vi.mock('../lib/api', async (actual) => {
  const real = await actual<typeof import('../lib/api')>();
  return {
    ...real,
    onHumanCheck: vi.fn((handler: () => Promise<boolean>) => {
      passHumanCheck = handler;
      return () => undefined;
    }),
  };
});

const post = vi.fn();
// One client for the whole visit, as the provider keeps it.
const client = { post };
vi.mock('./AuthProvider', () => ({ useAuth: () => ({ client }) }));

afterEach(() => {
  post.mockReset();
});

describe('HumanCheck', () => {
  it('passes the check without a site key in this build and lets the lesson start', async () => {
    post.mockResolvedValue({ ok: true, data: { required: false } });
    shown();
    expect(onHumanCheck).toHaveBeenCalled();
    let passed: Promise<boolean> = Promise.resolve(false);
    act(() => {
      passed = passHumanCheck();
    });
    expect(await passed).toBe(true);
    expect(post).toHaveBeenCalledWith('/antibot/challenge', {});
  });

  it('says when the check did not go through and tries again on request', async () => {
    post.mockResolvedValueOnce({ ok: false, error: { kind: 'client', code: 'CHALLENGE_FAILED', status: 403, message: 'no' } });
    post.mockResolvedValueOnce({ ok: true, data: { required: false } });
    shown();
    let passed: Promise<boolean> = Promise.resolve(false);
    act(() => {
      passed = passHumanCheck();
    });
    expect(await screen.findByRole('alert')).toHaveTextContent(en['auth.challenge.failed']);
    fireEvent.click(screen.getByRole('button', { name: en['common.retry'] }));
    expect(await passed).toBe(true);
    expect(post).toHaveBeenCalledTimes(2);
  });

  it('answers that it was not passed when closed', async () => {
    post.mockReturnValue(new Promise(() => undefined));
    shown();
    let passed: Promise<boolean> = Promise.resolve(true);
    act(() => {
      passed = passHumanCheck();
    });
    expect(await screen.findByRole('dialog', { name: en['humanCheck.title'] })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: en['common.cancel'] }));
    expect(await passed).toBe(false);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});

import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { jsonResponse, renderApp } from '../test/utils';
import { API_URL } from '../lib/config';
import { onNotice } from '../lib/notice';
import { BookButton } from './BookButton';

/** A server that says which chapters of the road are in the book, and answers the book itself with `pdf`. */
function serve(chapters: number[], pdf: () => Promise<Response> = async () => new Response(new Blob(['%PDF-1.7']), { status: 200 })) {
  const fetch = vi.fn(async (url: string) => {
    const path = new URL(url, 'http://test').pathname;
    if (path.endsWith('/books/road')) return jsonResponse(200, { chapters });
    if (path.endsWith('/books/road.pdf')) return pdf();
    return jsonResponse(404, { code: 'NOT_FOUND', message: 'not found' });
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

/** The links the page clicked to save a file, with their names, instead of the browser following them. */
function catchSaves(): string[] {
  const names: string[] = [];
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    names.push(this.download);
  });
  Object.assign(URL, { createObjectURL: () => 'blob:book', revokeObjectURL: () => undefined });
  return names;
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Hevalo’s book on Learn', () => {
  it('saves the book of the chapters that are online when pressed', async () => {
    const fetch = serve([1, 2]);
    const saved = catchSaves();
    const notices: string[] = [];
    const stop = onNotice((text) => notices.push(text));
    renderApp(<BookButton />);
    const button = await screen.findByRole('button', { name: /Hevalo’s book/ });
    expect(button).toHaveAttribute('title', '2 chapters of the path, to keep or print: Hamo’s stories, the words and the grammar. Download the PDF.');
    fireEvent.click(button);
    await waitFor(() => expect(saved).toEqual(['Reya-Kurmanci-Pirtuka-Hevalo.pdf']));
    expect(fetch).toHaveBeenCalledWith(`${API_URL}/books/road.pdf?lang=en`);
    expect(notices).toEqual(['Hevalo’s book is in your downloads.']);
    stop();
  });

  it('says it is making the book while the server takes its time, and takes no second press meanwhile', async () => {
    let finish: (res: Response) => void = () => undefined;
    const fetch = serve([1], () => new Promise<Response>((resolve) => (finish = resolve)));
    const saved = catchSaves();
    const notices: string[] = [];
    const stop = onNotice((text) => notices.push(text));
    renderApp(<BookButton />);
    const button = await screen.findByRole('button', { name: /Hevalo’s book/ });
    fireEvent.click(button);
    await waitFor(() => expect(button).toHaveAttribute('aria-busy', 'true'));
    fireEvent.click(button);
    await waitFor(() => expect(notices).toEqual(['Making Hevalo’s book. It takes a few seconds.']), { timeout: 3000 });
    expect(fetch.mock.calls.filter(([url]) => String(url).includes('road.pdf'))).toHaveLength(1);
    await act(async () => finish(new Response(new Blob(['%PDF-1.7']), { status: 200 })));
    await waitFor(() => expect(saved).toEqual(['Reya-Kurmanci-Bes-1.pdf']));
    stop();
  });

  it('says so when the book does not come, and can be pressed again', async () => {
    serve([1, 2], async () => jsonResponse(429, { code: 'RATE_LIMITED', message: 'slow down' }));
    const saved = catchSaves();
    const notices: string[] = [];
    const stop = onNotice((text) => notices.push(text));
    renderApp(<BookButton />);
    const button = await screen.findByRole('button', { name: /Hevalo’s book/ });
    fireEvent.click(button);
    await waitFor(() => expect(notices).toEqual(['The book didn’t download. Try again in a moment.']));
    expect(saved).toEqual([]);
    expect(button).not.toHaveAttribute('aria-busy');
    stop();
  });

  it('is not there before any chapter is online', async () => {
    const fetch = serve([]);
    const { container } = renderApp(<BookButton />);
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });
});

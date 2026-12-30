import type { ReactNode } from 'react';
import { render, type RenderResult } from '@testing-library/react';
import { MemoryRouter, type InitialEntry } from 'react-router-dom';
import { I18nProvider } from '../i18n/I18nProvider';

/** Renders a tree inside the site's providers, in English, since jsdom reports `en-US` and nothing is stored. */
export function renderSite(ui: ReactNode, initialEntries: InitialEntry[] = ['/']): RenderResult {
  return render(
    <I18nProvider>
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </I18nProvider>,
  );
}

/** A JSON Response for stubbing fetch. */
export function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

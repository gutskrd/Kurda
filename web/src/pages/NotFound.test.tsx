import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { SiteRoutes } from '../App';
import { renderSite } from '../test/utils';

describe('an address that leads nowhere', () => {
  it('is not found, with the way back to its front page', async () => {
    renderSite(<SiteRoutes />, ['/nowhere']);
    expect(await screen.findByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back home' })).toHaveAttribute('href', '/');
  });
});

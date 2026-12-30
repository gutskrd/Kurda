import { afterEach, describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { About } from './About';
import { renderSite } from '../test/utils';

afterEach(() => localStorage.clear());

describe('About', () => {
  // The icons are used under a licence that asks to be named; the shop art and stickers are Hevalo's own.
  it('credits the work it uses, with each licence, and says the art is its own', () => {
    renderSite(<About />, ['/about']);
    expect(screen.getByRole('heading', { level: 2, name: 'Credits and licences' })).toBeInTheDocument();
    expect(screen.queryByText(/Vazirmatn/)).toBeNull();
    expect(screen.getByText(/Phosphor Icons \(MIT License\)/)).toBeInTheDocument();
    expect(screen.getByText(/backgrounds and icons, and the photo stickers, are made by Hevalo/)).toBeInTheDocument();
  });
});

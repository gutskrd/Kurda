import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { MessageBody } from './GameInviteCard';

const show = (ui: React.ReactNode) => render(<MemoryRouter>{ui}</MemoryRouter>);

describe('MessageBody', () => {
  it('turns a Stories link into a card that opens the game', () => {
    const id = '0b0c2c43-5a1e-4b1e-9b5e-6f1b2a3c4d5e';
    show(<MessageBody body={`read with me https://hevalo.app/app/games/stories?id=${id}`} />);
    const card = screen.getByRole('link', { name: 'Join a Stories game' });
    expect(card).toHaveAttribute('href', `/app/games/stories?id=${id}`);
    expect(screen.getByText('read with me')).toBeInTheDocument();
    expect(screen.getByText('Join game')).toBeInTheDocument();
  });

  it('says a game is no longer played where an old invite to it was, with nothing to press', () => {
    const id = '0b0c2c43-5a1e-4b1e-9b5e-6f1b2a3c4d5e';
    for (const game of ['dont-say', 'bluff']) {
      const shown = show(<MessageBody body={`come and play https://hevalo.app/app/games/${game}?id=${id}`} />);
      expect(screen.getByText('This game is no longer played.')).toBeInTheDocument();
      // The words written around the link stay; the dead address does not.
      expect(screen.getByText('come and play')).toBeInTheDocument();
      expect(screen.queryByRole('link')).toBeNull();
      expect(screen.queryByText(new RegExp(id))).toBeNull();
      shown.unmount();
    }
  });

  it('leaves text without a link as it is', () => {
    show(<MessageBody body="just words" />);
    expect(screen.getByText('just words')).toBeInTheDocument();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('lets what somebody wrote run in its own direction, whatever the page’s', () => {
    show(<MessageBody body="Sibê em Peyvok bilîzin?" />);
    expect(screen.getByText('Sibê em Peyvok bilîzin?')).toHaveAttribute('dir', 'auto');
  });

  it('turns a shared post into a card that opens it in the app, with the words sent beside it', () => {
    const id = '0b6f6b1e-3a7c-4c55-9a51-6f1f3f2a9d10';
    const shown = show(<MessageBody body={`Which word do you like most?\nhttps://hevalo.app/app/library/${id}`} />);
    const card = screen.getByRole('link', { name: 'Which word do you like most?, Open post' });
    expect(card).toHaveAttribute('href', `/app/library/${id}`);
    expect(screen.queryByText(/hevalo\.app/)).toBeNull();
    shown.unmount();
    show(<MessageBody body={`https://hevalo.app/app/dimen/${id}`} />);
    expect(screen.getByRole('link', { name: 'Open post' })).toHaveAttribute('href', `/app/dimen/${id}`);
  });

  it('names a day passed on, which opens only in the phone app', () => {
    show(<MessageBody body={'Look!\nhttps://hevalo.app/app/day/0b6f6b1e-3a7c-4c55-9a51-6f1f3f2a9d10'} />);
    expect(screen.getByText('A shared day')).toBeInTheDocument();
    expect(screen.queryByText(/hevalo\.app/)).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('leaves a look-alike post link on another site as words', () => {
    const id = '0b6f6b1e-3a7c-4c55-9a51-6f1f3f2a9d10';
    show(<MessageBody body={`https://elsewhere.example/app/library/${id}`} />);
    expect(screen.queryByRole('link')).toBeNull();
  });
});

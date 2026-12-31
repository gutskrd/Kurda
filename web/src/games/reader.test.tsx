import { afterEach, describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { AuthScope } from '../auth/AuthProvider';
import type { SessionUser } from '../lib/types';
import { renderApp } from '../test/utils';
import { useReader } from './reader';

const Languages = (): React.JSX.Element => <p>{useReader().join(' then ')}</p>;
const learner = (lessonLang: SessionUser['lessonLang']) => ({ user: { id: 'u', email: '', username: 'u', displayName: null, emailVerified: true, lessonLang } });

afterEach(() => localStorage.clear());

describe('useReader', () => {
  it('is the website’s language alone for a visitor and for a learner who learns through it', () => {
    renderApp(<Languages />);
    renderApp(
      <AuthScope value={learner('en')}>
        <Languages />
      </AuthScope>,
    );
    expect(screen.getAllByText('en')).toHaveLength(2);
  });

  it('adds the language a learner learns through when it is another', () => {
    renderApp(
      <AuthScope value={learner('tr')}>
        <Languages />
      </AuthScope>,
    );
    expect(screen.getByText('en then tr')).toBeInTheDocument();
  });
});

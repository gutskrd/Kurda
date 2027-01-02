// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
const phone = vi.hoisted(() => ({ OS: 'ios', Version: '27.2' }));
vi.mock('react-native', async () => {
  const native = (await import('../play/testing/native')) as unknown as { Platform: object };
  return {
    ...native,
    Platform: {
      ...native.Platform,
      get OS() {
        return phone.OS;
      },
      get Version() {
        return phone.Version;
      },
    },
  };
});
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('@react-native-menu/menu', () => ({ MenuView: ({ themeVariant }: { themeVariant: string }) => <i data-testid="menu">{themeVariant}</i> }));
import { cleanup, render, screen } from '@testing-library/react';
import { ActionMenu } from './ActionMenu.ios';
import { SignsOver, glassOver } from './ClearGlass';
import { PALETTES } from './palette';
import { DarkScheme, ThemeProvider, useTheme } from './ThemeProvider';

afterEach(cleanup);

const Sign = (): React.JSX.Element => <i data-testid="sign">{useTheme().colors.textPrimary}</i>;

/** The ink of a sign on glass over a pale page, in an app whose look is dark. */
function signOnPale(OS: string, Version: string): string | null {
  Object.assign(phone, { OS, Version });
  render(
    <ThemeProvider>
      <DarkScheme>
        <SignsOver ground="light">
          <Sign />
        </SignsOver>
      </DarkScheme>
    </ThemeProvider>,
  );
  return screen.getByTestId('sign').textContent;
}

describe('a sign on glass over a pale page in a dark app', () => {
  it('is dark where the glass shows the page', () => {
    expect(signOnPale('ios', '27.2')).toBe(PALETTES.light.textPrimary);
  });

  it.each([
    ['an iPhone whose glass turns dark by itself', 'ios', '26.5'],
    ['an Android phone', 'android', '36'],
  ])('stays as the app has it on %s', (_phone, OS, Version) => {
    expect(signOnPale(OS, Version)).toBe(PALETTES.dark.textPrimary);
  });
});

describe('the system’s own box or menu over a pale page in a dark app', () => {
  /** The look it is given there. */
  function lookOnPale(OS: string, Version: string, ground: 'light' | null): (string | null | undefined)[] {
    Object.assign(phone, { OS, Version });
    render(
      <ThemeProvider>
        <DarkScheme>
          <ActionMenu title="Page 1 of 2" actions={[]} cancel="Cancel" ground={ground}>
            {() => null}
          </ActionMenu>
        </DarkScheme>
      </ThemeProvider>,
    );
    return [glassOver(ground), screen.getByTestId('menu').textContent];
  }

  it('is light where its glass shows the page', () => {
    expect(lookOnPale('ios', '27.2', 'light')).toEqual(['light', 'light']);
  });

  it('is as the app is where the glass is dark by itself, and over a page without a ground of its own', () => {
    expect(lookOnPale('ios', '26.5', 'light')).toEqual([undefined, 'dark']);
    cleanup();
    expect(lookOnPale('ios', '27.2', null)).toEqual([undefined, 'dark']);
  });
});

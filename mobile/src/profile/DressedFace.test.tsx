// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
import { cleanup, screen } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { Text } from '../theme/Text';
import { DressedFace, wearsFrame } from './DressedFace';

patchReactNativeWeb({ reduceMotion: true });
afterEach(cleanup);

const icon = { sku: 'icon-made-caydan', assetKey: 'icons/made-08-caydan.png', url: '/cosmetics/icons/made-08-caydan.png', giftedBy: null };
const frame = { frameSku: 'frame-plus-tac', frameUrl: '/cosmetics/frames/plus-tac.png' };

it('lays the icon over the frame, never under it', async () => {
  renderWithProviders(
    <DressedFace look={{ ...frame, icon }}>
      <Text>face</Text>
    </DressedFace>,
  );
  const worn = await screen.findByLabelText('Profile icon');
  const ring = document.querySelector('img[src$="/cosmetics/small/frames/plus-tac.webp"]')!;
  expect(ring.compareDocumentPosition(worn) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it('draws only the face for someone who wears nothing', () => {
  renderWithProviders(
    <DressedFace look={{}}>
      <Text>face</Text>
    </DressedFace>,
  );
  expect(screen.getByText('face')).toBeTruthy();
  expect(document.querySelector('img')).toBeNull();
  expect([wearsFrame({}), wearsFrame({ frameSku: 'frame-x' }), wearsFrame(frame)]).toEqual([false, false, true]);
});

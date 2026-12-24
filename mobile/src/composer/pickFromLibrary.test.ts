import { expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('expo-file-system/legacy', () => ({ documentDirectory: null }));
vi.mock('expo-image-picker', () => ({
  launchImageLibraryAsync: vi.fn(async () => ({ canceled: false, assets: [{ uri: 'file:///a.jpg', mimeType: 'image/jpeg', width: 3, height: 4, fileSize: 90 }] })),
  UIImagePickerPreferredAssetRepresentationMode: { Compatible: 'compatible', Current: 'current' },
}));
import { launchImageLibraryAsync } from 'expo-image-picker';
import { pickFromLibrary } from './useComposerPictures';

it('takes the originals as they are, with what readyToSend needs to know', async () => {
  await expect(pickFromLibrary(3)).resolves.toEqual([{ uri: 'file:///a.jpg', contentType: 'image/jpeg', width: 3, height: 4, bytes: 90 }]);
  expect(launchImageLibraryAsync).toHaveBeenCalledWith(expect.objectContaining({ selectionLimit: 3, quality: 1, preferredAssetRepresentationMode: 'current' }));
});

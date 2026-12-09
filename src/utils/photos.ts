import { Alert, Platform } from 'react-native';
import {
  launchCamera,
  launchImageLibrary,
  type Asset,
  type ImagePickerResponse,
} from 'react-native-image-picker';
import type { UploadFile } from '../api/client';
import {
  ensureCameraPermission,
  ensurePhotoLibraryPermission,
} from './permissions';

// Photos are resized before upload so they finish quickly on mobile data. The server
// refuses HEIC, so iOS hands over library photos in a compatible format (JPEG); the
// camera always gives JPEG.
const PHOTO_OPTIONS = {
  mediaType: 'photo',
  quality: 0.8,
  maxWidth: 1600,
  maxHeight: 1600,
  assetRepresentationMode: 'compatible',
} as const;

/** A picker failure, with the picker's code (such as camera_unavailable). */
type PickerError = Error & { code?: string };

const pickerError = (result: ImagePickerResponse): PickerError | null => {
  if (result.didCancel) {
    return null;
  }
  if (result.errorCode) {
    return Object.assign(
      new Error(
        result.errorCode === 'camera_unavailable'
          ? 'This device has no camera available.'
          : result.errorMessage || 'Could not open the camera or photos.',
      ),
      { code: result.errorCode },
    );
  }
  return null;
};

// Resolves to an array of picker assets; empty when the person cancels.
export const takePhoto = async (): Promise<Asset[]> => {
  if (!(await ensureCameraPermission())) {
    return [];
  }
  const result = await launchCamera({
    ...PHOTO_OPTIONS,
    saveToPhotos: false,
    cameraType: 'back',
  });
  const error = pickerError(result);
  if (error) {
    throw error;
  }
  return result.assets || [];
};

export const choosePhotos = async ({
  limit = 1,
}: { limit?: number } = {}): Promise<Asset[]> => {
  if (!(await ensurePhotoLibraryPermission())) {
    return [];
  }
  const result = await launchImageLibrary({
    ...PHOTO_OPTIONS,
    selectionLimit: limit,
  });
  const error = pickerError(result);
  if (error) {
    throw error;
  }
  return result.assets || [];
};

// Shapes a picker asset as the { uri, name, type } file object FormData expects.
export const toUploadFile = (
  asset: Pick<Asset, 'uri' | 'fileName' | 'type'> | null | undefined,
  fallbackName = 'photo',
): UploadFile | null => {
  if (!asset?.uri) {
    return null;
  }
  let uri = String(asset.uri);
  if (Platform.OS === 'ios' && uri.startsWith('/')) {
    uri = `file://${uri}`;
  }
  const rawName =
    asset.fileName ||
    uri.split('/').pop()?.split('?')[0] ||
    `${fallbackName}_${Date.now()}.jpg`;
  const safeName = rawName.replace(/\.(heic|heif)$/i, '.jpg');
  const name = /\.(jpe?g|png|webp)$/i.test(safeName)
    ? safeName
    : `${safeName}.jpg`;
  const given = asset.type || '';
  const type = /^image\/(jpe?g|png|webp)$/i.test(given)
    ? given.replace('image/jpg', 'image/jpeg')
    : 'image/jpeg';
  return { uri, name, type };
};

/**
 * Asks whether to take a photo or choose from the library, then resolves to the picker's
 * assets (empty when the person cancels). With no camera on the device, offers the library.
 */
export const pickPhotos = ({
  title = 'Add photos',
  message,
  limit = 1,
}: { title?: string; message?: string; limit?: number } = {}) =>
  new Promise<Asset[]>(resolve => {
    const run = async (source: 'camera' | 'library') => {
      try {
        resolve(
          source === 'camera'
            ? await takePhoto()
            : await choosePhotos({ limit }),
        );
      } catch (error) {
        if ((error as PickerError | null)?.code === 'camera_unavailable') {
          Alert.alert(
            'No camera available',
            'Choose a photo from your library instead.',
            [
              { text: 'Cancel', style: 'cancel', onPress: () => resolve([]) },
              { text: 'Choose photo', onPress: () => run('library') },
            ],
            { cancelable: true, onDismiss: () => resolve([]) },
          );
          return;
        }
        Alert.alert(
          'Couldn’t get a photo',
          (error as Error | null)?.message || 'Please try again.',
        );
        resolve([]);
      }
    };
    Alert.alert(
      title,
      message,
      [
        { text: 'Take photo', onPress: () => run('camera') },
        {
          text: limit > 1 ? 'Choose from library' : 'Choose a photo',
          onPress: () => run('library'),
        },
        { text: 'Cancel', style: 'cancel', onPress: () => resolve([]) },
      ],
      { cancelable: true, onDismiss: () => resolve([]) },
    );
  });

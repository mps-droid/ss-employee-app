import { Alert, Platform } from 'react-native';
import {
  PERMISSIONS,
  RESULTS,
  check,
  openSettings,
  request,
  type Permission,
} from 'react-native-permissions';

const CAMERA = Platform.select({
  ios: PERMISSIONS.IOS.CAMERA,
  default: PERMISSIONS.ANDROID.CAMERA,
});

const askForSettings = (title: string, message: string) =>
  Alert.alert(title, message, [
    { text: 'Not now', style: 'cancel' },
    { text: 'Open settings', onPress: () => openSettings() },
  ]);

const ensure = async (
  permission: Permission,
  title: string,
  message: string,
): Promise<boolean> => {
  let status = await check(permission);
  if (status === RESULTS.DENIED) {
    status = await request(permission);
  }
  if (status === RESULTS.GRANTED || status === RESULTS.LIMITED) {
    return true;
  }
  if (status === RESULTS.BLOCKED) {
    askForSettings(title, message);
  }
  return false;
};

export const ensureCameraPermission = (): Promise<boolean> =>
  ensure(
    CAMERA,
    'Camera access is off',
    'Turn on camera access in Settings to take photos for attendance and jobs.',
  );

// Android's photo picker needs no permission; iOS asks for library access.
export const ensurePhotoLibraryPermission = (): Promise<boolean> =>
  Platform.OS === 'ios'
    ? ensure(
        PERMISSIONS.IOS.PHOTO_LIBRARY,
        'Photo access is off',
        'Turn on photo access in Settings to choose photos from your library.',
      )
    : Promise.resolve(true);

import {
  CommonActions,
  createNavigationContainerRef,
} from '@react-navigation/native';
import type { RootStackParamList } from './types';

export const navigationRef = createNavigationContainerRef<RootStackParamList>();

// Used outside React components, e.g. when the API reports an expired session.
export const resetTo = (routeName: keyof RootStackParamList) => {
  if (!navigationRef.isReady()) {
    return;
  }
  navigationRef.dispatch(
    CommonActions.reset({ index: 0, routes: [{ name: routeName }] }),
  );
};

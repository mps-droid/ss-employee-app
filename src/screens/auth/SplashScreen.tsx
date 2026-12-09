import React, { useEffect } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import images from '../../assets/images';
import { refreshProfile } from '../../api/account';
import { restoreSession } from '../../api/session';
import type { RootScreenProps } from '../../navigation/types';
import { colors } from '../../theme';
import { logError } from '../../utils/feedback';

// Shows the logo while the saved sign-in is read, then moves on straight away.
export default function SplashScreen({
  navigation,
}: RootScreenProps<'Welcome'>) {
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let next: 'Login' | 'Tabs' = 'Login';
      try {
        if (await restoreSession()) {
          next = 'Tabs';
          // Roles may have changed since the last start; the tabs follow when it answers.
          refreshProfile().catch(error => logError('profile', error));
        }
      } catch (error) {
        logError('splash', error);
      }
      if (!cancelled) {
        navigation.replace(next);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [navigation]);

  return (
    <View style={styles.container}>
      <Image
        source={images.logo}
        style={styles.logo}
        resizeMode="contain"
        accessibilityLabel="Social Sanitation"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  // iOS sets a local image's pixel height by default, which overrides aspectRatio.
  logo: {
    width: '64%',
    maxWidth: 320,
    height: undefined,
    aspectRatio: 960 / 558,
  },
});

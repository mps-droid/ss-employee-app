import React, { useCallback, useState } from 'react';
import {
  Alert,
  Image,
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CommonActions, useFocusEffect } from '@react-navigation/native';
import {
  BriefcaseBusiness,
  FileText,
  Info,
  Lock,
  LogOut,
  Mail,
  Pencil,
  Phone,
  Trash2,
  UserRound,
  type LucideIcon,
} from '../../components/icons';
import { refreshProfile, signOut } from '../../api/account';
import { api } from '../../api/client';
import { endpoints } from '../../api/endpoints';
import { clearSession } from '../../api/session';
import {
  AppText,
  IconButton,
  ListRow,
  ScreenTitle,
  TAB_EDGES,
} from '../../components';
import { roleNames } from '../../constants/roles';
import { useUser } from '../../hooks/useSession';
import type { TabScreenProps } from '../../navigation/types';
import { colors, layout, radius, space } from '../../theme';
import { errorMessage, logError, notify } from '../../utils/feedback';

// Apple asks for the privacy policy to be reachable from inside the app.
const PRIVACY_POLICY_URL = 'https://socialsanitation.com/privacy-policy';

interface DetailRowProps {
  icon: LucideIcon;
  label: string;
  value?: string | null;
}

const DetailRow = ({ icon: Icon, label, value }: DetailRowProps) => (
  <View style={styles.detail}>
    <Icon size={18} color={colors.mutedForeground} />
    <View style={styles.detailText}>
      <AppText variant="caption">{label}</AppText>
      <AppText variant="bodyStrong">{value || 'Not set'}</AppText>
    </View>
  </View>
);

export default function ProfileScreen({
  navigation,
}: TabScreenProps<'Profile'>) {
  const user = useUser();
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      await refreshProfile();
    } catch (e) {
      logError('profile', e);
    }
  }, []);

  // Read again on every visit, so a new name or new roles from the office show.
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const goToLogin = () =>
    navigation.dispatch(
      CommonActions.reset({ index: 0, routes: [{ name: 'Login' }] }),
    );

  const logOut = () =>
    Alert.alert(
      'Log out?',
      'You’ll need your email and password to log back in.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Log out',
          style: 'destructive',
          onPress: async () => {
            await signOut();
            goToLogin();
          },
        },
      ],
    );

  const deleteAccount = () =>
    Alert.alert(
      'Delete your account?',
      'Your account will be closed and you will be logged out. You can’t undo this from the app.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete account',
          style: 'destructive',
          onPress: async () => {
            try {
              await api.delete(endpoints.account, {});
              await clearSession();
              goToLogin();
            } catch (e) {
              notify.error(errorMessage(e, 'Could not delete the account.'));
            }
          },
        },
      ],
    );

  return (
    <SafeAreaView edges={TAB_EDGES} style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        <ScreenTitle
          eyebrow="Profile"
          title={user?.name || 'Your profile'}
          right={
            <IconButton
              icon={Pencil}
              label="Edit profile"
              onPress={() => navigation.navigate('EditProfile')}
              style={styles.edit}
            />
          }
        />

        <View style={styles.stack}>
          <View style={styles.card}>
            {user?.image_url ? (
              <Image
                source={{ uri: user.image_url }}
                style={styles.avatar}
                accessibilityLabel="Your photo"
              />
            ) : (
              <View style={[styles.avatar, styles.avatarEmpty]}>
                <UserRound size={28} color={colors.mutedForeground} />
              </View>
            )}
            <DetailRow icon={Mail} label="Email" value={user?.email} />
            <DetailRow icon={Phone} label="Phone" value={user?.mobile} />
            <DetailRow
              icon={BriefcaseBusiness}
              label={(user?.roles?.length ?? 0) > 1 ? 'Roles' : 'Role'}
              value={roleNames(user)}
            />
          </View>

          <View style={styles.group}>
            <ListRow
              icon={Info}
              label="About Social Sanitation"
              onPress={() => navigation.navigate('About')}
            />
            <View style={styles.divider} />
            <ListRow
              icon={FileText}
              label="Privacy policy"
              onPress={() =>
                Linking.openURL(PRIVACY_POLICY_URL).catch(() =>
                  notify.error('Could not open the privacy policy.'),
                )
              }
            />
            <View style={styles.divider} />
            <ListRow
              icon={Lock}
              label="Change password"
              onPress={() => navigation.navigate('ChangePassword')}
            />
          </View>

          <View style={styles.group}>
            <ListRow
              icon={LogOut}
              label="Log out"
              onPress={logOut}
              showChevron={false}
            />
            <View style={styles.divider} />
            <ListRow
              icon={Trash2}
              label="Delete account"
              destructive
              onPress={deleteAccount}
              showChevron={false}
            />
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: {
    flexGrow: 1,
    gap: space.xl,
    paddingHorizontal: layout.gutter,
    paddingTop: space.lg,
    paddingBottom: space.xl,
  },
  stack: { gap: space.lg },
  card: {
    gap: space.md,
    padding: space.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.muted,
  },
  avatarEmpty: { alignItems: 'center', justifyContent: 'center' },
  detail: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  detailText: { flex: 1, gap: 2 },
  group: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  divider: { height: 1, backgroundColor: colors.border },
  edit: { borderWidth: 1, borderColor: colors.border },
});

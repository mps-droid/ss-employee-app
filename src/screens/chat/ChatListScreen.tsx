import React, { useCallback, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { MessagesSquare, Users } from '../../components/icons';
import { api, isSessionEnded, readItems } from '../../api/client';
import { endpoints } from '../../api/endpoints';
import {
  AppText,
  EmptyState,
  Loader,
  ScreenTitle,
  TAB_EDGES,
} from '../../components';
import type { TabScreenProps } from '../../navigation/types';
import { colors, layout, radius, space } from '../../theme';
import type { ChatGroup } from '../../types/chat';
import { formatClock, formatDate, todayInEastern } from '../../utils/date';
import { errorMessage } from '../../utils/feedback';

// Today's messages show their time; older ones their date.
const lastWhen = (value: string | number) => {
  const date = formatDate(value);
  const [month, day, year] = date.split('/');
  return `${year}-${month}-${day}` === todayInEastern()
    ? formatClock(value)
    : date;
};

export default function ChatListScreen({ navigation }: TabScreenProps<'Chat'>) {
  const [groups, setGroups] = useState<ChatGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const { data } = await api.get(endpoints.groups);
      setGroups(readItems<ChatGroup>(data));
      setError('');
    } catch (e) {
      if (!isSessionEnded(e)) {
        setError(errorMessage(e, 'Could not load your group chats.'));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  let empty;
  if (loading) {
    empty = <Loader label="Loading chats…" />;
  } else if (error) {
    empty = (
      <EmptyState
        icon={MessagesSquare}
        title="Couldn’t load chats"
        message={error}
        actionLabel="Try again"
        onAction={() => {
          setLoading(true);
          load();
        }}
      />
    );
  } else {
    empty = (
      <EmptyState
        icon={MessagesSquare}
        title="No group chats yet"
        message="Each visit has a group chat, and the office can add you to teams."
      />
    );
  }

  return (
    <SafeAreaView edges={TAB_EDGES} style={styles.screen}>
      <FlatList
        data={loading ? [] : groups}
        keyExtractor={(item, index) => String(item?.id ?? index)}
        ListHeaderComponent={
          <ScreenTitle
            eyebrow="Chat"
            title="Group chats"
            style={styles.title}
          />
        }
        ListEmptyComponent={empty}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={colors.foreground}
            colors={[colors.foreground]}
          />
        }
        renderItem={({ item, index }) => {
          const lastAt = item?.last_message_time;
          const unread = Number(item?.unread_count) || 0;
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Open ${item?.name || 'group'} chat${
                unread ? `, ${unread} unread` : ''
              }`}
              onPress={() =>
                navigation.navigate('ChatThread', {
                  groupId: item?.id,
                  title: item?.name,
                })
              }
              style={({ pressed }) => [
                styles.row,
                index > 0 && styles.rowBorder,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.avatar}>
                <Users size={22} color={colors.foreground} />
              </View>
              <View style={styles.text}>
                <AppText variant="subtitle" numberOfLines={1}>
                  {item?.name || 'Group'}
                </AppText>
                <AppText variant="small" numberOfLines={1}>
                  {item?.last_message
                    ? `${
                        item.last_message_by ? `${item.last_message_by}: ` : ''
                      }${item.last_message}`
                    : 'No messages yet'}
                </AppText>
              </View>
              <View style={styles.meta}>
                {lastAt ? (
                  <AppText variant="caption">{lastWhen(lastAt)}</AppText>
                ) : null}
                {unread ? (
                  <View style={styles.badge}>
                    <AppText variant="caption" color={colors.primaryForeground}>
                      {unread > 99 ? '99+' : unread}
                    </AppText>
                  </View>
                ) : null}
              </View>
            </Pressable>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, paddingBottom: space.xl },
  title: {
    paddingHorizontal: layout.gutter,
    paddingTop: space.lg,
    paddingBottom: space.lg,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 72,
    paddingHorizontal: layout.gutter,
    paddingVertical: space.sm,
  },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  pressed: { backgroundColor: colors.surface },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: radius.lg,
    backgroundColor: colors.brandWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: 2 },
  meta: { alignItems: 'flex-end', gap: 4 },
  badge: {
    minWidth: 22,
    height: 22,
    paddingHorizontal: 6,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
});

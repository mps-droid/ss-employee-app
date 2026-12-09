import React, { useCallback } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';
import { SwipeListView } from 'react-native-swipe-list-view';
import { BellOff, Check, CheckCheck } from '../../components/icons';
import { api, readPage } from '../../api/client';
import { endpoints } from '../../api/endpoints';
import {
  AppText,
  EmptyState,
  Header,
  IconButton,
  Loader,
  Screen,
} from '../../components';
import { colors, radius, space } from '../../theme';
import usePaged from '../../hooks/usePaged';
import type { AppNotification } from '../../types/notifications';
import { formatDateTime } from '../../utils/date';
import { errorMessage, notify } from '../../utils/feedback';

const ACTION_WIDTH = 96;

/**
 * Notifications are marked as read (the API has no delete). Swipe a notification left
 * to mark it read, or use the header button to mark them all.
 */
export default function NotificationsScreen() {
  const fetchPage = useCallback(async (page: number) => {
    const { data } = await api.get(endpoints.notifications, {
      page,
      limit: 20,
    });
    return readPage<AppNotification>(data);
  }, []);
  const list = usePaged(fetchPage, {
    fallback: 'Could not load notifications.',
  });
  const { items, setItems, loading, error } = list;

  const markRead = async (id: number) => {
    try {
      await api.post(endpoints.readNotification(id), {});
      setItems(current => current.filter(item => item?.id !== id));
    } catch (e) {
      notify.error(errorMessage(e, 'Could not mark it as read.'));
    }
  };

  const markAllRead = () =>
    Alert.alert('Mark all as read?', 'This clears your notification list.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Mark all read',
        onPress: async () => {
          try {
            await api.post(endpoints.readAllNotifications, {});
            setItems([]);
            notify.success('All notifications marked as read');
          } catch (e) {
            notify.error(errorMessage(e, 'Could not mark them as read.'));
          }
        },
      },
    ]);

  let body;
  if (loading) {
    body = <Loader fill label="Loading notifications…" />;
  } else if (error) {
    body = (
      <EmptyState
        icon={BellOff}
        title="Couldn’t load notifications"
        message={error}
        actionLabel="Try again"
        onAction={list.retry}
      />
    );
  } else if (!items.length) {
    body = (
      <EmptyState
        icon={BellOff}
        title="You’re all caught up"
        message="News about your visits, supplies and leave appears here."
      />
    );
  } else {
    body = (
      <SwipeListView
        data={items}
        keyExtractor={(item, index) => String(item?.id ?? index)}
        contentContainerStyle={styles.list}
        disableRightSwipe
        rightOpenValue={-ACTION_WIDTH}
        onEndReached={list.loadMore}
        onEndReachedThreshold={0.4}
        ListFooterComponent={
          list.loadingMore ? (
            <ActivityIndicator color={colors.foreground} style={styles.more} />
          ) : undefined
        }
        refreshControl={
          <RefreshControl
            refreshing={list.refreshing}
            onRefresh={list.refresh}
            tintColor={colors.foreground}
            colors={[colors.foreground]}
          />
        }
        renderItem={({ item }) => (
          <View style={styles.item}>
            {item?.title ? (
              <AppText variant="bodyStrong">{item.title}</AppText>
            ) : null}
            {item?.body ? <AppText variant="body">{item.body}</AppText> : null}
            <AppText variant="caption">
              {formatDateTime(item?.created_at)}
            </AppText>
          </View>
        )}
        renderHiddenItem={({ item }) => (
          <View style={styles.hidden}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Mark as read"
              onPress={() => markRead(item?.id)}
              style={styles.action}
            >
              <Check size={20} color={colors.primaryForeground} />
              <AppText variant="caption" color={colors.primaryForeground}>
                Mark read
              </AppText>
            </Pressable>
          </View>
        )}
      />
    );
  }

  return (
    <Screen
      padded={false}
      header={
        <Header
          title="Notifications"
          right={
            items.length ? (
              <IconButton
                icon={CheckCheck}
                label="Mark all as read"
                onPress={markAllRead}
              />
            ) : null
          }
        />
      }
    >
      {body}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: space.lg, gap: space.sm },
  item: {
    gap: space.xxs,
    padding: space.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
  },
  hidden: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'flex-end',
    borderRadius: radius.lg,
    backgroundColor: colors.primary,
    overflow: 'hidden',
  },
  more: { paddingVertical: space.lg },
  action: {
    width: ACTION_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
});

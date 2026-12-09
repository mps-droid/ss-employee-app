import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import {
  Bell,
  ClipboardList,
  PackageOpen,
  SearchX,
  Users,
} from '../../components/icons';
import images from '../../assets/images';
import { api, readItems, readPage } from '../../api/client';
import { endpoints } from '../../api/endpoints';
import {
  EmptyState,
  IconButton,
  ListRow,
  Loader,
  ScreenTitle,
  SegmentedControl,
  StatTile,
  TAB_EDGES,
  TextField,
} from '../../components';
import { useCapabilities, useUser } from '../../hooks/useSession';
import usePaged from '../../hooks/usePaged';
import type { TabScreenProps } from '../../navigation/types';
import { colors, layout, radius, space } from '../../theme';
import type { VisitRow } from '../../types/visits';
import { formatDay, todayInEastern } from '../../utils/date';
import { logError } from '../../utils/feedback';
import VisitCard from './VisitCard';

type Tab = 'UPCOMING' | 'COMPLETED';

const TABS: ReadonlyArray<{ value: Tab; label: string }> = [
  { value: 'UPCOMING', label: 'Upcoming' },
  { value: 'COMPLETED', label: 'Past' },
];

const PAGE_SIZE = 20;

// The search waits for a pause in typing, so each letter doesn't send a request.
function useDebounced<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

interface Counts {
  today: number | null;
  completed: number | null;
}

export default function VisitsScreen({ navigation }: TabScreenProps<'Visits'>) {
  const user = useUser();
  const can = useCapabilities();
  const [tab, setTab] = useState<Tab>('UPCOMING');
  const [search, setSearch] = useState('');
  const query = useDebounced(search.trim(), 400);
  const [counts, setCounts] = useState<Counts>({
    today: null,
    completed: null,
  });

  const fetchPage = useCallback(
    async (page: number) => {
      const { data } = await api.get(endpoints.visits, {
        booking_status: tab,
        search: query,
        page,
        limit: PAGE_SIZE,
      });
      return readPage<VisitRow>(data);
    },
    [tab, query],
  );
  const list = usePaged(fetchPage, {
    fallback: 'Could not load your visits.',
  });

  const loadCounts = useCallback(async () => {
    const [today, completed] = await Promise.allSettled([
      api.get(endpoints.todaysVisits),
      api.get(endpoints.completedVisits, { limit: 1 }),
    ]);
    setCounts({
      today:
        today.status === 'fulfilled'
          ? readItems(today.value.data).length
          : null,
      completed:
        completed.status === 'fulfilled'
          ? readPage(completed.value.data).total
          : null,
    });
    [today, completed]
      .filter(result => result.status === 'rejected')
      .forEach(result => logError('visit counts', result.reason));
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadCounts();
    }, [loadCounts]),
  );

  const refresh = () => {
    loadCounts();
    return list.refresh();
  };

  const showSupplies = can.supervisor || can.cleaner;

  const header = (
    <View style={styles.header}>
      <View style={styles.brandRow}>
        <Image
          source={images.logo}
          style={styles.logo}
          resizeMode="contain"
          accessibilityLabel="Social Sanitation"
        />
        <IconButton
          icon={Bell}
          label="Notifications"
          onPress={() => navigation.navigate('Notifications')}
        />
      </View>
      <ScreenTitle eyebrow={formatDay(todayInEastern())} title="My visits" />
      <View style={styles.stats}>
        <StatTile label="Today" value={counts.today ?? '–'} />
        <StatTile label="Completed" value={counts.completed ?? '–'} />
      </View>
      {can.supervisor || showSupplies ? (
        <View style={styles.group}>
          {can.supervisor ? (
            <ListRow
              icon={Users}
              label="Crew schedule"
              description="Who is coming to the visits you supervise"
              onPress={() => navigation.navigate('CrewSchedule')}
            />
          ) : null}
          {can.supervisor && showSupplies ? (
            <View style={styles.divider} />
          ) : null}
          {showSupplies ? (
            <ListRow
              icon={PackageOpen}
              label="Supplies and equipment"
              description="Requests and the office’s answers"
              onPress={() => navigation.navigate('SupplyRequests')}
            />
          ) : null}
        </View>
      ) : null}
      <SegmentedControl options={TABS} value={tab} onChange={setTab} />
      <TextField
        value={search}
        onChangeText={setSearch}
        placeholder="Search by visit, client or number"
        accessibilityLabel="Search visits"
        returnKeyType="search"
        autoCorrect={false}
        clearButtonMode="while-editing"
      />
    </View>
  );

  const renderEmpty = () => {
    if (list.loading) {
      return <Loader label="Loading your visits…" />;
    }
    if (list.error) {
      return (
        <EmptyState
          icon={ClipboardList}
          title="Couldn’t load your visits"
          message={list.error}
          actionLabel="Try again"
          onAction={list.retry}
        />
      );
    }
    if (query) {
      return (
        <EmptyState
          icon={SearchX}
          title="No matching visits"
          message={`Nothing matches “${query}”.`}
        />
      );
    }
    return (
      <EmptyState
        icon={ClipboardList}
        title={tab === 'UPCOMING' ? 'No upcoming visits' : 'No past visits yet'}
        message={
          tab === 'UPCOMING'
            ? 'Visits appear here when the office puts you on the crew.'
            : 'Visits you have worked are listed here.'
        }
      />
    );
  };

  return (
    <SafeAreaView edges={TAB_EDGES} style={styles.screen}>
      <FlatList
        data={list.items}
        keyExtractor={(visit, index) => String(visit?.id ?? index)}
        renderItem={({ item }) => (
          <VisitCard
            visit={item}
            userId={user?.id}
            onPress={() => navigation.navigate('Visit', { visitId: item.id })}
          />
        )}
        ListHeaderComponent={header}
        ListEmptyComponent={renderEmpty()}
        ListFooterComponent={
          list.loadingMore ? (
            <ActivityIndicator color={colors.foreground} style={styles.more} />
          ) : undefined
        }
        ItemSeparatorComponent={Separator}
        onEndReached={list.loadMore}
        onEndReachedThreshold={0.4}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={list.refreshing}
            onRefresh={refresh}
            tintColor={colors.foreground}
            colors={[colors.foreground]}
          />
        }
      />
    </SafeAreaView>
  );
}

const Separator = () => <View style={styles.separator} />;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: {
    flexGrow: 1,
    paddingHorizontal: layout.gutter,
    paddingBottom: space.xl,
  },
  header: { gap: space.lg, paddingTop: space.xs, paddingBottom: space.lg },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  // iOS sets a local image's pixel height by default, which overrides aspectRatio.
  logo: { width: 120, height: undefined, aspectRatio: 960 / 558 },
  stats: { flexDirection: 'row', gap: space.sm },
  group: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  divider: { height: 1, backgroundColor: colors.border },
  separator: { height: space.sm },
  more: { paddingVertical: space.lg },
});

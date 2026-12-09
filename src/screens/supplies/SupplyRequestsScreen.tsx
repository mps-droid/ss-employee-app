import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';
import { PackageOpen, Plus } from '../../components/icons';
import { api, readItems, readPage } from '../../api/client';
import { endpoints, type Id } from '../../api/endpoints';
import {
  AppText,
  Button,
  ChipGroup,
  EmptyState,
  Header,
  Loader,
  Screen,
} from '../../components';
import { SUPPLY_STATUS } from '../../constants/statuses';
import useLoad from '../../hooks/useLoad';
import usePaged from '../../hooks/usePaged';
import type { RootScreenProps } from '../../navigation/types';
import { colors, layout, space } from '../../theme';
import type { SupplyRequest } from '../../types/supplies';
import SupplyCard from './SupplyCard';

type Navigation = RootScreenProps<'SupplyRequests'>['navigation'];

const STATUS_FILTERS = [
  { value: 'all', label: 'All' },
  { value: SUPPLY_STATUS.WAITING, label: 'Waiting' },
  { value: SUPPLY_STATUS.GRANTED, label: 'Granted' },
  { value: SUPPLY_STATUS.DECLINED, label: 'Declined' },
  { value: SUPPLY_STATUS.RECEIVED, label: 'Received' },
  { value: SUPPLY_STATUS.PARTLY_RECEIVED, label: 'Partly received' },
  { value: SUPPLY_STATUS.NOT_RECEIVED, label: 'Not received' },
  { value: SUPPLY_STATUS.CANCELLED, label: 'Cancelled' },
];

const KIND_FILTERS = [
  { value: 'all', label: 'Both' },
  { value: 'supply', label: 'Supplies' },
  { value: 'equipment', label: 'Equipment' },
];

const Separator = () => <View style={styles.separator} />;

const refreshControl = (refreshing: boolean, onRefresh: () => void) => (
  <RefreshControl
    refreshing={refreshing}
    onRefresh={onRefresh}
    tintColor={colors.foreground}
    colors={[colors.foreground]}
  />
);

interface VisitRequestsProps {
  navigation: Navigation;
  visitId: Id;
  title?: string;
  canAsk?: boolean;
}

// One visit's requests, with the button to ask for more.
function VisitRequests({
  navigation,
  visitId,
  title,
  canAsk,
}: VisitRequestsProps) {
  const load = useCallback(async () => {
    const { data } = await api.get(endpoints.visitSupplyRequests(visitId));
    return readItems<SupplyRequest>(data);
  }, [visitId]);
  const { data, loading, refreshing, error, refresh, retry } = useLoad(load, {
    fallback: 'Could not load the requests.',
  });

  const ask = () => navigation.navigate('AskSupplies', { visitId, title });

  let empty;
  if (loading) {
    empty = <Loader label="Loading requests…" />;
  } else if (error) {
    empty = (
      <EmptyState
        icon={PackageOpen}
        title="Couldn’t load the requests"
        message={error}
        actionLabel="Try again"
        onAction={retry}
      />
    );
  } else {
    empty = (
      <EmptyState
        icon={PackageOpen}
        title="No requests for this visit"
        message={
          canAsk
            ? 'Ask the office for supplies or equipment this visit needs.'
            : undefined
        }
      />
    );
  }

  return (
    <Screen
      padded={false}
      header={<Header title="Supplies and equipment" />}
      footer={
        canAsk ? (
          <Button title="Ask for supplies" icon={Plus} onPress={ask} />
        ) : null
      }
    >
      <FlatList
        data={loading || error ? [] : data || []}
        keyExtractor={item => String(item.id)}
        renderItem={({ item }) => (
          <SupplyCard
            request={item}
            onPress={() =>
              navigation.navigate('SupplyRequest', { requestId: item.id })
            }
          />
        )}
        ListHeaderComponent={
          title ? (
            <AppText variant="small" style={styles.listHead}>
              {title}
            </AppText>
          ) : undefined
        }
        ListEmptyComponent={empty}
        ItemSeparatorComponent={Separator}
        contentContainerStyle={styles.content}
        refreshControl={refreshControl(refreshing, refresh)}
      />
    </Screen>
  );
}

// Every request the employee can see: their own, and a supervisor's crews'.
function AllRequests({ navigation }: { navigation: Navigation }) {
  const [status, setStatus] = useState('all');
  const [kind, setKind] = useState('all');

  const fetchPage = useCallback(
    async (page: number) => {
      const { data } = await api.get(endpoints.supplyRequests, {
        status: status === 'all' ? undefined : status,
        kind: kind === 'all' ? undefined : kind,
        page,
        limit: 20,
      });
      return readPage<SupplyRequest>(data);
    },
    [status, kind],
  );
  const list = usePaged(fetchPage, {
    fallback: 'Could not load the requests.',
  });

  let empty;
  if (list.loading) {
    empty = <Loader label="Loading requests…" />;
  } else if (list.error) {
    empty = (
      <EmptyState
        icon={PackageOpen}
        title="Couldn’t load the requests"
        message={list.error}
        actionLabel="Try again"
        onAction={list.retry}
      />
    );
  } else {
    empty = (
      <EmptyState
        icon={PackageOpen}
        title="No requests here"
        message="Ask for supplies or equipment from a visit’s page."
      />
    );
  }

  return (
    <Screen padded={false} header={<Header title="Supplies and equipment" />}>
      <FlatList
        data={list.items}
        keyExtractor={item => String(item.id)}
        renderItem={({ item }) => (
          <SupplyCard
            request={item}
            showVisit
            onPress={() =>
              navigation.navigate('SupplyRequest', { requestId: item.id })
            }
          />
        )}
        ListHeaderComponent={
          <View style={styles.filters}>
            <ChipGroup
              label="Kind"
              options={KIND_FILTERS}
              value={kind}
              onChange={setKind}
            />
            <ChipGroup
              label="Status"
              options={STATUS_FILTERS}
              value={status}
              onChange={setStatus}
              scroll
            />
          </View>
        }
        ListEmptyComponent={empty}
        ListFooterComponent={
          list.loadingMore ? (
            <ActivityIndicator color={colors.foreground} style={styles.more} />
          ) : undefined
        }
        ItemSeparatorComponent={Separator}
        onEndReached={list.loadMore}
        onEndReachedThreshold={0.4}
        contentContainerStyle={styles.content}
        refreshControl={refreshControl(list.refreshing, list.refresh)}
      />
    </Screen>
  );
}

/**
 * Supply and equipment requests. From a visit: that visit's requests and Ask for supplies.
 * From My visits: every request the employee can see, filtered by status and kind.
 */
export default function SupplyRequestsScreen({
  navigation,
  route,
}: RootScreenProps<'SupplyRequests'>) {
  const { visitId, title, canAsk } = route.params || {};
  return visitId ? (
    <VisitRequests
      navigation={navigation}
      visitId={visitId}
      title={title}
      canAsk={canAsk}
    />
  ) : (
    <AllRequests navigation={navigation} />
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    paddingHorizontal: layout.gutter,
    paddingVertical: space.lg,
  },
  listHead: { marginBottom: space.md },
  filters: { gap: space.sm, marginBottom: space.lg },
  separator: { height: space.sm },
  more: { paddingVertical: space.lg },
});

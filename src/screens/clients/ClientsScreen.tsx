import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Bell,
  Building,
  ChevronRight,
  Mail,
  Phone,
  Plus,
  SearchX,
} from '../../components/icons';
import { api, readPage } from '../../api/client';
import { endpoints } from '../../api/endpoints';
import {
  AppText,
  Card,
  EmptyState,
  IconButton,
  Loader,
  ScreenTitle,
  StatusPill,
  TAB_EDGES,
  TextField,
} from '../../components';
import { useCapabilities } from '../../hooks/useSession';
import usePaged from '../../hooks/usePaged';
import type { TabScreenProps } from '../../navigation/types';
import { colors, layout, space } from '../../theme';
import type { ClientSource, StaffClient } from '../../types/clients';

const SOURCE: Record<ClientSource, string> = {
  office: 'From the office',
  added: 'Added by you',
  moved: 'Moved to you',
};

const useDebounced = <T,>(value: T, ms: number) => {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
};

interface ClientRowProps {
  client: StaffClient;
  onPress: () => void;
}

function ClientRow({ client, onPress }: ClientRowProps) {
  const source = client.source ? SOURCE[client.source] : null;
  return (
    <Card
      onPress={onPress}
      accessibilityLabel={`Open ${client.name || 'Client'}`}
    >
      <View style={styles.row}>
        <View style={styles.text}>
          <AppText variant="subtitle" numberOfLines={1}>
            {client.name || 'Client'}
          </AppText>
          {client.email ? (
            <View style={styles.inline}>
              <Mail size={14} color={colors.mutedForeground} />
              <AppText variant="small" numberOfLines={1} style={styles.flex}>
                {client.email}
              </AppText>
            </View>
          ) : null}
          {client.phone ? (
            <View style={styles.inline}>
              <Phone size={14} color={colors.mutedForeground} />
              <AppText variant="small">{client.phone}</AppText>
            </View>
          ) : null}
          <View style={styles.pills}>
            {client.client_type ? (
              <StatusPill label={client.client_type} tone="neutral" />
            ) : null}
            {source ? <StatusPill label={source} tone="info" /> : null}
          </View>
        </View>
        <ChevronRight size={20} color={colors.mutedForeground} />
      </View>
    </Card>
  );
}

/**
 * A BDM's or salesperson's clients: the ones the office gave them and the ones they added.
 * Each opens the client's page, where the client flow runs.
 */
export default function ClientsScreen({
  navigation,
}: TabScreenProps<'Clients'>) {
  const can = useCapabilities();
  const [search, setSearch] = useState('');
  const query = useDebounced(search.trim(), 400);

  const fetchPage = useCallback(
    async (page: number) => {
      const { data } = await api.get(endpoints.clients, {
        search: query,
        page,
        limit: 20,
      });
      return readPage<StaffClient>(data);
    },
    [query],
  );
  const list = usePaged(fetchPage, {
    fallback: 'Could not load your clients.',
  });

  const header = (
    <View style={styles.header}>
      <ScreenTitle
        eyebrow={can.bdm ? 'Business development' : 'Sales'}
        title="My clients"
        right={
          <View style={styles.actions}>
            <IconButton
              icon={Bell}
              label="Notifications"
              onPress={() => navigation.navigate('Notifications')}
            />
            <IconButton
              icon={Plus}
              label="Add a client"
              onPress={() => navigation.navigate('ClientForm')}
              style={styles.add}
            />
          </View>
        }
      />
      <TextField
        value={search}
        onChangeText={setSearch}
        placeholder="Search by name, email or phone"
        accessibilityLabel="Search clients"
        returnKeyType="search"
        autoCorrect={false}
        clearButtonMode="while-editing"
      />
    </View>
  );

  let empty;
  if (list.loading) {
    empty = <Loader label="Loading your clients…" />;
  } else if (list.error) {
    empty = (
      <EmptyState
        icon={Building}
        title="Couldn’t load your clients"
        message={list.error}
        actionLabel="Try again"
        onAction={list.retry}
      />
    );
  } else if (query) {
    empty = (
      <EmptyState
        icon={SearchX}
        title="No matching clients"
        message={`Nothing matches “${query}”.`}
      />
    );
  } else {
    empty = (
      <EmptyState
        icon={Building}
        title="No clients yet"
        message="Clients the office gives you, and clients you add, appear here."
        actionLabel="Add a client"
        onAction={() => navigation.navigate('ClientForm')}
      />
    );
  }

  return (
    <SafeAreaView edges={TAB_EDGES} style={styles.screen}>
      <FlatList
        data={list.items}
        keyExtractor={item => String(item.id)}
        renderItem={({ item }) => (
          <ClientRow
            client={item}
            onPress={() =>
              navigation.navigate('Client', {
                clientId: item.id,
                name: item.name,
              })
            }
          />
        )}
        ListHeaderComponent={header}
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
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={list.refreshing}
            onRefresh={list.refresh}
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
  header: { gap: space.lg, paddingTop: space.lg, paddingBottom: space.lg },
  actions: { flexDirection: 'row', gap: space.xxs },
  add: { borderWidth: 1, borderColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  text: { flex: 1, gap: space.xxs },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  flex: { flex: 1 },
  pills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.xs,
    marginTop: 2,
  },
  separator: { height: space.sm },
  more: { paddingVertical: space.lg },
});

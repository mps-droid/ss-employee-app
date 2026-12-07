import React, { useCallback, useEffect, useState } from 'react';
import {
  AppState,
  FlatList,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { BriefcaseBusiness, CalendarDays, Clock } from '../../components/icons';
import { api, readItems } from '../../api/client';
import { endpoints } from '../../api/endpoints';
import {
  AppText,
  Button,
  Card,
  DateField,
  EmptyState,
  ListRow,
  Loader,
  ScreenTitle,
  Section,
  StatusPill,
  TAB_EDGES,
} from '../../components';
import { colors, layout, radius, space } from '../../theme';
import {
  addDays,
  formatClock,
  formatDay,
  fromApiDate,
  timestampMs,
  toApiDate,
  todayInEastern,
} from '../../utils/date';
import { errorMessage, logError } from '../../utils/feedback';
import { EntryTimes } from '../visits/AttendancePanel';
import { visitTitle } from '../visits/visitText';
import ClockTimer from './ClockTimer';

const HISTORY_DAYS = 30;

/**
 * The employee's clock status (clocking in and out happens on each visit's page), their
 * time entries for a range of days, and a way to their leave requests.
 */
export default function AttendanceScreen({ navigation }) {
  const [status, setStatus] = useState(null);
  const [from, setFrom] = useState(() =>
    fromApiDate(addDays(todayInEastern(), -HISTORY_DAYS)),
  );
  const [to, setTo] = useState(() => fromApiDate(todayInEastern()));
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadStatus = useCallback(async () => {
    try {
      const { data } = await api.get(endpoints.clockStatus);
      setStatus(data || { clocked_in: false });
    } catch (e) {
      logError('clock status', e);
    }
  }, []);

  const loadHistory = useCallback(async () => {
    try {
      const { data } = await api.get(endpoints.attendance, {
        start_date: toApiDate(from),
        end_date: toApiDate(to),
      });
      setEntries(readItems(data));
      setError('');
    } catch (e) {
      if (!e?.sessionEnded) {
        setError(errorMessage(e, 'Could not load your attendance.'));
      }
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useFocusEffect(
    useCallback(() => {
      loadStatus();
      loadHistory();
    }, [loadStatus, loadHistory]),
  );

  // Coming back to the app reads the status again: the server may have clocked you out.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        loadStatus();
      }
    });
    return () => subscription.remove();
  }, [loadStatus]);

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([loadStatus(), loadHistory()]);
    setRefreshing(false);
  };

  const changeFrom = date => {
    setLoading(true);
    setFrom(date);
    if (date > to) {
      setTo(date);
    }
  };

  const changeTo = date => {
    setLoading(true);
    setTo(date);
  };

  const entry = status?.entry;
  const since = timestampMs(entry?.clock_in_at);

  const header = (
    <View style={styles.header}>
      <ScreenTitle eyebrow={formatDay(todayInEastern())} title="Attendance" />

      <Card elevated style={styles.statusCard}>
        {status?.clocked_in ? (
          <>
            <View style={styles.pills}>
              <StatusPill label="Clocked in" tone="success" />
              {status.on_break ? (
                <StatusPill label="On a break" tone="warning" />
              ) : null}
            </View>
            {since ? <ClockTimer since={since} /> : null}
            <AppText variant="small">
              Since {formatClock(entry?.clock_in_at)}
              {entry?.visit ? ` · ${visitTitle(entry.visit)}` : ''}
            </AppText>
            {entry?.visit_id ? (
              <Button
                title="Open the visit to clock out"
                icon={BriefcaseBusiness}
                variant="dark"
                onPress={() =>
                  navigation.navigate('Visit', { visitId: entry.visit_id })
                }
              />
            ) : null}
          </>
        ) : (
          <>
            <StatusPill label="Not clocked in" tone="neutral" />
            <AppText variant="title">Ready to start?</AppText>
            <AppText variant="small">
              Open the visit when you arrive and clock in there. Clock-in opens
              an hour before the visit starts.
            </AppText>
            <Button
              title="My visits"
              icon={BriefcaseBusiness}
              variant="outline"
              onPress={() => navigation.navigate('Visits')}
            />
          </>
        )}
      </Card>

      <View style={styles.group}>
        <ListRow
          icon={CalendarDays}
          label="Leave"
          description="Your requests, and asking for time off"
          onPress={() => navigation.navigate('Leaves')}
        />
      </View>

      <Section label="Time worked">
        <View style={styles.range}>
          <DateField
            label="From"
            value={from}
            onChange={changeFrom}
            maximumDate={new Date()}
            style={styles.rangeField}
          />
          <DateField
            label="To"
            value={to}
            onChange={changeTo}
            minimumDate={from}
            maximumDate={new Date()}
            style={styles.rangeField}
          />
        </View>
      </Section>
    </View>
  );

  let empty;
  if (loading) {
    empty = <Loader label="Loading your time…" />;
  } else if (error) {
    empty = (
      <EmptyState
        icon={Clock}
        title="Couldn’t load your time"
        message={error}
        actionLabel="Try again"
        onAction={() => {
          setLoading(true);
          loadHistory();
        }}
      />
    );
  } else {
    empty = (
      <EmptyState
        icon={Clock}
        title="No time in these dates"
        message="Visits you clock in and out of appear here."
      />
    );
  }

  return (
    <SafeAreaView edges={TAB_EDGES} style={styles.screen}>
      <FlatList
        data={loading || error ? [] : entries}
        keyExtractor={(item, index) => String(item?.id ?? index)}
        renderItem={({ item }) => (
          <Card
            onPress={
              item.visit_id
                ? () => navigation.navigate('Visit', { visitId: item.visit_id })
                : undefined
            }
            style={styles.entry}
          >
            <AppText variant="caption">{formatDay(item.date)}</AppText>
            <AppText variant="subtitle" numberOfLines={2}>
              {item.visit ? visitTitle(item.visit) : 'Visit'}
            </AppText>
            {item.visit?.client?.name ? (
              <AppText variant="small">{item.visit.client.name}</AppText>
            ) : null}
            <EntryTimes entry={item} />
          </Card>
        )}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ItemSeparatorComponent={Separator}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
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
  header: { gap: space.lg, paddingTop: space.lg, paddingBottom: space.lg },
  statusCard: { gap: space.sm },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  group: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  range: { flexDirection: 'row', gap: space.sm },
  rangeField: { flex: 1 },
  entry: { gap: space.xxs },
  separator: { height: space.sm },
});

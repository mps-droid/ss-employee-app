import React, { useCallback, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { CalendarDays, CalendarPlus } from '../../components/icons';
import { api, isSessionEnded, readItems } from '../../api/client';
import { endpoints } from '../../api/endpoints';
import {
  AppText,
  Button,
  Card,
  EmptyState,
  Header,
  Loader,
  Screen,
  StatusPill,
} from '../../components';
import { leaveStatusDisplay } from '../../constants/statuses';
import type { RootScreenProps } from '../../navigation/types';
import { colors, space } from '../../theme';
import type { LeaveDay, LeaveStatus } from '../../types/leave';
import { addDays, formatCalendarDay } from '../../utils/date';
import { errorMessage } from '../../utils/feedback';

// The server keeps one row per day of leave. Days in a row with the same reason and status
// read as one request: "11/20/2026 – 11/22/2026".
export type LeaveRow = Pick<
  LeaveDay,
  'id' | 'leave_date' | 'leave_reason' | 'leave_status'
>;

const dayOf = (leave: LeaveRow) => String(leave?.leave_date || '').slice(0, 10);

/** One request: its days, first to last, with their reason and status. */
interface LeaveGroup {
  key: string;
  ids: number[];
  first: string;
  last: string;
  reason: string;
  status: LeaveStatus;
}

export const groupLeave = (rows: LeaveRow[]): LeaveGroup[] => {
  const sorted = [...rows].sort((a, b) => dayOf(b).localeCompare(dayOf(a)));
  const groups: LeaveGroup[] = [];
  sorted.forEach(row => {
    const last = groups[groups.length - 1];
    if (
      last &&
      last.reason === (row.leave_reason || '') &&
      last.status === row.leave_status &&
      addDays(dayOf(row), 1) === last.first
    ) {
      last.first = dayOf(row);
      last.ids.push(row.id);
      return;
    }
    groups.push({
      key: String(row.id ?? dayOf(row)),
      ids: [row.id],
      first: dayOf(row),
      last: dayOf(row),
      reason: row.leave_reason || '',
      status: row.leave_status,
    });
  });
  return groups;
};

const leaveDates = (group: LeaveGroup) => {
  const first = formatCalendarDay(group.first);
  const last = formatCalendarDay(group.last);
  return last && last !== first ? `${first} – ${last}` : first;
};

export default function LeavesScreen({
  navigation,
}: RootScreenProps<'Leaves'>) {
  const [leaves, setLeaves] = useState<LeaveGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const { data } = await api.get(endpoints.leaveRequests);
      setLeaves(groupLeave(readItems<LeaveDay>(data)));
      setError('');
    } catch (e) {
      if (!isSessionEnded(e)) {
        setError(errorMessage(e, 'Could not load your leave requests.'));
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

  const apply = () => navigation.navigate('ApplyLeave');

  let empty;
  if (loading) {
    empty = <Loader label="Loading leave requests…" />;
  } else if (error) {
    empty = (
      <EmptyState
        icon={CalendarDays}
        title="Couldn’t load your leave"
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
        icon={CalendarDays}
        title="No leave requests"
        message="Requests you send appear here with their status."
      />
    );
  }

  return (
    <Screen
      padded={false}
      header={<Header title="Leave" />}
      footer={
        <Button title="Apply for leave" icon={CalendarPlus} onPress={apply} />
      }
    >
      <FlatList
        data={loading ? [] : leaves}
        keyExtractor={item => item.key}
        ListEmptyComponent={empty}
        ItemSeparatorComponent={Separator}
        contentContainerStyle={styles.content}
        renderItem={({ item }) => {
          const status = leaveStatusDisplay(item.status);
          return (
            <Card style={styles.card}>
              <StatusPill label={status.label} tone={status.tone} />
              <AppText variant="subtitle">
                {item.reason || 'No reason given'}
              </AppText>
              <View style={styles.inline}>
                <CalendarDays size={15} color={colors.mutedForeground} />
                <AppText variant="small">{leaveDates(item)}</AppText>
              </View>
            </Card>
          );
        }}
      />
    </Screen>
  );
}

const Separator = () => <View style={styles.separator} />;

const styles = StyleSheet.create({
  content: { flexGrow: 1, padding: space.lg },
  card: { gap: space.xs },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  separator: { height: space.sm },
});

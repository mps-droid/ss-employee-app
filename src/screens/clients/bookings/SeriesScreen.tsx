import React, { useCallback, useState, type ReactNode } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';
import {
  CalendarClock,
  CalendarDays,
  ClipboardCheck,
  ClipboardList,
  Clock,
  FileText,
  MapPin,
  Repeat,
  SquarePen,
  UserRound,
  Users,
} from '../../../components/icons';
import { api, type ApiResult } from '../../../api/client';
import { endpoints } from '../../../api/endpoints';
import {
  AppText,
  Button,
  Card,
  ChipGroup,
  DateField,
  EmptyState,
  Header,
  IconButton,
  InfoRow,
  Loader,
  Notice,
  Screen,
  Section,
  Sheet,
  StatusPill,
  TextField,
} from '../../../components';
import { documentStatusDisplay } from '../../../constants/documents';
import { jobTypeName } from '../../../constants/roles';
import { useUser } from '../../../hooks/useSession';
import useLoad from '../../../hooks/useLoad';
import type { RootScreenProps } from '../../../navigation/types';
import { colors, space } from '../../../theme';
import type { Series } from '../../../types/bookings';
import {
  formatDate,
  formatTimeRange,
  fromApiDate,
  toApiDate,
  todayInEastern,
} from '../../../utils/date';
import { errorMessage, notify } from '../../../utils/feedback';
import VisitCard from '../../visits/VisitCard';

// Extend it to a new last date, or to a number of visits in all.
type ExtendBy = 'date' | 'visits';

const EXTEND_BY: Array<{ value: ExtendBy; label: string }> = [
  { value: 'date', label: 'To a date' },
  { value: 'visits', label: 'To a number of visits' },
];

/**
 * A repeating booking: its schedule, what each visit gets, the next visits, and the
 * changes a BDM or salesperson can make: change it from a date on, extend it, or stop it.
 */
export default function SeriesScreen({
  navigation,
  route,
}: RootScreenProps<'Series'>) {
  const { seriesId } = route.params;
  const user = useUser();
  const [sheet, setSheet] = useState<'extend' | 'stop' | null>(null);
  const [extendBy, setExtendBy] = useState<ExtendBy>('date');
  const [endsOn, setEndsOn] = useState('');
  const [visits, setVisits] = useState('');
  const [lastDate, setLastDate] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data } = await api.get<Series>(endpoints.bookingSeries(seriesId));
    return data;
  }, [seriesId]);
  const { data, setData, loading, refreshing, error, refresh, retry } = useLoad(
    load,
    { fallback: 'Could not load this repeating booking.' },
  );
  const series = data;

  const openExtend = () => {
    setExtendBy('date');
    setEndsOn(series?.ends_on || '');
    setVisits(series?.repeat?.visits ? String(series.repeat.visits) : '');
    setSheet('extend');
  };

  const openStop = () => {
    setLastDate(todayInEastern());
    setSheet('stop');
  };

  // Extending and stopping both answer with the booking as it is now.
  const run = async (
    call: () => Promise<ApiResult<Series>>,
    fallback: string,
  ) => {
    setBusy(true);
    try {
      const { data: next, message } = await call();
      notify.success(message || 'Saved.');
      if (next?.id) {
        setData(next);
      }
      setSheet(null);
    } catch (e) {
      // A booking that hasn't had its first visit yet can only be removed, which the
      // office does.
      notify.error(
        /remove it instead/i.test(e instanceof Error ? e.message : '')
          ? 'Its first visit hasn’t come yet, so it can’t be stopped. Ask the office to remove it.'
          : errorMessage(e, fallback),
      );
    } finally {
      setBusy(false);
    }
  };

  const extend = () => {
    if (extendBy === 'date' && !endsOn) {
      notify.error('Choose the new last date.');
      return;
    }
    const count = Number(visits);
    if (extendBy === 'visits' && (!Number.isInteger(count) || count < 1)) {
      notify.error('Enter the number of visits in all.');
      return;
    }
    run(
      () =>
        api.patch<Series>(
          endpoints.bookingSeries(seriesId),
          extendBy === 'date' ? { ends_on: endsOn } : { visits: count },
        ),
      'Could not extend it. Try again.',
    );
  };

  const stop = () =>
    run(
      () =>
        api.post<Series>(endpoints.stopBookingSeries(seriesId), {
          last_date: lastDate || todayInEastern(),
        }),
      'Could not stop it. Try again.',
    );

  let body: ReactNode;
  if (loading) {
    body = <Loader fill label="Loading…" />;
  } else if (error || !series) {
    body = (
      <EmptyState
        icon={Repeat}
        title="Couldn’t load this repeating booking"
        message={error || 'It isn’t available.'}
        actionLabel="Try again"
        onAction={retry}
      />
    );
  } else {
    const status = documentStatusDisplay(series.status);
    const ended = series.status === 'ended';
    const crew = series.employees || [];
    const upcoming = series.upcoming_visits || [];
    body = (
      <View style={styles.stack}>
        <View style={styles.titleBlock}>
          <View style={styles.pills}>
            <StatusPill label={status.label} tone={status.tone} />
          </View>
          <AppText variant="title">
            {series.title ||
              (series.services || []).map(s => s.name).join(', ') ||
              'Repeating booking'}
          </AppText>
          <AppText variant="body">{series.repeat?.description}</AppText>
        </View>

        {series.status === 'ending' ? (
          <Notice tone="warning">
            It ends on {formatDate(series.ends_on)}. Extend it to keep the
            visits coming.
          </Notice>
        ) : null}

        <Card style={styles.card}>
          <InfoRow
            icon={UserRound}
            label="Client"
            value={series.client?.name}
          />
          <InfoRow
            icon={MapPin}
            label="Address"
            value={series.address?.one_line}
          />
          <InfoRow
            icon={Clock}
            label="Time"
            value={formatTimeRange(series.start_time, series.end_time)}
          />
          <InfoRow
            icon={CalendarDays}
            label="Runs"
            value={`${formatDate(series.starts_on)} to ${formatDate(
              series.ends_on,
            )}`}
          />
          <InfoRow
            icon={CalendarClock}
            label="Visits made up to"
            value={formatDate(series.booked_through)}
          />
          <InfoRow
            icon={ClipboardList}
            label="Services"
            value={(series.services || []).map(s => s.name).join(', ')}
          />
          <InfoRow
            icon={ClipboardCheck}
            label="Checklist"
            value={series.scope_of_work?.title || 'None'}
          />
          <InfoRow icon={FileText} label="Notes" value={series.notes} />
          <InfoRow
            icon={Users}
            label="Crew"
            value={
              crew.length
                ? crew
                    .map(p => `${p.name} (${jobTypeName(p.job_type)})`)
                    .join('\n')
                : 'Not staffed yet'
            }
          />
        </Card>

        {!ended ? (
          <View style={styles.actions}>
            <Button
              title="Change from a date on"
              icon={SquarePen}
              variant="outline"
              onPress={() =>
                navigation.navigate('BookingForm', {
                  clientId: series.client?.id,
                  clientName: series.client?.name,
                  seriesId,
                })
              }
            />
            <Button
              title="Extend"
              icon={CalendarClock}
              variant="outline"
              onPress={openExtend}
            />
            <Button
              title="Stop it"
              icon={CalendarDays}
              variant="outline"
              onPress={openStop}
            />
          </View>
        ) : null}

        <Section label="Next visits">
          {upcoming.length ? (
            <View style={styles.list}>
              {upcoming.map(visit => (
                <VisitCard
                  key={visit.id}
                  visit={visit}
                  userId={user?.id}
                  onPress={() =>
                    navigation.navigate('Visit', { visitId: visit.id })
                  }
                />
              ))}
            </View>
          ) : (
            <AppText variant="small">No visits ahead.</AppText>
          )}
        </Section>
      </View>
    );
  }

  return (
    <Screen
      scroll
      header={
        <Header
          title="Repeating booking"
          right={
            series && series.status !== 'ended' ? (
              <IconButton
                icon={SquarePen}
                label="Change"
                onPress={() =>
                  navigation.navigate('BookingForm', {
                    clientId: series.client?.id,
                    clientName: series.client?.name,
                    seriesId,
                  })
                }
              />
            ) : null
          }
        />
      }
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={refresh}
          tintColor={colors.foreground}
          colors={[colors.foreground]}
        />
      }
    >
      {body}

      <Sheet
        visible={sheet === 'extend'}
        title="Extend it"
        onClose={() => setSheet(null)}
        footer={<Button title="Extend" loading={busy} onPress={extend} />}
      >
        <ChipGroup
          options={EXTEND_BY}
          value={extendBy}
          onChange={setExtendBy}
        />
        {extendBy === 'date' ? (
          <DateField
            label="New last date"
            value={fromApiDate(endsOn)}
            onChange={value => setEndsOn(toApiDate(value))}
            minimumDate={fromApiDate(todayInEastern())}
            maximumDate={fromApiDate(series?.latest_end) || undefined}
          />
        ) : (
          <TextField
            label="Visits in all, from the first"
            value={visits}
            onChangeText={value => setVisits(value.replace(/\D/g, ''))}
            keyboardType="number-pad"
          />
        )}
        <AppText variant="small">
          {series?.latest_end
            ? `It can run up to ${formatDate(
                series.latest_end,
              )} for now (6 months ahead).`
            : 'It can run up to 6 months ahead.'}
        </AppText>
      </Sheet>

      <Sheet
        visible={sheet === 'stop'}
        title="Stop it"
        onClose={() => setSheet(null)}
        footer={
          <Button
            title="Stop the booking"
            variant="danger"
            loading={busy}
            onPress={stop}
          />
        }
      >
        <DateField
          label="Last visit date"
          value={fromApiDate(lastDate)}
          onChange={value => setLastDate(toApiDate(value))}
          minimumDate={fromApiDate(todayInEastern())}
        />
        <AppText variant="small">
          Visits after this date that haven’t started are removed. Any with
          photos stay, marked cancelled. The client isn’t told. A booking that
          hasn’t started yet can only be removed by the office.
        </AppText>
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.xl },
  titleBlock: { gap: space.sm },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  card: { gap: space.md },
  actions: { gap: space.xs },
  list: { gap: space.sm },
});

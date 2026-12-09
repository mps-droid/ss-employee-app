import React, { useCallback, useMemo, useState } from 'react';
import {
  Linking,
  RefreshControl,
  SectionList,
  StyleSheet,
  View,
} from 'react-native';
import {
  ArrowLeft,
  ArrowRight,
  Phone,
  TriangleAlert,
  Users,
} from '../../components/icons';
import { api } from '../../api/client';
import { endpoints } from '../../api/endpoints';
import {
  AppText,
  Card,
  EmptyState,
  Header,
  IconButton,
  Loader,
  Screen,
  StatusPill,
} from '../../components';
import { jobTypeName } from '../../constants/roles';
import {
  crewStatusDisplay,
  visitStatusDisplay,
} from '../../constants/statuses';
import useLoad from '../../hooks/useLoad';
import type { RootScreenProps } from '../../navigation/types';
import { colors, layout, radius, space, tones } from '../../theme';
import type {
  CrewSchedule,
  CrewScheduleMember,
  CrewScheduleVisit,
} from '../../types/attendance';
import {
  addDays,
  formatClock,
  formatDate,
  formatDay,
  formatMinutes,
  formatTimeRange,
  todayInEastern,
} from '../../utils/date';
import { notify } from '../../utils/feedback';
import { visitAddress, visitTitle } from './visitText';

const WEEK = 7;

function CrewMember({ member }: { member: CrewScheduleMember }) {
  const status = member.status ? crewStatusDisplay(member.status) : null;
  const times = member.arrived
    ? `${formatClock(member.clock_in_at)} – ${
        member.clock_out_at ? formatClock(member.clock_out_at) : 'still here'
      }${
        member.worked_minutes !== null && member.worked_minutes !== undefined
          ? ` · ${formatMinutes(member.worked_minutes)}`
          : ''
      }`
    : '';
  return (
    <View style={[styles.member, member.no_show && styles.noShow]}>
      <View style={styles.memberText}>
        <AppText variant="bodyStrong">{member.name || 'Crew member'}</AppText>
        <AppText variant="small">
          {member.title || jobTypeName(member.job_type)}
        </AppText>
        {times ? <AppText variant="small">{times}</AppText> : null}
        {member.no_show ? (
          <AppText variant="small" color={tones.danger.text}>
            No-show
          </AppText>
        ) : null}
        {member.far_from_site ? (
          <AppText variant="small" color={tones.warning.text}>
            Clocked more than 0.5 km from the site
          </AppText>
        ) : null}
      </View>
      {status ? <StatusPill label={status.label} tone={status.tone} /> : null}
      {member.phone ? (
        <IconButton
          icon={Phone}
          label={`Call ${member.name || 'crew member'}`}
          onPress={() =>
            Linking.openURL(`tel:${member.phone}`).catch(() =>
              notify.error('Could not start the call.'),
            )
          }
        />
      ) : null}
    </View>
  );
}

interface ScheduleVisitProps {
  visit: CrewScheduleVisit;
  onOpen: () => void;
}

function ScheduleVisit({ visit, onOpen }: ScheduleVisitProps) {
  const status = visitStatusDisplay(visit.status);
  return (
    <Card padded={false} style={styles.visit}>
      <Card
        padded
        onPress={onOpen}
        accessibilityLabel={`Open ${visitTitle(visit)}`}
        style={styles.visitHead}
      >
        <View style={styles.pills}>
          <StatusPill label={status.label} tone={status.tone} />
          <StatusPill
            label={`${visit.arrived}/${visit.crew_size} arrived`}
            tone={visit.arrived === visit.crew_size ? 'success' : 'neutral'}
          />
          {visit.late ? (
            <StatusPill label={`${visit.late} late`} tone="warning" />
          ) : null}
        </View>
        <AppText variant="subtitle">{visitTitle(visit)}</AppText>
        <AppText variant="small">
          {formatTimeRange(visit.start_time, visit.end_time)}
          {visit.client?.name ? ` · ${visit.client.name}` : ''}
        </AppText>
        {visitAddress(visit) ? (
          <AppText variant="small" numberOfLines={2}>
            {visitAddress(visit)}
          </AppText>
        ) : null}
        {visit.no_shows?.length ? (
          <View style={styles.alert}>
            <TriangleAlert size={16} color={tones.danger.dot} />
            <AppText
              variant="small"
              color={tones.danger.text}
              style={styles.flex}
            >
              No-show: {visit.no_shows.map(person => person.name).join(', ')}
            </AppText>
          </View>
        ) : null}
      </Card>
      {(visit.crew || []).map(member => (
        <View
          key={`${member.employee_id}-${member.job_type}`}
          style={styles.divided}
        >
          <CrewMember member={member} />
        </View>
      ))}
    </Card>
  );
}

/**
 * A supervisor's week: each visit they supervise, who is coming with their phone and title,
 * and, once it is under way or past, who came, when, and who never did. Read-only: only the
 * office corrects times.
 */
export default function CrewScheduleScreen({
  navigation,
}: RootScreenProps<'CrewSchedule'>) {
  const [from, setFrom] = useState(todayInEastern);
  const to = addDays(from, WEEK - 1);

  const load = useCallback(async () => {
    const { data } = await api.get<CrewSchedule>(endpoints.crewSchedule, {
      from,
      to,
    });
    return data;
  }, [from, to]);
  const { data, loading, refreshing, error, refresh, retry } = useLoad(load, {
    fallback: 'Could not load the crew schedule.',
  });

  // The answer is for the week on screen only once its dates match.
  const current = data && (!data.from || data.from === from) ? data : null;

  const sections = useMemo(() => {
    const byDay = new Map<string, CrewScheduleVisit[]>();
    (current?.items || []).forEach(visit => {
      const day = visit.date || '';
      const visits = byDay.get(day) || [];
      visits.push(visit);
      byDay.set(day, visits);
    });
    return [...byDay.entries()].map(([day, visits]) => ({
      title: formatDay(day),
      data: visits,
    }));
  }, [current]);

  const header = (
    <View style={styles.weekRow}>
      <IconButton
        icon={ArrowLeft}
        label="Previous week"
        onPress={() => setFrom(addDays(from, -WEEK))}
      />
      <AppText variant="bodyStrong" align="center" style={styles.flex}>
        {formatDate(from)} – {formatDate(to)}
      </AppText>
      <IconButton
        icon={ArrowRight}
        label="Next week"
        onPress={() => setFrom(addDays(from, WEEK))}
      />
    </View>
  );

  let empty;
  if (loading || (!current && !error)) {
    empty = <Loader label="Loading the schedule…" />;
  } else if (error) {
    empty = (
      <EmptyState
        icon={Users}
        title="Couldn’t load the schedule"
        message={error}
        actionLabel="Try again"
        onAction={retry}
      />
    );
  } else {
    empty = (
      <EmptyState
        icon={Users}
        title="No visits to supervise"
        message="Visits you supervise in these dates appear here."
      />
    );
  }

  return (
    <Screen padded={false} header={<Header title="Crew schedule" />}>
      <SectionList
        sections={sections}
        keyExtractor={visit => String(visit.id)}
        renderSectionHeader={({ section }) => (
          <AppText variant="label" style={styles.day}>
            {section.title}
          </AppText>
        )}
        renderItem={({ item }) => (
          <ScheduleVisit
            visit={item}
            onOpen={() => navigation.navigate('Visit', { visitId: item.id })}
          />
        )}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        stickySectionHeadersEnabled={false}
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
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    paddingHorizontal: layout.gutter,
    paddingBottom: space.xl,
  },
  weekRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingVertical: space.md,
  },
  flex: { flex: 1 },
  day: { marginTop: space.md, marginBottom: space.sm },
  visit: { overflow: 'hidden', marginBottom: space.md },
  visitHead: {
    gap: space.xs,
    borderWidth: 0,
    borderRadius: 0,
  },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  alert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    padding: space.xs,
    borderRadius: radius.md,
    backgroundColor: tones.danger.background,
  },
  member: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.md,
  },
  noShow: { backgroundColor: tones.danger.background },
  memberText: { flex: 1, gap: 2 },
  divided: { borderTopWidth: 1, borderTopColor: colors.border },
});

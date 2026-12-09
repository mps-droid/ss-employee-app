import React, { useCallback, useState } from 'react';
import { Linking, RefreshControl, StyleSheet, View } from 'react-native';
import {
  Ban,
  CalendarDays,
  ClipboardCheck,
  ClipboardList,
  FileText,
  Info,
  MapPin,
  MessagesSquare,
  Navigation,
  PackageOpen,
  Phone,
  Repeat,
  SquarePen,
  TriangleAlert,
  UserRound,
  Users,
} from '../../components/icons';
import { api } from '../../api/client';
import { endpoints } from '../../api/endpoints';
import {
  AppText,
  Button,
  Card,
  EmptyState,
  Header,
  InfoRow,
  ListRow,
  Loader,
  Screen,
  Section,
  Sheet,
  StatusPill,
  TextField,
} from '../../components';
import { JOB_TYPE, jobTypeName, myJobOn } from '../../constants/roles';
import {
  VISIT_STATUS,
  isClosedVisit,
  visitStatusDisplay,
} from '../../constants/statuses';
import { useCapabilities, useUser } from '../../hooks/useSession';
import useLoad from '../../hooks/useLoad';
import type { RootScreenProps } from '../../navigation/types';
import { colors, radius, space, tones } from '../../theme';
import type { VisitAttendance } from '../../types/attendance';
import type { Address } from '../../types/common';
import type { Visit } from '../../types/visits';
import { errorMessage, notify } from '../../utils/feedback';
import AttendancePanel from './AttendancePanel';
import VisitPhotos from './VisitPhotos';
import { visitAddress, visitTitle, visitWhen } from './visitText';

const mapsUrl = (address: Address | null): string | null => {
  const lat = address?.address_lat;
  const lng = address?.address_long;
  const query =
    lat !== null && lat !== undefined && lng !== null && lng !== undefined
      ? `${lat},${lng}`
      : address?.one_line;
  return query
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        query,
      )}`
    : null;
};

const open = (url: string) =>
  Linking.openURL(url).catch(() => notify.error('Could not open that.'));

/**
 * One visit: what, when and where, the employee's attendance with the clock buttons, the
 * supervisor's end-of-visit tools, links to the checklist, supplies and chat, and photos.
 * BDMs and salespeople open their clients' visits here too, read-only.
 */
export default function VisitScreen({
  navigation,
  route,
}: RootScreenProps<'Visit'>) {
  const { visitId } = route.params;
  const user = useUser();
  const can = useCapabilities();

  const load = useCallback(async () => {
    const [visit, attendance] = await Promise.allSettled([
      api.get<Visit>(endpoints.visit(visitId)),
      api.get<VisitAttendance>(endpoints.visitAttendance(visitId)),
    ]);
    if (visit.status === 'rejected') {
      throw visit.reason;
    }
    return {
      visit: visit.value.data,
      // Only the visit's crew has attendance; anyone else reads the visit alone.
      attendance:
        attendance.status === 'fulfilled' ? attendance.value.data : null,
    };
  }, [visitId]);

  const { data, loading, refreshing, error, refresh, retry, reload } = useLoad(
    load,
    { fallback: 'Could not load this visit.' },
  );
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  // A BDM or salesperson cancels one of their clients' visits; the client sees the reason.
  const cancelVisit = async () => {
    if (!reason.trim()) {
      notify.error('Say why the visit is cancelled. The client sees it.');
      return;
    }
    setBusy(true);
    try {
      const { message } = await api.patch(endpoints.visit(visitId), {
        status: VISIT_STATUS.CANCELLED,
        cancellation_reason: reason.trim(),
      });
      notify.success(message || 'Visit cancelled.');
      setCancelling(false);
      reload();
    } catch (e) {
      notify.error(errorMessage(e, 'Could not cancel the visit. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  const visit = data?.visit;
  const attendance = data?.attendance;
  const job = myJobOn(visit, user?.id);
  const closed = isClosedVisit(visit?.status);
  const ended = visit?.status === VISIT_STATUS.SUCCESS;

  let body;
  if (loading) {
    body = <Loader fill label="Loading the visit…" />;
  } else if (error || !visit) {
    body = (
      <EmptyState
        icon={ClipboardList}
        title="Couldn’t load this visit"
        message={error || 'This visit is not available.'}
        actionLabel="Try again"
        onAction={retry}
      />
    );
  } else {
    const status = visitStatusDisplay(visit.status);
    const address = visit.address;
    const map = mapsUrl(address);
    const keepsChecklist =
      job === JOB_TYPE.SUPERVISOR || job === JOB_TYPE.QUALITY_INSPECTOR;
    const asksForSupplies =
      job === JOB_TYPE.SUPERVISOR || job === JOB_TYPE.CLEANER;
    const chatOpen = !!job || can.clientWork;
    const crew = Array.isArray(visit.employees) ? visit.employees : [];
    const client = visit.client;
    const clientPhone = client?.phone;
    const guestPhone = visit.guest?.phone;
    const seriesId = visit.series_id;
    // The staff member's own client's visit: it can be changed while open, and
    // cancelled before it starts.
    const staff = can.clientWork && !!client;
    const canChange =
      staff &&
      [
        VISIT_STATUS.PENDING,
        VISIT_STATUS.ACCEPTED,
        VISIT_STATUS.ONGOING,
      ].includes(visit.status);
    const canCancel =
      staff &&
      [VISIT_STATUS.PENDING, VISIT_STATUS.ACCEPTED].includes(visit.status);

    body = (
      <View style={styles.stack}>
        <View style={styles.titleBlock}>
          <View style={styles.pills}>
            <StatusPill label={status.label} tone={status.tone} />
            {job ? (
              <StatusPill label={`You: ${jobTypeName(job)}`} tone="neutral" />
            ) : null}
            {visit.type === 'recurring' ? (
              <StatusPill label="Repeating" tone="neutral" />
            ) : null}
          </View>
          <AppText variant="title">{visitTitle(visit)}</AppText>
        </View>

        {visit.cancel_request?.open ? (
          <View style={[styles.notice, styles.noticeWarning]}>
            <TriangleAlert size={18} color={tones.warning.dot} />
            <AppText
              variant="small"
              color={tones.warning.text}
              style={styles.flex}
            >
              The client asked to cancel this visit. The office will decide.
            </AppText>
          </View>
        ) : null}
        {closed && visit.cancellation_reason ? (
          <View style={[styles.notice, styles.noticeDanger]}>
            <Info size={18} color={tones.danger.dot} />
            <AppText
              variant="small"
              color={tones.danger.text}
              style={styles.flex}
            >
              {visit.cancellation_reason}
            </AppText>
          </View>
        ) : null}

        <Card style={styles.card}>
          <InfoRow icon={CalendarDays} label="When" value={visitWhen(visit)} />
          <InfoRow
            icon={UserRound}
            label="Client"
            value={client?.name}
            right={
              clientPhone ? (
                <Button
                  title="Call"
                  icon={Phone}
                  variant="outline"
                  size="sm"
                  fullWidth={false}
                  onPress={() => open(`tel:${clientPhone}`)}
                />
              ) : null
            }
          />
          <InfoRow
            icon={UserRound}
            label="Guest"
            value={visit.guest?.name}
            right={
              guestPhone ? (
                <Button
                  title="Call"
                  icon={Phone}
                  variant="outline"
                  size="sm"
                  fullWidth={false}
                  onPress={() => open(`tel:${guestPhone}`)}
                />
              ) : null
            }
          />
          <InfoRow
            icon={MapPin}
            label="Address"
            value={visitAddress(visit)}
            right={
              map ? (
                <Button
                  title="Map"
                  icon={Navigation}
                  variant="outline"
                  size="sm"
                  fullWidth={false}
                  onPress={() => open(map)}
                />
              ) : null
            }
          />
          <InfoRow
            icon={Info}
            label="Access notes"
            value={address?.access_notes}
          />
          <InfoRow
            icon={ClipboardList}
            label="Services"
            value={(visit.services || [])
              .map(service => service.name)
              .join(', ')}
          />
          <InfoRow
            icon={ClipboardCheck}
            label="Scope of work"
            value={visit.scope_of_work?.title}
          />
          <InfoRow icon={FileText} label="Notes" value={visit.notes} />
          <InfoRow
            icon={Info}
            label="Visit number"
            value={visit.number ? String(visit.number) : ''}
          />
        </Card>

        {canChange || canCancel || (staff && seriesId) ? (
          <View style={styles.staffActions}>
            {canChange && client ? (
              <Button
                title="Change this visit"
                icon={SquarePen}
                variant="outline"
                onPress={() =>
                  navigation.navigate('BookingForm', {
                    clientId: client.id,
                    clientName: client.name,
                    visitId,
                  })
                }
              />
            ) : null}
            {staff && seriesId ? (
              <Button
                title="Open its repeating booking"
                icon={Repeat}
                variant="outline"
                onPress={() => navigation.navigate('Series', { seriesId })}
              />
            ) : null}
            {canCancel ? (
              <Button
                title="Cancel this visit"
                icon={Ban}
                variant="danger"
                onPress={() => {
                  setReason('');
                  setCancelling(true);
                }}
              />
            ) : null}
          </View>
        ) : null}

        {attendance ? (
          <AttendancePanel
            visitId={visitId}
            attendance={attendance}
            photoRequired={!!user?.logout_image_required}
            onChanged={reload}
          />
        ) : null}

        {keepsChecklist || asksForSupplies || chatOpen ? (
          <View style={styles.group}>
            {keepsChecklist ? (
              <ListRow
                icon={ClipboardCheck}
                label={
                  job === JOB_TYPE.SUPERVISOR
                    ? 'Checklist and grades'
                    : 'QA report'
                }
                description={
                  job === JOB_TYPE.SUPERVISOR
                    ? 'Tick the tasks and grade each section'
                    : 'Tick the tasks, add notes and photos, then submit'
                }
                onPress={() =>
                  navigation.navigate('Checklist', {
                    visitId,
                    title: visitTitle(visit),
                  })
                }
              />
            ) : null}
            {asksForSupplies ? (
              <>
                {keepsChecklist ? <View style={styles.divider} /> : null}
                <ListRow
                  icon={PackageOpen}
                  label="Supplies and equipment"
                  description="Ask the office, and follow your requests"
                  onPress={() =>
                    navigation.navigate('SupplyRequests', {
                      visitId,
                      title: visitTitle(visit),
                      canAsk: !closed && !ended,
                    })
                  }
                />
              </>
            ) : null}
            {chatOpen ? (
              <>
                {keepsChecklist || asksForSupplies ? (
                  <View style={styles.divider} />
                ) : null}
                <ListRow
                  icon={MessagesSquare}
                  label="Visit chat"
                  description="The crew, the office and the client’s team"
                  onPress={() =>
                    navigation.navigate('ChatThread', {
                      groupId: `booking_${visitId}`,
                      title: visitTitle(visit),
                    })
                  }
                />
              </>
            ) : null}
          </View>
        ) : null}

        {crew.length && !attendance?.crew ? (
          <Section label="Crew">
            <Card padded={false}>
              {crew.map((person, index) => (
                <View
                  key={`${person.id}-${person.job_type}-${index}`}
                  style={[styles.crewRow, index ? styles.divided : null]}
                >
                  <Users size={16} color={colors.mutedForeground} />
                  <AppText variant="bodyStrong" style={styles.flex}>
                    {person.name || 'Crew member'}
                    {String(person.id) === String(user?.id) ? ' (you)' : ''}
                  </AppText>
                  <AppText variant="small">
                    {jobTypeName(person.job_type)}
                  </AppText>
                </View>
              ))}
            </Card>
          </Section>
        ) : null}

        <VisitPhotos
          visitId={visitId}
          photos={visit.photos}
          userId={user?.id}
          canAdd={!!job && !closed}
          canEditOwn={!!job && !closed && !ended}
          onChanged={reload}
        />
      </View>
    );
  }

  return (
    <Screen
      scroll
      header={
        <Header title={visit?.number ? `Visit ${visit.number}` : 'Visit'} />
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
        visible={cancelling}
        title="Cancel this visit"
        onClose={() => setCancelling(false)}
        footer={
          <Button
            title="Cancel the visit"
            icon={Ban}
            variant="danger"
            loading={busy}
            onPress={cancelVisit}
          />
        }
      >
        <AppText variant="body">
          The client gets a notice that the visit is cancelled, with this
          reason.
        </AppText>
        <TextField
          label="Reason"
          value={reason}
          onChangeText={setReason}
          multiline
          maxLength={1000}
          placeholder="For example: moved to next week at the client’s request"
        />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.xl },
  titleBlock: { gap: space.sm },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  card: { gap: space.md },
  notice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.xs,
    padding: space.sm,
    borderRadius: radius.lg,
  },
  noticeWarning: { backgroundColor: tones.warning.background },
  noticeDanger: { backgroundColor: tones.danger.background },
  flex: { flex: 1 },
  group: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  divider: { height: 1, backgroundColor: colors.border },
  crewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.md,
  },
  divided: { borderTopWidth: 1, borderTopColor: colors.border },
  staffActions: { gap: space.xs },
});

import React, { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import {
  CalendarClock,
  Clock,
  LogIn,
  LogOut,
  TriangleAlert,
} from '../../components/icons';
import { api, type UploadFile } from '../../api/client';
import { endpoints, type Id } from '../../api/endpoints';
import {
  AppText,
  Button,
  Card,
  DateField,
  Section,
  Sheet,
  StatusPill,
} from '../../components';
import { jobTypeName } from '../../constants/roles';
import { crewStatusDisplay } from '../../constants/statuses';
import { colors, space, tones } from '../../theme';
import { confirm } from '../../utils/confirm';
import {
  formatClock,
  formatDateTime,
  formatMinutes,
  timestampMs,
} from '../../utils/date';
import { errorMessage, notify } from '../../utils/feedback';
import { getPosition } from '../../utils/location';
import { pickPhotos, toUploadFile } from '../../utils/photos';
import type {
  ClockOutBy,
  CrewAttendance,
  TimeEntry,
  VisitAttendance,
} from '../../types/attendance';
import type { VisitEndSource } from '../../types/visits';

// An entry the employee clocked out of themselves needs no note.
const CLOCKED_OUT_BY: Partial<Record<ClockOutBy, string>> = {
  auto: 'Clocked out automatically, 12 hours after clocking in.',
  visit_end: 'Clocked out when the visit ended.',
  office: 'Clock-out set by the office.',
};

const END_SOURCE: Record<VisitEndSource, string> = {
  supervisor: 'Ended by the supervisor',
  office: 'Ended by the office',
  auto: 'Ended on its own, 6 hours after it started',
};

export interface EntryTimesProps {
  entry: TimeEntry | null | undefined;
}

// One time entry: clock-in and clock-out times, time worked, and anything the office sees.
export function EntryTimes({ entry }: EntryTimesProps) {
  if (!entry) {
    return null;
  }
  const clockedOutBy = entry.clocked_out_by
    ? CLOCKED_OUT_BY[entry.clocked_out_by]
    : undefined;
  const range = `${formatClock(entry.clock_in_at)} – ${
    entry.clock_out_at ? formatClock(entry.clock_out_at) : 'still clocked in'
  }`;
  return (
    <View style={styles.entry}>
      <AppText variant="bodyStrong">{range}</AppText>
      {entry.worked_minutes !== null && entry.worked_minutes !== undefined ? (
        <AppText variant="small">
          Worked {formatMinutes(entry.worked_minutes)}
        </AppText>
      ) : null}
      {clockedOutBy ? <AppText variant="small">{clockedOutBy}</AppText> : null}
      {entry.corrected_at ? (
        <AppText variant="small">Times corrected by the office.</AppText>
      ) : null}
      {entry.far_from_site ? (
        <View style={styles.flag}>
          <TriangleAlert size={14} color={tones.warning.dot} />
          <AppText variant="small" color={tones.warning.text}>
            Recorded more than 0.5 km from the site
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

function CrewRow({ member }: { member: CrewAttendance }) {
  const status = member.status ? crewStatusDisplay(member.status) : null;
  return (
    <View style={styles.crewRow}>
      <View style={styles.crewHead}>
        <View style={styles.crewName}>
          <AppText variant="bodyStrong">{member.name || 'Crew member'}</AppText>
          <AppText variant="small">{jobTypeName(member.job_type)}</AppText>
        </View>
        {status ? <StatusPill label={status.label} tone={status.tone} /> : null}
      </View>
      <EntryTimes entry={member.entry} />
    </View>
  );
}

/**
 * The employee's own attendance on a visit and the buttons it allows, from
 * GET /bookings/:id/attendance (can_clock_in, can_clock_out, can_end, can_correct_end).
 * The visit's supervisor also sees the crew, ends the visit and corrects its end time.
 */
interface AttendancePanelProps {
  visitId: Id;
  attendance: VisitAttendance;
  /** The office asks this employee for a photo when they clock in and out. */
  photoRequired: boolean;
  /** Reads the visit and its attendance again after a change. */
  onChanged: () => Promise<void>;
}

type Busy = 'in' | 'out' | 'end' | 'end-time';

export default function AttendancePanel({
  visitId,
  attendance,
  photoRequired,
  onChanged,
}: AttendancePanelProps) {
  const [busy, setBusy] = useState<Busy | null>(null);
  const [editingEnd, setEditingEnd] = useState(false);
  const [endAt, setEndAt] = useState<Date | null>(null);

  const mine = attendance.mine;
  const status = mine?.status ? crewStatusDisplay(mine.status) : null;
  const opensAt = timestampMs(attendance.clock_in_opens_at);
  const closesAt = timestampMs(attendance.clock_in_closes_at);
  const now = Date.now();

  const clock = async (direction: 'in' | 'out') => {
    const isIn = direction === 'in';
    const verb = isIn ? 'clock in' : 'clock out';
    let files: Array<UploadFile | null> = [];
    if (photoRequired) {
      const assets = await pickPhotos({
        title: isIn ? 'Photo to clock in' : 'Photo to clock out',
        message: `The office asks for a photo when you ${verb}.`,
      });
      if (!assets.length) {
        return;
      }
      files = [toUploadFile(assets[0], 'attendance')];
    } else {
      const go = await confirm({
        title: isIn ? 'Clock in now?' : 'Clock out now?',
        message: 'The time you tap is the time recorded.',
        action: isIn ? 'Clock in' : 'Clock out',
      });
      if (!go) {
        return;
      }
    }
    setBusy(direction);
    try {
      const position = await getPosition();
      await api.upload(
        isIn ? endpoints.clockIn(visitId) : endpoints.clockOut(visitId),
        { fields: position || {}, files },
      );
      notify.success(isIn ? 'You’re clocked in' : 'You’re clocked out');
      await onChanged();
    } catch (e) {
      Alert.alert(
        isIn ? 'Clock in failed' : 'Clock out failed',
        errorMessage(e),
      );
    } finally {
      setBusy(null);
    }
  };

  const endVisit = async () => {
    const go = await confirm({
      title: 'End this visit?',
      message:
        'Anyone still clocked in is clocked out now. You can correct the end time afterwards.',
      action: 'End visit',
      destructive: true,
    });
    if (!go) {
      return;
    }
    setBusy('end');
    try {
      await api.post(endpoints.endVisit(visitId), {});
      notify.success('Visit ended');
      await onChanged();
    } catch (e) {
      Alert.alert('Couldn’t end the visit', errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const openEndEditor = () => {
    const ended = timestampMs(attendance.ended_at);
    setEndAt(ended ? new Date(ended) : new Date());
    setEditingEnd(true);
  };

  const saveEnd = async () => {
    if (!endAt) {
      return;
    }
    setBusy('end-time');
    try {
      await api.patch(endpoints.visitEndTime(visitId), {
        ended_at: endAt.toISOString(),
      });
      notify.success('End time changed');
      setEditingEnd(false);
      await onChanged();
    } catch (e) {
      Alert.alert('Couldn’t change the end time', errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  let windowNote: string | null = null;
  if (!mine?.entry && !attendance.can_clock_in) {
    if (opensAt && now < opensAt) {
      windowNote = `Clock-in opens at ${formatDateTime(
        attendance.clock_in_opens_at,
      )}, an hour before the visit starts.`;
    } else if (closesAt && now > closesAt) {
      windowNote =
        'Clock-in for this visit has closed. Ask the office to add your time.';
    }
  }

  const startedAt = attendance.started_at;
  const endedAt = attendance.ended_at;
  const endSource = attendance.end_source
    ? END_SOURCE[attendance.end_source]
    : undefined;
  const startedMs = timestampMs(startedAt);

  return (
    <>
      <Section label="Your attendance">
        <Card style={styles.card}>
          <View style={styles.head}>
            <Clock size={18} color={colors.mutedForeground} />
            <AppText variant="subtitle" style={styles.flex}>
              {mine?.entry
                ? mine.entry.clock_out_at
                  ? 'Clocked out'
                  : 'Clocked in'
                : 'Not clocked in'}
            </AppText>
            {status ? (
              <StatusPill label={status.label} tone={status.tone} />
            ) : null}
          </View>
          <EntryTimes entry={mine?.entry} />
          {windowNote ? <AppText variant="small">{windowNote}</AppText> : null}
          {attendance.can_clock_in ? (
            <Button
              title="Clock in"
              icon={LogIn}
              onPress={() => clock('in')}
              loading={busy === 'in'}
              disabled={!!busy}
            />
          ) : null}
          {attendance.can_clock_out ? (
            <Button
              title="Clock out"
              icon={LogOut}
              variant="dark"
              onPress={() => clock('out')}
              loading={busy === 'out'}
              disabled={!!busy}
            />
          ) : null}
          {photoRequired &&
          (attendance.can_clock_in || attendance.can_clock_out) ? (
            <AppText variant="caption">
              The office asks for a photo when you clock in and out.
            </AppText>
          ) : null}
        </Card>
      </Section>

      {startedAt || attendance.can_end || attendance.can_correct_end ? (
        <Section label="Visit progress">
          <Card style={styles.card}>
            {startedAt ? (
              <AppText variant="body">
                Started {formatDateTime(startedAt)}
              </AppText>
            ) : null}
            {endedAt ? (
              <AppText variant="body">Ended {formatDateTime(endedAt)}</AppText>
            ) : null}
            {endSource ? <AppText variant="small">{endSource}</AppText> : null}
            {attendance.can_end ? (
              <>
                <AppText variant="small">
                  Grade every section of the checklist, then end the visit.
                  Anyone still clocked in is clocked out then.
                </AppText>
                <Button
                  title="End visit"
                  variant="danger"
                  onPress={endVisit}
                  loading={busy === 'end'}
                  disabled={!!busy}
                />
              </>
            ) : null}
            {attendance.can_correct_end ? (
              <Button
                title="Correct end time"
                icon={CalendarClock}
                variant="outline"
                onPress={openEndEditor}
                disabled={!!busy}
              />
            ) : null}
          </Card>
        </Section>
      ) : null}

      {Array.isArray(attendance.crew) && attendance.crew.length ? (
        <Section label="Crew attendance">
          <Card padded={false}>
            {attendance.crew.map((member, index) => (
              <View
                key={String(member.employee_id ?? index)}
                style={index ? styles.divided : null}
              >
                <CrewRow member={member} />
              </View>
            ))}
          </Card>
        </Section>
      ) : null}

      <Sheet
        visible={editingEnd}
        title="Correct the end time"
        onClose={() => setEditingEnd(false)}
        footer={
          <Button
            title="Save end time"
            onPress={saveEnd}
            loading={busy === 'end-time'}
          />
        }
      >
        <AppText variant="body">
          Clock-outs the visit’s end made move with it. The end can’t be before
          the visit started or in the future.
        </AppText>
        <DateField
          label="Visit ended"
          mode="datetime"
          value={endAt}
          onChange={setEndAt}
          minimumDate={startedMs ? new Date(startedMs) : undefined}
          maximumDate={new Date()}
        />
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  flex: { flex: 1 },
  entry: { gap: 2 },
  flag: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  crewRow: { gap: space.xs, padding: space.md },
  crewHead: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  crewName: { flex: 1, gap: 2 },
  divided: { borderTopWidth: 1, borderTopColor: colors.border },
});

import type { PersonRef } from './common';
import type { VisitEndSource } from './visits';

/**
 * Clocking in and out, as ss-backend's time-entry and crew-schedule mappers send it. Instants
 * come in Eastern time.
 */

/** Where a phone was. */
export interface GeoPoint {
  latitude: number;
  longitude: number;
}

/** A crew member's attendance on a visit; null on a cancelled visit. */
export type AttendanceStatus = 'PENDING' | 'PRESENT' | 'LATE' | 'ABSENT';

/** Who clocked an entry out: the employee, the office, the clock (auto) or the visit's end. */
export type ClockOutBy = 'employee' | 'office' | 'auto' | 'visit_end';

export interface Break {
  id: number;
  started_at: string | null;
  ends_at: string | null;
  duration_minutes: number | null;
  status: string;
}

/** The visit a time entry belongs to, as the history shows it. */
export interface VisitSummary {
  id: number;
  number: string;
  title: string | null;
  status: string;
  date: string | null;
  start_time: string | null;
  client: PersonRef | null;
  guest: { id: number; name: string } | null;
  address: string | null;
}

/** One time entry. breaks and visit come only where the answer says so. */
export interface TimeEntry {
  id: number;
  employee_id: number;
  visit_id: number | null;
  date: string | null;
  clock_in_at: string | null;
  clock_out_at: string | null;
  /** null while still clocked in. */
  worked_minutes: number | null;
  clock_in_location: GeoPoint | null;
  clock_in_distance_m: number | null;
  clock_in_photo_url: string | null;
  clock_out_location: GeoPoint | null;
  clock_out_distance_m: number | null;
  clock_out_photo_url: string | null;
  far_from_site: boolean;
  clocked_out_by: ClockOutBy | null;
  corrected_at: string | null;
  breaks?: Break[];
  visit?: VisitSummary | null;
}

/** One crew member's attendance on a visit, and their entry if they clocked in. */
export interface CrewAttendance {
  employee_id: number;
  name: string | null;
  job_type: string | null;
  status: AttendanceStatus | null;
  entry: TimeEntry | null;
}

/**
 * GET /bookings/:id/attendance: the employee's own status and entry, what they may do now, and
 * for the visit's supervisor the whole crew. Ending a visit adds clocked_out; correcting its
 * end time adds clock_outs_moved.
 */
export interface VisitAttendance {
  visit_id: number;
  visit_status: string;
  started_at: string | null;
  ended_at: string | null;
  end_source: VisitEndSource | null;
  clock_in_opens_at: string | null;
  clock_in_closes_at: string | null;
  can_clock_in: boolean;
  can_clock_out: boolean;
  can_end: boolean;
  can_correct_end: boolean;
  mine: CrewAttendance;
  crew: CrewAttendance[] | null;
  clocked_out?: number;
  clock_outs_moved?: number;
}

/** GET /attendance/status: whether the employee is clocked in now, and their open entry. */
export interface ClockStatus {
  clocked_in: boolean;
  on_break: boolean;
  entry: TimeEntry | null;
}

/** One crew member on the supervisor's crew schedule. no_show: they never came. */
export interface CrewScheduleMember {
  employee_id: number;
  name: string | null;
  phone: string | null;
  job_type: string | null;
  title: string | null;
  status: AttendanceStatus | null;
  arrived: boolean;
  no_show: boolean;
  clock_in_at: string | null;
  clock_out_at: string | null;
  worked_minutes: number | null;
  far_from_site: boolean;
  clocked_out_by: ClockOutBy | null;
}

/** A visit the supervisor runs, with its crew's attendance. */
export interface CrewScheduleVisit extends VisitSummary {
  end_time: string | null;
  started_at: string | null;
  ended_at: string | null;
  end_source: VisitEndSource | null;
  crew_size: number;
  arrived: number;
  late: number;
  no_shows: Array<{ employee_id: number; name: string | null }>;
  crew: CrewScheduleMember[];
}

/** GET /crew-schedule?from=&to=: the dates it covers and the visits in them. */
export interface CrewSchedule {
  from: string;
  to: string;
  items: CrewScheduleVisit[];
}

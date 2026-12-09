import type { Role } from '../api/session';
import type { Address, ServiceRef } from './common';
import type {
  CrewMember,
  Guest,
  ScopeLink,
  Visit,
  VisitClient,
  VisitRow,
} from './visits';

/**
 * Booking visits for a client: one visit, or a repeating booking (a series), the schedule
 * its visits come from. As ss-backend's booking mapper and its client-flow booking routes
 * send them.
 */

/** A series repeats weekly or monthly. */
export type RepeatUnit = 'week' | 'month';

/** A monthly series falls on the same date, or on the same weekday ("the second Tuesday"). */
export type MonthlyBy = 'date' | 'weekday';

/** How a series repeats: days ("Mon", "Thu") only weekly, monthly_by only monthly. */
export interface Repeat {
  unit: RepeatUnit;
  every: number;
  days: string[] | null;
  monthly_by: MonthlyBy | null;
  ends_on: string | null;
  /** How many visits in all, when it ends after a number of them. */
  visits: number | null;
  /** The rule in words, such as "Every week on Mon, Wed". */
  description: string;
}

/** Running, ending soon (the office extends it), or over. */
export type SeriesStatus = 'active' | 'ending' | 'ended';

/** A series' page: GET, PATCH and stop all answer with it. */
export interface Series {
  id: number;
  title: string | null;
  client: VisitClient | null;
  guest: Guest | null;
  address: Address | null;
  services: ServiceRef[];
  scope_of_work: ScopeLink | null;
  employees: CrewMember[];
  start_time: string | null;
  end_time: string | null;
  notes: string | null;
  repeat: Repeat;
  starts_on: string | null;
  ends_on: string | null;
  booked_through: string | null;
  status: SeriesStatus;
  /** The latest end the office can pick today. */
  latest_end: string;
  upcoming_visits?: VisitRow[];
  created_at: string;
  updated_at: string;
}

/** POST /bookings/preview: the dates a repeating booking would make. */
export interface BookingPreview {
  /** The dates booked at once; the rest are added as their dates come near. */
  dates_booked_now: string[];
  total_visits: number;
  first_date: string | null;
  last_date: string | null;
  latest_end: string | null;
}

/** POST /bookings: the visit it made, or the series with its first visits. */
export interface BookingMade {
  series: Series | null;
  visit: Visit | null;
}

/** An employee a BDM can put on a booking's crew (GET /employee-names). */
export interface EmployeeName {
  id: number;
  name: string;
  roles: Role[];
}

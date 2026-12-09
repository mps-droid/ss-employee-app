import type { PhotoKind } from '../constants/statuses';
import type { Address, PersonRef, ServiceRef } from './common';

/**
 * Visits (the API calls them bookings) and their checklists, as ss-backend's booking and
 * visit-checklist mappers send them. A visit's status is one of PENDING, ACCEPTED, ONGOING,
 * SUCCESS, REJECTED or CANCELLED (see VISIT_STATUS).
 */

/** The client a visit is for. */
export interface VisitClient {
  id: number;
  name: string | null;
  email: string | null;
  phone: string | null;
}

/** Someone booked without an account. */
export interface Guest {
  id: number;
  name: string;
  company_name: string | null;
  email: string | null;
  phone: string | null;
}

/** One of a visit's crew, with their job on it (SUPERVISOR, CLEANER, …; see JOB_TYPE). */
export interface CrewMember {
  id: number;
  name: string | null;
  job_type: string | null;
}

/** The client asked to cancel; open while the visit hasn't started. */
export interface CancelRequest {
  requested_at: string;
  reason: string | null;
  open: boolean;
}

/** A photo of a visit: what it shows, its caption, and who added it when. */
export interface VisitPhoto {
  id: number;
  url: string;
  kind: PhotoKind | null;
  caption: string | null;
  uploaded_by: PersonRef | null;
  created_at: string | null;
}

/** The scope of work a visit's crew checks. */
export interface ScopeLink {
  id: number;
  title: string | null;
}

export type VisitType = 'recurring' | 'one_time';

/** How a visit ended: the supervisor ended it, the office did, or it ended by itself. */
export type VisitEndSource = 'supervisor' | 'office' | 'auto';

/** A visit's page. */
export interface Visit {
  id: number;
  number: string;
  title: string | null;
  type: VisitType;
  series_id: number | null;
  series_date: string | null;
  status: string;
  date: string | null;
  start_time: string | null;
  end_time: string | null;
  /** When the crew started and finished. */
  started_at: string | null;
  finished_at: string | null;
  end_source: VisitEndSource | null;
  end_corrected_at: string | null;
  client: VisitClient | null;
  guest: Guest | null;
  address: Address | null;
  services: ServiceRef[];
  scope_of_work: ScopeLink | null;
  employees: CrewMember[];
  notes: string | null;
  cancellation_reason: string | null;
  cancel_request: CancelRequest | null;
  photos: VisitPhoto[];
  created_at: string;
  updated_at: string;
}

/** A visit in a list: the address on one line. */
export interface VisitRow {
  id: number;
  number: string;
  title: string | null;
  type: VisitType;
  series_id: number | null;
  status: string;
  date: string | null;
  start_time: string | null;
  end_time: string | null;
  client: PersonRef | null;
  guest: { id: number; name: string } | null;
  address: string | null;
  services: ServiceRef[];
  employees: CrewMember[];
  cancel_request: CancelRequest | null;
}

/** How often a scope task is due. */
export type TaskFrequency = 'daily' | 'weekly' | 'monthly';

/** A checklist photo: of one task (item_id), or of the whole report (null). */
export interface ChecklistImage {
  id: number;
  item_id: number | null;
  url: string;
  created_at: string | null;
}

export interface ChecklistItem {
  id: number;
  description: string;
  frequencies: TaskFrequency[];
  done: boolean;
  done_at: string | null;
  done_by: PersonRef | null;
  note: string | null;
  images: ChecklistImage[];
}

export interface ChecklistSection {
  id: number;
  title: string;
  /** The supervisor's grade, 0 to 10; null until graded. */
  grade: number | null;
  tasks_done: number;
  tasks: number;
  items: ChecklistItem[];
}

interface ChecklistBase {
  id: number;
  visit_id: number;
  scope_of_work: ScopeLink | null;
  sections_total: number;
  sections: ChecklistSection[];
  created_at: string | null;
  updated_at: string | null;
}

/** The supervisor's copy: a grade for each section, and their average as a percentage. */
export interface SupervisorChecklist extends ChecklistBase {
  kind: 'supervisor';
  overall_percent: number | null;
  sections_graded: number;
}

/** A QA technician's report: notes, photos of the whole visit, and when it was submitted. */
export interface QaChecklist extends ChecklistBase {
  kind: 'qa';
  qa_technician: PersonRef | null;
  notes: string | null;
  submitted_at: string | null;
  images: ChecklistImage[];
}

export type Checklist = SupervisorChecklist | QaChecklist;

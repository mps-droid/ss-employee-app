import type { Amount } from '../utils/money';
import type { Address } from './common';
import type { Series } from './bookings';
import type { InvoiceSummary } from './invoices';
import type { VisitRow } from './visits';

/**
 * A BDM's or salesperson's clients, their sheets (a walk-through of the site) and their scopes
 * of work (what gets cleaned), as ss-backend's client, client-sheet and scope mappers send them.
 */

/** How the client became the employee's: given by the office, added by them, or moved to them. */
export type ClientSource = 'office' | 'added' | 'moved';

/** A client in a BDM's or salesperson's list (GET /clients), by name. */
export interface StaffClient {
  id: number;
  name: string | null;
  email: string | null;
  phone: string | null;
  client_type: string | null;
  source: ClientSource | null;
  /** When the client became theirs. */
  assigned_at: string | null;
}

/**
 * A client's account (GET /clients/:id): the users row, less what only the server sees. Only
 * the fields the app reads are named here.
 */
export interface ClientAccount {
  id: number;
  name: string | null;
  email: string | null;
  phone: string | null;
  /** Gets a copy of the client's emails. */
  cc_email: string | null;
  user_type: string;
  client_type: string | null;
  status: string | null;
  created_at: string;
  updated_at: string;
}

/** POST /clients: the new client, and whether their welcome email with the sign-in went out. */
export interface AddedClient extends ClientAccount {
  credentials_emailed: boolean;
}

/** One of the client's saved addresses, which always has an id. */
export interface ClientAddress extends Address {
  id: number;
  user_id: number;
}

/** One area of a site, from the walk-through. */
export interface SheetArea {
  id: number;
  service_area: string | null;
  flooring_type: string | null;
  special_requests: string | null;
  num_desks_trash_cans: number | null;
  stalls: number | null;
  sinks: number | null;
  restrooms: number | null;
}

/** A sheet in full. The percentages say how much of the floor is each kind. */
export interface Sheet {
  id: number;
  client_id: number;
  title: string | null;
  address: Address | null;
  /** The server keeps it as text. */
  estimated_sqft: string | null;
  walkaround_minutes: number | null;
  service_days: string | null;
  carpet_percentage: number;
  concrete_percentage: number;
  vct_lvt_percentage: number;
  tile_percentage: number;
  areas: SheetArea[];
  shared_at: string | null;
  created_at: string;
  updated_at: string;
}

/** A sheet in a list: the address on one line, no areas. */
export interface SheetRow {
  id: number;
  title: string | null;
  address: string | null;
  shared_at: string | null;
  created_at: string;
  updated_at: string;
}

/** A task of a scope of work, and how often it is due. */
export interface ScopeItem {
  id: number;
  section_id: number;
  description: string;
  is_daily: boolean;
  is_weekly: boolean;
  is_monthly: boolean;
  order: number;
  master_item_id?: number | null;
}

export interface ScopeSection {
  id: number;
  master_section_id: number | null;
  title: string;
  order: number;
  /** A section the office marks in red. */
  is_red: boolean;
  items: ScopeItem[];
}

/** A section of the master scope, which a new scope of work picks from. */
export interface MasterSection {
  id: number;
  title: string;
  client_type: string | null;
  order: number;
  is_red: boolean;
  items: ScopeItem[];
}

/** The sheet a scope was made from. */
export interface SheetLink {
  id: number;
  title: string | null;
}

/** A scope of work in full. */
export interface Scope {
  id: number;
  client_id: number;
  title: string | null;
  client_sheet_id: number | null;
  client_sheet: SheetLink | null;
  client_type: string | null;
  visit_frequency: string | null;
  service_days: string | null;
  service_time: string | null;
  crew_size: number | null;
  hours_per_visit: number | null;
  notes: string | null;
  sections: ScopeSection[];
  shared_at: string | null;
  created_at: string;
  updated_at: string;
}

/** A scope of work in a list: no sections. */
export interface ScopeRow {
  id: number;
  title: string | null;
  client_sheet: SheetLink | null;
  visit_frequency: string | null;
  shared_at: string | null;
  created_at: string;
  updated_at: string;
}

/** GET /scopes/:id/pdf: the scope of work made into a PDF. */
export interface ScopePdf {
  file_url: string;
  file_name: string;
}

/**
 * The client page's short rows of each document. Amounts the server leaves as stored may come
 * as text.
 */
export interface FlowEnquiry {
  id: number;
  status: string;
  needed_on: string | null;
  created_at: string;
  updated_at: string;
}

export interface FlowCalculation {
  id: number;
  title: string;
  scope_of_work_id: number | null;
  client_sheet_id: number | null;
  total_operational_cost: number | null;
  created_at: string;
  updated_at: string;
}

export interface FlowEstimate {
  id: number;
  title: string;
  status: string;
  scope_of_work_id: number | null;
  cost_calculation_id: number | null;
  total_price: number | null;
  signed_date: string | null;
  shared_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface FlowQuote {
  id: number;
  title: string;
  status: string;
  scope_of_work_id: number | null;
  cost_calculation_id: number | null;
  estimate_id: number | null;
  payment_status: string | null;
  total_due: Amount;
  shared_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface FlowServiceRequest {
  id: number;
  title: string;
  status: string;
  estimate_id: number | null;
  quote_id: number | null;
  total_due: Amount;
  shared_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface FlowContract {
  id: number;
  title: string;
  status: string;
  estimate_id: number | null;
  total_monthly_price: Amount;
  shared_at: string | null;
  created_at: string;
  updated_at: string;
}

/** The client as their page names them. */
export interface FlowClient {
  id: number;
  name: string | null;
  email: string | null;
  phone: string | null;
  client_type: string | null;
}

/**
 * GET /clients/:id/flow: the client and every document of their flow as short rows, newest
 * first; bookings are their repeating bookings still running and their next visits.
 */
export interface ClientFlow {
  client: FlowClient;
  addresses: ClientAddress[];
  enquiries: FlowEnquiry[];
  client_sheets: SheetRow[];
  scopes_of_work: ScopeRow[];
  cost_calculations: FlowCalculation[];
  estimates: FlowEstimate[];
  quotes: FlowQuote[];
  service_requests: FlowServiceRequest[];
  contracts: FlowContract[];
  bookings: { repeating: Series[]; upcoming: VisitRow[] };
  invoices: InvoiceSummary[];
}

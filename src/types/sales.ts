/**
 * The documents a BDM or salesperson makes for a client, as ss-backend's sales mapper sends
 * them: estimates, quotes and quote drafts, and service requests. Amounts the mapper reads
 * come as numbers (null when unset); a few the server passes on as stored come as text, and
 * say so.
 */

/** The client a document is for. */
export interface DocumentClient {
  id: number;
  email: string | null;
  name: string | null;
}

/** How a line is priced: by square feet, by hours, or neither. */
export type CalculationType = 'sqft' | 'hour' | 'na';

/** A line of a quote. sqft and hour come as text ("1200.00"). */
export interface QuoteItem {
  id: number;
  service_request_id: number | null;
  description: string;
  frequency: string | null;
  quantity: number;
  calculation_type: CalculationType | null;
  sqft: string | null;
  hour: string | null;
  unit_price: number | null;
  amount: number | null;
}

/** A quote in a list: no signature. */
export interface QuoteSummary {
  id: number;
  user_id: number;
  scope_of_work_id: number | null;
  cost_calculation_id: number | null;
  estimate_id: number | null;
  client: DocumentClient | null;
  ref_type: string | null;
  ref_no: string;
  service_dates: string;
  due_date: string | null;
  date: string | null;
  to_company_name: string;
  address_1: string | null;
  address_2: string | null;
  total_due: number | null;
  status: string;
  job_status: string | null;
  payment_status: string | null;
  pdf_url: string | null;
  expires_at: string | null;
  invoice_id: number | null;
  shared_at: string | null;
  sent_at: string | null;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
  items: QuoteItem[];
}

/** A quote in full. signature is an image (a data URL). */
export interface Quote extends QuoteSummary {
  signature: string | null;
}

/** A saved quote draft, in a list. */
export interface QuoteDraftSummary {
  id: number;
  ref_type: string | null;
  ref_no: string;
  updated_at: string;
}

/** A line of a service request. */
export interface RequestItem {
  id: number;
  description: string;
  frequency: string | null;
  quantity: number;
  unit_price: number | null;
  amount: number | null;
}

/**
 * A service request in a list. joined: it adds to an estimate or quote, whose lines carry it
 * and which went to the client instead of it.
 */
export interface ServiceRequestSummary {
  id: number;
  user_id: number;
  estimate_id: number | null;
  quote_id: number | null;
  joined: boolean;
  client: DocumentClient | null;
  ref_type: string | null;
  ref_no: string;
  service_days: string | null;
  due_date: string | null;
  date: string | null;
  to_company_name: string | null;
  address_1: string | null;
  address_2: string | null;
  total_due: number | null;
  status: string;
  job_status: string | null;
  payment_status: string | null;
  signed_file_url: string | null;
  shared_at: string | null;
  sent_at: string | null;
  signed_at: string | null;
  created_at: string;
  updated_at: string;
  items: RequestItem[];
}

export interface ServiceRequest extends ServiceRequestSummary {
  signature: string | null;
}

/** A line of an estimate's price table. */
export interface PriceLine {
  id: number;
  service_request_id: number | null;
  name: string;
  frequency: string | null;
  price: number | null;
  hours: number | null;
  personnel: number | null;
}

/** An estimate in a list. */
export interface EstimateSummary {
  id: number;
  user_id: number;
  scope_of_work_id: number | null;
  cost_calculation_id: number | null;
  bid_id: number | null;
  total_price: number | null;
  client_company_name: string | null;
  address_line_1: string | null;
  address_line_2: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  contact_name: string | null;
  contact_phone: string | null;
  contact_fax: string | null;
  contact_email: string | null;
  client_email: string | null;
  signed_date: string | null;
  frequency: string | null;
  status: string | null;
  file_url: string | null;
  signed_file_url: string | null;
  shared_at: string | null;
  sent_at: string | null;
  signed_at: string | null;
  created_at: string;
  updated_at: string;
}

/**
 * A task of an estimate's own copy of the scope of work. One copied from the scope keeps its
 * section_id and master_item_id; one added on the estimate has neither.
 */
export interface EstimateScopeItem {
  id: number;
  description: string;
  is_daily: boolean;
  is_weekly: boolean;
  is_monthly: boolean;
  order: number;
  section_id?: number;
  master_item_id?: number | null;
}

/** A section of an estimate's copy of the scope: GET /estimates/:id/scope lists them. */
export interface EstimateScopeSection {
  id: number;
  title: string;
  is_red: boolean;
  order: number;
  master_section_id?: number | null;
  /** The server allows a section without items. */
  items?: EstimateScopeItem[];
}

/** An estimate in full, with its price table and its own copy of the scope of work. */
export interface Estimate extends EstimateSummary {
  price_lines: PriceLine[];
  signature: string | null;
  /** The copy as stored; some databases hand the column back as JSON text. */
  scope_sections: EstimateScopeSection[] | string | null;
}

/** A price line worked out from a calculation and its bid, not saved yet. */
export interface DraftPriceLine {
  name: string;
  frequency: string | null;
  price: number;
  hours: number | null;
  personnel: number | null;
}

/**
 * GET /estimates/draft: what a new estimate for the client (and scope, calculation and bid)
 * starts from, saving nothing. The address is the scope's sheet's, or the client's primary
 * one; price_lines is empty unless a calculation prices it.
 */
export interface EstimateDraft {
  user_id: number;
  scope_of_work_id: number | null;
  cost_calculation_id: number | null;
  bid_id: number | null;
  client_company_name: string | null;
  address_line_1: string | null;
  address_line_2: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  contact_name: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  frequency: string | null;
  price_lines: DraftPriceLine[];
  total_price: number;
}

/** GET /quotes/next-ref and /service-requests/next-ref: the next free reference for a kind of work. */
export interface NextRef {
  ref_no: string;
  sequence: number;
}

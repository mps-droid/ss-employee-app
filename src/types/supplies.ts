import type { PersonRef } from './common';

/**
 * Supply and equipment requests, as ss-backend's supply-request and inventory mappers send
 * them. A request's status is one of SUPPLY_STATUS's values.
 */

export type SupplyKind = 'supply' | 'equipment';

/** The visit a request was asked from. */
export interface SupplyVisit {
  id: number;
  number: string | null;
  title: string | null;
  date: string | null;
  start_time: string | null;
  client: PersonRef | null;
  guest: { id: number; name: string } | null;
  address: string | null;
}

/**
 * A request as the crew sees it (the app's routes all answer with this view): the mapper's
 * fields, and whether it is the employee's own and what they may do with it now.
 */
export interface SupplyRequest {
  id: number;
  kind: SupplyKind;
  /** id is null when the person named an item that isn't on the office's list. */
  item: { id: number | null; name: string };
  quantity: number;
  note: string | null;
  status: string;
  visit: SupplyVisit | null;
  requested_by: PersonRef | null;
  requested_at: string | null;
  granted_quantity: number | null;
  answer_note: string | null;
  answered_by: PersonRef | null;
  answered_at: string | null;
  cancelled_at: string | null;
  received_quantity: number | null;
  receipt_note: string | null;
  received_by: PersonRef | null;
  received_at: string | null;
  images: Array<{ id: number; url: string }>;
  mine: boolean;
  /** The employee asked for it and the office hasn't answered yet. */
  can_cancel: boolean;
  /** It was granted, and the employee is the one who marks it received. */
  can_receive: boolean;
}

/** A supply on the office's list. */
export interface Product {
  id: number;
  name: string;
  description: string | null;
  quantity: number;
  images: Array<{ id: number; file_name: string; url: string }>;
  created_at: string;
}

/** Equipment on the office's list. */
export interface Equipment {
  id: number;
  name: string;
  quantity: number;
}

import type { CalculationType } from './sales';

/** Invoices (BDMs only), as ss-backend's invoice mapper sends them. */

/**
 * Where an invoice stands: draft or scheduled before it goes out, then sent, deposit_paid or
 * overdue, and paid or cancelled at the end.
 */
export type InvoiceState =
  | 'draft'
  | 'scheduled'
  | 'sent'
  | 'deposit_paid'
  | 'overdue'
  | 'paid'
  | 'cancelled';

export interface InvoiceItem {
  id: number;
  description: string;
  frequency: string | null;
  quantity: number;
  calculation_type: CalculationType;
  sqft: number | null;
  hour: number | null;
  start_time: string | null;
  end_time: string | null;
  unit_price: number | null;
  amount: number | null;
  sort_order: number | null;
}

/** How a recurring invoice repeats. */
export interface InvoiceRecurring {
  id: number;
  frequency: string;
  status: string;
  next_billing_date: string;
  end_date: string | null;
  max_occurrences: number | null;
  occurrences_generated: number;
}

/** An invoice in a list. ref_no is the invoice's own number; custom_ref_no the one the BDM set. */
export interface InvoiceSummary {
  id: number;
  ref_no: string;
  custom_ref_no: string | null;
  event_name: string | null;
  billing_date: string | null;
  due_date: string | null;
  service_dates: string | null;
  total_due: number | null;
  amount_due_now: number | null;
  payment_status: string | null;
  state: InvoiceState;
  payment_url: string | null;
  pdf_url: string | null;
  user_id: number;
  client_name: string | null;
  to_company_name: string;
  payment_stage: string;
  status: string;
  is_historical: boolean;
  scheduled_send_at: string | null;
  last_sent_at: string | null;
  contract_id: number | null;
  reminder_count: number;
  last_reminder_at: string | null;
}

/** An invoice in full. */
export interface Invoice extends InvoiceSummary {
  quote_id: number | null;
  invoice_date: string | null;
  address_1: string | null;
  address_2: string | null;
  signature: string | null;
  deposit_required: boolean;
  deposit_percentage: number | null;
  deposit_amount: number | null;
  balance_amount: number | null;
  balance_due_date: string | null;
  deposit_paid_at: string | null;
  balance_sent_at: string | null;
  balance_paid_at: string | null;
  paid_amount: number | null;
  paid_at: string | null;
  items: InvoiceItem[];
  recurring: InvoiceRecurring | null;
}

/** A line of an invoice drafted from a contract: the contract's monthly price. */
export interface DraftLine {
  description: string;
  quantity: number;
  unit_price: number;
  amount: number;
}

/**
 * GET /contracts/:id/invoice-draft: what an invoice for the contract would hold, for the
 * form; nothing is saved. It is billed today and repeats monthly, and its one line (when the
 * contract has a price) is the monthly price.
 */
export interface ContractInvoiceDraft {
  contract_id: number;
  user_id: number;
  to_company_name: string | null;
  address_1: string | null;
  address_2: string | null;
  billing_date: string;
  invoice_date: string;
  due_date: string;
  service_start: string;
  service_end: string;
  items: DraftLine[];
  total_due: number;
  is_recurring: boolean;
  recurring_frequency: string;
  recurring_max_occurrences: number;
  contract: {
    id: number;
    status: string;
    client_company_name: string | null;
    total_monthly_price: number | null;
    contract_date: string | null;
  };
}

/** GET /invoices/next-ref?ref_type=: the number a new invoice of that kind would get. */
export interface InvoiceNextRef {
  ref_no: string;
  sequence: number;
}

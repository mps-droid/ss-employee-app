// What a BDM or salesperson makes for a client, and where each one stands: documents the client
// signs (estimates, contracts, service requests), quotes, invoices and repeating bookings. The
// words follow the admin panel's, so the office and the app say the same thing.

import type { Tone } from '../theme';
import type { CalculationType } from '../types/sales';
import type { StatusDisplay } from './statuses';

const TAGS: Record<string, StatusDisplay> = {
  // Signing. Estimates and contracts use lowercase codes; service requests and quotes use
  // uppercase ones, which fall back to these below.
  draft: { label: 'Draft', tone: 'neutral' },
  pending_signature: { label: 'Waiting for signature', tone: 'warning' },
  signed: { label: 'Signed', tone: 'success' },
  completed: { label: 'Signed', tone: 'success' },
  declined: { label: 'Declined', tone: 'danger' },
  voided: { label: 'Voided', tone: 'neutral' },
  // DocuSign couldn't reach the client: the email to them bounced.
  failed: { label: 'Email bounced', tone: 'danger' },
  // Service requests and quotes
  SAVED: { label: 'Sent', tone: 'info' },
  NOT_PAID: { label: 'Not paid', tone: 'warning' },
  PAID: { label: 'Paid', tone: 'success' },
  CASH_PAID: { label: 'Paid (cash)', tone: 'success' },
  CHECK_PAID: { label: 'Paid (check)', tone: 'success' },
  ACH_PAID: { label: 'Paid (ACH)', tone: 'success' },
  EXPIRED: { label: 'Expired', tone: 'neutral' },
  NOT_BOOKED: { label: 'Not booked', tone: 'neutral' },
  BOOKED: { label: 'Booked', tone: 'success' },
  // Invoices
  scheduled: { label: 'Scheduled', tone: 'info' },
  sent: { label: 'Sent', tone: 'info' },
  deposit_paid: { label: 'Deposit paid', tone: 'success' },
  overdue: { label: 'Overdue', tone: 'danger' },
  paid: { label: 'Paid', tone: 'success' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
  // Repeating bookings
  active: { label: 'Active', tone: 'success' },
  ending: { label: 'Ending soon', tone: 'warning' },
  ended: { label: 'Ended', tone: 'neutral' },
};

/** { label, tone } for any of the statuses above, or the code in words. */
export const documentStatusDisplay = (code?: string | null): StatusDisplay => {
  if (!code) {
    return { label: 'Unknown', tone: 'neutral' };
  }
  const known = TAGS[code] || TAGS[String(code).toLowerCase()];
  if (known) {
    return known;
  }
  const words = String(code).replace(/_/g, ' ').toLowerCase();
  return {
    label: words.charAt(0).toUpperCase() + words.slice(1),
    tone: 'neutral',
  };
};

const codeOf = (status?: string | null) => String(status || '').toLowerCase();

/** A copy waits for the client's signature (an estimate's or contract's, or a sent request). */
export const isAwaitingSignature = (status?: string | null): boolean =>
  ['pending_signature', 'saved'].includes(codeOf(status));

/** Never sent yet. */
export const isDraftDocument = (status?: string | null): boolean =>
  codeOf(status) === 'draft';

const ENDINGS: Record<string, string> = {
  declined: 'The client declined to sign it.',
  voided: 'Its copy for signing was voided.',
  failed:
    'DocuSign couldn’t deliver it: the email to the client bounced. Check their email address.',
};

/** What saving an edited document does, given where it stands: { tone, text }. */
export const savingNote = (
  status?: string | null,
): { tone: Tone; text: string } => {
  const code = codeOf(status);
  if (code === 'draft') {
    return {
      tone: 'info',
      text: 'Not sent yet. Saving makes the PDF and sends it to the client to sign.',
    };
  }
  if (isAwaitingSignature(code)) {
    return {
      tone: 'info',
      text: 'A copy is waiting for the client’s signature. Saving sends a new copy and voids the one waiting.',
    };
  }
  if (code === 'signed') {
    return {
      tone: 'warning',
      text: 'The client already signed it. Saving drops the signed copy and sends them a new one to sign.',
    };
  }
  if (ENDINGS[code]) {
    return {
      tone: 'warning',
      text: `${ENDINGS[code]} Saving sends the client a new copy to sign.`,
    };
  }
  return {
    tone: 'info',
    text: 'Saving makes a new PDF and sends the client a new copy to sign.',
  };
};

/** Signed by the client, so saving again would send it back for signature. */
export const isSigned = (status?: string | null): boolean =>
  codeOf(status) === 'signed';

/** Paid in any way, online or at the office. */
export const isPaid = (paymentStatus?: string | null): boolean =>
  ['PAID', 'CASH_PAID', 'CHECK_PAID', 'ACH_PAID'].includes(
    String(paymentStatus || ''),
  );

// The kinds of work a reference number starts with (RHK454, CM12…).
export const REF_TYPES = [
  { value: 'RHK', label: 'RHK', description: 'Residential – Housekeeping' },
  { value: 'RM', label: 'RM', description: 'Residential – Maintenance' },
  {
    value: 'RFM',
    label: 'RFM',
    description: 'Residential – Floor Maintenance',
  },
  { value: 'CHK', label: 'CHK', description: 'Commercial – Housekeeping' },
  { value: 'CM', label: 'CM', description: 'Commercial – Maintenance' },
  { value: 'CFM', label: 'CFM', description: 'Commercial – Floor Maintenance' },
];

export const refTypeName = (value?: string | null): string => {
  const found = REF_TYPES.find(type => type.value === value);
  return found ? `${found.value} (${found.description})` : value || '';
};

// How often a line's work is done, printed on the document.
export const LINE_FREQUENCIES = [
  'One-Time',
  'Weekly',
  'Bi-Weekly',
  'Monthly',
  'Quarterly',
  'Yearly',
];

// How an invoice line is priced: quantity × price, times the square feet or hours when set.
export const CALCULATION_TYPES: Array<{
  value: CalculationType;
  label: string;
}> = [
  { value: 'na', label: 'Fixed' },
  { value: 'sqft', label: 'Per sq ft' },
  { value: 'hour', label: 'Per hour' },
];

export const RECURRING_FREQUENCIES = [
  { value: 'WEEKLY', label: 'Weekly' },
  { value: 'BIWEEKLY', label: 'Every 2 weeks' },
  { value: 'MONTHLY', label: 'Monthly' },
  { value: 'QUARTERLY', label: 'Quarterly' },
  { value: 'YEARLY', label: 'Yearly' },
];

export const DEFAULT_DEPOSIT_PERCENTAGE = 25;

// Once a payment is in, the server refuses changes to an invoice's total or deposit terms.
export const TERMS_LOCKED_STAGES = [
  'DEPOSIT_PAID',
  'BALANCE_PENDING',
  'COMPLETED',
];

export const PAYMENT_STAGE_NAMES: Record<string, string> = {
  FULL: 'One payment',
  DEPOSIT_PENDING: 'Waiting for the deposit',
  DEPOSIT_PAID: 'Deposit paid; balance not sent yet',
  BALANCE_PENDING: 'Balance sent, waiting for payment',
  COMPLETED: 'Paid in full',
};

// Days of the week as the server spells them for a weekly repeating booking.
export const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

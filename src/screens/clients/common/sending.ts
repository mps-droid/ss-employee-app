import { Alert } from 'react-native';
import { isApiError } from '../../../api/client';
import type { PickerOption } from '../../../components';
import { documentStatusDisplay, isPaid } from '../../../constants/documents';
import type { ClientFlow } from '../../../types/clients';
import type { Address } from '../../../types/common';
import { errorMessage } from '../../../utils/feedback';

/** The documents of the client's page a new service request can add to. */
type FlowDocuments = Pick<ClientFlow, 'estimates' | 'quotes'>;

/**
 * Sending a document saves it first, then makes its PDF and sends it (DocuSign, email). When
 * the server fails partway, or the answer never arrives, it may already be saved, and sending
 * again would make a second one.
 */
export const mayHaveSaved = (error: unknown): boolean =>
  !isApiError(error) || !error.status || error.status >= 500;

/** Tells the person to check the client's page before sending again, then goes back there. */
export const warnMaybeSaved = (
  error: unknown,
  what: string,
  onDone: () => void,
) =>
  Alert.alert(
    'Check before sending again',
    `${errorMessage(
      error,
      'The answer didn’t arrive.',
    )} The ${what} may have been saved anyway. Check the client’s page before you send it again.`,
    [{ text: 'OK', onPress: onDone }],
    { cancelable: false },
  );

/** One address as the two lines of a document's "To" block. */
export const addressLines = (
  address:
    | Pick<
        Address,
        'address' | 'address_line_2' | 'city' | 'state' | 'postal_code'
      >
    | null
    | undefined,
): { line1: string; line2: string } => {
  if (!address) {
    return { line1: '', line2: '' };
  }
  const street = [address.address, address.address_line_2]
    .filter(part => part && String(part).trim())
    .join(', ');
  const region = [address.state?.code, address.postal_code]
    .filter(Boolean)
    .join(' ');
  const line2 = [address.city?.name, region].filter(Boolean).join(', ');
  return { line1: street, line2 };
};

/** The client's primary address (the server lists it first), or null. */
export const primaryAddress = <T extends { is_primary: boolean }>(
  addresses: T[] | null | undefined,
): T | null =>
  (addresses || []).find(address => address.is_primary) ||
  (addresses || [])[0] ||
  null;

/**
 * What a new service request can add to: one of the client's estimates or quotes. A paid quote
 * takes no new lines, so a request for it goes out on its own.
 */
export const addsToOptions = (
  flow: FlowDocuments | null | undefined,
): PickerOption<string>[] => [
  ...(flow?.estimates || []).map(estimate => ({
    value: `estimate:${estimate.id}`,
    label: `Estimate: ${estimate.title || estimate.id}`,
    description: `Estimate · ${documentStatusDisplay(estimate.status).label}`,
  })),
  ...(flow?.quotes || []).map(quote => ({
    value: `quote:${quote.id}`,
    label: `Quote: ${quote.title || quote.id}`,
    description: `Quote · ${
      isPaid(quote.payment_status)
        ? 'paid'
        : documentStatusDisplay(quote.status).label
    }`,
  })),
];

/** { estimate_id } or { quote_id } for a picker value, or {}. */
export const addsToBody = (
  value: string | null | undefined,
): { estimate_id?: number; quote_id?: number } => {
  const [kind, id] = String(value || '').split(':');
  if (kind === 'estimate' && id) {
    return { estimate_id: Number(id) };
  }
  if (kind === 'quote' && id) {
    return { quote_id: Number(id) };
  }
  return {};
};

/** What saving does with a request and the estimate or quote it adds to. */
export const addsToNote = (
  value: string | null | undefined,
  flow: FlowDocuments | null | undefined,
): string => {
  const { estimate_id: estimateId, quote_id: quoteId } = addsToBody(value);
  if (estimateId) {
    const estimate = (flow?.estimates || []).find(e => e.id === estimateId);
    const name = estimate?.title || `Estimate ${estimateId}`;
    return `Its lines join the estimate “${name}”, which goes to the client again for a new signature (the copy waiting now is voided). The request isn’t sent on its own.`;
  }
  if (quoteId) {
    const quote = (flow?.quotes || []).find(q => q.id === quoteId);
    const name = quote?.title || `Quote ${quoteId}`;
    if (isPaid(quote?.payment_status)) {
      return `Quote ${name} is paid, so it takes no new lines: this request goes to the client on its own, to sign.`;
    }
    if (String(quote?.status).toUpperCase() === 'DRAFT') {
      return `Its lines join the draft quote ${name}; they go out when that quote is sent. The request isn’t sent on its own.`;
    }
    return `Its lines join quote ${name}, which is emailed and texted to the client again. The request isn’t sent on its own.`;
  }
  return 'It goes to the client by email, to sign through DocuSign, and shows in their app.';
};

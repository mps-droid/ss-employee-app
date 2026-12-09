import { formatDay, formatTimeRange } from '../../utils/date';

// How a visit is named, dated and placed, the same on every screen.

/**
 * What these read of a visit: its page, a list row, the visit of a time entry or of a supply
 * request, or a crew-schedule visit.
 */
export interface VisitTextSource {
  title?: string | null;
  number?: string | null;
  services?: ReadonlyArray<{ name?: string | null } | null> | null;
  date?: string | null;
  start_time?: string | null;
  end_time?: string | null;
  client?: { name?: string | null } | null;
  guest?: { name?: string | null } | null;
  /** A list row sends the address as one line; one visit sends it whole, with one_line. */
  address?: string | { one_line?: string | null } | null;
}

type VisitLike = VisitTextSource | null | undefined;

export const visitTitle = (visit: VisitLike): string =>
  visit?.title ||
  (visit?.services || [])
    .map(service => service?.name)
    .filter(Boolean)
    .join(', ') ||
  (visit?.number ? `Visit ${visit.number}` : 'Visit');

// Mon, 03/04/2030 · 9:00 AM – 11:00 AM
export const visitWhen = (visit: VisitLike): string =>
  [formatDay(visit?.date), formatTimeRange(visit?.start_time, visit?.end_time)]
    .filter(Boolean)
    .join(' · ');

// The client, and the guest the visit is for when there is one.
export const visitClient = (visit: VisitLike): string => {
  const client = visit?.client?.name;
  const guest = visit?.guest?.name;
  if (client && guest) {
    return `${client} (guest: ${guest})`;
  }
  return client || guest || '';
};

// A list row sends the address as one line; one visit sends it whole, with one_line.
export const visitAddress = (visit: VisitLike): string =>
  typeof visit?.address === 'string'
    ? visit.address
    : visit?.address?.one_line || '';

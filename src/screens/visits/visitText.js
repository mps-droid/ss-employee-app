import { formatDay, formatTimeRange } from '../../utils/date';

// How a visit is named, dated and placed, the same on every screen.

export const visitTitle = visit =>
  visit?.title ||
  (visit?.services || [])
    .map(service => service?.name)
    .filter(Boolean)
    .join(', ') ||
  (visit?.number ? `Visit ${visit.number}` : 'Visit');

// Mon, 03/04/2030 · 9:00 AM – 11:00 AM
export const visitWhen = visit =>
  [formatDay(visit?.date), formatTimeRange(visit?.start_time, visit?.end_time)]
    .filter(Boolean)
    .join(' · ');

// The client, and the guest the visit is for when there is one.
export const visitClient = visit => {
  const client = visit?.client?.name;
  const guest = visit?.guest?.name;
  if (client && guest) {
    return `${client} (guest: ${guest})`;
  }
  return client || guest || '';
};

// A list row sends the address as one line; one visit sends it whole, with one_line.
export const visitAddress = visit =>
  typeof visit?.address === 'string'
    ? visit.address
    : visit?.address?.one_line || '';

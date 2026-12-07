/**
 * How each status reads and looks, so every screen agrees. Tones: info, warning, success,
 * danger and neutral (see theme tones).
 */
export const VISIT_STATUS = {
  PENDING: 'PENDING',
  ACCEPTED: 'ACCEPTED',
  ONGOING: 'ONGOING',
  SUCCESS: 'SUCCESS',
  REJECTED: 'REJECTED',
  CANCELLED: 'CANCELLED',
};

const VISIT_STATUS_DISPLAY = {
  PENDING: { label: 'Pending', tone: 'warning' },
  ACCEPTED: { label: 'Scheduled', tone: 'info' },
  ONGOING: { label: 'In progress', tone: 'warning' },
  SUCCESS: { label: 'Completed', tone: 'success' },
  REJECTED: { label: 'Rejected', tone: 'danger' },
  CANCELLED: { label: 'Cancelled', tone: 'danger' },
};

// A crew member's attendance on a visit.
const CREW_STATUS_DISPLAY = {
  PENDING: { label: 'Not here yet', tone: 'neutral' },
  PRESENT: { label: 'Present', tone: 'success' },
  LATE: { label: 'Late', tone: 'warning' },
  ABSENT: { label: 'Absent', tone: 'danger' },
};

const LEAVE_STATUS_DISPLAY = {
  PENDING: { label: 'Pending', tone: 'warning' },
  ACCEPTED: { label: 'Approved', tone: 'success' },
  APPROVED: { label: 'Approved', tone: 'success' },
  REJECTED: { label: 'Rejected', tone: 'danger' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
};

export const SUPPLY_STATUS = {
  WAITING: 'waiting',
  GRANTED: 'granted',
  DECLINED: 'declined',
  CANCELLED: 'cancelled',
  RECEIVED: 'received',
  PARTLY_RECEIVED: 'partly_received',
  NOT_RECEIVED: 'not_received',
};

const SUPPLY_STATUS_DISPLAY = {
  WAITING: { label: 'Waiting', tone: 'warning' },
  GRANTED: { label: 'Granted', tone: 'info' },
  DECLINED: { label: 'Declined', tone: 'danger' },
  CANCELLED: { label: 'Cancelled', tone: 'neutral' },
  RECEIVED: { label: 'Received', tone: 'success' },
  PARTLY_RECEIVED: { label: 'Partly received', tone: 'warning' },
  NOT_RECEIVED: { label: 'Not received', tone: 'danger' },
};

// What a visit photo shows, when its uploader says.
export const PHOTO_KINDS = [
  { value: 'before', label: 'Before' },
  { value: 'after', label: 'After' },
  { value: 'issue', label: 'Issue' },
];

export const photoKindLabel = kind =>
  PHOTO_KINDS.find(option => option.value === kind)?.label || '';

const titleCase = value =>
  String(value)
    .toLowerCase()
    .replace(/_/g, ' ')
    .replace(/^\w/, c => c.toUpperCase());

const display = (map, status) => {
  const key = String(status || '').toUpperCase();
  if (!key) {
    return { label: 'Unknown', tone: 'neutral' };
  }
  return map[key] || { label: titleCase(key), tone: 'neutral' };
};

export const visitStatusDisplay = status =>
  display(VISIT_STATUS_DISPLAY, status);
export const crewStatusDisplay = status => display(CREW_STATUS_DISPLAY, status);
export const leaveStatusDisplay = status =>
  display(LEAVE_STATUS_DISPLAY, status);
export const supplyStatusDisplay = status =>
  display(SUPPLY_STATUS_DISPLAY, status);

// A visit nobody works any more: cancelled or rejected by the office.
export const isClosedVisit = status =>
  [VISIT_STATUS.CANCELLED, VISIT_STATUS.REJECTED].includes(
    String(status || '').toUpperCase(),
  );

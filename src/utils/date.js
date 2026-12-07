/**
 * Dates and times as the business shows them: MM/DD/YYYY and h:mm AM/PM, in Eastern time.
 * The API sends calendar dates as "YYYY-MM-DD", times of day as 24-hour "HH:mm", and moments
 * as ISO timestamps with the Eastern offset ("2026-11-19T09:05:00-05:00").
 */
const ZONE = 'America/New_York';

const pad = n => String(n).padStart(2, '0');
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATE_PREFIX = /^(\d{4})-(\d{2})-(\d{2})/;
// A US calendar date, "12/06/2026" or "12-06-2026", as some older records hold it.
const US_DATE = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/;
const TIME = /^(\d{1,2}):(\d{2})/;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const easternDate = new Intl.DateTimeFormat('en-US', {
  timeZone: ZONE,
  month: '2-digit',
  day: '2-digit',
  year: 'numeric',
});
const easternTime = new Intl.DateTimeFormat('en-US', {
  timeZone: ZONE,
  hour: 'numeric',
  minute: '2-digit',
});

const toMs = value => {
  if (value instanceof Date) {
    return value.getTime();
  }
  if (typeof value === 'number') {
    return value;
  }
  return Date.parse(value);
};

const isBlank = value => value === undefined || value === null || value === '';

/**
 * 11/10/2026. A calendar date from the API ("2026-11-10") is shown as it is, and a Date the
 * user picked uses its local day; a timestamp is shown as the day it is in Eastern time.
 */
export const formatDate = (value, fallback = '') => {
  if (isBlank(value)) {
    return fallback;
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime())
      ? fallback
      : `${pad(value.getMonth() + 1)}/${pad(
          value.getDate(),
        )}/${value.getFullYear()}`;
  }
  const day = DATE_ONLY.exec(String(value));
  if (day) {
    return `${day[2]}/${day[3]}/${day[1]}`;
  }
  const us = US_DATE.exec(String(value).trim());
  if (us) {
    return `${pad(us[1])}/${pad(us[2])}/${us[3]}`;
  }
  const ms = toMs(value);
  return Number.isNaN(ms) ? String(value) : easternDate.format(ms);
};

/** "14:05" or "14:05:00" → 2:05 PM. */
export const formatTime = (value, fallback = '') => {
  if (isBlank(value)) {
    return fallback;
  }
  const match = TIME.exec(String(value));
  if (!match) {
    return String(value);
  }
  const hours = Number(match[1]);
  return `${hours % 12 || 12}:${match[2]} ${hours < 12 ? 'AM' : 'PM'}`;
};

/** A timestamp → its time of day in Eastern time, 2:05 PM. */
export const formatClock = (value, fallback = '') => {
  if (isBlank(value)) {
    return fallback;
  }
  const ms = toMs(value);
  return Number.isNaN(ms) ? fallback : easternTime.format(ms);
};

/** A timestamp → 11/10/2026, 2:05 PM in Eastern time. */
export const formatDateTime = (value, fallback = '') => {
  if (isBlank(value)) {
    return fallback;
  }
  const ms = toMs(value);
  return Number.isNaN(ms)
    ? fallback
    : `${easternDate.format(ms)}, ${easternTime.format(ms)}`;
};

/** A visit's day: "2030-03-04" → Mon, 03/04/2030. */
export const formatDay = (value, fallback = '') => {
  if (isBlank(value)) {
    return fallback;
  }
  const day = DATE_ONLY.exec(String(value));
  if (!day) {
    return formatDate(value, fallback);
  }
  const weekday =
    WEEKDAYS[new Date(Date.UTC(+day[1], +day[2] - 1, +day[3])).getUTCDay()];
  return `${weekday}, ${day[2]}/${day[3]}/${day[1]}`;
};

/** 9:00 AM – 11:00 AM, or just the start when there is no end. */
export const formatTimeRange = (start, end) => {
  if (!start) {
    return '';
  }
  return end ? `${formatTime(start)} – ${formatTime(end)}` : formatTime(start);
};

/**
 * The calendar day of a date-and-time the API stores as a day (a leave day arrives as
 * "2026-11-20T00:00:00.000Z"): the date part, as written, with no time-zone change.
 */
export const formatCalendarDay = (value, fallback = '') => {
  const day = DATE_PREFIX.exec(String(value || ''));
  return day ? `${day[2]}/${day[3]}/${day[1]}` : formatDate(value, fallback);
};

/** Rewrites every "YYYY-MM-DD" inside free text, such as "2030-11-01 - 2030-11-30". */
export const formatDatesInText = value =>
  String(value || '').replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, '$2/$3/$1');

/** Today's date in New York, as "YYYY-MM-DD": the day the API counts as today. */
export const todayInEastern = (now = Date.now()) => {
  const [month, day, year] = easternDate.format(now).split('/');
  return `${year}-${month}-${day}`;
};

/** "2026-11-10" moved by whole days → "2026-11-12". */
export const addDays = (apiDate, days) => {
  const day = DATE_ONLY.exec(String(apiDate));
  if (!day) {
    return apiDate;
  }
  const d = new Date(Date.UTC(+day[1], +day[2] - 1, +day[3] + days));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(
    d.getUTCDate(),
  )}`;
};

/** A Date the user picked → "2026-11-10", the calendar-date format the API takes. */
export const toApiDate = date =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/**
 * A calendar date the server keeps as text → "2026-11-10"; '' when it can't be read. Older
 * records may hold "11/10/2026", "11-10-2026" or a timestamp, as the office panel allows.
 */
export const readApiDate = value => {
  const text = String(value ?? '').trim();
  const day = DATE_PREFIX.exec(text);
  if (day) {
    return `${day[1]}-${day[2]}-${day[3]}`;
  }
  const us = US_DATE.exec(text);
  if (us && +us[1] >= 1 && +us[1] <= 12 && +us[2] >= 1 && +us[2] <= 31) {
    return `${us[3]}-${pad(us[1])}-${pad(us[2])}`;
  }
  return '';
};

/** "2026-11-10" → a Date at local midnight that day, for the date picker. */
export const fromApiDate = value => {
  const day = DATE_PREFIX.exec(String(value || ''));
  return day ? new Date(+day[1], +day[2] - 1, +day[3]) : null;
};

/** Today at midnight on the phone, the earliest day some pickers allow. */
export const startOfToday = () => {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
};

/** 65 → "1 h 5 min"; 0 → "0 min". */
export const formatMinutes = minutes => {
  const total = Math.max(0, Math.round(Number(minutes) || 0));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (!h) {
    return `${m} min`;
  }
  return m ? `${h} h ${m} min` : `${h} h`;
};

/** 3725 → "01:02:05", for running timers. */
export const formatDuration = totalSeconds => {
  const s = Math.max(0, Math.floor(totalSeconds));
  return `${pad(Math.floor(s / 3600))}:${pad(
    Math.floor((s % 3600) / 60),
  )}:${pad(s % 60)}`;
};

/** Milliseconds of an API timestamp, or null. */
export const timestampMs = value => {
  if (isBlank(value)) {
    return null;
  }
  const ms = toMs(value);
  return Number.isNaN(ms) ? null : ms;
};

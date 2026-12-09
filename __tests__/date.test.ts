import {
  addDays,
  formatCalendarDay,
  formatClock,
  formatDate,
  formatDateTime,
  formatDatesInText,
  formatDay,
  formatDuration,
  formatMinutes,
  formatTime,
  formatTimeRange,
  fromApiDate,
  toApiDate,
  todayInEastern,
} from '../src/utils/date';

describe('date helpers', () => {
  it('shows calendar dates as MM/DD/YYYY without moving them', () => {
    expect(formatDate('2026-11-10')).toBe('11/10/2026');
    expect(formatDate(new Date(2026, 0, 5))).toBe('01/05/2026');
    expect(formatDate('', 'Not set')).toBe('Not set');
  });

  it('shows moments in Eastern time', () => {
    // 02:30 UTC is still the evening before in New York.
    expect(formatDate('2026-11-20T02:30:00Z')).toBe('11/19/2026');
    expect(formatClock('2026-11-19T09:05:00-05:00')).toBe('9:05 AM');
    expect(formatClock('2026-11-19T14:05:00Z')).toBe('9:05 AM');
    expect(formatDateTime('2026-11-19T21:30:00-05:00')).toBe(
      '11/19/2026, 9:30 PM',
    );
    expect(formatClock(null, '–')).toBe('–');
  });

  it('turns 24-hour times into AM/PM', () => {
    expect(formatTime('14:30')).toBe('2:30 PM');
    expect(formatTime('00:05:00')).toBe('12:05 AM');
    expect(formatTimeRange('09:00', '11:30')).toBe('9:00 AM – 11:30 AM');
    expect(formatTimeRange('09:00', null)).toBe('9:00 AM');
    expect(formatTimeRange(null, '11:00')).toBe('');
  });

  it('names the day of a visit', () => {
    expect(formatDay('2030-03-04')).toBe('Mon, 03/04/2030');
  });

  it('reads a leave day from its date part only', () => {
    expect(formatCalendarDay('2026-11-20T00:00:00.000Z')).toBe('11/20/2026');
  });

  it('rewrites dates inside text', () => {
    expect(formatDatesInText('2030-11-01 - 2030-11-30')).toBe(
      '11/01/2030 - 11/30/2030',
    );
  });

  it('counts days in the API’s format', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(todayInEastern(Date.UTC(2026, 10, 20, 3, 0))).toBe('2026-11-19');
  });

  it('moves between picker dates and API dates', () => {
    expect(toApiDate(new Date(2026, 9, 7))).toBe('2026-10-07');
    const picked = fromApiDate('2026-10-07');
    expect([
      picked?.getFullYear(),
      picked?.getMonth(),
      picked?.getDate(),
    ]).toEqual([2026, 9, 7]);
    expect(fromApiDate('')).toBeNull();
  });

  it('formats time worked and the running timer', () => {
    expect(formatMinutes(65)).toBe('1 h 5 min');
    expect(formatMinutes(120)).toBe('2 h');
    expect(formatMinutes(0)).toBe('0 min');
    expect(formatDuration(3725)).toBe('01:02:05');
    expect(formatDuration(-5)).toBe('00:00:00');
  });
});

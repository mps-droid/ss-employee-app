/**
 * Leave, as GET /leave-requests answers it: the attendances table's rows as stored, one per day
 * asked off. The rows also carry the table's old clock-in columns, which the app doesn't read.
 */

export type LeaveStatus = 'PENDING' | 'ACCEPTED' | 'REJECTED';

/** One day of leave; leave_date is that day as an ISO timestamp. */
export interface LeaveDay {
  id: number;
  user_id: number | null;
  is_on_leave: boolean;
  leave_reason: string | null;
  leave_status: LeaveStatus;
  leave_date: string | null;
  created_at: string;
  updated_at: string;
}

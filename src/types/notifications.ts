/** A notification, as ss-backend's notification mapper sends it. */
export interface AppNotification {
  id: number;
  title: string | null;
  body: string | null;
  type: string | null;
  created_at: string;
}

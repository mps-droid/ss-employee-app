/**
 * Group chats. The list comes from the API (ss-backend's chat mapper); the messages are read
 * live from Firebase, GroupChats/<id>/messages, where the API, the old apps and both admin
 * panels write them.
 */

/**
 * A chat in the list: a visit's (booking_<id>) or a team's. The server copies these from
 * Firebase as they are, so a group may have no name, and its times are numbers (milliseconds)
 * or, from the old apps, ISO text.
 */
export interface ChatGroup {
  id: string;
  name?: string;
  is_team: boolean;
  created_at?: string | number | null;
  last_message: string | null;
  last_message_time: string | number | null;
  /** The last sender's name, "System", or "Unknown". */
  last_message_by: string;
  unread_count: number;
}

/** A file sent with a message. */
export interface ChatAttachment {
  url?: string;
  type?: string;
  name?: string;
}

/**
 * A message as Firebase holds it, with its key. The API writes timestamps as numbers and
 * photos as imageUrls or attachments; messages from the old apps wrote ISO text and image_url.
 */
export interface ChatMessage {
  key: string;
  /** employee_<id>, admin_<id>, … or system. */
  sender?: string;
  sender_name?: string;
  message?: string;
  timestamp?: number | string;
  attachments?: ChatAttachment[];
  imageUrls?: string[];
  image_url?: string;
}

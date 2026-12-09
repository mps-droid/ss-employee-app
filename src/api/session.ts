import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Id } from './endpoints';

/**
 * The signed-in employee: the token, when it expires, and who they are (name, roles and
 * permissions), kept in memory for the screens and saved on the phone for the next start.
 * The token is an opaque string: the app stores it as text and takes its expiry from the
 * server's expires_at, never from the token itself.
 */
const TOKEN = 'token';
const EXPIRES = 'tokenExpires';
const USER = 'user';
// Written by the v1 app; removed so nothing of an old sign-in is read again.
const LEGACY = [
  'roleId',
  'userID',
  'userName',
  'clockInTime',
  'clockInEpoch',
  'userProfile',
  'lastRoleId',
];

/** A role as the API sends it in roles[]; older answers may send just the code. */
export interface Role {
  id?: Id;
  code: string;
  name?: string;
}

/** The signed-in employee, as sign-in and the profile describe them. */
export interface SessionUser {
  id: Id;
  name?: string;
  email?: string;
  mobile?: string | null;
  image_url?: string | null;
  user_type?: string;
  roles?: Array<Role | string>;
  permissions?: string[];
  status?: string;
  notification_status?: boolean | number | null;
  logout_image_required?: boolean | number | null;
}

export interface Session {
  token: string;
  /** When the token lapses (ISO time), or null when the server gave none. */
  expiresAt: string | null;
  user: SessionUser;
}

/** The sign-in answer: the token, when it expires, and the employee. */
export interface SignInAnswer extends SessionUser {
  token: string;
  expires_at?: string | null;
}

// What the app keeps about the employee. Sign-in and the profile both send these.
const USER_FIELDS: Array<keyof SessionUser> = [
  'id',
  'name',
  'email',
  'mobile',
  'image_url',
  'user_type',
  'roles',
  'permissions',
  'status',
  'notification_status',
  'logout_image_required',
];

let session: Session | null = null;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach(listener => listener());

const pickUser = (source: object = {}): Partial<SessionUser> => {
  const from = source as Record<string, unknown>;
  const user: Record<string, unknown> = {};
  USER_FIELDS.forEach(field => {
    if (from[field] !== undefined) {
      user[field] = from[field];
    }
  });
  return user as Partial<SessionUser>;
};

export const getSession = (): Session | null => session;

export const subscribeSession = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

// Five seconds early, so a request doesn't leave with a token about to lapse.
export const isExpired = (expiresAt?: string | null): boolean => {
  if (!expiresAt) {
    return false;
  }
  const ms = Date.parse(expiresAt);
  return !Number.isNaN(ms) && ms <= Date.now() + 5000;
};

export const clearSession = async (): Promise<void> => {
  session = null;
  emit();
  await AsyncStorage.removeMany([TOKEN, EXPIRES, USER, ...LEGACY]);
};

/**
 * Reads the saved sign-in at start-up. One that has expired, or one the v1 app saved (no
 * user record beside the token), counts as signed out.
 */
export const restoreSession = async (): Promise<Session | null> => {
  const values = await AsyncStorage.getMany([TOKEN, EXPIRES, USER]);
  const token = values[TOKEN];
  let user: SessionUser | null = null;
  try {
    user = values[USER] ? (JSON.parse(values[USER]) as SessionUser) : null;
  } catch {
    user = null;
  }
  if (!token || !user?.id || isExpired(values[EXPIRES])) {
    await clearSession();
    return null;
  }
  session = { token, expiresAt: values[EXPIRES] || null, user };
  emit();
  return session;
};

const save = async () => {
  if (!session) {
    return;
  }
  const entries: Record<string, string> = {
    [TOKEN]: session.token,
    [USER]: JSON.stringify(session.user),
  };
  if (session.expiresAt) {
    entries[EXPIRES] = session.expiresAt;
  }
  await AsyncStorage.setMany(entries);
  if (!session.expiresAt) {
    await AsyncStorage.removeMany([EXPIRES]);
  }
};

// After signing in: the sign-in answer carries the token, expires_at and the employee.
export const startSession = async (signIn: SignInAnswer): Promise<void> => {
  session = {
    token: String(signIn.token),
    expiresAt: signIn.expires_at || null,
    user: { ...pickUser(signIn), id: signIn.id },
  };
  emit();
  await AsyncStorage.removeMany(LEGACY);
  await save();
};

// Changing the password signs out every other device and hands this one a new token.
export const replaceToken = async ({
  token,
  expires_at,
}: {
  token?: string | null;
  expires_at?: string | null;
}): Promise<void> => {
  if (!session || !token) {
    return;
  }
  session = {
    ...session,
    token: String(token),
    expiresAt: expires_at || session.expiresAt,
  };
  emit();
  await save();
};

// The profile may bring new roles or a new name; the screens follow at once.
export const updateSessionUser = async (changes: object): Promise<void> => {
  if (!session) {
    return;
  }
  session = { ...session, user: { ...session.user, ...pickUser(changes) } };
  emit();
  await save();
};

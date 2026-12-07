import AsyncStorage from '@react-native-async-storage/async-storage';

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

// What the app keeps about the employee. Sign-in and the profile both send these.
const USER_FIELDS = [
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

let session = null;
const listeners = new Set();

const emit = () => listeners.forEach(listener => listener());

const pickUser = (source = {}) => {
  const user = {};
  USER_FIELDS.forEach(field => {
    if (source[field] !== undefined) {
      user[field] = source[field];
    }
  });
  return user;
};

export const getSession = () => session;

export const subscribeSession = listener => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

// Five seconds early, so a request doesn't leave with a token about to lapse.
export const isExpired = expiresAt => {
  if (!expiresAt) {
    return false;
  }
  const ms = Date.parse(expiresAt);
  return !Number.isNaN(ms) && ms <= Date.now() + 5000;
};

export const clearSession = async () => {
  session = null;
  emit();
  await AsyncStorage.removeMany([TOKEN, EXPIRES, USER, ...LEGACY]);
};

/**
 * Reads the saved sign-in at start-up. One that has expired, or one the v1 app saved (no
 * user record beside the token), counts as signed out.
 */
export const restoreSession = async () => {
  const values = await AsyncStorage.getMany([TOKEN, EXPIRES, USER]);
  let user = null;
  try {
    user = values[USER] ? JSON.parse(values[USER]) : null;
  } catch {
    user = null;
  }
  if (!values[TOKEN] || !user?.id || isExpired(values[EXPIRES])) {
    await clearSession();
    return null;
  }
  session = { token: values[TOKEN], expiresAt: values[EXPIRES] || null, user };
  emit();
  return session;
};

const save = async () => {
  const entries = {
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
export const startSession = async signIn => {
  session = {
    token: String(signIn.token),
    expiresAt: signIn.expires_at || null,
    user: pickUser(signIn),
  };
  emit();
  await AsyncStorage.removeMany(LEGACY);
  await save();
};

// Changing the password signs out every other device and hands this one a new token.
export const replaceToken = async ({ token, expires_at }) => {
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
export const updateSessionUser = async changes => {
  if (!session) {
    return;
  }
  session = { ...session, user: { ...session.user, ...pickUser(changes) } };
  emit();
  await save();
};

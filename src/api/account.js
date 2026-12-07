import { api, getTimezone } from './client';
import { endpoints } from './endpoints';
import {
  clearSession,
  getSession,
  startSession,
  updateSessionUser,
} from './session';

// Signs in with the work email and password. A client or admin account is refused (403)
// with a message naming the app it belongs to.
export const signIn = async ({ email, password }) => {
  const { data } = await api.post(endpoints.login, {
    email,
    password,
    timezone: getTimezone(),
  });
  if (!data?.token) {
    throw Object.assign(new Error('Could not log in. Please try again.'), {
      isApiError: true,
    });
  }
  await startSession(data);
  // The profile adds what sign-in leaves out, such as whether clocking out needs a photo.
  refreshProfile().catch(() => {});
  return data;
};

// Reads the profile again, so a change of roles or settings by the office shows at once.
export const refreshProfile = async () => {
  if (!getSession()) {
    return null;
  }
  const { data } = await api.get(endpoints.profile);
  if (data && typeof data === 'object') {
    await updateSessionUser(data);
  }
  return data;
};

// Ends the session on the server too. The phone forgets it even when the server can't be reached.
export const signOut = async () => {
  try {
    if (getSession()) {
      await api.post(endpoints.logout, { timezone: getTimezone() });
    }
  } catch {
    // Signing out still happens on the phone.
  }
  await clearSession();
};

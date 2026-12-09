import { useMemo, useSyncExternalStore } from 'react';
import { getSession, subscribeSession } from '../api/session';
import { capabilitiesOf } from '../constants/roles';

// The signed-in employee's session ({ token, expiresAt, user }), or null when signed out.
export default function useSession() {
  return useSyncExternalStore(subscribeSession, getSession);
}

// The signed-in employee: id, name, email, roles, permissions and their profile settings.
export function useUser() {
  return useSession()?.user || null;
}

// What the employee's roles open in the app; see capabilitiesOf.
export function useCapabilities() {
  const user = useUser();
  return useMemo(() => capabilitiesOf(user), [user]);
}

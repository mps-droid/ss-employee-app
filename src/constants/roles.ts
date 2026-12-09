import type { Id } from '../api/endpoints';
import type { Role, SessionUser } from '../api/session';

/**
 * Employee roles as the API names them (roles[].code), and what each one opens in the app.
 * A person can hold several: a supervisor who is also a salesperson sees both sets of screens.
 */
export const ROLE = {
  SUPERVISOR: 'supervisor',
  QA_TECHNICIAN: 'qa_technician',
  SANITATION_TECHNICIAN: 'sanitation_technician',
  FLOOR_TECHNICIAN: 'floor_technician',
  HOUSEKEEPER: 'housekeeper',
  BDM: 'bdm',
  SALESPERSON: 'salesperson',
};

const ROLE_NAMES: Record<string, string> = {
  supervisor: 'Supervisor',
  qa_technician: 'Quality Assurance Technician',
  sanitation_technician: 'Sanitation Technician',
  floor_technician: 'Floor Technician',
  housekeeper: 'Housekeeper',
  bdm: 'Business Development Manager',
  salesperson: 'Salesperson',
};

// Every cleaner title works a visit as a cleaner and has the same screens.
export const CLEANER_ROLES = [
  ROLE.SANITATION_TECHNICIAN,
  ROLE.FLOOR_TECHNICIAN,
  ROLE.HOUSEKEEPER,
];
// Roles that work visits: they clock in, and see visits, attendance and leave.
export const FIELD_ROLES = [
  ROLE.SUPERVISOR,
  ROLE.QA_TECHNICIAN,
  ...CLEANER_ROLES,
];
// Roles that work the client flow. They never clock in.
export const CLIENT_ROLES = [ROLE.BDM, ROLE.SALESPERSON];

// The job a visit's crew list gives each person (employees[].job_type).
export const JOB_TYPE = {
  SUPERVISOR: 'SUPERVISOR',
  QUALITY_INSPECTOR: 'QUALITY_INSPECTOR',
  CLEANER: 'CLEANER',
};

const JOB_TYPE_NAMES: Record<string, string> = {
  SUPERVISOR: 'Supervisor',
  QUALITY_INSPECTOR: 'QA Technician',
  CLEANER: 'Cleaner',
};

export const PERMISSION = { VIEW_ALL_VISITS: 'visits.view_all' };

/** Whose roles: the signed-in employee, or anyone with a roles list. */
type WithRoles = Pick<SessionUser, 'roles' | 'permissions'> | null | undefined;

/** What each role does in the app. */
export interface Capabilities {
  fieldWork: boolean;
  supervisor: boolean;
  qa: boolean;
  cleaner: boolean;
  seesAllVisits: boolean;
  clientWork: boolean;
  bdm: boolean;
  salesperson: boolean;
}

export const roleCodes = (user: WithRoles): string[] =>
  (Array.isArray(user?.roles) ? user.roles : [])
    .map(role => (typeof role === 'string' ? role : role?.code))
    .filter((code): code is string => !!code);

const titleCase = (value: string) =>
  String(value)
    .replace(/_/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase());

export const roleName = (role?: Role | string | null): string => {
  if (role && typeof role === 'object') {
    return role.name || ROLE_NAMES[role.code] || titleCase(role.code || '');
  }
  return ROLE_NAMES[role || ''] || titleCase(role || '');
};

// "Supervisor, Salesperson", for the profile.
export const roleNames = (user: WithRoles): string =>
  (Array.isArray(user?.roles) ? user.roles : [])
    .map(roleName)
    .filter(Boolean)
    .join(', ');

export const jobTypeName = (jobType?: string | null): string =>
  JOB_TYPE_NAMES[String(jobType || '').toUpperCase()] ||
  (jobType ? titleCase(String(jobType).toLowerCase()) : '');

/**
 * What the signed-in employee's roles open in the app. The server checks every request
 * again: this only decides which screens and buttons to show.
 */
export const capabilitiesOf = (user: WithRoles): Capabilities => {
  const codes = new Set(roleCodes(user));
  const permissions = new Set(
    Array.isArray(user?.permissions) ? user.permissions : [],
  );
  const has = (list: string[]) => list.some(code => codes.has(code));
  return {
    fieldWork: has(FIELD_ROLES),
    supervisor: codes.has(ROLE.SUPERVISOR),
    qa: codes.has(ROLE.QA_TECHNICIAN),
    cleaner: has(CLEANER_ROLES),
    seesAllVisits: permissions.has(PERMISSION.VIEW_ALL_VISITS),
    clientWork: has(CLIENT_ROLES),
    bdm: codes.has(ROLE.BDM),
    salesperson: codes.has(ROLE.SALESPERSON),
  };
};

// The employee's job on one visit, from its crew list; null when they aren't on it.
export const myJobOn = (
  visit:
    | { employees?: Array<{ id?: Id; job_type?: string | null }> | null }
    | null
    | undefined,
  userId: Id | null | undefined,
): string | null => {
  const me = (visit?.employees || []).find(
    person => String(person?.id) === String(userId),
  );
  return me?.job_type ? String(me.job_type).toUpperCase() : null;
};

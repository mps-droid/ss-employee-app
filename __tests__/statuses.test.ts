import {
  capabilitiesOf,
  jobTypeName,
  myJobOn,
  roleNames,
} from '../src/constants/roles';
import {
  crewStatusDisplay,
  isClosedVisit,
  leaveStatusDisplay,
  photoKindLabel,
  supplyStatusDisplay,
  visitStatusDisplay,
} from '../src/constants/statuses';
import {
  groupLeave,
  type LeaveRow,
} from '../src/screens/attendance/LeavesScreen';
import { passwordProblem } from '../src/utils/validation';

const roles = (...codes: string[]) => ({
  roles: codes.map(code => ({ code })),
});

describe('roles', () => {
  it('opens the field screens for supervisors, QA and every cleaner title', () => {
    expect(capabilitiesOf(roles('supervisor')).fieldWork).toBe(true);
    expect(capabilitiesOf(roles('qa_technician')).qa).toBe(true);
    ['sanitation_technician', 'floor_technician', 'housekeeper'].forEach(
      code => {
        const can = capabilitiesOf(roles(code));
        expect(can.cleaner && can.fieldWork).toBe(true);
        expect(can.clientWork).toBe(false);
      },
    );
  });

  it('opens the client screens for BDMs and salespeople, who don’t clock in', () => {
    const salesperson = capabilitiesOf(roles('salesperson'));
    expect(salesperson.clientWork).toBe(true);
    expect(salesperson.fieldWork).toBe(false);
    expect(salesperson.bdm).toBe(false);
    expect(capabilitiesOf(roles('bdm')).bdm).toBe(true);
  });

  it('gives both sets of screens to someone with both kinds of role', () => {
    const both = capabilitiesOf(roles('bdm', 'supervisor'));
    expect(both.fieldWork && both.clientWork && both.supervisor).toBe(true);
  });

  it('opens nothing extra for an account without roles', () => {
    const none = capabilitiesOf({});
    expect(none.fieldWork || none.clientWork).toBe(false);
  });

  it('reads permissions', () => {
    expect(
      capabilitiesOf({
        ...roles('qa_technician'),
        permissions: ['visits.view_all'],
      }).seesAllVisits,
    ).toBe(true);
  });

  it('names roles and jobs', () => {
    expect(
      roleNames({
        roles: [
          { code: 'supervisor', name: 'Supervisor' },
          { code: 'salesperson' },
        ],
      }),
    ).toBe('Supervisor, Salesperson');
    expect(jobTypeName('QUALITY_INSPECTOR')).toBe('QA Technician');
    expect(jobTypeName('CLEANER')).toBe('Cleaner');
  });

  it('finds the employee’s job on a visit from its crew', () => {
    const visit = {
      employees: [
        { id: 3, name: 'A', job_type: 'CLEANER' },
        { id: 7, name: 'B', job_type: 'SUPERVISOR' },
      ],
    };
    expect(myJobOn(visit, 7)).toBe('SUPERVISOR');
    expect(myJobOn(visit, '3')).toBe('CLEANER');
    expect(myJobOn(visit, 9)).toBeNull();
  });
});

describe('statuses', () => {
  it('labels visit statuses the same way everywhere', () => {
    expect(visitStatusDisplay('ONGOING')).toEqual({
      label: 'In progress',
      tone: 'warning',
    });
    expect(visitStatusDisplay('SUCCESS').label).toBe('Completed');
    expect(visitStatusDisplay('ON_HOLD')).toEqual({
      label: 'On hold',
      tone: 'neutral',
    });
    expect(visitStatusDisplay(undefined).label).toBe('Unknown');
    expect(isClosedVisit('CANCELLED')).toBe(true);
    expect(isClosedVisit('SUCCESS')).toBe(false);
  });

  it('labels crew attendance, supplies and leave', () => {
    expect(crewStatusDisplay('LATE').tone).toBe('warning');
    expect(crewStatusDisplay('ABSENT').tone).toBe('danger');
    expect(supplyStatusDisplay('partly_received').label).toBe(
      'Partly received',
    );
    expect(supplyStatusDisplay('waiting').label).toBe('Waiting');
    expect(leaveStatusDisplay('ACCEPTED')).toEqual({
      label: 'Approved',
      tone: 'success',
    });
    expect(photoKindLabel('issue')).toBe('Issue');
    expect(photoKindLabel(null)).toBe('');
  });
});

describe('leave', () => {
  it('reads days in a row with the same reason as one request', () => {
    const rows: LeaveRow[] = [
      {
        id: 1,
        leave_date: '2026-11-20T00:00:00.000Z',
        leave_reason: 'Trip',
        leave_status: 'PENDING',
      },
      {
        id: 2,
        leave_date: '2026-11-21T00:00:00.000Z',
        leave_reason: 'Trip',
        leave_status: 'PENDING',
      },
      {
        id: 3,
        leave_date: '2026-11-25T00:00:00.000Z',
        leave_reason: 'Trip',
        leave_status: 'PENDING',
      },
      {
        id: 4,
        leave_date: '2026-11-22T00:00:00.000Z',
        leave_reason: 'Doctor',
        leave_status: 'ACCEPTED',
      },
    ];
    const groups = groupLeave(rows);
    expect(groups.map(g => [g.first, g.last, g.reason])).toEqual([
      ['2026-11-25', '2026-11-25', 'Trip'],
      ['2026-11-22', '2026-11-22', 'Doctor'],
      ['2026-11-20', '2026-11-21', 'Trip'],
    ]);
  });
});

describe('passwords', () => {
  it('follows the server’s policy', () => {
    expect(passwordProblem('')).toBeTruthy();
    expect(passwordProblem('short12')).toMatch(/8 characters/);
    expect(passwordProblem('has space 12')).toMatch(/spaces/);
    expect(passwordProblem('onlyone1x')).toMatch(/2 numbers/);
    expect(passwordProblem('cleaner42')).toBe('');
  });
});

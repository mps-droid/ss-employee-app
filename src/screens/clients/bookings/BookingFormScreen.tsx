import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { StyleSheet, View } from 'react-native';
import { CalendarPlus, Save } from '../../../components/icons';
import { api, readItems } from '../../../api/client';
import { endpoints } from '../../../api/endpoints';
import {
  AppText,
  Button,
  ChipGroup,
  DateField,
  EmptyState,
  Header,
  Loader,
  Notice,
  PickerField,
  Screen,
  Section,
  TextField,
  TimeField,
} from '../../../components';
import { WEEKDAYS } from '../../../constants/documents';
import { CLEANER_ROLES, ROLE, roleName } from '../../../constants/roles';
import { useCapabilities } from '../../../hooks/useSession';
import useLoad from '../../../hooks/useLoad';
import type { RootScreenProps } from '../../../navigation/types';
import { colors, space } from '../../../theme';
import type {
  BookingMade,
  BookingPreview,
  EmployeeName,
  MonthlyBy,
  RepeatUnit,
  Series,
} from '../../../types/bookings';
import type { ScopeRow } from '../../../types/clients';
import type { AddressPick } from '../../../types/common';
import type { Service } from '../../../types/reference';
import type { CrewMember, Visit } from '../../../types/visits';
import {
  addDays,
  formatDate,
  fromApiDate,
  toApiDate,
  todayInEastern,
} from '../../../utils/date';
import { errorMessage, notify } from '../../../utils/feedback';

type CrewField = 'cleaners' | 'supervisors' | 'quality_inspectors';

// The crew of a visit by job, and which roles can do each job.
const CREW_JOBS: Array<{
  field: CrewField;
  label: string;
  roles: string[];
  jobType: string;
}> = [
  {
    field: 'cleaners',
    label: 'Cleaners',
    roles: CLEANER_ROLES,
    jobType: 'CLEANER',
  },
  {
    field: 'supervisors',
    label: 'Supervisors',
    roles: [ROLE.SUPERVISOR],
    jobType: 'SUPERVISOR',
  },
  {
    field: 'quality_inspectors',
    label: 'QA technicians',
    roles: [ROLE.QA_TECHNICIAN],
    jobType: 'QUALITY_INSPECTOR',
  },
];

// A repeating booking ends after a number of visits, or on a date.
type RepeatEnd = 'visits' | 'date';

const UNITS: Array<{ value: RepeatUnit; label: string }> = [
  { value: 'week', label: 'Weekly' },
  { value: 'month', label: 'Monthly' },
];
const MONTHLY_BY: Array<{ value: MonthlyBy; label: string }> = [
  { value: 'date', label: 'Same date' },
  { value: 'weekday', label: 'Same weekday' },
];
const ENDS: Array<{ value: RepeatEnd; label: string }> = [
  { value: 'visits', label: 'After a number of visits' },
  { value: 'date', label: 'On a date' },
];
const DAY_OPTIONS = WEEKDAYS.map(day => ({ value: day, label: day }));
const YES_NO = [
  { value: false, label: 'Once' },
  { value: true, label: 'Repeats' },
];

// A checklist (scope of work) by id, 'none' for no checklist, or undefined to leave it to the
// server, which gives a new booking the client's newest scope.
type ScopeChoice = number | 'none' | undefined;

interface BookingForm {
  address_id: number | null;
  service_ids: number[];
  date: string;
  from: string;
  start_time: string;
  end_time: string;
  title: string;
  notes: string;
  scope: ScopeChoice;
  cleaners: number[];
  supervisors: number[];
  quality_inspectors: number[];
  repeats: boolean;
  unit: RepeatUnit;
  // A number, or the text typed in its field.
  every: number | string;
  days: string[];
  monthly_by: MonthlyBy;
  end: RepeatEnd;
  ends_on: string;
  visits: string;
}

// The fields can have errors, and so can how a repeating booking ends.
type FormErrors = Partial<Record<keyof BookingForm | 'ends', string>>;

interface Loaded {
  booking: Visit | Series | null;
  services: Service[];
  places: AddressPick[];
  scopes: ScopeRow[];
  people: EmployeeName[];
}

// The dates a new repeating booking would make, or why they couldn't be checked.
interface Preview {
  answer?: BookingPreview;
  problem?: string;
}

const crewOf = (employees: CrewMember[] = []) =>
  CREW_JOBS.reduce<Record<CrewField, number[]>>(
    (crew, job) => ({
      ...crew,
      [job.field]: employees
        .filter(e => e.job_type === job.jobType)
        .map(e => e.id),
    }),
    { cleaners: [], supervisors: [], quality_inspectors: [] },
  );

const sameList = (a: number[] = [], b: number[] = []) =>
  a.length === b.length &&
  [...a].map(String).sort().join() === [...b].map(String).sort().join();

// The form's values for a visit or a series from the server.
const formFromBooking = (booking: Visit | Series): BookingForm => {
  const isSeries = 'repeat' in booking;
  const repeat = isSeries ? booking.repeat : null;
  return {
    address_id: booking.address?.id ?? null,
    service_ids: (booking.services || []).map(s => s.id),
    date: (isSeries ? booking.starts_on : booking.date) || '',
    from: todayInEastern(),
    start_time: (booking.start_time || '').slice(0, 5),
    end_time: (booking.end_time || '').slice(0, 5),
    title: booking.title || '',
    notes: booking.notes || '',
    scope: booking.scope_of_work?.id ?? 'none',
    ...crewOf(booking.employees),
    repeats: !!repeat,
    unit: repeat?.unit || 'week',
    every: repeat?.every || 1,
    days: repeat?.days || [],
    monthly_by: repeat?.monthly_by || 'date',
    end: repeat?.visits ? 'visits' : 'date',
    ends_on: repeat?.ends_on || (isSeries ? booking.ends_on : '') || '',
    visits: repeat?.visits ? String(repeat.visits) : '8',
  };
};

const blankForm = (): BookingForm => ({
  address_id: null,
  service_ids: [],
  date: addDays(todayInEastern(), 1),
  from: todayInEastern(),
  start_time: '09:00',
  end_time: '',
  title: '',
  notes: '',
  scope: undefined,
  cleaners: [],
  supervisors: [],
  quality_inspectors: [],
  repeats: false,
  unit: 'week',
  every: 1,
  days: [],
  monthly_by: 'date',
  end: 'visits',
  ends_on: '',
  visits: '8',
});

// The repeat rule, as the server takes it.
const ruleOf = (form: BookingForm) => ({
  unit: form.unit,
  every: Number(form.every) || 1,
  ...(form.unit === 'week'
    ? { days: form.days }
    : { monthly_by: form.monthly_by }),
});
const endOf = (form: BookingForm) =>
  form.end === 'date'
    ? { ends_on: form.ends_on }
    : { visits: Number(form.visits) };

const scopeBody = (scope: ScopeChoice) =>
  scope === undefined
    ? {}
    : { scope_of_work_id: scope === 'none' ? null : scope };

/**
 * Books visits for one of the employee's clients: one visit, or a repeating booking whose
 * visits are made 4 weeks ahead. Also changes one visit, or a repeating booking from a date on.
 * Only a BDM picks the crew; a salesperson's booking goes to the office to staff. Params:
 * clientId and clientName; visitId to change a visit; seriesId to change a repeating booking.
 */
export default function BookingFormScreen({
  navigation,
  route,
}: RootScreenProps<'BookingForm'>) {
  const { clientId, clientName, visitId, seriesId } = route.params || {};
  const can = useCapabilities();
  const editingVisit = !!visitId;
  const editingSeries = !!seriesId;
  const editing = editingVisit || editingSeries;
  const [form, setForm] = useState(blankForm);
  const [errors, setErrors] = useState<FormErrors>({});
  const [saving, setSaving] = useState(false);
  const [preview, setPreview] = useState<Preview | null>(null);
  const original = useRef<BookingForm | null>(null);
  const filled = useRef(false);

  const load = useCallback(async (): Promise<Loaded> => {
    const list = <T,>(url: string) =>
      api
        .get(url)
        .then(({ data }) => readItems<T>(data))
        .catch((): T[] => []);
    const [booking, services, places, scopes, people] = await Promise.all([
      editingVisit
        ? api.get<Visit>(endpoints.visit(visitId)).then(({ data }) => data)
        : editingSeries
        ? api
            .get<Series>(endpoints.bookingSeries(seriesId))
            .then(({ data }) => data)
        : Promise.resolve(null),
      api.get(endpoints.services).then(({ data }) => readItems<Service>(data)),
      // A guest's repeating booking has no client, so no addresses or scopes to ask for.
      clientId === undefined
        ? Promise.resolve([])
        : list<AddressPick>(endpoints.clientAddressPicks(clientId)),
      clientId === undefined
        ? Promise.resolve([])
        : list<ScopeRow>(endpoints.clientScopes(clientId)),
      can.bdm
        ? list<EmployeeName>(endpoints.employeeNames)
        : Promise.resolve([]),
    ]);
    return { booking, services, places, scopes, people };
  }, [editingVisit, editingSeries, visitId, seriesId, clientId, can.bdm]);

  const { data, loading, error, retry } = useLoad(load, {
    fallback: 'Could not load the booking.',
    onFocus: false,
  });

  useEffect(() => {
    if (!data || filled.current) {
      return;
    }
    filled.current = true;
    if (data.booking) {
      const values = formFromBooking(data.booking);
      original.current = values;
      setForm(values);
      return;
    }
    const primary = data.places.find(p => p.is_primary) || data.places[0];
    setForm({
      ...blankForm(),
      address_id: primary?.id ?? null,
      scope: data.scopes[0]?.id ?? undefined,
    });
  }, [data]);

  const set = <K extends keyof BookingForm>(
    field: K,
    value: BookingForm[K],
  ) => {
    setForm(current => ({ ...current, [field]: value }));
    setErrors(current => ({ ...current, [field]: '' }));
  };

  // While a new booking repeats, ask the server which dates it makes.
  const repeating = !editing && form.repeats;
  const previewKey = repeating
    ? JSON.stringify([form.date, ruleOf(form), endOf(form)])
    : '';
  useEffect(() => {
    if (!previewKey) {
      setPreview(null);
      return undefined;
    }
    const ready =
      form.date &&
      (form.unit === 'month' || form.days.length) &&
      (form.end === 'date' ? !!form.ends_on : Number(form.visits) >= 1);
    if (!ready) {
      setPreview(null);
      return undefined;
    }
    let live = true;
    const timer = setTimeout(async () => {
      try {
        const { data: answer } = await api.post<BookingPreview>(
          endpoints.bookingPreview,
          {
            date: form.date,
            repeat: { ...ruleOf(form), ...endOf(form) },
          },
        );
        if (live) {
          setPreview({ answer });
        }
      } catch (e) {
        if (live) {
          setPreview({
            problem: errorMessage(e, 'Could not check the dates.'),
          });
        }
      }
    }, 500);
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // previewKey stands for every field the preview reads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [previewKey]);

  const validate = () => {
    const found: FormErrors = {};
    if (!form.service_ids.length) {
      found.service_ids = 'Choose at least one service.';
    }
    if (!editingSeries && !form.date) {
      found.date = 'Choose the date.';
    }
    if (repeating && form.date < todayInEastern()) {
      found.date = 'A repeating booking starts today or later.';
    }
    if (!form.start_time) {
      found.start_time = 'Choose the start time.';
    }
    if (form.title.trim().length > 150) {
      found.title = 'Keep the title to 150 characters.';
    }
    if (form.notes.length > 5000) {
      found.notes = 'Keep the notes to 5,000 characters.';
    }
    if (repeating || editingSeries) {
      if (form.unit === 'week' && !form.days.length) {
        found.days = 'Choose the days of the week.';
      }
      if (form.end === 'date' && !form.ends_on) {
        found.ends = 'Choose the last date.';
      }
      const visits = Number(form.visits);
      if (form.end === 'visits' && (!Number.isInteger(visits) || visits < 1)) {
        found.ends = 'Enter a number of visits of 1 or more.';
      }
    }
    setErrors(found);
    return !Object.keys(found).length;
  };

  const crewBody = (values: BookingForm) =>
    Object.fromEntries(
      CREW_JOBS.map(job => [job.field, values[job.field] || []]),
    );

  // Only what changed, for PATCH. A crew list sent replaces that job's people, so an
  // unchanged job is left out; a salesperson never sends the crew.
  const changes = () => {
    // The form was filled from the booking before it could be saved.
    const before = original.current ?? form;
    const out: Record<string, unknown> = {};
    const text = (key: 'title' | 'notes', value: string) => {
      if (value !== (before[key] || '')) {
        out[key] = value;
      }
    };
    text('title', form.title.trim());
    text('notes', form.notes.trim());
    if (editingVisit && form.date !== before.date) {
      out.date = form.date;
    }
    if (form.start_time !== before.start_time) {
      out.start_time = form.start_time;
    }
    if (form.end_time !== before.end_time) {
      out.end_time = form.end_time || null;
    }
    if (!sameList(form.service_ids, before.service_ids)) {
      out.service_ids = form.service_ids;
    }
    if (
      form.address_id &&
      String(form.address_id) !== String(before.address_id)
    ) {
      out.address_id = form.address_id;
    }
    if (String(form.scope) !== String(before.scope)) {
      Object.assign(out, scopeBody(form.scope));
    }
    if (can.bdm) {
      const jobs: Partial<Record<CrewField, number[]>> = {};
      CREW_JOBS.forEach(({ field }) => {
        if (!sameList(form[field], before[field])) {
          jobs[field] = form[field];
        }
      });
      if (Object.keys(jobs).length) {
        out.employees = jobs;
      }
    }
    if (editingSeries) {
      const rule = ruleOf(form);
      if (JSON.stringify(rule) !== JSON.stringify(ruleOf(before))) {
        out.repeat = rule;
      }
      const end = endOf(form);
      if (JSON.stringify(end) !== JSON.stringify(endOf(before))) {
        Object.assign(out, end);
      }
      if (Object.keys(out).length) {
        out.from = form.from || todayInEastern();
      }
    }
    return out;
  };

  const save = async () => {
    if (saving) {
      return;
    }
    if (!validate()) {
      notify.error('Check the highlighted fields.');
      return;
    }
    setSaving(true);
    try {
      // The visit or repeating booking being changed; none for a new booking.
      const changing = visitId
        ? endpoints.visit(visitId)
        : seriesId
        ? endpoints.bookingSeries(seriesId)
        : null;
      if (changing) {
        const body = changes();
        if (!Object.keys(body).length) {
          navigation.goBack();
          return;
        }
        const { message } = await api.patch(changing, body);
        notify.success(message || 'Booking updated.');
        navigation.goBack();
        return;
      }
      const body = {
        client_id: clientId,
        ...(form.address_id ? { address_id: form.address_id } : {}),
        service_ids: form.service_ids,
        date: form.date,
        start_time: form.start_time,
        end_time: form.end_time || null,
        ...(form.title.trim() ? { title: form.title.trim() } : {}),
        ...(form.notes.trim() ? { notes: form.notes.trim() } : {}),
        ...scopeBody(form.scope),
        ...(can.bdm ? { employees: crewBody(form) } : {}),
        ...(form.repeats
          ? { repeat: { ...ruleOf(form), ...endOf(form) } }
          : {}),
      };
      const { data: made, message } = await api.post<BookingMade>(
        endpoints.bookings,
        body,
      );
      notify.success(message || 'Booking saved.');
      if (made?.series?.id) {
        navigation.replace('Series', { seriesId: made.series.id });
      } else if (made?.visit?.id) {
        navigation.replace('Visit', { visitId: made.visit.id });
      } else {
        navigation.goBack();
      }
    } catch (e) {
      notify.error(errorMessage(e, 'Could not save the booking. Try again.'));
    } finally {
      setSaving(false);
    }
  };

  const title = editingVisit
    ? 'Change visit'
    : editingSeries
    ? 'Change repeating booking'
    : 'Book a visit';

  let body: ReactNode;
  if (loading) {
    body = <Loader fill label="Loading…" />;
  } else if (error || !data) {
    body = (
      <EmptyState
        icon={CalendarPlus}
        title="Couldn’t open the booking"
        message={error}
        actionLabel="Try again"
        onAction={retry}
      />
    );
  } else {
    const { services, places, scopes, people } = data;
    const noAddress = !places.length;
    body = (
      <View style={styles.form}>
        <AppText variant="small">For {clientName || 'this client'}</AppText>
        {noAddress && !editing ? (
          <Notice tone="warning">
            This client has no address yet. Add one in a client sheet, then
            book.
          </Notice>
        ) : null}
        {editingSeries ? (
          <Notice tone="info">
            Changes reach the visits from the date below that haven’t started.
            Visits that no longer fit the new schedule are removed.
          </Notice>
        ) : null}

        <Section label="Where and what">
          <View style={styles.group}>
            <PickerField
              label="Address"
              options={places.map(place => ({
                value: place.id,
                label: place.label || place.one_line || 'Address',
                description: [
                  place.label ? place.one_line : '',
                  place.is_primary ? 'Primary' : '',
                ]
                  .filter(Boolean)
                  .join(' · '),
              }))}
              value={form.address_id}
              onChange={value => set('address_id', value)}
              placeholder="The client’s primary address"
            />
            <PickerField
              label="Services"
              options={services.map(service => ({
                value: service.id,
                label: service.name,
              }))}
              value={form.service_ids}
              onChange={value => set('service_ids', value)}
              multiple
              searchable
              error={errors.service_ids}
            />
            <PickerField
              label="Checklist (scope of work)"
              title="Scope of work"
              options={[
                ...scopes.map(scope => ({
                  value: scope.id,
                  label: scope.title || `Scope ${scope.id}`,
                  description: scope.client_sheet?.title
                    ? `From ${scope.client_sheet.title}`
                    : undefined,
                })),
                { value: 'none', label: 'No checklist' },
              ]}
              value={form.scope}
              onChange={value => set('scope', value)}
              placeholder="The client’s newest scope"
              hint="The supervisor and QA technician check the visit against it."
            />
          </View>
        </Section>

        <Section label="When">
          <View style={styles.group}>
            {!editing ? (
              <ChipGroup
                options={YES_NO}
                value={form.repeats}
                onChange={value => set('repeats', value)}
              />
            ) : null}
            {editingSeries ? (
              <DateField
                label="Changes start on"
                value={fromApiDate(form.from)}
                onChange={value => set('from', toApiDate(value))}
                minimumDate={fromApiDate(todayInEastern())}
              />
            ) : (
              <DateField
                label={repeating ? 'First visit' : 'Date'}
                value={fromApiDate(form.date)}
                onChange={value => set('date', toApiDate(value))}
                minimumDate={
                  repeating ? fromApiDate(todayInEastern()) : undefined
                }
                error={errors.date}
              />
            )}
            <View style={styles.row}>
              <TimeField
                label="Starts"
                value={form.start_time}
                onChange={value => set('start_time', value)}
                error={errors.start_time}
                style={styles.flex}
              />
              <TimeField
                label="Ends (planned)"
                value={form.end_time}
                onChange={value => set('end_time', value)}
                onClear={() => set('end_time', '')}
                placeholder="Not set"
                style={styles.flex}
              />
            </View>
          </View>
        </Section>

        {repeating || editingSeries ? (
          <Section label="Repeats">
            <View style={styles.group}>
              <ChipGroup
                options={UNITS}
                value={form.unit}
                onChange={value => set('unit', value)}
              />
              <TextField
                label={
                  form.unit === 'week'
                    ? 'Every how many weeks'
                    : 'Every how many months'
                }
                value={String(form.every)}
                onChangeText={value =>
                  set('every', value.replace(/\D/g, '').slice(0, 2))
                }
                keyboardType="number-pad"
              />
              {form.unit === 'week' ? (
                <>
                  <ChipGroup
                    title="On"
                    options={DAY_OPTIONS}
                    value={form.days}
                    onChange={value => set('days', value)}
                    multiple
                  />
                  {errors.days ? (
                    <AppText variant="small" color={colors.destructive}>
                      {errors.days}
                    </AppText>
                  ) : null}
                </>
              ) : (
                <ChipGroup
                  title="On"
                  options={MONTHLY_BY}
                  value={form.monthly_by}
                  onChange={value => set('monthly_by', value)}
                />
              )}
              <ChipGroup
                title="Ends"
                options={ENDS}
                value={form.end}
                onChange={value => set('end', value)}
              />
              {form.end === 'visits' ? (
                <TextField
                  label={
                    editingSeries
                      ? 'Visits in all, from the first'
                      : 'Number of visits'
                  }
                  value={form.visits}
                  onChangeText={value =>
                    set('visits', value.replace(/\D/g, ''))
                  }
                  keyboardType="number-pad"
                />
              ) : (
                <DateField
                  label="Last date"
                  value={fromApiDate(form.ends_on)}
                  onChange={value => set('ends_on', toApiDate(value))}
                  minimumDate={fromApiDate(form.date) || undefined}
                />
              )}
              <AppText
                variant="small"
                color={errors.ends ? colors.destructive : undefined}
              >
                {errors.ends ||
                  'A repeating booking runs at most 6 months ahead; it can be extended later.'}
              </AppText>
              {preview?.answer ? (
                <Notice tone="info">
                  {`${preview.answer.total_visits} visit${
                    preview.answer.total_visits === 1 ? '' : 's'
                  }, ${formatDate(preview.answer.first_date)} to ${formatDate(
                    preview.answer.last_date,
                  )}. ${
                    preview.answer.dates_booked_now?.length || 0
                  } of them are booked now; the rest are added as their dates come within 4 weeks.`}
                </Notice>
              ) : preview?.problem ? (
                <Notice tone="warning">{preview.problem}</Notice>
              ) : null}
            </View>
          </Section>
        ) : null}

        <Section label="Crew">
          {can.bdm ? (
            <View style={styles.group}>
              {CREW_JOBS.map(job => (
                <PickerField
                  key={job.field}
                  label={job.label}
                  options={people
                    .filter(person =>
                      (person.roles || []).some(role =>
                        job.roles.includes(role.code),
                      ),
                    )
                    .map(person => ({
                      value: person.id,
                      label: person.name || `Employee ${person.id}`,
                      description: (person.roles || [])
                        .map(roleName)
                        .join(', '),
                    }))}
                  value={form[job.field]}
                  onChange={value => set(job.field, value)}
                  multiple
                  searchable
                  placeholder="No one yet"
                  emptyText="No one has this job."
                />
              ))}
            </View>
          ) : (
            <Notice tone="info">
              The office or a BDM adds the crew. The office gets an email about
              {editing ? ' each new booking.' : ' this booking.'}
            </Notice>
          )}
        </Section>

        <Section label="For the crew">
          <View style={styles.group}>
            <TextField
              label="Title"
              value={form.title}
              onChangeText={value => set('title', value)}
              placeholder="Optional, e.g. Weekly office clean"
              maxLength={150}
              error={errors.title}
            />
            <TextField
              label="Notes"
              value={form.notes}
              onChangeText={value => set('notes', value)}
              placeholder="Gate codes, what to bring, who to ask for"
              multiline
              error={errors.notes}
            />
          </View>
        </Section>
      </View>
    );
  }

  return (
    <Screen
      keyboard
      header={<Header title={title} />}
      footer={
        !loading && !error ? (
          <Button
            title={editing ? 'Save changes' : 'Book'}
            icon={editing ? Save : CalendarPlus}
            onPress={save}
            loading={saving}
            disabled={!editing && !data?.places?.length}
          />
        ) : null
      }
    >
      {body}
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.lg },
  group: { gap: space.md },
  row: { flexDirection: 'row', gap: space.sm },
  flex: { flex: 1 },
});

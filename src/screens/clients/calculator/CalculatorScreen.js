import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Calculator, Plus, Trash } from '../../../components/icons';
import { api, readItems } from '../../../api/client';
import { endpoints } from '../../../api/endpoints';
import {
  AppText,
  Button,
  EmptyState,
  Header,
  Loader,
  Notice,
  PickerField,
  Screen,
  Section,
  Sheet,
  StatTile,
  StatusPill,
  TextField,
} from '../../../components';
import useLoad from '../../../hooks/useLoad';
import { colors, radius, space } from '../../../theme';
import { errorMessage, notify } from '../../../utils/feedback';
import { formatMoney, parseAmount } from '../../../utils/money';
import AreasChart from '../common/AreasChart';
import {
  COUNTS,
  DEFAULT_HOURLY_WAGE,
  FLOORS,
  minutesPerUnit,
  workOut,
} from './calculatorMath';

let lastKey = 0;
const newKey = () => {
  lastKey += 1;
  return `task-${lastKey}`;
};

const numberText = value =>
  value === null || value === undefined ? '' : String(value);

// The form's numbers from the server's starting counts.
const valuesFromDraft = (draft, current) => ({
  property_name: draft.property_name || current.property_name,
  estimated_sqft: numberText(draft.estimated_sqft),
  walkaround_minutes: numberText(draft.walkaround_minutes),
  employee_count: numberText(
    draft.employee_count || current.employee_count || 1,
  ),
  ...Object.fromEntries(
    COUNTS.map(({ field }) => [field, numberText(draft[field])]),
  ),
});

const typeName = type =>
  String(type || 'commercial').toLowerCase() === 'residential'
    ? 'Residential'
    : 'Commercial';

// The floors the server prices by: the scope's sheet's, or without one the client's newest
// sheet's, with that sheet's square feet for when the form has none.
const floorsOf = data => {
  const draft = data?.draft;
  if (draft?.client_sheet_id) {
    return {
      mix: draft.floor_mix || {},
      sqft: draft.estimated_sqft,
      from: 'the sheet',
    };
  }
  const newest = data?.newestSheet;
  return {
    mix: Object.fromEntries(
      FLOORS.map(({ field }) => [field, newest?.[field]]),
    ),
    sqft: newest?.estimated_sqft,
    from: newest?.title
      ? `the client’s newest sheet (${newest.title})`
      : 'the client’s newest sheet',
  };
};

/**
 * The cost calculator: what a scope of work costs to do, from the site's size and counts, the
 * crew and their wage, and any extra tasks. It starts from the scope's sheet. Saving keeps the
 * calculation in the office (the client never sees it) and opens it to work out a bid.
 * Params: clientId and clientName; scopeId to price that scope.
 */
export default function CalculatorScreen({ navigation, route }) {
  const { clientId, clientName, scopeId: startScope } = route.params || {};
  const [scopeId, setScopeId] = useState(startScope || null);
  const [values, setValues] = useState({
    property_name: clientName || '',
    estimated_sqft: '',
    walkaround_minutes: '',
    employee_count: '1',
    hourly_wage: String(DEFAULT_HOURLY_WAGE),
    ...Object.fromEntries(COUNTS.map(({ field }) => [field, ''])),
  });
  const [tasks, setTasks] = useState([]);
  const [task, setTask] = useState(null);
  const [taskProblem, setTaskProblem] = useState('');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const filledFor = useRef(undefined);

  // The client's scopes, then the starting counts for the chosen scope, the minutes each
  // thing takes for this kind of client, and the sheet's areas. Without a sheet, the client's
  // newest sheet gives the floor mix, as it does on the server.
  const load = useCallback(async () => {
    const sheetById = id =>
      api
        .get(endpoints.sheet(id))
        .then(({ data }) => data)
        .catch(() => null);
    const [scopes, draft] = await Promise.all([
      api
        .get(endpoints.clientScopes(clientId))
        .then(({ data }) => readItems(data)),
      api
        .get(endpoints.costCalculationDraft, {
          client_id: clientId,
          ...(scopeId ? { scope_of_work_id: scopeId } : {}),
        })
        .then(({ data }) => data),
    ]);
    const [settings, sheet, newestSheet] = await Promise.all([
      api
        .get(endpoints.costCalculationSettings, {
          client_type: String(draft?.client_type || 'commercial').toLowerCase(),
        })
        .then(({ data }) => readItems(data))
        .catch(() => []),
      draft?.client_sheet_id ? sheetById(draft.client_sheet_id) : null,
      draft?.client_sheet_id
        ? null
        : api
            .get(endpoints.clientSheets(clientId))
            .then(({ data }) => readItems(data)[0])
            .then(row => (row ? sheetById(row.id) : null))
            .catch(() => null),
    ]);
    return { scopes, draft, settings, sheet, newestSheet, scopeId };
  }, [clientId, scopeId]);
  const { data, loading, error, retry } = useLoad(load, {
    fallback: 'Could not load the calculator.',
    onFocus: false,
  });

  // Each new scope brings its own starting counts.
  useEffect(() => {
    if (!data?.draft || filledFor.current === data.scopeId) {
      return;
    }
    filledFor.current = data.scopeId;
    setValues(current => ({
      ...current,
      ...valuesFromDraft(data.draft, current),
    }));
  }, [data]);

  const set = (field, value) => {
    setValues(current => ({ ...current, [field]: value }));
    setErrors(current => ({ ...current, [field]: '' }));
  };

  const draft = data?.draft;
  const floors = floorsOf(data);
  const perUnit = minutesPerUnit(data?.settings, draft?.client_type);
  // A number left empty isn't sent, so the server uses its starting count: the draft's.
  const typedOr = field => {
    const value = parseAmount(values[field]);
    return value === null ? draft?.[field] : value;
  };
  const live = workOut(
    {
      sqft: typedOr('estimated_sqft'),
      counts: Object.fromEntries(
        COUNTS.map(({ field }) => [field, typedOr(field)]),
      ),
      walkaround: typedOr('walkaround_minutes'),
      employees: typedOr('employee_count'),
      wage: parseAmount(values.hourly_wage),
      floorMix: floors.mix,
      floorSqft: floors.sqft,
      tasks: tasks.map(t => ({
        minutes: parseAmount(t.estimated_minutes),
        equipment: parseAmount(t.equipment_cost),
        chemical: parseAmount(t.chemical_cost),
      })),
    },
    perUnit,
  );

  const saveTask = () => {
    if (!task.service_name.trim()) {
      setTaskProblem('Name the task.');
      return;
    }
    const bad = ['estimated_minutes', 'equipment_cost', 'chemical_cost'].some(
      field => Number.isNaN(parseAmount(task[field])),
    );
    if (bad) {
      setTaskProblem('Minutes and costs are numbers, such as 30 or 12.50.');
      return;
    }
    setTasks(current =>
      current.some(t => t.key === task.key)
        ? current.map(t => (t.key === task.key ? task : t))
        : [...current, task],
    );
    setTask(null);
  };

  const validate = () => {
    const found = {};
    if (!values.property_name.trim()) {
      found.property_name = 'Enter the property name.';
    }
    const decimal = ['estimated_sqft', 'walkaround_minutes', 'hourly_wage'];
    decimal.forEach(field => {
      if (Number.isNaN(parseAmount(values[field]))) {
        found[field] = 'Enter a number, such as 1200 or 12.5.';
      }
    });
    COUNTS.forEach(({ field }) => {
      const count = parseAmount(values[field]);
      if (count !== null && !Number.isInteger(count)) {
        found[field] = 'A whole number.';
      }
    });
    const employees = parseAmount(values.employee_count);
    if (employees !== null && (!Number.isInteger(employees) || employees < 1)) {
      found.employee_count = 'A whole number of 1 or more.';
    }
    setErrors(found);
    return !Object.keys(found).length;
  };

  const save = async () => {
    if (saving) {
      return;
    }
    if (!validate()) {
      notify.error('Check the highlighted fields.');
      return;
    }
    // Empty numbers are left out: the server refuses them, and fills in its own.
    const numbers = {};
    [
      'estimated_sqft',
      'walkaround_minutes',
      'employee_count',
      'hourly_wage',
      ...COUNTS.map(({ field }) => field),
    ].forEach(field => {
      const value = parseAmount(values[field]);
      if (value !== null) {
        numbers[field] = value;
      }
    });
    const body = {
      client_id: clientId,
      ...(draft?.scope_of_work_id
        ? { scope_of_work_id: draft.scope_of_work_id }
        : {}),
      ...(draft?.client_sheet_id
        ? { client_sheet_id: draft.client_sheet_id }
        : {}),
      property_name: values.property_name.trim(),
      ...numbers,
      custom_tasks: tasks.map(t => {
        const out = { service_name: t.service_name.trim() };
        ['estimated_minutes', 'equipment_cost', 'chemical_cost'].forEach(
          field => {
            const value = parseAmount(t[field]);
            if (value !== null) {
              out[field] = value;
            }
          },
        );
        return out;
      }),
    };
    setSaving(true);
    try {
      const { data: saved, message } = await api.post(
        endpoints.costCalculations,
        body,
      );
      notify.success(message || 'Cost worked out.');
      navigation.replace('Calculation', {
        calculationId: saved.id,
        clientId,
        clientName,
      });
    } catch (e) {
      notify.error(errorMessage(e, 'Could not work out the cost. Try again.'));
    } finally {
      setSaving(false);
    }
  };

  let body;
  if (loading) {
    body = <Loader fill label="Loading the calculator…" />;
  } else if (error || !draft) {
    body = (
      <EmptyState
        icon={Calculator}
        title="Couldn’t open the calculator"
        message={error}
        actionLabel="Try again"
        onAction={retry}
      />
    );
  } else {
    const floorSqft =
      Number(typedOr('estimated_sqft')) || Number(floors.sqft) || 0;
    const scopes = data.scopes || [];
    const floorRows = FLOORS.filter(
      ({ field }) => Number(floors.mix[field]) > 0,
    );
    body = (
      <View style={styles.stack}>
        <AppText variant="small">
          For {clientName || 'this client'}. The calculation stays in the
          office: the client never sees it.
        </AppText>
        <PickerField
          label="Scope of work to price"
          title="Scope of work"
          options={scopes.map(scope => ({
            value: scope.id,
            label: scope.title || 'Untitled',
            description: scope.client_sheet?.title
              ? `From ${scope.client_sheet.title}`
              : 'From the master list',
          }))}
          value={scopeId}
          onChange={setScopeId}
          allowNone
          noneLabel="No scope: start from zero"
          placeholder="No scope: start from zero"
          emptyText="This client has no scope of work yet."
          hint="The counts start from the scope’s sheet. Change any of them."
        />

        <Section
          label="Property"
          right={
            <StatusPill label={typeName(draft.client_type)} tone="neutral" />
          }
        >
          <View style={styles.fields}>
            {data.sheet ? (
              <AreasChart
                areas={data.sheet.areas}
                emptyText="The sheet has no areas."
              />
            ) : null}
            <TextField
              label="Property name"
              value={values.property_name}
              onChangeText={text => set('property_name', text)}
              placeholder="Such as Downtown Office"
              error={errors.property_name}
            />
            <TextField
              label="Square feet"
              value={values.estimated_sqft}
              onChangeText={text => set('estimated_sqft', text)}
              keyboardType="decimal-pad"
              error={errors.estimated_sqft}
            />
            {floorRows.length ? (
              <AppText variant="small">
                Floors from {floors.from}:{' '}
                {floorRows
                  .map(
                    ({ field, label }) =>
                      `${label} ${floors.mix[field]}% (about ${Math.round(
                        (floorSqft * Number(floors.mix[field])) / 100,
                      )} sq ft)`,
                  )
                  .join(', ')}
                .
              </AppText>
            ) : null}
            <View style={styles.grid}>
              {COUNTS.map(({ field, label }) => (
                <TextField
                  key={field}
                  label={label}
                  value={values[field]}
                  onChangeText={text => set(field, text)}
                  keyboardType="number-pad"
                  error={errors[field]}
                  style={styles.cell}
                />
              ))}
              <TextField
                label="Walkaround (min)"
                value={values.walkaround_minutes}
                onChangeText={text => set('walkaround_minutes', text)}
                keyboardType="decimal-pad"
                error={errors.walkaround_minutes}
                style={styles.cell}
              />
            </View>
          </View>
        </Section>

        <Section label="Crew">
          <View style={styles.grid}>
            <TextField
              label="Employees"
              value={values.employee_count}
              onChangeText={text => set('employee_count', text)}
              keyboardType="number-pad"
              error={errors.employee_count}
              style={styles.cell}
            />
            <TextField
              label="Hourly wage ($)"
              value={values.hourly_wage}
              onChangeText={text => set('hourly_wage', text)}
              keyboardType="decimal-pad"
              error={errors.hourly_wage}
              style={styles.cell}
            />
          </View>
        </Section>

        <Section label={`Extra tasks (${tasks.length})`}>
          <View style={styles.list}>
            {tasks.map(t => (
              <Pressable
                key={t.key}
                accessibilityRole="button"
                onPress={() => {
                  setTaskProblem('');
                  setTask({ ...t });
                }}
                style={({ pressed }) => [
                  styles.task,
                  pressed && styles.pressed,
                ]}
              >
                <AppText variant="bodyStrong">{t.service_name}</AppText>
                <AppText variant="small">
                  {[
                    t.estimated_minutes ? `${t.estimated_minutes} min` : '',
                    t.equipment_cost
                      ? `equipment ${formatMoney(t.equipment_cost)}`
                      : '',
                    t.chemical_cost
                      ? `chemicals ${formatMoney(t.chemical_cost)}`
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'No time or cost yet'}
                </AppText>
              </Pressable>
            ))}
            {!tasks.length ? (
              <AppText variant="small">
                Add work the scope doesn’t cover, such as deep oven cleaning.
              </AppText>
            ) : null}
            <Button
              title="Add a task"
              icon={Plus}
              variant="outline"
              onPress={() => {
                setTaskProblem('');
                setTask({
                  key: newKey(),
                  service_name: '',
                  estimated_minutes: '',
                  equipment_cost: '',
                  chemical_cost: '',
                });
              }}
            />
          </View>
        </Section>

        <Section label="Live figure">
          <View style={styles.list}>
            <View style={styles.tiles}>
              <StatTile label="Hours" value={String(live.estimated_hours)} />
              <StatTile
                label="Hours each"
                value={String(live.hours_per_employee)}
              />
            </View>
            <View style={styles.tiles}>
              <StatTile label="Labor" value={formatMoney(live.labor_cost)} />
              <StatTile
                label="Supplies"
                value={formatMoney(live.equipment_cost + live.chemical_cost)}
              />
            </View>
            <StatTile
              label="Cost to do the work"
              value={formatMoney(live.total_operational_cost)}
            />
            {!data.settings?.length ? (
              <Notice tone="warning">
                The office hasn’t set the minutes for this kind of client, so
                the figure leaves the site’s size out. Saving may be refused.
              </Notice>
            ) : (
              <AppText variant="small">
                A guide while you type. Saving works it out again in the
                office’s system; those numbers are the ones kept.
              </AppText>
            )}
          </View>
        </Section>
      </View>
    );
  }

  return (
    <Screen
      keyboard
      header={<Header title="Cost calculator" />}
      footer={
        !loading && !error && draft ? (
          <Button
            title="Work out the cost"
            icon={Calculator}
            onPress={save}
            loading={saving}
          />
        ) : null
      }
    >
      {body}
      <Sheet
        visible={!!task}
        title={
          task && tasks.some(t => t.key === task.key) ? 'Task' : 'New task'
        }
        onClose={() => setTask(null)}
        footer={
          <>
            <Button title="Save task" onPress={saveTask} />
            {task && tasks.some(t => t.key === task.key) ? (
              <Button
                title="Remove task"
                icon={Trash}
                variant="outline"
                onPress={() => {
                  setTasks(current => current.filter(t => t.key !== task.key));
                  setTask(null);
                }}
              />
            ) : null}
          </>
        }
      >
        {task ? (
          <>
            <TextField
              label="Task"
              value={task.service_name}
              onChangeText={text => {
                setTaskProblem('');
                setTask(current => ({ ...current, service_name: text }));
              }}
              placeholder="Such as Deep oven cleaning"
              error={taskProblem}
            />
            <TextField
              label="Minutes"
              value={task.estimated_minutes}
              onChangeText={text =>
                setTask(current => ({ ...current, estimated_minutes: text }))
              }
              keyboardType="decimal-pad"
            />
            <View style={styles.grid}>
              <TextField
                label="Equipment ($)"
                value={task.equipment_cost}
                onChangeText={text =>
                  setTask(current => ({ ...current, equipment_cost: text }))
                }
                keyboardType="decimal-pad"
                style={styles.cell}
              />
              <TextField
                label="Chemicals ($)"
                value={task.chemical_cost}
                onChangeText={text =>
                  setTask(current => ({ ...current, chemical_cost: text }))
                }
                keyboardType="decimal-pad"
                style={styles.cell}
              />
            </View>
          </>
        ) : null}
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.xl },
  fields: { gap: space.md },
  list: { gap: space.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  cell: { flexBasis: '47%', flexGrow: 1 },
  tiles: { flexDirection: 'row', gap: space.sm },
  task: {
    gap: 2,
    padding: space.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
  },
  pressed: { backgroundColor: colors.surface },
});

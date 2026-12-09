import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ListChecks, Save } from '../../../components/icons';
import { api, readItems } from '../../../api/client';
import { endpoints } from '../../../api/endpoints';
import {
  AppText,
  Button,
  ChipGroup,
  EmptyState,
  Header,
  Loader,
  Notice,
  PickerField,
  Screen,
  TextField,
} from '../../../components';
import useLoad from '../../../hooks/useLoad';
import type { RootScreenProps } from '../../../navigation/types';
import { space } from '../../../theme';
import type { Scope, SheetRow } from '../../../types/clients';
import { errorMessage, notify } from '../../../utils/feedback';
import { parseAmount } from '../../../utils/money';
import { WEEK } from '../sheets/SheetFields';

const MASTER = 'master';
const FREQUENCIES = ['Daily', 'Weekly', 'Bi-Weekly', 'Monthly', 'One-time'];
const DAY_OPTIONS = WEEK.map(day => ({ value: day, label: day }));

/** A scope's details as the form holds them; start is a sheet's id, or the master list. */
interface DetailsValues {
  title: string;
  start: string;
  visit_frequency: string;
  service_time: string;
  service_days: string[];
  crew_size: string;
  hours_per_visit: string;
  notes: string;
}

const blankDetails: DetailsValues = {
  title: 'Scope of Work',
  start: MASTER,
  visit_frequency: '',
  service_time: '',
  service_days: [],
  crew_size: '',
  hours_per_visit: '',
  notes: '',
};

const detailsFromScope = (scope: Scope): DetailsValues => ({
  ...blankDetails,
  title: scope.title || '',
  visit_frequency: scope.visit_frequency || '',
  service_time: scope.service_time || '',
  service_days: String(scope.service_days || '')
    .split(/[,\s]+/)
    .filter(day => WEEK.includes(day)),
  crew_size:
    scope.crew_size !== null && scope.crew_size !== undefined
      ? String(scope.crew_size)
      : '',
  hours_per_visit:
    scope.hours_per_visit !== null && scope.hours_per_visit !== undefined
      ? String(scope.hours_per_visit)
      : '',
  notes: scope.notes || '',
});

/**
 * A scope of work's title and visit details: how often, when, which days, the crew and the
 * hours. A new scope starts from one of the client's sheets, taking the master sections its
 * areas call for, or from the whole master list. Params: clientId and clientName; sheetId to
 * start from that sheet; scopeId to edit a scope's details.
 */
export default function ScopeDetailsScreen({
  navigation,
  route,
}: RootScreenProps<'ScopeDetails'>) {
  const { clientId, clientName, sheetId, scopeId } = route.params;
  const editing = !!scopeId;
  const [values, setValues] = useState(blankDetails);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const filled = useRef(false);

  const load = useCallback(async (): Promise<{
    scope: Scope | null;
    sheets: SheetRow[];
  }> => {
    if (scopeId) {
      const { data } = await api.get<Scope>(endpoints.scope(scopeId));
      return { scope: data, sheets: [] };
    }
    const { data } = await api.get(endpoints.clientSheets(clientId));
    return { scope: null, sheets: readItems<SheetRow>(data) };
  }, [scopeId, clientId]);
  const { data, loading, error, retry } = useLoad(load, {
    fallback: 'Could not load the scope of work.',
    onFocus: false,
  });

  // The sheet it was opened from first, then the rest newest first.
  const sheets = (data?.sheets || [])
    .slice()
    .sort((a, b) =>
      String(a.id) === String(sheetId)
        ? -1
        : String(b.id) === String(sheetId)
        ? 1
        : 0,
    );

  useEffect(() => {
    if (!data || filled.current) {
      return;
    }
    filled.current = true;
    if (data.scope) {
      setValues(detailsFromScope(data.scope));
    } else {
      const first = sheetId || data.sheets[0]?.id;
      setValues({ ...blankDetails, start: first ? String(first) : MASTER });
    }
  }, [data, sheetId]);

  const set = <K extends keyof DetailsValues>(
    field: K,
    value: DetailsValues[K],
  ) => {
    setValues(current => ({ ...current, [field]: value }));
    setErrors(current => ({ ...current, [field]: '' }));
  };

  const validate = () => {
    const found: Record<string, string> = {};
    if (!values.title.trim()) {
      found.title = 'Give the scope a title.';
    }
    const crew = parseAmount(values.crew_size);
    if (crew !== null && (!Number.isInteger(crew) || crew < 1 || crew > 100)) {
      found.crew_size = 'A whole number from 1 to 100.';
    }
    const hours = parseAmount(values.hours_per_visit);
    if (hours !== null && (Number.isNaN(hours) || hours > 24)) {
      found.hours_per_visit = 'Hours from 0 to 24, such as 3.5.';
    }
    setErrors(found);
    return !Object.keys(found).length;
  };

  // New scopes leave out what's empty; an edit clears it.
  const detailsBody = () => {
    const empty = editing ? null : undefined;
    const text = (value: string) => value.trim() || empty;
    const body: Record<string, unknown> = {
      title: values.title.trim(),
      visit_frequency: text(values.visit_frequency),
      service_time: text(values.service_time),
      service_days: values.service_days.length ? values.service_days : empty,
      crew_size: values.crew_size.trim()
        ? parseAmount(values.crew_size)
        : empty,
      hours_per_visit: values.hours_per_visit.trim()
        ? Math.round((parseAmount(values.hours_per_visit) ?? 0) * 100) / 100
        : empty,
      notes: text(values.notes),
    };
    if (!editing && values.start !== MASTER) {
      body.client_sheet_id = Number(values.start);
    }
    Object.keys(body).forEach(key => {
      if (body[key] === undefined) {
        delete body[key];
      }
    });
    return body;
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
      if (scopeId) {
        const { message } = await api.patch(
          endpoints.scope(scopeId),
          detailsBody(),
        );
        notify.success(message || 'Scope of work saved.');
        navigation.goBack();
      } else {
        const { data: scope, message } = await api.post<Scope>(
          endpoints.clientScopes(clientId),
          detailsBody(),
        );
        notify.success(message || 'Scope of work created.');
        navigation.replace('Scope', { scopeId: scope.id });
      }
    } catch (e) {
      const text = errorMessage(e, 'Could not save the scope of work.');
      if (/no area with anything to clean/i.test(text)) {
        setErrors(current => ({
          ...current,
          start:
            'That sheet has no counts in its areas yet. Fill them in on the sheet, or start from the master list.',
        }));
      }
      notify.error(text);
    } finally {
      setSaving(false);
    }
  };

  let body;
  if (loading) {
    body = <Loader fill label="Loading…" />;
  } else if (error) {
    body = (
      <EmptyState
        icon={ListChecks}
        title="Couldn’t open the scope of work"
        message={error}
        actionLabel="Try again"
        onAction={retry}
      />
    );
  } else {
    body = (
      <View style={styles.stack}>
        {clientName ? (
          <AppText variant="small">For {clientName}</AppText>
        ) : null}
        <TextField
          label="Title"
          value={values.title}
          onChangeText={text => set('title', text)}
          placeholder="Scope of Work"
          maxLength={150}
          error={errors.title}
        />
        {!editing ? (
          <>
            <PickerField
              label="Start from"
              title="Start the scope from"
              options={[
                ...sheets.map(sheet => ({
                  value: String(sheet.id),
                  label: sheet.title || 'Untitled sheet',
                  description: sheet.address || undefined,
                })),
                { value: MASTER, label: 'The whole master list' },
              ]}
              value={values.start}
              onChange={value => set('start', value)}
              error={errors.start}
              hint="The scope takes the master sections this sheet’s areas call for. You can change every section and task afterwards."
            />
          </>
        ) : (
          <Notice tone="info">
            Changing these details keeps the sections and tasks as they are.
          </Notice>
        )}
        <TextField
          label="Visit frequency"
          value={values.visit_frequency}
          onChangeText={text => set('visit_frequency', text)}
          placeholder="Weekly"
          maxLength={100}
        />
        <ChipGroup
          label="Suggested visit frequencies"
          options={FREQUENCIES.map(value => ({ value, label: value }))}
          value={values.visit_frequency}
          onChange={value => set('visit_frequency', value || '')}
          allowNone
          scroll
        />
        <TextField
          label="Service time"
          value={values.service_time}
          onChangeText={text => set('service_time', text)}
          placeholder="6:00 PM – 10:00 PM"
          maxLength={50}
        />
        <ChipGroup
          title="Service days"
          options={DAY_OPTIONS}
          value={values.service_days}
          onChange={value => set('service_days', value)}
          multiple
        />
        <View style={styles.row}>
          <TextField
            label="Crew size"
            value={values.crew_size}
            onChangeText={text => set('crew_size', text.replace(/\D/g, ''))}
            keyboardType="number-pad"
            placeholder="1–100"
            error={errors.crew_size}
            style={styles.flex}
          />
          <TextField
            label="Hours per visit"
            value={values.hours_per_visit}
            onChangeText={text => set('hours_per_visit', text)}
            keyboardType="decimal-pad"
            placeholder="0–24"
            error={errors.hours_per_visit}
            style={styles.flex}
          />
        </View>
        <TextField
          label="Notes for the crew or client"
          value={values.notes}
          onChangeText={text => set('notes', text)}
          multiline
          maxLength={5000}
        />
      </View>
    );
  }

  return (
    <Screen
      keyboard
      header={
        <Header
          title={editing ? 'Scope of work details' : 'New scope of work'}
        />
      }
      footer={
        !loading && !error ? (
          <Button
            title={editing ? 'Save' : 'Create and edit tasks'}
            icon={editing ? Save : ListChecks}
            onPress={save}
            loading={saving}
          />
        ) : null
      }
    >
      {body}
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.lg },
  row: { flexDirection: 'row', gap: space.sm },
  flex: { flex: 1 },
});

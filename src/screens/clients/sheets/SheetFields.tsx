import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Plus, Trash } from '../../../components/icons';
import {
  AppText,
  Button,
  ChipGroup,
  PickerField,
  Section,
  Sheet,
  TextField,
} from '../../../components';
import { colors, radius, space } from '../../../theme';
import type { Sheet as ClientSheet } from '../../../types/clients';
import type { AddressPick } from '../../../types/common';

type ClientKind = 'commercial' | 'residential';
type CountField = 'num_desks_trash_cans' | 'stalls' | 'sinks' | 'restrooms';
type FloorField =
  | 'carpet_percentage'
  | 'concrete_percentage'
  | 'vct_lvt_percentage'
  | 'tile_percentage';

/** An area as the form holds it: its counts as typed. */
export interface AreaValues {
  key: string;
  service_area: string;
  flooring_type: string;
  special_requests: string;
  num_desks_trash_cans: string;
  stalls: string;
  sinks: string;
  restrooms: string;
}

/** The address a sheet names: one of the client's, or none yet. */
export type AddressChoice = number | 'none';

/** A sheet as the form holds it. */
export interface SheetValues {
  title: string;
  address_id: AddressChoice;
  estimated_sqft: string;
  walkaround_minutes: string;
  service_days: string[];
  carpet_percentage: string;
  concrete_percentage: string;
  vct_lvt_percentage: string;
  tile_percentage: string;
  areas: AreaValues[];
}

/** Sets one of the sheet's values. */
export type SetSheetValue = <K extends keyof SheetValues>(
  field: K,
  value: SheetValues[K],
) => void;

let lastKey = 0;
const newKey = () => {
  lastKey += 1;
  return `area-${lastKey}`;
};

// The areas a new sheet starts with, by client type (the server's and the panel's lists).
export const DEFAULT_AREAS: Record<ClientKind, string[]> = {
  commercial: [
    'Entrance / Lobby Areas',
    'Restrooms',
    'Kitchen Areas',
    'Office Areas',
    'Classrooms / Conference Rooms',
    'Group / Common Rooms',
    'All Areas / Hallways',
  ],
  residential: [
    'Entrance / Lobby Areas',
    'Bathrooms',
    'Kitchen',
    'Bedrooms',
    'Dining Room',
    'Living Room',
    'Foyer',
  ],
};

// The counts an area takes, by client type.
const COUNTS: Record<
  ClientKind,
  Array<{ field: CountField; label: string }>
> = {
  commercial: [
    { field: 'stalls', label: 'Trash cans or stalls' },
    { field: 'sinks', label: 'Desks or sinks' },
    { field: 'restrooms', label: 'Rooms or restrooms' },
  ],
  residential: [
    {
      field: 'num_desks_trash_cans',
      label: 'Desks / trash cans or restrooms',
    },
  ],
};
const ALL_COUNTS: CountField[] = [
  'num_desks_trash_cans',
  'stalls',
  'sinks',
  'restrooms',
];

const FLOORS: Array<{ field: FloorField; label: string }> = [
  { field: 'carpet_percentage', label: 'Carpet' },
  { field: 'concrete_percentage', label: 'Concrete' },
  { field: 'vct_lvt_percentage', label: 'VCT/LVT' },
  { field: 'tile_percentage', label: 'Tile' },
];

export const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WEEK_OPTIONS = WEEK.map(day => ({ value: day, label: day }));

const typeOf = (clientType?: string | null): ClientKind =>
  clientType === 'residential' ? 'residential' : 'commercial';

const blankArea = (name = ''): AreaValues => ({
  key: newKey(),
  service_area: name,
  flooring_type: '',
  special_requests: '',
  num_desks_trash_cans: '',
  stalls: '',
  sinks: '',
  restrooms: '',
});

export const defaultAreas = (clientType?: string | null) =>
  DEFAULT_AREAS[typeOf(clientType)].map(name => blankArea(name));

/** Whether any area has something filled in (then changing the type keeps them). */
export const areasTouched = (areas: AreaValues[]) =>
  areas.some(
    area =>
      ALL_COUNTS.some(field => String(area[field] ?? '').trim()) ||
      area.flooring_type.trim() ||
      area.special_requests.trim(),
  );

const numberText = (value: unknown) =>
  value === null || value === undefined || value === '' ? '' : String(value);

/** A new sheet's values. `addresses` (the client's) picks the primary to start. */
export const blankSheet = (
  clientType: string | null | undefined,
  addresses: ReadonlyArray<AddressPick> | null | undefined,
): SheetValues => {
  const primary =
    (addresses || []).find(address => address.is_primary) ||
    (addresses || [])[0];
  return {
    title: '',
    address_id: primary ? primary.id : 'none',
    estimated_sqft: '',
    walkaround_minutes: '',
    service_days: [],
    carpet_percentage: '',
    concrete_percentage: '',
    vct_lvt_percentage: '',
    tile_percentage: '',
    areas: defaultAreas(clientType),
  };
};

/** A saved sheet's values, for the form. */
export const sheetFromApi = (sheet: ClientSheet): SheetValues => ({
  title: sheet.title || '',
  address_id: sheet.address?.id ?? 'none',
  estimated_sqft: numberText(sheet.estimated_sqft),
  walkaround_minutes: sheet.walkaround_minutes
    ? String(sheet.walkaround_minutes)
    : '',
  service_days: String(sheet.service_days || '')
    .split(/[,\s]+/)
    .filter(day => WEEK.includes(day)),
  carpet_percentage: numberText(sheet.carpet_percentage || ''),
  concrete_percentage: numberText(sheet.concrete_percentage || ''),
  vct_lvt_percentage: numberText(sheet.vct_lvt_percentage || ''),
  tile_percentage: numberText(sheet.tile_percentage || ''),
  areas: (sheet.areas || []).map(area => ({
    ...blankArea(area.service_area || ''),
    flooring_type: area.flooring_type || '',
    special_requests: area.special_requests || '',
    num_desks_trash_cans: numberText(area.num_desks_trash_cans || ''),
    stalls: numberText(area.stalls || ''),
    sinks: numberText(area.sinks || ''),
    restrooms: numberText(area.restrooms || ''),
  })),
});

const floorTotal = (values: SheetValues) =>
  FLOORS.reduce((sum, floor) => sum + (Number(values[floor.field]) || 0), 0);

/** What's wrong with a sheet, field by field. */
export const sheetProblems = (
  values: SheetValues,
  { titleRequired = true }: { titleRequired?: boolean } = {},
) => {
  const found: Record<string, string> = {};
  if (titleRequired && !values.title.trim()) {
    found.title = 'Give the sheet a title.';
  }
  const sqft = values.estimated_sqft.trim();
  if (sqft && !/^\d+(\.\d+)?$/.test(sqft)) {
    found.estimated_sqft = 'Enter a number, such as 1200.';
  }
  const minutes = values.walkaround_minutes.trim();
  if (minutes && !/^\d+$/.test(minutes)) {
    found.walkaround_minutes = 'Enter whole minutes.';
  }
  FLOORS.forEach(({ field }) => {
    const text = String(values[field]).trim();
    if (text && (!/^\d+(\.\d+)?$/.test(text) || Number(text) > 100)) {
      found.floors = 'Each floor share is a number from 0 to 100.';
    }
  });
  const total = floorTotal(values);
  if (!found.floors && total !== 0 && Math.abs(total - 100) > 0.001) {
    found.floors = `The floor mix adds up to ${total}%; it must total 100%.`;
  }
  return found;
};

interface AreaBody {
  service_area: string;
  flooring_type: string | null;
  special_requests: string | null;
  num_desks_trash_cans: number | null;
  stalls: number | null;
  sinks: number | null;
  restrooms: number | null;
}

interface SheetBody extends Partial<Record<FloorField, number>> {
  title: string;
  estimated_sqft: string;
  service_days: string[] | null;
  address_id?: number | null;
  walkaround_minutes?: number;
  areas?: AreaBody[];
}

/**
 * A sheet as the server takes it. `withAddress` sends the chosen address (or none); on a
 * new client the address comes from the address fields instead. Areas without a name are
 * dropped; when none is named, `areas` is left out, so the server keeps (or makes) its own.
 */
export const sheetBody = (
  values: SheetValues,
  { withAddress = false }: { withAddress?: boolean } = {},
) => {
  const body: SheetBody = {
    title: values.title.trim(),
    estimated_sqft: values.estimated_sqft.trim(),
    service_days: values.service_days.length ? values.service_days : null,
  };
  if (withAddress) {
    body.address_id = values.address_id === 'none' ? null : values.address_id;
  }
  if (values.walkaround_minutes.trim()) {
    body.walkaround_minutes = Number(values.walkaround_minutes);
  }
  FLOORS.forEach(({ field }) => {
    if (String(values[field]).trim()) {
      body[field] = Number(values[field]);
    }
  });
  const count = (value: string) =>
    String(value).trim() ? Number(value) : null;
  const areas = values.areas
    .filter(area => area.service_area.trim())
    .map(area => ({
      service_area: area.service_area.trim(),
      flooring_type: area.flooring_type.trim() || null,
      special_requests: area.special_requests.trim() || null,
      num_desks_trash_cans: count(area.num_desks_trash_cans),
      stalls: count(area.stalls),
      sinks: count(area.sinks),
      restrooms: count(area.restrooms),
    }));
  if (areas.length) {
    body.areas = areas;
  }
  return body;
};

const areaSummary = (area: AreaValues, clientType: ClientKind) => {
  const counts = COUNTS[typeOf(clientType)]
    .filter(({ field }) => Number(area[field]) > 0)
    .map(({ field, label }) => `${area[field]} ${label.toLowerCase()}`);
  return [...counts, area.flooring_type.trim()].filter(Boolean).join(' · ');
};

interface SheetFieldsProps {
  values: SheetValues;
  set: SetSheetValue;
  clientType?: string | null;
  addresses?: ReadonlyArray<AddressPick>;
  errors?: Record<string, string>;
  titleRequired?: boolean;
}

/**
 * The fields of a client sheet: a walk-through of the site. Its title and address, its size
 * and service days, the floor mix, and each area with what's in it. Areas open one at a time.
 * `addresses` (the client's) adds the address choice; leave it out on a new client.
 */
export default function SheetFields({
  values,
  set,
  clientType,
  addresses,
  errors = {},
  titleRequired = true,
}: SheetFieldsProps) {
  const [editing, setEditing] = useState<AreaValues | null>(null);
  const [areaError, setAreaError] = useState('');
  const type = typeOf(clientType);
  const isNewArea =
    editing && !values.areas.some(area => area.key === editing.key);
  const total = floorTotal(values);

  const saveArea = () => {
    if (!editing) {
      return;
    }
    if (!editing.service_area.trim()) {
      setAreaError('Name the area.');
      return;
    }
    const bad = ALL_COUNTS.find(
      field =>
        String(editing[field]).trim() &&
        !/^\d+$/.test(String(editing[field]).trim()),
    );
    if (bad) {
      setAreaError('Counts are whole numbers.');
      return;
    }
    set(
      'areas',
      isNewArea
        ? [...values.areas, editing]
        : values.areas.map(area => (area.key === editing.key ? editing : area)),
    );
    setEditing(null);
  };

  const removeArea = () => {
    if (!editing) {
      return;
    }
    set(
      'areas',
      values.areas.filter(area => area.key !== editing.key),
    );
    setEditing(null);
  };

  return (
    <View style={styles.stack}>
      <TextField
        label="Sheet title"
        value={values.title}
        onChangeText={text => set('title', text)}
        placeholder="Initial Client Sheet"
        maxLength={150}
        error={errors.title}
      />
      {!titleRequired ? (
        <AppText variant="small" style={styles.hint}>
          Left empty, it’s called “Initial Client Sheet”.
        </AppText>
      ) : null}
      {addresses ? (
        <PickerField<AddressChoice>
          label="Service address"
          options={[
            { value: 'none', label: 'No address yet' },
            ...addresses.map(address => ({
              value: address.id,
              label: address.label || 'Address',
              description: `${address.one_line}${
                address.is_primary ? ' (primary)' : ''
              }`,
            })),
          ]}
          value={values.address_id}
          onChange={value => set('address_id', value)}
          hint="New addresses are added by the office, or with a new client."
        />
      ) : null}
      <View style={styles.row}>
        <TextField
          label="Square feet"
          value={values.estimated_sqft}
          onChangeText={text => set('estimated_sqft', text)}
          keyboardType="decimal-pad"
          placeholder="Estimated"
          error={errors.estimated_sqft}
          style={styles.flex}
        />
        <TextField
          label="Walkaround (min)"
          value={values.walkaround_minutes}
          onChangeText={text => set('walkaround_minutes', text)}
          keyboardType="number-pad"
          error={errors.walkaround_minutes}
          style={styles.flex}
        />
      </View>
      <ChipGroup
        title="Service days"
        options={WEEK_OPTIONS}
        value={values.service_days}
        onChange={days => set('service_days', days)}
        multiple
      />

      <Section label={`Floor mix: ${total}% of 100%`}>
        <View style={styles.floors}>
          {FLOORS.map(floor => (
            <TextField
              key={floor.field}
              label={`${floor.label} (%)`}
              value={values[floor.field]}
              onChangeText={text => set(floor.field, text)}
              keyboardType="decimal-pad"
              style={styles.floor}
            />
          ))}
        </View>
        {errors.floors ? (
          <AppText variant="small" color={colors.destructive}>
            {errors.floors}
          </AppText>
        ) : null}
      </Section>

      <Section label="Areas">
        <View style={styles.list}>
          {values.areas.map(area => (
            <Pressable
              key={area.key}
              accessibilityRole="button"
              accessibilityLabel={`${area.service_area || 'Area'}. Change`}
              onPress={() => {
                setAreaError('');
                setEditing({ ...area });
              }}
              style={({ pressed }) => [styles.area, pressed && styles.pressed]}
            >
              <AppText variant="bodyStrong">
                {area.service_area || 'Unnamed area'}
              </AppText>
              <AppText variant="small">
                {areaSummary(area, type) || 'Nothing counted yet'}
              </AppText>
            </Pressable>
          ))}
          <Button
            title="Add an area"
            icon={Plus}
            variant="outline"
            onPress={() => {
              setAreaError('');
              setEditing(blankArea());
            }}
          />
        </View>
      </Section>

      <Sheet
        visible={!!editing}
        title={isNewArea ? 'New area' : 'Area'}
        onClose={() => setEditing(null)}
        footer={
          <>
            <Button
              title={isNewArea ? 'Add area' : 'Save area'}
              onPress={saveArea}
            />
            {!isNewArea ? (
              <Button
                title="Remove this area"
                icon={Trash}
                variant="outline"
                onPress={removeArea}
              />
            ) : null}
          </>
        }
      >
        {editing ? (
          <>
            <TextField
              label="Service area"
              value={editing.service_area}
              onChangeText={text =>
                setEditing(
                  current => current && { ...current, service_area: text },
                )
              }
              maxLength={100}
            />
            {COUNTS[type].map(({ field, label }) => (
              <TextField
                key={field}
                label={`# ${label}`}
                value={editing[field]}
                onChangeText={text =>
                  setEditing(
                    current => current && { ...current, [field]: text },
                  )
                }
                keyboardType="number-pad"
              />
            ))}
            <TextField
              label="Flooring type"
              value={editing.flooring_type}
              onChangeText={text =>
                setEditing(
                  current => current && { ...current, flooring_type: text },
                )
              }
              placeholder="Carpet, hard floor, VCT"
              maxLength={100}
            />
            <TextField
              label="Special requests / hot spots"
              value={editing.special_requests}
              onChangeText={text =>
                setEditing(
                  current => current && { ...current, special_requests: text },
                )
              }
              multiline
            />
            {areaError ? (
              <AppText variant="small" color={colors.destructive}>
                {areaError}
              </AppText>
            ) : null}
          </>
        ) : null}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.md },
  hint: { marginTop: -space.xs },
  row: { flexDirection: 'row', gap: space.sm },
  flex: { flex: 1 },
  floors: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  floor: { width: '47%' },
  list: { gap: space.xs },
  area: {
    gap: space.xxs,
    padding: space.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
  },
  pressed: { backgroundColor: colors.surface },
});

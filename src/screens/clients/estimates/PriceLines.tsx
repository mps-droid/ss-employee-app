import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Plus, Trash } from '../../../components/icons';
import {
  AppText,
  Button,
  ChipGroup,
  Notice,
  Section,
  Sheet,
  TextField,
} from '../../../components';
import { colors, radius, space } from '../../../theme';
import {
  amountText,
  formatMoney,
  parseAmount,
  roundMoney,
} from '../../../utils/money';

/** A price line as the form keeps it: text for each number, as typed. */
export interface FormPriceLine {
  key: string;
  id: number | null;
  service_request_id: number | null;
  name: string;
  frequency: string;
  price: string;
  hours: string;
  personnel: string;
}

/** A saved price line, or one a calculation priced (which has no id). */
export interface PriceLineSource {
  id?: number | null;
  service_request_id?: number | null;
  name?: string | null;
  frequency?: string | null;
  price?: number | null;
  hours?: number | null;
  personnel?: number | null;
}

/** A price line as the server takes it. */
export interface PriceLineBody {
  name: string;
  frequency: string | null;
  price: number;
  hours: number | null;
  personnel: number | null;
  service_request_id?: number;
}

type PriceLineProblems = Partial<
  Record<'name' | 'price' | 'hours' | 'personnel', string>
>;

let lastKey = 0;
const newKey = () => {
  lastKey += 1;
  return `price-${lastKey}`;
};

/** How often, as the office words it on estimates (free text: any wording is kept). */
export const VISIT_FREQUENCIES = [
  'Daily',
  'Weekly',
  'Bi-Weekly',
  'Monthly',
  'One-time',
];
const FREQUENCY_OPTIONS = VISIT_FREQUENCIES.map(value => ({
  value,
  label: value,
}));

const numberText = (value: number | string | null | undefined) =>
  value === null || value === undefined || value === '' ? '' : String(value);

/** A blank price line; it takes the estimate's visit frequency. */
export const blankPriceLine = (frequency = ''): FormPriceLine => ({
  key: newKey(),
  id: null,
  service_request_id: null,
  name: '',
  frequency,
  price: '',
  hours: '',
  personnel: '',
});

/** A price line from the server (a saved estimate, or a draft priced from a calculation). */
export const priceLineFromApi = (
  line?: PriceLineSource | null,
): FormPriceLine => ({
  ...blankPriceLine(),
  id: line?.id ?? null,
  service_request_id: line?.service_request_id ?? null,
  name: line?.name || '',
  frequency: line?.frequency || '',
  price: amountText(line?.price),
  hours: numberText(line?.hours),
  personnel: numberText(line?.personnel),
});

/** A form line as the server takes it. A line a service request added keeps its link. */
export const priceLineToApi = (
  line: Pick<
    FormPriceLine,
    | 'name'
    | 'frequency'
    | 'price'
    | 'hours'
    | 'personnel'
    | 'service_request_id'
  >,
): PriceLineBody => {
  const hours = parseAmount(line.hours);
  const personnel = parseAmount(line.personnel);
  return {
    name: line.name.trim(),
    frequency: line.frequency.trim() || null,
    price: parseAmount(line.price) || 0,
    hours: hours === null || Number.isNaN(hours) ? null : hours,
    personnel: personnel === null || Number.isNaN(personnel) ? null : personnel,
    ...(line.service_request_id
      ? { service_request_id: line.service_request_id }
      : {}),
  };
};

/** The lines' total, in cents. */
export const priceLinesTotal = (
  lines: ReadonlyArray<Pick<FormPriceLine, 'price'>>,
): number =>
  roundMoney(
    lines.reduce((sum, line) => sum + (parseAmount(line.price) || 0), 0),
  );

const lineProblems = (line: FormPriceLine): PriceLineProblems => {
  const found: PriceLineProblems = {};
  if (!line.name.trim()) {
    found.name = 'Name the service.';
  }
  const price = parseAmount(line.price);
  if (price === null || Number.isNaN(price)) {
    found.price = 'Enter the price, such as 1250 or 49.50.';
  }
  const hours = parseAmount(line.hours);
  if (Number.isNaN(hours) || (hours !== null && hours > 10000)) {
    found.hours = 'Hours from 0 to 10000.';
  }
  const personnel = parseAmount(line.personnel);
  if (
    Number.isNaN(personnel) ||
    (personnel !== null && (!Number.isInteger(personnel) || personnel > 1000))
  ) {
    found.personnel = 'A whole number.';
  }
  return found;
};

/**
 * An estimate's price table, as the client sees it: each service, how often, its price, and
 * for labour the hours and the crew. A line a service request added says so; changing the
 * request changes it. At most 20 lines.
 */
export interface PriceLinesProps {
  lines: FormPriceLine[];
  onChange: (lines: FormPriceLine[]) => void;
  /** The estimate's visit frequency, which a new line takes. */
  frequency?: string;
  error?: string | null;
}

export default function PriceLines({
  lines,
  onChange,
  frequency,
  error,
}: PriceLinesProps) {
  const [editing, setEditing] = useState<FormPriceLine | null>(null);
  const [problems, setProblems] = useState<PriceLineProblems>({});
  const isNew = !!editing && !lines.some(line => line.key === editing.key);

  const set = <K extends keyof FormPriceLine>(
    field: K,
    value: FormPriceLine[K],
  ) =>
    setEditing(current => (current ? { ...current, [field]: value } : current));

  const save = () => {
    if (!editing) {
      return;
    }
    const found = lineProblems(editing);
    setProblems(found);
    if (Object.keys(found).length) {
      return;
    }
    onChange(
      isNew
        ? [...lines, editing]
        : lines.map(line => (line.key === editing.key ? editing : line)),
    );
    setEditing(null);
  };

  return (
    <Section label="Price lines (what the client sees)">
      <View style={styles.list}>
        {lines.map(line => (
          <Pressable
            key={line.key}
            accessibilityRole="button"
            accessibilityLabel={`${line.name || 'Line'}, ${formatMoney(
              parseAmount(line.price) || 0,
            )}`}
            onPress={() => {
              setProblems({});
              setEditing({ ...line });
            }}
            style={({ pressed }) => [styles.line, pressed && styles.pressed]}
          >
            <View style={styles.flex}>
              <AppText variant="bodyStrong">{line.name || 'No name'}</AppText>
              <AppText variant="small">
                {[
                  line.frequency,
                  line.hours ? `${line.hours} h` : '',
                  line.personnel ? `crew of ${line.personnel}` : '',
                  line.service_request_id ? 'from a service request' : '',
                ]
                  .filter(Boolean)
                  .join(' · ') || 'Tap to change'}
              </AppText>
            </View>
            <AppText variant="bodyStrong">
              {formatMoney(parseAmount(line.price) || 0)}
            </AppText>
          </Pressable>
        ))}
        {!lines.length ? (
          <AppText variant="small" style={styles.none}>
            No lines yet. Add one, or pick a calculation to price it.
          </AppText>
        ) : null}
        {lines.length < 20 ? (
          <Button
            title="Add a line"
            icon={Plus}
            variant="outline"
            onPress={() => {
              setProblems({});
              setEditing(blankPriceLine(frequency || ''));
            }}
          />
        ) : null}
        <View style={styles.total}>
          <AppText variant="label">Total</AppText>
          <AppText variant="heading">
            {formatMoney(priceLinesTotal(lines))}
          </AppText>
        </View>
        {error ? (
          <AppText variant="small" color={colors.destructive}>
            {error}
          </AppText>
        ) : null}
      </View>

      <Sheet
        visible={!!editing}
        title={isNew ? 'New price line' : 'Price line'}
        onClose={() => setEditing(null)}
        footer={
          <>
            <Button title={isNew ? 'Add line' : 'Save line'} onPress={save} />
            {!isNew ? (
              <Button
                title="Remove line"
                icon={Trash}
                variant="outline"
                onPress={() => {
                  if (editing) {
                    onChange(lines.filter(line => line.key !== editing.key));
                  }
                  setEditing(null);
                }}
              />
            ) : null}
          </>
        }
      >
        {editing ? (
          <>
            {editing.service_request_id ? (
              <Notice tone="info">
                A service request added this line. Changing the request changes
                it here too.
              </Notice>
            ) : null}
            <TextField
              label="Service"
              value={editing.name}
              onChangeText={value => set('name', value)}
              placeholder="Advance Cleaning Services"
              maxLength={255}
              error={problems.name}
            />
            <TextField
              label="How often"
              value={editing.frequency}
              onChangeText={value => set('frequency', value)}
              placeholder="Weekly"
              maxLength={100}
            />
            <ChipGroup
              label="Suggested frequencies"
              options={FREQUENCY_OPTIONS}
              value={editing.frequency}
              onChange={value => set('frequency', value || '')}
              allowNone
              scroll
            />
            <TextField
              label="Price ($)"
              value={editing.price}
              onChangeText={value => set('price', value)}
              keyboardType="decimal-pad"
              placeholder="0.00"
              error={problems.price}
            />
            <View style={styles.row}>
              <TextField
                label="Hours"
                value={editing.hours}
                onChangeText={value => set('hours', value)}
                keyboardType="decimal-pad"
                error={problems.hours}
                style={styles.flex}
              />
              <TextField
                label="Crew"
                value={editing.personnel}
                onChangeText={value => set('personnel', value)}
                keyboardType="number-pad"
                error={problems.personnel}
                style={styles.flex}
              />
            </View>
          </>
        ) : null}
      </Sheet>
    </Section>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.xs },
  line: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.sm,
    padding: space.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
  },
  pressed: { backgroundColor: colors.surface },
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: space.sm },
  none: { paddingVertical: space.xs },
  total: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: space.xs,
  },
});

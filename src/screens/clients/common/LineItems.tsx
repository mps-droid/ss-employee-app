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
  TimeField,
} from '../../../components';
import {
  CALCULATION_TYPES,
  LINE_FREQUENCIES,
} from '../../../constants/documents';
import { colors, radius, space } from '../../../theme';
import type { CalculationType } from '../../../types/sales';
import { formatTimeRange } from '../../../utils/date';
import {
  type Amount,
  amountText,
  formatMoney,
  lineAmount,
  linesTotal,
  parseAmount,
} from '../../../utils/money';

/** A line as the form keeps it: text for each field, as typed. */
export interface FormLine {
  key: string;
  id: number | null;
  service_request_id: number | null;
  description: string;
  frequency: string | null;
  quantity: string;
  unit_price: string;
  calculation_type: CalculationType;
  sqft: string;
  hour: string;
  start_time: string;
  end_time: string;
}

/** A saved line of a quote, service request or invoice, as the server sends it. */
export interface LineSource {
  id?: number | null;
  service_request_id?: number | null;
  description?: string | null;
  frequency?: string | null;
  quantity?: Amount;
  unit_price?: Amount;
  calculation_type?: CalculationType | null;
  sqft?: Amount;
  hour?: Amount;
  start_time?: string | null;
  end_time?: string | null;
}

/** A line as the server takes it. */
export interface LineBody {
  description: string;
  frequency: string | null;
  quantity: number;
  unit_price: number;
  id?: number;
  service_request_id?: number;
  calculation_type?: CalculationType;
  sqft?: number | null;
  hour?: number | null;
  start_time?: string;
  end_time?: string;
}

interface LineOptions {
  pricing?: boolean;
  times?: boolean;
}

type LineField = 'description' | 'quantity' | 'unit_price' | 'sqft' | 'hour';
type LineProblems = Partial<Record<LineField | 'times', string>>;

// What the running total reads of a line.
type LineNumbers = Pick<
  FormLine,
  'quantity' | 'unit_price' | 'calculation_type' | 'sqft' | 'hour'
>;

let lastKey = 0;
const newKey = () => {
  lastKey += 1;
  return `line-${lastKey}`;
};

const FREQUENCY_OPTIONS = LINE_FREQUENCIES.map(value => ({
  value,
  label: value,
}));

/** An empty line, as the form keeps it: text for each field. */
export const blankLine = (): FormLine => ({
  key: newKey(),
  id: null,
  service_request_id: null,
  description: '',
  frequency: null,
  quantity: '1',
  unit_price: '',
  calculation_type: 'na',
  sqft: '',
  hour: '',
  start_time: '',
  end_time: '',
});

/** A saved line from the server, for the form. */
export const lineFromApi = (item?: LineSource | null): FormLine => ({
  ...blankLine(),
  id: item?.id ?? null,
  service_request_id: item?.service_request_id ?? null,
  description: item?.description || '',
  frequency: item?.frequency || null,
  quantity: amountText(item?.quantity ?? 1) || '1',
  unit_price: amountText(item?.unit_price ?? ''),
  calculation_type: item?.calculation_type || 'na',
  sqft: amountText(item?.sqft),
  hour: amountText(item?.hour),
  start_time: (item?.start_time || '').slice(0, 5),
  end_time: (item?.end_time || '').slice(0, 5),
});

// The numbers of a form line, for the running total.
const numbersOf = (line: LineNumbers) => ({
  quantity: parseAmount(line.quantity) || 1,
  unit_price: parseAmount(line.unit_price) || 0,
  calculation_type: line.calculation_type,
  sqft: parseAmount(line.sqft),
  hour: parseAmount(line.hour),
});

/** A form line as the server takes it. `pricing` adds how it's charged; `times`, its hours. */
export const lineToApi = (
  line: FormLine,
  { pricing = false, times = false }: LineOptions = {},
): LineBody => {
  const out: LineBody = {
    description: line.description.trim(),
    frequency: line.frequency || null,
    quantity: Number(parseAmount(line.quantity) || 1),
    unit_price: parseAmount(line.unit_price) || 0,
  };
  if (line.id) {
    out.id = line.id;
  }
  // A line a service request added keeps its link, so the request can find it again.
  if (line.service_request_id) {
    out.service_request_id = line.service_request_id;
  }
  if (pricing) {
    out.calculation_type = line.calculation_type || 'na';
    out.sqft = line.calculation_type === 'sqft' ? parseAmount(line.sqft) : null;
    out.hour = line.calculation_type === 'hour' ? parseAmount(line.hour) : null;
  }
  if (times) {
    out.start_time = line.start_time || '';
    out.end_time = line.end_time || '';
  }
  return out;
};

/** The total of form lines. */
export const formLinesTotal = (lines: ReadonlyArray<LineNumbers>): number =>
  linesTotal(lines.map(numbersOf));

// What's wrong with a line, field by field; empty when it can be saved.
const lineProblems = (
  line: FormLine,
  { pricing, times }: LineOptions,
): LineProblems => {
  const problems: LineProblems = {};
  if (!line.description.trim()) {
    problems.description = 'Describe the work.';
  }
  const quantity = parseAmount(line.quantity);
  if (
    quantity === null ||
    Number.isNaN(quantity) ||
    !Number.isInteger(quantity) ||
    quantity < 1
  ) {
    problems.quantity = 'Enter a whole number of 1 or more.';
  }
  const price = parseAmount(line.unit_price);
  if (price === null || Number.isNaN(price)) {
    problems.unit_price = 'Enter the price, such as 175 or 49.50.';
  }
  if (
    pricing &&
    (line.calculation_type === 'sqft' || line.calculation_type === 'hour')
  ) {
    const field = line.calculation_type;
    const measure = parseAmount(line[field]);
    if (measure === null || Number.isNaN(measure) || measure <= 0) {
      problems[field] =
        field === 'sqft' ? 'Enter the square feet.' : 'Enter the hours.';
    }
  }
  if (times && !line.start_time !== !line.end_time) {
    problems.times = 'Set both the start and the end, or neither.';
  }
  return problems;
};

const summaryOf = (line: FormLine, { pricing }: LineOptions) => {
  const parts: string[] = [];
  if (line.frequency) {
    parts.push(line.frequency);
  }
  const quantity = parseAmount(line.quantity) || 1;
  const price = formatMoney(parseAmount(line.unit_price) || 0);
  let sum = `${quantity} × ${price}`;
  if (pricing && line.calculation_type === 'sqft' && line.sqft) {
    sum += ` × ${line.sqft} sq ft`;
  }
  if (pricing && line.calculation_type === 'hour' && line.hour) {
    sum += ` × ${line.hour} h`;
  }
  parts.push(sum);
  if (line.start_time && line.end_time) {
    parts.push(formatTimeRange(line.start_time, line.end_time));
  }
  if (line.service_request_id) {
    parts.push('from a service request');
  }
  return parts.join(' · ');
};

/**
 * The lines of a service request, invoice or quote: each line's description,
 * how often, quantity and price, and the total. Tapping a line opens it to change or remove;
 * "Add a line" opens a blank one. With `pricing`, a line can be charged per square foot or
 * per hour; with `times`, it can carry its hours on site; with `services` (the company's
 * services), a description can be picked from them. The server works out the amounts
 * again when it saves; the total here is the same sum.
 */
export interface LineItemsProps {
  lines: FormLine[];
  onChange: (lines: FormLine[]) => void;
  pricing?: boolean;
  times?: boolean;
  frequency?: boolean;
  label?: string;
  error?: string | null;
  editable?: boolean;
  services?: ReadonlyArray<{ name: string }> | null;
}

export default function LineItems({
  lines,
  onChange,
  pricing = false,
  times = false,
  frequency = true,
  label = 'Lines',
  error,
  editable = true,
  services,
}: LineItemsProps) {
  const [editing, setEditing] = useState<FormLine | null>(null);
  const [problems, setProblems] = useState<LineProblems>({});
  const options = { pricing, times };
  const isNew = !!editing && !lines.some(line => line.key === editing.key);

  const open = (line: FormLine) => {
    setProblems({});
    setEditing({ ...line });
  };
  const set = <K extends keyof FormLine>(field: K, value: FormLine[K]) =>
    setEditing(current => (current ? { ...current, [field]: value } : current));

  const save = () => {
    if (!editing) {
      return;
    }
    const found = lineProblems(editing, options);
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

  const remove = () => {
    if (!editing) {
      return;
    }
    onChange(lines.filter(line => line.key !== editing.key));
    setEditing(null);
  };

  return (
    <Section label={label}>
      <View style={styles.list}>
        {lines.map(line => (
          <Pressable
            key={line.key}
            accessibilityRole="button"
            accessibilityLabel={`${line.description || 'Line'}, ${formatMoney(
              lineAmount(numbersOf(line)),
            )}`}
            disabled={!editable}
            onPress={() => open(line)}
            style={({ pressed }) => [styles.line, pressed && styles.pressed]}
          >
            <View style={styles.flex}>
              <AppText variant="bodyStrong">
                {line.description || 'No description'}
              </AppText>
              <AppText variant="small">{summaryOf(line, options)}</AppText>
            </View>
            <AppText variant="bodyStrong">
              {formatMoney(lineAmount(numbersOf(line)))}
            </AppText>
          </Pressable>
        ))}
        {!lines.length ? (
          <AppText variant="small" style={styles.none}>
            No lines yet.
          </AppText>
        ) : null}
        {editable ? (
          <Button
            title="Add a line"
            icon={Plus}
            variant="outline"
            onPress={() => open(blankLine())}
          />
        ) : null}
        <View style={styles.total}>
          <AppText variant="label">Total</AppText>
          <AppText variant="heading">
            {formatMoney(formLinesTotal(lines))}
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
        title={isNew ? 'New line' : 'Line'}
        onClose={() => setEditing(null)}
        footer={
          <>
            <Button title={isNew ? 'Add line' : 'Save line'} onPress={save} />
            {!isNew ? (
              <Button
                title="Remove line"
                icon={Trash}
                variant="outline"
                onPress={remove}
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
            {services?.length ? (
              <ChipGroup
                title="Pick a service"
                options={services.map(service => ({
                  value: service.name,
                  label: service.name,
                }))}
                value={editing.description}
                onChange={value => value && set('description', value)}
                scroll
              />
            ) : null}
            <TextField
              label="Description"
              value={editing.description}
              onChangeText={value => set('description', value)}
              placeholder="What the work is"
              multiline
              error={problems.description}
            />
            {frequency ? (
              <ChipGroup
                title="How often"
                options={FREQUENCY_OPTIONS}
                value={editing.frequency}
                onChange={value => set('frequency', value)}
                allowNone
                scroll
              />
            ) : null}
            <View style={styles.row}>
              <TextField
                label="Quantity"
                value={editing.quantity}
                onChangeText={value => set('quantity', value)}
                keyboardType="number-pad"
                error={problems.quantity}
                style={styles.flex}
              />
              <TextField
                label="Price ($)"
                value={editing.unit_price}
                onChangeText={value => set('unit_price', value)}
                keyboardType="decimal-pad"
                placeholder="0.00"
                error={problems.unit_price}
                style={styles.flex}
              />
            </View>
            {pricing ? (
              <>
                <ChipGroup
                  title="Charged"
                  options={CALCULATION_TYPES}
                  value={editing.calculation_type}
                  onChange={value => set('calculation_type', value)}
                />
                {editing.calculation_type === 'sqft' ? (
                  <TextField
                    label="Square feet"
                    value={editing.sqft}
                    onChangeText={value => set('sqft', value)}
                    keyboardType="decimal-pad"
                    error={problems.sqft}
                  />
                ) : null}
                {editing.calculation_type === 'hour' ? (
                  <TextField
                    label="Hours"
                    value={editing.hour}
                    onChangeText={value => set('hour', value)}
                    keyboardType="decimal-pad"
                    error={problems.hour}
                  />
                ) : null}
              </>
            ) : null}
            {times ? (
              <>
                <View style={styles.row}>
                  <TimeField
                    label="On site from"
                    value={editing.start_time}
                    onChange={value => set('start_time', value)}
                    onClear={() => set('start_time', '')}
                    placeholder="Not set"
                    style={styles.flex}
                  />
                  <TimeField
                    label="Until"
                    value={editing.end_time}
                    onChange={value => set('end_time', value)}
                    onClear={() => set('end_time', '')}
                    placeholder="Not set"
                    style={styles.flex}
                  />
                </View>
                {problems.times ? (
                  <AppText variant="small" color={colors.destructive}>
                    {problems.times}
                  </AppText>
                ) : null}
              </>
            ) : null}
            <View style={styles.total}>
              <AppText variant="label">Line total</AppText>
              <AppText variant="heading">
                {formatMoney(lineAmount(numbersOf(editing)))}
              </AppText>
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

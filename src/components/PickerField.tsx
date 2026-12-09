import React, { useMemo, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Check, ChevronDown } from './icons';
import { colors, radius, space } from '../theme';
import AppText from './AppText';
import Button from './Button';
import Sheet from './Sheet';
import TextField from './TextField';

// Ids can come as numbers or as text, so values match by their text.
const sameValue = (a: unknown, b: unknown) => String(a) === String(b);

export interface PickerOption<V> {
  value: V;
  label: string;
  description?: string | null;
}

interface PickerFieldBase<V> {
  label?: string;
  title?: string;
  options?: ReadonlyArray<PickerOption<V>>;
  searchable?: boolean;
  noneLabel?: string;
  placeholder?: string;
  emptyText?: string;
  disabled?: boolean;
  onSearch?: (text: string) => void;
  searching?: boolean;
  valueLabel?: string | null;
  error?: string | null;
  hint?: string | null;
  style?: StyleProp<ViewStyle>;
}

// One option or none; onChange gets null only with allowNone.
type PickOne<V> = PickerFieldBase<V> & {
  multiple?: false;
  value?: V | null;
} & (
    | { allowNone?: false; onChange: (value: V) => void }
    | { allowNone: true; onChange: (value: V | null) => void }
  );

type PickMany<V> = PickerFieldBase<V> & {
  multiple: true;
  allowNone?: boolean;
  value?: V[] | null;
  onChange: (values: V[]) => void;
};

// The component has a signature for each shape, so a call is checked against one of them.
export type PickerFieldProps<V> = PickOne<V> | PickMany<V>;

/**
 * A labelled field that opens a list to choose from: one option, or several with `multiple`.
 * Options are { value, label, description? }. With `allowNone`, a "None" row clears the choice
 * (onChange gets null); `searchable` adds a box that filters long lists. With `onSearch`, the
 * box asks the parent for the list instead (a server search), and `valueLabel` names the
 * chosen value when the current list doesn't hold it.
 */
export default function PickerField<V>(props: PickMany<V>): React.JSX.Element;
export default function PickerField<V>(props: PickOne<V>): React.JSX.Element;
export default function PickerField<V>(props: PickerFieldProps<V>) {
  const {
    label,
    title,
    options = [],
    value,
    multiple = false,
    searchable = false,
    allowNone = false,
    noneLabel = 'None',
    placeholder = 'Choose',
    emptyText = 'Nothing to choose from yet.',
    disabled = false,
    onSearch,
    searching = false,
    valueLabel,
    error,
    hint,
    style,
  } = props;
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const chosen = useMemo(() => {
    if (multiple) {
      const values: unknown[] = Array.isArray(value) ? value : [];
      return options.filter(option =>
        values.some(v => sameValue(v, option.value)),
      );
    }
    return options.filter(
      option =>
        value !== null && value !== undefined && sameValue(value, option.value),
    );
  }, [multiple, options, value]);

  const shown = useMemo(() => {
    const words = search.trim().toLowerCase();
    if (!words || onSearch) {
      return options;
    }
    return options.filter(option =>
      `${option.label} ${option.description || ''}`
        .toLowerCase()
        .includes(words),
    );
  }, [options, search, onSearch]);

  const text =
    chosen.map(option => option.label).join(', ') ||
    (value !== null && value !== undefined && !multiple ? valueLabel : '') ||
    '';
  const isChosen = (option: PickerOption<V>) =>
    chosen.some(c => sameValue(c.value, option.value));

  // The "None" row (only there with allowNone) picks null.
  const pick = (option: PickerOption<V> | null) => {
    if (props.multiple) {
      if (!option) {
        return;
      }
      const values: V[] = Array.isArray(props.value) ? props.value : [];
      props.onChange(
        isChosen(option)
          ? values.filter(v => !sameValue(v, option.value))
          : [...values, option.value],
      );
      return;
    }
    if (option) {
      props.onChange(option.value);
    } else if (props.allowNone) {
      props.onChange(null);
    }
    setOpen(false);
  };

  const row = (
    option: PickerOption<V> | null,
    selected: boolean,
    onPress: () => void,
  ) => (
    <Pressable
      key={option ? String(option.value) : 'none'}
      accessibilityRole={multiple ? 'checkbox' : 'radio'}
      accessibilityState={multiple ? { checked: selected } : { selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.option,
        selected && styles.optionChosen,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.flex}>
        <AppText variant="bodyStrong">
          {option ? option.label : noneLabel}
        </AppText>
        {option?.description ? (
          <AppText variant="small">{option.description}</AppText>
        ) : null}
      </View>
      {selected ? <Check size={20} color={colors.foreground} /> : null}
    </Pressable>
  );

  return (
    <View style={[styles.field, style]}>
      {label ? <AppText variant="label">{label}</AppText> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label || title || 'Choice'}: ${
          text || 'none chosen'
        }`}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => {
          setSearch('');
          onSearch?.('');
          setOpen(true);
        }}
        style={({ pressed }) => [
          styles.box,
          !!error && styles.boxError,
          disabled && styles.disabled,
          pressed && styles.pressed,
        ]}
      >
        <AppText
          variant="bodyStrong"
          color={text ? undefined : colors.placeholder}
          style={styles.flex}
          numberOfLines={2}
        >
          {text || placeholder}
        </AppText>
        <ChevronDown size={20} color={colors.mutedForeground} />
      </Pressable>
      {error ? (
        <AppText variant="small" color={colors.destructive}>
          {error}
        </AppText>
      ) : hint ? (
        <AppText variant="small">{hint}</AppText>
      ) : null}

      <Sheet
        visible={open}
        title={title || label || 'Choose'}
        onClose={() => setOpen(false)}
        footer={
          multiple ? (
            <Button title="Done" onPress={() => setOpen(false)} />
          ) : null
        }
      >
        {searchable || onSearch ? (
          <TextField
            placeholder="Search"
            value={search}
            onChangeText={typed => {
              setSearch(typed);
              onSearch?.(typed);
            }}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
          />
        ) : null}
        <View style={styles.list}>
          {allowNone && !multiple
            ? row(null, chosen.length === 0, () => pick(null))
            : null}
          {shown.map(option =>
            row(option, isChosen(option), () => pick(option)),
          )}
          {!shown.length ? (
            <AppText variant="small" style={styles.empty}>
              {searching
                ? 'Searching…'
                : search.trim()
                ? 'Nothing matches that search.'
                : emptyText}
            </AppText>
          ) : null}
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 9 },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 52,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.card,
  },
  boxError: { borderColor: colors.destructive },
  disabled: { opacity: 0.5 },
  pressed: { backgroundColor: colors.surface },
  flex: { flex: 1 },
  list: { gap: space.xxs },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 52,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.card,
  },
  optionChosen: {
    borderColor: colors.foreground,
    backgroundColor: colors.brandWash,
  },
  empty: { paddingVertical: space.md, textAlign: 'center' },
});

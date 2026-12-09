import React from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { colors, fonts, radius, space } from '../theme';
import AppText from './AppText';

export interface ChipOption<V> {
  value: V;
  label: string;
  accessibilityLabel?: string;
}

interface ChipGroupBase<V> {
  options: ReadonlyArray<ChipOption<V>>;
  scroll?: boolean;
  label?: string;
  title?: string;
  style?: StyleProp<ViewStyle>;
}

// One chip or none; onChange gets null only with allowNone.
type ChooseOne<V> = ChipGroupBase<V> & {
  multiple?: false;
  value?: V | null;
} & (
    | { allowNone?: false; onChange: (value: V) => void }
    | { allowNone: true; onChange: (value: V | null) => void }
  );

type ChooseMany<V> = ChipGroupBase<V> & {
  multiple: true;
  allowNone?: boolean;
  value?: V[] | null;
  onChange: (values: V[]) => void;
};

// The component has a signature for each shape, so a call is checked against one of them.
export type ChipGroupProps<V> = ChooseOne<V> | ChooseMany<V>;

/**
 * A row of choices where one (or none) is picked: filters, a photo's kind, a grade.
 * `scroll` lays them out on one line that scrolls sideways; otherwise they wrap.
 * With `allowNone`, tapping the picked chip clears it (onChange gets null). With `multiple`,
 * any number can be picked: `value` and onChange carry a list, in the options' order.
 * `title` shows a label above the chips; `label` only names the group for screen readers.
 */
export default function ChipGroup<V>(props: ChooseMany<V>): React.JSX.Element;
export default function ChipGroup<V>(props: ChooseOne<V>): React.JSX.Element;
export default function ChipGroup<V>(props: ChipGroupProps<V>) {
  const {
    options,
    value,
    scroll = false,
    multiple = false,
    label,
    title,
    style,
  } = props;
  const picked: V[] =
    props.multiple && Array.isArray(props.value) ? props.value : [];
  const chips = options.map(option => {
    const selected = multiple
      ? picked.includes(option.value)
      : option.value === value;
    return (
      <Pressable
        key={String(option.value)}
        accessibilityRole={multiple ? 'checkbox' : 'radio'}
        accessibilityState={multiple ? { checked: selected } : { selected }}
        accessibilityLabel={option.accessibilityLabel || option.label}
        onPress={() => {
          if (props.multiple) {
            props.onChange(
              options
                .map(o => o.value)
                .filter(v =>
                  v === option.value ? !selected : picked.includes(v),
                ),
            );
            return;
          }
          if (selected) {
            if (props.allowNone) {
              props.onChange(null);
            }
            return;
          }
          props.onChange(option.value);
        }}
        style={({ pressed }) => [
          styles.chip,
          selected && styles.selected,
          pressed && !selected && styles.pressed,
        ]}
      >
        <AppText
          variant="small"
          color={selected ? colors.primaryForeground : colors.foreground}
          style={selected ? styles.selectedText : null}
        >
          {option.label}
        </AppText>
      </Pressable>
    );
  });

  const group = (
    <View
      style={title ? null : style}
      accessibilityRole={multiple ? undefined : 'radiogroup'}
      accessibilityLabel={label || title}
    >
      {scroll ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.row}
        >
          {chips}
        </ScrollView>
      ) : (
        <View style={[styles.row, styles.wrap]}>{chips}</View>
      )}
    </View>
  );
  if (!title) {
    return group;
  }
  return (
    <View style={[styles.field, style]}>
      <AppText variant="label">{title}</AppText>
      {group}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 9 },
  row: { flexDirection: 'row', gap: space.xs },
  wrap: { flexWrap: 'wrap' },
  chip: {
    minHeight: 40,
    minWidth: 44,
    paddingHorizontal: space.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
  },
  pressed: { backgroundColor: colors.muted },
  selected: { backgroundColor: colors.primary, borderColor: colors.primary },
  selectedText: { fontFamily: fonts.bold },
});

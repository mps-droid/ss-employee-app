import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { colors, fonts, radius, space } from '../theme';
import AppText from './AppText';

/**
 * A row of choices where one (or none) is picked: filters, a photo's kind, a grade.
 * `scroll` lays them out on one line that scrolls sideways; otherwise they wrap.
 * With `allowNone`, tapping the picked chip clears it (onChange gets null). With `multiple`,
 * any number can be picked: `value` and onChange carry a list, in the options' order.
 * `title` shows a label above the chips; `label` only names the group for screen readers.
 */
export default function ChipGroup({
  options,
  value,
  onChange,
  scroll = false,
  allowNone = false,
  multiple = false,
  label,
  title,
  style,
}) {
  const picked = multiple && Array.isArray(value) ? value : [];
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
          if (multiple) {
            onChange(
              options
                .map(o => o.value)
                .filter(v =>
                  v === option.value ? !selected : picked.includes(v),
                ),
            );
            return;
          }
          if (selected) {
            if (allowNone) {
              onChange(null);
            }
            return;
          }
          onChange(option.value);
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

import React, { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import DateTimePickerModal from 'react-native-modal-datetime-picker';
import { CalendarDays, X } from './icons';
import { colors, radius, space } from '../theme';
import { formatDate, formatDateTime } from '../utils/date';
import AppText from './AppText';
import IconButton from './IconButton';

export interface DateFieldProps {
  label?: string;
  value?: Date | null;
  onChange?: (date: Date) => void;
  onClear?: () => void;
  minimumDate?: Date | null;
  maximumDate?: Date | null;
  mode?: 'date' | 'datetime';
  placeholder?: string;
  error?: string | null;
  style?: StyleProp<ViewStyle>;
}

/**
 * A labelled field that opens the date picker (or, with mode="datetime", the date and time
 * picker); the whole field is the tap target. Dates read MM/DD/YYYY; a date and time reads
 * in Eastern time, like every time the app shows. With `onClear`, a set date can be cleared.
 */
export default function DateField({
  label,
  value,
  onChange,
  onClear,
  minimumDate,
  maximumDate,
  mode = 'date',
  placeholder,
  error,
  style,
}: DateFieldProps) {
  const [open, setOpen] = useState(false);
  const text = mode === 'datetime' ? formatDateTime(value) : formatDate(value);

  return (
    <View style={[styles.field, style]}>
      {label ? <AppText variant="label">{label}</AppText> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label || 'Date'}: ${
          text || 'not set'
        }. Change date`}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.box,
          !!error && styles.boxError,
          pressed && styles.pressed,
        ]}
      >
        <AppText
          variant="bodyStrong"
          color={text ? undefined : colors.placeholder}
          style={styles.value}
        >
          {text ||
            placeholder ||
            (mode === 'datetime' ? 'Choose a time' : 'Choose a date')}
        </AppText>
        {onClear && value ? (
          <IconButton
            icon={X}
            label={`Clear ${label || 'date'}`}
            onPress={onClear}
          />
        ) : (
          <CalendarDays size={20} color={colors.mutedForeground} />
        )}
      </Pressable>
      {error ? (
        <AppText variant="small" color={colors.destructive}>
          {error}
        </AppText>
      ) : null}
      <DateTimePickerModal
        isVisible={open}
        mode={mode}
        date={value || new Date()}
        minimumDate={minimumDate ?? undefined}
        maximumDate={maximumDate ?? undefined}
        isDarkModeEnabled={false}
        onConfirm={date => {
          setOpen(false);
          onChange?.(date);
        }}
        onCancel={() => setOpen(false)}
      />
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
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.card,
  },
  boxError: { borderColor: colors.destructive },
  pressed: { backgroundColor: colors.surface },
  value: { flex: 1 },
});

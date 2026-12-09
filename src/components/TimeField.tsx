import React, { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import DateTimePickerModal from 'react-native-modal-datetime-picker';
import { Clock, X } from './icons';
import { colors, radius, space } from '../theme';
import { formatTime } from '../utils/date';
import AppText from './AppText';
import IconButton from './IconButton';

const pad = (n: number) => String(n).padStart(2, '0');

// A time of day ("HH:mm") as a Date today, for the picker; the time zone doesn't matter.
const asDate = (value?: string | null) => {
  const date = new Date();
  const match = /^(\d{1,2}):(\d{2})/.exec(value || '');
  date.setHours(match ? Number(match[1]) : 9, match ? Number(match[2]) : 0);
  date.setSeconds(0, 0);
  return date;
};

export interface TimeFieldProps {
  label?: string;
  value?: string | null;
  onChange?: (time: string) => void;
  onClear?: () => void;
  placeholder?: string;
  error?: string | null;
  style?: StyleProp<ViewStyle>;
}

/**
 * A labelled field that opens the time picker. `value` and `onChange` carry a time of day
 * as the server takes it ("14:30"); it reads "2:30 PM". With `onClear`, it can be cleared.
 */
export default function TimeField({
  label,
  value,
  onChange,
  onClear,
  placeholder = 'Choose a time',
  error,
  style,
}: TimeFieldProps) {
  const [open, setOpen] = useState(false);
  const text = value ? formatTime(value) : '';

  return (
    <View style={[styles.field, style]}>
      {label ? <AppText variant="label">{label}</AppText> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label || 'Time'}: ${
          text || 'not set'
        }. Change time`}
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
          {text || placeholder}
        </AppText>
        {onClear && value ? (
          <IconButton
            icon={X}
            label={`Clear ${label || 'time'}`}
            onPress={onClear}
          />
        ) : (
          <Clock size={20} color={colors.mutedForeground} />
        )}
      </Pressable>
      {error ? (
        <AppText variant="small" color={colors.destructive}>
          {error}
        </AppText>
      ) : null}
      <DateTimePickerModal
        isVisible={open}
        mode="time"
        date={asDate(value)}
        isDarkModeEnabled={false}
        onConfirm={date => {
          setOpen(false);
          onChange?.(`${pad(date.getHours())}:${pad(date.getMinutes())}`);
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

import React from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { colors, radius, space } from '../theme';
import AppText from './AppText';

export interface SegmentOption<V extends string | number> {
  value: V;
  label: string;
}

export interface SegmentedControlProps<V extends string | number> {
  options: ReadonlyArray<SegmentOption<V>>;
  value: V;
  onChange: (value: V) => void;
  style?: StyleProp<ViewStyle>;
}

export default function SegmentedControl<V extends string | number>({
  options,
  value,
  onChange,
  style,
}: SegmentedControlProps<V>) {
  return (
    <View accessibilityRole="tablist" style={[styles.track, style]}>
      {options.map(option => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => !selected && onChange(option.value)}
            style={[styles.segment, selected && styles.selected]}
          >
            <AppText
              variant="button"
              color={
                selected ? colors.primaryForeground : colors.mutedForeground
              }
            >
              {option.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    padding: 3,
    gap: 3,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
  },
  segment: {
    flex: 1,
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    paddingHorizontal: space.sm,
  },
  selected: { backgroundColor: colors.primary },
});

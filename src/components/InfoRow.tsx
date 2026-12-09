import React, { type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import type { LucideIcon } from './icons';
import { colors, space } from '../theme';
import AppText from './AppText';

export interface InfoRowProps {
  icon?: LucideIcon;
  label?: string;
  value?: ReactNode;
  right?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

// An icon, a small label and its value: one fact about a visit, client or request.
export default function InfoRow({
  icon: Icon,
  label,
  value,
  right,
  style,
}: InfoRowProps) {
  if (!value && !right) {
    return null;
  }
  return (
    <View style={[styles.row, style]}>
      {Icon ? (
        <Icon size={18} color={colors.mutedForeground} style={styles.icon} />
      ) : null}
      <View style={styles.text}>
        {label ? <AppText variant="caption">{label}</AppText> : null}
        {typeof value === 'string' || typeof value === 'number' ? (
          <AppText variant="bodyStrong">{value}</AppText>
        ) : (
          value
        )}
      </View>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  icon: { alignSelf: 'flex-start', marginTop: 2 },
  text: { flex: 1, gap: 2 },
});

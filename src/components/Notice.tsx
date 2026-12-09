import React, { type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { CircleAlert, Info, TriangleAlert, type LucideIcon } from './icons';
import { radius, space, tones, type Tone } from '../theme';
import AppText from './AppText';

const ICONS: Partial<Record<Tone, LucideIcon>> = {
  info: Info,
  warning: TriangleAlert,
  danger: CircleAlert,
};

export interface NoticeProps {
  tone?: Tone;
  icon?: LucideIcon;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** A tinted note in a form or on a page: what saving does, why something is locked. */
export default function Notice({
  tone = 'info',
  icon,
  children,
  style,
}: NoticeProps) {
  const colors = tones[tone] || tones.info;
  const Icon = icon || ICONS[tone] || Info;
  return (
    <View
      style={[styles.notice, { backgroundColor: colors.background }, style]}
    >
      <Icon size={18} color={colors.dot} />
      <AppText variant="small" color={colors.text} style={styles.text}>
        {children}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.xs,
    padding: space.sm,
    borderRadius: radius.lg,
  },
  text: { flex: 1 },
});

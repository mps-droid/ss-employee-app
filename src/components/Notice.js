import React from 'react';
import { StyleSheet, View } from 'react-native';
import { CircleAlert, Info, TriangleAlert } from './icons';
import { radius, space, tones } from '../theme';
import AppText from './AppText';

const ICONS = { info: Info, warning: TriangleAlert, danger: CircleAlert };

/** A tinted note in a form or on a page: what saving does, why something is locked. */
export default function Notice({ tone = 'info', icon, children, style }) {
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

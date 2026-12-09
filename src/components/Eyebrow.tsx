import React, { type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, space } from '../theme';
import AppText from './AppText';

// The website's eyebrow: a short green rule before an uppercase label.
export interface EyebrowProps {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

export default function Eyebrow({ children, style }: EyebrowProps) {
  return (
    <View style={[styles.row, style]}>
      <View style={styles.rule} />
      <AppText variant="eyebrow">{children}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  rule: { width: 32, height: 2, backgroundColor: colors.primary },
});

import React from 'react';
import {
  Text,
  type ColorValue,
  type TextProps,
  type TextStyle,
} from 'react-native';
import { colors, textVariants, type TextVariant } from '../theme';

// Variants whose default colour is the muted grey rather than the foreground.
const MUTED_VARIANTS = new Set<TextVariant>(['eyebrow', 'caption', 'small']);

export interface AppTextProps extends TextProps {
  variant?: TextVariant;
  color?: ColorValue;
  align?: TextStyle['textAlign'];
}

export default function AppText({
  variant = 'body',
  color,
  align,
  style,
  children,
  ...rest
}: AppTextProps) {
  const defaultColor = MUTED_VARIANTS.has(variant)
    ? colors.mutedForeground
    : colors.foreground;
  return (
    <Text
      style={[
        textVariants[variant] || textVariants.body,
        { color: color || defaultColor },
        align ? { textAlign: align } : null,
        style,
      ]}
      {...rest}
    >
      {children}
    </Text>
  );
}

import React, { type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X } from './icons';
import { colors, layout, radius, space } from '../theme';
import AppText from './AppText';
import IconButton from './IconButton';

export interface SheetProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  children?: ReactNode;
  footer?: ReactNode;
  scroll?: boolean;
}

/**
 * A panel that slides up from the bottom over a dimmed screen, for short tasks such as
 * editing a photo's caption or entering a number. Tapping outside or Back closes it.
 * `scroll={false}` keeps the body still, for something drawn with a finger.
 */
export default function Sheet({
  visible,
  title,
  onClose,
  children,
  footer,
  scroll = true,
}: SheetProps) {
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView behavior="padding" style={styles.fill}>
        <Pressable
          style={styles.backdrop}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close"
        />
        <View
          style={[styles.panel, { paddingBottom: insets.bottom + space.md }]}
        >
          <View style={styles.head}>
            <AppText
              variant="heading"
              accessibilityRole="header"
              style={styles.title}
            >
              {title}
            </AppText>
            <IconButton icon={X} label="Close" onPress={onClose} />
          </View>
          {scroll ? (
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.body}
            >
              {children}
            </ScrollView>
          ) : (
            <View style={styles.body}>{children}</View>
          )}
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.backdrop,
  },
  panel: {
    maxHeight: '88%',
    backgroundColor: colors.background,
    borderTopLeftRadius: radius.xxl,
    borderTopRightRadius: radius.xxl,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: layout.gutter,
    paddingRight: space.xs,
    paddingTop: space.xs,
  },
  title: { flex: 1 },
  body: {
    gap: space.lg,
    paddingHorizontal: layout.gutter,
    paddingVertical: space.md,
  },
  footer: { gap: space.xs, paddingHorizontal: layout.gutter },
});

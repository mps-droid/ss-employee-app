import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '../../api/client';
import { endpoints } from '../../api/endpoints';
import { replaceToken } from '../../api/session';
import { AppText, Button, Header, Screen, TextField } from '../../components';
import type { RootScreenProps } from '../../navigation/types';
import { space } from '../../theme';
import { errorMessage, notify } from '../../utils/feedback';
import { PASSWORD_HINT, passwordProblem } from '../../utils/validation';

type Errors = Partial<Record<'current' | 'next' | 'confirm', string>>;

type NewToken = { token: string; expires_at: string | null };

/**
 * Changing the password signs out every other phone. This one gets a new token in the
 * answer and keeps it, so it stays signed in.
 */
export default function ChangePasswordScreen({
  navigation,
}: RootScreenProps<'ChangePassword'>) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  const save = async () => {
    const found: Errors = {};
    if (!current) {
      found.current = 'Enter your current password.';
    }
    const problem = passwordProblem(next);
    if (problem) {
      found.next = problem;
    } else if (confirm !== next) {
      found.confirm = 'The new passwords do not match.';
    }
    setErrors(found);
    if (Object.keys(found).length || saving) {
      return;
    }
    setSaving(true);
    try {
      const { data } = await api.post<NewToken | null>(
        endpoints.changePassword,
        {
          old_password: current,
          new_password: next,
          confirm_password: confirm,
        },
      );
      await replaceToken(data || {});
      notify.success('Password changed', 'Other phones have been signed out.');
      navigation.goBack();
    } catch (e) {
      notify.error(
        errorMessage(e, 'Could not change your password. Try again.'),
      );
    } finally {
      setSaving(false);
    }
  };

  const clear = (key: keyof Errors) =>
    setErrors(e => ({ ...e, [key]: undefined }));

  return (
    <Screen
      keyboard
      header={<Header title="Change password" />}
      footer={
        <Button title="Update password" onPress={save} loading={saving} />
      }
    >
      <View style={styles.form}>
        <TextField
          label="Current password"
          value={current}
          onChangeText={value => {
            setCurrent(value);
            clear('current');
          }}
          error={errors.current}
          secure
          autoCapitalize="none"
          autoComplete="current-password"
          textContentType="password"
        />
        <TextField
          label="New password"
          value={next}
          onChangeText={value => {
            setNext(value);
            clear('next');
          }}
          error={errors.next}
          hint={PASSWORD_HINT}
          secure
          autoCapitalize="none"
          autoComplete="new-password"
          textContentType="newPassword"
        />
        <TextField
          label="Confirm new password"
          value={confirm}
          onChangeText={value => {
            setConfirm(value);
            clear('confirm');
          }}
          error={errors.confirm}
          secure
          autoCapitalize="none"
          textContentType="newPassword"
        />
        <AppText variant="small">
          Changing your password signs you out on every other phone.
        </AppText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.lg },
});

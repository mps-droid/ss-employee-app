import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { api } from '../../api/client';
import { endpoints } from '../../api/endpoints';
import {
  AppText,
  Button,
  Eyebrow,
  Header,
  Screen,
  TextField,
} from '../../components';
import type { RootScreenProps } from '../../navigation/types';
import { space } from '../../theme';
import { errorMessage, notify } from '../../utils/feedback';
import { PASSWORD_HINT, passwordProblem } from '../../utils/validation';

const TYPE = 'forgot_password';

const STEPS = {
  email: {
    eyebrow: 'Step 1 of 3',
    title: 'Get a reset code',
  },
  code: {
    eyebrow: 'Step 2 of 3',
    title: 'Enter the code',
  },
  password: {
    eyebrow: 'Step 3 of 3',
    title: 'Choose a new password',
  },
};

type Step = keyof typeof STEPS;

type Errors = Partial<
  Record<'email' | 'code' | 'password' | 'confirmPassword', string>
>;

/**
 * The server emails a 4-digit code that works for 5 minutes. Checking the code returns a
 * reset token, which goes with the new password; the token lasts 30 minutes.
 */
export default function ForgotPasswordScreen({
  navigation,
  route,
}: RootScreenProps<'ForgotPassword'>) {
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState(route.params?.email || '');
  const [code, setCode] = useState('');
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [loading, setLoading] = useState(false);

  const trimmedEmail = email.trim();

  const sendCode = async () => {
    if (!trimmedEmail) {
      setErrors({ email: 'Enter the email you log in with.' });
      return;
    }
    setErrors({});
    setLoading(true);
    try {
      await api.post(endpoints.sendCode, { email: trimmedEmail, type: TYPE });
      notify.success('Code sent', `Check ${trimmedEmail} for your code.`);
      setCode('');
      setStep('code');
    } catch (error) {
      notify.error(errorMessage(error, 'Could not send the code. Try again.'));
    } finally {
      setLoading(false);
    }
  };

  const verifyCode = async () => {
    if (!/^\d{4}$/.test(code.trim())) {
      setErrors({ code: 'Enter the 4-digit code from the email.' });
      return;
    }
    setErrors({});
    setLoading(true);
    try {
      const { data } = await api.post<{ token: string } | null>(
        endpoints.verifyCode,
        {
          email: trimmedEmail,
          otp: code.trim(),
          type: TYPE,
        },
      );
      if (!data?.token) {
        throw Object.assign(new Error('That code did not work. Try again.'), {
          isApiError: true,
        });
      }
      setToken(data.token);
      setStep('password');
    } catch (error) {
      notify.error(errorMessage(error, 'Could not check the code. Try again.'));
    } finally {
      setLoading(false);
    }
  };

  const resetPassword = async () => {
    const next: Errors = {};
    const problem = passwordProblem(password);
    if (problem) {
      next.password = problem;
    }
    if (!problem && confirmPassword !== password) {
      next.confirmPassword = 'The passwords do not match.';
    }
    setErrors(next);
    if (Object.keys(next).length) {
      return;
    }
    setLoading(true);
    try {
      await api.post(endpoints.forgotPassword, {
        email: trimmedEmail,
        password,
        confirm_password: confirmPassword,
        token,
      });
      notify.success('Password changed', 'Log in with your new password.');
      navigation.goBack();
    } catch (error) {
      notify.error(
        errorMessage(error, 'Could not reset the password. Try again.'),
      );
    } finally {
      setLoading(false);
    }
  };

  const footers = {
    email: <Button title="Send code" onPress={sendCode} loading={loading} />,
    code: (
      <>
        <Button title="Check code" onPress={verifyCode} loading={loading} />
        <Button
          title="Send a new code"
          variant="ghost"
          onPress={sendCode}
          disabled={loading}
        />
      </>
    ),
    password: (
      <Button
        title="Save new password"
        onPress={resetPassword}
        loading={loading}
      />
    ),
  };

  const intro = {
    email: 'We’ll email you a code to reset your password.',
    code: `Enter the 4-digit code we sent to ${trimmedEmail}. It works for 5 minutes.`,
    password: PASSWORD_HINT,
  };

  return (
    <Screen
      keyboard
      header={<Header title="Reset password" />}
      footer={footers[step]}
    >
      <View style={styles.intro}>
        <Eyebrow>{STEPS[step].eyebrow}</Eyebrow>
        <AppText variant="title">{STEPS[step].title}</AppText>
        <AppText variant="body">{intro[step]}</AppText>
      </View>

      <View style={styles.form}>
        {step === 'email' ? (
          <TextField
            label="Email"
            value={email}
            onChangeText={setEmail}
            error={errors.email}
            placeholder="name@company.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            returnKeyType="send"
            onSubmitEditing={sendCode}
          />
        ) : null}
        {step === 'code' ? (
          <TextField
            label="Code"
            value={code}
            onChangeText={value => setCode(value.replace(/\D/g, ''))}
            error={errors.code}
            placeholder="4-digit code"
            keyboardType="number-pad"
            maxLength={4}
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            returnKeyType="done"
            onSubmitEditing={verifyCode}
          />
        ) : null}
        {step === 'password' ? (
          <>
            <TextField
              label="New password"
              value={password}
              onChangeText={setPassword}
              error={errors.password}
              secure
              autoCapitalize="none"
              autoComplete="new-password"
              textContentType="newPassword"
            />
            <TextField
              label="Confirm new password"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              error={errors.confirmPassword}
              secure
              autoCapitalize="none"
              textContentType="newPassword"
            />
          </>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { gap: space.xs, marginBottom: space.xl },
  form: { gap: space.lg },
});

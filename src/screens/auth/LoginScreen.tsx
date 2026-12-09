import React, { useRef, useState } from 'react';
import { Image, StyleSheet, View, type TextInputInstance } from 'react-native';
import { CommonActions } from '@react-navigation/native';
import images from '../../assets/images';
import { signIn } from '../../api/account';
import { AppText, Button, Eyebrow, Screen, TextField } from '../../components';
import type { RootScreenProps } from '../../navigation/types';
import { space } from '../../theme';
import { errorMessage, notify } from '../../utils/feedback';

type Errors = Partial<Record<'email' | 'password', string>>;

// The server knows each employee's roles, so there is nothing to pick before signing in.
export default function LoginScreen({ navigation }: RootScreenProps<'Login'>) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [loading, setLoading] = useState(false);
  const passwordRef = useRef<TextInputInstance>(null);

  const validate = () => {
    const next: Errors = {};
    if (!email.trim()) {
      next.email = 'Enter your email.';
    }
    if (!password) {
      next.password = 'Enter your password.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleLogin = async () => {
    if (loading || !validate()) {
      return;
    }
    setLoading(true);
    try {
      await signIn({ email: email.trim(), password });
      navigation.dispatch(
        CommonActions.reset({ index: 0, routes: [{ name: 'Tabs' }] }),
      );
    } catch (error) {
      notify.error(errorMessage(error, 'Login failed. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen keyboard contentStyle={styles.content}>
      <Image
        source={images.logo}
        style={styles.logo}
        resizeMode="contain"
        accessibilityLabel="Social Sanitation"
      />

      <View style={styles.intro}>
        <Eyebrow>Employee app</Eyebrow>
        <AppText variant="display" accessibilityRole="header">
          Log in
        </AppText>
        <AppText variant="body">
          Use the work email and password the office set up for you.
        </AppText>
      </View>

      <View style={styles.form}>
        <TextField
          label="Email"
          value={email}
          onChangeText={value => {
            setEmail(value);
            setErrors(e => ({ ...e, email: undefined }));
          }}
          error={errors.email}
          placeholder="name@company.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          textContentType="username"
          returnKeyType="next"
          onSubmitEditing={() => passwordRef.current?.focus()}
          submitBehavior="submit"
        />
        <TextField
          ref={passwordRef}
          label="Password"
          value={password}
          onChangeText={value => {
            setPassword(value);
            setErrors(e => ({ ...e, password: undefined }));
          }}
          error={errors.password}
          placeholder="Your password"
          secure
          autoCapitalize="none"
          autoComplete="password"
          textContentType="password"
          returnKeyType="go"
          onSubmitEditing={handleLogin}
        />
      </View>

      <View style={styles.actions}>
        <Button title="Log in" onPress={handleLogin} loading={loading} />
        <Button
          title="Forgot password?"
          variant="ghost"
          onPress={() =>
            navigation.navigate('ForgotPassword', { email: email.trim() })
          }
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { justifyContent: 'center', gap: space.xl },
  logo: {
    width: 180,
    // iOS sets a local image's pixel height by default, which overrides aspectRatio.
    height: undefined,
    aspectRatio: 960 / 558,
    alignSelf: 'flex-start',
  },
  intro: { gap: space.xs },
  form: { gap: space.lg },
  actions: { gap: space.xs },
});

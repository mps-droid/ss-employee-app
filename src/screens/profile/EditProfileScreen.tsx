import React, { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import type { Asset } from 'react-native-image-picker';
import { Camera, Images, UserRound } from '../../components/icons';
import { api } from '../../api/client';
import { endpoints } from '../../api/endpoints';
import { updateSessionUser, type SessionUser } from '../../api/session';
import { Button, Header, Screen, TextField } from '../../components';
import { useUser } from '../../hooks/useSession';
import type { RootScreenProps } from '../../navigation/types';
import { colors, space } from '../../theme';
import { errorMessage, notify } from '../../utils/feedback';
import { choosePhotos, takePhoto, toUploadFile } from '../../utils/photos';

// Name, phone and photo. The email is the sign-in, so only the office changes it.
export default function EditProfileScreen({
  navigation,
}: RootScreenProps<'EditProfile'>) {
  const user = useUser();
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.mobile || '');
  const [photo, setPhoto] = useState<Asset | null>(null);
  const [errors, setErrors] = useState<{ name?: string }>({});
  const [saving, setSaving] = useState(false);

  const pick = async (from: 'camera' | 'library') => {
    try {
      const assets =
        from === 'camera' ? await takePhoto() : await choosePhotos();
      if (assets[0]) {
        setPhoto(assets[0]);
      }
    } catch (e) {
      // The picker's errors carry a sentence for the user.
      notify.error(
        (e as Error | null)?.message || 'Could not open the camera or photos.',
      );
    }
  };

  const save = async () => {
    const next: { name?: string } = {};
    if (!name.trim()) {
      next.name = 'Enter your name.';
    }
    setErrors(next);
    if (Object.keys(next).length || saving) {
      return;
    }
    setSaving(true);
    try {
      // The profile route takes a multipart form, with the photo under "images".
      const { data } = await api.upload<SessionUser | null>(endpoints.profile, {
        method: 'PATCH',
        fields: { name: name.trim(), mobile: phone.trim() },
        files: photo ? [toUploadFile(photo, 'profile')] : [],
      });
      if (data) {
        await updateSessionUser(data);
      }
      notify.success('Profile saved');
      navigation.goBack();
    } catch (e) {
      notify.error(errorMessage(e, 'Could not save your profile. Try again.'));
    } finally {
      setSaving(false);
    }
  };

  const shownPhoto = photo?.uri || user?.image_url;

  return (
    <Screen
      keyboard
      header={<Header title="Edit profile" />}
      footer={<Button title="Save changes" onPress={save} loading={saving} />}
    >
      <View style={styles.form}>
        <View style={styles.photoRow}>
          {shownPhoto ? (
            <Image
              source={{ uri: shownPhoto }}
              style={styles.avatar}
              accessibilityLabel="Your photo"
            />
          ) : (
            <View style={[styles.avatar, styles.avatarEmpty]}>
              <UserRound size={28} color={colors.mutedForeground} />
            </View>
          )}
          <View style={styles.photoButtons}>
            <Button
              title="Take photo"
              icon={Camera}
              variant="outline"
              size="sm"
              onPress={() => pick('camera')}
            />
            <Button
              title="Choose photo"
              icon={Images}
              variant="outline"
              size="sm"
              onPress={() => pick('library')}
            />
          </View>
        </View>
        <TextField
          label="Name"
          value={name}
          onChangeText={value => {
            setName(value);
            setErrors(e => ({ ...e, name: undefined }));
          }}
          error={errors.name}
          autoComplete="name"
          textContentType="name"
          autoCapitalize="words"
        />
        <TextField
          label="Email"
          value={user?.email || ''}
          editable={false}
          hint="Ask the office if your email needs to change."
        />
        <TextField
          label="Phone number"
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.lg },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  photoButtons: { flex: 1, gap: space.xs },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.muted,
  },
  avatarEmpty: { alignItems: 'center', justifyContent: 'center' },
});

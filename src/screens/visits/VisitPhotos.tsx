import React, { useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, View } from 'react-native';
import { Camera, Trash2 } from '../../components/icons';
import { api } from '../../api/client';
import { endpoints, type Id } from '../../api/endpoints';
import {
  AppText,
  Button,
  ChipGroup,
  ImageViewer,
  Section,
  Sheet,
  TextField,
} from '../../components';
import {
  PHOTO_KINDS,
  photoKindLabel,
  type PhotoKind,
} from '../../constants/statuses';
import { colors, radius } from '../../theme';
import type { VisitPhoto } from '../../types/visits';
import { confirm } from '../../utils/confirm';
import { formatDateTime } from '../../utils/date';
import { errorMessage, notify } from '../../utils/feedback';
import { pickPhotos, toUploadFile } from '../../utils/photos';

const MAX_PER_UPLOAD = 20;

interface VisitPhotosProps {
  visitId: Id;
  photos: VisitPhoto[];
  /** The signed-in employee, who may change their own photos. */
  userId?: Id | null;
  canAdd: boolean;
  canEditOwn: boolean;
  onChanged: () => Promise<void>;
}

/**
 * The visit's photos from its crew. Anyone on the crew adds photos; afterwards each person can
 * say what their own photo shows (before, after or an issue), add a caption, or remove it,
 * until the visit ends.
 */
export default function VisitPhotos({
  visitId,
  photos,
  userId,
  canAdd,
  canEditOwn,
  onChanged,
}: VisitPhotosProps) {
  const [uploading, setUploading] = useState(false);
  const [open, setOpen] = useState<VisitPhoto | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [kind, setKind] = useState<PhotoKind | null>(null);
  const [caption, setCaption] = useState('');
  const [saving, setSaving] = useState(false);

  const list = Array.isArray(photos) ? photos : [];

  const add = async () => {
    const assets = await pickPhotos({
      title: 'Add photos',
      limit: MAX_PER_UPLOAD,
    });
    const files = assets
      .slice(0, MAX_PER_UPLOAD)
      .map((asset, index) => toUploadFile(asset, `visit_${visitId}_${index}`))
      .filter(Boolean);
    if (!files.length) {
      return;
    }
    setUploading(true);
    try {
      await api.upload(endpoints.visitPhotos(visitId), { files });
      notify.success(files.length > 1 ? 'Photos added' : 'Photo added');
      await onChanged();
    } catch (e) {
      Alert.alert('Couldn’t add the photos', errorMessage(e));
    } finally {
      setUploading(false);
    }
  };

  const mine = (photo: VisitPhoto) =>
    canEditOwn && String(photo?.uploaded_by?.id) === String(userId);

  const openPhoto = (photo: VisitPhoto) => {
    if (!mine(photo)) {
      setViewing(photo.url);
      return;
    }
    setKind(photo.kind || null);
    setCaption(photo.caption || '');
    setOpen(photo);
  };

  const save = async () => {
    if (!open) {
      return;
    }
    setSaving(true);
    try {
      await api.patch(endpoints.visitPhoto(open.id), {
        kind: kind || null,
        caption: caption.trim() || null,
      });
      notify.success('Photo saved');
      setOpen(null);
      await onChanged();
    } catch (e) {
      Alert.alert('Couldn’t save the photo', errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!open) {
      return;
    }
    const go = await confirm({
      title: 'Remove this photo?',
      message: 'It is taken off the visit for everyone.',
      action: 'Remove',
      destructive: true,
    });
    if (!go) {
      return;
    }
    setSaving(true);
    try {
      await api.delete(endpoints.visitPhoto(open.id));
      notify.success('Photo removed');
      setOpen(null);
      await onChanged();
    } catch (e) {
      Alert.alert('Couldn’t remove the photo', errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Section label={`Photos${list.length ? ` (${list.length})` : ''}`}>
      {list.length ? (
        <View style={styles.grid}>
          {list.map((photo, index) => {
            const tag = photoKindLabel(photo.kind);
            return (
              <View key={String(photo.id ?? index)} style={styles.cell}>
                <Pressable
                  accessibilityRole="imagebutton"
                  accessibilityLabel={`Photo ${index + 1}${
                    tag ? `, ${tag}` : ''
                  }${photo.caption ? `, ${photo.caption}` : ''}`}
                  onPress={() => openPhoto(photo)}
                  style={styles.tile}
                >
                  <Image source={{ uri: photo.url }} style={styles.image} />
                  {tag ? (
                    <View style={styles.tag}>
                      <AppText variant="eyebrow" color={colors.white}>
                        {tag}
                      </AppText>
                    </View>
                  ) : null}
                </Pressable>
                {photo.caption ? (
                  <AppText variant="caption" numberOfLines={2}>
                    {photo.caption}
                  </AppText>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : (
        <AppText variant="small">No photos yet.</AppText>
      )}
      {canAdd ? (
        <Button
          title="Add photos"
          icon={Camera}
          variant="outline"
          onPress={add}
          loading={uploading}
        />
      ) : null}

      <ImageViewer uri={viewing} onClose={() => setViewing(null)} />

      <Sheet
        visible={!!open}
        title="Your photo"
        onClose={() => setOpen(null)}
        footer={
          <>
            <Button title="Save" onPress={save} loading={saving} />
            <Button
              title="Remove photo"
              icon={Trash2}
              variant="danger"
              onPress={remove}
              disabled={saving}
            />
          </>
        }
      >
        {open ? (
          <>
            <Image
              source={{ uri: open.url }}
              style={styles.preview}
              resizeMode="contain"
              accessibilityLabel="Your photo"
            />
            <AppText variant="small">
              Added {formatDateTime(open.created_at)}
            </AppText>
            <View style={styles.field}>
              <AppText variant="label">What it shows</AppText>
              <ChipGroup
                label="What the photo shows"
                options={PHOTO_KINDS}
                value={kind}
                onChange={setKind}
                allowNone
              />
            </View>
            <TextField
              label="Caption"
              value={caption}
              onChangeText={setCaption}
              placeholder="Optional"
              maxLength={500}
              multiline
            />
          </>
        ) : null}
      </Sheet>
    </Section>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 },
  cell: { width: '33.333%', padding: 4, gap: 4 },
  tile: {
    aspectRatio: 1,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.muted,
    borderWidth: 1,
    borderColor: colors.border,
  },
  image: { width: '100%', height: '100%' },
  tag: {
    position: 'absolute',
    left: 4,
    bottom: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.sm,
    backgroundColor: colors.overlay,
  },
  preview: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: radius.lg,
    backgroundColor: colors.muted,
  },
  field: { gap: 9 },
});

import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  View,
} from 'react-native';
import {
  Camera,
  ClipboardCheck,
  NotebookPen,
  Send,
  Square,
  SquareCheckBig,
  Trash2,
} from '../../components/icons';
import { api, type ApiResult } from '../../api/client';
import { endpoints } from '../../api/endpoints';
import {
  AppText,
  Button,
  Card,
  ChipGroup,
  EmptyState,
  Header,
  ImageViewer,
  Loader,
  Screen,
  Section,
  Sheet,
  StatusPill,
  TextField,
} from '../../components';
import useLoad from '../../hooks/useLoad';
import type { RootScreenProps } from '../../navigation/types';
import { colors, radius, space } from '../../theme';
import type {
  Checklist,
  ChecklistImage,
  ChecklistItem,
  ChecklistSection,
  TaskFrequency,
} from '../../types/visits';
import { confirm } from '../../utils/confirm';
import { formatClock, formatDateTime } from '../../utils/date';
import { errorMessage, notify } from '../../utils/feedback';
import { pickPhotos, toUploadFile } from '../../utils/photos';

const GRADES = Array.from({ length: 11 }, (_, grade) => ({
  value: grade,
  label: String(grade),
  accessibilityLabel: `Grade ${grade} of 10`,
}));

const FREQUENCY: Record<TaskFrequency, string> = {
  daily: 'Daily',
  weekly: 'Weekly',
  monthly: 'Monthly',
};

interface ThumbsProps {
  images?: ChecklistImage[];
  onOpen: (url: string) => void;
  /** Left out (or null) when the photos can't be removed. */
  onRemove?: ((image: ChecklistImage) => void) | null;
}

function Thumbs({ images, onOpen, onRemove }: ThumbsProps) {
  if (!images?.length) {
    return null;
  }
  return (
    <View style={styles.thumbs}>
      {images.map((image, index) => (
        <View key={String(image.id)} style={styles.thumbCell}>
          <Pressable
            accessibilityRole="imagebutton"
            accessibilityLabel={`Open photo ${index + 1}`}
            onPress={() => onOpen(image.url)}
          >
            <Image source={{ uri: image.url }} style={styles.thumb} />
          </Pressable>
          {onRemove ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Remove photo ${index + 1}`}
              onPress={() => onRemove(image)}
              hitSlop={8}
              style={styles.thumbRemove}
            >
              <Trash2 size={13} color={colors.white} />
            </Pressable>
          ) : null}
        </View>
      ))}
    </View>
  );
}

/**
 * The visit's scope-of-work checklist. The supervisor ticks tasks and grades each section 0 to
 * 10; the visit can't end until every section has a grade. A QA technician keeps their own copy:
 * ticks, a note and photos per task, notes and photos on the whole visit, then submits it as
 * their report, which then no longer changes. Every change but a photo's answers with the whole
 * checklist; after a photo is added or removed, the checklist is read again.
 */
export default function ChecklistScreen({
  route,
}: RootScreenProps<'Checklist'>) {
  const { visitId, title } = route.params;
  const [busy, setBusy] = useState<string | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [itemOpen, setItemOpen] = useState<number | null>(null);
  const [itemNote, setItemNote] = useState('');
  const [notes, setNotes] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await api.get<Checklist>(
      endpoints.visitChecklist(visitId),
    );
    return data;
  }, [visitId]);
  const { data, setData, loading, refreshing, error, refresh, retry, reload } =
    useLoad(load, { fallback: 'Could not open the checklist.' });

  const checklist = data;
  const qa = checklist?.kind === 'qa' ? checklist : null;
  const isQa = !!qa;
  const locked = !!qa?.submitted_at;
  const reportNotes = notes ?? qa?.notes ?? '';

  // Runs one change. An answer with the whole checklist replaces the one on screen.
  const change = async (
    key: string,
    request: () => Promise<ApiResult<Checklist> | void>,
    failure: string,
  ) => {
    setBusy(key);
    try {
      const answer = await request();
      if (answer?.data) {
        setData(answer.data);
      }
      return true;
    } catch (e) {
      Alert.alert(failure, errorMessage(e));
      return false;
    } finally {
      setBusy(null);
    }
  };

  const toggle = (item: ChecklistItem) =>
    change(
      `item-${item.id}`,
      () =>
        api.patch<Checklist>(endpoints.checklistItem(item.id), {
          done: !item.done,
        }),
      'Couldn’t update the task',
    );

  const grade = (section: ChecklistSection, value: number | null) =>
    change(
      `section-${section.id}`,
      () =>
        api.patch<Checklist>(endpoints.checklistSection(section.id), {
          grade: value,
        }),
      'Couldn’t save the grade',
    );

  // Adding photos answers with the new photos alone, so the checklist is read again.
  const addImages = async (url: string, key: string) => {
    const assets = await pickPhotos({ title: 'Add photos', limit: 10 });
    const files = assets
      .map((asset, index) => toUploadFile(asset, `checklist_${index}`))
      .filter(Boolean);
    if (!files.length) {
      return;
    }
    change(
      key,
      async () => {
        await api.upload(url, { files });
        await reload();
      },
      'Couldn’t add the photos',
    );
  };

  const removeImage = async (image: ChecklistImage) => {
    const go = await confirm({
      title: 'Remove this photo?',
      action: 'Remove',
      destructive: true,
    });
    if (go) {
      change(
        `image-${image.id}`,
        async () => {
          await api.delete(endpoints.checklistImage(image.id));
          await reload();
        },
        'Couldn’t remove the photo',
      );
    }
  };

  const saveNotes = async () => {
    if (!qa) {
      return;
    }
    const saved = await change(
      'notes',
      () =>
        api.patch<Checklist>(endpoints.checklist(qa.id), {
          notes: reportNotes.trim() || null,
        }),
      'Couldn’t save the notes',
    );
    if (saved) {
      setNotes(null);
      notify.success('Notes saved');
    }
  };

  const openItem = (item: ChecklistItem) => {
    setItemNote(item.note || '');
    setItemOpen(item.id);
  };

  const saveItemNote = async () => {
    if (!itemOpen) {
      return;
    }
    const saved = await change(
      `note-${itemOpen}`,
      () =>
        api.patch<Checklist>(endpoints.checklistItem(itemOpen), {
          note: itemNote.trim() || null,
        }),
      'Couldn’t save the note',
    );
    if (saved) {
      notify.success('Note saved');
    }
  };

  const submit = async () => {
    if (!qa) {
      return;
    }
    const go = await confirm({
      title: 'Submit your report?',
      message:
        'The office gets it now. After that, the report can’t be changed.',
      action: 'Submit',
    });
    if (!go) {
      return;
    }
    if (notes !== null && notes !== (qa.notes ?? '')) {
      const saved = await change(
        'notes',
        () =>
          api.patch<Checklist>(endpoints.checklist(qa.id), {
            notes: reportNotes.trim() || null,
          }),
        'Couldn’t save the notes',
      );
      if (!saved) {
        return;
      }
      setNotes(null);
    }
    const sent = await change(
      'submit',
      () => api.post<Checklist>(endpoints.checklistSubmit(qa.id), {}),
      'Couldn’t submit the report',
    );
    if (sent) {
      notify.success('Report submitted');
    }
  };

  // The task whose note and photos are open, as the latest checklist has it.
  const openTask = itemOpen
    ? checklist?.sections
        ?.flatMap(section => section.items || [])
        .find(item => item.id === itemOpen)
    : null;

  let body;
  if (loading) {
    body = <Loader fill label="Opening the checklist…" />;
  } else if (error || !checklist) {
    body = (
      <EmptyState
        icon={ClipboardCheck}
        title="Couldn’t open the checklist"
        message={error || 'There is no checklist for this visit.'}
        actionLabel="Try again"
        onAction={retry}
      />
    );
  } else {
    const graded =
      checklist.kind === 'supervisor' ? checklist.sections_graded ?? 0 : 0;
    const total = checklist.sections_total ?? checklist.sections?.length ?? 0;
    body = (
      <View style={styles.stack}>
        <Card style={styles.card}>
          <AppText variant="caption">Scope of work</AppText>
          <AppText variant="subtitle">
            {checklist.scope_of_work?.title || title || 'Checklist'}
          </AppText>
          {checklist.kind === 'qa' ? (
            locked ? (
              <StatusPill
                label={`Submitted ${formatDateTime(checklist.submitted_at)}`}
                tone="success"
              />
            ) : (
              <AppText variant="small">
                Your own copy. The supervisor keeps theirs.
              </AppText>
            )
          ) : (
            <>
              <AppText variant="small">
                {graded} of {total} sections graded
              </AppText>
              {checklist.overall_percent !== null &&
              checklist.overall_percent !== undefined ? (
                <StatusPill
                  label={`Overall ${checklist.overall_percent}%`}
                  tone="success"
                />
              ) : null}
            </>
          )}
        </Card>

        {(checklist.sections || []).map(section => (
          <Section
            key={String(section.id)}
            label={section.title || 'Section'}
            right={
              <AppText variant="caption">
                {section.tasks_done}/{section.tasks} done
              </AppText>
            }
          >
            <Card padded={false}>
              {(section.items || []).map((item, index) => {
                const working =
                  busy === `item-${item.id}` || busy === `note-${item.id}`;
                const frequencies = (item.frequencies || [])
                  .map(f => FREQUENCY[f] || f)
                  .join(', ');
                return (
                  <View
                    key={String(item.id)}
                    style={[styles.item, index ? styles.divided : null]}
                  >
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityState={{
                        checked: !!item.done,
                        disabled: locked,
                      }}
                      accessibilityLabel={item.description}
                      disabled={locked || !!busy}
                      onPress={() => toggle(item)}
                      style={({ pressed }) => [
                        styles.tick,
                        pressed && styles.pressed,
                      ]}
                    >
                      {working ? (
                        <ActivityIndicator color={colors.foreground} />
                      ) : item.done ? (
                        <SquareCheckBig size={24} color={colors.success} />
                      ) : (
                        <Square size={24} color={colors.mutedForeground} />
                      )}
                      <View style={styles.itemText}>
                        <AppText variant="body">{item.description}</AppText>
                        {frequencies ? (
                          <AppText variant="caption">{frequencies}</AppText>
                        ) : null}
                        {item.done && item.done_by?.name ? (
                          <AppText variant="caption">
                            Done by {item.done_by.name}
                            {item.done_at
                              ? ` at ${formatClock(item.done_at)}`
                              : ''}
                          </AppText>
                        ) : null}
                        {isQa && item.note ? (
                          <AppText variant="small" color={colors.foreground}>
                            Note: {item.note}
                          </AppText>
                        ) : null}
                      </View>
                    </Pressable>
                    {isQa ? (
                      <View style={styles.itemExtras}>
                        <Thumbs images={item.images} onOpen={setViewing} />
                        {!locked ? (
                          <Button
                            title={
                              item.note || item.images?.length
                                ? 'Edit note and photos'
                                : 'Add note or photos'
                            }
                            icon={NotebookPen}
                            variant="ghost"
                            size="sm"
                            fullWidth={false}
                            onPress={() => openItem(item)}
                          />
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </Card>
            {!isQa ? (
              <View style={styles.grade}>
                <AppText variant="label">
                  Grade{section.grade !== null ? `: ${section.grade}/10` : ''}
                </AppText>
                <ChipGroup
                  label={`Grade for ${section.title}`}
                  options={GRADES}
                  value={section.grade}
                  onChange={value =>
                    busy ? null : grade(section, value ?? null)
                  }
                  allowNone
                />
              </View>
            ) : null}
          </Section>
        ))}

        {checklist.kind === 'qa' ? (
          <Section label="Notes on the visit">
            <TextField
              value={reportNotes}
              onChangeText={setNotes}
              editable={!locked}
              multiline
              maxLength={5000}
              placeholder={locked ? 'No notes' : 'What you saw on this visit'}
              accessibilityLabel="Notes on the visit"
            />
            {!locked && notes !== null && notes !== (checklist.notes ?? '') ? (
              <Button
                title="Save notes"
                variant="outline"
                onPress={saveNotes}
                loading={busy === 'notes'}
              />
            ) : null}
            <AppText variant="label">Photos of the visit</AppText>
            <Thumbs
              images={checklist.images}
              onOpen={setViewing}
              onRemove={locked ? null : removeImage}
            />
            {!checklist.images?.length ? (
              <AppText variant="small">No photos yet.</AppText>
            ) : null}
            {!locked ? (
              <Button
                title="Add photos"
                icon={Camera}
                variant="outline"
                onPress={() =>
                  addImages(endpoints.checklistImages(checklist.id), 'images')
                }
                loading={busy === 'images'}
              />
            ) : null}
          </Section>
        ) : null}

        {isQa && !locked ? (
          <Button
            title="Submit report"
            icon={Send}
            onPress={submit}
            loading={busy === 'submit'}
            disabled={!!busy && busy !== 'submit'}
          />
        ) : null}
      </View>
    );
  }

  return (
    <Screen
      scroll
      header={<Header title={isQa ? 'QA report' : 'Checklist'} />}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={refresh}
          tintColor={colors.foreground}
          colors={[colors.foreground]}
        />
      }
    >
      {body}
      <ImageViewer uri={viewing} onClose={() => setViewing(null)} />
      <Sheet
        visible={!!openTask}
        title="Note and photos"
        onClose={() => setItemOpen(null)}
        footer={
          <Button
            title="Save note"
            onPress={saveItemNote}
            loading={busy === `note-${itemOpen}`}
          />
        }
      >
        {openTask ? (
          <>
            <AppText variant="bodyStrong">{openTask.description}</AppText>
            <TextField
              label="Note"
              value={itemNote}
              onChangeText={setItemNote}
              multiline
              maxLength={2000}
              placeholder="What you found on this task"
            />
            <AppText variant="label">Photos</AppText>
            <Thumbs
              images={openTask.images}
              onOpen={() => {}}
              onRemove={removeImage}
            />
            <Button
              title="Add photos"
              icon={Camera}
              variant="outline"
              onPress={() =>
                addImages(
                  endpoints.checklistItemImages(openTask.id),
                  `item-images-${openTask.id}`,
                )
              }
              loading={busy === `item-images-${openTask.id}`}
            />
          </>
        ) : null}
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.xl },
  card: { gap: space.xs },
  item: { gap: space.xs, paddingVertical: space.xs },
  divided: { borderTopWidth: 1, borderTopColor: colors.border },
  tick: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.xs,
    minHeight: 48,
  },
  pressed: { backgroundColor: colors.surface },
  itemText: { flex: 1, gap: 2 },
  itemExtras: { paddingLeft: 52, paddingRight: space.md, gap: space.xs },
  grade: { gap: space.xs },
  thumbs: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  thumbCell: { width: 72, height: 72 },
  thumb: {
    width: 72,
    height: 72,
    borderRadius: radius.lg,
    backgroundColor: colors.muted,
  },
  thumbRemove: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.foreground,
    borderWidth: 2,
    borderColor: colors.background,
  },
});

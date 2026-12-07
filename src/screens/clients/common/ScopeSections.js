import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  Pencil,
  Plus,
} from '../../../components/icons';
import {
  AppText,
  Button,
  ChipGroup,
  IconButton,
  Sheet,
  StatusPill,
  TextField,
} from '../../../components';
import { colors, radius, space } from '../../../theme';

const PRIORITY = [
  { value: false, label: 'Normal' },
  { value: true, label: 'High priority' },
];
const HOW_OFTEN = [
  { value: 'is_daily', label: 'Daily' },
  { value: 'is_weekly', label: 'Weekly' },
  { value: 'is_monthly', label: 'Monthly' },
];

const howOften = item =>
  HOW_OFTEN.filter(({ value }) => item[value]).map(({ value }) => value);
const howOftenText = item =>
  HOW_OFTEN.filter(({ value }) => item[value])
    .map(({ label }) => label)
    .join(', ');

/** Sections and tasks in their order on the page (the server doesn't always sort them). */
export const byOrder = (a, b) =>
  (Number(a.order) || 0) - (Number(b.order) || 0) ||
  (Number(a.id) || 0) - (Number(b.id) || 0);

function Move({ onUp, onDown, label, disabled }) {
  return (
    <View style={styles.move}>
      <IconButton
        icon={ArrowUp}
        label={`Move ${label} up`}
        onPress={onUp}
        disabled={disabled || !onUp}
      />
      <IconButton
        icon={ArrowDown}
        label={`Move ${label} down`}
        onPress={onDown}
        disabled={disabled || !onDown}
      />
    </View>
  );
}

/**
 * The sections of tasks in a scope of work (or an estimate's copy of one). A section opens to
 * show its tasks; a section can be renamed or marked high priority, and a task changed or
 * added. With `onMoveSection` and `onMoveTask`, they can be moved too. Each save goes through
 * the parent, which resolves to true when it worked. Sections added later open by themselves.
 *
 * onSaveSection({ id, title, is_red }): id is null for a new section.
 * onSaveTask({ id, sectionId, description, is_daily, is_weekly, is_monthly }).
 * onMoveSection(sections in their new order); onMoveTask(section, its tasks in their new order).
 */
export default function ScopeSections({
  sections,
  onSaveSection,
  onSaveTask,
  onMoveSection,
  onMoveTask,
  busy = false,
  emptyText = 'There are no sections yet.',
}) {
  const sorted = useMemo(
    () => (sections || []).slice().sort(byOrder),
    [sections],
  );
  const [open, setOpen] = useState({});
  const [sectionSheet, setSectionSheet] = useState(null);
  const [taskSheet, setTaskSheet] = useState(null);
  const [problem, setProblem] = useState('');
  const seen = useRef(null);

  // Open the sections that appear after the first load: the ones just added.
  useEffect(() => {
    const now = sorted.map(section => section.id);
    if (seen.current) {
      const fresh = now.filter(id => !seen.current.has(id));
      if (fresh.length) {
        setOpen(current => ({
          ...current,
          ...Object.fromEntries(fresh.map(id => [id, true])),
        }));
      }
    }
    seen.current = new Set(now);
  }, [sorted]);

  const saveSection = async () => {
    const title = sectionSheet.title.trim();
    if (!title) {
      setProblem('Name the section.');
      return;
    }
    const ok = await onSaveSection({
      id: sectionSheet.id,
      title,
      is_red: sectionSheet.is_red,
    });
    if (ok) {
      setSectionSheet(null);
    }
  };

  const saveTask = async () => {
    const description = taskSheet.description.trim();
    if (!description) {
      setProblem('Describe the task.');
      return;
    }
    const ok = await onSaveTask({
      id: taskSheet.id,
      sectionId: taskSheet.sectionId,
      description,
      is_daily: taskSheet.often.includes('is_daily'),
      is_weekly: taskSheet.often.includes('is_weekly'),
      is_monthly: taskSheet.often.includes('is_monthly'),
    });
    if (ok) {
      setTaskSheet(null);
    }
  };

  const moved = (list, index, by) => {
    const next = list.slice();
    const [entry] = next.splice(index, 1);
    next.splice(index + by, 0, entry);
    return next;
  };

  return (
    <View style={styles.list}>
      <Button
        title="Add a new section"
        icon={Plus}
        variant="outline"
        disabled={busy}
        onPress={() => {
          setProblem('');
          setSectionSheet({ id: null, title: '', is_red: false });
        }}
      />
      {!sorted.length ? <AppText variant="small">{emptyText}</AppText> : null}
      {sorted.map((section, index) => {
        const items = (section.items || []).slice().sort(byOrder);
        const expanded = !!open[section.id];
        return (
          <View
            key={section.id}
            style={[styles.section, section.is_red && styles.priority]}
          >
            <View style={styles.head}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded }}
                accessibilityLabel={`${section.title}, ${items.length} tasks`}
                onPress={() =>
                  setOpen(current => ({ ...current, [section.id]: !expanded }))
                }
                style={styles.title}
              >
                {expanded ? (
                  <ChevronDown size={18} color={colors.foreground} />
                ) : (
                  <ChevronRight size={18} color={colors.foreground} />
                )}
                <View style={styles.flex}>
                  <AppText variant="bodyStrong">{section.title}</AppText>
                  <AppText variant="small">
                    {items.length} task{items.length === 1 ? '' : 's'}
                  </AppText>
                </View>
              </Pressable>
              {section.is_red ? (
                <StatusPill label="Priority" tone="danger" />
              ) : null}
              <IconButton
                icon={Pencil}
                label={`Rename ${section.title}`}
                disabled={busy}
                onPress={() => {
                  setProblem('');
                  setSectionSheet({
                    id: section.id,
                    title: section.title,
                    is_red: !!section.is_red,
                  });
                }}
              />
            </View>
            {onMoveSection ? (
              <Move
                label={section.title}
                disabled={busy}
                onUp={
                  index > 0
                    ? () => onMoveSection(moved(sorted, index, -1))
                    : null
                }
                onDown={
                  index < sorted.length - 1
                    ? () => onMoveSection(moved(sorted, index, 1))
                    : null
                }
              />
            ) : null}
            {expanded ? (
              <View style={styles.tasks}>
                {items.map((item, itemIndex) => (
                  <View key={item.id} style={styles.task}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Change the task: ${item.description}`}
                      disabled={busy}
                      onPress={() => {
                        setProblem('');
                        setTaskSheet({
                          id: item.id,
                          sectionId: section.id,
                          description: item.description || '',
                          often: howOften(item),
                        });
                      }}
                      style={styles.flex}
                    >
                      <AppText>{item.description}</AppText>
                      <AppText variant="small">
                        {howOftenText(item) || 'No frequency set'}
                      </AppText>
                    </Pressable>
                    {onMoveTask ? (
                      <Move
                        label="this task"
                        disabled={busy}
                        onUp={
                          itemIndex > 0
                            ? () =>
                                onMoveTask(section, moved(items, itemIndex, -1))
                            : null
                        }
                        onDown={
                          itemIndex < items.length - 1
                            ? () =>
                                onMoveTask(section, moved(items, itemIndex, 1))
                            : null
                        }
                      />
                    ) : null}
                  </View>
                ))}
                {!items.length ? (
                  <AppText variant="small">No tasks in this section.</AppText>
                ) : null}
                <Button
                  title="Add a task"
                  icon={Plus}
                  variant="ghost"
                  disabled={busy}
                  onPress={() => {
                    setProblem('');
                    setTaskSheet({
                      id: null,
                      sectionId: section.id,
                      description: '',
                      often: [],
                    });
                  }}
                />
              </View>
            ) : null}
          </View>
        );
      })}

      <Sheet
        visible={!!sectionSheet}
        title={sectionSheet?.id ? 'Section' : 'New section'}
        onClose={() => setSectionSheet(null)}
        footer={
          <Button
            title={sectionSheet?.id ? 'Save section' : 'Add section'}
            onPress={saveSection}
            loading={busy}
          />
        }
      >
        {sectionSheet ? (
          <>
            <TextField
              label="Section name"
              value={sectionSheet.title}
              onChangeText={title => {
                setProblem('');
                setSectionSheet(current => ({ ...current, title }));
              }}
              placeholder="Such as RESTROOMS"
              error={problem}
            />
            <ChipGroup
              title="Priority"
              options={PRIORITY}
              value={sectionSheet.is_red}
              onChange={isRed =>
                setSectionSheet(current => ({ ...current, is_red: !!isRed }))
              }
            />
          </>
        ) : null}
      </Sheet>

      <Sheet
        visible={!!taskSheet}
        title={taskSheet?.id ? 'Task' : 'New task'}
        onClose={() => setTaskSheet(null)}
        footer={
          <Button
            title={taskSheet?.id ? 'Save task' : 'Add task'}
            onPress={saveTask}
            loading={busy}
          />
        }
      >
        {taskSheet ? (
          <>
            <TextField
              label="Task"
              value={taskSheet.description}
              onChangeText={description => {
                setProblem('');
                setTaskSheet(current => ({ ...current, description }));
              }}
              placeholder="Describe the task"
              multiline
              error={problem}
            />
            <ChipGroup
              title="How often"
              options={HOW_OFTEN}
              value={taskSheet.often}
              onChange={often =>
                setTaskSheet(current => ({ ...current, often }))
              }
              multiple
            />
          </>
        ) : null}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.sm },
  flex: { flex: 1, gap: 2 },
  section: {
    gap: space.xs,
    padding: space.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
  },
  priority: {
    borderColor: colors.dangerBorder,
    backgroundColor: colors.dangerWash,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  title: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
  },
  move: { flexDirection: 'row', justifyContent: 'flex-end' },
  tasks: { gap: space.xs, paddingTop: space.xs },
  task: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingVertical: space.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
});

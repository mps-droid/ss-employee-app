import React, { useCallback, useState } from 'react';
import { Linking, RefreshControl, StyleSheet, View } from 'react-native';
import {
  Calculator,
  FilePenLine,
  FileText,
  ListChecks,
  SquarePen,
} from '../../../components/icons';
import {
  SENDING_TIMEOUT_MS,
  api,
  readItems,
  type ApiResult,
} from '../../../api/client';
import { endpoints, type Id } from '../../../api/endpoints';
import {
  AppText,
  Button,
  Card,
  EmptyState,
  Header,
  InfoRow,
  Loader,
  PickerField,
  Screen,
  Section,
} from '../../../components';
import useLoad from '../../../hooks/useLoad';
import type { RootScreenProps } from '../../../navigation/types';
import { colors, space } from '../../../theme';
import type {
  ClientAccount,
  MasterSection,
  Scope,
  ScopeItem,
  ScopePdf,
  ScopeSection,
  Sheet,
} from '../../../types/clients';
import { errorMessage, notify } from '../../../utils/feedback';
import AreasChart from '../common/AreasChart';
import ScopeSections from '../common/ScopeSections';
import ShareControl from '../common/ShareControl';

/** A section as the sections list saves it: id is null for a new one. */
interface SectionSave {
  id?: Id | null;
  title: string;
  is_red: boolean;
}

/** A task as the sections list saves it, in its section; id is null for a new one. */
interface TaskSave {
  id?: Id | null;
  sectionId: Id;
  description: string;
  is_daily: boolean;
  is_weekly: boolean;
  is_monthly: boolean;
}

/**
 * A scope of work: its visit details, and the sections of tasks the crew works through. The
 * sections and tasks are edited here: add one from the master list or a new one, rename it,
 * mark it high priority, move it, and add or change its tasks. Params: scopeId.
 */
export default function ScopeScreen({
  navigation,
  route,
}: RootScreenProps<'Scope'>) {
  const { scopeId } = route.params;
  const [busy, setBusy] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);

  const load = useCallback(async () => {
    const { data: scope } = await api.get<Scope>(endpoints.scope(scopeId));
    const [master, sheet, client] = await Promise.all([
      api
        .get(endpoints.masterScope, {
          client_type: scope.client_type || 'commercial',
        })
        .then(({ data }) => readItems<MasterSection>(data))
        .catch((): MasterSection[] => []),
      scope.client_sheet?.id
        ? api
            .get<Sheet>(endpoints.sheet(scope.client_sheet.id))
            .then(({ data }) => data)
            .catch(() => null)
        : null,
      api
        .get<ClientAccount>(endpoints.client(scope.client_id))
        .then(({ data }) => data)
        .catch(() => null),
    ]);
    return { scope, master, sheet, client };
  }, [scopeId]);
  const { data, setData, loading, refreshing, error, refresh, retry } = useLoad(
    load,
    { fallback: 'Could not load the scope of work.' },
  );

  const scope = data?.scope;
  const sections = scope?.sections || [];
  const taskCount = sections.reduce(
    (sum, section) => sum + (section.items || []).length,
    0,
  );
  const clientName = data?.client?.name || data?.client?.email || '';

  // Every change answers with the whole scope.
  const apply = (next: Scope) =>
    setData(current => current && { ...current, scope: next });

  // Runs one change; resolves to true when it worked.
  const change = async (
    request: () => Promise<ApiResult<Scope>>,
    fallback: string,
    success?: string,
  ) => {
    setBusy(true);
    try {
      const { data: next } = await request();
      if (next?.id) {
        apply(next);
      }
      if (success) {
        notify.success(success);
      }
      return true;
    } catch (e) {
      notify.error(errorMessage(e, fallback));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const openPdf = async () => {
    setPdfBusy(true);
    try {
      const { data: pdf } = await api.get<ScopePdf>(
        endpoints.scopePdf(scopeId),
        undefined,
        { timeout: SENDING_TIMEOUT_MS },
      );
      await Linking.openURL(pdf.file_url);
    } catch (e) {
      notify.error(errorMessage(e, 'Could not make the PDF.'));
    } finally {
      setPdfBusy(false);
    }
  };

  const addFromMaster = (masterId: number) =>
    masterId
      ? change(
          () =>
            api.post<Scope>(endpoints.scopeSections(scopeId), {
              master_section_id: masterId,
            }),
          'Could not add the section.',
          'Section added from the master list.',
        )
      : null;

  const saveSection = ({ id, title, is_red }: SectionSave) =>
    change(
      () =>
        id
          ? api.patch<Scope>(endpoints.scopeSection(scopeId, id), {
              title,
              is_red,
            })
          : api.post<Scope>(endpoints.scopeSections(scopeId), {
              title,
              is_red,
            }),
      'Could not save the section.',
      id ? 'Section saved.' : 'Section added.',
    );

  const saveTask = ({ id, sectionId, ...task }: TaskSave) =>
    change(
      () =>
        id
          ? api.patch<Scope>(endpoints.scopeItem(scopeId, id), task)
          : api.post<Scope>(
              endpoints.scopeSectionItems(scopeId, sectionId),
              task,
            ),
      'Could not save the task.',
      id ? 'Task saved.' : 'Task added.',
    );

  // Saves every section's place, from 0; shows the new order at once and puts it back if
  // the save fails.
  const moveSection = async (ordered: ScopeSection[]) => {
    if (!scope) {
      return;
    }
    const previous = scope;
    apply({
      ...scope,
      sections: ordered.map((section, order) => ({ ...section, order })),
    });
    const ok = await change(
      () =>
        api.patch<Scope>(endpoints.scopeSectionOrder(scopeId), {
          sections: ordered.map((section, order) => ({
            id: section.id,
            order,
          })),
        }),
      'Could not save the new section order.',
    );
    if (!ok) {
      apply(previous);
    }
  };

  const moveTask = async (section: ScopeSection, ordered: ScopeItem[]) => {
    if (!scope) {
      return;
    }
    const previous = scope;
    apply({
      ...scope,
      sections: scope.sections.map(s =>
        s.id === section.id
          ? { ...s, items: ordered.map((item, order) => ({ ...item, order })) }
          : s,
      ),
    });
    const ok = await change(
      () =>
        api.patch<Scope>(endpoints.scopeItemOrder(scopeId, section.id), {
          items: ordered.map((item, order) => ({ id: item.id, order })),
        }),
      'Could not save the new task order.',
    );
    if (!ok) {
      apply(previous);
    }
  };

  let body;
  if (loading) {
    body = <Loader fill label="Loading the scope of work…" />;
  } else if (error || !scope) {
    body = (
      <EmptyState
        icon={ListChecks}
        title="Couldn’t open the scope of work"
        message={error}
        actionLabel="Try again"
        onAction={retry}
      />
    );
  } else {
    const forms = { clientId: scope.client_id, clientName };
    body = (
      <View style={styles.stack}>
        <AppText variant="small">
          {[
            clientName ? `For ${clientName}` : '',
            scope.client_sheet
              ? `made from “${scope.client_sheet.title}”`
              : scope.client_sheet_id
              ? 'made from a sheet that was removed'
              : 'made from the whole master list',
          ]
            .filter(Boolean)
            .join(', ')}
        </AppText>

        <Card>
          <View style={styles.details}>
            <InfoRow label="Visit frequency" value={scope.visit_frequency} />
            <InfoRow label="Service days" value={scope.service_days} />
            <InfoRow label="Service time" value={scope.service_time} />
            <InfoRow
              label="Crew size"
              value={scope.crew_size ? String(scope.crew_size) : ''}
            />
            <InfoRow
              label="Hours per visit"
              value={scope.hours_per_visit ? String(scope.hours_per_visit) : ''}
            />
            <InfoRow label="Notes" value={scope.notes} />
            <Button
              title="Edit details"
              icon={SquarePen}
              variant="outline"
              onPress={() =>
                navigation.navigate('ScopeDetails', { ...forms, scopeId })
              }
            />
          </View>
        </Card>

        <View style={styles.actions}>
          <Button
            title="Open the PDF"
            icon={FileText}
            variant="outline"
            onPress={openPdf}
            loading={pdfBusy}
          />
          <ShareControl
            sharedAt={scope.shared_at}
            shareUrl={endpoints.shareScope(scopeId)}
            unshareUrl={endpoints.unshareScope(scopeId)}
            noun="this scope of work"
            notice="They get a notice and an email."
            onChanged={sharedAt => apply({ ...scope, shared_at: sharedAt })}
          />
          <Button
            title="Price it in the calculator"
            icon={Calculator}
            variant="outline"
            onPress={() =>
              navigation.navigate('Calculator', { ...forms, scopeId })
            }
          />
          <Button
            title="Make an estimate for it"
            icon={FilePenLine}
            variant="outline"
            onPress={() =>
              navigation.navigate('EstimateForm', { ...forms, scopeId })
            }
          />
        </View>

        {scope.client_sheet_id ? (
          <Section label="Client sheet areas">
            <AreasChart
              areas={data.sheet?.areas}
              emptyText={
                data.sheet
                  ? 'This sheet has no areas.'
                  : 'The sheet couldn’t be loaded.'
              }
            />
          </Section>
        ) : null}

        <Section
          label={`Sections (${sections.length} · ${taskCount} task${
            taskCount === 1 ? '' : 's'
          })`}
        >
          <View style={styles.sections}>
            <PickerField
              label="Add a section from the master list"
              title="Master list sections"
              options={(data.master || []).map(section => ({
                value: section.id,
                label: section.title,
                description: `${(section.items || []).length} tasks`,
              }))}
              value={null}
              onChange={addFromMaster}
              searchable
              placeholder="Choose a section"
              emptyText="The master list has no sections."
              disabled={busy}
            />
            <ScopeSections
              sections={sections}
              busy={busy}
              onSaveSection={saveSection}
              onSaveTask={saveTask}
              onMoveSection={moveSection}
              onMoveTask={moveTask}
              emptyText="This scope of work has no sections yet."
            />
          </View>
        </Section>
      </View>
    );
  }

  return (
    <Screen
      scroll
      header={<Header title={scope?.title || 'Scope of work'} />}
      refreshControl={
        scope ? (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={colors.foreground}
            colors={[colors.foreground]}
          />
        ) : undefined
      }
    >
      {body}
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.xl },
  details: { gap: space.md },
  actions: { gap: space.sm },
  sections: { gap: space.sm },
});

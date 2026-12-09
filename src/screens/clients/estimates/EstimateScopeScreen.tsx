import React, { useCallback, useState, type ReactNode } from 'react';
import { RefreshControl, StyleSheet, View } from 'react-native';
import { ListChecks } from '../../../components/icons';
import { api, readItems } from '../../../api/client';
import { endpoints } from '../../../api/endpoints';
import {
  AppText,
  EmptyState,
  Header,
  Loader,
  Notice,
  Screen,
  Section,
} from '../../../components';
import useLoad from '../../../hooks/useLoad';
import type { RootScreenProps } from '../../../navigation/types';
import { colors, space } from '../../../theme';
import type { Sheet, SheetRow } from '../../../types/clients';
import type { Estimate, EstimateScopeSection } from '../../../types/sales';
import { errorMessage, notify } from '../../../utils/feedback';
import AreasChart from '../common/AreasChart';
import ScopeSections, {
  type SectionChange,
  type TaskChange,
} from '../common/ScopeSections';

/**
 * An estimate's own copy of the scope of work: the tasks it prints. Sections and tasks can be
 * added and changed here (not moved or removed). The client sees the changes on the next copy
 * sent, when the estimate is saved again. Params: estimateId.
 */
export default function EstimateScopeScreen({
  route,
}: RootScreenProps<'EstimateScope'>) {
  const { estimateId } = route.params;
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [sections, estimate] = await Promise.all([
      api
        .get(endpoints.estimateScope(estimateId))
        .then(({ data }) => readItems<EstimateScopeSection>(data)),
      api
        .get<Estimate>(endpoints.estimate(estimateId))
        .then(({ data }) => data),
    ]);
    // The client's newest sheet, for its areas.
    const sheets = await api
      .get(endpoints.clientSheets(estimate.user_id))
      .then(({ data }) => readItems<SheetRow>(data))
      .catch((): SheetRow[] => []);
    const sheet = sheets[0]
      ? await api
          .get<Sheet>(endpoints.sheet(sheets[0].id))
          .then(({ data }) => data)
          .catch(() => null)
      : null;
    return { sections, estimate, sheet };
  }, [estimateId]);
  const { data, loading, refreshing, error, refresh, retry, reload } = useLoad(
    load,
    { fallback: 'Could not load the estimate’s scope of work.' },
  );

  const sections = data?.sections || [];
  const taskCount = sections.reduce(
    (sum, section) => sum + (section.items || []).length,
    0,
  );

  // Runs one change, then reads the scope again; resolves to true when it worked.
  const change = async (
    request: () => Promise<unknown>,
    fallback: string,
    success: string,
  ): Promise<boolean> => {
    setBusy(true);
    try {
      await request();
      notify.success(success);
      await reload();
      return true;
    } catch (e) {
      notify.error(errorMessage(e, fallback));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const saveSection = ({ id, title, is_red }: SectionChange) =>
    change(
      () =>
        id
          ? api.patch(endpoints.estimateScopeSection(estimateId, id), {
              title,
              is_red,
            })
          : api.post(endpoints.estimateScopeSections(estimateId), {
              title,
              is_red,
            }),
      'Could not save the section.',
      id ? 'Section saved.' : 'Section added.',
    );

  const saveTask = ({ id, sectionId, ...task }: TaskChange) =>
    change(
      () =>
        id
          ? api.patch(endpoints.estimateScopeItem(estimateId, id), task)
          : api.post(endpoints.estimateScopeItems(estimateId), {
              section_id: sectionId,
              ...task,
            }),
      'Could not save the task.',
      id ? 'Task saved.' : 'Task added.',
    );

  let body: ReactNode;
  if (loading) {
    body = <Loader fill label="Loading…" />;
  } else if (error || !data) {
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
    body = (
      <View style={styles.stack}>
        <AppText variant="small">
          {data.estimate?.client_company_name
            ? `The estimate for ${data.estimate.client_company_name}`
            : 'This estimate'}
        </AppText>
        <Notice tone="info">
          These are the estimate’s own tasks. Changes print on its PDF the next
          time the estimate is saved and sent; until then the client sees the
          copy they have.
        </Notice>
        <Section label="The client’s newest sheet">
          <AreasChart
            areas={data.sheet?.areas}
            emptyText="This client has no sheet with areas."
          />
        </Section>
        <Section
          label={`Sections (${sections.length} · ${taskCount} task${
            taskCount === 1 ? '' : 's'
          })`}
        >
          <ScopeSections
            sections={sections}
            busy={busy}
            onSaveSection={saveSection}
            onSaveTask={saveTask}
            emptyText="This estimate’s scope has no sections."
          />
        </Section>
      </View>
    );
  }

  return (
    <Screen
      scroll
      header={<Header title="Estimate’s scope of work" />}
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
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.xl },
});

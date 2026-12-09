import React, { useCallback, useState, type ReactNode } from 'react';
import { Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import {
  Building,
  Calculator,
  CalendarDays,
  ChevronRight,
  ClipboardList,
  FilePen,
  FilePenLine,
  FileText,
  ListChecks,
  Mail,
  MapPin,
  Phone,
  Plus,
  Receipt,
  SquarePen,
  UserRound,
} from '../../components/icons';
import { api } from '../../api/client';
import { endpoints } from '../../api/endpoints';
import {
  AppText,
  Button,
  Card,
  EmptyState,
  Header,
  IconButton,
  InfoRow,
  ListRow,
  Loader,
  Screen,
  Section,
  Sheet,
  StatusPill,
} from '../../components';
import { documentStatusDisplay } from '../../constants/documents';
import type { StatusDisplay } from '../../constants/statuses';
import { useCapabilities } from '../../hooks/useSession';
import useLoad from '../../hooks/useLoad';
import type {
  RootScreenProps,
  RootStackParamList,
} from '../../navigation/types';
import { colors, radius, space } from '../../theme';
import type { ClientAccount, ClientFlow } from '../../types/clients';
import { formatDate, formatTimeRange } from '../../utils/date';
import { formatMoney } from '../../utils/money';
import VisitCard from '../visits/VisitCard';

// Long lists show this many rows until "Show all" is tapped.
const FIRST_ROWS = 5;

/** A stack screen and its params, as navigate takes them. */
type ScreenAndParams = {
  [S in keyof RootStackParamList]: [screen: S, params: RootStackParamList[S]];
}[keyof RootStackParamList];

const typeName = (type?: string | null) =>
  type ? `${type.charAt(0).toUpperCase()}${type.slice(1)}` : '';

const sharedPill = (row: { shared_at: string | null }): StatusDisplay =>
  row.shared_at
    ? { label: 'In their app', tone: 'info' }
    : { label: 'Not shared', tone: 'neutral' };

interface DocRowProps {
  title: string;
  lines?: string[];
  pills?: StatusDisplay[];
  onPress: () => void;
}

// One document in a list: its title, a line or two about it, and where it stands.
function DocRow({ title, lines = [], pills = [], onPress }: DocRowProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, ...pills.map(pill => pill.label)].join(', ')}
      onPress={onPress}
      style={({ pressed }) => [styles.doc, pressed && styles.pressed]}
    >
      <View style={styles.flex}>
        <AppText variant="bodyStrong" numberOfLines={2}>
          {title}
        </AppText>
        {lines.filter(Boolean).map(line => (
          <AppText key={line} variant="small" numberOfLines={2}>
            {line}
          </AppText>
        ))}
        {pills.length ? (
          <View style={styles.pills}>
            {pills.map(pill => (
              <StatusPill
                key={pill.label}
                label={pill.label}
                tone={pill.tone}
              />
            ))}
          </View>
        ) : null}
      </View>
      <ChevronRight size={20} color={colors.mutedForeground} />
    </Pressable>
  );
}

interface FlowStepProps<T> {
  step?: number;
  title: string;
  hint: string;
  rows: T[];
  renderRow: (row: T) => ReactNode;
  empty?: string;
  onNew?: () => void;
  newLabel?: string;
}

// One step of the client flow: its rows, a hint when there are none, and a "New" button.
function FlowStep<T>({
  step,
  title,
  hint,
  rows,
  renderRow,
  empty,
  onNew,
  newLabel,
}: FlowStepProps<T>) {
  const [all, setAll] = useState(false);
  const shown = all ? rows : rows.slice(0, FIRST_ROWS);
  return (
    <Section
      label={`${step ? `${step} · ` : ''}${title} (${rows.length})`}
      right={
        onNew ? (
          <Button
            title="New"
            icon={Plus}
            variant="outline"
            size="sm"
            fullWidth={false}
            accessibilityLabel={newLabel}
            onPress={onNew}
          />
        ) : null
      }
    >
      <View style={styles.list}>
        {shown.map(renderRow)}
        {!rows.length ? (
          <AppText variant="small" style={styles.empty}>
            {empty || hint}
          </AppText>
        ) : null}
        {rows.length > FIRST_ROWS ? (
          <Button
            title={all ? 'Show fewer' : `Show all ${rows.length}`}
            variant="ghost"
            onPress={() => setAll(value => !value)}
          />
        ) : null}
      </View>
    </Section>
  );
}

/**
 * One of the employee's clients, and everything made for them, in the order the work goes:
 * sheets, scopes of work, calculations, estimates and quotes, service requests, contracts,
 * bookings and invoices. Each row opens its document; "New" starts one. Params: clientId,
 * and name to show while it loads.
 */
export default function ClientScreen({
  navigation,
  route,
}: RootScreenProps<'Client'>) {
  const { clientId, name: passedName } = route.params;
  const can = useCapabilities();
  const [menu, setMenu] = useState(false);

  const load = useCallback(async () => {
    const [flow, account] = await Promise.all([
      api
        .get<ClientFlow>(endpoints.clientFlow(clientId))
        .then(({ data }) => data),
      // Only for the CC email and the date they became a client.
      api
        .get<ClientAccount>(endpoints.client(clientId))
        .then(({ data }) => data)
        .catch(() => null),
    ]);
    return { flow, account };
  }, [clientId]);

  const { data, loading, refreshing, error, refresh, retry } = useLoad(load, {
    fallback: 'Could not load this client.',
  });

  const flow = data?.flow;
  const account = data?.account;
  const client = flow?.client;
  const clientName = client?.name || client?.email || passedName || 'Client';
  const clientType = client?.client_type || account?.client_type;
  const forms = { clientId, clientName };

  const go = (...target: ScreenAndParams) => {
    setMenu(false);
    navigation.navigate(...target);
  };

  const starts = [
    {
      icon: ClipboardList,
      label: 'Client sheet',
      description: 'Walk the site: its areas, counts and floors',
      onPress: () => go('SheetForm', { ...forms, clientType }),
    },
    {
      icon: ListChecks,
      label: 'Scope of work',
      description: 'The tasks, made from a sheet',
      onPress: () => go('ScopeDetails', forms),
    },
    {
      icon: Calculator,
      label: 'Cost calculation',
      description: 'Work out the price of a scope',
      onPress: () => go('Calculator', forms),
    },
    {
      icon: FilePenLine,
      label: 'Estimate',
      description: 'The price, sent for the client to sign',
      onPress: () => go('EstimateForm', forms),
    },
    {
      icon: FileText,
      label: 'Quote',
      description: 'A priced quote the client can pay online',
      onPress: () => go('QuoteForm', forms),
    },
    {
      icon: FilePen,
      label: 'Service request',
      description: 'Extra work, priced line by line',
      onPress: () => go('ServiceRequestForm', forms),
    },
    {
      icon: FilePenLine,
      label: 'Contract',
      description: 'A monthly agreement, sent to sign',
      onPress: () => go('ContractForm', forms),
    },
    {
      icon: CalendarDays,
      label: 'Booking',
      description: 'One visit, or visits that repeat',
      onPress: () => go('BookingForm', forms),
    },
    can.bdm
      ? {
          icon: Receipt,
          label: 'Invoice',
          description: 'Bill the client',
          onPress: () => go('InvoiceForm', forms),
        }
      : null,
  ].filter(start => start !== null);

  let body;
  if (loading) {
    body = <Loader fill label="Loading the client…" />;
  } else if (error || !flow || !client) {
    const gone = /not found/i.test(error || '');
    body = (
      <EmptyState
        icon={Building}
        title={gone ? 'Client not found' : 'Couldn’t load this client'}
        message={
          gone
            ? 'They may have been given to someone else, or removed by the office.'
            : error
        }
        actionLabel={gone ? 'Back to my clients' : 'Try again'}
        onAction={gone ? () => navigation.goBack() : retry}
      />
    );
  } else {
    const sheets = flow.client_sheets || [];
    const scopes = flow.scopes_of_work || [];
    const calculations = flow.cost_calculations || [];
    const estimates = flow.estimates || [];
    const quotes = flow.quotes || [];
    const requests = flow.service_requests || [];
    const contracts = flow.contracts || [];
    const upcoming = flow.bookings?.upcoming || [];
    const repeating = flow.bookings?.repeating || [];
    const invoices = flow.invoices || [];
    const addresses = flow.addresses || [];
    const titleOf = (
      list: ReadonlyArray<{ id: number; title: string | null }>,
      id: number,
    ) => list.find(row => String(row.id) === String(id))?.title;
    const sourceLine = (row: {
      estimate_id: number | null;
      quote_id?: number | null;
    }) => {
      if (row.estimate_id) {
        return `Estimate: ${
          titleOf(estimates, row.estimate_id) || `#${row.estimate_id}`
        }`;
      }
      if (row.quote_id) {
        return `Quote: ${titleOf(quotes, row.quote_id) || `#${row.quote_id}`}`;
      }
      return '';
    };

    body = (
      <View style={styles.stack}>
        <Card>
          <View style={styles.profile}>
            <View style={styles.pills}>
              {clientType ? (
                <StatusPill label={typeName(clientType)} tone="neutral" />
              ) : null}
            </View>
            <InfoRow icon={Mail} label="Email" value={client.email} />
            <InfoRow icon={Mail} label="CC email" value={account?.cc_email} />
            <InfoRow icon={Phone} label="Phone" value={client.phone} />
            <InfoRow
              icon={UserRound}
              label="Client since"
              value={formatDate(account?.created_at)}
            />
            <Button
              title="Edit client"
              icon={SquarePen}
              variant="outline"
              onPress={() =>
                navigation.navigate('ClientForm', { clientId, clientName })
              }
            />
          </View>
        </Card>

        <Section label={`Service addresses (${addresses.length})`}>
          <View style={styles.list}>
            {addresses.map(address => (
              <View key={address.id} style={styles.address}>
                <MapPin size={18} color={colors.mutedForeground} />
                <View style={styles.flex}>
                  <View style={styles.addressHead}>
                    <AppText variant="bodyStrong">
                      {address.label || 'Address'}
                    </AppText>
                    {address.is_primary ? (
                      <StatusPill label="Primary" tone="info" />
                    ) : null}
                    {!address.postal_code ? (
                      <StatusPill label="No ZIP" tone="warning" />
                    ) : null}
                  </View>
                  <AppText variant="small">{address.one_line}</AppText>
                  {address.access_notes ? (
                    <AppText variant="small">
                      Access: {address.access_notes}
                    </AppText>
                  ) : null}
                </View>
              </View>
            ))}
            <AppText variant="small" style={styles.empty}>
              {addresses.length
                ? 'Addresses are added with a client sheet; the office changes them.'
                : 'No addresses yet. Add one with a client sheet.'}
            </AppText>
          </View>
        </Section>

        <FlowStep
          step={1}
          title="Client sheets"
          hint="A sheet records the site: its areas, counts and floors. Make a scope of work from one."
          rows={sheets}
          newLabel="New client sheet"
          onNew={() => go('SheetForm', { ...forms, clientType })}
          renderRow={row => (
            <DocRow
              key={row.id}
              title={row.title || 'Untitled'}
              lines={[
                row.address || 'No address',
                `Updated ${formatDate(row.updated_at)}`,
              ]}
              pills={[sharedPill(row)]}
              onPress={() =>
                navigation.navigate('SheetForm', {
                  ...forms,
                  clientType,
                  sheetId: row.id,
                })
              }
            />
          )}
        />

        <FlowStep
          step={2}
          title="Scopes of work"
          hint="A scope of work lists the tasks for this client. It starts from a sheet."
          rows={scopes}
          newLabel="New scope of work"
          onNew={() => go('ScopeDetails', forms)}
          renderRow={row => (
            <DocRow
              key={row.id}
              title={row.title || 'Untitled'}
              lines={[
                `Made from ${row.client_sheet?.title || 'the master list'}`,
                row.visit_frequency ? `Visits: ${row.visit_frequency}` : '',
              ]}
              pills={[sharedPill(row)]}
              onPress={() => navigation.navigate('Scope', { scopeId: row.id })}
            />
          )}
        />

        <FlowStep
          step={3}
          title="Cost calculations"
          hint="Calculations price a scope of work and stay in the office: they hold costs, margins and commission."
          rows={calculations}
          newLabel="New cost calculation"
          onNew={() => go('Calculator', forms)}
          renderRow={row => (
            <DocRow
              key={row.id}
              title={row.title || 'Untitled'}
              lines={[
                `Costs ${formatMoney(row.total_operational_cost)} to do`,
                row.scope_of_work_id
                  ? `Scope: ${
                      titleOf(scopes, row.scope_of_work_id) ||
                      `#${row.scope_of_work_id}`
                    }`
                  : '',
                `Made ${formatDate(row.created_at)}`,
              ]}
              onPress={() =>
                navigation.navigate('Calculation', {
                  ...forms,
                  calculationId: row.id,
                })
              }
            />
          )}
        />

        <FlowStep
          step={4}
          title="Estimates"
          hint="An estimate goes to the client to sign through DocuSign."
          rows={estimates}
          newLabel="New estimate"
          onNew={() => go('EstimateForm', forms)}
          renderRow={row => {
            const status = documentStatusDisplay(row.status);
            return (
              <DocRow
                key={row.id}
                title={row.title || 'Untitled'}
                lines={[
                  row.total_price !== null && row.total_price !== undefined
                    ? formatMoney(row.total_price)
                    : '',
                  `Made ${formatDate(row.created_at)}`,
                ]}
                pills={[status, sharedPill(row)]}
                onPress={() =>
                  navigation.navigate('Estimate', { estimateId: row.id })
                }
              />
            );
          }}
        />

        <FlowStep
          step={4}
          title="Quotes"
          hint="A quote goes to the client by email and text. They pay through the invoice made from it."
          rows={quotes}
          newLabel="New quote"
          onNew={() => go('QuoteForm', forms)}
          renderRow={row => (
            <DocRow
              key={row.id}
              title={row.title || 'Untitled'}
              lines={[
                formatMoney(row.total_due),
                `Made ${formatDate(row.created_at)}`,
              ]}
              pills={[
                row.status === 'DRAFT'
                  ? documentStatusDisplay('draft')
                  : documentStatusDisplay(row.payment_status || 'SAVED'),
                sharedPill(row),
              ]}
              onPress={() => navigation.navigate('Quote', { quoteId: row.id })}
            />
          )}
        />

        <FlowStep
          step={5}
          title="Service requests"
          hint="A service request adds work. Made for an estimate or quote, its lines join that document; otherwise it goes to the client to sign on its own."
          rows={requests}
          newLabel="New service request"
          onNew={() => go('ServiceRequestForm', forms)}
          renderRow={row => (
            <DocRow
              key={row.id}
              title={row.title || 'Untitled'}
              lines={[
                [formatMoney(row.total_due), sourceLine(row)]
                  .filter(Boolean)
                  .join(' · '),
                `Made ${formatDate(row.created_at)}`,
              ]}
              pills={[documentStatusDisplay(row.status), sharedPill(row)]}
              onPress={() =>
                navigation.navigate('ServiceRequest', { requestId: row.id })
              }
            />
          )}
        />

        <FlowStep
          step={6}
          title="Contracts"
          hint="A contract goes to the client to sign; monthly invoices can then be made from it. When the client signs an estimate, its draft contract appears here."
          rows={contracts}
          newLabel="New contract"
          onNew={() => go('ContractForm', forms)}
          renderRow={row => (
            <DocRow
              key={row.id}
              title={row.title || 'Untitled'}
              lines={[
                [
                  row.total_monthly_price
                    ? `${formatMoney(row.total_monthly_price)} a month`
                    : '',
                  row.estimate_id ? sourceLine(row) : '',
                ]
                  .filter(Boolean)
                  .join(' · '),
                `Made ${formatDate(row.created_at)}`,
              ]}
              pills={[documentStatusDisplay(row.status), sharedPill(row)]}
              onPress={() =>
                navigation.navigate('Contract', { contractId: row.id })
              }
            />
          )}
        />

        <FlowStep
          step={7}
          title="Next visits"
          hint="No visits coming up."
          rows={upcoming}
          newLabel="New booking"
          onNew={() => go('BookingForm', forms)}
          renderRow={visit => (
            <View key={visit.id}>
              <VisitCard
                visit={visit}
                onPress={() =>
                  navigation.navigate('Visit', { visitId: visit.id })
                }
              />
              {visit.cancel_request?.open ? (
                <AppText
                  variant="small"
                  color={colors.destructive}
                  style={styles.cancelAsk}
                >
                  The client asked to cancel:{' '}
                  {visit.cancel_request.reason || 'no reason given'}.
                </AppText>
              ) : null}
            </View>
          )}
        />

        <FlowStep
          title="Repeating bookings"
          hint="No repeating bookings running."
          rows={repeating}
          renderRow={series => (
            <DocRow
              key={series.id}
              title={series.title || 'Repeating booking'}
              lines={[
                [
                  series.repeat?.description,
                  formatTimeRange(series.start_time, series.end_time),
                ]
                  .filter(Boolean)
                  .join(' · '),
                `${formatDate(series.starts_on)} to ${formatDate(
                  series.ends_on,
                  'no end',
                )}`,
              ]}
              pills={[
                documentStatusDisplay(series.status),
                { label: 'Repeats', tone: 'neutral' },
              ]}
              onPress={() =>
                navigation.navigate('Series', { seriesId: series.id })
              }
            />
          )}
        />

        {can.bdm ? (
          <FlowStep
            step={8}
            title="Invoices"
            hint="No invoices yet. Reminders go out by themselves before, on and after the due date."
            rows={invoices}
            newLabel="New invoice"
            onNew={() => go('InvoiceForm', forms)}
            renderRow={row => (
              <DocRow
                key={row.id}
                title={row.custom_ref_no || row.ref_no || `Invoice ${row.id}`}
                lines={[
                  [
                    formatMoney(row.total_due),
                    row.amount_due_now
                      ? `${formatMoney(row.amount_due_now)} due now`
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' · '),
                  [
                    row.billing_date
                      ? `Billed ${formatDate(row.billing_date)}`
                      : '',
                    row.due_date ? `due ${formatDate(row.due_date)}` : '',
                  ]
                    .filter(Boolean)
                    .join(', '),
                ]}
                pills={[documentStatusDisplay(row.state)]}
                onPress={() =>
                  navigation.navigate('Invoice', { invoiceId: row.id })
                }
              />
            )}
          />
        ) : null}
      </View>
    );
  }

  return (
    <Screen
      scroll
      header={
        <Header
          title={clientName}
          right={
            flow ? (
              <IconButton
                icon={Plus}
                label="Make something new for this client"
                onPress={() => setMenu(true)}
              />
            ) : null
          }
        />
      }
      refreshControl={
        flow ? (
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
      <Sheet
        visible={menu}
        title="New for this client"
        onClose={() => setMenu(false)}
      >
        <View style={styles.menu}>
          {starts.map(start => (
            <ListRow
              key={start.label}
              icon={start.icon}
              label={start.label}
              description={start.description}
              onPress={start.onPress}
            />
          ))}
        </View>
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.xl },
  profile: { gap: space.md },
  list: { gap: space.sm },
  flex: { flex: 1, gap: 2 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  doc: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    padding: space.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
  },
  pressed: { backgroundColor: colors.surface },
  empty: { paddingVertical: space.xxs },
  address: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
  addressHead: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: space.xs,
  },
  cancelAsk: { marginTop: space.xxs },
  menu: { gap: space.xxs },
});

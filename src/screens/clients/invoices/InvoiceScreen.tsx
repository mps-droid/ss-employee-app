import React, { useCallback, useState, type ReactNode } from 'react';
import { Linking, RefreshControl, StyleSheet, View } from 'react-native';
import {
  BellRing,
  CalendarDays,
  CircleDollarSign,
  ExternalLink,
  FileText,
  Info,
  MapPin,
  Receipt,
  Repeat,
  Send,
  SquarePen,
  UserRound,
} from '../../../components/icons';
import { SENDING_TIMEOUT_MS, api } from '../../../api/client';
import { endpoints } from '../../../api/endpoints';
import {
  AppText,
  Button,
  Card,
  ChipGroup,
  EmptyState,
  Header,
  IconButton,
  InfoRow,
  Loader,
  Notice,
  Screen,
  Sheet,
  StatusPill,
} from '../../../components';
import {
  PAYMENT_STAGE_NAMES,
  RECURRING_FREQUENCIES,
  documentStatusDisplay,
  isPaid,
} from '../../../constants/documents';
import useLoad from '../../../hooks/useLoad';
import type { RootScreenProps } from '../../../navigation/types';
import { colors, space } from '../../../theme';
import type { Invoice, InvoiceRecurring } from '../../../types/invoices';
import { confirm } from '../../../utils/confirm';
import {
  formatDate,
  formatDatesInText,
  formatDateTime,
} from '../../../utils/date';
import { errorMessage, notify } from '../../../utils/feedback';
import { formatMoney } from '../../../utils/money';
import LineItems, { lineFromApi } from '../common/LineItems';

const open = (url: string) =>
  Linking.openURL(url).catch(() => notify.error('Could not open that.'));
const noop = () => {};

type PayMethod = 'CHECK' | 'ACH';

const PAY_METHODS: Array<{ value: PayMethod; label: string }> = [
  { value: 'CHECK', label: 'Check' },
  { value: 'ACH', label: 'ACH (bank transfer)' },
];

interface Action {
  ask?: Parameters<typeof confirm>[0];
  url: string;
  body?: object;
  fallback: string;
}

const repeatText = (recurring: InvoiceRecurring | null) => {
  if (!recurring) {
    return '';
  }
  const how =
    RECURRING_FREQUENCIES.find(f => f.value === recurring.frequency)?.label ||
    recurring.frequency;
  const parts = [`${how}, ${String(recurring.status || '').toLowerCase()}`];
  if (recurring.next_billing_date) {
    parts.push(`next on ${formatDate(recurring.next_billing_date)}`);
  }
  if (recurring.end_date) {
    parts.push(`until ${formatDate(recurring.end_date)}`);
  }
  if (recurring.max_occurrences) {
    parts.push(
      `${recurring.occurrences_generated || 0} of ${
        recurring.max_occurrences
      } made`,
    );
  }
  return parts.join(' · ');
};

/**
 * One invoice (BDMs only): what it's for, what's due and when, where payment stands, and
 * what can be done now: send it, remind the client, send the balance, or record a check or
 * bank transfer the office received.
 */
export default function InvoiceScreen({
  navigation,
  route,
}: RootScreenProps<'Invoice'>) {
  const { invoiceId } = route.params;
  const [busy, setBusy] = useState('');
  const [paying, setPaying] = useState(false);
  const [method, setMethod] = useState<PayMethod>('CHECK');

  const load = useCallback(async () => {
    const { data } = await api.get<Invoice>(endpoints.invoice(invoiceId));
    return data;
  }, [invoiceId]);
  const { data, setData, loading, refreshing, error, refresh, retry, reload } =
    useLoad(load, { fallback: 'Could not load this invoice.' });
  const invoice = data;

  // Sending, reminding and marking paid all answer with the invoice as it is now.
  const act = async (
    key: string,
    { ask, url, body = {}, fallback }: Action,
  ) => {
    if (ask && !(await confirm(ask))) {
      return;
    }
    setBusy(key);
    try {
      const { data: next, message } = await api.post<Invoice>(url, body, {
        timeout: SENDING_TIMEOUT_MS,
      });
      notify.success(message || 'Done.');
      if (next?.id) {
        setData(next);
      } else {
        reload();
      }
      return true;
    } catch (e) {
      notify.error(errorMessage(e, fallback));
      return false;
    } finally {
      setBusy('');
    }
  };

  const markPaid = async () => {
    const done = await act('paid', {
      url: endpoints.markInvoicePaid(invoiceId),
      body: { method },
      fallback: 'Could not mark it paid. Try again.',
    });
    if (done) {
      setPaying(false);
    }
  };

  let body: ReactNode;
  if (loading) {
    body = <Loader fill label="Loading…" />;
  } else if (error || !invoice) {
    body = (
      <EmptyState
        icon={Receipt}
        title="Couldn’t load this invoice"
        message={error || 'It isn’t available.'}
        actionLabel="Try again"
        onAction={retry}
      />
    );
  } else {
    const state = documentStatusDisplay(invoice.state);
    const paid = isPaid(invoice.payment_status);
    const payment = documentStatusDisplay(invoice.payment_status);
    const reference = invoice.custom_ref_no || invoice.ref_no;
    const { pdf_url: pdfUrl, payment_url: paymentUrl } = invoice;
    const dueNow = invoice.amount_due_now ?? 0;
    const cancelled = invoice.status === 'CANCELLED';
    const firstPaymentDue = ['FULL', 'DEPOSIT_PENDING'].includes(
      invoice.payment_stage,
    );
    const canSend =
      !cancelled && !invoice.is_historical && firstPaymentDue && dueNow > 0;
    const canRemind =
      !cancelled &&
      !invoice.is_historical &&
      !paid &&
      !!invoice.last_sent_at &&
      dueNow > 0;
    const canSendBalance =
      !cancelled &&
      invoice.deposit_required &&
      invoice.payment_stage === 'DEPOSIT_PAID';
    const canMarkPaid =
      !cancelled && !paid && invoice.payment_stage !== 'COMPLETED';

    body = (
      <View style={styles.stack}>
        <View style={styles.titleBlock}>
          <View style={styles.pills}>
            <StatusPill label={state.label} tone={state.tone} />
            {paid ? (
              <StatusPill label={payment.label} tone={payment.tone} />
            ) : null}
            {invoice.is_historical ? (
              <StatusPill label="Imported" tone="neutral" />
            ) : null}
          </View>
          <AppText variant="title">
            {reference ? `Invoice ${reference}` : 'Invoice'}
          </AppText>
          <AppText variant="heading">{formatMoney(invoice.total_due)}</AppText>
          {!paid && invoice.amount_due_now !== invoice.total_due ? (
            <AppText variant="small">
              {formatMoney(invoice.amount_due_now)} due now
            </AppText>
          ) : null}
        </View>

        {invoice.state === 'scheduled' && invoice.scheduled_send_at ? (
          <Notice tone="info">
            It goes to the client by itself on{' '}
            {formatDateTime(invoice.scheduled_send_at)}.
          </Notice>
        ) : null}
        {invoice.state === 'draft' ? (
          <Notice tone="info">
            It has no billing date, so it won’t go out by itself. Send it when
            it’s ready.
          </Notice>
        ) : null}

        <Card style={styles.card}>
          <InfoRow
            icon={UserRound}
            label="Client"
            value={invoice.client_name}
          />
          <InfoRow
            icon={MapPin}
            label="To"
            value={[
              invoice.to_company_name,
              invoice.address_1,
              invoice.address_2,
            ]
              .filter(Boolean)
              .join('\n')}
          />
          <InfoRow icon={Info} label="Event" value={invoice.event_name} />
          <InfoRow
            icon={CalendarDays}
            label="Invoice date"
            value={formatDate(invoice.invoice_date)}
          />
          <InfoRow
            icon={Send}
            label="Billing date"
            value={formatDate(invoice.billing_date)}
          />
          <InfoRow
            icon={CalendarDays}
            label="Service"
            value={formatDatesInText(invoice.service_dates || '')}
          />
          <InfoRow
            icon={CalendarDays}
            label="Due"
            value={formatDate(invoice.due_date)}
          />
          <InfoRow
            icon={CircleDollarSign}
            label="Payment"
            value={PAYMENT_STAGE_NAMES[invoice.payment_stage] || ''}
          />
          <InfoRow
            icon={CircleDollarSign}
            label="Deposit"
            value={
              invoice.deposit_required
                ? `${invoice.deposit_percentage}%: ${formatMoney(
                    invoice.deposit_amount,
                  )}, then ${formatMoney(
                    invoice.balance_amount,
                  )} on ${formatDate(
                    invoice.balance_due_date,
                    'the balance date',
                  )}`
                : ''
            }
          />
          <InfoRow
            icon={Repeat}
            label="Repeats"
            value={repeatText(invoice.recurring)}
          />
          <InfoRow
            icon={Send}
            label="Last sent"
            value={
              invoice.last_sent_at ? formatDateTime(invoice.last_sent_at) : ''
            }
          />
          <InfoRow
            icon={BellRing}
            label="Reminders"
            value={
              invoice.reminder_count
                ? `${invoice.reminder_count}, last on ${formatDate(
                    invoice.last_reminder_at,
                  )}`
                : ''
            }
          />
          <InfoRow
            icon={CircleDollarSign}
            label="Paid"
            value={
              invoice.paid_at
                ? `${formatMoney(invoice.paid_amount)} on ${formatDate(
                    invoice.paid_at,
                  )}`
                : ''
            }
          />
        </Card>

        <LineItems
          lines={(invoice.items || []).map(lineFromApi)}
          onChange={noop}
          pricing
          times
          editable={false}
        />
        <AppText variant="small" color={colors.mutedForeground}>
          Square adds 7.5% sales tax at checkout, and the client can add a tip.
        </AppText>

        <View style={styles.actions}>
          {canSend ? (
            <Button
              title={invoice.last_sent_at ? 'Send it again now' : 'Send it now'}
              icon={Send}
              loading={busy === 'send'}
              onPress={() =>
                act('send', {
                  ask: {
                    title: 'Send the invoice now?',
                    message:
                      'The client gets it by email with a payment link, and a notice in their app.',
                    action: 'Send',
                  },
                  url: endpoints.sendInvoice(invoiceId),
                  fallback: 'Could not send it. Try again.',
                })
              }
            />
          ) : null}
          {canRemind ? (
            <Button
              title="Remind the client"
              icon={BellRing}
              variant="outline"
              loading={busy === 'remind'}
              onPress={() =>
                act('remind', {
                  ask: {
                    title: 'Send a payment reminder?',
                    message:
                      'The client gets a reminder by email and in their app. The server also reminds them by itself around the due date.',
                    action: 'Remind',
                  },
                  url: endpoints.remindInvoice(invoiceId),
                  fallback: 'Could not send the reminder. Try again.',
                })
              }
            />
          ) : null}
          {canSendBalance ? (
            <Button
              title="Send the balance now"
              icon={Send}
              variant="outline"
              loading={busy === 'balance'}
              onPress={() =>
                act('balance', {
                  ask: {
                    title: 'Send the balance now?',
                    message: `The client gets the remaining ${formatMoney(
                      invoice.balance_amount,
                    )} to pay. Otherwise it goes out by itself on ${formatDate(
                      invoice.balance_due_date,
                      'its date',
                    )}.`,
                    action: 'Send',
                  },
                  url: endpoints.sendInvoiceBalance(invoiceId),
                  fallback: 'Could not send the balance. Try again.',
                })
              }
            />
          ) : null}
          {canMarkPaid ? (
            <Button
              title="Record a check or bank transfer"
              icon={CircleDollarSign}
              variant="outline"
              onPress={() => setPaying(true)}
            />
          ) : null}
          {pdfUrl ? (
            <Button
              title="Open the PDF"
              icon={FileText}
              variant="outline"
              onPress={() => open(pdfUrl)}
            />
          ) : null}
          {paymentUrl && !paid ? (
            <Button
              title="Open the payment page"
              icon={ExternalLink}
              variant="outline"
              onPress={() => open(paymentUrl)}
            />
          ) : null}
        </View>
      </View>
    );
  }

  return (
    <Screen
      scroll
      header={
        <Header
          title="Invoice"
          right={
            invoice && invoice.status !== 'CANCELLED' ? (
              <IconButton
                icon={SquarePen}
                label="Edit"
                onPress={() =>
                  navigation.navigate('InvoiceForm', {
                    clientId: invoice.user_id,
                    clientName: invoice.client_name,
                    invoiceId,
                  })
                }
              />
            ) : null
          }
        />
      }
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
      <Sheet
        visible={paying}
        title="Record a payment"
        onClose={() => setPaying(false)}
        footer={
          <Button
            title="Mark as paid"
            icon={CircleDollarSign}
            loading={busy === 'paid'}
            onPress={markPaid}
          />
        }
      >
        <AppText variant="body">
          Only when the money has arrived. The invoice is marked paid in full,
          and its payment link stops working. The client isn’t told.
        </AppText>
        <ChipGroup
          title="Paid by"
          options={PAY_METHODS}
          value={method}
          onChange={setMethod}
        />
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.xl },
  titleBlock: { gap: space.sm },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  card: { gap: space.md },
  actions: { gap: space.xs },
});

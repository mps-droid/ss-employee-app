import React, { useCallback, useState, type ReactNode } from 'react';
import { Linking, RefreshControl, StyleSheet, View } from 'react-native';
import {
  CalendarDays,
  ExternalLink,
  FilePen,
  FileText,
  Info,
  MapPin,
  Receipt,
  SquarePen,
} from '../../../components/icons';
import { api } from '../../../api/client';
import { endpoints } from '../../../api/endpoints';
import {
  AppText,
  Button,
  Card,
  EmptyState,
  Header,
  IconButton,
  InfoRow,
  Loader,
  Notice,
  Screen,
  StatusPill,
} from '../../../components';
import { documentStatusDisplay } from '../../../constants/documents';
import { useCapabilities } from '../../../hooks/useSession';
import useLoad from '../../../hooks/useLoad';
import type { RootScreenProps } from '../../../navigation/types';
import { colors, space } from '../../../theme';
import type { Invoice } from '../../../types/invoices';
import type { Quote } from '../../../types/sales';
import { confirm } from '../../../utils/confirm';
import { formatDate, formatDateTime } from '../../../utils/date';
import { errorMessage, notify } from '../../../utils/feedback';
import { formatMoney } from '../../../utils/money';
import LineItems, { lineFromApi } from '../common/LineItems';
import ShareControl from '../common/ShareControl';

/**
 * One quote: where it stands (sent, paid, booked or expired), its lines and total, and its
 * PDF. A draft opens to be finished and sent. From a sent quote, a BDM can make its invoice,
 * which is how the client pays. Params: quoteId.
 */
export default function QuoteScreen({
  navigation,
  route,
}: RootScreenProps<'Quote'>) {
  const { quoteId } = route.params;
  const can = useCapabilities();
  const [invoicing, setInvoicing] = useState(false);

  const load = useCallback(async () => {
    const { data } = await api.get<Quote>(endpoints.quote(quoteId));
    return data;
  }, [quoteId]);
  const { data, setData, loading, refreshing, error, refresh, retry } = useLoad(
    load,
    { fallback: 'Could not load this quote.' },
  );

  const quote = data;
  const draft = quote?.status === 'DRAFT';
  const clientName = quote?.client?.name || quote?.to_company_name || '';
  const forms = { clientId: quote?.user_id, clientName };

  const makeInvoice = async () => {
    if (!quote) {
      return;
    }
    const ok = await confirm({
      title: 'Make the invoice?',
      message:
        'The invoice takes this quote’s lines, total and dates. It’s emailed to the client on its billing date, and they pay through it.',
      action: 'Make the invoice',
    });
    if (!ok) {
      return;
    }
    setInvoicing(true);
    try {
      const { data: invoice, message } = await api.post<Invoice>(
        endpoints.invoices,
        {
          quote_id: quote.id,
        },
      );
      notify.success(message || 'Invoice made from the quote.');
      navigation.navigate('Invoice', { invoiceId: invoice.id });
    } catch (e) {
      notify.error(errorMessage(e, 'Could not make the invoice.'));
    } finally {
      setInvoicing(false);
    }
  };

  let body: ReactNode;
  if (loading) {
    body = <Loader fill label="Loading…" />;
  } else if (error || !quote) {
    body = (
      <EmptyState
        icon={FileText}
        title="Couldn’t load this quote"
        message={error || 'It isn’t available.'}
        actionLabel="Try again"
        onAction={retry}
      />
    );
  } else {
    const status = draft
      ? documentStatusDisplay('draft')
      : documentStatusDisplay('SAVED');
    const payment = documentStatusDisplay(quote.payment_status || 'NOT_PAID');
    const job = quote.job_status
      ? documentStatusDisplay(quote.job_status)
      : null;
    const pdfUrl = quote.pdf_url;
    const invoiceId = quote.invoice_id;
    body = (
      <View style={styles.stack}>
        <View style={styles.titleBlock}>
          <View style={styles.pills}>
            <StatusPill label={status.label} tone={status.tone} />
            {!draft ? (
              <StatusPill label={payment.label} tone={payment.tone} />
            ) : null}
            {!draft && job ? (
              <StatusPill label={job.label} tone={job.tone} />
            ) : null}
          </View>
          <AppText variant="title">
            {quote.ref_no || (draft ? 'Draft quote' : `Quote ${quote.id}`)}
          </AppText>
          <AppText variant="heading">{formatMoney(quote.total_due)}</AppText>
        </View>

        {draft ? (
          <Notice tone="info">
            A draft: nothing has gone to the client. Open it to finish and send
            it.
          </Notice>
        ) : null}

        <Card style={styles.card}>
          <InfoRow
            icon={MapPin}
            label="To"
            value={[quote.to_company_name, quote.address_1, quote.address_2]
              .filter(Boolean)
              .join('\n')}
          />
          <InfoRow
            icon={CalendarDays}
            label="Service date"
            value={formatDate(quote.service_dates, quote.service_dates || '')}
          />
          <InfoRow
            icon={CalendarDays}
            label="Due"
            value={formatDate(quote.due_date, quote.due_date || '')}
          />
          <InfoRow
            icon={Info}
            label="Sent"
            value={quote.sent_at ? formatDateTime(quote.sent_at) : ''}
          />
          <InfoRow
            icon={Info}
            label="Expires"
            value={quote.expires_at ? formatDate(quote.expires_at) : ''}
          />
          <InfoRow
            icon={Receipt}
            label="Paid"
            value={quote.paid_at ? formatDateTime(quote.paid_at) : ''}
          />
        </Card>

        <LineItems
          lines={(quote.items || []).map(lineFromApi)}
          onChange={() => {}}
          pricing
          editable={false}
        />

        <View style={styles.actions}>
          {pdfUrl ? (
            <Button
              title="Open the PDF"
              icon={ExternalLink}
              variant="outline"
              onPress={() =>
                Linking.openURL(pdfUrl).catch(() =>
                  notify.error('Could not open that.'),
                )
              }
            />
          ) : null}
          {!draft ? (
            <Button
              title="Add a service request to it"
              icon={FilePen}
              variant="outline"
              onPress={() =>
                navigation.navigate('ServiceRequestForm', {
                  ...forms,
                  quoteId: quote.id,
                })
              }
            />
          ) : null}
          {can.bdm && !draft && invoiceId ? (
            <Button
              title="Open its invoice"
              icon={Receipt}
              variant="outline"
              onPress={() => navigation.navigate('Invoice', { invoiceId })}
            />
          ) : null}
          {can.bdm && !draft && !invoiceId ? (
            <Button
              title="Make the invoice"
              icon={Receipt}
              variant="outline"
              loading={invoicing}
              onPress={makeInvoice}
            />
          ) : null}
        </View>

        {!draft ? (
          <ShareControl
            sharedAt={quote.shared_at}
            shareUrl={endpoints.shareQuote(quote.id)}
            unshareUrl={endpoints.unshareQuote(quote.id)}
            noun="this quote"
            notice="The client gets a notice in their app and an email."
            onChanged={sharedAt => setData({ ...quote, shared_at: sharedAt })}
          />
        ) : null}

        <AppText variant="small" color={colors.mutedForeground}>
          Last changed {formatDateTime(quote.updated_at)}
        </AppText>
      </View>
    );
  }

  return (
    <Screen
      scroll
      header={
        <Header
          title={draft ? 'Quote draft' : 'Quote'}
          right={
            quote ? (
              <IconButton
                icon={SquarePen}
                label={draft ? 'Finish the draft' : 'Edit'}
                onPress={() =>
                  navigation.navigate('QuoteForm', { ...forms, quoteId })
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

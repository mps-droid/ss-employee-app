import React, { useCallback, useState, type ReactNode } from 'react';
import { Linking, RefreshControl, StyleSheet, View } from 'react-native';
import {
  CalendarDays,
  ExternalLink,
  FilePen,
  FilePenLine,
  FileText,
  Info,
  ListChecks,
  Mail,
  MapPin,
  Phone,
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
  EmptyState,
  Header,
  IconButton,
  InfoRow,
  Loader,
  Screen,
  Section,
  StatusPill,
} from '../../../components';
import { documentStatusDisplay } from '../../../constants/documents';
import useLoad from '../../../hooks/useLoad';
import type { RootScreenProps } from '../../../navigation/types';
import { colors, space } from '../../../theme';
import type { ClientFlow } from '../../../types/clients';
import type { Estimate } from '../../../types/sales';
import { confirm } from '../../../utils/confirm';
import { formatDate, formatDateTime } from '../../../utils/date';
import { errorMessage, notify } from '../../../utils/feedback';
import { formatMoney } from '../../../utils/money';
import ShareControl from '../common/ShareControl';

/**
 * One estimate: where signing stands, its price lines, who it's for, and its copies. From
 * here it can be changed and sent again, its tasks edited, or the next document made: a
 * quote, a service request or the contract. Params: estimateId.
 */
export default function EstimateScreen({
  navigation,
  route,
}: RootScreenProps<'Estimate'>) {
  const { estimateId } = route.params;
  const [resending, setResending] = useState(false);
  const [opening, setOpening] = useState('');

  const load = useCallback(async () => {
    const { data: estimate } = await api.get<Estimate>(
      endpoints.estimate(estimateId),
    );
    // The contract made from it and the requests added to it are on the client's page.
    const flow = await api
      .get<ClientFlow>(endpoints.clientFlow(estimate.user_id))
      .then(({ data }) => data)
      .catch(() => null);
    return { estimate, flow };
  }, [estimateId]);
  const { data, setData, loading, refreshing, error, refresh, retry, reload } =
    useLoad(load, { fallback: 'Could not load this estimate.' });

  const estimate = data?.estimate;
  const flow = data?.flow;
  const clientName = flow?.client?.name || estimate?.client_company_name || '';
  const forms = { clientId: estimate?.user_id, clientName };

  // Its links last two hours, so open a fresh one.
  const openCopy = async (field: 'signed_file_url' | 'file_url') => {
    setOpening(field);
    try {
      const { data: fresh } = await api.get<Estimate>(
        endpoints.estimate(estimateId),
      );
      const url = fresh[field];
      if (!url) {
        notify.error('Could not open that.');
        return;
      }
      await Linking.openURL(url);
    } catch (e) {
      notify.error(errorMessage(e, 'Could not open that.'));
    } finally {
      setOpening('');
    }
  };

  const resend = async () => {
    const ok = await confirm({
      title: 'Send the signing email again?',
      message: `DocuSign emails ${
        estimate?.client_email || 'the client'
      } the copy that is waiting for their signature.`,
      action: 'Send again',
    });
    if (!ok) {
      return;
    }
    setResending(true);
    try {
      const { data: sent, message } = await api.post<{
        sent_to: string | null;
      }>(
        endpoints.resendEstimate(estimateId),
        {},
        { timeout: SENDING_TIMEOUT_MS },
      );
      notify.success(
        sent?.sent_to
          ? `DocuSign emailed ${sent.sent_to} again.`
          : message || 'The signing email was sent again.',
      );
      reload();
    } catch (e) {
      notify.error(errorMessage(e, 'Could not send it again. Try again.'));
    } finally {
      setResending(false);
    }
  };

  let body: ReactNode;
  if (loading) {
    body = <Loader fill label="Loading…" />;
  } else if (error || !estimate) {
    body = (
      <EmptyState
        icon={FilePenLine}
        title="Couldn’t load this estimate"
        message={error || 'It isn’t available.'}
        actionLabel="Try again"
        onAction={retry}
      />
    );
  } else {
    const status = documentStatusDisplay(estimate.status);
    const lines = estimate.price_lines || [];
    const contract = (flow?.contracts || []).find(
      row => String(row.estimate_id) === String(estimateId),
    );
    const requests = (flow?.service_requests || []).filter(
      row => String(row.estimate_id) === String(estimateId),
    );
    const address = [
      estimate.address_line_1,
      estimate.address_line_2,
      [estimate.city, [estimate.state, estimate.zip].filter(Boolean).join(' ')]
        .filter(Boolean)
        .join(', '),
    ]
      .filter(Boolean)
      .join('\n');
    body = (
      <View style={styles.stack}>
        <View style={styles.titleBlock}>
          <View style={styles.pills}>
            <StatusPill label={status.label} tone={status.tone} />
          </View>
          <AppText variant="title">
            {estimate.client_company_name || `Estimate ${estimate.id}`}
          </AppText>
          <AppText variant="heading">
            {formatMoney(estimate.total_price, 'No price yet')}
          </AppText>
        </View>

        <Section label={`Price lines (${lines.length})`}>
          <Card style={styles.card}>
            {lines.map(line => (
              <View key={line.id} style={styles.line}>
                <View style={styles.flex}>
                  <AppText variant="bodyStrong">{line.name}</AppText>
                  <AppText variant="small">
                    {[
                      line.frequency,
                      line.hours ? `${line.hours} h` : '',
                      line.personnel ? `crew of ${line.personnel}` : '',
                      line.service_request_id ? 'from a service request' : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </AppText>
                </View>
                <AppText variant="bodyStrong">
                  {formatMoney(line.price)}
                </AppText>
              </View>
            ))}
            {!lines.length ? (
              <AppText variant="small">No price lines.</AppText>
            ) : null}
          </Card>
        </Section>

        <Card style={styles.card}>
          <InfoRow icon={MapPin} label="Address" value={address} />
          <InfoRow
            icon={UserRound}
            label="Contact"
            value={estimate.contact_name}
          />
          <InfoRow icon={Mail} label="Email" value={estimate.contact_email} />
          <InfoRow
            icon={Phone}
            label="Phone"
            value={[
              estimate.contact_phone,
              estimate.contact_fax ? `Fax ${estimate.contact_fax}` : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          />
          <InfoRow
            icon={Mail}
            label="Signer (DocuSign emails)"
            value={estimate.client_email}
          />
          <InfoRow
            icon={CalendarDays}
            label="Visit frequency"
            value={estimate.frequency}
          />
          <InfoRow
            icon={CalendarDays}
            label="Date"
            value={formatDate(estimate.signed_date, estimate.signed_date || '')}
          />
          <InfoRow
            icon={Info}
            label="Sent"
            value={estimate.sent_at ? formatDateTime(estimate.sent_at) : ''}
          />
          <InfoRow
            icon={Info}
            label="Signed"
            value={estimate.signed_at ? formatDateTime(estimate.signed_at) : ''}
          />
        </Card>

        <View style={styles.actions}>
          {estimate.signed_file_url ? (
            <Button
              title="Open the signed copy"
              icon={ExternalLink}
              variant="outline"
              loading={opening === 'signed_file_url'}
              onPress={() => openCopy('signed_file_url')}
            />
          ) : null}
          {estimate.file_url ? (
            <Button
              title="Open the PDF"
              icon={ExternalLink}
              variant="outline"
              loading={opening === 'file_url'}
              onPress={() => openCopy('file_url')}
            />
          ) : null}
          {estimate.status === 'pending_signature' ? (
            <Button
              title="Send the signing email again"
              icon={Send}
              variant="outline"
              loading={resending}
              onPress={resend}
            />
          ) : null}
          <Button
            title="Its scope of work"
            icon={ListChecks}
            variant="outline"
            onPress={() => navigation.navigate('EstimateScope', { estimateId })}
          />
        </View>

        <ShareControl
          sharedAt={estimate.shared_at}
          shareUrl={endpoints.shareEstimate(estimateId)}
          unshareUrl={endpoints.unshareEstimate(estimateId)}
          noun="this estimate"
          notice="The client gets a notice in their app and an email."
          onChanged={sharedAt =>
            setData(current =>
              current
                ? {
                    ...current,
                    estimate: { ...current.estimate, shared_at: sharedAt },
                  }
                : current,
            )
          }
        />

        <Section label="Next">
          <View style={styles.actions}>
            {contract ? (
              <Button
                title="Open the contract made from it"
                icon={FileText}
                variant="outline"
                onPress={() =>
                  navigation.navigate('Contract', { contractId: contract.id })
                }
              />
            ) : (
              <Button
                title="Make a contract from it"
                icon={FileText}
                variant="outline"
                onPress={() =>
                  navigation.navigate('ContractForm', {
                    ...forms,
                    estimateId,
                  })
                }
              />
            )}
            <Button
              title="Add a service request to it"
              icon={FilePen}
              variant="outline"
              onPress={() =>
                navigation.navigate('ServiceRequestForm', {
                  ...forms,
                  estimateId,
                })
              }
            />
            <Button
              title="Make a quote from it"
              icon={FileText}
              variant="outline"
              onPress={() =>
                navigation.navigate('QuoteForm', { ...forms, estimateId })
              }
            />
            {requests.map(request => (
              <Button
                key={request.id}
                title={`Service request ${request.title}`}
                variant="ghost"
                onPress={() =>
                  navigation.navigate('ServiceRequest', {
                    requestId: request.id,
                  })
                }
              />
            ))}
          </View>
        </Section>

        <AppText variant="small" color={colors.mutedForeground}>
          Last changed {formatDateTime(estimate.updated_at)}
        </AppText>
      </View>
    );
  }

  return (
    <Screen
      scroll
      header={
        <Header
          title="Estimate"
          right={
            estimate ? (
              <IconButton
                icon={SquarePen}
                label="Edit"
                onPress={() =>
                  navigation.navigate('EstimateForm', { ...forms, estimateId })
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
  flex: { flex: 1, gap: 2 },
  line: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
});

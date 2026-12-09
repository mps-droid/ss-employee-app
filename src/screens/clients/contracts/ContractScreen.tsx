import React, { useCallback, useState, type ReactNode } from 'react';
import { Linking, RefreshControl, StyleSheet, View } from 'react-native';
import {
  Building,
  CalendarDays,
  ExternalLink,
  FileText,
  Info,
  Mail,
  MapPin,
  Receipt,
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
  Notice,
  Screen,
  Section,
  StatusPill,
} from '../../../components';
import {
  documentStatusDisplay,
  isAwaitingSignature,
  isDraftDocument,
} from '../../../constants/documents';
import { useCapabilities } from '../../../hooks/useSession';
import useLoad from '../../../hooks/useLoad';
import type { RootScreenProps } from '../../../navigation/types';
import { colors, space } from '../../../theme';
import { confirm } from '../../../utils/confirm';
import { formatDate, formatDateTime, formatTime } from '../../../utils/date';
import { errorMessage, notify } from '../../../utils/feedback';
import type { Contract } from '../../../types/contracts';
import { formatMoney } from '../../../utils/money';
import ShareControl from '../common/ShareControl';

const open = (url: string) =>
  Linking.openURL(url).catch(() => notify.error('Could not open that.'));

/** One contract agreement: the parties, the price, where signing stands, and its copies. */
export default function ContractScreen({
  navigation,
  route,
}: RootScreenProps<'Contract'>) {
  const { contractId } = route.params;
  const can = useCapabilities();
  const [resending, setResending] = useState(false);

  const load = useCallback(async () => {
    const { data } = await api.get<Contract>(endpoints.contract(contractId));
    return data;
  }, [contractId]);
  const { data, setData, loading, refreshing, error, refresh, retry, reload } =
    useLoad(load, { fallback: 'Could not load this contract.' });

  const contract = data;
  const clientName =
    contract?.client_name || contract?.client_company_name || undefined;

  const resend = async () => {
    const ok = await confirm({
      title: 'Send the signing email again?',
      message: `DocuSign emails ${
        contract?.client_email || 'the client'
      } the copy that is waiting for their signature.`,
      action: 'Send again',
    });
    if (!ok) {
      return;
    }
    setResending(true);
    try {
      const { message } = await api.post(
        endpoints.resendContract(contractId),
        {},
        { timeout: SENDING_TIMEOUT_MS },
      );
      notify.success(message || 'The signing email was sent again.');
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
  } else if (error || !contract) {
    body = (
      <EmptyState
        icon={FileText}
        title="Couldn’t load this contract"
        message={error || 'It isn’t available.'}
        actionLabel="Try again"
        onAction={retry}
      />
    );
  } else {
    const status = documentStatusDisplay(contract.status);
    const draft = isDraftDocument(contract.status);
    const { signed_file_url: signedUrl, file_url: sentUrl } = contract;
    const answers =
      contract.service_start_date ||
      contract.service_start_time ||
      contract.service_days ||
      contract.payment_method;
    body = (
      <View style={styles.stack}>
        <View style={styles.titleBlock}>
          <View style={styles.pills}>
            <StatusPill label={status.label} tone={status.tone} />
          </View>
          <AppText variant="title">
            {contract.client_company_name || `Contract ${contract.id}`}
          </AppText>
          <AppText variant="heading">
            {formatMoney(contract.total_monthly_price, 'No price yet')}
            {contract.total_monthly_price !== null ? ' a month' : ''}
          </AppText>
        </View>

        {draft ? (
          <Notice tone="info">
            Made when the client signed their estimate. Open Edit, check the
            price and date, and save to make the PDF and send it to sign.
          </Notice>
        ) : null}

        <Card style={styles.card}>
          <InfoRow
            icon={Building}
            label="Legal name"
            value={contract.client_legal_name}
          />
          <InfoRow
            icon={UserRound}
            label="Representative"
            value={contract.client_representative}
          />
          <InfoRow
            icon={Mail}
            label="Signer"
            value={[contract.client_name, contract.client_email]
              .filter(Boolean)
              .join('\n')}
          />
          <InfoRow
            icon={MapPin}
            label="Service address"
            value={contract.service_address}
          />
          <InfoRow
            icon={CalendarDays}
            label="Contract date"
            value={formatDate(contract.contract_date)}
          />
          <InfoRow
            icon={FileText}
            label="Made from"
            value={
              contract.estimate_id ? `Estimate ${contract.estimate_id}` : ''
            }
          />
          <InfoRow
            icon={Info}
            label="Sent"
            value={contract.sent_at ? formatDateTime(contract.sent_at) : ''}
          />
          <InfoRow
            icon={Info}
            label="Signed"
            value={contract.signed_at ? formatDateTime(contract.signed_at) : ''}
          />
        </Card>

        {answers ? (
          <Section label="What the client filled in">
            <Card style={styles.card}>
              <InfoRow
                icon={CalendarDays}
                label="Service starts"
                value={[
                  formatDate(
                    contract.service_start_date,
                    contract.service_start_date || '',
                  ),
                  contract.service_start_time
                    ? formatTime(contract.service_start_time) ||
                      contract.service_start_time
                    : '',
                ]
                  .filter(Boolean)
                  .join(' at ')}
              />
              <InfoRow
                icon={Info}
                label="Service days"
                value={contract.service_days}
              />
              <InfoRow
                icon={Receipt}
                label="Pays by"
                value={contract.payment_method}
              />
            </Card>
          </Section>
        ) : null}

        <View style={styles.actions}>
          {signedUrl ? (
            <Button
              title="Open the signed copy"
              icon={ExternalLink}
              variant="outline"
              onPress={() => open(signedUrl)}
            />
          ) : null}
          {sentUrl ? (
            <Button
              title="Open the copy sent"
              icon={ExternalLink}
              variant="outline"
              onPress={() => open(sentUrl)}
            />
          ) : null}
          {isAwaitingSignature(contract.status) ? (
            <Button
              title="Send the signing email again"
              icon={Send}
              variant="outline"
              loading={resending}
              onPress={resend}
            />
          ) : null}
          {can.bdm && !draft ? (
            <Button
              title="Make an invoice"
              icon={Receipt}
              variant="outline"
              onPress={() =>
                navigation.navigate('InvoiceForm', {
                  clientId: contract.user_id,
                  clientName,
                  contractId,
                })
              }
            />
          ) : null}
        </View>

        <ShareControl
          sharedAt={contract.shared_at}
          shareUrl={endpoints.shareContract(contractId)}
          unshareUrl={endpoints.unshareContract(contractId)}
          noun="this contract"
          notice="The client gets a notice in their app and an email."
          onChanged={sharedAt => setData({ ...contract, shared_at: sharedAt })}
        />

        <AppText variant="small" color={colors.mutedForeground}>
          Last changed {formatDateTime(contract.updated_at)}
        </AppText>
      </View>
    );
  }

  return (
    <Screen
      scroll
      header={
        <Header
          title="Contract"
          right={
            contract ? (
              <IconButton
                icon={SquarePen}
                label="Edit"
                onPress={() =>
                  navigation.navigate('ContractForm', {
                    clientId: contract.user_id,
                    clientName,
                    contractId,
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

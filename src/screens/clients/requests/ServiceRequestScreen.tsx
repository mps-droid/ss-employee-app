import React, { useCallback, type ReactNode } from 'react';
import { Linking, RefreshControl, StyleSheet, View } from 'react-native';
import {
  CalendarDays,
  ExternalLink,
  FileText,
  Info,
  MapPin,
  SquarePen,
  UserRound,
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
import {
  documentStatusDisplay,
  refTypeName,
} from '../../../constants/documents';
import useLoad from '../../../hooks/useLoad';
import type { RootScreenProps } from '../../../navigation/types';
import { colors, space } from '../../../theme';
import type { ServiceRequest } from '../../../types/sales';
import { formatDate, formatDateTime } from '../../../utils/date';
import { notify } from '../../../utils/feedback';
import LineItems, { lineFromApi } from '../common/LineItems';
import ShareControl from '../common/ShareControl';

const open = (url: string) =>
  Linking.openURL(url).catch(() => notify.error('Could not open that.'));

const noop = () => {};

/** One service request: where it stands, who it's for, its lines, and its signed copy. */
export default function ServiceRequestScreen({
  navigation,
  route,
}: RootScreenProps<'ServiceRequest'>) {
  const { requestId } = route.params;

  const load = useCallback(async () => {
    const { data } = await api.get<ServiceRequest>(
      endpoints.serviceRequest(requestId),
    );
    return data;
  }, [requestId]);
  const { data, setData, loading, refreshing, error, refresh, retry } = useLoad(
    load,
    { fallback: 'Could not load this service request.' },
  );

  const request = data;
  const clientId = request?.user_id || request?.client?.id;
  const title = request?.ref_no
    ? `Service request ${request.ref_no}`
    : 'Service request';

  let body: ReactNode;
  if (loading) {
    body = <Loader fill label="Loading…" />;
  } else if (error || !request) {
    body = (
      <EmptyState
        icon={FileText}
        title="Couldn’t load this service request"
        message={error || 'It isn’t available.'}
        actionLabel="Try again"
        onAction={retry}
      />
    );
  } else {
    const status = documentStatusDisplay(request.status);
    const payment = documentStatusDisplay(request.payment_status);
    const job = documentStatusDisplay(request.job_status);
    const parent = request.estimate_id
      ? `Estimate ${request.estimate_id}`
      : request.quote_id
      ? `Quote ${request.quote_id}`
      : '';
    const signedUrl = request.signed_file_url;
    body = (
      <View style={styles.stack}>
        <View style={styles.titleBlock}>
          <View style={styles.pills}>
            <StatusPill label={status.label} tone={status.tone} />
            {request.payment_status ? (
              <StatusPill label={payment.label} tone={payment.tone} />
            ) : null}
            {request.job_status ? (
              <StatusPill label={job.label} tone={job.tone} />
            ) : null}
          </View>
          <AppText variant="title">{title}</AppText>
          {request.ref_type ? (
            <AppText variant="small">{refTypeName(request.ref_type)}</AppText>
          ) : null}
        </View>

        {request.joined ? (
          <Notice tone="info">
            Its lines went into {parent.toLowerCase()}, which went to the client
            in its place.
          </Notice>
        ) : null}

        <Card style={styles.card}>
          <InfoRow
            icon={UserRound}
            label="Client"
            value={request.client?.name || request.client?.email}
          />
          <InfoRow
            icon={MapPin}
            label="To"
            value={[
              request.to_company_name,
              request.address_1,
              request.address_2,
            ]
              .filter(Boolean)
              .join('\n')}
          />
          <InfoRow
            icon={CalendarDays}
            label="Date"
            value={formatDate(request.date, request.date || '')}
          />
          <InfoRow
            icon={CalendarDays}
            label="Due date"
            value={formatDate(request.due_date, request.due_date || '')}
          />
          <InfoRow
            icon={Info}
            label="Service days"
            value={request.service_days}
          />
          <InfoRow icon={FileText} label="Adds to" value={parent} />
          <InfoRow
            icon={Info}
            label="Sent"
            value={request.sent_at ? formatDateTime(request.sent_at) : ''}
          />
          <InfoRow
            icon={Info}
            label="Signed"
            value={request.signed_at ? formatDateTime(request.signed_at) : ''}
          />
        </Card>

        {signedUrl ? (
          <Button
            title="Open the signed copy"
            icon={ExternalLink}
            variant="outline"
            onPress={() => open(signedUrl)}
          />
        ) : null}

        <LineItems
          lines={(request.items || []).map(lineFromApi)}
          onChange={noop}
          editable={false}
        />

        <ShareControl
          sharedAt={request.shared_at}
          shareUrl={endpoints.shareServiceRequest(requestId)}
          unshareUrl={endpoints.unshareServiceRequest(requestId)}
          noun="this service request"
          notice="The client gets a notice in their app and an email."
          onChanged={sharedAt => setData({ ...request, shared_at: sharedAt })}
        />

        <AppText variant="small" color={colors.mutedForeground}>
          Last changed {formatDateTime(request.updated_at)}
        </AppText>
      </View>
    );
  }

  return (
    <Screen
      scroll
      header={
        <Header
          title="Service request"
          right={
            request && clientId ? (
              <IconButton
                icon={SquarePen}
                label="Edit"
                onPress={() =>
                  navigation.navigate('ServiceRequestForm', {
                    clientId,
                    clientName: request.client?.name,
                    requestId,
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
});

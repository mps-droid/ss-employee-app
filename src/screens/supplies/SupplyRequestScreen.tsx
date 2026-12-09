import React, { useCallback, useState } from 'react';
import { Alert, RefreshControl, StyleSheet, View } from 'react-native';
import {
  Ban,
  CalendarDays,
  CircleCheck,
  FileText,
  MapPin,
  PackageOpen,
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
  InfoRow,
  Loader,
  PhotoGrid,
  Screen,
  Section,
  Sheet,
  StatusPill,
  TextField,
} from '../../components';
import { supplyStatusDisplay } from '../../constants/statuses';
import useLoad from '../../hooks/useLoad';
import type { RootScreenProps } from '../../navigation/types';
import { colors, space } from '../../theme';
import type { SupplyRequest } from '../../types/supplies';
import { confirm } from '../../utils/confirm';
import { formatDateTime, formatDay } from '../../utils/date';
import { errorMessage, notify } from '../../utils/feedback';
import { visitAddress } from '../visits/visitText';
import { kindLabel } from './SupplyCard';

const MAX_QUANTITY = 10000;

interface StepProps {
  title: string;
  who?: string | null;
  when?: string | null;
  note?: string | null;
}

const Step = ({ title, who, when, note }: StepProps) => (
  <View style={styles.step}>
    <AppText variant="bodyStrong">{title}</AppText>
    {who || when ? (
      <AppText variant="small">
        {[who, when ? formatDateTime(when) : ''].filter(Boolean).join(' · ')}
      </AppText>
    ) : null}
    {note ? <AppText variant="body">“{note}”</AppText> : null}
  </View>
);

/**
 * One request: what was asked, the office's answer, and the receipt. The person who asked can
 * cancel it while it waits (can_cancel); the visit's supervisor (or, with no supervisor, the
 * person who asked) marks a granted request received (can_receive), with a note when fewer
 * arrived than were granted.
 */
export default function SupplyRequestScreen({
  navigation,
  route,
}: RootScreenProps<'SupplyRequest'>) {
  const { requestId } = route.params;
  const [busy, setBusy] = useState<'cancel' | 'receive' | null>(null);
  const [receiving, setReceiving] = useState(false);
  const [count, setCount] = useState('');
  const [note, setNote] = useState('');
  const [fieldError, setFieldError] = useState('');

  const load = useCallback(async () => {
    const { data } = await api.get<SupplyRequest>(
      endpoints.supplyRequest(requestId),
    );
    return data;
  }, [requestId]);
  const { data, setData, loading, refreshing, error, refresh, retry } = useLoad(
    load,
    { fallback: 'Could not load the request.' },
  );
  const request = data;

  const cancel = async () => {
    const go = await confirm({
      title: 'Cancel this request?',
      message: 'The office won’t send these items.',
      action: 'Cancel request',
      destructive: true,
    });
    if (!go) {
      return;
    }
    setBusy('cancel');
    try {
      const { data: next } = await api.post<SupplyRequest>(
        endpoints.cancelSupplyRequest(requestId),
        {},
      );
      if (next) {
        setData(next);
      }
      notify.success('Request cancelled');
    } catch (e) {
      Alert.alert('Couldn’t cancel the request', errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const openReceipt = () => {
    setCount(String(request?.granted_quantity ?? ''));
    setNote('');
    setFieldError('');
    setReceiving(true);
  };

  const granted = Number(request?.granted_quantity ?? 0);
  const received = count.trim() === '' ? NaN : Number(count);
  const short = Number.isInteger(received) && received < granted;

  const saveReceipt = async () => {
    if (
      !Number.isInteger(received) ||
      received < 0 ||
      received > Math.min(granted, MAX_QUANTITY)
    ) {
      setFieldError(`Enter a whole number from 0 to ${granted}.`);
      return;
    }
    if (short && !note.trim()) {
      setFieldError(
        `Say in the note what happened to the ${
          granted - received
        } that didn’t arrive.`,
      );
      return;
    }
    setFieldError('');
    setBusy('receive');
    try {
      const { data: next } = await api.post<SupplyRequest>(
        endpoints.receiveSupplyRequest(requestId),
        { received_quantity: received, note: note.trim() || null },
      );
      if (next) {
        setData(next);
      }
      setReceiving(false);
      notify.success('Receipt saved');
    } catch (e) {
      Alert.alert('Couldn’t save the receipt', errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  let body;
  if (loading) {
    body = <Loader fill label="Loading the request…" />;
  } else if (error || !request) {
    body = (
      <EmptyState
        icon={PackageOpen}
        title="Couldn’t load the request"
        message={error || 'This request is not available.'}
        actionLabel="Try again"
        onAction={retry}
      />
    );
  } else {
    const status = supplyStatusDisplay(request.status);
    const visit = request.visit;
    body = (
      <View style={styles.stack}>
        <View style={styles.titleBlock}>
          <View style={styles.pills}>
            <StatusPill label={status.label} tone={status.tone} />
            <StatusPill label={kindLabel(request.kind)} tone="neutral" />
          </View>
          <AppText variant="title">
            {request.item?.name || 'Item'} × {request.quantity}
          </AppText>
          {!request.item?.id ? (
            <AppText variant="small">
              Named by hand, not on the office’s list.
            </AppText>
          ) : null}
        </View>

        {visit ? (
          <Card
            style={styles.card}
            onPress={() => navigation.navigate('Visit', { visitId: visit.id })}
            accessibilityLabel="Open the visit"
          >
            <InfoRow
              icon={CalendarDays}
              label="Visit"
              value={[visit.title, formatDay(visit.date)]
                .filter(Boolean)
                .join(' · ')}
            />
            <InfoRow
              icon={UserRound}
              label="Client"
              value={visit.client?.name || visit.guest?.name}
            />
            <InfoRow
              icon={MapPin}
              label="Address"
              value={visitAddress(visit)}
            />
          </Card>
        ) : null}

        <Section label="What happened">
          <Card style={styles.card}>
            <Step
              title={`Asked for ${request.quantity}`}
              who={request.mine ? 'You' : request.requested_by?.name}
              when={request.requested_at}
              note={request.note}
            />
            {request.answered_at ? (
              <Step
                title={
                  request.status === 'declined'
                    ? 'Declined by the office'
                    : `Granted ${request.granted_quantity ?? request.quantity}`
                }
                who={request.answered_by?.name}
                when={request.answered_at}
                note={request.answer_note}
              />
            ) : null}
            {request.cancelled_at ? (
              <Step title="Cancelled" when={request.cancelled_at} />
            ) : null}
            {request.received_at ? (
              <Step
                title={`${request.received_quantity ?? 0} arrived`}
                who={request.received_by?.name}
                when={request.received_at}
                note={request.receipt_note}
              />
            ) : null}
            {request.status === 'waiting' ? (
              <AppText variant="small">
                Waiting for the office’s answer.
              </AppText>
            ) : null}
          </Card>
        </Section>

        {request.images?.length ? (
          <Section label="Photos">
            <PhotoGrid uris={request.images.map(image => image.url)} />
          </Section>
        ) : null}

        {request.can_receive ? (
          <Button
            title="Mark received"
            icon={CircleCheck}
            onPress={openReceipt}
            disabled={!!busy}
          />
        ) : null}
        {request.can_cancel ? (
          <Button
            title="Cancel request"
            icon={Ban}
            variant="danger"
            onPress={cancel}
            loading={busy === 'cancel'}
            disabled={!!busy}
          />
        ) : null}
      </View>
    );
  }

  return (
    <Screen
      scroll
      header={<Header title="Request" />}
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
        visible={receiving}
        title="What arrived?"
        onClose={() => setReceiving(false)}
        footer={
          <Button
            title="Save receipt"
            icon={FileText}
            onPress={saveReceipt}
            loading={busy === 'receive'}
          />
        }
      >
        <AppText variant="body">
          The office granted {granted}. Enter how many arrived.
        </AppText>
        <TextField
          label="How many arrived"
          value={count}
          onChangeText={value => setCount(value.replace(/\D/g, ''))}
          keyboardType="number-pad"
          maxLength={5}
          error={fieldError}
        />
        <TextField
          label={short ? 'What happened to the rest' : 'Note (optional)'}
          value={note}
          onChangeText={setNote}
          multiline
          maxLength={2000}
          placeholder={short ? 'Required when fewer arrived' : 'Optional'}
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
  step: { gap: 2 },
});

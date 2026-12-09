import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { StyleSheet, View } from 'react-native';
import { FileText, Send } from '../../../components/icons';
import { SENDING_TIMEOUT_MS, api } from '../../../api/client';
import { endpoints } from '../../../api/endpoints';
import {
  AppText,
  Button,
  ChipGroup,
  DateField,
  EmptyState,
  Header,
  Loader,
  Notice,
  PickerField,
  Screen,
  SignatureField,
  TextField,
} from '../../../components';
import { REF_TYPES, isSigned, savingNote } from '../../../constants/documents';
import useLoad from '../../../hooks/useLoad';
import type { RootScreenProps } from '../../../navigation/types';
import { colors, space, type Tone } from '../../../theme';
import type { ClientFlow } from '../../../types/clients';
import type { NextRef, ServiceRequest } from '../../../types/sales';
import { confirm } from '../../../utils/confirm';
import {
  fromApiDate,
  readApiDate,
  toApiDate,
  todayInEastern,
} from '../../../utils/date';
import { errorMessage, notify } from '../../../utils/feedback';
import { parseAmount } from '../../../utils/money';
import LineItems, {
  blankLine,
  formLinesTotal,
  lineFromApi,
  lineToApi,
  type FormLine,
} from '../common/LineItems';
import {
  addressLines,
  addsToBody,
  addsToNote,
  addsToOptions,
  mayHaveSaved,
  primaryAddress,
  warnMaybeSaved,
} from '../common/sending';

const REF_OPTIONS = REF_TYPES.map(type => ({
  value: type.value,
  label: type.value,
  accessibilityLabel: `${type.value}, ${type.description}`,
}));

/** The form, each field as typed. */
interface RequestFormValues {
  ref_type: string | null;
  ref_no: string;
  service_days: string;
  due_date: string;
  date: string;
  to_company_name: string;
  address_1: string;
  address_2: string;
  items: FormLine[];
  signature: string;
  /** What a new request adds to: "estimate:12", "quote:7", or nothing. */
  addsTo: string | null;
}

type FormErrors = Partial<Record<keyof RequestFormValues, string>>;

interface Loaded {
  request: ServiceRequest | null;
  flow: ClientFlow | null;
}

const emptyForm: RequestFormValues = {
  ref_type: null,
  ref_no: '',
  service_days: '',
  due_date: '',
  date: '',
  to_company_name: '',
  address_1: '',
  address_2: '',
  items: [],
  signature: '',
  addsTo: null,
};

/**
 * A service request for one of the employee's clients: extra work, priced line by line, that
 * the client signs. Saving a new one sends it through DocuSign, or adds its lines to the
 * estimate or quote it was made for; saving an edit sends it again. Params: clientId and
 * clientName; requestId to edit one; estimateId or quoteId to start it for that document.
 */
export default function ServiceRequestFormScreen({
  navigation,
  route,
}: RootScreenProps<'ServiceRequestForm'>) {
  const { clientId, clientName, requestId, estimateId, quoteId } =
    route.params || {};
  const editing = !!requestId;
  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState<FormErrors>({});
  const [sending, setSending] = useState(false);
  const refEdited = useRef(false);
  const filled = useRef(false);

  const load = useCallback(async (): Promise<Loaded> => {
    if (editing) {
      const { data } = await api.get<ServiceRequest>(
        endpoints.serviceRequest(requestId),
      );
      return { request: data, flow: null };
    }
    if (clientId === undefined) {
      // A new request is always opened for a client.
      throw new Error('No client for the service request.');
    }
    const { data } = await api.get<ClientFlow>(endpoints.clientFlow(clientId));
    return { request: null, flow: data };
  }, [editing, requestId, clientId]);

  const { data, loading, error, retry } = useLoad(load, {
    fallback: 'Could not load the service request.',
    onFocus: false,
  });
  const request = data?.request;
  const flow = data?.flow;

  // Fill the form once, from the request being edited or from the client.
  useEffect(() => {
    if (!data || filled.current) {
      return;
    }
    filled.current = true;
    if (request) {
      refEdited.current = true;
      setForm({
        ref_type: request.ref_type || null,
        ref_no: request.ref_no || '',
        service_days: request.service_days || '',
        due_date: readApiDate(request.due_date),
        date: readApiDate(request.date) || todayInEastern(),
        to_company_name: request.to_company_name || '',
        address_1: request.address_1 || '',
        address_2: request.address_2 || '',
        items: (request.items || []).map(lineFromApi),
        signature: request.signature || '',
        addsTo: null,
      });
      return;
    }
    const { line1, line2 } = addressLines(primaryAddress(flow?.addresses));
    setForm({
      ...emptyForm,
      date: todayInEastern(),
      to_company_name: flow?.client?.name || clientName || '',
      address_1: line1,
      address_2: line2,
      items: [blankLine()],
      addsTo: estimateId
        ? `estimate:${estimateId}`
        : quoteId
        ? `quote:${quoteId}`
        : null,
    });
  }, [data, request, flow, clientName, estimateId, quoteId]);

  const set = <K extends keyof RequestFormValues>(
    field: K,
    value: RequestFormValues[K],
  ) => {
    setForm(current => ({ ...current, [field]: value }));
    setErrors(current => ({ ...current, [field]: '' }));
  };

  // A new reference type suggests the next number, until the number is typed by hand.
  const pickRefType = async (value: string) => {
    set('ref_type', value);
    if (!value || refEdited.current) {
      return;
    }
    try {
      const { data: next } = await api.get<NextRef>(
        endpoints.serviceRequestNextRef,
        {
          ref_type: value,
        },
      );
      if (!refEdited.current && next?.ref_no) {
        setForm(current =>
          current.ref_type === value
            ? { ...current, ref_no: next.ref_no }
            : current,
        );
      }
    } catch {
      // The number can still be typed; the server makes one when it's left empty.
    }
  };

  const validate = () => {
    const found: FormErrors = {};
    if (!form.ref_type) {
      found.ref_type = 'Choose the kind of work.';
    }
    if (editing && !form.ref_no.trim()) {
      found.ref_no = 'Enter the reference number.';
    }
    if (!form.service_days.trim()) {
      found.service_days = 'Say when the work gets done.';
    }
    if (!form.due_date) {
      found.due_date = 'Choose the due date.';
    }
    if (!form.date) {
      found.date = 'Choose the date.';
    }
    if (!form.to_company_name.trim()) {
      found.to_company_name = 'Enter who it’s for.';
    }
    if (!form.address_1.trim()) {
      found.address_1 = 'Enter the first address line.';
    }
    if (!form.items.length) {
      found.items = 'Add at least one line.';
    } else if (form.items.some(line => !line.frequency)) {
      found.items = 'Choose how often for every line.';
    } else if (
      form.items.some(line => !((parseAmount(line.unit_price) ?? 0) > 0))
    ) {
      found.items = 'Give every line a price.';
    } else if (formLinesTotal(form.items) <= 0) {
      found.items = 'The total must be more than $0.';
    }
    if (!form.signature) {
      found.signature = 'Add your signature.';
    }
    setErrors(found);
    return !Object.keys(found).length;
  };

  const send = async () => {
    if (sending) {
      return;
    }
    if (!validate()) {
      notify.error('Check the highlighted fields.');
      return;
    }
    if (
      editing &&
      !request?.joined &&
      isSigned(request?.status) &&
      !(await confirm({
        title: 'Send a new copy?',
        message:
          'The client already signed this service request. Saving sends them a new copy, and it waits for their signature again.',
        action: 'Save and send',
      }))
    ) {
      return;
    }
    const body = {
      user_id: editing ? request?.user_id || request?.client?.id : clientId,
      ref_type: form.ref_type,
      ref_no: form.ref_no.trim(),
      service_days: form.service_days.trim(),
      due_date: form.due_date,
      date: form.date,
      to_company_name: form.to_company_name.trim(),
      address_1: form.address_1.trim(),
      address_2: form.address_2.trim(),
      items: form.items.map(line => lineToApi(line)),
      signature: form.signature,
      ...(editing ? {} : addsToBody(form.addsTo)),
    };
    setSending(true);
    try {
      const { message } = editing
        ? await api.put(endpoints.serviceRequest(requestId), body, {
            timeout: SENDING_TIMEOUT_MS,
          })
        : await api.post(endpoints.serviceRequests, body, {
            timeout: SENDING_TIMEOUT_MS,
          });
      notify.success(
        message ||
          (editing ? 'Service request updated.' : 'Service request sent.'),
      );
      navigation.goBack();
    } catch (e) {
      if (mayHaveSaved(e)) {
        warnMaybeSaved(e, 'service request', () => navigation.goBack());
      } else {
        notify.error(
          errorMessage(e, 'Could not send the service request. Try again.'),
        );
      }
    } finally {
      setSending(false);
    }
  };

  const title = editing ? 'Edit service request' : 'New service request';
  let body: ReactNode;
  if (loading) {
    body = <Loader fill label="Loading…" />;
  } else if (error) {
    body = (
      <EmptyState
        icon={FileText}
        title="Couldn’t open the form"
        message={error}
        actionLabel="Try again"
        onAction={retry}
      />
    );
  } else {
    const note: { tone: Tone; text: string } = editing
      ? request?.joined
        ? {
            tone: 'info',
            text: `Its lines are part of ${
              request.estimate_id ? 'an estimate' : 'a quote'
            }: saving updates them there, and that document goes to the client again. The address lines stay as they were.`,
          }
        : savingNote(request?.status)
      : { tone: 'info', text: addsToNote(form.addsTo, flow) };
    body = (
      <View style={styles.form}>
        <AppText variant="small">For {clientName || 'this client'}</AppText>
        {!editing ? (
          <PickerField
            label="Adds to"
            title="What it adds to"
            options={addsToOptions(flow)}
            value={form.addsTo}
            onChange={value => set('addsTo', value)}
            allowNone
            noneLabel="Nothing: it goes out on its own"
            placeholder="Nothing: it goes out on its own"
            emptyText="This client has no estimates or quotes yet."
          />
        ) : null}
        <Notice tone={note.tone}>{note.text}</Notice>

        <ChipGroup
          title="Kind of work"
          options={REF_OPTIONS}
          value={form.ref_type}
          onChange={pickRefType}
        />
        {errors.ref_type ? (
          <AppText
            variant="small"
            color={colors.destructive}
            style={styles.error}
          >
            {errors.ref_type}
          </AppText>
        ) : null}
        <TextField
          label="Reference #"
          value={form.ref_no}
          onChangeText={value => {
            refEdited.current = true;
            set('ref_no', value);
          }}
          autoCapitalize="characters"
          placeholder={editing ? '' : 'Made for you when left empty'}
          error={errors.ref_no}
        />
        <TextField
          label="Service days"
          value={form.service_days}
          onChangeText={value => set('service_days', value)}
          placeholder="e.g. 2 Business Days, Same Day"
          error={errors.service_days}
        />
        <View style={styles.row}>
          <DateField
            label="Date"
            value={fromApiDate(form.date)}
            onChange={value => set('date', toApiDate(value))}
            error={errors.date}
            style={styles.flex}
          />
          <DateField
            label="Due date"
            value={fromApiDate(form.due_date)}
            onChange={value => set('due_date', toApiDate(value))}
            error={errors.due_date}
            style={styles.flex}
          />
        </View>

        <TextField
          label="To"
          value={form.to_company_name}
          onChangeText={value => set('to_company_name', value)}
          placeholder="Company name"
          error={errors.to_company_name}
        />
        <TextField
          label="Address line 1"
          value={form.address_1}
          onChangeText={value => set('address_1', value)}
          editable={!request?.joined}
          error={errors.address_1}
        />
        <TextField
          label="Address line 2"
          value={form.address_2}
          onChangeText={value => set('address_2', value)}
          editable={!request?.joined}
        />

        <LineItems
          lines={form.items}
          onChange={items => set('items', items)}
          error={errors.items}
        />

        <SignatureField
          value={form.signature}
          onChange={value => set('signature', value)}
          error={errors.signature}
        />
      </View>
    );
  }

  return (
    <Screen
      keyboard
      header={<Header title={title} />}
      footer={
        !loading && !error ? (
          <Button
            title={editing ? 'Save and send' : 'Send'}
            icon={Send}
            onPress={send}
            loading={sending}
          />
        ) : null
      }
    >
      {body}
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.lg },
  row: { flexDirection: 'row', gap: space.sm },
  flex: { flex: 1 },
  error: { marginTop: -space.sm },
});

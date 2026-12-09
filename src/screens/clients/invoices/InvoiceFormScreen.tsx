import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { StyleSheet, View } from 'react-native';
import { Receipt, Save } from '../../../components/icons';
import { SENDING_TIMEOUT_MS, api, readItems } from '../../../api/client';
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
  Section,
  SignatureField,
  TextField,
} from '../../../components';
import {
  DEFAULT_DEPOSIT_PERCENTAGE,
  RECURRING_FREQUENCIES,
  REF_TYPES,
  TERMS_LOCKED_STAGES,
} from '../../../constants/documents';
import useLoad from '../../../hooks/useLoad';
import type { RootScreenProps } from '../../../navigation/types';
import { colors, space } from '../../../theme';
import type { Address } from '../../../types/common';
import type {
  ContractInvoiceDraft,
  Invoice,
  InvoiceNextRef,
} from '../../../types/invoices';
import {
  formatDate,
  fromApiDate,
  readApiDate,
  toApiDate,
  todayInEastern,
} from '../../../utils/date';
import { errorMessage, notify } from '../../../utils/feedback';
import { formatMoney, parseAmount, roundMoney } from '../../../utils/money';
import LineItems, {
  blankLine,
  formLinesTotal,
  lineFromApi,
  lineToApi,
  type FormLine,
} from '../common/LineItems';
import { addressLines, mayHaveSaved, warnMaybeSaved } from '../common/sending';

const REF_OPTIONS = REF_TYPES.map(type => ({
  value: type.value,
  label: type.value,
  accessibilityLabel: `${type.value}, ${type.description}`,
}));
const YES_NO = [
  { value: false, label: 'No' },
  { value: true, label: 'Yes' },
];
const BALANCE_DATE_LOCKED_STAGES = ['BALANCE_PENDING', 'COMPLETED'];

// Dates kept as text may be in an older format; anything unreadable starts empty.
const asDate = readApiDate;

interface InvoiceForm {
  ref_type: string | null;
  ref_preview: string;
  custom_ref_no: string;
  useCustomRef: boolean;
  invoice_date: string;
  billing_date: string;
  service_start: string;
  service_end: string;
  due_date: string;
  to_company_name: string;
  address_1: string;
  address_2: string;
  event_name: string;
  is_recurring: boolean;
  recurring_frequency: string;
  recurring_end_date: string;
  recurring_max_occurrences: string;
  deposit_required: boolean;
  deposit_percentage: string;
  balance_date: string;
  items: FormLine[];
  signature: string;
}

// The fields can have errors, and so can the repeat settings as a whole.
type FormErrors = Partial<Record<keyof InvoiceForm | 'recurring', string>>;

// The invoice being edited, or a new one's draft from its contract, and the client's addresses.
interface Loaded {
  invoice: Invoice | null;
  draft: ContractInvoiceDraft | null;
  addresses: Address[];
}

const blankForm = (): InvoiceForm => ({
  ref_type: null,
  ref_preview: '',
  custom_ref_no: '',
  useCustomRef: false,
  invoice_date: todayInEastern(),
  billing_date: '',
  service_start: '',
  service_end: '',
  due_date: '',
  to_company_name: '',
  address_1: '',
  address_2: '',
  event_name: '',
  is_recurring: false,
  recurring_frequency: 'MONTHLY',
  recurring_end_date: '',
  recurring_max_occurrences: '',
  deposit_required: false,
  deposit_percentage: String(DEFAULT_DEPOSIT_PERCENTAGE),
  balance_date: '',
  items: [blankLine()],
  signature: '',
});

// A saved invoice's values, for the form.
const formFromInvoice = (invoice: Invoice): InvoiceForm => {
  const recurring = invoice.recurring;
  const [start, end] = String(invoice.service_dates || '').split(' - ');
  return {
    ...blankForm(),
    ref_type: String(invoice.ref_no || '').match(/^[A-Za-z]+/)?.[0] || null,
    ref_preview: invoice.ref_no || '',
    custom_ref_no: invoice.custom_ref_no || '',
    useCustomRef: !!invoice.custom_ref_no,
    invoice_date: asDate(invoice.invoice_date),
    billing_date: asDate(invoice.billing_date),
    service_start: asDate(start),
    service_end: asDate(end),
    due_date: asDate(invoice.due_date),
    to_company_name: invoice.to_company_name || '',
    address_1: invoice.address_1 || '',
    address_2: invoice.address_2 || '',
    event_name: invoice.event_name || '',
    is_recurring: !!recurring && recurring.status !== 'CANCELLED',
    recurring_frequency: recurring?.frequency || 'MONTHLY',
    recurring_end_date: asDate(recurring?.end_date),
    recurring_max_occurrences:
      recurring?.max_occurrences !== null &&
      recurring?.max_occurrences !== undefined
        ? String(recurring.max_occurrences)
        : '',
    deposit_required: !!invoice.deposit_required,
    deposit_percentage: String(
      Number(invoice.deposit_percentage) || DEFAULT_DEPOSIT_PERCENTAGE,
    ),
    balance_date: asDate(invoice.balance_due_date),
    items: invoice.items?.length
      ? invoice.items.map(lineFromApi)
      : [blankLine()],
    signature: invoice.signature || '',
  };
};

// A new invoice for a contract, from the server's draft.
const formFromDraft = (draft: ContractInvoiceDraft): InvoiceForm => ({
  ...blankForm(),
  invoice_date: asDate(draft.invoice_date) || todayInEastern(),
  billing_date: asDate(draft.billing_date),
  service_start: asDate(draft.service_start),
  service_end: asDate(draft.service_end),
  due_date: asDate(draft.due_date),
  to_company_name: draft.to_company_name || '',
  address_1: draft.address_1 || '',
  address_2: draft.address_2 || '',
  is_recurring: !!draft.is_recurring,
  recurring_frequency: draft.recurring_frequency || 'MONTHLY',
  recurring_max_occurrences:
    draft.recurring_max_occurrences !== null &&
    draft.recurring_max_occurrences !== undefined
      ? String(draft.recurring_max_occurrences)
      : '',
  // Its one line is the contract's monthly price.
  items: draft.items?.length
    ? draft.items.map(item => ({ ...lineFromApi(item), frequency: 'Monthly' }))
    : [blankLine()],
});

// The server repeats an invoice for at most 6 months after its billing date.
const repeatLimit = (billingDate: string) => {
  const day = fromApiDate(billingDate);
  return day
    ? new Date(day.getFullYear(), day.getMonth() + 6, day.getDate())
    : undefined;
};

// The fields a new invoice and an edit share, as the server takes them.
const termsBody = (form: InvoiceForm) => ({
  custom_ref_no:
    form.useCustomRef && form.custom_ref_no.trim()
      ? form.custom_ref_no.trim()
      : null,
  billing_date: form.billing_date || null,
  service_start: form.service_start || null,
  service_end: form.service_end || null,
  due_date: form.due_date || null,
  invoice_date: form.invoice_date || null,
  to_company_name: form.to_company_name.trim(),
  address_1: form.address_1.trim(),
  address_2: form.address_2.trim(),
  event_name: form.event_name.trim() || null,
  is_recurring: form.is_recurring,
  recurring_frequency: form.is_recurring ? form.recurring_frequency : null,
  recurring_end_date: form.is_recurring
    ? form.recurring_end_date || null
    : null,
  recurring_max_occurrences: form.is_recurring
    ? parseAmount(form.recurring_max_occurrences)
    : null,
  deposit_required: form.deposit_required,
  deposit_percentage: form.deposit_required
    ? parseAmount(form.deposit_percentage) || DEFAULT_DEPOSIT_PERCENTAGE
    : null,
  balance_date: form.deposit_required ? form.balance_date || null : null,
  items: form.items.map(line =>
    lineToApi(line, { pricing: true, times: true }),
  ),
});

// Only what changed, for PATCH. The service dates go together: the server keeps them
// unless both come.
const changesOf = (form: InvoiceForm, original: InvoiceForm) => {
  const now: Record<string, unknown> = termsBody(form);
  const before: Record<string, unknown> = termsBody(original);
  const changes: Record<string, unknown> = {};
  Object.keys(now).forEach(key => {
    if (JSON.stringify(now[key]) !== JSON.stringify(before[key])) {
      changes[key] = now[key];
    }
  });
  if ('service_start' in changes || 'service_end' in changes) {
    changes.service_start = now.service_start;
    changes.service_end = now.service_end;
  }
  return changes;
};

/**
 * An invoice for one of a BDM's clients: who it's to, when it goes out and is due, its
 * lines, and whether it repeats or takes a deposit. A new invoice is emailed by itself at
 * 9:00 AM on its billing date. Params: clientId and clientName; invoiceId to edit one;
 * contractId to start from that contract.
 */
export default function InvoiceFormScreen({
  navigation,
  route,
}: RootScreenProps<'InvoiceForm'>) {
  const { clientId, clientName, invoiceId, contractId } = route.params || {};
  const editing = !!invoiceId;
  const [form, setForm] = useState(blankForm);
  const [errors, setErrors] = useState<FormErrors>({});
  const [sending, setSending] = useState(false);
  const original = useRef<InvoiceForm | null>(null);
  const filled = useRef(false);

  const load = useCallback(async (): Promise<Loaded> => {
    const [invoice, draft, addresses] = await Promise.all([
      invoiceId
        ? api
            .get<Invoice>(endpoints.invoice(invoiceId))
            .then(({ data }) => data)
        : null,
      !invoiceId && contractId
        ? api
            .get<ContractInvoiceDraft>(
              endpoints.contractInvoiceDraft(contractId),
            )
            .then(({ data }) => data)
        : null,
      api
        .get(endpoints.clientAddresses(clientId))
        .then(({ data }) => readItems<Address>(data))
        .catch((): Address[] => []),
    ]);
    return { invoice, draft, addresses };
  }, [invoiceId, contractId, clientId]);

  const { data, loading, error, retry } = useLoad(load, {
    fallback: 'Could not load the invoice.',
    onFocus: false,
  });
  const invoice = data?.invoice ?? null;
  const addresses = data?.addresses || [];

  useEffect(() => {
    if (!data || filled.current) {
      return;
    }
    filled.current = true;
    let next: InvoiceForm;
    if (data.invoice) {
      next = formFromInvoice(data.invoice);
      original.current = next;
    } else if (data.draft) {
      next = formFromDraft(data.draft);
    } else {
      const { line1, line2 } = addressLines(
        data.addresses.find(a => a.is_primary) || data.addresses[0],
      );
      next = {
        ...blankForm(),
        to_company_name: clientName || '',
        address_1: line1,
        address_2: line2,
      };
    }
    setForm(next);
  }, [data, clientName]);

  const set = <K extends keyof InvoiceForm>(
    field: K,
    value: InvoiceForm[K],
  ) => {
    setForm(current => ({ ...current, [field]: value }));
    setErrors(current => ({ ...current, [field]: '' }));
  };

  const pickRefType = async (value: string) => {
    set('ref_type', value);
    setForm(current => ({ ...current, ref_preview: '' }));
    if (!value) {
      return;
    }
    try {
      const { data: next } = await api.get<InvoiceNextRef>(
        endpoints.invoiceNextRef,
        { ref_type: value },
      );
      setForm(current =>
        current.ref_type === value
          ? { ...current, ref_preview: next?.ref_no || '' }
          : current,
      );
    } catch {
      // Only a preview: the server gives the number when it saves.
    }
  };

  const pickAddress = (id: number | null) => {
    const address = addresses.find(a => String(a.id) === String(id));
    if (!address) {
      return;
    }
    const { line1, line2 } = addressLines(address);
    setForm(current => ({ ...current, address_1: line1, address_2: line2 }));
  };

  const stage = invoice?.payment_stage ?? '';
  const termsLocked = editing && TERMS_LOCKED_STAGES.includes(stage);
  const balanceLocked = editing && BALANCE_DATE_LOCKED_STAGES.includes(stage);
  const total = formLinesTotal(form.items);
  const percent = parseAmount(form.deposit_percentage);
  const deposit =
    form.deposit_required && percent !== null && percent > 0 && percent < 100
      ? roundMoney((total * percent) / 100)
      : null;

  const validate = () => {
    const found: FormErrors = {};
    if (!editing) {
      if (!form.ref_type) {
        found.ref_type = 'Choose the kind of work.';
      }
      if (!form.billing_date) {
        found.billing_date = 'Choose the day it goes out.';
      }
      if (!form.service_start) {
        found.service_start = 'Choose the first day of service.';
      }
      if (!form.service_end) {
        found.service_end = 'Choose the last day of service.';
      }
      if (!form.due_date) {
        found.due_date = 'Choose the due date.';
      }
      if (!form.invoice_date) {
        found.invoice_date = 'Choose the invoice date.';
      }
      if (!form.to_company_name.trim()) {
        found.to_company_name = 'Enter who it’s to.';
      }
      if (!form.address_1.trim()) {
        found.address_1 = 'Enter the first address line.';
      }
    } else {
      if (!form.service_start !== !form.service_end) {
        found.service_end = 'Give both the first and last day of service.';
      }
      if (!form.to_company_name.trim()) {
        found.to_company_name = 'Enter who it’s to.';
      }
    }
    if (form.useCustomRef && !form.custom_ref_no.trim()) {
      found.custom_ref_no = 'Enter the reference, or turn it off.';
    }
    if (!form.items.length) {
      found.items = 'Add at least one line.';
    } else if (form.items.some(line => !line.frequency)) {
      found.items = 'Choose how often for every line.';
    } else if (total <= 0) {
      found.items = 'The total must be more than $0.';
    }
    if (form.is_recurring) {
      const times = parseAmount(form.recurring_max_occurrences);
      if (!form.recurring_end_date && times === null) {
        found.recurring = 'Choose an end date or a number of times.';
      } else if (
        times !== null &&
        (Number.isNaN(times) ||
          !Number.isInteger(times) ||
          times < 1 ||
          times > 10)
      ) {
        found.recurring = 'The number of times is from 1 to 10.';
      }
    }
    if (form.deposit_required) {
      if (
        percent === null ||
        Number.isNaN(percent) ||
        percent <= 0 ||
        percent >= 100
      ) {
        found.deposit_percentage = 'Enter a percentage between 0 and 100.';
      }
      if (!form.balance_date) {
        found.balance_date = 'Choose the day the balance is sent.';
      } else if (form.billing_date && form.balance_date <= form.billing_date) {
        found.balance_date = 'The balance goes out after the billing date.';
      }
    }
    setErrors(found);
    return !Object.keys(found).length;
  };

  const save = async () => {
    if (sending) {
      return;
    }
    if (!validate()) {
      notify.error('Check the highlighted fields.');
      return;
    }
    let body: Record<string, unknown>;
    if (editing) {
      // The form was filled from the invoice before it could be saved.
      body = changesOf(form, original.current ?? form);
      if (!Object.keys(body).length) {
        navigation.goBack();
        return;
      }
    } else {
      body = {
        ...termsBody(form),
        user_id: clientId,
        ...(contractId ? { contract_id: contractId } : {}),
        ref_type: form.ref_type,
        signature: form.signature || null,
      };
    }
    setSending(true);
    try {
      const { message } = editing
        ? await api.patch(endpoints.invoice(invoiceId), body, {
            timeout: SENDING_TIMEOUT_MS,
          })
        : await api.post(endpoints.invoices, body, {
            timeout: SENDING_TIMEOUT_MS,
          });
      notify.success(
        message || (editing ? 'Invoice updated.' : 'Invoice created.'),
      );
      navigation.goBack();
    } catch (e) {
      if (!editing && mayHaveSaved(e)) {
        warnMaybeSaved(e, 'invoice', () => navigation.goBack());
      } else {
        notify.error(errorMessage(e, 'Could not save the invoice. Try again.'));
      }
    } finally {
      setSending(false);
    }
  };

  let body: ReactNode;
  if (loading) {
    body = <Loader fill label="Loading…" />;
  } else if (error) {
    body = (
      <EmptyState
        icon={Receipt}
        title="Couldn’t open the invoice"
        message={error}
        actionLabel="Try again"
        onAction={retry}
      />
    );
  } else {
    body = (
      <View style={styles.form}>
        <AppText variant="small">For {clientName || 'this client'}</AppText>
        {editing ? (
          <Notice tone="info">
            If what the client sees changes while the first payment is still
            due, the invoice goes to them again on its billing date.
          </Notice>
        ) : (
          <Notice tone="info">
            It isn’t emailed now: it goes out by itself at 9:00 AM on the
            billing date, or when you send it from its page.
          </Notice>
        )}

        <Section label="Reference">
          <View style={styles.group}>
            {editing ? (
              <AppText variant="bodyStrong">{form.ref_preview || '–'}</AppText>
            ) : (
              <>
                <ChipGroup
                  title="Kind of work"
                  options={REF_OPTIONS}
                  value={form.ref_type}
                  onChange={pickRefType}
                />
                {errors.ref_type ? (
                  <AppText variant="small" color={colors.destructive}>
                    {errors.ref_type}
                  </AppText>
                ) : null}
                <AppText variant="small">
                  {form.ref_preview
                    ? `Its number will be ${form.ref_preview} or the next free one, given when it’s saved.`
                    : 'The number comes with the kind of work.'}
                </AppText>
              </>
            )}
            <ChipGroup
              title="Custom reference"
              options={YES_NO}
              value={form.useCustomRef}
              onChange={value => set('useCustomRef', value)}
            />
            {form.useCustomRef ? (
              <TextField
                label="Shown to the client instead"
                value={form.custom_ref_no}
                onChangeText={value => set('custom_ref_no', value)}
                autoCapitalize="characters"
                placeholder="e.g. RHK100"
                error={errors.custom_ref_no}
              />
            ) : null}
          </View>
        </Section>

        <Section label="Dates">
          <View style={styles.group}>
            <View style={styles.row}>
              <DateField
                label="Invoice date"
                value={fromApiDate(form.invoice_date)}
                onChange={value => set('invoice_date', toApiDate(value))}
                error={errors.invoice_date}
                style={styles.flex}
              />
              <DateField
                label="Billing date"
                value={fromApiDate(form.billing_date)}
                onChange={value => set('billing_date', toApiDate(value))}
                onClear={editing ? () => set('billing_date', '') : undefined}
                error={errors.billing_date}
                style={styles.flex}
              />
            </View>
            <View style={styles.row}>
              <DateField
                label="Service from"
                value={fromApiDate(form.service_start)}
                onChange={value => set('service_start', toApiDate(value))}
                error={errors.service_start}
                style={styles.flex}
              />
              <DateField
                label="Service to"
                value={fromApiDate(form.service_end)}
                onChange={value => set('service_end', toApiDate(value))}
                minimumDate={fromApiDate(form.service_start) || undefined}
                error={errors.service_end}
                style={styles.flex}
              />
            </View>
            <DateField
              label="Due date"
              value={fromApiDate(form.due_date)}
              onChange={value => set('due_date', toApiDate(value))}
              error={errors.due_date}
            />
          </View>
        </Section>

        <Section label="To">
          <View style={styles.group}>
            {addresses.length ? (
              <PickerField
                label="Fill in from an address"
                title="The client’s addresses"
                options={addresses.map(address => ({
                  value: address.id,
                  label: address.label || 'Address',
                  description: address.one_line,
                }))}
                value={null}
                onChange={pickAddress}
                placeholder="Pick an address"
              />
            ) : null}
            <TextField
              label="Company"
              value={form.to_company_name}
              onChangeText={value => set('to_company_name', value)}
              error={errors.to_company_name}
            />
            <TextField
              label="Address line 1"
              value={form.address_1}
              onChangeText={value => set('address_1', value)}
              error={errors.address_1}
            />
            <TextField
              label="Address line 2"
              value={form.address_2}
              onChangeText={value => set('address_2', value)}
            />
            <TextField
              label="Event name"
              value={form.event_name}
              onChangeText={value => set('event_name', value)}
              placeholder="Optional"
            />
          </View>
        </Section>

        {termsLocked ? (
          <Notice tone="warning">
            A payment is already in, so the total and the deposit terms can’t
            change.
          </Notice>
        ) : null}
        <LineItems
          lines={form.items}
          onChange={items => set('items', items)}
          pricing
          times
          error={errors.items}
        />

        <Section label="Repeats">
          <View style={styles.group}>
            <ChipGroup
              options={YES_NO}
              value={form.is_recurring}
              onChange={value => set('is_recurring', value)}
            />
            {form.is_recurring ? (
              <>
                <ChipGroup
                  title="How often"
                  options={RECURRING_FREQUENCIES}
                  value={form.recurring_frequency}
                  onChange={value => set('recurring_frequency', value)}
                  scroll
                />
                <DateField
                  label="Repeat until"
                  value={fromApiDate(form.recurring_end_date)}
                  onChange={value =>
                    set('recurring_end_date', toApiDate(value))
                  }
                  onClear={() => set('recurring_end_date', '')}
                  placeholder="No end date"
                  minimumDate={fromApiDate(form.billing_date) || undefined}
                  maximumDate={repeatLimit(form.billing_date)}
                />
                <TextField
                  label="Or a number of times (1–10)"
                  value={form.recurring_max_occurrences}
                  onChangeText={value =>
                    set('recurring_max_occurrences', value)
                  }
                  keyboardType="number-pad"
                />
                <AppText
                  variant="small"
                  color={errors.recurring ? colors.destructive : undefined}
                >
                  {errors.recurring ||
                    'It stops at the end date or after that many invoices, at most 6 months after the billing date.'}
                </AppText>
              </>
            ) : null}
          </View>
        </Section>

        <Section label="Deposit">
          <View style={styles.group}>
            <ChipGroup
              options={YES_NO}
              value={form.deposit_required}
              onChange={value => !termsLocked && set('deposit_required', value)}
            />
            {form.deposit_required ? (
              <>
                <TextField
                  label="Deposit (%)"
                  value={form.deposit_percentage}
                  onChangeText={value => set('deposit_percentage', value)}
                  keyboardType="decimal-pad"
                  editable={!termsLocked}
                  error={errors.deposit_percentage}
                />
                <DateField
                  label="Balance sent on"
                  value={fromApiDate(form.balance_date)}
                  onChange={value =>
                    !balanceLocked && set('balance_date', toApiDate(value))
                  }
                  minimumDate={fromApiDate(form.billing_date) || undefined}
                  error={errors.balance_date}
                />
                {deposit !== null ? (
                  <AppText variant="small">
                    Deposit {formatMoney(deposit)} now, then{' '}
                    {formatMoney(roundMoney(total - deposit))} on{' '}
                    {formatDate(form.balance_date, 'the balance date')}.
                  </AppText>
                ) : null}
              </>
            ) : null}
          </View>
        </Section>

        {!editing ? (
          <SignatureField
            value={form.signature}
            onChange={value => set('signature', value)}
            label="Your signature (optional)"
          />
        ) : null}
      </View>
    );
  }

  return (
    <Screen
      keyboard
      header={<Header title={editing ? 'Edit invoice' : 'New invoice'} />}
      footer={
        !loading && !error ? (
          <Button
            title={editing ? 'Save' : 'Save invoice'}
            icon={Save}
            onPress={save}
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
  group: { gap: space.md },
  row: { flexDirection: 'row', gap: space.sm },
  flex: { flex: 1 },
});

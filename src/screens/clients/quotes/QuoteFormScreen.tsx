import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { StyleSheet, View } from 'react-native';
import { FileText, Save, Send } from '../../../components/icons';
import {
  SENDING_TIMEOUT_MS,
  api,
  readItems,
  type Query,
} from '../../../api/client';
import { endpoints, type Id } from '../../../api/endpoints';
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
import { REF_TYPES, isPaid } from '../../../constants/documents';
import useLoad from '../../../hooks/useLoad';
import type { RootScreenProps } from '../../../navigation/types';
import { colors, space, type Tone } from '../../../theme';
import type { ClientAccount, ClientAddress } from '../../../types/clients';
import type { Service } from '../../../types/reference';
import type {
  Estimate,
  EstimateDraft,
  EstimateSummary,
  NextRef,
  Quote,
  QuoteDraftSummary,
} from '../../../types/sales';
import { confirm } from '../../../utils/confirm';
import {
  formatDate,
  formatDateTime,
  fromApiDate,
  readApiDate,
  toApiDate,
  todayInEastern,
} from '../../../utils/date';
import { errorMessage, notify } from '../../../utils/feedback';
import { isEmail } from '../../../utils/validation';
import LineItems, {
  blankLine,
  formLinesTotal,
  lineFromApi,
  lineToApi,
  type FormLine,
} from '../common/LineItems';
import {
  addressLines,
  mayHaveSaved,
  primaryAddress,
  warnMaybeSaved,
} from '../common/sending';
import type { PriceLineSource } from '../estimates/PriceLines';

/** The form, each field as typed. */
interface QuoteFormValues {
  ref_type: string | null;
  ref_no: string;
  service_dates: string;
  due_date: string;
  date: string;
  to_company_name: string;
  address_1: string;
  address_2: string;
  cc_email: string;
  items: FormLine[];
  signature: string;
  estimate_id: number | null;
  cost_calculation_id: Id | null;
  scope_of_work_id: Id | null;
}

type FormErrors = Partial<Record<keyof QuoteFormValues, string>>;

/** What a new quote starts from: an estimate, or a calculation's prices. */
type QuoteSource =
  | { kind: 'estimate'; estimate: Estimate }
  | { kind: 'calculation'; priced: EstimateDraft };

interface Loaded {
  quote: Quote | null;
  clientId: Id;
  account: ClientAccount | null;
  addresses: ClientAddress[];
  drafts: QuoteDraftSummary[];
  estimates: EstimateSummary[];
  services: Service[];
  source: QuoteSource | null;
}

/** What the buttons are busy with: opening a draft, saving one, or sending. */
type Busy = '' | 'draft' | 'save' | 'send';

const REF_OPTIONS = REF_TYPES.map(type => ({
  value: type.value,
  label: type.value,
  accessibilityLabel: `${type.value}, ${type.description}`,
}));

const blankForm = (): QuoteFormValues => ({
  ref_type: null,
  ref_no: '',
  service_dates: '',
  due_date: '',
  date: todayInEastern(),
  to_company_name: '',
  address_1: '',
  address_2: '',
  cc_email: '',
  items: [blankLine()],
  signature: '',
  estimate_id: null,
  cost_calculation_id: null,
  scope_of_work_id: null,
});

// A saved quote or draft, for the form.
const formFromQuote = (quote: Quote): QuoteFormValues => ({
  ...blankForm(),
  ref_type: quote.ref_type || null,
  ref_no: quote.ref_no || '',
  service_dates: readApiDate(quote.service_dates),
  due_date: readApiDate(quote.due_date),
  date: readApiDate(quote.date) || todayInEastern(),
  to_company_name: quote.to_company_name || '',
  address_1: quote.address_1 || '',
  address_2: quote.address_2 || '',
  items: quote.items?.length ? quote.items.map(lineFromApi) : [blankLine()],
  signature: quote.signature || '',
  estimate_id: quote.estimate_id || null,
  cost_calculation_id: quote.cost_calculation_id || null,
  scope_of_work_id: quote.scope_of_work_id || null,
});

// An estimate's or calculation's price lines, as quote lines charged once each.
const linesFromPrices = (
  priceLines: ReadonlyArray<PriceLineSource> | null | undefined,
): FormLine[] =>
  (priceLines || []).map(line => ({
    ...blankLine(),
    description: line.name || '',
    frequency: line.frequency || null,
    unit_price:
      line.price === null || line.price === undefined ? '' : String(line.price),
  }));

// The "To" block from an estimate.
const toFromEstimate = (estimate: Estimate) => ({
  to_company_name: estimate.client_company_name || '',
  address_1: [estimate.address_line_1, estimate.address_line_2]
    .filter(Boolean)
    .join(', '),
  address_2: [
    estimate.city,
    [estimate.state, estimate.zip].filter(Boolean).join(' '),
  ]
    .filter(Boolean)
    .join(', '),
});

/**
 * A quote for one of the employee's clients: a priced list of work the client can pay online
 * through the invoice made from it. A new quote can start from an estimate or a calculation,
 * and can be saved as a draft to finish later; sending emails the PDF to the client (and the
 * CC email) and texts them the link. Saving a sent quote sends it again. Params: clientId and
 * clientName; quoteId to open a quote or draft; estimateId, or calculationId and scopeId, to
 * start from those.
 */
export default function QuoteFormScreen({
  navigation,
  route,
}: RootScreenProps<'QuoteForm'>) {
  const {
    clientId: passedClientId,
    clientName,
    quoteId,
    estimateId,
    calculationId,
    scopeId,
  } = route.params || {};
  const [form, setForm] = useState(blankForm);
  const [errors, setErrors] = useState<FormErrors>({});
  const [busy, setBusy] = useState<Busy>('');
  const [draftId, setDraftId] = useState<number | null>(null);
  const [drafts, setDrafts] = useState<QuoteDraftSummary[]>([]);
  const refEdited = useRef(false);
  const filled = useRef(false);

  const load = useCallback(async (): Promise<Loaded> => {
    const quote = quoteId
      ? (await api.get<Quote>(endpoints.quote(quoteId))).data
      : null;
    const clientId = quote?.user_id ?? passedClientId;
    if (clientId === undefined) {
      // Every way here names the client, or a quote that names it.
      throw new Error('No client to make the quote for.');
    }
    const sent = quote && quote.status !== 'DRAFT';
    const list = <T,>(url: string, query?: Query) =>
      api
        .get(url, query)
        .then(({ data }) => readItems<T>(data))
        .catch((): T[] => []);
    const [account, addresses, draftList, estimates, services] =
      await Promise.all([
        api
          .get<ClientAccount>(endpoints.client(clientId))
          .then(({ data }) => data)
          .catch(() => null),
        list<ClientAddress>(endpoints.clientAddresses(clientId)),
        sent
          ? []
          : list<QuoteDraftSummary>(endpoints.quoteDrafts, {
              user_id: clientId,
            }),
        sent
          ? []
          : list<EstimateSummary>(endpoints.estimates, {
              user_id: clientId,
              limit: 50,
            }),
        list<Service>(endpoints.services),
      ]);
    let source: QuoteSource | null = null;
    if (!quote && estimateId) {
      const { data: estimate } = await api.get<Estimate>(
        endpoints.estimate(estimateId),
      );
      source = { kind: 'estimate', estimate };
    } else if (!quote && calculationId) {
      const { data: priced } = await api.get<EstimateDraft>(
        endpoints.estimateDraft,
        {
          client_id: clientId,
          cost_calculation_id: calculationId,
          ...(scopeId ? { scope_of_work_id: scopeId } : {}),
        },
      );
      source = { kind: 'calculation', priced };
    }
    return {
      quote,
      clientId,
      account,
      addresses,
      drafts: draftList,
      estimates,
      services,
      source,
    };
  }, [quoteId, passedClientId, estimateId, calculationId, scopeId]);
  const { data, loading, error, retry } = useLoad(load, {
    fallback: 'Could not load the quote.',
    onFocus: false,
  });

  const quote = data?.quote;
  const clientId = data?.clientId ?? passedClientId;
  const sentQuote = !!quote && quote.status !== 'DRAFT';
  const savedCc = data?.account?.cc_email || '';

  useEffect(() => {
    if (!data || filled.current) {
      return;
    }
    filled.current = true;
    setDrafts(data.drafts || []);
    if (data.quote) {
      refEdited.current = true;
      setForm({ ...formFromQuote(data.quote), cc_email: savedCc });
      if (data.quote.status === 'DRAFT') {
        setDraftId(data.quote.id);
      }
      return;
    }
    const { line1, line2 } = addressLines(primaryAddress(data.addresses));
    let next: QuoteFormValues = {
      ...blankForm(),
      to_company_name: data.account?.name || clientName || '',
      address_1: line1,
      address_2: line2,
      cc_email: savedCc,
    };
    if (data.source?.kind === 'estimate') {
      const { estimate } = data.source;
      const lines = linesFromPrices(estimate.price_lines);
      next = {
        ...next,
        ...toFromEstimate(estimate),
        estimate_id: estimate.id,
        ...(lines.length ? { items: lines } : {}),
      };
    } else if (data.source?.kind === 'calculation') {
      const lines = linesFromPrices(data.source.priced?.price_lines);
      next = {
        ...next,
        cost_calculation_id: calculationId ?? null,
        scope_of_work_id:
          scopeId || data.source.priced?.scope_of_work_id || null,
        ...(lines.length ? { items: lines } : {}),
      };
    }
    setForm(next);
  }, [data, clientName, savedCc, calculationId, scopeId]);

  const set = <K extends keyof QuoteFormValues>(
    field: K,
    value: QuoteFormValues[K],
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
      const { data: next } = await api.get<NextRef>(endpoints.quoteNextRef, {
        ref_type: value,
      });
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

  // "Goes with estimate": its company, address and prices fill the form.
  const pickEstimate = async (id: number | null) => {
    set('estimate_id', id);
    if (!id) {
      return;
    }
    try {
      const { data: estimate } = await api.get<Estimate>(
        endpoints.estimate(id),
      );
      const lines = linesFromPrices(estimate.price_lines);
      setForm(current => ({
        ...current,
        ...toFromEstimate(estimate),
        ...(lines.length ? { items: lines } : {}),
      }));
      notify.info('Filled in from the estimate.', 'Change it as needed.');
    } catch (e) {
      notify.error(errorMessage(e, 'Could not load the estimate.'));
    }
  };

  const openDraft = async (id: number) => {
    if (!id || String(id) === String(draftId)) {
      return;
    }
    const ok = await confirm({
      title: 'Open this draft?',
      message: 'What’s in the form now is replaced by the draft.',
      action: 'Open',
    });
    if (!ok) {
      return;
    }
    setBusy('draft');
    try {
      const { data: draft } = await api.get<Quote>(endpoints.quote(id));
      refEdited.current = true;
      setForm({ ...formFromQuote(draft), cc_email: savedCc });
      setDraftId(draft.id);
      setErrors({});
    } catch (e) {
      notify.error(errorMessage(e, 'Could not open the draft.'));
    } finally {
      setBusy('');
    }
  };

  const named = form.items.filter(line => line.description.trim());

  const validate = () => {
    const found: FormErrors = {};
    if (!sentQuote && !form.ref_type) {
      found.ref_type = 'Choose the kind of work.';
    }
    if (sentQuote && !form.ref_no.trim()) {
      found.ref_no = 'Enter the reference number.';
    }
    if (!form.service_dates) {
      found.service_dates = 'Choose the service date.';
    }
    if (!form.due_date) {
      found.due_date = 'Choose the due date.';
    }
    if (!form.to_company_name.trim()) {
      found.to_company_name = 'Enter who it’s for.';
    }
    if (!form.address_1.trim()) {
      found.address_1 = 'Enter the first address line.';
    }
    if (!named.length) {
      found.items = 'Add at least one line.';
    } else if (named.some(line => !line.frequency)) {
      found.items = 'Choose how often for every line.';
    } else if (formLinesTotal(named) <= 0) {
      found.items = 'The total must be more than $0.';
    }
    if (!sentQuote && !savedCc && form.cc_email.trim()) {
      if (!isEmail(form.cc_email.trim())) {
        found.cc_email = 'Enter a valid email, or leave it empty.';
      }
    }
    setErrors(found);
    return !Object.keys(found).length;
  };

  const baseBody = () => ({
    user_id: clientId,
    ref_type: form.ref_type || '',
    ref_no: form.ref_no.trim(),
    service_dates: form.service_dates || '',
    due_date: form.due_date || '',
    date: form.date || '',
    to_company_name: form.to_company_name.trim(),
    address_1: form.address_1.trim(),
    address_2: form.address_2.trim(),
    signature: form.signature || '',
    items: named.map(line => lineToApi(line, { pricing: true })),
  });

  const linksBody = () => ({
    ...(form.estimate_id ? { estimate_id: form.estimate_id } : {}),
    ...(form.cost_calculation_id
      ? { cost_calculation_id: form.cost_calculation_id }
      : {}),
    ...(form.scope_of_work_id
      ? { scope_of_work_id: form.scope_of_work_id }
      : {}),
  });

  const saveDraft = async () => {
    if (busy) {
      return;
    }
    if (!form.ref_type) {
      setErrors(current => ({
        ...current,
        ref_type: 'Choose the kind of work first.',
      }));
      notify.error('Choose the kind of work first.');
      return;
    }
    setBusy('save');
    try {
      const body = { ...baseBody(), ...linksBody() };
      const { data: saved, message } = draftId
        ? await api.put<Quote>(endpoints.quoteDraft(draftId), body)
        : await api.post<Quote>(endpoints.quoteDrafts, body);
      setDraftId(saved.id);
      if (saved.ref_no) {
        refEdited.current = true;
        setForm(current => ({ ...current, ref_no: saved.ref_no }));
      }
      notify.success(message || 'Draft saved.', 'Nothing was sent.');
    } catch (e) {
      notify.error(errorMessage(e, 'Could not save the draft. Try again.'));
    } finally {
      setBusy('');
    }
  };

  const send = async () => {
    if (busy) {
      return;
    }
    if (!validate()) {
      notify.error('Check the highlighted fields.');
      return;
    }
    if (sentQuote) {
      const paid = isPaid(quote.payment_status);
      const booked = quote.job_status === 'BOOKED';
      const ok = await confirm({
        title: 'Send the new copy?',
        message:
          paid || booked
            ? `This quote is ${
                paid ? 'paid' : 'booked'
              }. Saving sends it to the client again and marks it not paid and not booked; only the office can mark it again.`
            : 'Saving emails and texts the client the new copy, without the CC.',
        action: 'Save and send',
        destructive: paid || booked,
      });
      if (!ok) {
        return;
      }
    }
    setBusy('send');
    try {
      let saved: Quote;
      let message: string;
      if (sentQuote) {
        ({ data: saved, message } = await api.put<Quote>(
          endpoints.quote(quote.id),
          baseBody(),
          { timeout: SENDING_TIMEOUT_MS },
        ));
      } else {
        // The client's saved CC email is used unless one is typed here; an empty one is
        // never sent, since it would clear the saved one.
        const body = {
          ...baseBody(),
          ...linksBody(),
          ...(!savedCc && form.cc_email.trim()
            ? { cc_email: form.cc_email.trim() }
            : {}),
        };
        ({ data: saved, message } = draftId
          ? await api.post<Quote>(endpoints.sendQuoteDraft(draftId), body, {
              timeout: SENDING_TIMEOUT_MS,
            })
          : await api.post<Quote>(endpoints.quotes, body, {
              timeout: SENDING_TIMEOUT_MS,
            }));
      }
      notify.success(
        message ||
          (sentQuote
            ? 'Quote saved; the client was sent the new copy.'
            : 'Quote sent to the client.'),
      );
      if (sentQuote) {
        navigation.goBack();
      } else {
        navigation.replace('Quote', { quoteId: saved.id });
      }
    } catch (e) {
      if (mayHaveSaved(e)) {
        warnMaybeSaved(e, 'quote', () => navigation.goBack());
      } else {
        notify.error(errorMessage(e, 'Could not send the quote. Try again.'));
      }
    } finally {
      setBusy('');
    }
  };

  let body: ReactNode;
  if (loading) {
    body = <Loader fill label="Loading…" />;
  } else if (error || !data) {
    body = (
      <EmptyState
        icon={FileText}
        title="Couldn’t open the quote"
        message={error}
        actionLabel="Try again"
        onAction={retry}
      />
    );
  } else {
    const estimates = data.estimates || [];
    let note: { tone: Tone; text: string } | undefined;
    if (sentQuote) {
      note = {
        tone: isPaid(quote.payment_status) ? 'warning' : 'info',
        text: 'Saving makes a new PDF and emails and texts it to the client again. The kind of work and the reference stay as they are.',
      };
    } else if (form.estimate_id) {
      note = {
        tone: 'info',
        text: 'This quote goes with the client’s estimate: its lines start from the estimate’s prices. Change them as needed.',
      };
    } else if (form.cost_calculation_id) {
      note = {
        tone: 'info',
        text: 'This quote is priced from a cost calculation: its lines start from the newest bid. Change them as needed.',
      };
    }
    body = (
      <View style={styles.stack}>
        <AppText variant="small">
          For {clientName || data.account?.name || 'this client'}
          {draftId ? ' · draft' : ''}
        </AppText>
        {note ? <Notice tone={note.tone}>{note.text}</Notice> : null}

        {!sentQuote && drafts.length ? (
          <PickerField
            label="Saved drafts"
            title="Open a draft"
            options={drafts.map(draft => ({
              value: draft.id,
              label: `${draft.ref_type || 'Draft'}: ${
                draft.ref_no || 'No ref'
              }`,
              description: `Saved ${formatDateTime(draft.updated_at)}`,
            }))}
            value={draftId}
            onChange={openDraft}
            placeholder={`${drafts.length} saved draft${
              drafts.length === 1 ? '' : 's'
            }: open one`}
            disabled={busy === 'draft'}
          />
        ) : null}

        {!sentQuote && estimates.length ? (
          <PickerField
            label="Goes with estimate"
            options={estimates.map(estimate => ({
              value: estimate.id,
              label: estimate.client_company_name || `Estimate ${estimate.id}`,
              description: formatDate(estimate.signed_date, ''),
            }))}
            value={form.estimate_id}
            onChange={pickEstimate}
            allowNone
            noneLabel="None"
            placeholder="None"
            hint="Its prices fill the lines; the quote keeps the link."
          />
        ) : null}

        <Section label="Reference">
          <View style={styles.fields}>
            {sentQuote ? (
              <AppText variant="bodyStrong">
                {form.ref_no} ({form.ref_type || 'no kind of work'})
              </AppText>
            ) : (
              <>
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
                  placeholder="Made for you when left empty"
                  error={errors.ref_no}
                />
              </>
            )}
            <View style={styles.row}>
              <DateField
                label="Service date"
                value={fromApiDate(form.service_dates)}
                onChange={value => set('service_dates', toApiDate(value))}
                error={errors.service_dates}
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
          </View>
        </Section>

        <Section label="To">
          <View style={styles.fields}>
            <TextField
              label="Company name"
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
            {!sentQuote ? (
              <TextField
                label="CC email"
                value={form.cc_email}
                onChangeText={value => set('cc_email', value)}
                placeholder="Optional"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                editable={!savedCc}
                error={errors.cc_email}
              />
            ) : null}
            {!sentQuote && savedCc ? (
              <AppText variant="small" style={styles.hint}>
                The CC email is set on the client’s profile.
              </AppText>
            ) : null}
          </View>
        </Section>

        <LineItems
          lines={form.items}
          onChange={items => set('items', items)}
          pricing
          services={data.services}
          error={errors.items}
        />

        <Section label="Date and signature">
          <View style={styles.fields}>
            <DateField
              label="Date"
              value={fromApiDate(form.date)}
              onChange={value => set('date', toApiDate(value))}
            />
            <SignatureField
              value={form.signature}
              onChange={value => set('signature', value)}
            />
            <AppText variant="small">
              All quotes and estimates are valid within thirty days from the
              signed date.
            </AppText>
          </View>
        </Section>
      </View>
    );
  }

  return (
    <Screen
      keyboard
      header={
        <Header
          title={
            sentQuote ? 'Edit quote' : draftId ? 'Quote draft' : 'New quote'
          }
        />
      }
      footer={
        !loading && !error ? (
          <>
            <Button
              title={sentQuote ? 'Save and send again' : 'Send to the client'}
              icon={Send}
              onPress={send}
              loading={busy === 'send'}
              disabled={!!busy && busy !== 'send'}
            />
            {!sentQuote ? (
              <Button
                title={draftId ? 'Save the draft' : 'Save as a draft'}
                icon={Save}
                variant="outline"
                onPress={saveDraft}
                loading={busy === 'save'}
                disabled={!!busy && busy !== 'save'}
              />
            ) : null}
          </>
        ) : null
      }
    >
      {body}
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.xl },
  fields: { gap: space.md },
  row: { flexDirection: 'row', gap: space.sm },
  flex: { flex: 1 },
  error: { marginTop: -space.sm },
  hint: { marginTop: -space.xs },
});

import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Calculator,
  FilePenLine,
  ListChecks,
  Send,
} from '../../../components/icons';
import {
  SENDING_TIMEOUT_MS,
  api,
  isApiError,
  readItems,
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
import { isSigned, savingNote } from '../../../constants/documents';
import useLoad from '../../../hooks/useLoad';
import type { RootScreenProps } from '../../../navigation/types';
import { space, type Tone } from '../../../theme';
import type { Bid, Calculation } from '../../../types/calculations';
import type { ScopeRow } from '../../../types/clients';
import type { Estimate, EstimateDraft } from '../../../types/sales';
import { confirm } from '../../../utils/confirm';
import {
  formatDate,
  fromApiDate,
  readApiDate,
  toApiDate,
  todayInEastern,
} from '../../../utils/date';
import { errorMessage, notify } from '../../../utils/feedback';
import { formatMoney } from '../../../utils/money';
import { isEmail } from '../../../utils/validation';
import { warnMaybeSaved } from '../common/sending';
import PriceLines, {
  VISIT_FREQUENCIES,
  priceLineFromApi,
  priceLineToApi,
  type FormPriceLine,
  type PriceLineSource,
} from './PriceLines';

const DETAILS = [
  'client_company_name',
  'address_line_1',
  'address_line_2',
  'city',
  'state',
  'zip',
  'contact_name',
  'contact_email',
  'contact_phone',
  'contact_fax',
  'frequency',
] as const;
type Detail = (typeof DETAILS)[number];

/** The form: each detail as typed, what it's priced from, and its price lines. */
interface EstimateFormValues extends Record<Detail, string> {
  signed_date: string;
  signature: string;
  scope_of_work_id: number | null;
  cost_calculation_id: number | null;
  bid_id: number | null;
  lines: FormPriceLine[];
}

type FormErrors = Partial<Record<keyof EstimateFormValues, string>>;

/** What the form starts from: the estimate being edited, or the draft a new one starts from. */
interface FormSource extends Partial<Record<Detail, string | null>> {
  signed_date?: string | null;
  signature?: string | null;
  scope_of_work_id: number | null;
  cost_calculation_id: number | null;
  bid_id: number | null;
  price_lines: ReadonlyArray<PriceLineSource>;
}

/** What to price the lines from. */
interface PriceFrom {
  scope: number | null;
  calculation: number | null;
  bid?: number | null;
}

interface Loaded {
  estimate: Estimate | null;
  start: EstimateDraft | null;
  scopes: ScopeRow[];
  calculations: Calculation[];
  clientId: Id;
}

const formFrom = (source: FormSource | null): EstimateFormValues => ({
  client_company_name: source?.client_company_name || '',
  address_line_1: source?.address_line_1 || '',
  address_line_2: source?.address_line_2 || '',
  city: source?.city || '',
  state: source?.state || '',
  zip: source?.zip || '',
  contact_name: source?.contact_name || '',
  contact_email: source?.contact_email || '',
  contact_phone: source?.contact_phone || '',
  contact_fax: source?.contact_fax || '',
  frequency: source?.frequency || '',
  signed_date: readApiDate(source?.signed_date) || todayInEastern(),
  signature: source?.signature || '',
  scope_of_work_id: source?.scope_of_work_id || null,
  cost_calculation_id: source?.cost_calculation_id || null,
  bid_id: source?.bid_id || null,
  lines: (source?.price_lines || []).map(priceLineFromApi),
});

const sameId = (a: Id | null | undefined, b: Id | null | undefined) =>
  a && b && String(a) === String(b);

/**
 * An estimate for one of the employee's clients: the company and address it's for, the scope
 * of work it prints, its price lines (typed, or priced from a cost calculation and bid), the
 * contact, and the representative's signature. Saving makes the PDF and sends it to the
 * client to sign through DocuSign; saving an edit sends a new copy. Params: clientId and
 * clientName; estimateId to edit one; scopeId, calculationId and bidId to start from those.
 */
export default function EstimateFormScreen({
  navigation,
  route,
}: RootScreenProps<'EstimateForm'>) {
  const {
    clientId: passedClientId,
    clientName,
    estimateId,
    scopeId,
    calculationId,
    bidId,
  } = route.params || {};
  const editing = !!estimateId;
  const [form, setForm] = useState(() => formFrom(null));
  const [errors, setErrors] = useState<FormErrors>({});
  const [sending, setSending] = useState(false);
  const [bids, setBids] = useState<Bid[]>([]);
  const [pricing, setPricing] = useState(false);
  const original = useRef<EstimateFormValues | null>(null);
  const filled = useRef(false);

  const load = useCallback(async (): Promise<Loaded> => {
    let estimate: Estimate | null = null;
    let start: EstimateDraft | null = null;
    if (editing) {
      ({ data: estimate } = await api.get<Estimate>(
        endpoints.estimate(estimateId),
      ));
    } else {
      ({ data: start } = await api.get<EstimateDraft>(endpoints.estimateDraft, {
        client_id: passedClientId,
        ...(scopeId ? { scope_of_work_id: scopeId } : {}),
        ...(calculationId ? { cost_calculation_id: calculationId } : {}),
        ...(bidId ? { bid_id: bidId } : {}),
      }));
    }
    const clientId = estimate?.user_id ?? passedClientId;
    if (clientId === undefined) {
      // Every way here names the client, or an estimate that names it.
      throw new Error('No client to make the estimate for.');
    }
    const [scopes, calculations] = await Promise.all([
      api
        .get(endpoints.clientScopes(clientId))
        .then(({ data }) => readItems<ScopeRow>(data))
        .catch((): ScopeRow[] => []),
      api
        .get(endpoints.costCalculations, { client_id: clientId, limit: 50 })
        .then(({ data }) => readItems<Calculation>(data))
        .catch((): Calculation[] => []),
    ]);
    return { estimate, start, scopes, calculations, clientId };
  }, [editing, estimateId, passedClientId, scopeId, calculationId, bidId]);
  const { data, loading, error, retry } = useLoad(load, {
    fallback: 'Could not load the estimate.',
    onFocus: false,
  });

  const estimate = data?.estimate;
  const clientId = data?.clientId ?? passedClientId;

  useEffect(() => {
    if (!data || filled.current) {
      return;
    }
    filled.current = true;
    const next = formFrom(data.estimate || data.start);
    original.current = next;
    setForm(next);
  }, [data]);

  // A picked calculation brings its bids.
  useEffect(() => {
    if (!form.cost_calculation_id) {
      setBids([]);
      return;
    }
    let live = true;
    api
      .get<Calculation>(endpoints.costCalculation(form.cost_calculation_id))
      .then(({ data: calculation }) => live && setBids(calculation?.bids || []))
      .catch(() => live && setBids([]));
    return () => {
      live = false;
    };
  }, [form.cost_calculation_id]);

  const set = <K extends keyof EstimateFormValues>(
    field: K,
    value: EstimateFormValues[K],
  ) => {
    setForm(current => ({ ...current, [field]: value }));
    setErrors(current => ({ ...current, [field]: '' }));
  };

  // New prices from a calculation (and bid): its lines replace the typed ones, keeping the
  // lines service requests added.
  const reprice = async (links: PriceFrom) => {
    setPricing(true);
    try {
      const { data: draft } = await api.get<EstimateDraft>(
        endpoints.estimateDraft,
        {
          client_id: clientId,
          ...(links.scope ? { scope_of_work_id: links.scope } : {}),
          cost_calculation_id: links.calculation,
          ...(links.bid ? { bid_id: links.bid } : {}),
        },
      );
      if (draft?.price_lines?.length) {
        setForm(current => ({
          ...current,
          lines: [
            ...draft.price_lines.map(priceLineFromApi),
            ...current.lines.filter(line => line.service_request_id),
          ],
          frequency: current.frequency || draft.frequency || '',
        }));
        setErrors(current => ({ ...current, lines: '' }));
        notify.info(
          'Prices filled in from the calculation.',
          'Change them as needed.',
        );
      }
    } catch (e) {
      notify.error(errorMessage(e, 'Could not price it from the calculation.'));
    } finally {
      setPricing(false);
    }
  };

  const calculations = data?.calculations || [];
  const pickScope = (id: number | null) => {
    const calculation = calculations.find(c =>
      sameId(c.id, form.cost_calculation_id),
    );
    const otherScope =
      calculation?.scope_of_work_id &&
      !sameId(calculation.scope_of_work_id, id);
    setForm(current => ({
      ...current,
      scope_of_work_id: id,
      ...(otherScope ? { cost_calculation_id: null, bid_id: null } : {}),
    }));
  };

  const pickCalculation = (id: number | null) => {
    const calculation = calculations.find(c => sameId(c.id, id));
    const scope = calculation?.scope_of_work_id || form.scope_of_work_id;
    setForm(current => ({
      ...current,
      cost_calculation_id: id,
      bid_id: null,
      scope_of_work_id: scope,
    }));
    if (id) {
      reprice({ scope, calculation: id });
    }
  };

  const pickBid = (id: number | null) => {
    set('bid_id', id);
    reprice({
      scope: form.scope_of_work_id,
      calculation: form.cost_calculation_id,
      bid: id,
    });
  };

  const validate = () => {
    const found: FormErrors = {};
    if (!form.client_company_name.trim()) {
      found.client_company_name = 'Enter the company name.';
    }
    const named = form.lines.filter(line => line.name.trim());
    if (!named.length) {
      found.lines =
        'Add a price line, or pick a calculation to price the estimate.';
    } else if (named.length > 20) {
      found.lines = 'An estimate has at most 20 lines.';
    }
    if (form.contact_email.trim() && !isEmail(form.contact_email.trim())) {
      found.contact_email = 'Enter a valid email.';
    }
    if (!form.signed_date) {
      found.signed_date = 'Choose the date.';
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
      isSigned(estimate?.status) &&
      !(await confirm({
        title: 'Send a new copy?',
        message:
          'The client already signed this estimate. Saving sends them a new copy, and it waits for their signature again. The contract made when they signed stays.',
        action: 'Save and send',
      }))
    ) {
      return;
    }
    // Every detail goes each time: one left out would be wiped.
    const body = {
      user_id: clientId,
      ...Object.fromEntries(DETAILS.map(field => [field, form[field].trim()])),
      signed_date: form.signed_date,
      signature: form.signature,
      price_lines: form.lines
        .filter(line => line.name.trim())
        .map(priceLineToApi),
      ...(form.scope_of_work_id
        ? { scope_of_work_id: form.scope_of_work_id }
        : {}),
      ...(form.cost_calculation_id
        ? { cost_calculation_id: form.cost_calculation_id }
        : {}),
      ...(form.bid_id ? { bid_id: form.bid_id } : {}),
    };
    setSending(true);
    try {
      const { data: saved, message } = editing
        ? await api.put<Estimate>(endpoints.estimate(estimateId), body, {
            timeout: SENDING_TIMEOUT_MS,
          })
        : await api.post<Estimate>(endpoints.estimates, body, {
            timeout: SENDING_TIMEOUT_MS,
          });
      notify.success(
        message ||
          (editing
            ? 'Estimate saved; a new copy went to the client to sign.'
            : 'Estimate sent to the client to sign.'),
      );
      if (editing) {
        navigation.goBack();
      } else {
        navigation.replace('Estimate', { estimateId: saved.id });
      }
    } catch (e) {
      // The estimate is saved only once DocuSign takes it, so an error saved nothing; an
      // answer that never came may still have gone through.
      if (!isApiError(e) || !e.status) {
        warnMaybeSaved(e, 'estimate', () => navigation.goBack());
      } else {
        notify.error(
          errorMessage(e, 'Could not send the estimate. Try again.'),
        );
      }
    } finally {
      setSending(false);
    }
  };

  let body: ReactNode;
  if (loading) {
    body = <Loader fill label="Loading…" />;
  } else if (error || !data) {
    body = (
      <EmptyState
        icon={FilePenLine}
        title="Couldn’t open the estimate"
        message={error}
        actionLabel="Try again"
        onAction={retry}
      />
    );
  } else {
    const scopes = data.scopes || [];
    const forScope = calculations.filter(
      c =>
        !form.scope_of_work_id ||
        !c.scope_of_work_id ||
        sameId(c.scope_of_work_id, form.scope_of_work_id),
    );
    const pickedScope = form.scope_of_work_id;
    const note: { tone: Tone; text: string } = editing
      ? savingNote(estimate?.status)
      : {
          tone: 'info',
          text: 'Sending makes the PDF and emails it to the client to sign through DocuSign. It also shows in their app.',
        };
    body = (
      <View style={styles.stack}>
        <AppText variant="small">
          For {clientName || estimate?.client_company_name || 'this client'}
        </AppText>
        <Notice tone={note.tone}>{note.text}</Notice>

        <Section label="Company">
          <View style={styles.fields}>
            <TextField
              label="Company name"
              value={form.client_company_name}
              onChangeText={text => set('client_company_name', text)}
              error={errors.client_company_name}
            />
            <TextField
              label="Address line 1"
              value={form.address_line_1}
              onChangeText={text => set('address_line_1', text)}
            />
            <TextField
              label="Address line 2"
              value={form.address_line_2}
              onChangeText={text => set('address_line_2', text)}
            />
            <TextField
              label="City"
              value={form.city}
              onChangeText={text => set('city', text)}
            />
            <View style={styles.row}>
              <TextField
                label="State"
                value={form.state}
                onChangeText={text => set('state', text)}
                autoCapitalize="characters"
                placeholder="FL"
                style={styles.flex}
              />
              <TextField
                label="ZIP code"
                value={form.zip}
                onChangeText={text => set('zip', text)}
                keyboardType="numbers-and-punctuation"
                style={styles.flex}
              />
            </View>
          </View>
        </Section>

        <Section label="Scope and price">
          <View style={styles.fields}>
            {!scopes.length ? (
              <Notice tone="warning">
                This client has no scope of work yet, so the estimate would
                print no tasks.
              </Notice>
            ) : null}
            <PickerField
              label="Scope of work"
              options={scopes.map(scope => ({
                value: scope.id,
                label: scope.title || 'Untitled',
                description: scope.client_sheet?.title
                  ? `From ${scope.client_sheet.title}`
                  : undefined,
              }))}
              value={form.scope_of_work_id}
              onChange={pickScope}
              allowNone={!original.current?.scope_of_work_id}
              noneLabel="No scope"
              placeholder="Pick a scope"
              emptyText="This client has no scope of work yet."
              hint={
                editing
                  ? 'Another scope replaces this estimate’s copy of the tasks when it’s saved.'
                  : 'The tasks the estimate prints.'
              }
            />
            <PickerField
              label="Priced from"
              title="Cost calculation"
              options={forScope.map(c => ({
                value: c.id,
                label: c.property_name || `Calculation ${c.id}`,
                description: `Cost ${formatMoney(
                  c.total_operational_cost,
                )} · ${formatDate(c.created_at)}`,
              }))}
              value={form.cost_calculation_id}
              onChange={pickCalculation}
              allowNone={!original.current?.cost_calculation_id}
              noneLabel="No calculation"
              placeholder={
                forScope.length
                  ? 'Pick a calculation'
                  : 'No calculation for this scope yet'
              }
              emptyText="No calculation for this scope yet."
              hint="Its price fills the lines; you can change them."
            />
            {form.cost_calculation_id ? (
              <PickerField
                label="Bid"
                options={bids.map((bid, index) => ({
                  value: bid.id,
                  label: `${formatMoney(bid.recommended_bid)} recommended${
                    index === 0 ? ' (newest)' : ''
                  }`,
                  description: `${
                    bid.profit_margin_percentage
                  }% margin · ${formatDate(bid.created_at)}`,
                }))}
                value={form.bid_id}
                onChange={pickBid}
                allowNone={!original.current?.bid_id}
                noneLabel="The newest bid"
                placeholder="The newest bid"
                emptyText="No bids on this calculation: its cost is marked up the standard way."
                hint="The bid’s recommended price is shared out over the lines."
              />
            ) : null}
            {pricing ? <Loader label="Pricing…" /> : null}
            <View style={styles.row}>
              {pickedScope ? (
                <Button
                  title="Check its tasks"
                  icon={ListChecks}
                  variant="ghost"
                  fullWidth={false}
                  onPress={() =>
                    navigation.navigate('Scope', { scopeId: pickedScope })
                  }
                />
              ) : (
                <Button
                  title="Make a scope"
                  icon={ListChecks}
                  variant="ghost"
                  fullWidth={false}
                  onPress={() =>
                    navigation.navigate('ScopeDetails', {
                      clientId: data.clientId,
                      clientName,
                    })
                  }
                />
              )}
              {!form.cost_calculation_id ? (
                <Button
                  title="Price it"
                  icon={Calculator}
                  variant="ghost"
                  fullWidth={false}
                  onPress={() =>
                    navigation.navigate('Calculator', {
                      clientId: data.clientId,
                      clientName,
                      scopeId: form.scope_of_work_id || undefined,
                    })
                  }
                />
              ) : null}
            </View>
          </View>
        </Section>

        <PriceLines
          lines={form.lines}
          onChange={lines => set('lines', lines)}
          frequency={form.frequency}
          error={errors.lines}
        />

        <Section label="Contact">
          <View style={styles.fields}>
            <TextField
              label="Contact name"
              value={form.contact_name}
              onChangeText={text => set('contact_name', text)}
            />
            <TextField
              label="Email"
              value={form.contact_email}
              onChangeText={text => set('contact_email', text)}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              error={errors.contact_email}
            />
            <View style={styles.row}>
              <TextField
                label="Phone"
                value={form.contact_phone}
                onChangeText={text => set('contact_phone', text)}
                keyboardType="phone-pad"
                style={styles.flex}
              />
              <TextField
                label="Fax"
                value={form.contact_fax}
                onChangeText={text => set('contact_fax', text)}
                keyboardType="phone-pad"
                style={styles.flex}
              />
            </View>
            <AppText variant="small">
              The estimate names the client’s first BDM as the representative.
              DocuSign emails the client’s account email to sign.
            </AppText>
          </View>
        </Section>

        <Section label="Service and signature">
          <View style={styles.fields}>
            <TextField
              label="Visit frequency"
              value={form.frequency}
              onChangeText={text => set('frequency', text)}
              placeholder="Weekly"
              maxLength={100}
            />
            <ChipGroup
              label="Suggested visit frequencies"
              options={VISIT_FREQUENCIES.map(value => ({
                value,
                label: value,
              }))}
              value={form.frequency}
              onChange={value => set('frequency', value || '')}
              allowNone
              scroll
            />
            <DateField
              label="Date"
              value={fromApiDate(form.signed_date)}
              onChange={value => set('signed_date', toApiDate(value))}
              error={errors.signed_date}
            />
            <SignatureField
              value={form.signature}
              onChange={value => set('signature', value)}
              error={errors.signature}
            />
          </View>
        </Section>
      </View>
    );
  }

  return (
    <Screen
      keyboard
      header={<Header title={editing ? 'Edit estimate' : 'New estimate'} />}
      footer={
        !loading && !error ? (
          <Button
            title={editing ? 'Save and send a new copy' : 'Send to sign'}
            icon={Send}
            onPress={send}
            loading={sending}
            disabled={pricing}
          />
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
  row: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' },
  flex: { flex: 1 },
});

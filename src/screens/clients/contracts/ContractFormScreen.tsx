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
import { endpoints, type Id } from '../../../api/endpoints';
import {
  AppText,
  Button,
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
import {
  documentStatusDisplay,
  isSigned,
  savingNote,
} from '../../../constants/documents';
import useLoad from '../../../hooks/useLoad';
import type { RootScreenProps } from '../../../navigation/types';
import { space } from '../../../theme';
import type { ClientFlow } from '../../../types/clients';
import type { Contract } from '../../../types/contracts';
import type { Estimate } from '../../../types/sales';
import { confirm } from '../../../utils/confirm';
import {
  fromApiDate,
  readApiDate,
  toApiDate,
  todayInEastern,
} from '../../../utils/date';
import { errorMessage, notify } from '../../../utils/feedback';
import { amountText, parseAmount } from '../../../utils/money';
import {
  mayHaveSaved,
  primaryAddress,
  warnMaybeSaved,
} from '../common/sending';

interface ContractForm {
  estimate_id: Id | null;
  client_company_name: string;
  client_legal_name: string;
  client_representative: string;
  service_address: string;
  total_monthly_price: string;
  contract_date: string;
  signature: string;
}

type FormErrors = Partial<Record<keyof ContractForm, string>>;

// What a contract takes from the estimate it's made from, as the server drafts one when an
// estimate is signed: the company as both names, the contact as the representative.
const fieldsFromEstimate = (
  estimate: Estimate | null | undefined,
): Partial<ContractForm> => {
  if (!estimate) {
    return {};
  }
  const region = [estimate.state, estimate.zip].filter(Boolean).join(' ');
  const address = [
    estimate.address_line_1,
    estimate.address_line_2,
    estimate.city,
    region,
  ]
    .filter(part => part && String(part).trim())
    .join(', ');
  return {
    ...(estimate.client_company_name
      ? {
          client_company_name: estimate.client_company_name,
          client_legal_name: estimate.client_company_name,
        }
      : {}),
    ...(estimate.contact_name
      ? { client_representative: estimate.contact_name }
      : {}),
    ...(address ? { service_address: address } : {}),
  };
};

const emptyForm: ContractForm = {
  estimate_id: null,
  client_company_name: '',
  client_legal_name: '',
  client_representative: '',
  service_address: '',
  total_monthly_price: '',
  contract_date: '',
  signature: '',
};

/**
 * A contract agreement for one of the employee's clients: the parties, the monthly price and
 * the date. Saving makes its PDF and sends it through DocuSign; saving an edit sends a new
 * copy. Params: clientId and clientName; contractId to edit one; estimateId to make it from
 * that estimate.
 */
export default function ContractFormScreen({
  navigation,
  route,
}: RootScreenProps<'ContractForm'>) {
  const { clientId, clientName, contractId, estimateId } = route.params || {};
  const editing = !!contractId;
  const [form, setForm] = useState(emptyForm);
  const [errors, setErrors] = useState<FormErrors>({});
  const [sending, setSending] = useState(false);
  const filled = useRef(false);

  const load = useCallback(async (): Promise<{
    contract: Contract | null;
    flow: ClientFlow | null;
  }> => {
    if (contractId) {
      const { data } = await api.get<Contract>(endpoints.contract(contractId));
      return { contract: data, flow: null };
    }
    // A new contract is always for a client; every screen that opens the form names one.
    if (clientId === undefined) {
      throw new Error('No client to make the contract for.');
    }
    const { data } = await api.get<ClientFlow>(endpoints.clientFlow(clientId));
    return { contract: null, flow: data };
  }, [contractId, clientId]);

  const { data, loading, error, retry } = useLoad(load, {
    fallback: 'Could not load the contract.',
    onFocus: false,
  });
  const contract = data?.contract;
  const flow = data?.flow;

  const set = <K extends keyof ContractForm>(
    field: K,
    value: ContractForm[K],
  ) => {
    setForm(current => ({ ...current, [field]: value }));
    setErrors(current => ({ ...current, [field]: '' }));
  };

  const fillFromEstimate = useCallback(async (id: Id | null | undefined) => {
    if (!id) {
      return;
    }
    try {
      const { data: estimate } = await api.get<Estimate>(
        endpoints.estimate(id),
      );
      setForm(current => ({ ...current, ...fieldsFromEstimate(estimate) }));
    } catch (e) {
      notify.error(errorMessage(e, 'Could not load the estimate.'));
    }
  }, []);

  // Fill the form once, from the contract being edited or from the client.
  useEffect(() => {
    if (!data || filled.current) {
      return;
    }
    filled.current = true;
    if (contract) {
      setForm({
        estimate_id: contract.estimate_id || null,
        client_company_name: contract.client_company_name || '',
        client_legal_name: contract.client_legal_name || '',
        client_representative: contract.client_representative || '',
        service_address: contract.service_address || '',
        total_monthly_price: amountText(contract.total_monthly_price),
        contract_date: readApiDate(contract.contract_date) || todayInEastern(),
        signature: contract.signature || '',
      });
      return;
    }
    const name = flow?.client?.name || clientName || '';
    setForm({
      ...emptyForm,
      estimate_id: estimateId || null,
      client_company_name: name,
      client_legal_name: name,
      client_representative: name,
      service_address: primaryAddress(flow?.addresses)?.one_line || '',
      contract_date: todayInEastern(),
    });
    if (estimateId) {
      fillFromEstimate(estimateId);
    }
  }, [data, contract, flow, clientName, estimateId, fillFromEstimate]);

  const pickEstimate = (id: Id | null) => {
    set('estimate_id', id);
    fillFromEstimate(id);
  };

  const validate = () => {
    const found: FormErrors = {};
    if (!form.client_company_name.trim()) {
      found.client_company_name = 'Enter the company name.';
    }
    if (!form.client_legal_name.trim()) {
      found.client_legal_name = 'Enter the legal name.';
    }
    const price = parseAmount(form.total_monthly_price);
    if (price === null || Number.isNaN(price) || price <= 0) {
      found.total_monthly_price = 'Enter a monthly price of more than $0.';
    }
    if (!form.contract_date) {
      found.contract_date = 'Choose the date.';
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
      isSigned(contract?.status) &&
      !(await confirm({
        title: 'Send a new copy?',
        message:
          'The client already signed this contract. Saving sends them a new copy, and it waits for their signature again.',
        action: 'Save and send',
      }))
    ) {
      return;
    }
    const body = {
      client_company_name: form.client_company_name.trim(),
      client_legal_name: form.client_legal_name.trim(),
      client_representative: form.client_representative.trim(),
      service_address: form.service_address.trim(),
      total_monthly_price: parseAmount(form.total_monthly_price),
      contract_date: form.contract_date,
      signature: form.signature,
      ...(editing
        ? {}
        : {
            user_id: clientId,
            ...(form.estimate_id ? { estimate_id: form.estimate_id } : {}),
          }),
    };
    setSending(true);
    try {
      const { message } = editing
        ? await api.put(endpoints.contract(contractId), body, {
            timeout: SENDING_TIMEOUT_MS,
          })
        : await api.post(endpoints.contracts, body, {
            timeout: SENDING_TIMEOUT_MS,
          });
      notify.success(message || 'Contract sent for signature.');
      navigation.goBack();
    } catch (e) {
      // A new contract is saved only after DocuSign takes it, so a failure saves nothing;
      // an edit may have gone out before the answer was lost.
      if (editing && mayHaveSaved(e)) {
        warnMaybeSaved(e, 'contract', () => navigation.goBack());
      } else {
        notify.error(
          errorMessage(e, 'Could not send the contract. Try again.'),
        );
      }
    } finally {
      setSending(false);
    }
  };

  const estimates = flow?.estimates || [];
  const existing =
    !editing && form.estimate_id
      ? (flow?.contracts || []).find(
          row => String(row.estimate_id) === String(form.estimate_id),
        )
      : null;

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
    const note: ReturnType<typeof savingNote> = editing
      ? savingNote(contract?.status)
      : {
          tone: 'info',
          text: 'Saving makes the contract’s PDF and sends it to the client to sign through DocuSign. It shows in their app.',
        };
    body = (
      <View style={styles.form}>
        <AppText variant="small">For {clientName || 'this client'}</AppText>
        <Notice tone={note.tone}>{note.text}</Notice>
        {!editing ? (
          <PickerField
            label="Made from estimate"
            title="Made from estimate"
            options={estimates.map(row => ({
              value: row.id,
              label: row.title || `Estimate ${row.id}`,
              description: documentStatusDisplay(row.status).label,
            }))}
            value={form.estimate_id}
            onChange={pickEstimate}
            allowNone
            placeholder={
              estimates.length ? 'None' : 'The client has no estimates'
            }
            disabled={!estimates.length}
          />
        ) : null}
        {existing ? (
          <Notice tone="warning">
            This estimate already has a contract (
            {documentStatusDisplay(existing.status).label}). Saving makes
            another one.
          </Notice>
        ) : null}
        <TextField
          label="Company name"
          value={form.client_company_name}
          onChangeText={value => set('client_company_name', value)}
          error={errors.client_company_name}
        />
        <TextField
          label="Legal name"
          value={form.client_legal_name}
          onChangeText={value => set('client_legal_name', value)}
          error={errors.client_legal_name}
        />
        <TextField
          label="Representative"
          value={form.client_representative}
          onChangeText={value => set('client_representative', value)}
          placeholder="Who signs for the client"
        />
        <TextField
          label="Monthly price ($)"
          value={form.total_monthly_price}
          onChangeText={value => set('total_monthly_price', value)}
          keyboardType="decimal-pad"
          placeholder="0.00"
          error={errors.total_monthly_price}
        />
        <DateField
          label="Contract date"
          value={fromApiDate(form.contract_date)}
          onChange={value => set('contract_date', toApiDate(value))}
          error={errors.contract_date}
        />
        <TextField
          label="Service address"
          value={form.service_address}
          onChangeText={value => set('service_address', value)}
          multiline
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
      header={<Header title={editing ? 'Edit contract' : 'New contract'} />}
      footer={
        !loading && !error ? (
          <Button
            title={editing ? 'Save and send' : 'Send for signature'}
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
});

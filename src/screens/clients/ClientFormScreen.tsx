import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Building, Save, UserPlus } from '../../components/icons';
import { api } from '../../api/client';
import { endpoints, type Id } from '../../api/endpoints';
import {
  AppText,
  Button,
  EmptyState,
  Header,
  Loader,
  Notice,
  Screen,
  Section,
  SegmentedControl,
  TextField,
  type SegmentOption,
} from '../../components';
import useLoad from '../../hooks/useLoad';
import type { RootScreenProps } from '../../navigation/types';
import { space } from '../../theme';
import type { AddedClient, ClientAccount } from '../../types/clients';
import { errorMessage, notify } from '../../utils/feedback';
import { isEmail } from '../../utils/validation';
import { mayHaveSaved } from './common/sending';
import AddressFields, {
  addressBody,
  addressProblems,
  blankAddress,
  hasAddress,
} from './sheets/AddressFields';
import SheetFields, {
  areasTouched,
  blankSheet,
  defaultAreas,
  sheetBody,
  sheetProblems,
  type SetSheetValue,
} from './sheets/SheetFields';

type ClientKind = 'commercial' | 'residential';

interface ClientValues {
  name: string;
  email: string;
  cc_email: string;
  client_type: ClientKind;
}

/** POST /clients: the client, and their first sheet with the service address in it. */
interface NewClientBody {
  email: string;
  client_type: ClientKind;
  sheet: ReturnType<typeof sheetBody> & Partial<ReturnType<typeof addressBody>>;
  name?: string;
}

const TYPES: SegmentOption<ClientKind>[] = [
  { value: 'commercial', label: 'Commercial' },
  { value: 'residential', label: 'Residential' },
];

const blankClient: ClientValues = {
  name: '',
  email: '',
  cc_email: '',
  client_type: 'commercial',
};

const clientFromApi = (account: ClientAccount | null): ClientValues => ({
  name: account?.name || '',
  email: account?.email || '',
  cc_email: account?.cc_email || '',
  client_type:
    account?.client_type === 'residential' ? 'residential' : 'commercial',
});

/**
 * Adds a client, who becomes the employee's, with an optional service address and the first
 * client sheet from walking the site; the client gets an email with their sign-in. With
 * clientId, edits the client's name, email, CC email and type instead.
 */
export default function ClientFormScreen({
  navigation,
  route,
}: RootScreenProps<'ClientForm'>) {
  const { clientId, clientName } = route.params || {};
  const editing = !!clientId;
  const [values, setValues] = useState(blankClient);
  const [address, setAddress] = useState(blankAddress);
  const [sheet, setSheet] = useState(() => blankSheet('commercial', []));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const original = useRef<ClientValues | null>(null);

  const load = useCallback(async () => {
    if (!clientId) {
      return null;
    }
    const { data } = await api.get<ClientAccount>(endpoints.client(clientId));
    return data;
  }, [clientId]);
  const { data, loading, error, retry } = useLoad(load, {
    fallback: 'Could not load the client.',
    onFocus: false,
  });

  useEffect(() => {
    if (editing && data && !original.current) {
      original.current = clientFromApi(data);
      setValues(original.current);
    }
  }, [editing, data]);

  const set = <K extends keyof ClientValues>(
    field: K,
    value: ClientValues[K],
  ) => {
    setValues(current => ({ ...current, [field]: value }));
    setErrors(current => ({ ...current, [field]: '' }));
  };

  // A new type brings its own starting areas, unless some were already filled in.
  const setType = (type: ClientKind) => {
    set('client_type', type);
    if (!editing) {
      setSheet(current =>
        areasTouched(current.areas)
          ? current
          : { ...current, areas: defaultAreas(type) },
      );
    }
  };

  const setSheetField: SetSheetValue = (field, value) => {
    setSheet(current => ({ ...current, [field]: value }));
    setErrors(current => ({ ...current, [field]: '' }));
  };

  const validate = () => {
    const found: Record<string, string> = {};
    const email = values.email.trim();
    if (!email) {
      found.email = 'Enter the client’s email.';
    } else if (!isEmail(email)) {
      found.email = 'Enter a valid email.';
    }
    if (editing && values.cc_email.trim() && !isEmail(values.cc_email.trim())) {
      found.cc_email = 'Enter a valid email, or leave it empty.';
    }
    if (!editing) {
      Object.assign(
        found,
        prefixed('address', addressProblems(address, { optional: true })),
        sheetProblems(sheet, { titleRequired: false }),
      );
    }
    setErrors(found);
    return !Object.keys(found).length;
  };

  const add = async () => {
    const body: NewClientBody = {
      email: values.email.trim(),
      client_type: values.client_type,
      // The address goes inside the sheet: the server makes it the client's first address.
      // A sheet here never names an address_id: the client has none yet.
      sheet: {
        ...sheetBody(sheet),
        ...(hasAddress(address) ? addressBody(address) : {}),
      },
    };
    if (values.name.trim()) {
      body.name = values.name.trim();
    }
    const { data: client, message } = await api.post<AddedClient>(
      endpoints.clients,
      body,
    );
    const name = client?.name || client?.email || body.email;
    if (client?.credentials_emailed === false) {
      Alert.alert(
        'Client added',
        'Their welcome email with the sign-in details didn’t go out. Ask the office to send it again.',
      );
    } else {
      notify.success(
        message || 'Client added.',
        'Their sign-in details are on the way by email.',
      );
    }
    navigation.replace('Client', { clientId: client.id, name });
  };

  const update = async (id: Id) => {
    const before = original.current || blankClient;
    const body: Partial<ClientValues> = {};
    (['name', 'email', 'cc_email'] as const).forEach(field => {
      const now = values[field].trim();
      if (now !== before[field].trim()) {
        body[field] = now;
      }
    });
    if (values.client_type !== before.client_type) {
      body.client_type = values.client_type;
    }
    if (!Object.keys(body).length) {
      navigation.goBack();
      return;
    }
    const { message } = await api.patch(endpoints.client(id), body);
    notify.success(message || 'Client updated.');
    navigation.goBack();
  };

  const save = async () => {
    if (saving) {
      return;
    }
    if (!validate()) {
      notify.error('Check the highlighted fields.');
      return;
    }
    setSaving(true);
    try {
      await (clientId ? update(clientId) : add());
    } catch (e) {
      if (/email already exists/i.test(e instanceof Error ? e.message : '')) {
        setErrors(current => ({
          ...current,
          email: editing
            ? 'Another client already has this email.'
            : 'A client already has this email. If you just added them, they’re in My clients.',
        }));
        notify.error('That email is taken.');
      } else if (!editing && mayHaveSaved(e)) {
        Alert.alert(
          'The client may have been added',
          'The answer didn’t come back. Check My clients before adding them again.',
          [{ text: 'OK', onPress: () => navigation.goBack() }],
        );
      } else {
        notify.error(
          errorMessage(
            e,
            editing
              ? 'Could not save the client. Try again.'
              : 'Could not add the client. Try again.',
          ),
        );
      }
    } finally {
      setSaving(false);
    }
  };

  let body;
  if (loading) {
    body = <Loader fill label="Loading…" />;
  } else if (error) {
    body = (
      <EmptyState
        icon={Building}
        title="Couldn’t open the client"
        message={error}
        actionLabel="Try again"
        onAction={retry}
      />
    );
  } else {
    body = (
      <View style={styles.stack}>
        {!editing ? (
          <Notice tone="info">
            Add the client and walk the site: their first sheet starts their
            flow. They get an email with their sign-in for the client app.
          </Notice>
        ) : null}
        <Section label="Client">
          <View style={styles.fields}>
            <View style={styles.fields}>
              <AppText variant="label">Client type</AppText>
              <SegmentedControl
                options={TYPES}
                value={values.client_type}
                onChange={setType}
              />
              {editing &&
              values.client_type !== original.current?.client_type ? (
                <AppText variant="small">
                  The new type applies to new sheets and scopes of work; the
                  ones already made keep theirs.
                </AppText>
              ) : null}
            </View>
            <TextField
              label="Name"
              value={values.name}
              onChangeText={text => set('name', text)}
              placeholder="Company or person"
              maxLength={150}
            />
            <TextField
              label="Email"
              value={values.email}
              onChangeText={text => set('email', text)}
              placeholder="name@company.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              error={errors.email}
            />
            {!editing ? (
              <AppText variant="small" style={styles.hint}>
                They sign in to the client app with it.
              </AppText>
            ) : (
              <TextField
                label="CC email"
                value={values.cc_email}
                onChangeText={text => set('cc_email', text)}
                placeholder="Gets a copy of their emails"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                error={errors.cc_email}
              />
            )}
          </View>
        </Section>

        {!editing ? (
          <>
            <Section label="Service address (optional)">
              <AddressFields
                value={address}
                onChange={next => {
                  setAddress(next);
                  setErrors(current => withoutPrefix(current, 'address'));
                }}
                errors={unprefixed('address', errors)}
              />
            </Section>
            <Section label="First client sheet">
              <SheetFields
                values={sheet}
                set={setSheetField}
                clientType={values.client_type}
                errors={errors}
                titleRequired={false}
              />
            </Section>
          </>
        ) : null}
      </View>
    );
  }

  return (
    <Screen
      keyboard
      header={
        <Header
          title={editing ? `Edit ${clientName || 'client'}` : 'New client'}
        />
      }
      footer={
        !loading && !error ? (
          <Button
            title={editing ? 'Save' : 'Add client'}
            icon={editing ? Save : UserPlus}
            onPress={save}
            loading={saving}
          />
        ) : null
      }
    >
      {body}
    </Screen>
  );
}

// The address's problems sit beside the sheet's, under their own names.
const prefixed = (prefix: string, found: Record<string, string>) =>
  Object.fromEntries(
    Object.entries(found).map(([key, value]) => [`${prefix}.${key}`, value]),
  );
const unprefixed = (prefix: string, found: Record<string, string>) =>
  Object.fromEntries(
    Object.entries(found)
      .filter(([key]) => key.startsWith(`${prefix}.`))
      .map(([key, value]) => [key.slice(prefix.length + 1), value]),
  );
const withoutPrefix = (found: Record<string, string>, prefix: string) =>
  Object.fromEntries(
    Object.entries(found).filter(([key]) => !key.startsWith(`${prefix}.`)),
  );

const styles = StyleSheet.create({
  stack: { gap: space.xl },
  fields: { gap: space.md },
  hint: { marginTop: -space.xs },
});

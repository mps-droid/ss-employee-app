import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ClipboardList, ListChecks, Save } from '../../../components/icons';
import { api, readItems } from '../../../api/client';
import { endpoints } from '../../../api/endpoints';
import {
  AppText,
  Button,
  EmptyState,
  Header,
  Loader,
  Notice,
  Screen,
} from '../../../components';
import useLoad from '../../../hooks/useLoad';
import type { RootScreenProps } from '../../../navigation/types';
import { space } from '../../../theme';
import type { ClientAddress, Sheet } from '../../../types/clients';
import { formatDateTime } from '../../../utils/date';
import { errorMessage, notify } from '../../../utils/feedback';
import ShareControl from '../common/ShareControl';
import SheetFields, {
  blankSheet,
  sheetBody,
  sheetFromApi,
  sheetProblems,
  type SetSheetValue,
  type SheetValues,
} from './SheetFields';

/**
 * A client sheet: the record of a walk through the client's site, its areas, counts and
 * floors. A scope of work is made from it. Params: clientId, clientName and clientType;
 * sheetId to open a saved one.
 */
export default function SheetFormScreen({
  navigation,
  route,
}: RootScreenProps<'SheetForm'>) {
  const { clientId, clientName, clientType, sheetId } = route.params;
  const editing = !!sheetId;
  const [values, setValues] = useState(() => blankSheet(clientType, []));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [sharedAt, setSharedAt] = useState<string | null>(null);
  const original = useRef<SheetValues | null>(null);
  const filled = useRef(false);

  const load = useCallback(async () => {
    const [sheet, addresses] = await Promise.all([
      sheetId
        ? api.get<Sheet>(endpoints.sheet(sheetId)).then(({ data }) => data)
        : Promise.resolve(null),
      api
        .get(endpoints.clientAddresses(clientId))
        .then(({ data }) => readItems<ClientAddress>(data)),
    ]);
    return { sheet, addresses };
  }, [sheetId, clientId]);

  const { data, loading, error, retry } = useLoad(load, {
    fallback: 'Could not load the sheet.',
    onFocus: false,
  });
  const sheet = data?.sheet;
  const addresses = data?.addresses || [];

  useEffect(() => {
    if (!data || filled.current) {
      return;
    }
    filled.current = true;
    const next = data.sheet
      ? sheetFromApi(data.sheet)
      : blankSheet(clientType, data.addresses);
    original.current = next;
    setValues(next);
    setSharedAt(data.sheet?.shared_at || null);
  }, [data, clientType]);

  const set: SetSheetValue = (field, value) => {
    setValues(current => ({ ...current, [field]: value }));
    setErrors(current => ({ ...current, [field]: '' }));
  };

  // A sheet can point at an address the office has since removed; it can't be saved again.
  const addressGone =
    editing &&
    values.address_id !== 'none' &&
    !addresses.some(
      address => String(address.id) === String(values.address_id),
    );

  const save = async () => {
    if (saving) {
      return;
    }
    const found = sheetProblems(values);
    setErrors(found);
    if (Object.keys(found).length) {
      notify.error('Check the highlighted fields.');
      return;
    }
    const body = sheetBody(values, { withAddress: true });
    if (
      editing &&
      String(values.address_id) === String(original.current?.address_id)
    ) {
      delete body.address_id;
    }
    setSaving(true);
    try {
      const { message } = sheetId
        ? await api.patch(endpoints.sheet(sheetId), body)
        : await api.post(endpoints.clientSheets(clientId), body);
      notify.success(message || 'Client sheet saved.');
      navigation.goBack();
    } catch (e) {
      notify.error(errorMessage(e, 'Could not save the sheet. Try again.'));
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
        icon={ClipboardList}
        title="Couldn’t open the sheet"
        message={error}
        actionLabel="Try again"
        onAction={retry}
      />
    );
  } else {
    body = (
      <View style={styles.stack}>
        <AppText variant="small">For {clientName || 'this client'}</AppText>
        {sheetId ? (
          <>
            <ShareControl
              sharedAt={sharedAt}
              shareUrl={endpoints.shareSheet(sheetId)}
              unshareUrl={endpoints.unshareSheet(sheetId)}
              noun="this sheet"
              notice="The client gets a notice in their app and an email."
              onChanged={setSharedAt}
            />
            <Button
              title="Make a scope of work from this sheet"
              icon={ListChecks}
              variant="outline"
              onPress={() =>
                navigation.navigate('ScopeDetails', {
                  clientId,
                  clientName,
                  sheetId,
                })
              }
            />
          </>
        ) : (
          <Notice tone="info">
            A sheet records the site: its areas, counts and floors. Fill in the
            counts so a scope of work can be made from it.
          </Notice>
        )}
        {addressGone ? (
          <Notice tone="warning">
            The office removed this sheet’s address. It stays on the sheet until
            you choose another address, or “No address yet”.
          </Notice>
        ) : null}
        <SheetFields
          values={values}
          set={set}
          clientType={clientType}
          addresses={addresses}
          errors={errors}
        />
        {sheet ? (
          <AppText variant="small">
            Last changed {formatDateTime(sheet.updated_at)}
          </AppText>
        ) : null}
      </View>
    );
  }

  return (
    <Screen
      keyboard
      header={<Header title={editing ? 'Client sheet' : 'New client sheet'} />}
      footer={
        !loading && !error ? (
          <Button
            title={editing ? 'Save' : 'Add sheet'}
            icon={Save}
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

const styles = StyleSheet.create({
  stack: { gap: space.lg },
});

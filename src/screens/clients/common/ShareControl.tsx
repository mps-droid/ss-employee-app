import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Eye, EyeOff } from '../../../components/icons';
import { AppText, Button, Card } from '../../../components';
import { api } from '../../../api/client';
import { colors, space } from '../../../theme';
import { confirm } from '../../../utils/confirm';
import { formatDate } from '../../../utils/date';
import { errorMessage, notify } from '../../../utils/feedback';

export interface ShareControlProps {
  /** When it was shown to the client; null while it isn't. */
  sharedAt?: string | null;
  shareUrl: string;
  unshareUrl: string;
  onChanged?: (sharedAt: string | null) => void;
  noun?: string;
  notice?: string;
}

/**
 * Whether the client sees a document in their app, with the button that shows it to them or
 * stops showing it. Showing it sends the client a notice (and, for some documents, an email);
 * sending a document to sign shows it too. `onChanged` gets the new shared_at.
 */
export default function ShareControl({
  sharedAt,
  shareUrl,
  unshareUrl,
  onChanged,
  noun = 'this',
  notice = 'The client gets a notice in their app.',
}: ShareControlProps) {
  const [busy, setBusy] = useState(false);

  const run = async (share: boolean) => {
    const ok = await confirm(
      share
        ? {
            title: 'Show it to the client?',
            message: `${noun.charAt(0).toUpperCase()}${noun.slice(
              1,
            )} appears in the client’s app. ${notice}`,
            action: 'Show',
          }
        : {
            title: 'Stop showing it?',
            message: `The client no longer sees ${noun} in their app.`,
            action: 'Stop showing',
            destructive: true,
          },
    );
    if (!ok) {
      return;
    }
    setBusy(true);
    try {
      // Each share route answers with the record, or { id, shared_at }.
      const { data, message } = await api.post<{
        shared_at?: string | null;
      } | null>(share ? shareUrl : unshareUrl);
      notify.success(
        message || (share ? 'Shared with the client.' : 'No longer shared.'),
      );
      onChanged?.(data?.shared_at ?? (share ? new Date().toISOString() : null));
    } catch (e) {
      notify.error(errorMessage(e, 'Could not change that. Try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={styles.card}>
      <View style={styles.text}>
        <AppText variant="bodyStrong">
          {sharedAt ? 'In the client’s app' : 'Not in the client’s app'}
        </AppText>
        <AppText variant="small" color={colors.mutedForeground}>
          {sharedAt
            ? `Shown to the client since ${formatDate(sharedAt)}.`
            : 'Only you and the office see it.'}
        </AppText>
      </View>
      <Button
        title={sharedAt ? 'Stop showing' : 'Show to client'}
        icon={sharedAt ? EyeOff : Eye}
        variant="outline"
        size="sm"
        fullWidth={false}
        loading={busy}
        onPress={() => run(!sharedAt)}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  text: { flex: 1, gap: space.xxs },
});

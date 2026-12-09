import React from 'react';
import { StyleSheet, View } from 'react-native';
import { ChevronRight } from '../../components/icons';
import { AppText, Card, StatusPill } from '../../components';
import { supplyStatusDisplay } from '../../constants/statuses';
import { colors, space } from '../../theme';
import type { SupplyRequest } from '../../types/supplies';
import { formatDateTime, formatDay } from '../../utils/date';

export const kindLabel = (kind?: string | null) =>
  kind === 'equipment' ? 'Equipment' : 'Supply';

interface SupplyCardProps {
  request: SupplyRequest;
  /** Name the visit it was asked from, in a list of every visit's requests. */
  showVisit?: boolean;
  onPress?: () => void;
}

// One supply or equipment request in a list.
export default function SupplyCard({
  request,
  showVisit,
  onPress,
}: SupplyCardProps) {
  const status = supplyStatusDisplay(request.status);
  const item = request.item?.name || 'Item';
  const visit = request.visit;
  return (
    <Card
      onPress={onPress}
      accessibilityLabel={`${item}, ${request.quantity}, ${status.label}`}
    >
      <View style={styles.row}>
        <View style={styles.text}>
          <View style={styles.pills}>
            <StatusPill label={status.label} tone={status.tone} />
            <StatusPill label={kindLabel(request.kind)} tone="neutral" />
          </View>
          <AppText variant="subtitle" numberOfLines={2}>
            {item} × {request.quantity}
          </AppText>
          {request.granted_quantity !== null &&
          request.granted_quantity !== undefined &&
          request.granted_quantity !== request.quantity ? (
            <AppText variant="small">
              Granted {request.granted_quantity}
            </AppText>
          ) : null}
          {showVisit && visit ? (
            <AppText variant="small" numberOfLines={1}>
              {[visit.title, formatDay(visit.date)].filter(Boolean).join(' · ')}
            </AppText>
          ) : null}
          <AppText variant="caption">
            {request.mine
              ? 'You asked'
              : `${request.requested_by?.name || 'Someone'} asked`}
            {request.requested_at
              ? ` · ${formatDateTime(request.requested_at)}`
              : ''}
          </AppText>
        </View>
        <ChevronRight size={20} color={colors.mutedForeground} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  text: { flex: 1, gap: space.xs },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
});

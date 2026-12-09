import React from 'react';
import { StyleSheet, View } from 'react-native';
import type { Id } from '../../api/endpoints';
import {
  CalendarDays,
  ChevronRight,
  MapPin,
  UserRound,
  type LucideIcon,
} from '../../components/icons';
import { AppText, Card, StatusPill } from '../../components';
import { jobTypeName, myJobOn } from '../../constants/roles';
import { visitStatusDisplay } from '../../constants/statuses';
import { colors, space } from '../../theme';
import type { VisitRow } from '../../types/visits';
import { visitAddress, visitClient, visitTitle, visitWhen } from './visitText';

interface LineProps {
  icon: LucideIcon;
  text: string;
}

const Line = ({ icon: Icon, text }: LineProps) =>
  text ? (
    <View style={styles.inline}>
      <Icon size={15} color={colors.mutedForeground} />
      <AppText variant="small" numberOfLines={1} style={styles.lineText}>
        {text}
      </AppText>
    </View>
  ) : null;

export interface VisitCardProps {
  visit: VisitRow;
  /** The signed-in employee, whose job on the visit shows as a pill. */
  userId?: Id | null;
  onPress?: () => void;
}

export default function VisitCard({ visit, userId, onPress }: VisitCardProps) {
  const status = visitStatusDisplay(visit.status);
  const title = visitTitle(visit);
  const when = visitWhen(visit);
  const job = jobTypeName(myJobOn(visit, userId));

  return (
    <Card
      onPress={onPress}
      accessibilityLabel={`${title}, ${status.label}${when ? `, ${when}` : ''}`}
    >
      <View style={styles.body}>
        <View style={styles.text}>
          <View style={styles.pills}>
            <StatusPill label={status.label} tone={status.tone} />
            {job ? <StatusPill label={job} tone="neutral" /> : null}
          </View>
          <AppText variant="subtitle" numberOfLines={2}>
            {title}
          </AppText>
          <Line icon={CalendarDays} text={when} />
          <Line icon={UserRound} text={visitClient(visit)} />
          <Line icon={MapPin} text={visitAddress(visit)} />
        </View>
        <ChevronRight size={20} color={colors.mutedForeground} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  body: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  text: { flex: 1, gap: space.xs },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  lineText: { flex: 1 },
});

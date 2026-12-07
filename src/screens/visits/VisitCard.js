import React from 'react';
import { StyleSheet, View } from 'react-native';
import {
  CalendarDays,
  ChevronRight,
  MapPin,
  UserRound,
} from '../../components/icons';
import { AppText, Card, StatusPill } from '../../components';
import { jobTypeName, myJobOn } from '../../constants/roles';
import { visitStatusDisplay } from '../../constants/statuses';
import { colors, space } from '../../theme';
import { visitAddress, visitClient, visitTitle, visitWhen } from './visitText';

const Line = ({ icon: Icon, text }) =>
  text ? (
    <View style={styles.inline}>
      <Icon size={15} color={colors.mutedForeground} />
      <AppText variant="small" numberOfLines={1} style={styles.lineText}>
        {text}
      </AppText>
    </View>
  ) : null;

export default function VisitCard({ visit, userId, onPress }) {
  const status = visitStatusDisplay(visit?.status);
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

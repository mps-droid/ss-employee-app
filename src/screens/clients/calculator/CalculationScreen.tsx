import React, { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Calculator,
  FilePenLine,
  FileText,
  Gavel,
} from '../../../components/icons';
import { api } from '../../../api/client';
import { endpoints } from '../../../api/endpoints';
import {
  AppText,
  Button,
  Card,
  EmptyState,
  Header,
  InfoRow,
  Loader,
  Screen,
  Section,
  StatTile,
  TextField,
} from '../../../components';
import useLoad from '../../../hooks/useLoad';
import type { RootScreenProps } from '../../../navigation/types';
import { space } from '../../../theme';
import type { Calculation } from '../../../types/calculations';
import type { Scope } from '../../../types/clients';
import { formatDateTime } from '../../../utils/date';
import { errorMessage, notify } from '../../../utils/feedback';
import { formatMoney, parseAmount } from '../../../utils/money';
import { BID_TERMS, COUNTS, bidFigures } from './calculatorMath';

const startTerms = () =>
  Object.fromEntries(
    BID_TERMS.map(({ field, start }) => [field, String(start)]),
  );

/**
 * A saved cost calculation: what the work costs, and the bids worked out from it. A new bid
 * takes a profit margin, overhead, a risk buffer and a commission. From a bid, make an
 * estimate at that price, or a quote. Params: calculationId; clientId and clientName.
 */
export default function CalculationScreen({
  navigation,
  route,
}: RootScreenProps<'Calculation'>) {
  const { calculationId, clientName: passedName } = route.params;
  const [terms, setTerms] = useState(startTerms);
  const [termErrors, setTermErrors] = useState<Record<string, string>>({});
  const [bidding, setBidding] = useState(false);

  const load = useCallback(async () => {
    const { data: calculation } = await api.get<Calculation>(
      endpoints.costCalculation(calculationId),
    );
    const scope = calculation.scope_of_work_id
      ? await api
          .get<Scope>(endpoints.scope(calculation.scope_of_work_id))
          .then(({ data }) => data)
          .catch(() => null)
      : null;
    return { calculation, scope };
  }, [calculationId]);
  const { data, loading, error, retry, reload } = useLoad(load, {
    fallback: 'Could not load the calculation.',
  });

  const calculation = data?.calculation;
  const clientId = calculation?.client_id ?? route.params.clientId;
  const clientName = passedName || '';
  const forms = {
    clientId,
    clientName,
    calculationId,
    scopeId: calculation?.scope_of_work_id || undefined,
  };

  const preview = bidFigures(
    calculation?.total_operational_cost,
    Object.fromEntries(
      BID_TERMS.map(({ field }) => [field, parseAmount(terms[field]) || 0]),
    ),
  );

  const workOutBid = async () => {
    const found: Record<string, string> = {};
    const body: Record<string, number> = {};
    BID_TERMS.forEach(({ field }) => {
      const value = parseAmount(terms[field]);
      if (value === null || Number.isNaN(value)) {
        found[field] = 'Enter a number of 0 or more.';
      } else {
        body[field] = value;
      }
    });
    setTermErrors(found);
    if (Object.keys(found).length) {
      return;
    }
    setBidding(true);
    try {
      const { message } = await api.post(
        endpoints.costCalculationBids(calculationId),
        body,
      );
      notify.success(message || 'Bid worked out.');
      await reload();
    } catch (e) {
      notify.error(errorMessage(e, 'Could not work out the bid. Try again.'));
    } finally {
      setBidding(false);
    }
  };

  let body;
  if (loading) {
    body = <Loader fill label="Loading the calculation…" />;
  } else if (error || !calculation) {
    body = (
      <EmptyState
        icon={Calculator}
        title="Couldn’t open the calculation"
        message={error}
        actionLabel="Try again"
        onAction={retry}
      />
    );
  } else {
    const bids = calculation.bids || [];
    const tasks = calculation.custom_tasks || [];
    body = (
      <View style={styles.stack}>
        <AppText variant="small">
          {[
            clientName ? `For ${clientName}` : '',
            data.scope ? `pricing “${data.scope.title}”` : '',
            `worked out ${formatDateTime(calculation.created_at)}`,
          ]
            .filter(Boolean)
            .join(', ')}
          . It stays in the office.
        </AppText>

        <Section label="What it costs">
          <View style={styles.list}>
            <View style={styles.tiles}>
              <StatTile
                label="Hours"
                value={String(calculation.estimated_hours ?? '–')}
              />
              <StatTile
                label="Hours each"
                value={String(calculation.hours_per_employee ?? '–')}
              />
            </View>
            <View style={styles.tiles}>
              <StatTile
                label="Labor"
                value={formatMoney(calculation.labor_cost)}
              />
              <StatTile
                label="Supplies"
                value={formatMoney(
                  (Number(calculation.equipment_cost) || 0) +
                    (Number(calculation.chemical_cost) || 0),
                )}
              />
            </View>
            <StatTile
              label="Cost to do the work"
              value={formatMoney(calculation.total_operational_cost)}
            />
          </View>
        </Section>

        <Card>
          <View style={styles.list}>
            <InfoRow label="Property" value={calculation.property_name} />
            <InfoRow
              label="Square feet"
              value={String(calculation.estimated_sqft ?? '')}
            />
            <InfoRow
              label="Counts"
              value={COUNTS.map(
                ({ field, label }) => `${label} ${calculation[field] ?? 0}`,
              ).join(' · ')}
            />
            <InfoRow
              label="Walkaround"
              value={`${calculation.walkaround_minutes ?? 0} minutes`}
            />
            <InfoRow
              label="Crew"
              value={`${calculation.employee_count ?? 1} at ${formatMoney(
                calculation.hourly_wage,
                '$0.00',
              )} an hour`}
            />
            {tasks.map(task => (
              <InfoRow
                key={task.id}
                label="Extra task"
                value={[
                  task.service_name,
                  task.estimated_minutes ? `${task.estimated_minutes} min` : '',
                  task.equipment_cost
                    ? `equipment ${formatMoney(task.equipment_cost)}`
                    : '',
                  task.chemical_cost
                    ? `chemicals ${formatMoney(task.chemical_cost)}`
                    : '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              />
            ))}
          </View>
        </Card>

        <Section label={`Bids (${bids.length})`}>
          <View style={styles.list}>
            {bids.map((bid, index) => (
              <Card key={bid.id}>
                <View style={styles.list}>
                  <AppText variant="small">
                    {index === 0 ? 'Newest · ' : ''}
                    {formatDateTime(bid.created_at)} ·{' '}
                    {bid.profit_margin_percentage}% margin,{' '}
                    {bid.overhead_percentage}% overhead,{' '}
                    {formatMoney(bid.risk_buffer_amount, '$0.00')} buffer
                  </AppText>
                  <AppText variant="heading">
                    {formatMoney(bid.recommended_bid)}
                  </AppText>
                  <AppText variant="small">
                    Lowest {formatMoney(bid.minimum_bid)} · highest{' '}
                    {formatMoney(bid.maximum_bid)} · commission{' '}
                    {formatMoney(bid.commission_amount)} (
                    {bid.commission_percentage}%)
                  </AppText>
                  <Button
                    title="Make an estimate at this bid"
                    icon={FilePenLine}
                    variant="outline"
                    onPress={() =>
                      navigation.navigate('EstimateForm', {
                        ...forms,
                        bidId: bid.id,
                      })
                    }
                  />
                </View>
              </Card>
            ))}
            {!bids.length ? (
              <AppText variant="small">
                No bids yet. Work one out below, or make an estimate straight
                from the cost.
              </AppText>
            ) : null}
          </View>
        </Section>

        <Section label="Work out a bid">
          <View style={styles.list}>
            <View style={styles.grid}>
              {BID_TERMS.map(({ field, label }) => (
                <TextField
                  key={field}
                  label={label}
                  value={terms[field]}
                  onChangeText={text => {
                    setTerms(current => ({ ...current, [field]: text }));
                    setTermErrors(current => ({ ...current, [field]: '' }));
                  }}
                  keyboardType="decimal-pad"
                  error={termErrors[field]}
                  style={styles.cell}
                />
              ))}
            </View>
            <AppText variant="small">
              About {formatMoney(preview.recommended_bid)} recommended (lowest{' '}
              {formatMoney(preview.minimum_bid)}, highest{' '}
              {formatMoney(preview.maximum_bid)}).
            </AppText>
            <Button
              title="Work out the bid"
              icon={Gavel}
              variant="dark"
              onPress={workOutBid}
              loading={bidding}
            />
          </View>
        </Section>

        <Section label="Next">
          <View style={styles.list}>
            {!bids.length ? (
              <Button
                title="Make an estimate from this cost"
                icon={FilePenLine}
                variant="outline"
                onPress={() => navigation.navigate('EstimateForm', forms)}
              />
            ) : null}
            <Button
              title="Make a quote priced from this"
              icon={FileText}
              variant="outline"
              onPress={() => navigation.navigate('QuoteForm', forms)}
            />
          </View>
        </Section>
      </View>
    );
  }

  return (
    <Screen
      keyboard
      header={<Header title={calculation?.property_name || 'Calculation'} />}
    >
      {body}
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.xl },
  list: { gap: space.sm },
  tiles: { flexDirection: 'row', gap: space.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  cell: { flexBasis: '47%', flexGrow: 1 },
});

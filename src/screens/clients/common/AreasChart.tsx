import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { ChevronDown, ChevronRight } from '../../../components/icons';
import { AppText } from '../../../components';
import { colors, space } from '../../../theme';
import type { SheetArea } from '../../../types/clients';

// What an area of a sheet holds, in words.
const areaText = (area: SheetArea) =>
  [
    area.stalls ? `${area.stalls} trash cans or stalls` : '',
    area.sinks ? `${area.sinks} desks or sinks` : '',
    area.restrooms ? `${area.restrooms} rooms or restrooms` : '',
    area.num_desks_trash_cans
      ? `${area.num_desks_trash_cans} desks, trash cans or restrooms`
      : '',
    area.flooring_type,
    area.special_requests ? `Hot spots: ${area.special_requests}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

export interface AreasChartProps {
  areas?: ReadonlyArray<SheetArea> | null;
  emptyText?: string;
}

/**
 * A client sheet's areas and what's in each, read-only and closed to start: the walk-through
 * the scope of work or the price was made from.
 */
export default function AreasChart({
  areas,
  emptyText = 'No areas.',
}: AreasChartProps) {
  const [open, setOpen] = useState(false);
  const list = areas || [];
  return (
    <View style={styles.stack}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(value => !value)}
        style={styles.toggle}
      >
        {open ? (
          <ChevronDown size={18} color={colors.foreground} />
        ) : (
          <ChevronRight size={18} color={colors.foreground} />
        )}
        <AppText variant="bodyStrong">
          {open ? 'Hide the areas' : `Show the areas (${list.length})`}
        </AppText>
      </Pressable>
      {open ? (
        <View>
          {list.map((area, index) => (
            <View
              key={area.id || `${area.service_area}-${index}`}
              style={styles.area}
            >
              <AppText variant="bodyStrong">{area.service_area}</AppText>
              <AppText variant="small">
                {areaText(area) || 'Nothing counted'}
              </AppText>
            </View>
          ))}
          {!list.length ? <AppText variant="small">{emptyText}</AppText> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.xs },
  toggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingVertical: space.xs,
  },
  area: {
    gap: 2,
    paddingVertical: space.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
});

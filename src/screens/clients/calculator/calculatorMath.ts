// The cost calculator's sums, as the server works them out (ss-backend
// src/modules/sales/services/calculator.service.js). The app repeats them only to show a
// live figure while the form is filled in; after saving, the server's numbers count.

import { roundMoney, type Amount } from '../../../utils/money';

export type CountField =
  | 'room_count'
  | 'restroom_count'
  | 'kitchen_count'
  | 'stall_count'
  | 'trash_can_count';

export type FloorField =
  | 'carpet_percentage'
  | 'concrete_percentage'
  | 'vct_lvt_percentage'
  | 'tile_percentage';

export type BidTermField =
  | 'profit_margin_percentage'
  | 'overhead_percentage'
  | 'risk_buffer_amount'
  | 'commission_percentage';

// The counts on a calculation, with the setting each is priced by.
export const COUNTS: ReadonlyArray<{
  field: CountField;
  label: string;
  setting: string;
}> = [
  { field: 'room_count', label: 'Rooms', setting: 'ROOM' },
  { field: 'restroom_count', label: 'Restrooms', setting: 'RESTROOM' },
  { field: 'kitchen_count', label: 'Kitchens', setting: 'KITCHEN' },
  { field: 'stall_count', label: 'Stalls', setting: 'STALL' },
  { field: 'trash_can_count', label: 'Trash cans', setting: 'TRASH_CAN' },
];

export const FLOORS: ReadonlyArray<{
  field: FloorField;
  label: string;
  setting: string;
}> = [
  { field: 'carpet_percentage', label: 'Carpet', setting: 'CARPET' },
  { field: 'concrete_percentage', label: 'Concrete', setting: 'CONCRETE' },
  { field: 'vct_lvt_percentage', label: 'VCT/LVT', setting: 'VCT_LVT' },
  { field: 'tile_percentage', label: 'Tile', setting: 'TILE' },
];

// The office's starting terms for a bid (the server's own defaults differ, so all four are
// always sent).
export const BID_TERMS: ReadonlyArray<{
  field: BidTermField;
  label: string;
  start: number;
}> = [
  { field: 'profit_margin_percentage', label: 'Profit margin (%)', start: 30 },
  { field: 'overhead_percentage', label: 'Overhead (%)', start: 10 },
  { field: 'risk_buffer_amount', label: 'Risk buffer ($)', start: 25 },
  { field: 'commission_percentage', label: 'Commission (%)', start: 7 },
];

export const DEFAULT_HOURLY_WAGE = 18;

/** A setting's minutes for one kind of item; the minutes may come as text. */
export interface MinutesSetting {
  client_type?: string | null;
  item_type: string;
  minutes_per_unit?: number | string | null;
}

/** Minutes per unit by item: { SQFT: 12, ROOM: 5, … }. */
export type PerUnit = Record<string, number>;

/** Minutes per unit for one client type, by item: { SQFT: 12, ROOM: 5, … }. */
export const minutesPerUnit = (
  settings: ReadonlyArray<MinutesSetting> | null | undefined,
  clientType?: string | null,
): PerUnit => {
  const type = String(clientType || 'commercial').toUpperCase();
  const out: PerUnit = {};
  (settings || []).forEach(setting => {
    if (String(setting.client_type).toUpperCase() === type) {
      out[setting.item_type] = Number(setting.minutes_per_unit) || 0;
    }
  });
  return out;
};

const n = (value: unknown) => Number(value) || 0;

type Figure = number | string | null | undefined;

/** The numbers a calculation is worked out from; anything left out counts as 0. */
export interface WorkInput {
  sqft?: Figure;
  counts?: Partial<Record<CountField, Figure>>;
  walkaround?: Figure;
  employees?: Figure;
  wage?: Figure;
  floorMix?: Partial<Record<FloorField, Figure>>;
  floorSqft?: Figure;
  tasks?: ReadonlyArray<{
    minutes?: Figure;
    equipment?: Figure;
    chemical?: Figure;
  }>;
}

/**
 * Hours and costs for the given numbers: { sqft, counts {field: n}, walkaround, employees,
 * wage, floorMix {field: pct}, floorSqft, tasks [{ minutes, equipment, chemical }] }. The
 * floor mix is a sheet's; with no square feet given, it counts that sheet's (floorSqft).
 */
export const workOut = (numbers: WorkInput, perUnit: PerUnit) => {
  const sqft = n(numbers.sqft);
  let minutes = (sqft / 1000) * n(perUnit.SQFT);
  COUNTS.forEach(({ field, setting }) => {
    minutes += n(numbers.counts?.[field]) * n(perUnit[setting]);
  });
  minutes += n(numbers.walkaround);
  const floorSqft = sqft || n(numbers.floorSqft);
  FLOORS.forEach(({ field, setting }) => {
    minutes +=
      ((floorSqft * n(numbers.floorMix?.[field])) / 100 / 1000) *
      n(perUnit[setting]);
  });
  let equipment = 0;
  let chemical = 0;
  (numbers.tasks || []).forEach(task => {
    minutes += n(task.minutes);
    equipment += n(task.equipment);
    chemical += n(task.chemical);
  });
  const hours = minutes / 60;
  const employees = n(numbers.employees) || 1;
  const labor = hours * n(numbers.wage);
  return {
    estimated_hours: Number(hours.toFixed(2)),
    hours_per_employee: Number((hours / employees).toFixed(2)),
    labor_cost: roundMoney(labor),
    equipment_cost: roundMoney(equipment),
    chemical_cost: roundMoney(chemical),
    total_operational_cost: roundMoney(labor + equipment + chemical),
  };
};

/** A bid's figures from an operational cost and the four terms. */
export const bidFigures = (
  cost: Amount,
  terms: Partial<Record<BidTermField, Figure>>,
) => {
  const c = n(cost);
  const recommended =
    c +
    (c * n(terms.profit_margin_percentage)) / 100 +
    (c * n(terms.overhead_percentage)) / 100 +
    n(terms.risk_buffer_amount);
  return {
    minimum_bid: roundMoney(c + (c * n(terms.overhead_percentage)) / 100),
    recommended_bid: roundMoney(recommended),
    maximum_bid: roundMoney(recommended * 1.15),
    commission_amount: roundMoney(
      (recommended * n(terms.commission_percentage)) / 100,
    ),
  };
};

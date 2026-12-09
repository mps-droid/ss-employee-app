/**
 * The cost calculator, as ss-backend's sales mapper sends it: what a scope of work costs to do,
 * and the bids worked out from it.
 */

/** How much of a sheet's floor is each kind, in percent. */
export interface FloorMix {
  carpet_percentage: number;
  concrete_percentage: number;
  vct_lvt_percentage: number;
  tile_percentage: number;
}

/**
 * GET /cost-calculations/draft: what a new calculation would start from, saving nothing. The
 * counts come from the scope's sheet (rooms are its areas), the crew from the scope, and the
 * floor mix from the sheet; without a sheet they are 0.
 */
export interface CalculationDraft {
  client_id: number;
  scope_of_work_id: number | null;
  client_sheet_id: number | null;
  property_name: string | null;
  client_type: string | null;
  estimated_sqft: number;
  room_count: number;
  restroom_count: number;
  stall_count: number;
  kitchen_count: number;
  trash_can_count: number;
  walkaround_minutes: number;
  employee_count: number;
  floor_mix: FloorMix;
}

/** A task the calculator adds by hand. */
export interface CalculationTask {
  id: number;
  service_name: string;
  estimated_minutes: number;
  equipment_cost: number | null;
  chemical_cost: number | null;
  notes: string | null;
}

/** A bid worked out from a calculation. */
export interface Bid {
  id: number;
  cost_calculation_id: number;
  operational_cost: number | null;
  profit_margin_percentage: number;
  overhead_percentage: number;
  risk_buffer_amount: number | null;
  minimum_bid: number | null;
  recommended_bid: number | null;
  maximum_bid: number | null;
  commission_percentage: number;
  commission_amount: number | null;
  created_by: number | null;
  created_at: string;
}

/** What a scope of work costs to do. One read on its own also carries its bids, newest first. */
export interface Calculation {
  id: number;
  client_id: number;
  scope_of_work_id: number | null;
  client_sheet_id: number | null;
  property_name: string | null;
  estimated_sqft: number;
  room_count: number | null;
  restroom_count: number | null;
  stall_count: number | null;
  kitchen_count: number | null;
  trash_can_count: number | null;
  walkaround_minutes: number;
  employee_count: number | null;
  hourly_wage: number | null;
  estimated_minutes: number;
  estimated_hours: number;
  hours_per_employee: number;
  labor_cost: number | null;
  equipment_cost: number | null;
  chemical_cost: number | null;
  total_operational_cost: number | null;
  created_by: number | null;
  created_at: string;
  custom_tasks: CalculationTask[];
  bids?: Bid[];
}

export type ClientType = 'COMMERCIAL' | 'RESIDENTIAL';

/** How many minutes one unit of something takes, by kind of client. */
export interface CalculationSetting {
  id: number;
  client_type: ClientType;
  item_type: string;
  minutes_per_unit: number;
}

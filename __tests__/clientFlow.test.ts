import {
  documentStatusDisplay,
  isSigned,
  savingNote,
} from '../src/constants/documents';
import {
  BID_TERMS,
  bidFigures,
  minutesPerUnit,
  workOut,
} from '../src/screens/clients/calculator/calculatorMath';
import {
  lineFromApi,
  lineToApi,
} from '../src/screens/clients/common/LineItems';
import {
  priceLineFromApi,
  priceLinesTotal,
  priceLineToApi,
} from '../src/screens/clients/estimates/PriceLines';
import { formatDate, readApiDate } from '../src/utils/date';
import {
  amountText,
  formatMoney,
  linesTotal,
  parseAmount,
} from '../src/utils/money';

describe('dates the office keeps as text', () => {
  it('reads ISO dates, timestamps and the US formats the panel allows', () => {
    expect(readApiDate('2026-11-10')).toBe('2026-11-10');
    expect(readApiDate('2026-11-10T00:00:00.000Z')).toBe('2026-11-10');
    expect(readApiDate('11/10/2026')).toBe('2026-11-10');
    expect(readApiDate(' 1/5/2026 ')).toBe('2026-01-05');
    expect(readApiDate('1-5-2026')).toBe('2026-01-05');
  });

  it('gives nothing for what is not a date', () => {
    expect(readApiDate('13/01/2026')).toBe('');
    expect(readApiDate('next week')).toBe('');
    expect(readApiDate('')).toBe('');
    expect(readApiDate(null)).toBe('');
    expect(readApiDate(undefined)).toBe('');
  });

  it('shows US-format text the same way as ISO dates', () => {
    expect(formatDate('11/10/2026')).toBe('11/10/2026');
    expect(formatDate('1/5/2026')).toBe('01/05/2026');
  });
});

describe('money', () => {
  it('reads typed amounts', () => {
    expect(parseAmount('1,250.50')).toBe(1250.5);
    expect(parseAmount('$40')).toBe(40);
    expect(parseAmount('.5')).toBe(0.5);
    expect(parseAmount('')).toBeNull();
    expect(Number.isNaN(parseAmount('ten'))).toBe(true);
    expect(Number.isNaN(parseAmount('-5'))).toBe(true);
  });

  it('writes amounts back for a field', () => {
    expect(amountText(1250.5)).toBe('1250.50');
    expect(amountText(40)).toBe('40');
    expect(amountText(null)).toBe('');
    expect(amountText('x')).toBe('');
  });

  it('shows amounts in dollars, with a fallback', () => {
    expect(formatMoney(1234.5)).toBe('$1,234.50');
    expect(formatMoney('99')).toBe('$99.00');
    expect(formatMoney(null, 'No price yet')).toBe('No price yet');
  });

  it('totals lines by hours or square feet, in whole cents', () => {
    expect(
      linesTotal([
        { quantity: 2, unit_price: 10, calculation_type: 'hour', hour: 3 },
        { quantity: 1, unit_price: 0.1 },
        { quantity: 1, unit_price: 0.2, calculation_type: 'sqft', sqft: 0 },
      ]),
    ).toBe(60.3);
  });
});

describe('document statuses', () => {
  it('names a sent quote and unknown codes', () => {
    expect(documentStatusDisplay('SAVED')).toEqual({
      label: 'Sent',
      tone: 'info',
    });
    expect(documentStatusDisplay('something_new').label).toBe('Something new');
  });

  it('warns that saving a signed document sends it back for signature', () => {
    expect(isSigned('signed')).toBe(true);
    expect(isSigned('SIGNED')).toBe(true);
    expect(isSigned('pending_signature')).toBe(false);
    expect(savingNote('signed').tone).toBe('warning');
    expect(savingNote('signed').text).toMatch(/already signed/);
    expect(savingNote('DRAFT').text).toMatch(/Not sent yet/);
    expect(savingNote('pending_signature').text).toMatch(/voids/);
  });
});

describe('the cost calculator', () => {
  const settings = [
    { client_type: 'commercial', item_type: 'SQFT', minutes_per_unit: '12' },
    { client_type: 'commercial', item_type: 'ROOM', minutes_per_unit: 5 },
    { client_type: 'residential', item_type: 'SQFT', minutes_per_unit: 20 },
  ];

  it('takes the minutes for the client’s type', () => {
    expect(minutesPerUnit(settings, 'COMMERCIAL')).toEqual({
      SQFT: 12,
      ROOM: 5,
    });
    expect(minutesPerUnit(settings, 'residential')).toEqual({ SQFT: 20 });
    expect(minutesPerUnit(settings, null)).toEqual({ SQFT: 12, ROOM: 5 });
    expect(minutesPerUnit(undefined, 'commercial')).toEqual({});
  });

  // The server's sums (calculator.service.js), worked by hand.
  const perUnit = {
    SQFT: 12,
    ROOM: 5,
    RESTROOM: 15,
    KITCHEN: 10,
    STALL: 3,
    TRASH_CAN: 1,
    CARPET: 4,
    TILE: 5,
  };

  it('works out hours and costs as the server does', () => {
    // 60 (sqft) + 50 + 60 + 10 + 18 + 20 (counts) + 15 (walk) + 22.5 (floors) + 30 (task)
    // = 285.5 minutes.
    expect(
      workOut(
        {
          sqft: 5000,
          counts: {
            room_count: 10,
            restroom_count: 4,
            kitchen_count: 1,
            stall_count: 6,
            trash_can_count: 20,
          },
          walkaround: 15,
          employees: 3,
          wage: 18,
          floorMix: { carpet_percentage: 50, tile_percentage: 50 },
          tasks: [{ minutes: 30, equipment: 12.5, chemical: 7.25 }],
        },
        perUnit,
      ),
    ).toEqual({
      estimated_hours: 4.76,
      hours_per_employee: 1.59,
      labor_cost: 85.65,
      equipment_cost: 12.5,
      chemical_cost: 7.25,
      total_operational_cost: 105.4,
    });
  });

  it('prices floors by the sheet’s square feet when the form has none', () => {
    const floors = { floorMix: { carpet_percentage: 100 }, floorSqft: 2000 };
    // 2000 sq ft of carpet at 4 minutes a thousand: 8 minutes.
    expect(
      workOut({ sqft: 0, wage: 18, employees: 1, ...floors }, perUnit),
    ).toMatchObject({ estimated_hours: 0.13, labor_cost: 2.4 });
    // The form's square feet win: 12 + 4 minutes.
    expect(
      workOut({ sqft: 1000, wage: 18, employees: 1, ...floors }, perUnit),
    ).toMatchObject({ estimated_hours: 0.27, labor_cost: 4.8 });
  });

  it('gives one person all the hours when no crew is set', () => {
    const result = workOut({ walkaround: 90, employees: null }, perUnit);
    expect(result.hours_per_employee).toBe(result.estimated_hours);
  });

  it('prices a bid on the office’s usual terms', () => {
    const terms = Object.fromEntries(
      BID_TERMS.map(({ field, start }) => [field, start]),
    );
    expect(terms).toEqual({
      profit_margin_percentage: 30,
      overhead_percentage: 10,
      risk_buffer_amount: 25,
      commission_percentage: 7,
    });
    expect(bidFigures(1000, terms)).toEqual({
      minimum_bid: 1100,
      recommended_bid: 1425,
      maximum_bid: 1638.75,
      commission_amount: 99.75,
    });
  });
});

describe('price and line items', () => {
  it('sends an estimate’s price line, keeping a service request’s link', () => {
    expect(
      priceLineToApi({
        name: ' Deep clean ',
        frequency: ' ',
        price: '1,250.50',
        hours: '',
        personnel: '3',
        service_request_id: 9,
      }),
    ).toEqual({
      name: 'Deep clean',
      frequency: null,
      price: 1250.5,
      hours: null,
      personnel: 3,
      service_request_id: 9,
    });
    expect(
      priceLineToApi({
        name: 'Windows',
        frequency: 'Weekly',
        price: '',
        hours: '2.5',
        personnel: '',
        service_request_id: null,
      }),
    ).toEqual({
      name: 'Windows',
      frequency: 'Weekly',
      price: 0,
      hours: 2.5,
      personnel: null,
    });
  });

  it('reads and totals price lines', () => {
    expect(
      priceLineFromApi({
        id: 4,
        name: 'Floors',
        frequency: 'Weekly',
        price: 99.5,
        hours: 2,
        personnel: null,
        service_request_id: 6,
      }),
    ).toMatchObject({
      id: 4,
      service_request_id: 6,
      name: 'Floors',
      price: '99.50',
      hours: '2',
      personnel: '',
    });
    expect(
      priceLinesTotal([{ price: '0.10' }, { price: '0.20' }, { price: '' }]),
    ).toBe(0.3);
  });

  it('keeps a quote line’s service request when it goes back', () => {
    const line = lineFromApi({
      id: 7,
      service_request_id: 3,
      description: 'Windows',
      quantity: 2,
      unit_price: 15,
      calculation_type: 'hour',
      hour: 4,
    });
    expect(lineToApi(line, { pricing: true })).toEqual({
      description: 'Windows',
      frequency: null,
      quantity: 2,
      unit_price: 15,
      id: 7,
      service_request_id: 3,
      calculation_type: 'hour',
      sqft: null,
      hour: 4,
    });
    expect(lineToApi(lineFromApi({ description: 'Mop' }))).not.toHaveProperty(
      'service_request_id',
    );
  });
});

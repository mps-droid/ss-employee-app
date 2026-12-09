// Money as the app shows it and as the server works it out. The server prices every line
// itself (ss-backend src/shared/money/pricing.js); the app repeats the sum only to show the
// total while a form is filled in.

/** An amount as the server sends it: a number, or text in some list rows. */
export type Amount = number | string | null | undefined;

/** A line priced by quantity × unit price, times its hours or square feet when set. */
export interface PricedLine {
  quantity?: number | string | null;
  unit_price?: number | string | null;
  calculation_type?: string | null;
  hour?: number | string | null;
  sqft?: number | string | null;
}

const USD = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
});

/** $1,234.50. The server sends amounts as numbers, or as text in the client page's rows. */
export const formatMoney = (value: Amount, fallback = '–'): string => {
  if (value === null || value === undefined || value === '') {
    return fallback;
  }
  const number = Number(value);
  return Number.isFinite(number) ? USD.format(number) : fallback;
};

/** A dollar amount rounded to cents, as the server rounds it. */
export const roundMoney = (value: number | string): number =>
  Number(Number(value).toFixed(2));

/** A typed amount ("1,250.50", "$40") as a number; null when empty; NaN when it isn't one. */
export const parseAmount = (
  text: string | number | null | undefined,
): number | null => {
  const cleaned = String(text ?? '').replace(/[$,\s]/g, '');
  if (!cleaned) {
    return null;
  }
  return /^\d+(\.\d+)?$/.test(cleaned) || /^\.\d+$/.test(cleaned)
    ? Number(cleaned)
    : NaN;
};

/** An amount for a text field: 1250.5 → "1250.50"; whole numbers stay whole. */
export const amountText = (value: Amount): string => {
  if (value === null || value === undefined || value === '') {
    return '';
  }
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return '';
  }
  return Number.isInteger(number) ? String(number) : number.toFixed(2);
};

// The hours or square feet a line is charged by; it counts once without one.
const lineMeasure = ({ calculation_type: type, hour, sqft }: PricedLine) => {
  const measure = Number(
    type === 'hour' ? hour : type === 'sqft' ? sqft : undefined,
  );
  return measure > 0 ? measure : 1;
};

/** What a line comes to: quantity × unit price × its hours or square feet. */
export const lineAmount = (line: PricedLine | null | undefined): number => {
  const quantity = Number(line?.quantity || 1);
  const price = Number(line?.unit_price || 0);
  const amount = quantity * price * lineMeasure(line || {});
  return Number.isFinite(amount) ? amount : 0;
};

/** What the lines come to, in whole cents. */
export const linesTotal = (
  lines: Array<PricedLine | null | undefined> | null | undefined,
): number =>
  roundMoney((lines || []).reduce((sum, line) => sum + lineAmount(line), 0));

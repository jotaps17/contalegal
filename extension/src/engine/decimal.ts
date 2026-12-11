import DecimalBase from "decimal.js";

/**
 * Decimal configured like Python's default decimal context (28 significant digits,
 * banker's rounding for intermediate results), so results match the ContaLegal Python
 * engine to the cent. Explicit rounding to 2 or 8 places uses ROUND_HALF_UP, as in Python.
 */
export const Decimal = DecimalBase.clone({ precision: 28, rounding: DecimalBase.ROUND_HALF_EVEN });
export type Decimal = InstanceType<typeof Decimal>;

export const ZERO = new Decimal(0);
export const ONE = new Decimal(1);
export const HUNDRED = new Decimal(100);

/** Rounds a monetary value to 2 places, half up. */
export const money = (d: Decimal): Decimal => d.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
/** Rounds a factor to 8 places, half up. */
export const factor8 = (d: Decimal): Decimal => d.toDecimalPlaces(8, Decimal.ROUND_HALF_UP);
/** Rounds to `places` decimal places, half up. */
export const round = (d: Decimal, places: number): Decimal => d.toDecimalPlaces(places, Decimal.ROUND_HALF_UP);
/** Rounds to 2 places with banker's rounding: Python's quantize() with the default context. */
export const moneyEven = (d: Decimal): Decimal => d.toDecimalPlaces(2, Decimal.ROUND_HALF_EVEN);

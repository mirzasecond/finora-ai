import Decimal from "decimal.js";

Decimal.set({ precision: 24, rounding: Decimal.ROUND_HALF_UP });

export { Decimal };

export type MoneyInput = string | number | Decimal | null | undefined;

/** Normalises any numeric input to a 2-decimal string suitable for numeric(18,2). */
export function toMoneyString(value: MoneyInput): string {
  if (value === null || value === undefined || value === "") return "0.00";
  return new Decimal(value as Decimal.Value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
}

export function money(value: MoneyInput): Decimal {
  if (value === null || value === undefined || value === "") return new Decimal(0);
  return new Decimal(value as Decimal.Value);
}

export function sumMoney(values: MoneyInput[]): Decimal {
  return values.reduce<Decimal>((acc, value) => acc.plus(money(value)), new Decimal(0));
}

const idrFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const idrDecimalFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Rp1.250.000 — the canonical display format for IDR. */
export function formatIDR(value: MoneyInput, opts: { decimals?: boolean } = {}): string {
  const amount = money(value);
  const formatter = opts.decimals && !amount.isInteger() ? idrDecimalFormatter : idrFormatter;
  return formatter.format(amount.toNumber()).replace(/\u00a0/g, "");
}

/** Rp1,2 jt / Rp850 rb — compact form for axes and badges. */
export function formatCompactIDR(value: MoneyInput): string {
  const amount = money(value);
  const abs = amount.abs();
  const sign = amount.isNegative() ? "-" : "";
  if (abs.greaterThanOrEqualTo(1_000_000_000)) return `${sign}Rp${abs.dividedBy(1_000_000_000).toFixed(1).replace(".", ",")} M`;
  if (abs.greaterThanOrEqualTo(1_000_000)) return `${sign}Rp${abs.dividedBy(1_000_000).toFixed(1).replace(".", ",")} jt`;
  if (abs.greaterThanOrEqualTo(1_000)) return `${sign}Rp${abs.dividedBy(1_000).toFixed(0)} rb`;
  return `${sign}Rp${abs.toFixed(0)}`;
}

export function formatNumber(value: MoneyInput): string {
  return new Intl.NumberFormat("id-ID").format(money(value).toNumber());
}

export function formatPercent(value: number, digits = 0): string {
  return `${value.toFixed(digits).replace(".", ",")}%`;
}

/**
 * Parses human-entered amounts, including Indonesian conventions:
 *   "1.500.000" -> 1500000, "Rp 25.000,50" -> 25000.5, "25,000" -> 25000
 */
export function parseAmountInput(input: string | number): Decimal {
  if (typeof input === "number") return money(input);
  const raw = input.trim().replace(/[^0-9.,-]/g, "");
  if (!raw) return new Decimal(0);

  const hasComma = raw.includes(",");
  const hasDot = raw.includes(".");
  let normalised = raw;

  if (hasComma && hasDot) {
    normalised = raw.replace(/\./g, "").replace(",", ".");
  } else if (hasComma) {
    const [, decimals = ""] = raw.split(",");
    normalised = decimals.length === 3 ? raw.replace(/,/g, "") : raw.replace(",", ".");
  } else if (hasDot) {
    const parts = raw.split(".");
    const isThousands = parts.slice(1).every((part) => part.length === 3);
    normalised = isThousands ? raw.replace(/\./g, "") : raw;
  }

  return new Decimal(normalised || "0");
}

export function safeRatio(numerator: MoneyInput, denominator: MoneyInput): number {
  const den = money(denominator);
  if (den.isZero()) return 0;
  return money(numerator).dividedBy(den).toNumber();
}

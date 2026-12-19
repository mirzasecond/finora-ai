import { describe, expect, it } from "vitest";

import { formatIDR, money, parseAmountInput, safeRatio, sumMoney, toMoneyString } from "@/lib/money";
import { budgetStatus } from "@/lib/services/analytics";

describe("money", () => {
  it("parses Indonesian thousand separators", () => {
    expect(parseAmountInput("1.500.000").toNumber()).toBe(1_500_000);
    expect(parseAmountInput("Rp 25.000").toNumber()).toBe(25_000);
    expect(parseAmountInput("1500000").toNumber()).toBe(1_500_000);
    expect(parseAmountInput("25,000").toNumber()).toBe(25_000);
    expect(parseAmountInput("25.000,50").toNumber()).toBe(25_000.5);
    expect(parseAmountInput("1,5").toNumber()).toBe(1.5);
    expect(parseAmountInput("").toNumber()).toBe(0);
  });

  it("uses decimal-safe arithmetic", () => {
    // 0.1 + 0.2 must be exactly 0.3 — never 0.30000000000000004.
    expect(sumMoney(["0.10", "0.20"]).toFixed(2)).toBe("0.30");
    expect(toMoneyString(0.1 + 0.2)).toBe("0.30");
    expect(money("1000000").minus(money("999999.99")).toFixed(2)).toBe("0.01");
    expect(money("0.1").times(money("3")).toFixed(2)).toBe("0.30");
  });

  it("rounds half up to two decimals for storage", () => {
    expect(toMoneyString("1000.005")).toBe("1000.01");
    expect(toMoneyString(null)).toBe("0.00");
    expect(toMoneyString(undefined)).toBe("0.00");
  });

  it("formats IDR without decimals by default", () => {
    expect(formatIDR(1_234_567)).toBe("Rp1.234.567");
    expect(formatIDR("8500000")).toBe("Rp8.500.000");
    expect(formatIDR(0)).toBe("Rp0");
    expect(formatIDR(-45_000)).toBe("-Rp45.000");
  });

  it("guards division by zero", () => {
    expect(safeRatio(10, 0)).toBe(0);
    expect(safeRatio(1, 4)).toBe(0.25);
  });
});

describe("budget thresholds", () => {
  it("maps progress to warning levels", () => {
    expect(budgetStatus(0)).toBe("safe");
    expect(budgetStatus(69.9)).toBe("safe");
    expect(budgetStatus(70)).toBe("warning");
    expect(budgetStatus(89.9)).toBe("warning");
    expect(budgetStatus(90)).toBe("critical");
    expect(budgetStatus(99.9)).toBe("critical");
    expect(budgetStatus(100)).toBe("exceeded");
    expect(budgetStatus(180)).toBe("exceeded");
  });
});

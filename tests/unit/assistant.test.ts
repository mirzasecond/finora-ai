import { describe, expect, it } from "vitest";

import {
  buildDeterministicAnswer,
  classifyIntent,
  narrationIsGrounded,
  type FinancialFacts,
} from "@/lib/services/assistant";
import { aiExtractionSchema } from "@/lib/validation";

const facts: FinancialFacts = {
  monthLabel: "Desember 2026",
  monthKey: "2026-12",
  daysElapsed: 18,
  daysTotal: 31,
  income: 9_745_000,
  expense: 3_071_000,
  net: 6_674_000,
  previousLabel: "November 2026",
  previousExpense: 1_530_000,
  previousIncome: 9_500_000,
  categories: [
    { name: "Belanja", total: 914_000, share: 29.8 },
    { name: "Makanan & Minuman", total: 622_500, share: 20.3 },
  ],
  weeklyExpense: 120_000,
  weekStart: "2026-12-14",
  dailyAverage: 170_611,
  totalBalance: 23_894_000,
  walletCount: 4,
  budgets: [
    { name: "Belanja", amount: 1_000_000, spent: 914_000, progress: 91.4 },
    { name: "Makanan & Minuman", amount: 1_200_000, spent: 622_500, progress: 51.9 },
  ],
  budgetTotal: 4_000_000,
  budgetSpent: 2_364_500,
  largest: { amount: 78_500, merchant: "Indomaret", occurredAt: new Date("2026-12-02T01:15:00.000Z") },
  upcomingBills: [{ name: "IndiHome Internet", amount: 395_000, dueDate: "2026-12-20", daysUntilDue: 4 }],
  upcomingBillsTotal: 581_000,
  goals: [{ name: "MacBook Pro M4", target: 32_000_000, saved: 4_500_000, progress: 14.1, requiredPerMonth: 2_500_000 }],
  debt: { totalPayable: 1_500_000, totalReceivable: 750_000 },
  healthScore: 96,
  transactionCount: 20,
};

describe("assistant intent classification", () => {
  const cases: Array<[string, string]> = [
    ["Berapa pengeluaran saya bulan ini?", "monthly_expense"],
    ["Berapa total pemasukan saya?", "monthly_income"],
    ["Apa kategori paling boros?", "top_category"],
    ["Berapa pengeluaran saya minggu ini?", "weekly_expense"],
    ["Berapa rata-rata pengeluaran harian?", "daily_average"],
    ["Bandingkan bulan ini dengan bulan lalu.", "compare_months"],
    ["Berapa uang yang aman digunakan sampai akhir bulan?", "safe_to_spend"],
    ["Apakah pengeluaran saya meningkat?", "trend"],
    ["Berapa target tabungan yang realistis?", "savings_target"],
    ["Kapan pengeluaran terbesar saya?", "largest_expense"],
  ];

  it.each(cases)("%s → %s", (question, expected) => {
    expect(classifyIntent(question)).toBe(expected);
  });
});

describe("assistant grounding", () => {
  it("answers from verified facts only", () => {
    const answer = buildDeterministicAnswer("monthly_expense", facts);
    expect(answer).toContain("Rp3.071.000");
    expect(answer).toContain("Desember 2026");
  });

  it("computes safe-to-spend from net cash flow minus upcoming bills", () => {
    const answer = buildDeterministicAnswer("safe_to_spend", facts);
    expect(answer).toContain("Rp6.674.000");
    expect(answer).toContain("Rp581.000");
    expect(answer).toContain("Rp6.093.000");
  });

  it("accepts narrated amounts that exist in the facts", () => {
    expect(narrationIsGrounded([3_071_000, 6_674_000, 23_894_000], facts)).toBe(true);
    expect(narrationIsGrounded([914_000], facts)).toBe(true);
  });

  it("rejects invented amounts", () => {
    expect(narrationIsGrounded([9_999_999], facts)).toBe(false);
    expect(narrationIsGrounded([3_071_000, 42], facts)).toBe(false);
  });
});

describe("AI extraction contract", () => {
  it("keeps unknown values null instead of inventing them", () => {
    const parsed = aiExtractionSchema.parse({
      merchant_name: null,
      transaction_date: null,
      transaction_time: null,
      total_amount: null,
      subtotal: null,
      tax: null,
      discount: null,
      payment_method: null,
      transaction_reference: null,
      transaction_type: "expense",
      category: null,
      currency: "IDR",
      items: [],
      confidence: {},
      uncertain_fields: ["total_amount", "transaction_date"],
    });
    expect(parsed.total_amount).toBeNull();
    expect(parsed.uncertain_fields).toEqual(["total_amount", "transaction_date"]);
  });

  it("rejects malformed dates and currencies from the model", () => {
    const base = {
      merchant_name: "Indomaret",
      transaction_time: "18:30",
      total_amount: 78_500,
      subtotal: null,
      tax: null,
      discount: null,
      payment_method: "QRIS",
      transaction_reference: null,
      transaction_type: "expense" as const,
      category: "Makanan & Minuman",
      currency: "IDR",
      items: [],
      confidence: { total_amount: 0.95 },
      uncertain_fields: [],
    };
    expect(aiExtractionSchema.safeParse({ ...base, transaction_date: "02-12-2026" }).success).toBe(false);
    expect(aiExtractionSchema.safeParse({ ...base, transaction_date: "2026-12-02", currency: "RUPIAH" }).success).toBe(false);
    expect(aiExtractionSchema.safeParse({ ...base, transaction_date: "2026-12-02" }).success).toBe(true);
  });
});

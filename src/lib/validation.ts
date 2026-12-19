import { z } from "zod";

import { parseAmountInput } from "@/lib/money";

const amount = z
  .union([z.string(), z.number()])
  .transform((value, ctx) => {
    try {
      const parsed = parseAmountInput(value);
      if (!parsed.isFinite() || parsed.isNaN()) throw new Error("invalid");
      return parsed;
    } catch {
      ctx.addIssue({ code: "custom", message: "Nominal tidak valid" });
      return null as never;
    }
  })
  .refine((value) => value === null || value.greaterThan(0), {
    message: "Nominal harus lebih besar dari 0",
  });

/** Balance-style amounts may legitimately be zero (a fresh wallet). */
const nonNegativeAmount = z
  .union([z.string(), z.number()])
  .transform((value, ctx) => {
    try {
      const parsed = parseAmountInput(value);
      if (!parsed.isFinite() || parsed.isNaN()) throw new Error("invalid");
      return parsed;
    } catch {
      ctx.addIssue({ code: "custom", message: "Nominal tidak valid" });
      return null as never;
    }
  })
  .refine((value) => value === null || value.greaterThanOrEqualTo(0), {
    message: "Nominal tidak boleh negatif",
  });

const optionalAmount = z
  .union([z.string(), z.number()])
  .optional()
  .transform((value) => (value === undefined || value === "" ? null : value));

const dateOnly = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD")
  .refine((value) => !Number.isNaN(new Date(`${value}T00:00:00Z`).getTime()), "Tanggal tidak valid");

const localDateTime = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/, "Format tanggal dan waktu tidak valid");

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Warna tidak valid");
const uuid = z.uuid("ID tidak valid");

export const walletInputSchema = z.object({
  name: z.string().trim().min(1, "Nama dompet wajib diisi").max(60),
  type: z.enum(["cash", "bank", "ewallet", "credit", "savings", "investment", "other"]),
  provider: z.string().trim().max(60).optional().nullable(),
  openingBalance: nonNegativeAmount,
  color: hexColor.default("#10b981"),
  icon: z.string().trim().min(1).max(40).default("wallet"),
  notes: z.string().trim().max(280).optional().nullable(),
});
export type WalletInput = z.infer<typeof walletInputSchema>;

export const walletUpdateSchema = walletInputSchema.partial().extend({
  isArchived: z.boolean().optional(),
});

export const categoryInputSchema = z.object({
  name: z.string().trim().min(1, "Nama kategori wajib diisi").max(60),
  type: z.enum(["income", "expense"]),
  icon: z.string().trim().max(40).default("tag"),
  color: hexColor.default("#64748b"),
});

export const transactionInputSchema = z
  .object({
    type: z.enum(["income", "expense", "transfer"]),
    amount,
    walletId: uuid,
    transferWalletId: uuid.optional().nullable(),
    categoryId: uuid.optional().nullable(),
    merchant: z.string().trim().max(120).optional().nullable(),
    description: z.string().trim().max(500).optional().nullable(),
    occurredAt: localDateTime,
    paymentMethod: z.string().trim().max(60).optional().nullable(),
    reference: z.string().trim().max(120).optional().nullable(),
    receiptId: uuid.optional().nullable(),
  })
  .superRefine((value, ctx) => {
    if (value.type === "transfer") {
      if (!value.transferWalletId) {
        ctx.addIssue({ code: "custom", path: ["transferWalletId"], message: "Pilih dompet tujuan transfer" });
      }
      if (value.transferWalletId && value.transferWalletId === value.walletId) {
        ctx.addIssue({ code: "custom", path: ["transferWalletId"], message: "Dompet asal dan tujuan tidak boleh sama" });
      }
      if (value.categoryId) {
        ctx.addIssue({ code: "custom", path: ["categoryId"], message: "Transfer tidak menggunakan kategori" });
      }
    } else if (!value.categoryId) {
      ctx.addIssue({ code: "custom", path: ["categoryId"], message: "Kategori wajib dipilih" });
    }
  });

export type TransactionInput = z.infer<typeof transactionInputSchema>;

export const transactionUpdateSchema = transactionInputSchema;

export const budgetSchema = z.object({
  categoryId: z.string().uuid(),
  amount,
  periodMonth: z.string().regex(/^\d{4}-\d{2}$/, "Periode tidak valid"),
});

export const savingsGoalSchema = z.object({
  name: z.string().trim().min(1, "Nama target wajib diisi").max(80),
  targetAmount: amount,
  targetDate: dateOnly.optional().nullable(),
  description: z.string().trim().max(280).optional().nullable(),
  color: hexColor.default("#10b981"),
});

export const contributionSchema = z.object({
  goalId: z.string().uuid(),
  amount,
  walletId: z.string().uuid(),
  note: z.string().trim().max(280).optional().nullable(),
  contributedAt: localDateTime.optional(),
});

export const recurringSchema = z.object({
  name: z.string().trim().min(1, "Nama tagihan wajib diisi").max(80),
  type: z.enum(["income", "expense"]),
  amount,
  walletId: z.string().uuid(),
  categoryId: z.string().uuid().optional().nullable(),
  merchant: z.string().trim().max(120).optional().nullable(),
  description: z.string().trim().max(280).optional().nullable(),
  frequency: z.enum(["daily", "weekly", "monthly", "yearly"]),
  intervalCount: z.coerce.number().int().min(1).max(24).default(1),
  nextDueDate: dateOnly,
  autoGenerate: z.boolean().default(false),
  isActive: z.boolean().default(true),
  reminderDays: z.coerce.number().int().min(0).max(30).default(3),
});

export const debtSchema = z.object({
  direction: z.enum(["payable", "receivable"]),
  counterparty: z.string().trim().min(1, "Nama pihak wajib diisi").max(120),
  amount,
  dueDate: dateOnly.optional().nullable(),
  description: z.string().trim().max(280).optional().nullable(),
});

export const debtPaymentSchema = z.object({
  debtId: z.string().uuid(),
  amount,
  paidAt: localDateTime.optional(),
  walletId: z.string().uuid().optional().nullable(),
  note: z.string().trim().max(280).optional().nullable(),
  createTransaction: z.boolean().default(false),
});

export const settingsSchema = z.object({
  currency: z.string().trim().length(3).default("IDR"),
  timezone: z.string().trim().min(1).max(64).default("Asia/Jakarta"),
  theme: z.enum(["dark", "light", "system"]).default("dark"),
  budgetWarningEnabled: z.boolean().default(true),
  billReminderEnabled: z.boolean().default(true),
  reportAvailableEnabled: z.boolean().default(true),
  savingsProgressEnabled: z.boolean().default(true),
});

export const profileSchema = z.object({
  fullName: z.string().trim().min(1, "Nama wajib diisi").max(80),
});

export const onboardingSchema = z.object({
  fullName: z.string().trim().min(1, "Nama wajib diisi").max(80),
  walletName: z.string().trim().min(1, "Nama dompet wajib diisi").max(60),
  walletType: z.enum(["cash", "bank", "ewallet", "credit", "savings", "investment", "other"]).default("cash"),
  openingBalance: nonNegativeAmount,
  monthlyBudgetTarget: optionalAmount,
});

export const assistantInputSchema = z.object({
  conversationId: z.string().uuid().optional().nullable(),
  message: z.string().trim().min(1, "Pertanyaan tidak boleh kosong").max(1000),
});

export const scanConfirmSchema = z.object({
  receiptId: z.string().uuid(),
  type: z.enum(["income", "expense"]),
  amount,
  walletId: z.string().uuid(),
  categoryId: z.string().uuid(),
  merchant: z.string().trim().max(120).optional().nullable(),
  description: z.string().trim().max(500).optional().nullable(),
  occurredAt: localDateTime,
  paymentMethod: z.string().trim().max(60).optional().nullable(),
  reference: z.string().trim().max(120).optional().nullable(),
});

export const aiItemSchema = z.object({
  description: z.string().nullable().optional(),
  quantity: z.number().nullable().optional(),
  unit_price: z.number().nullable().optional(),
  total: z.number().nullable().optional(),
});

/**
 * Strict contract for AI vision output. Unknown values must stay null —
 * nothing is invented, and coercions are rejected rather than guessed.
 */
export const aiExtractionSchema = z.object({
  merchant_name: z.string().max(160).nullable(),
  transaction_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  transaction_time: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .nullable(),
  total_amount: z.number().nonnegative().nullable(),
  subtotal: z.number().nonnegative().nullable(),
  tax: z.number().nonnegative().nullable(),
  discount: z.number().nonnegative().nullable(),
  payment_method: z.string().max(80).nullable(),
  transaction_reference: z.string().max(120).nullable(),
  transaction_type: z.enum(["income", "expense"]),
  category: z.string().max(80).nullable(),
  currency: z.string().length(3),
  items: z.array(aiItemSchema).max(80).default([]),
  confidence: z.record(z.string(), z.number().min(0).max(1)).default({}),
  uncertain_fields: z.array(z.string().max(60)).default([]),
});

export type AiExtraction = z.infer<typeof aiExtractionSchema>;

export const scanUploadMetaSchema = z.object({
  fileName: z.string().min(1).max(200),
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp", "image/heic", "application/pdf"]),
  size: z.coerce.number().int().positive(),
});

export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Data tidak valid";
}

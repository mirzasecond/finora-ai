export type DefaultCategory = {
  name: string;
  type: "income" | "expense";
  icon: string;
  color: string;
};

export const DEFAULT_CATEGORIES: DefaultCategory[] = [
  { name: "Makanan & Minuman", type: "expense", icon: "utensils", color: "#f59e0b" },
  { name: "Transportasi", type: "expense", icon: "car", color: "#3b82f6" },
  { name: "Belanja", type: "expense", icon: "shopping-bag", color: "#a855f7" },
  { name: "Tagihan & Utilitas", type: "expense", icon: "receipt", color: "#ef4444" },
  { name: "Hiburan", type: "expense", icon: "gamepad-2", color: "#ec4899" },
  { name: "Kesehatan", type: "expense", icon: "heart-pulse", color: "#14b8a6" },
  { name: "Pendidikan", type: "expense", icon: "graduation-cap", color: "#6366f1" },
  { name: "Rumah", type: "expense", icon: "home", color: "#84cc16" },
  { name: "Donasi", type: "expense", icon: "hand-heart", color: "#f97316" },
  { name: "Lainnya", type: "expense", icon: "circle-ellipsis", color: "#64748b" },
  { name: "Gaji", type: "income", icon: "wallet", color: "#10b981" },
  { name: "Bonus", type: "income", icon: "gift", color: "#22c55e" },
  { name: "Investasi", type: "income", icon: "trending-up", color: "#0ea5e9" },
  { name: "Pendapatan Lain", type: "income", icon: "plus-circle", color: "#64748b" },
];

export const WALLET_PRESETS = [
  { name: "Dompet Tunai", type: "cash" as const, provider: null, icon: "wallet", color: "#10b981" },
  { name: "BCA", type: "bank" as const, provider: "BCA", icon: "landmark", color: "#0ea5e9" },
  { name: "BRI", type: "bank" as const, provider: "BRI", icon: "landmark", color: "#2563eb" },
  { name: "Mandiri", type: "bank" as const, provider: "Mandiri", icon: "landmark", color: "#f59e0b" },
  { name: "DANA", type: "ewallet" as const, provider: "DANA", icon: "smartphone", color: "#3b82f6" },
  { name: "GoPay", type: "ewallet" as const, provider: "GoPay", icon: "smartphone", color: "#22c55e" },
  { name: "OVO", type: "ewallet" as const, provider: "OVO", icon: "smartphone", color: "#a855f7" },
  { name: "ShopeePay", type: "ewallet" as const, provider: "ShopeePay", icon: "smartphone", color: "#f97316" },
];

export const SAVINGS_WALLET_NAME = "Tabungan";

import {
  Banknote,
  Bell,
  Bot,
  ChartPie,
  CreditCard,
  HeartPulse,
  LayoutDashboard,
  Receipt,
  Repeat2,
  ScanLine,
  Settings,
  Target,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon };

export const NAV_GROUPS: { title: string; items: NavItem[] }[] = [
  { title: "Ringkasan", items: [{ href: "/dashboard", label: "Dasbor", icon: LayoutDashboard }] },
  {
    title: "Keuangan",
    items: [
      { href: "/transactions", label: "Transaksi", icon: Receipt },
      { href: "/scan", label: "Pindai AI", icon: ScanLine },
      { href: "/wallets", label: "Dompet", icon: Wallet },
      { href: "/budgets", label: "Anggaran", icon: ChartPie },
      { href: "/goals", label: "Target Tabungan", icon: Target },
    ],
  },
  {
    title: "Inteligensi",
    items: [
      { href: "/assistant", label: "Asisten AI", icon: Bot },
      { href: "/reports", label: "Laporan", icon: Banknote },
      { href: "/health", label: "Kesehatan Finansial", icon: HeartPulse },
    ],
  },
  {
    title: "Kelola",
    items: [
      { href: "/recurring", label: "Tagihan Berulang", icon: Repeat2 },
      { href: "/debts", label: "Utang & Piutang", icon: CreditCard },
      { href: "/notifications", label: "Notifikasi", icon: Bell },
    ],
  },
  { title: "Sistem", items: [{ href: "/settings", label: "Pengaturan", icon: Settings }] },
];

export function isActivePath(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

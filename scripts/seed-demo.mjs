/**
 * Seeds a realistic demo account for manual/visual QA.
 *
 *   node scripts/seed-demo.mjs http://127.0.0.1:3100 budi@finora.test RahasiaKuat123
 *
 * This only ever writes through the public API of the account it logs into —
 * no direct database access, no shared accounts.
 */
const BASE = process.argv[2] ?? "http://127.0.0.1:3100";
const EMAIL = process.argv[3] ?? "budi@finora.test";
const PASSWORD = process.argv[4] ?? "RahasiaKuat123";

const jar = new Map();
const cookieHeader = () => [...jar].map(([k, v]) => `${k}=${v}`).join("; ");

function storeCookies(response) {
  for (const cookie of response.headers.getSetCookie?.() ?? []) {
    const [pair] = cookie.split(";");
    const index = pair.indexOf("=");
    const name = pair.slice(0, index);
    const value = pair.slice(index + 1);
    if (value) jar.set(name, value);
  }
}

async function call(path, options = {}) {
  const response = await fetch(`${BASE}${path}`, {
    redirect: "manual",
    ...options,
    headers: {
      origin: BASE,
      cookie: cookieHeader(),
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers ?? {}),
    },
  });
  storeCookies(response);
  const type = response.headers.get("content-type") ?? "";
  const payload = type.includes("json") ? await response.json().catch(() => null) : await response.text();
  return { status: response.status, payload };
}

const unwrap = (result) => (result.payload && "data" in result.payload ? result.payload.data : result.payload);

async function main() {
  const login = await call("/api/auth/sign-in/email", {
    method: "POST",
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  });
  if (login.status !== 200) throw new Error(`Login failed: ${JSON.stringify(login.payload)}`);

  const wallets = unwrap(await call("/api/wallets"));
  const bca = wallets.find((wallet) => wallet.name === "BCA") ?? wallets[0];
  const existingNames = new Set(wallets.map((wallet) => wallet.name));

  let gopay = wallets.find((wallet) => wallet.name === "GoPay");
  if (!gopay && !existingNames.has("GoPay")) {
    gopay = unwrap(
      await call("/api/wallets", {
        method: "POST",
        body: JSON.stringify({ name: "GoPay", type: "ewallet", provider: "GoPay", openingBalance: "350000", color: "#22c55e", icon: "smartphone" }),
      }),
    );
  }

  let cash = wallets.find((wallet) => wallet.name === "Dompet Tunai");
  if (!cash && !existingNames.has("Dompet Tunai")) {
    cash = unwrap(
      await call("/api/wallets", {
        method: "POST",
        body: JSON.stringify({ name: "Dompet Tunai", type: "cash", openingBalance: "400000", color: "#10b981", icon: "wallet" }),
      }),
    );
  }
  cash = cash ?? bca;

  const categories = unwrap(await call("/api/categories"));
  const byName = (name) => categories.find((category) => category.name === name);

  const rows = [
    ["expense", "Makanan & Minuman", "Indomaret", "2026-12-02T08:15", 78500, "QRIS", bca.id],
    ["expense", "Transportasi", "Gojek", "2026-12-02T18:40", 32000, "E-Wallet", cash.id],
    ["expense", "Makanan & Minuman", "Warung Sederhana", "2026-12-03T12:20", 27000, "Tunai", cash.id],
    ["expense", "Belanja", "Tokopedia", "2026-12-04T21:05", 425000, "Transfer Bank", bca.id],
    ["income", "Gaji", "PT Nusantara Digital", "2026-12-05T09:00", 9500000, "Transfer Bank", bca.id],
    ["expense", "Tagihan & Utilitas", "PLN Token Listrik", "2026-12-05T10:30", 250000, "E-Wallet", bca.id],
    ["expense", "Transportasi", "Grab", "2026-12-06T07:55", 45000, "E-Wallet", bca.id],
    ["expense", "Hiburan", "Netflix", "2026-12-06T20:00", 186000, "Kartu Kredit", bca.id],
    ["expense", "Makanan & Minuman", "Kopi Kenangan", "2026-12-07T09:10", 38000, "QRIS", bca.id],
    ["expense", "Kesehatan", "Apotek K24", "2026-12-08T16:25", 132500, "Kartu Debit", bca.id],
    ["expense", "Makanan & Minuman", "Sushi Tei", "2026-12-09T19:30", 385000, "Kartu Kredit", bca.id],
    ["expense", "Transportasi", "Shell", "2026-12-10T07:20", 300000, "Kartu Debit", bca.id],
    ["expense", "Rumah", "Perbaikan keran", "2026-12-11T14:00", 175000, "Tunai", cash.id],
    ["income", "Investasi", "Dividen Reksadana", "2026-12-12T11:00", 245000, "Transfer Bank", bca.id],
    ["expense", "Makanan & Minuman", "Bakmi GM", "2026-12-12T12:45", 65000, "QRIS", bca.id],
    ["expense", "Donasi", "Donasi Yayasan", "2026-12-13T09:00", 150000, "Transfer Bank", bca.id],
    ["expense", "Belanja", "Uniqlo", "2026-12-14T17:40", 489000, "Kartu Kredit", bca.id],
    ["expense", "Pendidikan", "Kelas Online Udemy", "2026-12-15T21:00", 249000, "Kartu Kredit", bca.id],
    ["expense", "Transportasi", "Kereta Commuter", "2026-12-16T06:50", 15000, "Tunai", cash.id],
    ["expense", "Makanan & Minuman", "Chatime", "2026-12-17T15:30", 29000, "QRIS", gopay?.id ?? bca.id],
    ["expense", "Tagihan & Utilitas", "Air PAM", "2026-11-28T10:00", 185000, "Transfer Bank", bca.id],
    ["expense", "Makanan & Minuman", "Restoran Padang", "2026-11-29T12:30", 95000, "Tunai", cash.id],
    ["expense", "Transportasi", "Tiket Pesawat", "2026-11-20T08:00", 1250000, "Kartu Kredit", bca.id],
    ["income", "Gaji", "PT Nusantara Digital", "2026-11-05T09:00", 9500000, "Transfer Bank", bca.id],
  ];

  let created = 0;
  for (const [type, category, merchant, occurredAt, amount, paymentMethod, walletId] of rows) {
    const result = await call("/api/transactions", {
      method: "POST",
      body: JSON.stringify({
        type,
        amount: String(amount),
        walletId,
        categoryId: byName(category).id,
        merchant,
        occurredAt,
        paymentMethod,
      }),
    });
    if (result.status === 201) created += 1;
    else console.error(`  ! ${merchant}: ${JSON.stringify(result.payload).slice(0, 120)}`);
  }

  await call("/api/transactions", {
    method: "POST",
    body: JSON.stringify({
      type: "transfer",
      amount: "2000000",
      walletId: bca.id,
      transferWalletId: cash.id,
      occurredAt: "2026-12-16T09:00",
      description: "Tarik tunai ATM",
    }),
  });

  for (const [category, amount] of [
    ["Makanan & Minuman", "1200000"],
    ["Transportasi", "800000"],
    ["Belanja", "1000000"],
    ["Hiburan", "400000"],
    ["Tagihan & Utilitas", "600000"],
  ]) {
    const result = await call("/api/budgets", {
      method: "POST",
      body: JSON.stringify({ categoryId: byName(category).id, amount, periodMonth: "2026-12" }),
    });
    if (result.status >= 400) console.error(`  ! budget ${category}: ${JSON.stringify(result.payload).slice(0, 120)}`);
  }

  const laptop = unwrap(
    await call("/api/goals", {
      method: "POST",
      body: JSON.stringify({
        name: "MacBook Pro M4",
        targetAmount: "32000000",
        targetDate: "2027-06-30",
        description: "Laptop kerja",
        color: "#6366f1",
      }),
    }),
  );
  await call("/api/goals/contributions", {
    method: "POST",
    body: JSON.stringify({ goalId: laptop.id, amount: "4500000", walletId: bca.id, note: "Tabungan rutin Desember" }),
  });

  const emergency = unwrap(
    await call("/api/goals", {
      method: "POST",
      body: JSON.stringify({ name: "Dana Darurat", targetAmount: "30000000", targetDate: "2027-12-31", color: "#10b981" }),
    }),
  );
  await call("/api/goals/contributions", {
    method: "POST",
    body: JSON.stringify({ goalId: emergency.id, amount: "2500000", walletId: bca.id }),
  });

  for (const rule of [
    { name: "Netflix Premium", amount: "186000", category: "Hiburan", nextDueDate: "2026-12-24", reminderDays: 3 },
    { name: "IndiHome Internet", amount: "395000", category: "Tagihan & Utilitas", nextDueDate: "2026-12-20", reminderDays: 5 },
  ]) {
    await call("/api/recurring", {
      method: "POST",
      body: JSON.stringify({
        name: rule.name,
        type: "expense",
        amount: rule.amount,
        walletId: bca.id,
        categoryId: byName(rule.category).id,
        frequency: "monthly",
        intervalCount: 1,
        nextDueDate: rule.nextDueDate,
        autoGenerate: false,
        reminderDays: rule.reminderDays,
      }),
    });
  }

  await call("/api/debts", {
    method: "POST",
    body: JSON.stringify({ direction: "payable", counterparty: "Andi", amount: "1500000", dueDate: "2027-01-15", description: "Pinjaman renovasi" }),
  });
  await call("/api/debts", {
    method: "POST",
    body: JSON.stringify({ direction: "receivable", counterparty: "Rina", amount: "750000", dueDate: "2026-12-30", description: "Patungan tiket konser" }),
  });

  console.log(`Demo data seeded for ${EMAIL}: ${created} transaksi, 5 anggaran, 2 target, 2 tagihan, 2 catatan utang.`);
}

main().catch((error) => {
  console.error("Seed failed", error);
  process.exit(1);
});

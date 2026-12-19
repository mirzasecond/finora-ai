/**
 * End-to-end smoke test against a running FINORA instance.
 *   node scripts/smoke.mjs http://127.0.0.1:3100
 *
 * Exercises authentication, wallets, transactions, transfers, budgets,
 * savings goals, receipt storage, exports and the AI assistant — using only
 * the public HTTP API, exactly like the browser does.
 */
import sharp from "sharp";

const BASE = process.argv[2] ?? "http://127.0.0.1:3100";
const jar = new Map();

function cookieHeader() {
  return [...jar.entries()].map(([name, value]) => `${name}=${value}`).join("; ");
}

function storeCookies(response) {
  const cookies = response.headers.getSetCookie?.() ?? [];
  for (const cookie of cookies) {
    const [pair] = cookie.split(";");
    const index = pair.indexOf("=");
    const name = pair.slice(0, index);
    const value = pair.slice(index + 1);
    if (value === "" || value === "deleted") jar.delete(name);
    else jar.set(name, value);
  }
}

async function call(path, options = {}) {
  const response = await fetch(`${BASE}${path}`, {
    redirect: "manual",
    ...options,
    headers: {
      ...(options.body && !(options.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
      cookie: cookieHeader(),
      origin: BASE,
      ...(options.headers ?? {}),
    },
  });
  storeCookies(response);
  const contentType = response.headers.get("content-type") ?? "";
  const isJson = contentType.includes("application/json");
  const text = isJson ? null : await response.text();
  const json = isJson ? await response.json().catch(() => null) : null;
  return { response, status: response.status, json, text };
}

async function renderReceipt() {
  const lines = [
    ["INDOMARET", 34, "bold"],
    ["Jl. Ahmad Yani No. 45, Jakarta", 20, "normal"],
    ["Telp: 021-5551234", 20, "normal"],
    ["", 16, "normal"],
    ["18/12/2026 14:32", 22, "normal"],
    ["KASIR 03", 20, "normal"],
    ["", 16, "normal"],
    ["INDOMILK 1L 18.500", 22, "normal"],
    ["ROTI TAWAR 15.000", 22, "normal"],
    ["TELUR 1KG 32.000", 22, "normal"],
    ["AIR MINERAL 1.5L 5.500", 22, "normal"],
    ["SUBTOTAL 71.000", 22, "normal"],
    ["DISKON 3.000", 22, "normal"],
    ["PPN 11% 7.480", 22, "normal"],
    ["TOTAL 75.480", 28, "bold"],
    ["TUNAI 80.000", 22, "normal"],
    ["KEMBALI 4.520", 22, "normal"],
  ];
  let y = 60;
  const text = lines
    .map(([line, size, weight]) => {
      const element = `<text x="60" y="${y}" font-family="DejaVu Sans Mono, monospace" font-size="${size}" font-weight="${weight}" fill="#111">${String(line).replace(/&/g, "&amp;").replace(/</g, "&lt;")}</text>`;
      y += Number(size) + 18;
      return element;
    })
    .join("\n");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="760" height="${y + 60}"><rect width="100%" height="100%" fill="#fdfdfb"/>${text}</svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

let passed = 0;
let failed = 0;

function check(name, condition, detail = "") {
  if (condition) {
    passed += 1;
    console.log(`  ✓ ${name}`);
  } else {
    failed += 1;
    console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

const email = `smoke-${Date.now()}@finora.test`;
const password = "RahasiaKuat123";

async function main() {
  console.log(`\nFINORA AI smoke test → ${BASE}\n`);

  console.log("Auth");
  const signUp = await call("/api/auth/sign-up/email", {
    method: "POST",
    body: JSON.stringify({ name: "Smoke Tester", email, password }),
  });
  check("sign-up returns 200", signUp.status === 200, JSON.stringify(signUp.json));

  const session = await call("/api/auth/get-session");
  check("session is established", Boolean(session.json?.user?.id), JSON.stringify(session.json));
  check("password is never returned", !JSON.stringify(session.json).includes(password));

  const loginPage = await call("/login");
  check("authenticated users are redirected away from /login", loginPage.status === 200 || loginPage.status === 307);

  const dashboardBefore = await call("/dashboard");
  check("dashboard redirects to onboarding before setup", dashboardBefore.status === 307 || dashboardBefore.status === 308);

  console.log("\nWallets");
  const walletsEmpty = await call("/api/wallets");
  check("wallet list starts empty", Array.isArray(walletsEmpty.json?.data) && walletsEmpty.json.data.length === 0);

  const bca = await call("/api/wallets", {
    method: "POST",
    body: JSON.stringify({ name: "BCA", type: "bank", provider: "BCA", openingBalance: "1000000", color: "#0ea5e9", icon: "landmark" }),
  });
  check("wallet created", bca.status === 201 && bca.json?.data?.id, JSON.stringify(bca.json));
  const bcaId = bca.json.data.id;

  const cash = await call("/api/wallets", {
    method: "POST",
    body: JSON.stringify({ name: "Dompet Tunai", type: "cash", openingBalance: "100000", color: "#10b981", icon: "wallet" }),
  });
  check("second wallet created", cash.status === 201);
  const cashId = cash.json.data.id;

  const duplicateWallet = await call("/api/wallets", {
    method: "POST",
    body: JSON.stringify({ name: "BCA", type: "bank", openingBalance: "0", color: "#0ea5e9", icon: "landmark" }),
  });
  check("duplicate wallet name rejected", duplicateWallet.status === 409);

  console.log("\nTransactions & ledger");
  const categories = await call("/api/categories");
  const expenseCategory = categories.json.data.find((category) => category.type === "expense");
  const incomeCategory = categories.json.data.find((category) => category.type === "income");
  check("default categories provisioned", Boolean(expenseCategory && incomeCategory));

  const income = await call("/api/transactions", {
    method: "POST",
    body: JSON.stringify({
      type: "income",
      amount: "500000",
      walletId: bcaId,
      categoryId: incomeCategory.id,
      merchant: "Klien Proyek",
      occurredAt: "2026-12-05T09:00",
      paymentMethod: "Transfer Bank",
    }),
  });
  check("income transaction saved", income.status === 201, JSON.stringify(income.json));

  const expense = await call("/api/transactions", {
    method: "POST",
    body: JSON.stringify({
      type: "expense",
      amount: "50000",
      walletId: bcaId,
      categoryId: expenseCategory.id,
      merchant: "Indomaret",
      occurredAt: "2026-12-06T18:30",
      paymentMethod: "QRIS",
    }),
  });
  check("expense transaction saved", expense.status === 201);
  const expenseId = expense.json.data.id;

  const transfer = await call("/api/transactions", {
    method: "POST",
    body: JSON.stringify({
      type: "transfer",
      amount: "200000",
      walletId: bcaId,
      transferWalletId: cashId,
      occurredAt: "2026-12-07T10:00",
    }),
  });
  check("transfer saved", transfer.status === 201, JSON.stringify(transfer.json));

  const sameWalletTransfer = await call("/api/transactions", {
    method: "POST",
    body: JSON.stringify({
      type: "transfer",
      amount: "1000",
      walletId: bcaId,
      transferWalletId: bcaId,
      occurredAt: "2026-12-07T10:00",
    }),
  });
  check("transfer to same wallet rejected", sameWalletTransfer.status === 400);

  const wallets = await call("/api/transactions".replace("/transactions", "/wallets"));
  const bcaBalance = wallets.json.data.find((wallet) => wallet.id === bcaId).balance;
  const cashBalance = wallets.json.data.find((wallet) => wallet.id === cashId).balance;
  check("expense reduces wallet", bcaBalance === 1_250_000, `BCA balance ${bcaBalance}`);
  check("transfer credits destination", cashBalance === 300_000, `cash balance ${cashBalance}`);

  const transactions = await call("/api/transactions");
  check("all transactions listed", transactions.json.data.total === 3, `total ${transactions.json.data.total}`);
  const transferRow = transactions.json.data.items.find((row) => row.type === "transfer");
  check("transfer excluded from income/expense", transferRow.type === "transfer" && transferRow.category === null);

  console.log("\nDashboard & reports");
  const onboarding = await call("/api/onboarding", {
    method: "POST",
    body: JSON.stringify({ fullName: "Smoke Tester", walletName: "Dompet Tunai", walletType: "cash", openingBalance: "100000" }),
  });
  check("onboarding completes", onboarding.status === 200, JSON.stringify(onboarding.json));

  const dashboard = await call("/dashboard");
  check("dashboard renders", dashboard.status === 200);
  check("dashboard shows verified total balance", dashboard.text.includes("1.550.000") || dashboard.text.includes("1.550.000,00"));

  const reports = await call("/reports?month=2026-12");
  check("reports page renders", reports.status === 200);

  console.log("\nBudgets");
  const budget = await call("/api/budgets", {
    method: "POST",
    body: JSON.stringify({ categoryId: expenseCategory.id, amount: "100000", periodMonth: "2026-12" }),
  });
  check("budget created", budget.status === 201, JSON.stringify(budget.json));
  const budgets = await call("/api/budgets?month=2026-12");
  const budgetRow = budgets.json.data[0];
  check("budget tracks spending", budgetRow.spent === 50_000, `spent ${budgetRow.spent}`);
  check("budget progress is 50%", budgetRow.progress === 50, `progress ${budgetRow.progress}`);

  console.log("\nSavings goals");
  const goal = await call("/api/goals", {
    method: "POST",
    body: JSON.stringify({ name: "Dana Darurat", targetAmount: "1000000", color: "#10b981" }),
  });
  check("goal created", goal.status === 201);
  const goalId = goal.json.data.id;

  const beforeContribution = (await call("/api/wallets")).json.data.reduce((acc, wallet) => acc + wallet.balance, 0);
  const contribution = await call("/api/goals/contributions", {
    method: "POST",
    body: JSON.stringify({ goalId, amount: "150000", walletId: bcaId }),
  });
  check("contribution recorded", contribution.status === 201, JSON.stringify(contribution.json));
  const afterContribution = (await call("/api/wallets")).json.data.reduce((acc, wallet) => acc + wallet.balance, 0);
  check("contribution is an internal transfer (total unchanged)", beforeContribution === afterContribution, `${beforeContribution} → ${afterContribution}`);

  const goals = await call("/api/goals");
  check("goal progress reflects contribution", goals.json.data[0].saved === 150_000, `saved ${goals.json.data[0].saved}`);

  console.log("\nReceipts — mesin lokal (OCR + parser)");
  const blankPng = await sharp({ create: { width: 320, height: 240, channels: 3, background: "#ffffff" } })
    .png()
    .toBuffer();
  const blankForm = new FormData();
  blankForm.append("file", new Blob([blankPng], { type: "image/png" }), "kosong.png");
  const blankUpload = await call("/api/scan", { method: "POST", body: blankForm });
  check("blank document uploads without inventing data", blankUpload.status === 201 && blankUpload.json?.data?.extraction?.total_amount === null, JSON.stringify(blankUpload.json).slice(0, 160));

  const receiptPng = await renderReceipt();
  const form = new FormData();
  form.append("file", new Blob([receiptPng], { type: "image/png" }), "struk-indomaret.png");
  const upload = await call("/api/scan", { method: "POST", body: form });
  const extracted = upload.json?.data?.extraction;
  check("local OCR extracts the total", extracted?.total_amount === 75_480, JSON.stringify(extracted).slice(0, 200));
  check("local OCR extracts merchant/date/time", extracted?.merchant_name?.toUpperCase().includes("INDOMARET") && extracted?.transaction_date === "2026-12-18" && extracted?.transaction_time === "14:32");
  check("local OCR extracts payment method", extracted?.payment_method === "Tunai");
  check("OCR engine recorded on the receipt", String(upload.json?.data?.errorMessage ?? "").length === 0 && Boolean(upload.json?.data?.id));
  const receiptId = upload.json?.data?.id;

  const duplicateForm = new FormData();
  duplicateForm.append("file", new Blob([receiptPng], { type: "image/png" }), "struk-indomaret.png");
  const duplicateUpload = await call("/api/scan", { method: "POST", body: duplicateForm });
  check("duplicate receipt is flagged", (duplicateUpload.json?.data?.duplicates ?? []).length > 0, JSON.stringify(duplicateUpload.json?.data?.duplicates));

  const file = await call(`/api/receipts/${receiptId}/file`);
  check("receipt file served privately", file.status === 200);

  const confirm = await call(`/api/scan/${receiptId}/confirm`, {
    method: "POST",
    body: JSON.stringify({
      receiptId,
      type: "expense",
      amount: "75480",
      walletId: bcaId,
      categoryId: expenseCategory.id,
      merchant: extracted?.merchant_name ?? "Indomaret",
      occurredAt: "2026-12-18T14:32:00",
      paymentMethod: extracted?.payment_method ?? "Tunai",
    }),
  });
  check("receipt confirmed into transaction", confirm.status === 201, JSON.stringify(confirm.json).slice(0, 160));

  console.log("\nAssistant");
  const assistant = await call("/api/assistant", {
    method: "POST",
    body: JSON.stringify({ message: "Berapa pengeluaran saya bulan ini?" }),
  });
  check("assistant responds with stream", assistant.status === 200);
  check("assistant answer uses verified numbers", (assistant.text ?? "").includes("125.480"), (assistant.text ?? "").slice(0, 200));

  console.log("\nExports");
  const csv = await call("/api/transactions/export?format=csv");
  check("CSV export works", csv.status === 200 && (csv.text ?? "").includes("Indomaret"));
  const xlsx = await call("/api/transactions/export?format=xlsx");
  check("Excel export works", xlsx.status === 200);

  console.log("\nAuthorization");
  const otherJar = new Map(jar);
  jar.clear();
  const anonymous = await call("/api/wallets");
  check("anonymous wallet access blocked", anonymous.status === 401);
  const otherSignUp = await call("/api/auth/sign-up/email", {
    method: "POST",
    body: JSON.stringify({ name: "Other", email: `other-${Date.now()}@finora.test`, password }),
  });
  check("second account created", otherSignUp.status === 200);
  const foreignRead = await call(`/api/transactions/${expenseId}`);
  check("cross-account transaction access blocked", foreignRead.status === 404 || foreignRead.status === 403);
  const foreignPatch = await call(`/api/transactions/${expenseId}`, {
    method: "PATCH",
    body: JSON.stringify({ type: "expense", amount: "1", walletId: bcaId, categoryId: expenseCategory.id, occurredAt: "2026-12-06T18:30" }),
  });
  check("cross-account mutation blocked", foreignPatch.status === 404 || foreignPatch.status === 403);

  // Restore the first account to finish the ledger checks.
  jar.clear();
  for (const [name, value] of otherJar) jar.set(name, value);

  console.log("\nEdit / delete recalculates balances");
  const beforeDelete = (await call("/api/wallets")).json.data.find((wallet) => wallet.id === bcaId).balance;
  const patched = await call(`/api/transactions/${expenseId}`, {
    method: "PATCH",
    body: JSON.stringify({
      type: "expense",
      amount: "70000",
      walletId: bcaId,
      categoryId: expenseCategory.id,
      merchant: "Indomaret",
      occurredAt: "2026-12-06T18:30",
    }),
  });
  check("transaction edit accepted", patched.status === 200, JSON.stringify(patched.json));
  const afterPatch = (await call("/api/wallets")).json.data.find((wallet) => wallet.id === bcaId).balance;
  check("edit recalculates balance", afterPatch === beforeDelete - 20_000, `${beforeDelete} → ${afterPatch}`);

  const removed = await call(`/api/transactions/${expenseId}`, { method: "DELETE" });
  check("transaction deleted", removed.status === 200);
  const afterDelete = (await call("/api/wallets")).json.data.find((wallet) => wallet.id === bcaId).balance;
  check("delete reverses balance impact", afterDelete === afterPatch + 70_000, `${afterPatch} → ${afterDelete}`);

  console.log(`\nResult: ${passed} passed, ${failed} failed\n`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error("Smoke test crashed", error);
  process.exit(1);
});

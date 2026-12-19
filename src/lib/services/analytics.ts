import "server-only";

import { sql } from "drizzle-orm";

import { db, type Executor } from "@/lib/db";
import { daysInMonth, type MonthRange } from "@/lib/time";
import type { TransactionRow } from "@/lib/services/transactions";

export type PeriodSummary = { income: number; expense: number; net: number; transactionCount: number };

export type CategoryTotal = {
  categoryId: string | null;
  name: string;
  color: string;
  icon: string;
  total: number;
  count: number;
  share: number;
};

export type DailyPoint = { day: string; income: number; expense: number };
export type MonthPoint = { month: string; label: string; income: number; expense: number; net: number };

export const num = (value: unknown): number => {
  if (value === null || value === undefined) return 0;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

async function run(executor: Executor, query: ReturnType<typeof sql>): Promise<Array<Record<string, unknown>>> {
  const result = await executor.execute(query);
  return result.rows as unknown as Array<Record<string, unknown>>;
}

export async function getPeriodSummary(
  userId: string,
  start: Date,
  end: Date,
  executor: Executor = db,
): Promise<PeriodSummary> {
  const result = await run(
    executor,
    sql`
      select
        coalesce(sum(amount) filter (where type = 'income'), 0)::text as income,
        coalesce(sum(amount) filter (where type = 'expense'), 0)::text as expense,
        count(*) filter (where type = 'income' or type = 'expense') as count
      from transactions
      where user_id = ${userId}::uuid and occurred_at >= ${start} and occurred_at <= ${end}
    `,
  );
  const row = result[0] ?? {};
  const income = num(row.income);
  const expense = num(row.expense);
  return { income, expense, net: income - expense, transactionCount: num(row.count) };
}

export async function getCategoryTotals(
  userId: string,
  type: "expense" | "income",
  start: Date,
  end: Date,
  executor: Executor = db,
): Promise<CategoryTotal[]> {
  const result = await run(
    executor,
    sql`
      select t.category_id, coalesce(c.name, 'Tanpa kategori') as name,
             coalesce(c.color, ${type === "income" ? "#10b981" : "#64748b"}) as color,
             coalesce(c.icon, 'circle-help') as icon,
             sum(t.amount)::text as total, count(*) as count
      from transactions t
      left join categories c on c.id = t.category_id and c.user_id = t.user_id
      where t.user_id = ${userId}::uuid and t.type = ${type}
        and t.occurred_at >= ${start} and t.occurred_at <= ${end}
      group by t.category_id, c.name, c.color, c.icon
      order by sum(t.amount) desc
    `,
  );
  const total = result.reduce((acc, row) => acc + num(row.total), 0);
  return result.map((row) => ({
    categoryId: (row.category_id as string) ?? null,
    name: row.name as string,
    color: row.color as string,
    icon: row.icon as string,
    total: num(row.total),
    count: num(row.count),
    share: total > 0 ? Math.round((num(row.total) / total) * 1000) / 10 : 0,
  }));
}

export const getExpenseByCategory = (userId: string, start: Date, end: Date, executor: Executor = db) =>
  getCategoryTotals(userId, "expense", start, end, executor);

export const getIncomeByCategory = (userId: string, start: Date, end: Date, executor: Executor = db) =>
  getCategoryTotals(userId, "income", start, end, executor);

export async function getDailySeries(
  userId: string,
  start: Date,
  end: Date,
  timezone = "Asia/Jakarta",
  executor: Executor = db,
): Promise<DailyPoint[]> {
  const result = await run(
    executor,
    sql`
      select d.day::date::text as day,
        coalesce(sum(case when t.type = 'income' then t.amount else 0 end), 0)::text as income,
        coalesce(sum(case when t.type = 'expense' then t.amount else 0 end), 0)::text as expense
      from generate_series(
        date_trunc('day', ${start}::timestamptz at time zone ${timezone}),
        date_trunc('day', ${end}::timestamptz at time zone ${timezone}),
        interval '1 day'
      ) as d(day)
      left join transactions t
        on t.user_id = ${userId}::uuid
        and (t.type = 'income' or t.type = 'expense')
        and (t.occurred_at at time zone ${timezone})::date = d.day::date
      group by d.day
      order by d.day
    `,
  );
  return result.map((row) => ({
    day: row.day as string,
    income: num(row.income),
    expense: num(row.expense),
  }));
}

export async function getMonthlyTrend(
  userId: string,
  months: MonthRange[],
  timezone = "Asia/Jakarta",
  executor: Executor = db,
): Promise<MonthPoint[]> {
  if (!months.length) return [];
  const start = months[0].start;
  const end = months[months.length - 1].end;
  const result = await run(
    executor,
    sql`
      select to_char(date_trunc('month', t.occurred_at at time zone ${timezone}), 'YYYY-MM') as month,
        coalesce(sum(case when t.type = 'income' then t.amount else 0 end), 0)::text as income,
        coalesce(sum(case when t.type = 'expense' then t.amount else 0 end), 0)::text as expense
      from transactions t
      where t.user_id = ${userId}::uuid and (t.type = 'income' or t.type = 'expense')
        and t.occurred_at >= ${start} and t.occurred_at <= ${end}
      group by 1
    `,
  );
  const byMonth = new Map<string, { income: number; expense: number }>();
  for (const row of result) {
    byMonth.set(row.month as string, { income: num(row.income), expense: num(row.expense) });
  }
  return months.map((range) => {
    const values = byMonth.get(range.key) ?? { income: 0, expense: 0 };
    return {
      month: range.key,
      label: range.short,
      income: values.income,
      expense: values.expense,
      net: values.income - values.expense,
    };
  });
}

export type BudgetProgress = {
  id: string;
  categoryId: string;
  categoryName: string;
  color: string;
  icon: string;
  amount: number;
  spent: number;
  remaining: number;
  progress: number;
  status: "safe" | "warning" | "critical" | "exceeded";
};

export function budgetStatus(progress: number): BudgetProgress["status"] {
  if (progress >= 100) return "exceeded";
  if (progress >= 90) return "critical";
  if (progress >= 70) return "warning";
  return "safe";
}

export async function getBudgetsWithSpent(
  userId: string,
  range: MonthRange,
  executor: Executor = db,
): Promise<BudgetProgress[]> {
  const result = await run(
    executor,
    sql`
      select b.id, b.category_id, c.name as category_name, c.color, c.icon, b.amount::text as amount,
        coalesce((
          select sum(t.amount) from transactions t
          where t.user_id = b.user_id and t.category_id = b.category_id and t.type = 'expense'
            and t.occurred_at >= ${range.start} and t.occurred_at <= ${range.end}
        ), 0)::text as spent
      from budgets b
      join categories c on c.id = b.category_id
      where b.user_id = ${userId}::uuid and b.period_month = ${`${range.key}-01`}::date
      order by c.name asc
    `,
  );

  return result.map((row) => {
    const amount = num(row.amount);
    const spent = num(row.spent);
    const progress = amount > 0 ? Math.round((spent / amount) * 1000) / 10 : 0;
    return {
      id: row.id as string,
      categoryId: row.category_id as string,
      categoryName: row.category_name as string,
      color: row.color as string,
      icon: row.icon as string,
      amount,
      spent,
      remaining: Math.round((amount - spent) * 100) / 100,
      progress,
      status: budgetStatus(progress),
    };
  });
}

export async function getLargestExpense(
  userId: string,
  start: Date,
  end: Date,
  executor: Executor = db,
): Promise<{ amount: number; merchant: string | null; occurredAt: Date } | null> {
  const result = await run(
    executor,
    sql`
      select amount::text as amount, merchant, occurred_at
      from transactions
      where user_id = ${userId}::uuid and type = 'expense'
        and occurred_at >= ${start} and occurred_at <= ${end}
      order by amount desc limit 1
    `,
  );
  const row = result[0];
  if (!row) return null;
  return {
    amount: num(row.amount),
    merchant: (row.merchant as string) ?? null,
    occurredAt: new Date(row.occurred_at as string),
  };
}

export async function getWeekdaySpending(
  userId: string,
  start: Date,
  end: Date,
  timezone = "Asia/Jakarta",
  executor: Executor = db,
) {
  const result = await run(
    executor,
    sql`
      select extract(dow from (occurred_at at time zone ${timezone}))::int as dow, sum(amount)::text as total
      from transactions
      where user_id = ${userId}::uuid and type = 'expense'
        and occurred_at >= ${start} and occurred_at <= ${end}
      group by 1 order by 1
    `,
  );
  return result.map((row) => ({ dow: num(row.dow), total: num(row.total) }));
}

export type ReportData = {
  range: MonthRange;
  summary: PeriodSummary;
  previous: PeriodSummary;
  categories: CategoryTotal[];
  incomeCategories: CategoryTotal[];
  daily: DailyPoint[];
  largest: Awaited<ReturnType<typeof getLargestExpense>>;
  totalDays: number;
  averageDailyExpense: number;
  savingsRate: number;
};

export async function getMonthlyReport(userId: string, range: MonthRange, timezone: string): Promise<ReportData> {
  const [summary, previous, categories, incomeCategories, daily, largest] = await Promise.all([
    getPeriodSummary(userId, range.start, range.end),
    getPeriodSummary(userId, range.prevStart, range.prevEnd),
    getExpenseByCategory(userId, range.start, range.end),
    getIncomeByCategory(userId, range.start, range.end),
    getDailySeries(userId, range.start, range.end, timezone),
    getLargestExpense(userId, range.start, range.end),
  ]);

  const totalDays = daysInMonth(range);
  const savingsRate = summary.income > 0 ? ((summary.income - summary.expense) / summary.income) * 100 : 0;

  return {
    range,
    summary,
    previous,
    categories,
    incomeCategories,
    daily,
    largest,
    totalDays,
    averageDailyExpense: summary.expense / totalDays,
    savingsRate: Math.round(savingsRate * 10) / 10,
  };
}

export type { TransactionRow };

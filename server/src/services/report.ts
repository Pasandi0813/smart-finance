import PDFDocument from 'pdfkit';
import { query } from '../db/pool.js';
import { categoryBreakdown, monthSummary, topExpenses, dailySpending } from './analytics.js';
import { getBudgets } from './budgets.js';
import { getInsights } from './insights.js';
import { currentMonth, monthLabel, todayISO } from '../utils/dates.js';

export async function buildMonthlyReport(uid: number, month: string, currency: string) {
  const [summary, expenseCategories, incomeCategories, budgets, top, daily, goals, insights] = await Promise.all([
    monthSummary(uid, month),
    categoryBreakdown(uid, month, 'expense'),
    categoryBreakdown(uid, month, 'income'),
    getBudgets(uid, month),
    topExpenses(uid, month, 5),
    dailySpending(uid, month),
    query(
      `SELECT name, target_amount AS "targetAmount", current_amount AS "currentAmount", deadline
       FROM savings_goals WHERE user_id = $1 ORDER BY created_at`,
      [uid],
    ),
    getInsights(uid, month, currency),
  ]);
  // For the month in progress, only count days that have already happened.
  const elapsed = month === currentMonth() ? daily.slice(0, Number(todayISO().slice(8, 10))) : daily;
  const activeDays = elapsed.filter((d) => d.total > 0);
  const biggestDay = activeDays.reduce<{ day: number; total: number } | null>((m, d) => (!m || d.total > m.total ? d : m), null);
  return {
    month,
    title: `Financial Report — ${monthLabel(month)}`,
    currency,
    summary,
    expenseCategories,
    incomeCategories,
    budgets,
    topExpenses: top,
    stats: {
      averageDailySpend: elapsed.length ? Math.round((summary.expense / elapsed.length) * 100) / 100 : 0,
      biggestSpendingDay: biggestDay ? { date: `${month}-${String(biggestDay.day).padStart(2, '0')}`, total: biggestDay.total } : null,
      noSpendDays: elapsed.length - activeDays.length,
    },
    goals: goals.rows,
    insights: { source: insights.source, summary: insights.summary, items: insights.insights },
    generatedAt: new Date().toISOString(),
  };
}

type Report = Awaited<ReturnType<typeof buildMonthlyReport>>;

const C = { primary: '#2f8475', text: '#0f172a', muted: '#64748b', line: '#e2e8f0', green: '#059669', red: '#dc2626', amber: '#d97706', bg: '#f8fafc' };

/** Render the report as a downloadable A4 PDF. */
export function renderReportPdf(r: Report, userName: string): PDFKit.PDFDocument {
  const doc = new PDFDocument({ size: 'A4', margin: 48, info: { Title: r.title, Author: 'Smart Finance' } });
  const W = doc.page.width - 96;
  const fmt = (n: number) => `${r.currency} ${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const ensureSpace = (h: number) => {
    if (doc.y + h > doc.page.height - 60) doc.addPage();
  };
  const heading = (text: string) => {
    ensureSpace(60);
    doc.moveDown(1.2).fillColor(C.text).font('Helvetica-Bold').fontSize(13).text(text, 48);
    doc.moveTo(48, doc.y + 4).lineTo(48 + W, doc.y + 4).strokeColor(C.line).lineWidth(1).stroke();
    doc.moveDown(0.8);
  };

  // Header band
  doc.rect(0, 0, doc.page.width, 110).fill(C.primary);
  doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(22).text('Smart Finance', 48, 34);
  doc.fillColor('#ffffff');
  doc.font('Helvetica').fontSize(12).text(`Monthly Financial Report · ${monthLabel(r.month)}`, 48, 64);
  doc.fontSize(9).text(`Prepared for ${userName} · Generated ${new Date(r.generatedAt).toLocaleDateString('en-GB')}`, 48, 82);
  doc.y = 135;

  // KPI boxes
  const kpis = [
    { label: 'Income', value: fmt(r.summary.income), color: C.green },
    { label: 'Expenses', value: fmt(r.summary.expense), color: C.red },
    { label: 'Net savings', value: fmt(r.summary.net), color: r.summary.net >= 0 ? C.green : C.red },
    { label: 'Savings rate', value: r.summary.savingsRate === null ? '—' : `${r.summary.savingsRate}%`, color: C.primary },
  ];
  const bw = (W - 3 * 10) / 4;
  kpis.forEach((k, i) => {
    const x = 48 + i * (bw + 10);
    doc.roundedRect(x, 135, bw, 58, 6).fill(C.bg);
    doc.fillColor(C.muted).font('Helvetica').fontSize(8).text(k.label.toUpperCase(), x + 10, 145, { width: bw - 20 });
    doc.fillColor(k.color).font('Helvetica-Bold').fontSize(11).text(k.value, x + 10, 162, { width: bw - 20 });
  });
  doc.y = 205;
  doc.fillColor(C.muted).font('Helvetica').fontSize(9).text(
    `Previous month: income ${fmt(r.summary.previous.income)}, expenses ${fmt(r.summary.previous.expense)}. ` +
      `${r.summary.transactionCount} transactions this month · ${r.stats.noSpendDays} no-spend days · average daily spend ${fmt(r.stats.averageDailySpend)}.`,
    48, 205, { width: W },
  );

  // Insights
  heading(r.insights.source === 'ai' ? 'AI Insights' : 'Insights');
  doc.fillColor(C.text).font('Helvetica-Oblique').fontSize(10).text(r.insights.summary, { width: W });
  doc.moveDown(0.5);
  const sevColor = { danger: C.red, warning: C.amber, success: C.green, info: C.primary } as const;
  for (const i of r.insights.items) {
    ensureSpace(40);
    const y = doc.y;
    doc.circle(54, y + 5, 3).fill(sevColor[i.severity]);
    doc.fillColor(C.text).font('Helvetica-Bold').fontSize(10).text(i.title, 64, y, { width: W - 16 });
    doc.fillColor(C.muted).font('Helvetica').fontSize(9).text(i.message, 64, doc.y + 1, { width: W - 16 });
    doc.moveDown(0.5);
  }

  // Spending by category with bars
  heading('Spending by Category');
  if (!r.expenseCategories.length) doc.fillColor(C.muted).fontSize(10).text('No expenses recorded.');
  for (const c of r.expenseCategories) {
    ensureSpace(22);
    const y = doc.y;
    doc.fillColor(C.text).font('Helvetica').fontSize(10).text(c.name, 48, y, { width: 150 });
    doc.roundedRect(205, y + 2, 200, 8, 4).fill(C.line);
    doc.roundedRect(205, y + 2, Math.max(4, (200 * c.percent) / 100), 8, 4).fill(c.color);
    doc.fillColor(C.muted).fontSize(9).text(`${c.percent}%`, 412, y + 1, { width: 40 });
    doc.fillColor(C.text).font('Helvetica-Bold').fontSize(10).text(fmt(c.total), 48, y, { width: W, align: 'right' });
    doc.y = y + 20;
  }

  // Budgets
  heading('Budget Performance');
  if (!r.budgets.length) doc.fillColor(C.muted).font('Helvetica').fontSize(10).text('No budgets were set for this month.');
  for (const b of r.budgets) {
    ensureSpace(22);
    const y = doc.y;
    const color = b.status === 'exceeded' ? C.red : b.status === 'warning' ? C.amber : C.green;
    doc.fillColor(C.text).font('Helvetica').fontSize(10).text(b.categoryName ?? 'Overall budget', 48, y, { width: 150 });
    doc.fillColor(C.muted).fontSize(9).text(`${fmt(b.spent)} of ${fmt(b.amount)}`, 205, y + 1, { width: 200 });
    doc.fillColor(color).font('Helvetica-Bold').fontSize(10).text(`${b.percent}%`, 48, y, { width: W, align: 'right' });
    doc.y = y + 20;
  }

  // Top expenses
  heading('Largest Expenses');
  if (!r.topExpenses.length) doc.fillColor(C.muted).font('Helvetica').fontSize(10).text('No expenses recorded.');
  for (const t of r.topExpenses) {
    ensureSpace(22);
    const y = doc.y;
    doc.fillColor(C.muted).font('Helvetica').fontSize(9).text(t.date, 48, y + 1, { width: 70 });
    doc.fillColor(C.text).fontSize(10).text(`${t.description || '—'} (${t.categoryName})`, 120, y, { width: 290, ellipsis: true, height: 14 });
    doc.font('Helvetica-Bold').text(fmt(t.amount), 48, y, { width: W, align: 'right' });
    doc.y = y + 20;
  }

  // Goals
  if (r.goals.length) {
    heading('Savings Goals');
    for (const g of r.goals) {
      ensureSpace(22);
      const y = doc.y;
      const pct = Math.min(100, Math.round((g.currentAmount / g.targetAmount) * 100));
      doc.fillColor(C.text).font('Helvetica').fontSize(10).text(g.name, 48, y, { width: 150 });
      doc.roundedRect(205, y + 2, 200, 8, 4).fill(C.line);
      doc.roundedRect(205, y + 2, Math.max(4, 2 * pct), 8, 4).fill(C.green);
      doc.fillColor(C.text).font('Helvetica-Bold').fontSize(10).text(`${fmt(g.currentAmount)} / ${fmt(g.targetAmount)}`, 48, y, { width: W, align: 'right' });
      doc.y = y + 20;
    }
  }

  doc.fillColor(C.muted).font('Helvetica').fontSize(8).text('Generated by Smart Finance. Figures are based on the transactions you recorded.', 48, doc.page.height - 40, { width: W, align: 'center', lineBreak: false });
  doc.end();
  return doc;
}

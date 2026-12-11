import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Legend, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { formatMoney, monthLabel } from '../lib/format';
import type { CategorySlice, TrendPoint } from '../lib/types';

const C = { leaf: '#2e8b57', coral: '#d9534f', forest: '#123c2f', saffron: '#f2a93b', grid: '#e6ece8', muted: '#5f6f69', mint: '#dfeae4' };
const axis = { fontSize: 12, fill: C.muted };

function MoneyTooltip({ active, payload, label, currency, labelFormat }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-line bg-white px-3 py-2 text-sm shadow-lg">
      <p className="mb-1 font-medium">{labelFormat ? labelFormat(label) : label}</p>
      {payload.filter((p: any) => p.value !== null && p.value !== undefined).map((p: any) => (
        <p key={p.dataKey} className="num flex items-center gap-2" style={{ color: p.color ?? p.payload?.color }}>
          <span className="inline-block h-2 w-2 rounded-full" style={{ background: p.color ?? p.payload?.color }} />
          {p.name}: {formatMoney(p.value, currency)}
        </p>
      ))}
    </div>
  );
}

/**
 * The dashboard's signature chart: cumulative spending through the month,
 * the budget as a ceiling line, and a dashed projection to month end.
 */
export function PaceChart({
  daily, budget, projected, daysElapsed, currency,
}: { daily: { day: number; cumulative: number }[]; budget: number | null; projected: number; daysElapsed: number; currency: string }) {
  const last = daily[daily.length - 1]?.day ?? 30;
  const actualAtToday = daily[daysElapsed - 1]?.cumulative ?? 0;
  const data = daily.map((d) => ({
    day: d.day,
    actual: d.day <= daysElapsed ? d.cumulative : null,
    projection: d.day >= daysElapsed && daysElapsed < last ? actualAtToday + ((projected - actualAtToday) * (d.day - daysElapsed)) / (last - daysElapsed) : null,
  }));
  const max = Math.max(budget ?? 0, projected, actualAtToday) * 1.08 || 1;
  return (
    <ResponsiveContainer width="100%" height={190}>
      <AreaChart data={data} margin={{ top: 10, right: 6, bottom: 0, left: 6 }}>
        <defs>
          <linearGradient id="paceFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={C.mint} stopOpacity={0.28} />
            <stop offset="100%" stopColor={C.mint} stopOpacity={0} />
          </linearGradient>
        </defs>
        <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#dfeae4aa' }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={24} />
        <YAxis hide domain={[0, max]} />
        <Tooltip content={<MoneyTooltip currency={currency} labelFormat={(d: number) => `Day ${d}`} />} />
        {budget && <ReferenceLine y={budget} stroke={C.saffron} strokeDasharray="5 5" strokeOpacity={0.9} label={{ value: 'Budget', position: 'insideTopRight', fill: C.saffron, fontSize: 11 }} />}
        <Area type="monotone" dataKey="actual" name="Spent so far" stroke={C.mint} strokeWidth={2.5} fill="url(#paceFill)" connectNulls={false} dot={false} activeDot={{ r: 4 }} />
        <Area type="linear" dataKey="projection" name="Projected" stroke={C.mint} strokeOpacity={0.6} strokeDasharray="4 4" strokeWidth={2} fill="none" dot={false} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function TrendChart({ data, currency, height = 260 }: { data: TrendPoint[]; currency: string; height?: number }) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barGap={3}>
        <CartesianGrid vertical={false} stroke={C.grid} />
        <XAxis dataKey="month" tickFormatter={(m) => monthLabel(m, 'short')} tick={axis} axisLine={false} tickLine={false} />
        <YAxis tickFormatter={(v) => formatMoney(v, '', { compact: true }).trim()} tick={axis} axisLine={false} tickLine={false} width={48} />
        <Tooltip cursor={{ fill: '#eef4f0' }} content={<MoneyTooltip currency={currency} labelFormat={(m: string) => monthLabel(m)} />} />
        <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 13 }} />
        <Bar dataKey="income" name="Income" fill={C.leaf} radius={[4, 4, 0, 0]} maxBarSize={28} />
        <Bar dataKey="expense" name="Expenses" fill={C.coral} radius={[4, 4, 0, 0]} maxBarSize={28} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function NetLineChart({ data, currency }: { data: TrendPoint[]; currency: string }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} stroke={C.grid} />
        <XAxis dataKey="month" tickFormatter={(m) => monthLabel(m, 'short')} tick={axis} axisLine={false} tickLine={false} />
        <YAxis tickFormatter={(v) => formatMoney(v, '', { compact: true }).trim()} tick={axis} axisLine={false} tickLine={false} width={48} />
        <ReferenceLine y={0} stroke={C.muted} strokeOpacity={0.4} />
        <Tooltip content={<MoneyTooltip currency={currency} labelFormat={(m: string) => monthLabel(m)} />} />
        <Line type="monotone" dataKey="net" name="Net savings" stroke={C.forest} strokeWidth={2.5} dot={{ r: 3, fill: C.forest }} />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function CategoryDonut({ data, currency, size = 200 }: { data: CategorySlice[]; currency: string; size?: number }) {
  const total = data.reduce((s, d) => s + d.total, 0);
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="total" nameKey="name" innerRadius="68%" outerRadius="100%" paddingAngle={data.length > 1 ? 2 : 0} stroke="none" isAnimationActive={false}>
            {data.map((d) => <Cell key={d.name} fill={d.color} />)}
          </Pie>
          <Tooltip content={<MoneyTooltip currency={currency} labelFormat={() => ''} />} />
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-xs text-muted">Total</span>
        <span className="num font-display text-lg font-semibold">{formatMoney(total, currency, { compact: true })}</span>
      </div>
    </div>
  );
}

export function DailyBars({ data, currency }: { data: { day: number; total: number }[]; currency: string }) {
  return (
    <ResponsiveContainer width="100%" height={200}>
      <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid vertical={false} stroke={C.grid} />
        <XAxis dataKey="day" tick={axis} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={16} />
        <YAxis tickFormatter={(v) => formatMoney(v, '', { compact: true }).trim()} tick={axis} axisLine={false} tickLine={false} width={48} />
        <Tooltip cursor={{ fill: '#eef4f0' }} content={<MoneyTooltip currency={currency} labelFormat={(d: number) => `Day ${d}`} />} />
        <Bar dataKey="total" name="Spent" fill={C.forest} radius={[3, 3, 0, 0]} maxBarSize={14} />
      </BarChart>
    </ResponsiveContainer>
  );
}

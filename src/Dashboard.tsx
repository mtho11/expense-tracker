import { useState, type CSSProperties } from 'react';
import {
  ArrowDownRight, ArrowRight, ArrowUpRight, CircleDollarSign, Layers3, ReceiptText, Target,
} from 'lucide-react';
import {
  byCategory, localDate, money, monthName, shiftMonth, total, wholeMoney, type Expense,
} from './ledger';

export function Summary({ expenses, previous, month, budget, onBudget }: {
  expenses: Expense[]; previous: Expense[]; month: string; budget: number; onBudget: () => void;
}) {
  const spent = total(expenses);
  const previousAmount = total(previous);
  const change = previousAmount ? Math.round((spent - previousAmount) / previousAmount * 100) : null;
  const ChangeIcon = change !== null && change > 0 ? ArrowUpRight : ArrowDownRight;
  const remaining = budget - spent;
  const percent = budget ? Math.round(spent / budget * 100) : 0;

  return <section className="summary-grid" aria-label="Monthly summary">
    <article className="card spend-card">
      <div className="spend-rings" aria-hidden="true"><i /><i /><i /><i /><i /></div>
      <div className="summary-label"><span className="stat-icon"><CircleDollarSign size={20} /></span>Total expenses</div>
      <div className="stat-value">{money(spent)}</div>
      <div className="stat-foot">
        {change !== null ? <>
          <span className="change"><ChangeIcon size={14} />{Math.abs(change)}%</span>
          <span>vs. {monthName(shiftMonth(month, -1), 'short', false)}</span>
        </> : <span>{monthName(month)} spending</span>}
      </div>
    </article>
    <article className="card summary-card">
      <div className="summary-label"><span className="stat-icon mint"><ReceiptText size={19} /></span>Transactions</div>
      <div className="stat-value">{expenses.length}</div>
      <div className="stat-foot">{spent ? <><strong>{money(Math.round(spent / expenses.length))}</strong><span>average expense</span></> : 'No expenses this month'}</div>
    </article>
    <article className="card summary-card">
      <div className="summary-label"><span className="stat-icon lilac"><Target size={19} /></span>{budget && remaining < 0 ? 'Over budget' : 'Budget left'}</div>
      <button type="button" className="stat-value stat-action" onClick={onBudget} aria-label="Edit monthly budget">
        {budget ? money(Math.abs(remaining)) : 'Set budget'}<ArrowUpRight size={18} />
      </button>
      {budget ? <div className="budget-foot">
        <progress className={percent > 100 ? 'over-budget' : ''} max={100} value={Math.min(percent, 100)} aria-label="Monthly budget used" />
        <span>{percent}% used</span>
      </div> : <div className="stat-foot">Add a monthly spending goal</div>}
    </article>
  </section>;
}

export function SpendingTrend({ expenses, month, onMonth }: {
  expenses: Expense[]; month: string; onMonth: (month: string) => void;
}) {
  const [range, setRange] = useState<'1w' | '1m' | '3m' | '6m' | '1yr'>('6m');
  const today = localDate();
  const current = today.slice(0, 7);
  const endDate = month === current ? today : localDate(new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0, 12));
  const end = new Date(`${endDate}T12:00:00`);
  const months = range === '1w' || range === '1m'
    ? Array.from({ length: range === '1w' ? 7 : 5 }, (_, index) => {
      const days = range === '1w' ? 1 : 7;
      const offset = range === '1w' ? 6 - index : 4 - index;
      const last = new Date(end);
      last.setDate(last.getDate() - offset * days);
      const first = new Date(last);
      first.setDate(first.getDate() - (range === '1m' && index === 0 ? 1 : days - 1));
      const from = localDate(first);
      const to = localDate(last);
      const label = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(last);
      return { key: to, label, description: from === to ? label : `${from} to ${to}`,
        cents: total(expenses.filter(expense => expense.date >= from && expense.date <= to)) };
    })
    : Array.from({ length: range === '3m' ? 3 : range === '6m' ? 6 : 12 }, (_, index) => {
      const count = range === '3m' ? 3 : range === '6m' ? 6 : 12;
      const key = shiftMonth(month, index - count + 1);
      return { key, label: monthName(key, 'short', false), description: monthName(key),
        cents: total(expenses.filter(expense => expense.date.startsWith(key))) };
    });
  const maximum = Math.max(40_000, ...months.map(item => item.cents));
  const step = 10 ** Math.floor(Math.log10(maximum / 4));
  const interval = ([1, 2, 2.5, 5, 10].find(factor => factor * step * 4 >= maximum) ?? 10) * step;
  const axisLabel = (cents: number) => cents >= 100_000 ? `$${+(cents / 100_000).toFixed(2)}k` : wholeMoney(cents);

  return <section className="card chart-card trend-card" aria-labelledby="trend-title">
    <div className="card-heading">
      <div><h2 id="trend-title">Spending trend</h2><p>How your expenses change over time</p></div>
      <div className="range-controls" role="group" aria-label="Spending trend time range">
        {(['1w', '1m', '3m', '6m', '1yr'] as const).map(option =>
          <button key={option} type="button" aria-pressed={range === option} onClick={() => setRange(option)}>{option}</button>)}
      </div>
    </div>
    <div className="trend-chart">
      <div className="plot-grid" aria-hidden="true">{[4, 3, 2, 1, 0].map(tick =>
        <div className="grid-line" key={tick}><span>{axisLabel(tick * interval)}</span></div>)}
      </div>
      <div className="columns" style={{ gridTemplateColumns: `repeat(${months.length}, 1fr)` }}>
        {months.map(item => <div className="column" key={item.key}>
          <button
            className={`bar-button ${item.key.slice(0, 7) === month && (item.key.length === 7 || item.key === endDate) ? 'active' : ''}`}
            onClick={() => onMonth(item.key.slice(0, 7))}
            aria-pressed={item.key.length === 7 ? item.key === month : item.key === endDate}
            aria-label={`${item.description}, ${money(item.cents)}`}
            style={{ '--bar-height': `${item.cents / (4 * interval) * 100}%` } as CSSProperties}
          >
            <span className="bar" /><span className="bar-tooltip" aria-hidden="true">{money(item.cents)}</span>
            <span className="bar-label" aria-hidden="true">{item.label}</span>
          </button>
        </div>)}
      </div>
    </div>
  </section>;
}

export function SpendingCategories({ expenses, onCategory }: {
  expenses: Expense[]; onCategory: (category?: Expense['category']) => void;
}) {
  const breakdown = byCategory(expenses);
  const spent = total(expenses);
  const visible: { label: string; color: string; cents: number; category?: Expense['category'] }[] =
    breakdown.slice(0, 4).map(item => ({ ...item, category: item.key }));
  if (breakdown.length > 4) {
    visible.push({ label: 'More categories',
      color: '#9eb7b2', cents: breakdown.slice(4).reduce((sum, item) => sum + item.cents, 0) });
  }
  let position = 0;
  const stops = visible.flatMap(item => {
    const start = position;
    position += item.cents / spent * 100;
    const gap = visible.length > 1 ? Math.min(.55, (position - start) / 4) : 0;
    return [`${item.color} ${start + gap}% ${position - gap}%`, `white ${position - gap}% ${Math.min(position + gap, 100)}%`];
  });
  const background = spent ? `conic-gradient(white 0%, ${stops.join(', ')})` : '#edf0e8';

  return <section className="card chart-card category-card" aria-labelledby="categories-title">
    <div className="card-heading">
      <div><h2 id="categories-title">Where it went</h2><p>Spending by category</p></div>
      <span className="section-icon" aria-hidden="true"><Layers3 size={18} /></span>
    </div>
    <div className="breakdown">
      <div className="donut" style={{ background }}>
        <div className="donut-center"><span>Spent</span><strong title={money(spent)}>{wholeMoney(spent)}</strong></div>
      </div>
      <div className="legend">
        {visible.length ? visible.map(item => <button className="legend-row" key={item.label} onClick={() => onCategory(item.category)}
          aria-label={`${item.label}, ${money(item.cents)}, ${Math.round(item.cents / spent * 100)} percent`}>
          <span className="legend-dot" style={{ background: item.color }} /><span className="legend-name">{item.label}</span><strong>{Math.round(item.cents / spent * 100)}%</strong>
        </button>) : <p>Categories will appear as you add expenses.</p>}
      </div>
    </div>
    <button className="text-button category-link" onClick={() => onCategory()}>Explore transactions <ArrowRight size={15} /></button>
  </section>;
}

import {
  Bus, Coffee, HeartPulse, House, ShoppingBag, ShoppingBasket, Sparkles, UtilityPole, Wallet,
} from 'lucide-react';

const defaults = {
  housing: { label: 'Housing', color: '#26634b', tint: '#e5eee6', ink: '#285940', icon: House },
  groceries: { label: 'Groceries', color: '#a3c76c', tint: '#edf3df', ink: '#48652c', icon: ShoppingBasket },
  dining: { label: 'Food & dining', color: '#e6b573', tint: '#fbf0df', ink: '#86501b', icon: Coffee },
  shopping: { label: 'Shopping', color: '#a99dcc', tint: '#f0ebf8', ink: '#635183', icon: ShoppingBag },
  transport: { label: 'Transport', color: '#75a6aa', tint: '#e6f0ef', ink: '#33646b', icon: Bus },
  bills: { label: 'Bills & utilities', color: '#d68f83', tint: '#faebe6', ink: '#8d5044', icon: UtilityPole },
  health: { label: 'Health', color: '#cf92b1', tint: '#f8eaf2', ink: '#8c426a', icon: HeartPulse },
  leisure: { label: 'Entertainment', color: '#93abdc', tint: '#eaf0fb', ink: '#415f9d', icon: Sparkles },
  other: { label: 'Other', color: '#a5a8a1', tint: '#eeeeeb', ink: '#535750', icon: Wallet },
};

export type Category = string;
export const categories: Record<string, typeof defaults.other> = {};
export const categoryKeys: string[] = [];

export function configureCategories(names: Record<string, string> = {}) {
  for (const key of Object.keys(categories)) delete categories[key];
  Object.assign(categories, defaults);
  for (const [key, label] of Object.entries(names)) {
    categories[key] = { ...(defaults[key as keyof typeof defaults] ?? defaults.other), label };
  }
  categoryKeys.splice(0, categoryKeys.length, ...Object.keys(categories));
}
configureCategories();
export const methods = ['Credit card', 'Debit card', 'Bank transfer', 'Cash', 'Other'] as const;

export interface Expense {
  id: string;
  name: string;
  cents: number;
  category: Category;
  date: string;
  method: typeof methods[number];
  note: string;
  sample?: boolean;
}

export interface Ledger {
  expenses: Expense[];
  budget: number;
  categoryNames?: Record<string, string>;
  sampleHistoryExpanded?: boolean;
}

export const storageKey = 'penny.ledger.v1';
const moneyFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const wholeFormat = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
export const money = (cents: number) => moneyFormat.format(cents / 100);
export const wholeMoney = (cents: number) => wholeFormat.format(cents / 100);
export const total = (expenses: Expense[]) => expenses.reduce((sum, expense) => sum + expense.cents, 0);

export function parseAmount(input: string) {
  const value = input.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(value)) return null;
  const [dollars, fraction = ''] = value.split('.');
  const cents = Number(dollars) * 100 + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(cents) && cents > 0 && cents <= 99_999_999_999 ? cents : null;
}

export function localDate(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function shiftMonth(month: string, offset: number) {
  const date = new Date(`${month}-01T12:00:00`);
  date.setMonth(date.getMonth() + offset);
  return localDate(date).slice(0, 7);
}

export function monthName(month: string, format: 'long' | 'short' = 'long', year = true) {
  return new Intl.DateTimeFormat('en-US', { month: format, year: year ? 'numeric' : undefined })
    .format(new Date(`${month}-01T12:00:00`));
}

export function shortDate(date: string) {
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' })
    .format(new Date(`${date}T12:00:00`));
}

export function byCategory(expenses: Expense[]) {
  return categoryKeys.map(key => ({
    key,
    ...categories[key],
    cents: total(expenses.filter(expense => expense.category === key)),
  })).filter(category => category.cents > 0).sort((a, b) => b.cents - a.cents);
}

const samples: [number, string, number, Category, Expense['method']][] = [
  [1, 'Monthly rent', 142000, 'housing', 'Bank transfer'],
  [2, 'Trader Joe’s', 9446, 'groceries', 'Debit card'],
  [3, 'Metro pass', 6500, 'transport', 'Debit card'],
  [4, 'Verizon', 6500, 'bills', 'Credit card'],
  [5, 'Whole Foods Market', 7863, 'groceries', 'Credit card'],
  [6, 'Neighborhood Bistro', 6090, 'dining', 'Credit card'],
  [7, 'Target', 8634, 'shopping', 'Credit card'],
  [8, 'Costco Wholesale', 13942, 'groceries', 'Debit card'],
  [9, 'Electric bill', 4213, 'bills', 'Bank transfer'],
  [10, 'Blue Bottle Coffee', 1275, 'dining', 'Debit card'],
  [11, 'Uber', 2830, 'transport', 'Credit card'],
  [12, 'Uniqlo', 8490, 'shopping', 'Credit card'],
  [13, 'Sunday Kitchen', 5400, 'dining', 'Credit card'],
  [14, 'Whole Foods Market', 8642, 'groceries', 'Debit card'],
];

function createSampleLedger(): Ledger {
  const today = localDate();
  const month = today.slice(0, 7);
  const dayOfMonth = Number(today.slice(-2));
  const expenses = Array.from({ length: 12 }, (_, index) => -index).flatMap((offset, index) => {
    const date = shiftMonth(month, offset);
    return samples.map(([day, name, cents, category, method], row) => ({
      id: `sample-${date}-${row}`,
      name,
      cents: category === 'housing' ? cents : Math.round(cents * [1, 1.17, 1.6, 0.82, 1.37, 0.62, 1.24, 0.93, 1.42, 1.06, 0.78, 1.31][index]),
      category,
      method,
      date: `${date}-${String(offset ? day : Math.max(1, dayOfMonth - 14 + day)).padStart(2, '0')}`,
      note: '',
      sample: true,
    }));
  });
  return { expenses, budget: 320000, sampleHistoryExpanded: true };
}

function isExpense(expense: Expense) {
  return expense && typeof expense.id === 'string' && typeof expense.name === 'string' &&
    typeof expense.note === 'string' && Number.isSafeInteger(expense.cents) && expense.cents > 0 &&
    categoryKeys.includes(expense.category) && methods.includes(expense.method) &&
    typeof expense.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(expense.date) &&
    localDate(new Date(`${expense.date}T12:00:00`)) === expense.date;
}

export function readLedger(): { ledger: Ledger; error: string } {
  try {
    const stored = localStorage.getItem(storageKey);
    if (!stored) { configureCategories(); return { ledger: createSampleLedger(), error: '' }; }
    const ledger = JSON.parse(stored) as Ledger;
    if (ledger.categoryNames && (typeof ledger.categoryNames !== 'object' || Array.isArray(ledger.categoryNames) ||
      Object.entries(ledger.categoryNames).some(([key, value]) => !/^[a-zA-Z0-9_-]+$/.test(key) || typeof value !== 'string' || !value.trim()))) {
      throw new Error('Invalid categories');
    }
    configureCategories(ledger.categoryNames);
    if (!Array.isArray(ledger.expenses) || !ledger.expenses.every(isExpense) ||
      !Number.isSafeInteger(ledger.budget) || ledger.budget < 0) {
      throw new Error('Invalid saved ledger');
    }
    if (!ledger.sampleHistoryExpanded && ledger.expenses.some(expense => expense.sample)) {
      const existingIds = new Set(ledger.expenses.map(expense => expense.id));
      const existingMonths = new Set(ledger.expenses.filter(expense => expense.sample).map(expense => expense.date.slice(0, 7)));
      const olderSamples = createSampleLedger().expenses.filter(expense =>
        !existingMonths.has(expense.date.slice(0, 7)) && !existingIds.has(expense.id));
      ledger.expenses.push(...olderSamples);
      ledger.sampleHistoryExpanded = true;
      localStorage.setItem(storageKey, JSON.stringify(ledger));
    }
    return { ledger, error: '' };
  } catch {
    return {
      ledger: { expenses: [], budget: 0 },
      error: 'Penny couldn’t read browser storage. Check your browser settings before entering expenses.',
    };
  }
}

export const newestFirst = (a: Expense, b: Expense) => b.date.localeCompare(a.date);

export function exportCsv(expenses: Expense[]) {
  const field = (value: string) => {
    const safeValue = /^[\s]*[=+@-]|^[\r\n\t]/.test(value) ? "'" + value : value;
    return '"' + safeValue.replace(/"/g, '""') + '"';
  };
  const rows = expenses.slice().sort(newestFirst).map(expense => [
    expense.date, expense.name, (expense.cents / 100).toFixed(2), 'USD',
    categories[expense.category].label, expense.method, expense.note,
  ].map(field).join(','));
  const csv = ['Date,Expense,Amount,Currency,Category,Payment method,Note', ...rows].join('\r\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `penny-expenses-${localDate()}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

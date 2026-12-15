import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react';
import {
  ArrowDownToLine, ArrowRight, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, CirclePlus,
  Grid2X2, LockKeyhole, Pencil, Plus, ReceiptText, Search, Settings2, Sprout, Target, Trash2, X,
} from 'lucide-react';
import { SpendingCategories, SpendingTrend, Summary } from './Dashboard';
import {
  byCategory, categories, categoryKeys, configureCategories, exportCsv, localDate, methods, money, monthName, newestFirst, parseAmount,
  readLedger, shiftMonth, shortDate, storageKey, total, type Category, type Expense, type Ledger,
} from './ledger';

type Page = 'Overview' | 'Transactions' | 'Budgets' | 'Settings';
type Modal = { kind: 'expense'; expense?: Expense } | { kind: 'budget' } |
  { kind: 'delete'; expense: Expense } | { kind: 'samples' };
const navigation = [
  { name: 'Overview', icon: Grid2X2 },
  { name: 'Transactions', icon: ReceiptText },
  { name: 'Budgets', icon: Target },
  { name: 'Settings', icon: Settings2 },
] as const;

const pageIntro: Record<Page, { title: string; description: string }> = {
  Overview: { title: 'Spending overview', description: 'See where your money goes, one expense at a time.' },
  Transactions: { title: 'Transactions', description: 'Find, review, and update your expenses.' },
  Budgets: { title: 'Monthly budget', description: 'Set a spending goal and see how much you have left.' },
  Settings: { title: 'Settings', description: 'Manage your sample expenses and export your data.' },
};

function MonthPicker({ month, onSelect }: { month: string; onSelect: (month: string) => void }) {
  const popup = useRef<HTMLDetailsElement>(null);
  const current = localDate().slice(0, 7);
  useEffect(() => {
    function closeOutside(event: PointerEvent) {
      if (popup.current?.open && event.target instanceof Node && !popup.current.contains(event.target)) {
        popup.current.open = false;
      }
    }
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, []);

  function select(next: string) {
    if (/^\d{4}-(0[1-9]|1[0-2])$/.test(next) && next >= '1900-01') onSelect(next);
  }

  return <details className="month-picker" ref={popup} onKeyDown={event => {
    if (event.key === 'Escape' && popup.current?.open) {
      popup.current.open = false;
      popup.current.querySelector('summary')?.focus();
    }
  }}>
    <summary className="button secondary"><CalendarDays size={17} /><span>{monthName(month)}</span><ChevronDown size={14} /></summary>
    <div className="month-menu">
      <div className="month-controls">
        <button type="button" className="icon-button" aria-label="Previous month" onClick={() => select(shiftMonth(month, -1))}><ChevronLeft size={18} /></button>
        <label><span className="sr-only">Report month</span><input type="month" min="1900-01" max="9999-12" value={month} onChange={event => select(event.target.value)} /></label>
        <button type="button" className="icon-button" aria-label="Next month" onClick={() => select(shiftMonth(month, 1))}><ChevronRight size={18} /></button>
      </div>
      <button className="text-button" onClick={() => {
        select(current);
        if (popup.current) popup.current.open = false;
        popup.current?.querySelector('summary')?.focus();
      }}>Jump to this month</button>
    </div>
  </details>;
}

function ExpenseTable({ expenses, onEdit, onDelete, onAdd, filtered }: {
  expenses: Expense[]; onEdit: (expense: Expense) => void; onDelete: (expense: Expense) => void;
  onAdd: () => void; filtered?: boolean;
}) {
  if (!expenses.length) return <div className="empty">
    <span className="empty-icon"><ReceiptText size={23} /></span>
    <h3>{filtered ? 'No matching expenses' : 'No expenses yet'}</h3>
    <p>{filtered ? 'Try a different search or category.' : 'Add an expense to start tracking this month.'}</p>
    {!filtered && <button className="button secondary" onClick={onAdd}><Plus size={16} /> Add expense</button>}
  </div>;

  return <div className="table-scroll">
    <table className="expense-table">
      <thead><tr><th scope="col">Expense</th><th scope="col">Category</th><th scope="col">Date</th>
        <th scope="col" className="payment-col">Payment</th><th scope="col" className="numeric">Amount</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
      <tbody>{expenses.map(expense => {
        const category = categories[expense.category];
        const Icon = category.icon;
        return <tr key={expense.id}>
          <th scope="row"><button className="expense-name" title={expense.name} onClick={() => onEdit(expense)}>
            <span className="expense-icon" style={{ background: category.tint, color: category.ink }}><Icon size={17} /></span>
            <span>{expense.name}<small>{category.label} · {shortDate(expense.date)}</small></span>
          </button></th>
          <td className="category-col"><span className="category-pill" style={{ background: category.tint, color: category.ink }}>{category.label}</span></td>
          <td className="date-col"><time dateTime={expense.date}>{shortDate(expense.date)}</time></td>
          <td className="payment-col">{expense.method}</td>
          <td className="numeric expense-amount">{money(expense.cents)}</td>
          <td><div className="table-actions">
            <button type="button" className="icon-button" onClick={() => onEdit(expense)} aria-label={`Edit ${expense.name}`}><Pencil size={15} /></button>
            <button type="button" className="icon-button danger-icon" onClick={() => onDelete(expense)} aria-label={`Delete ${expense.name}`}><Trash2 size={15} /></button>
          </div></td>
        </tr>;
      })}</tbody>
    </table>
  </div>;
}

function Dialog({ title, subtitle, children, close }: {
  title: string; subtitle?: string; children: ReactNode; close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  return <dialog ref={dialog} aria-labelledby="dialog-title" onCancel={event => { event.preventDefault(); close(); }}
    onClick={event => { if (event.target === event.currentTarget) close(); }}>
    <div className="dialog-inner">
      <div className="dialog-heading">
        <div><h2 id="dialog-title">{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
        <button className="icon-button" aria-label="Close dialog" onClick={close}><X size={20} /></button>
      </div>
      {children}
    </div>
  </dialog>;
}

function ExpenseForm({ expense, month, onSave, onClose }: {
  expense?: Expense; month: string; onSave: (expense: Expense) => boolean; onClose: () => void;
}) {
  const [error, setError] = useState('');
  const today = localDate();
  const date = month === today.slice(0, 7) ? today : `${month}-01`;
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const value = (name: string) => String(fields.get(name) ?? '').trim();
    const name = value('name');
    const cents = parseAmount(value('amount'));
    if (!name || !cents) {
      setError('Enter a name and a positive amount with up to two decimal places.');
      return;
    }
    const id = expense?.id ?? (crypto.randomUUID?.() ?? String(Date.now()) + '-' + Math.random().toString(36).slice(2));
    if (!onSave({
      id, name, cents, category: value('category') as Category, date: value('date'),
      method: value('method') as Expense['method'], note: value('note'),
    })) setError('Your expense couldn’t be saved. Check that browser storage is available and try again.');
  }

  return <form className="dialog-form" onSubmit={submit}>
    <label>Expense name<input autoFocus name="name" required maxLength={100} placeholder="e.g. Farmers market" defaultValue={expense?.name} /></label>
    <div className="form-row">
      <label>Amount <span className="field-note">(USD)</span><div className="amount-input"><span aria-hidden="true">$</span><input name="amount" required inputMode="decimal" placeholder="0.00" maxLength={12} defaultValue={expense ? (expense.cents / 100).toFixed(2) : ''} /></div></label>
      <label>Date<input name="date" type="date" min="1900-01-01" max="9999-12-31" required defaultValue={expense?.date ?? date} /></label>
    </div>
    <div className="form-row">
      <div className="form-field"><label htmlFor="expense-category">Category</label><select id="expense-category" name="category" defaultValue={expense?.category ?? 'other'}>{categoryKeys.map(key => <option key={key} value={key}>{categories[key].label}</option>)}</select></div>
      <div className="form-field"><label htmlFor="expense-method">Payment method</label><select id="expense-method" name="method" defaultValue={expense?.method ?? 'Credit card'}>{methods.map(method => <option key={method}>{method}</option>)}</select></div>
    </div>
    <label>Note <span className="field-note">(optional)</span><textarea name="note" rows={2} maxLength={300} placeholder="Anything you want to remember" defaultValue={expense?.note} /></label>
    {error && <p className="form-error" role="alert">{error}</p>}
    {expense?.sample && <p className="field-note">Saving this sample keeps the edited expense when you clear sample data.</p>}
    <div className="dialog-actions"><button className="button secondary" type="button" onClick={onClose}>Cancel</button><button className="button primary" type="submit">{expense ? 'Save changes' : 'Save expense'}</button></div>
  </form>;
}

function BudgetForm({ budget, onSave, onClose }: { budget: number; onSave: (amount: number) => boolean; onClose: () => void }) {
  const [error, setError] = useState('');
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = String(new FormData(event.currentTarget).get('budget') ?? '');
    const value = /^0+(\.0{1,2})?$/.test(input.trim()) ? 0 : parseAmount(input);
    if (value === null) setError('Enter a valid budget with up to two decimal places.');
    else if (!onSave(value)) setError('Your budget couldn’t be saved. Check that browser storage is available and try again.');
  }
  return <form className="dialog-form" onSubmit={submit}>
    <label>Monthly limit <span className="field-note">(USD)</span><div className="amount-input"><span aria-hidden="true">$</span>
      <input autoFocus name="budget" required inputMode="decimal" placeholder="0.00" maxLength={12} defaultValue={budget ? (budget / 100).toFixed(2) : ''} /></div>
    </label>
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="dialog-actions"><button className="button secondary" type="button" onClick={onClose}>Cancel</button><button className="button primary" type="submit">Save budget</button></div>
  </form>;
}

export default function App() {
  const [loaded] = useState(readLedger);
  const [ledger, setLedger] = useState(loaded.ledger);
  const [storageError, setStorageError] = useState(loaded.error);
  const [page, setPage] = useState<Page>('Overview');
  const [month, setMonth] = useState(() => localDate().slice(0, 7));
  const [modal, setModal] = useState<Modal>();
  configureCategories(ledger.categoryNames);
  const [categoryName, setCategoryName] = useState('');
  const [editingCategory, setEditingCategory] = useState('');
  const [categoryError, setCategoryError] = useState('');
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<Category | ''>('');
  const [order, setOrder] = useState('date');
  const heading = useRef<HTMLHeadingElement>(null);
  const expenses = ledger.expenses.filter(expense => expense.date.startsWith(month)).sort(newestFirst);
  const previous = ledger.expenses.filter(expense => expense.date.startsWith(shiftMonth(month, -1)));
  const sampleCount = ledger.expenses.filter(expense => expense.sample).length;

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 3600);
    return () => clearTimeout(timer);
  }, [notice]);

  function commit(update: (current: Ledger) => Ledger, message: string) {
    try {
      const current = readLedger();
      if (current.error) throw new Error(current.error);
      const next = update(current.ledger);
      localStorage.setItem(storageKey, JSON.stringify(next));
      setLedger(next);
      setStorageError('');
      setModal(undefined);
      setNotice(message);
      return true;
    } catch {
      setStorageError('Penny couldn’t save your changes. Check that browser storage is available.');
      return false;
    }
  }

  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key !== storageKey && event.key !== null) return;
      const updated = readLedger();
      setLedger(updated.ledger);
      setStorageError(updated.error);
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  function navigate(next: Page, filter: Category | '' = '') {
    if (next === 'Transactions') {
      setQuery('');
      setCategory(filter);
    }
    if (next !== page) {
      setPage(next);
      window.scrollTo(0, 0);
      requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }));
    }
  }

  const openExpense = (expense?: Expense) => setModal({ kind: 'expense', expense });
  const openBudget = () => setModal({ kind: 'budget' });
  const close = () => setModal(undefined);
  const tableActions = {
    onEdit: openExpense,
    onDelete: (expense: Expense) => setModal({ kind: 'delete', expense }),
    onAdd: () => openExpense(),
  };
  const normalizedQuery = query.trim().toLowerCase();
  const visible = expenses.filter(expense =>
    (!category || expense.category === category) &&
    [expense.name, expense.note, expense.method, categories[expense.category].label]
      .some(field => field.toLowerCase().includes(normalizedQuery)));
  if (order === 'amount') visible.sort((a, b) => b.cents - a.cents);

  return <div className="shell">
    <a className="skip-link" href="#main">Skip to content</a>
    <aside className="sidebar" aria-label="Sidebar">
      <button type="button" className="brand" aria-label="Penny overview" onClick={() => navigate('Overview')}>
        <span className="brand-logo"><Sprout size={24} strokeWidth={2.15} /></span><span>penny<span className="brand-period">.</span><small>EXPENSE TRACKER</small></span>
      </button>
      <nav className="navigation" aria-label="Main navigation">
        <p className="nav-label">WORKSPACE</p>
        {navigation.map(({ name, icon: Icon }) => <button key={name}
          className={`nav-link ${page === name ? 'selected' : ''} ${name === 'Settings' ? 'settings-link' : ''}`}
          aria-label={name} aria-current={page === name ? 'page' : undefined} onClick={() => navigate(name)}>
          <Icon size={19} strokeWidth={1.9} /><span>{name}</span>{page === name && <span className="nav-indicator" />}
        </button>)}
      </nav>
      <div className="privacy"><span className="privacy-icon"><LockKeyhole size={16} /></span><div><strong>Stored on this device</strong><span>Private by default</span></div></div>
    </aside>
    <main id="main">
      <div className="topbar"><div className="breadcrumb"><span>Penny</span><ChevronRight size={13} /><strong>{page}</strong></div>
        {sampleCount > 0 && <button type="button" className="sample-badge" onClick={() => navigate('Settings')}><i />Sample data</button>}
      </div>
      <div className="main-content">
        <header className="page-header">
          <div><h1 tabIndex={-1} ref={heading}>{pageIntro[page].title}</h1><p>{pageIntro[page].description}</p></div>
          <div className="page-actions">
            {page !== 'Settings' && <MonthPicker month={month} onSelect={setMonth} />}
            <button className="button primary" onClick={() => openExpense()}><Plus size={18} /> Add expense</button>
          </div>
        </header>
        {storageError && <p className="error-banner" role="alert">{storageError}</p>}

        {page === 'Overview' && <>
          <Summary expenses={expenses} previous={previous} month={month} budget={ledger.budget} onBudget={openBudget} />
          <div className="chart-grid">
            <SpendingTrend expenses={ledger.expenses} month={month} onMonth={setMonth} />
            <SpendingCategories expenses={expenses} onCategory={filter => navigate('Transactions', filter)} />
          </div>
          <section className="card transactions-card">
            <div className="card-heading"><div><h2>Recent transactions</h2><p>Latest activity for {monthName(month, 'long', false)}</p></div>
              <button className="button secondary view-all" onClick={() => navigate('Transactions')}>View all <ArrowRight size={15} /></button>
            </div>
            <ExpenseTable expenses={expenses.slice(0, 5)} {...tableActions} />
          </section>
        </>}

        {page === 'Transactions' && <section className="card transactions-card register">
          <div className="card-heading"><div><h2>Expense register</h2><p>{visible.length} {visible.length === 1 ? 'expense' : 'expenses'} · {money(total(visible))} total</p></div>
            <button className="button secondary" disabled={!visible.length} onClick={() => exportCsv(visible)}><ArrowDownToLine size={16} /> Export CSV</button>
          </div>
          <div className="filters">
            <label className="search"><Search size={17} /><span className="sr-only">Search expenses</span><input type="search" placeholder="Search expenses…" value={query} onChange={event => setQuery(event.target.value)} /></label>
            <label><span className="sr-only">Filter by category</span><select value={category} onChange={event => setCategory(event.target.value as Category | '')}>
              <option value="">All categories</option>{categoryKeys.map(key => <option value={key} key={key}>{categories[key].label}</option>)}
            </select></label>
            <label><span className="sr-only">Sort expenses</span><select value={order} onChange={event => setOrder(event.target.value)}>
              <option value="date">Newest first</option><option value="amount">Highest amount</option>
            </select></label>
          </div>
          <ExpenseTable expenses={visible} filtered={Boolean(normalizedQuery || category)} {...tableActions} />
        </section>}

        {page === 'Budgets' && <>
          <Summary expenses={expenses} previous={previous} month={month} budget={ledger.budget} onBudget={openBudget} />
          <section className="card budget-details">
            <div className="card-heading"><div><h2>Monthly spending goal</h2><p>{ledger.budget ? `${money(total(expenses))} spent of ${money(ledger.budget)}` : 'No monthly spending goal set'}</p></div>
              <button className="button secondary" onClick={openBudget}><Pencil size={15} /> {ledger.budget ? 'Edit budget' : 'Set budget'}</button>
            </div>
            {ledger.budget > 0 && <progress className={total(expenses) > ledger.budget ? 'over-budget' : ''}
              max={ledger.budget} value={Math.min(total(expenses), ledger.budget)} aria-label="Monthly budget used" />}
            <div className="budget-categories">
              {byCategory(expenses).map(entry => <button className="budget-line" key={entry.key} onClick={() => navigate('Transactions', entry.key)}>
                <span className="expense-icon" style={{ background: entry.tint, color: entry.ink }}><entry.icon size={18} /></span>
                <strong>{entry.label}</strong><span className="mini-track"><span style={{ '--share': `${entry.cents / total(expenses) * 100}%`, background: entry.color } as CSSProperties} /></span>
                <b>{money(entry.cents)}</b><ChevronRight size={15} />
              </button>)}
              {expenses.length === 0 && <p className="muted">Add expenses to see spending by category.</p>}
            </div>
          </section>
        </>}

        {page === 'Settings' && <section className="card settings-card">
          <div className="card-heading"><div><h2>Categories</h2><p>Add categories or rename them throughout your expenses.</p></div></div>
          <form className="filters" onSubmit={event => {
            event.preventDefault();
            const name = categoryName.trim();
            if (!name) { setCategoryError('Enter a category name.'); return; }
            if (categoryKeys.some(key => key !== editingCategory && categories[key].label.toLowerCase() === name.toLowerCase())) {
              setCategoryError('A category with that name already exists.'); return;
            }
            const key = editingCategory || 'custom-' + (crypto.randomUUID?.() ?? Date.now().toString(36));
            if (commit(current => ({ ...current, categoryNames: { ...current.categoryNames, [key]: name } }), editingCategory ? 'Category updated' : 'Category added')) {
              setCategoryName(''); setEditingCategory(''); setCategoryError('');
            }
          }}>
            <label className="search"><span className="sr-only">Category name</span><input style={{ paddingLeft: 10 }} value={categoryName} maxLength={40} placeholder="Category name" onChange={event => setCategoryName(event.target.value)} /></label>
            <button className="button primary">{editingCategory ? 'Save category' : 'Add category'}</button>
            {editingCategory && <button className="button secondary" type="button" onClick={() => { setEditingCategory(''); setCategoryName(''); setCategoryError(''); }}>Cancel</button>}
          </form>
          {categoryError && <p className="form-error" role="alert">{categoryError}</p>}
          {categoryKeys.map(key => <div className="setting-row" key={key}>
            <div><h3>{categories[key].label}</h3><p>{ledger.expenses.filter(expense => expense.category === key).length} expenses</p></div>
            <button className="button secondary" onClick={() => { setEditingCategory(key); setCategoryName(categories[key].label); setCategoryError(''); }}>Edit</button>
          </div>)}
        </section>}
        {page === 'Settings' && <section className="card settings-card" style={{ marginTop: 16 }}>
          <div className="card-heading"><div><h2>Local data</h2><p>Expenses are saved in this browser. Currency is US dollars (USD).</p></div><span className="section-icon"><LockKeyhole size={18} /></span></div>
          <div className="setting-row"><div><h3>Export expenses</h3><p>Download all expenses as a CSV file.</p></div>
            <button className="button secondary" disabled={!ledger.expenses.length} onClick={() => exportCsv(ledger.expenses)}><ArrowDownToLine size={16} /> Export CSV</button>
          </div>
          <div className="setting-row"><div><h3>Sample expenses</h3><p>{sampleCount ? `${sampleCount} sample expenses are available to explore.` : 'Sample expenses have been cleared.'}</p></div>
            <button className="button secondary" disabled={!sampleCount} onClick={() => setModal({ kind: 'samples' })}><Trash2 size={16} /> Clear samples</button>
          </div>
        </section>}
      </div>
    </main>

    {modal?.kind === 'expense' && <Dialog title={modal.expense ? 'Edit expense' : 'Add expense'} subtitle="Record a purchase in your expense register." close={close}>
      <ExpenseForm expense={modal.expense} month={month} onClose={close} onSave={expense => {
        const editing = Boolean(modal.expense);
        const saved = commit(current => ({
          ...current,
          expenses: [expense, ...current.expenses.filter(item => item.id !== expense.id)],
        }), editing ? 'Expense updated' : 'Expense added');
        if (saved) setMonth(expense.date.slice(0, 7));
        return saved;
      }} />
    </Dialog>}

    {modal?.kind === 'budget' && <Dialog title="Set your monthly budget" subtitle="This limit applies to every month. Enter 0 to remove it." close={close}>
      <BudgetForm budget={ledger.budget} onClose={close} onSave={budget => commit(current => ({ ...current, budget }), 'Budget updated')} />
    </Dialog>}

    {(modal?.kind === 'delete' || modal?.kind === 'samples') && <Dialog
      title={modal.kind === 'delete' ? 'Delete expense?' : 'Clear sample expenses?'}
      subtitle={modal.kind === 'delete' ? `Remove ${modal.expense.name} from your register.` : 'Remove the demo transactions from your register.'} close={close}>
      {storageError && <p className="form-error" role="alert">{storageError}</p>}
      <div className="dialog-actions"><button className="button secondary" autoFocus onClick={close}>Cancel</button>
        <button className="button danger" onClick={() => {
          if (modal.kind === 'delete') {
            commit(current => ({ ...current, expenses: current.expenses.filter(expense => expense.id !== modal.expense.id) }), 'Expense deleted');
          } else {
            commit(current => ({ ...current, expenses: current.expenses.filter(expense => !expense.sample) }), 'Sample expenses cleared');
          }
        }}>{modal.kind === 'delete' ? 'Delete expense' : 'Clear samples'}</button></div>
    </Dialog>}

    <div className="toast-region" role="status">{notice && <div className="toast"><CirclePlus size={18} />{notice}</div>}</div>
  </div>;
}

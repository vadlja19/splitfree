import {useEffect, useMemo, useRef, useState} from 'react';
import {DEMO_EXPENSES, DEMO_PEOPLE} from './lib/demo';
import {netBalances, rawDebts, settleUp, type Expense, type Transfer} from './lib/settle';
import {decodeState, encodeState, type AppState} from './lib/urlState';
import {People} from './components/People';
import {ExpenseForm} from './components/ExpenseForm';
import {SettlePanel} from './components/SettlePanel';
import {ExpenseList} from './components/ExpenseList';
import {ShareBar} from './components/ShareBar';

const EMPTY: AppState = {people: [], expenses: [], payments: []};
let nextId = 0;
const newId = (prefix = 'e') => `${prefix}${Date.now().toString(36)}${(nextId++).toString(36)}`;

export default function App() {
	const [state, setState] = useState<AppState>(EMPTY);
	const [loaded, setLoaded] = useState(false);
	const [linkError, setLinkError] = useState(false);
	const [editingId, setEditingId] = useState<string | null>(null);
	const writing = useRef(false);
	const formRef = useRef<HTMLDivElement>(null);

	// Load from the link on first visit, and whenever the hash is changed by hand.
	useEffect(() => {
		const load = () => {
			if (writing.current) return;
			decodeState(location.hash)
				.then((s) => {
					setState(s ?? EMPTY);
					setLinkError(false);
				})
				.catch(() => setLinkError(true))
				.finally(() => setLoaded(true));
		};
		load();
		window.addEventListener('hashchange', load);
		return () => window.removeEventListener('hashchange', load);
	}, []);

	// Keep the URL in sync with the state (replaceState: no history spam).
	useEffect(() => {
		if (!loaded) return;
		let cancelled = false;
		const empty = state.people.length === 0 && state.expenses.length === 0 && state.payments.length === 0;
		(empty ? Promise.resolve('') : encodeState(state)).then((hash) => {
			if (cancelled) return;
			writing.current = true;
			history.replaceState(null, '', hash ? `#${hash}` : location.pathname);
			writing.current = false;
		});
		return () => {
			cancelled = true;
		};
	}, [state, loaded]);

	const balances = useMemo(() => netBalances(state.people.length, state.expenses, state.payments), [state]);
	const transfers = useMemo(() => settleUp(balances), [balances]);
	const rawCount = useMemo(() => rawDebts(state.expenses).length, [state.expenses]);
	const editing = state.expenses.find((e) => e.id === editingId) ?? null;

	const addPerson = (name: string) =>
		setState((s) => (s.people.includes(name) ? s : {...s, people: [...s.people, name]}));

	const saveExpense = (e: Omit<Expense, 'id'>) => {
		if (editing) {
			setState((s) => ({...s, expenses: s.expenses.map((x) => (x.id === editing.id ? {...e, id: x.id} : x))}));
			setEditingId(null);
		} else {
			setState((s) => ({...s, expenses: [...s.expenses, {...e, id: newId()}]}));
		}
	};

	const startEdit = (id: string) => {
		setEditingId(id);
		requestAnimationFrame(() => formRef.current?.scrollIntoView({behavior: 'smooth', block: 'start'}));
	};

	const removeExpense = (id: string) => {
		if (id === editingId) setEditingId(null);
		setState((s) => ({...s, expenses: s.expenses.filter((e) => e.id !== id)}));
	};

	const markPaid = (t: Transfer) => setState((s) => ({...s, payments: [...s.payments, {...t, id: newId('p')}]}));
	const removePayment = (id: string) => setState((s) => ({...s, payments: s.payments.filter((p) => p.id !== id)}));

	const loadDemo = () =>
		setState({people: DEMO_PEOPLE, expenses: DEMO_EXPENSES.map((e) => ({...e, id: newId()})), payments: []});

	return (
		<div className="app">
			<header className="top">
				<div className="brand">
					<span className="logo" aria-hidden>
						<i />
						<i />
						<i />
					</span>
					SplitFree
				</div>
				<span className="pill" data-testid="limit-pill">
					<b>{state.expenses.length}</b> expenses · <span className="accent">no limit</span>
				</span>
			</header>

			{linkError && <p className="error">This link looks broken or was cut off. Ask for it again.</p>}

			<People people={state.people} balances={balances} onAdd={addPerson} />

			{state.people.length === 0 && (
				<button className="ghost" onClick={loadDemo}>
					Or try an example trip →
				</button>
			)}

			{state.people.length >= 2 && (
				<div ref={formRef}>
					<ExpenseForm
						key={editing?.id ?? 'new'}
						people={state.people}
						initial={editing}
						onSubmit={saveExpense}
						onCancel={editing ? () => setEditingId(null) : undefined}
					/>
				</div>
			)}

			{(state.expenses.length > 0 || state.payments.length > 0) && (
				<SettlePanel people={state.people} transfers={transfers} rawCount={rawCount} onMarkPaid={markPaid} />
			)}

			<ExpenseList
				people={state.people}
				expenses={state.expenses}
				payments={state.payments}
				editingId={editingId}
				onEdit={startEdit}
				onRemove={removeExpense}
				onRemovePayment={removePayment}
			/>

			{state.people.length > 0 && <ShareBar />}

			<footer className="foot">No accounts. No backend. Your group lives in the link.</footer>
		</div>
	);
}

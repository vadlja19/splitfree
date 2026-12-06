import {useEffect, useMemo, useRef, useState} from 'react';
import {DEMO_EXPENSES, DEMO_PEOPLE} from './lib/demo';
import {netBalances, rawDebts, settleUp, type Expense} from './lib/settle';
import {decodeState, encodeState, type AppState} from './lib/urlState';
import {People} from './components/People';
import {ExpenseForm} from './components/ExpenseForm';
import {SettlePanel} from './components/SettlePanel';
import {ExpenseList} from './components/ExpenseList';
import {ShareBar} from './components/ShareBar';

const EMPTY: AppState = {people: [], expenses: []};
let nextId = 0;
const newId = () => `e${Date.now().toString(36)}${(nextId++).toString(36)}`;

export default function App() {
	const [state, setState] = useState<AppState>(EMPTY);
	const [loaded, setLoaded] = useState(false);
	const [linkError, setLinkError] = useState(false);
	const writing = useRef(false);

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
		const empty = state.people.length === 0 && state.expenses.length === 0;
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

	const balances = useMemo(() => netBalances(state.people.length, state.expenses), [state]);
	const transfers = useMemo(() => settleUp(balances), [balances]);
	const rawCount = useMemo(() => rawDebts(state.expenses).length, [state.expenses]);

	const addPerson = (name: string) =>
		setState((s) => (s.people.includes(name) ? s : {...s, people: [...s.people, name]}));

	const addExpense = (e: Omit<Expense, 'id'>) =>
		setState((s) => ({...s, expenses: [...s.expenses, {...e, id: newId()}]}));

	const removeExpense = (id: string) => setState((s) => ({...s, expenses: s.expenses.filter((e) => e.id !== id)}));

	const loadDemo = () =>
		setState({people: DEMO_PEOPLE, expenses: DEMO_EXPENSES.map((e) => ({...e, id: newId()}))});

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

			{state.people.length >= 2 && <ExpenseForm people={state.people} onAdd={addExpense} />}

			{state.expenses.length > 0 && (
				<SettlePanel people={state.people} transfers={transfers} rawCount={rawCount} />
			)}

			<ExpenseList people={state.people} expenses={state.expenses} onRemove={removeExpense} />

			{state.people.length > 0 && <ShareBar />}

			<footer className="foot">No accounts. No backend. Your group lives in the link.</footer>
		</div>
	);
}

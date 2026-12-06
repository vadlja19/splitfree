import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Ctx, loadPrefs, makeCtx, savePrefs, useApp, type Prefs} from './lib/app';
import {countryByCode, type Country} from './lib/countries';
import {DEMO_EXPENSES, DEMO_NAME, DEMO_PEOPLE} from './lib/demo';
import {amountInBase, netBalances, rawDebts, settleUp, type Expense, type Money, type Transfer} from './lib/settle';
import {decodeState, emptyState, encodeState, type AppState, type Person} from './lib/urlState';
import {Activity} from './components/Activity';
import {Avatar} from './components/Avatar';
import {Balances} from './components/Balances';
import {CountryPicker} from './components/CountryPicker';
import {ExpenseSheet} from './components/ExpenseSheet';
import {PersonSheet} from './components/PersonSheet';
import {SettingsSheet} from './components/SettingsSheet';
import {ShareSheet} from './components/ShareSheet';
import {UpdateBanner} from './components/UpdateBanner';
import {addRecent, loadRecent, saveRecent, type RecentGroup} from './lib/recent';
import {rebaseState} from './lib/rebase';

let nextId = 0;
const newId = (prefix = 'e') => `${prefix}${Date.now().toString(36)}${(nextId++).toString(36)}`;

type SheetState = {kind: 'expense'; id: string | null} | {kind: 'share'} | {kind: 'settings'} | {kind: 'person'; index: number} | null;

export default function App() {
	const [prefs, setPrefs] = useState<Prefs | null>(loadPrefs);
	const country = countryByCode(prefs?.country) ?? countryByCode('OTHER')!;

	const [state, setState] = useState<AppState>(() => emptyState(country.currency));
	const [loaded, setLoaded] = useState(false);
	const [linkError, setLinkError] = useState(false);
	const [tab, setTab] = useState<'activity' | 'balances'>('activity');
	const [sheet, setSheet] = useState<SheetState>(null);
	const writing = useRef(false);
	const [recent, setRecent] = useState<RecentGroup[]>(loadRecent);
	const [undo, setUndo] = useState<{prev: AppState; text: string} | null>(null);

	// Load the group from the link on first visit and whenever the hash changes by hand.
	useEffect(() => {
		const load = () => {
			if (writing.current) return;
			decodeState(location.hash)
				.then((s) => {
					if (s) setState(s);
					setLinkError(false);
				})
				.catch(() => setLinkError(true))
				.finally(() => setLoaded(true));
		};
		load();
		window.addEventListener('hashchange', load);
		return () => window.removeEventListener('hashchange', load);
	}, []);

	// Keep the URL in sync with the group (replaceState: no history spam).
	useEffect(() => {
		if (!loaded) return;
		let cancelled = false;
		const empty = !state.name && state.people.length === 0 && state.expenses.length === 0 && state.payments.length === 0;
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

	const money: Money = useMemo(() => ({base: state.base, rates: state.rates}), [state.base, state.rates]);
	const balances = useMemo(() => netBalances(state.people.length, state.expenses, state.payments, money), [state, money]);
	const transfers = useMemo(() => settleUp(balances), [balances]);
	const rawCount = useMemo(() => rawDebts(state.expenses, money).length, [state.expenses, money]);
	const total = useMemo(() => state.expenses.reduce((a, e) => a + amountInBase(e, money), 0), [state.expenses, money]);

	const lang = prefs?.lang ?? country.lang;
	const ctx = useMemo(() => makeCtx(lang, country, state.base), [lang, country, state.base]);
	const {t, fmt} = ctx;
	const closeSheet = useCallback(() => setSheet(null), []);

	useEffect(() => {
		document.documentElement.lang = lang;
	}, [lang]);

	if (!prefs) {
		return (
			<CountryPicker
				onDone={(c: Country) => {
					const p = {country: c.code, lang: c.lang};
					savePrefs(p);
					setPrefs(p);
					// A brand-new group starts in the chosen country's currency.
					setState((s) => (s.people.length === 0 && s.expenses.length === 0 ? {...s, base: c.currency} : s));
				}}
			/>
		);
	}

	const update = (p: Partial<Prefs>) => {
		const next = {...prefs, ...p};
		savePrefs(next);
		setPrefs(next);
	};

	const addPerson = (name: string) =>
		setState((s) => (s.people.some((p) => p.name === name) ? s : {...s, people: [...s.people, {name}]}));

	const saveExpense = (e: Omit<Expense, 'id'>, rate?: {currency: string; rate: number}) => {
		const id = sheet?.kind === 'expense' ? sheet.id : null;
		setState((s) => ({
			...s,
			rates: rate ? {...s.rates, [rate.currency]: rate.rate} : s.rates,
			expenses: id ? s.expenses.map((x) => (x.id === id ? {...e, id} : x)) : [...s.expenses, {...e, id: newId()}],
		}));
		setSheet(null);
	};

	/** Saves the current group to Recent groups on this device (if it has anything in it). */
	const remember = async (s: AppState) => {
		if (s.people.length === 0 && s.expenses.length === 0) return;
		const hash = await encodeState(s);
		setRecent((list) => {
			const next = addRecent(list, {hash, name: s.name, people: s.people.length, expenses: s.expenses.length, savedAt: Date.now()});
			saveRecent(next);
			return next;
		});
	};

	const startOver = async (kind: 'round' | 'group') => {
		const prev = state;
		await remember(prev);
		setState(kind === 'round' ? {...prev, expenses: [], payments: []} : emptyState(country.currency));
		setTab('activity');
		setSheet(null);
		setUndo({prev, text: t(kind === 'round' ? 'roundStarted' : 'groupCleared')});
	};

	const openRecent = async (hash: string) => {
		await remember(state);
		setSheet(null);
		location.hash = hash;
	};

	const markPaid = (tr: Transfer) => setState((s) => ({...s, payments: [...s.payments, {...tr, id: newId('p')}]}));
	const undoPayment = (id: string) => setState((s) => ({...s, payments: s.payments.filter((p) => p.id !== id)}));

	const loadDemo = () =>
		setState((s) => ({
			...emptyState('EUR'),
			name: DEMO_NAME[lang],
			people: DEMO_PEOPLE.map((name) => ({name})),
			expenses: DEMO_EXPENSES.map((e) => ({...e, id: newId()})),
			rates: s.rates,
		}));

	const editing = sheet?.kind === 'expense' && sheet.id ? (state.expenses.find((e) => e.id === sheet.id) ?? null) : null;
	const usedCurrencies = [...new Set(state.expenses.map((e) => e.currency).filter((c): c is string => Boolean(c)))];
	const ready = state.people.length >= 2;

	return (
		<Ctx.Provider value={ctx}>
			<div className="app">
				<header className="top">
					<div className="brand">
						<span className="logo" aria-hidden>
							<i />
							<i />
							<i />
						</span>
						<input
							className="group-name"
							aria-label={t('groupPlaceholder')}
							placeholder={t('groupPlaceholder')}
							value={state.name}
							maxLength={40}
							onChange={(e) => setState((s) => ({...s, name: e.target.value}))}
						/>
					</div>
					<div className="top-actions">
						<button className="lang-btn" onClick={() => update({lang: lang === 'en' ? 'hr' : 'en'})} aria-label={t('language')}>
							{lang === 'en' ? 'HR' : 'EN'}
						</button>
						{state.people.length > 0 && (
							<button className="icon-btn" onClick={() => setSheet({kind: 'share'})} aria-label={t('share')} data-testid="open-share">
								<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
									<path d="M12 3v12M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" />
								</svg>
							</button>
						)}
						<button className="icon-btn" onClick={() => setSheet({kind: 'settings'})} aria-label={t('settings')}>
							<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
								<circle cx="12" cy="12" r="3" />
								<path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
							</svg>
						</button>
					</div>
				</header>

				<UpdateBanner />

				{linkError && <p className="error">{t('brokenLink')}</p>}

				{!ready ? (
					<Onboarding people={state.people} onAdd={addPerson} onDemo={loadDemo} />
				) : (
					<>
						<section className="summary">
							<div className="summary-label">{t('totalSpent')}</div>
							<div className="summary-total mono" data-testid="total">
								{fmt(total)}
							</div>
							<div className="summary-meta">
								<span className="faces" aria-hidden>
									{state.people.slice(0, 5).map((p, i) => (
										<Avatar key={p.name} name={p.name} index={i} size={24} />
									))}
								</span>
								<span>
									{state.people.length === 1 ? t('person') : t('people', {n: state.people.length})} ·{' '}
									<span data-testid="expense-count">{state.expenses.length === 1 ? t('expense1') : t('expensesN', {n: state.expenses.length})}</span> ·{' '}
									<span className="accent">{t('noLimit')}</span>
								</span>
							</div>
						</section>

						<div className="tabs" role="tablist">
							<button role="tab" aria-selected={tab === 'activity'} className={tab === 'activity' ? 'on' : ''} onClick={() => setTab('activity')}>
								{t('activity')}
							</button>
							<button role="tab" aria-selected={tab === 'balances'} className={tab === 'balances' ? 'on' : ''} onClick={() => setTab('balances')}>
								{t('balances')}
								{transfers.length > 0 && <span className="tab-badge">{transfers.length}</span>}
							</button>
						</div>

						{tab === 'activity' ? (
							<Activity
								people={state.people}
								expenses={state.expenses}
								payments={state.payments}
								money={money}
								onEdit={(id) => setSheet({kind: 'expense', id})}
								onUndoPayment={undoPayment}
							/>
						) : (
							<Balances
								people={state.people}
								balances={balances}
								transfers={transfers}
								rawCount={rawCount}
								onAddPerson={addPerson}
								onEditPerson={(index) => setSheet({kind: 'person', index})}
								onMarkPaid={markPaid}
							/>
						)}

						<button className="fab" onClick={() => setSheet({kind: 'expense', id: null})} aria-label={t('addExpense')} data-testid="fab">
							<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round">
								<path d="M12 5v14M5 12h14" />
							</svg>
						</button>
					</>
				)}

				<footer className="foot">{t('footer')}</footer>

				{undo && (
					<UndoToast
						key={undo.text + undo.prev.expenses.length + undo.prev.base}
						text={undo.text}
						action={t('undo')}
						onUndo={() => {
							setState(undo.prev);
							setUndo(null);
						}}
						onDone={() => setUndo(null)}
					/>
				)}

				{sheet?.kind === 'expense' && (
					<ExpenseSheet
						people={state.people}
						rates={state.rates}
						initial={editing}
						onSave={saveExpense}
						onDelete={
							editing
								? () => {
										setState((s) => ({...s, expenses: s.expenses.filter((e) => e.id !== editing.id)}));
										setSheet(null);
									}
								: undefined
						}
						onClose={closeSheet}
					/>
				)}
				{sheet?.kind === 'share' && <ShareSheet onClose={closeSheet} />}
				{sheet?.kind === 'person' && (
					<PersonSheet
						person={state.people[sheet.index]}
						taken={state.people.map((p) => p.name)}
						onSave={(p: Person) => {
							setState((s) => ({...s, people: s.people.map((x, i) => (i === sheet.index ? p : x))}));
							setSheet(null);
						}}
						onClose={closeSheet}
					/>
				)}
				{sheet?.kind === 'settings' && (
					<SettingsSheet
						base={state.base}
						rates={state.rates}
						usedCurrencies={usedCurrencies}
						canChangeBase={state.expenses.length === 0 && state.payments.length === 0}
						onCountry={(c) => {
							update({country: c.code, lang: c.lang});
							if (state.expenses.length === 0 && state.payments.length === 0) setState((s) => ({...s, base: c.currency}));
						}}
						onLang={(l) => update({lang: l})}
						onBase={(code) => setState((s) => ({...s, base: code}))}
						onRates={(r) => setState((s) => ({...s, rates: r}))}
						onClose={closeSheet}
						state={state}
						onRebase={(code, rate) => {
							const prev = state;
							setState(rebaseState(prev, code, rate));
							setSheet(null);
							setUndo({prev, text: t('currencyChanged', {cur: code})});
						}}
						reset={{
							hasGroup: state.people.length > 0 || state.expenses.length > 0,
							hasExpenses: state.expenses.length > 0 || state.payments.length > 0,
							recent,
							onNewRound: () => void startOver('round'),
							onNewGroup: () => void startOver('group'),
							onOpen: (hash) => void openRecent(hash),
						}}
					/>
				)}
			</div>
		</Ctx.Provider>
	);
}

function Onboarding({people, onAdd, onDemo}: {people: Person[]; onAdd: (n: string) => void; onDemo: () => void}) {
	const {t} = useApp();
	const [name, setName] = useState('');
	return (
		<section className="card onboarding">
			<h3>{t('whosIn')}</h3>
			{people.length > 0 && (
				<div className="chips">
					{people.map((p, i) => (
						<span key={p.name} className="chip on static">
							<Avatar name={p.name} index={i} size={20} /> {p.name}
						</span>
					))}
				</div>
			)}
			<form
				className="row"
				onSubmit={(e) => {
					e.preventDefault();
					if (name.trim()) onAdd(name.trim().slice(0, 24));
					setName('');
				}}
			>
				<input aria-label="Person name" placeholder={people.length === 0 ? t('addFirstPerson') : t('addSomeone')} value={name} onChange={(e) => setName(e.target.value)} enterKeyHint="done" />
				<button type="submit" disabled={!name.trim()}>
					{t('add')}
				</button>
			</form>
			{people.length === 1 && <p className="small muted">{t('needTwo')}</p>}
			{people.length === 0 && (
				<button className="ghost block" onClick={onDemo}>
					{t('tryExample')}
				</button>
			)}
		</section>
	);
}

/** Bottom toast with an Undo button that disappears after 8 seconds. */
function UndoToast({text, action, onUndo, onDone}: {text: string; action: string; onUndo: () => void; onDone: () => void}) {
	// Keep the latest callback without restarting the 8-second timer on every render.
	const done = useRef(onDone);
	done.current = onDone;
	useEffect(() => {
		const timer = setTimeout(() => done.current(), 8000);
		return () => clearTimeout(timer);
	}, []);
	return (
		<div className="toast" role="status" data-testid="undo-toast">
			<span>{text}</span>
			<button className="link-btn" onClick={onUndo}>
				{action}
			</button>
		</div>
	);
}

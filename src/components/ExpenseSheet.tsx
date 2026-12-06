import {useRef, useState} from 'react';
import {useApp} from '../lib/app';
import {CURRENCIES, fetchRates, formatRate, parseRate, toBase} from '../lib/currency';
import {minorDigits, parseAmount, parsePercentBps} from '../lib/money';
import {validateSplit, type Expense, type SplitSpec} from '../lib/settle';
import type {Person} from '../lib/urlState';
import {Sheet} from './Sheet';

type Mode = SplitSpec['kind'];
type Props = {
	people: Person[];
	rates: Record<string, number>;
	initial?: Expense | null;
	onSave: (e: Omit<Expense, 'id'>, rate?: {currency: string; rate: number}) => void;
	onDelete?: () => void;
	onClose: () => void;
};

const toInput = (minor: number, currency: string) => {
	const d = minorDigits(currency);
	return d === 0 ? String(minor) : (minor / 10 ** d).toFixed(d);
};

function initialValues(e: Expense | null | undefined, currency: string): Record<number, string> {
	if (!e?.split || e.split.kind === 'equal') return {};
	const out: Record<number, string> = {};
	e.split.values.forEach((v, i) => {
		const p = e.splitAmong[i];
		if (e.split!.kind === 'shares') out[p] = String(v);
		else if (e.split!.kind === 'percent') out[p] = String(v / 100);
		else out[p] = toInput(v, currency);
	});
	return out;
}

export function ExpenseSheet({people, rates, initial, onSave, onDelete, onClose}: Props) {
	const {t, fmt, base} = useApp();
	const everyone = people.map((_, i) => i);
	const startCurrency = initial?.currency ?? base;
	const [description, setDescription] = useState(initial?.description ?? '');
	const [currency, setCurrency] = useState(startCurrency);
	const [amount, setAmount] = useState(initial ? toInput(initial.amount, startCurrency) : '');
	const [paidBy, setPaidBy] = useState(initial?.paidBy ?? 0);
	const [splitAmong, setSplitAmong] = useState<number[]>(initial?.splitAmong ?? everyone);
	const [mode, setMode] = useState<Mode>(initial?.split?.kind ?? 'equal');
	const [values, setValues] = useState<Record<number, string>>(initialValues(initial, startCurrency));
	const [rateInput, setRateInput] = useState(rates[startCurrency] ? formatRate(rates[startCurrency]) : '');
	const [scan, setScan] = useState<{state: 'idle' | 'busy' | 'done' | 'none' | 'error'; pct: number; msg?: string}>({state: 'idle', pct: 0});
	const [rateMsg, setRateMsg] = useState('');
	const fileRef = useRef<HTMLInputElement>(null);

	const digits = minorDigits(currency);
	const minor = parseAmount(amount, digits);
	const foreign = currency !== base;
	const rate = foreign ? parseRate(rateInput) : null;

	const parsed: number[] | null = (() => {
		if (mode === 'equal') return [];
		const out: number[] = [];
		for (const i of splitAmong) {
			const raw = (values[i] ?? '').trim();
			const v =
				mode === 'shares'
					? raw === ''
						? 1
						: /^\d+$/.test(raw)
							? Number(raw)
							: null
					: mode === 'percent'
						? parsePercentBps(raw)
						: parseAmount(raw, digits, {allowZero: true});
			if (v === null) return null;
			out.push(v);
		}
		return out;
	})();
	const split: SplitSpec | null = mode === 'equal' ? {kind: 'equal'} : parsed ? ({kind: mode, values: parsed} as SplitSpec) : null;
	const splitErr = minor === null ? null : split ? validateSplit(minor, splitAmong, split) : 'x';
	const valid = minor !== null && split !== null && !splitErr && (!foreign || rate !== null);

	const hint = (() => {
		if (mode === 'percent' && parsed) {
			const left = 10000 - parsed.reduce((a, b) => a + b, 0);
			return left === 0 ? {ok: true, text: t('pctOk')} : {ok: false, text: t(left > 0 ? 'left' : 'tooMuch', {x: `${Math.abs(left) / 100}%`})};
		}
		if (mode === 'exact' && parsed && minor !== null) {
			const left = minor - parsed.reduce((a, b) => a + b, 0);
			return left === 0 ? {ok: true, text: t('addsUp')} : {ok: false, text: t(left > 0 ? 'left' : 'tooMuch', {x: fmt(Math.abs(left), currency)})};
		}
		if (mode === 'shares') return {ok: true, text: t('emptyIsOne')};
		return null;
	})();

	const toggle = (i: number) => setSplitAmong((cur) => (cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i].sort((a, b) => a - b)));

	const onFile = async (file: File | undefined) => {
		if (!file) return;
		setScan({state: 'busy', pct: 0});
		try {
			const {scanReceipt} = await import('../lib/ocr');
			const r = await scanReceipt(file, (pct) => setScan({state: 'busy', pct}));
			if (r.currency && r.currency !== currency && (CURRENCIES as readonly string[]).includes(r.currency)) {
				setCurrency(r.currency);
				setRateInput(rates[r.currency] ? formatRate(rates[r.currency]) : '');
			}
			if (r.merchant && !description) setDescription(r.merchant);
			if (r.total !== null) {
				const cur = r.currency ?? currency;
				setAmount(toInput(minorDigits(cur) === 2 ? r.total : Math.round(r.total / 100), cur));
				setScan({state: 'done', pct: 100, msg: t('scanFound', {x: fmt(minorDigits(cur) === 2 ? r.total : Math.round(r.total / 100), cur)})});
			} else {
				setScan({state: 'none', pct: 100, msg: t('scanNothing')});
			}
		} catch {
			setScan({state: 'error', pct: 0, msg: t('scanFailed')});
		} finally {
			if (fileRef.current) fileRef.current.value = '';
		}
	};

	const getRate = async () => {
		setRateMsg('…');
		try {
			const r = await fetchRates(base, [currency]);
			if (!r[currency]) throw new Error('missing');
			setRateInput(formatRate(r[currency]));
			setRateMsg(t('ratesOk'));
		} catch {
			setRateMsg(t('ratesFail'));
		}
	};

	const submit = (e: React.FormEvent) => {
		e.preventDefault();
		if (!valid) return;
		onSave(
			{
				description: description.trim() || t('expenseDefault'),
				amount: minor!,
				paidBy,
				splitAmong,
				...(split!.kind === 'equal' ? {} : {split: split!}),
				...(foreign ? {currency} : {}),
			},
			foreign && rate ? {currency, rate} : undefined,
		);
	};

	const MODES: {kind: Mode; label: string}[] = [
		{kind: 'equal', label: t('equal')},
		{kind: 'shares', label: t('shares')},
		{kind: 'percent', label: '%'},
		{kind: 'exact', label: t('exactShort')},
	];

	return (
		<Sheet title={initial ? t('editExpense') : t('addExpense')} onClose={onClose}>
			<form className="form" onSubmit={submit} aria-label={initial ? t('editExpense') : t('addExpense')}>
				<input ref={fileRef} type="file" accept="image/*" capture="environment" hidden data-testid="receipt-input" onChange={(e) => onFile(e.target.files?.[0])} />
				<button type="button" className="scan-btn" onClick={() => fileRef.current?.click()} disabled={scan.state === 'busy'}>
					<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
						<path d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2" />
						<path d="M8 9h8M8 12h8M8 15h5" />
					</svg>
					<span>{scan.state === 'busy' ? t('scanning', {p: scan.pct}) : t('scanReceipt')}</span>
					{scan.state === 'busy' && <span className="scan-bar" style={{width: `${scan.pct}%`}} />}
				</button>
				{scan.msg ? (
					<p className={`small ${scan.state === 'done' ? 'accent' : 'amber'}`} role="status">
						{scan.msg}
					</p>
				) : (
					<p className="small muted">{t('scanPrivacy')}</p>
				)}

				<label className="field">
					<span className="label">{t('whatFor')}</span>
					<input aria-label={t('whatFor')} placeholder={t('whatFor')} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={60} />
				</label>

				<div className="row">
					<label className="field grow">
						<span className="label">{t('amount')}</span>
						<input
							aria-label={t('amount')}
							className="amount-input mono"
							inputMode="decimal"
							placeholder={digits === 0 ? '0' : '0.00'}
							value={amount}
							onChange={(e) => setAmount(e.target.value)}
						/>
					</label>
					<label className="field cur">
						<span className="label">&nbsp;</span>
						<select
							aria-label="Currency"
							className="mono"
							value={currency}
							onChange={(e) => {
								setCurrency(e.target.value);
								setRateInput(rates[e.target.value] ? formatRate(rates[e.target.value]) : '');
								setRateMsg('');
							}}
						>
							{[base, ...CURRENCIES.filter((c) => c !== base)].map((c) => (
								<option key={c}>{c}</option>
							))}
						</select>
					</label>
				</div>

				{foreign && (
					<div className="rate-row">
						<span className="mono small">{t('rateLabel', {base})}</span>
						<input aria-label={`Rate ${currency}`} className="mono" inputMode="decimal" placeholder="0.00" value={rateInput} onChange={(e) => setRateInput(e.target.value)} />
						<span className="mono small">{currency}</span>
						<button type="button" className="link-btn" onClick={getRate}>
							{t('fetchRates')}
						</button>
						{rateMsg && <span className="small muted rate-msg">{rateMsg}</span>}
						{minor !== null && rate !== null && (
							<span className="small accent rate-msg">{t('inBase', {x: fmt(toBase(minor, currency, base, rate), base)})}</span>
						)}
					</div>
				)}

				<span className="label">{t('paidBy')}</span>
				<div className="chips" role="radiogroup" aria-label={t('paidBy')}>
					{people.map((p, i) => (
						<button type="button" key={p.name} role="radio" aria-checked={paidBy === i} className={`chip ${paidBy === i ? 'on' : ''}`} onClick={() => setPaidBy(i)}>
							{p.name}
						</button>
					))}
				</div>

				<div className="split-head">
					<span className="label">
						{t('split')} <span className="muted">{splitAmong.length === people.length ? t('byEveryone') : t('byN', {n: splitAmong.length})}</span>
					</span>
					<div className="seg" role="tablist" aria-label="Split type">
						{MODES.map((m) => (
							<button type="button" key={m.kind} role="tab" aria-selected={mode === m.kind} className={mode === m.kind ? 'on' : ''} onClick={() => setMode(m.kind)}>
								{m.label}
							</button>
						))}
					</div>
				</div>
				<div className="chips" aria-label="Split between">
					{people.map((p, i) => (
						<button type="button" key={p.name} aria-pressed={splitAmong.includes(i)} className={`chip ${splitAmong.includes(i) ? 'on' : ''}`} onClick={() => toggle(i)}>
							{p.name}
						</button>
					))}
				</div>

				{mode !== 'equal' && splitAmong.length > 0 && (
					<div className="split-values">
						{splitAmong.map((i) => (
							<label key={i} className="split-row">
								<span>{people[i].name}</span>
								<input
									className="mono"
									aria-label={`${people[i].name} ${mode}`}
									inputMode={mode === 'shares' ? 'numeric' : 'decimal'}
									placeholder={mode === 'shares' ? '1' : mode === 'percent' ? '0%' : '0.00'}
									value={values[i] ?? ''}
									onChange={(e) => setValues((v) => ({...v, [i]: e.target.value}))}
								/>
							</label>
						))}
						{hint && <div className={`hint ${hint.ok ? 'ok' : ''}`}>{hint.text}</div>}
					</div>
				)}

				<p className="small muted">{t('noTax')}</p>

				<div className="row sticky-actions">
					{onDelete && (
						<button type="button" className="danger" onClick={onDelete}>
							{t('delete')}
						</button>
					)}
					<button type="submit" className="primary grow" disabled={!valid}>
						{initial ? t('save') : t('addExpense')}
					</button>
				</div>
			</form>
		</Sheet>
	);
}

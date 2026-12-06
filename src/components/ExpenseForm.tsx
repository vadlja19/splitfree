import {useState} from 'react';
import {formatCents, parseCents, parseCentsAllowZero, parsePercentBps} from '../lib/money';
import {validateSplit, type Expense, type SplitSpec} from '../lib/settle';

type Mode = SplitSpec['kind'];
type Props = {
	people: string[];
	initial?: Expense | null;
	onSubmit: (e: Omit<Expense, 'id'>) => void;
	onCancel?: () => void;
};

const MODES: {kind: Mode; label: string}[] = [
	{kind: 'equal', label: 'Equal'},
	{kind: 'shares', label: 'Shares'},
	{kind: 'percent', label: '%'},
	{kind: 'exact', label: '€'},
];

/** Turns a stored split back into the text the inputs show, keyed by person index. */
function initialValues(e: Expense | null | undefined): Record<number, string> {
	if (!e?.split || e.split.kind === 'equal') return {};
	const out: Record<number, string> = {};
	e.split.values.forEach((v, i) => {
		const person = e.splitAmong[i];
		if (e.split!.kind === 'shares') out[person] = String(v);
		else out[person] = (v / 100).toFixed(2).replace(/\.00$/, '');
	});
	return out;
}

export function ExpenseForm({people, initial, onSubmit, onCancel}: Props) {
	const everyone = people.map((_, i) => i);
	const [description, setDescription] = useState(initial?.description ?? '');
	const [amount, setAmount] = useState(initial ? (initial.amount / 100).toFixed(2) : '');
	const [paidBy, setPaidBy] = useState(initial?.paidBy ?? 0);
	const [splitAmong, setSplitAmong] = useState<number[]>(initial?.splitAmong ?? everyone);
	const [mode, setMode] = useState<Mode>(initial?.split?.kind ?? 'equal');
	const [values, setValues] = useState<Record<number, string>>(initialValues(initial));

	const cents = parseCents(amount);

	// Build the split from the inputs; null means some input can't be parsed.
	const parsed: number[] | null = (() => {
		if (mode === 'equal') return [];
		const out: number[] = [];
		for (const i of splitAmong) {
			const raw = values[i] ?? '';
			const v =
				mode === 'shares'
					? raw.trim() === ''
						? 1
						: /^\d+$/.test(raw.trim())
							? Number(raw)
							: null
					: mode === 'percent'
						? parsePercentBps(raw)
						: parseCentsAllowZero(raw);
			if (v === null) return null;
			out.push(v);
		}
		return out;
	})();

	const split: SplitSpec | null =
		mode === 'equal' ? {kind: 'equal'} : parsed ? ({kind: mode, values: parsed} as SplitSpec) : null;
	const splitError = cents === null ? null : split ? validateSplit(cents, splitAmong, split) : 'Check the numbers';
	const valid = cents !== null && split !== null && splitError === null && paidBy < people.length;

	const hint = (() => {
		if (mode === 'percent' && parsed) {
			const left = 10000 - parsed.reduce((a, b) => a + b, 0);
			return left === 0 ? '100% ✓' : `${left / 100}% ${left > 0 ? 'left' : 'too much'}`;
		}
		if (mode === 'exact' && parsed && cents !== null) {
			const left = cents - parsed.reduce((a, b) => a + b, 0);
			return left === 0 ? 'Adds up ✓' : `${formatCents(Math.abs(left))} ${left > 0 ? 'left' : 'too much'}`;
		}
		if (mode === 'shares') return 'Empty = 1 share';
		return null;
	})();

	const toggle = (i: number) =>
		setSplitAmong((cur) => (cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i].sort((a, b) => a - b)));

	const submit = (e: React.FormEvent) => {
		e.preventDefault();
		if (!valid) return;
		onSubmit({
			description: description.trim() || 'Expense',
			amount: cents!,
			paidBy,
			splitAmong,
			...(split!.kind === 'equal' ? {} : {split: split!}),
		});
		if (!initial) {
			setDescription('');
			setAmount('');
			setSplitAmong(everyone);
			setMode('equal');
			setValues({});
		}
	};

	return (
		<form className={`card ${initial ? 'editing' : ''}`} onSubmit={submit} aria-label={initial ? 'Edit expense' : 'Add expense'}>
			<h2>{initial ? 'Edit expense' : 'Add expense'}</h2>
			<div className="row">
				<input
					aria-label="Description"
					placeholder="What for?"
					value={description}
					onChange={(e) => setDescription(e.target.value)}
				/>
				<input
					aria-label="Amount"
					className="amount mono"
					placeholder="€0.00"
					inputMode="decimal"
					value={amount}
					onChange={(e) => setAmount(e.target.value)}
				/>
			</div>

			<div className="label">Paid by</div>
			<div className="chips" role="radiogroup" aria-label="Paid by">
				{people.map((p, i) => (
					<button
						type="button"
						key={p}
						role="radio"
						aria-checked={paidBy === i}
						className={`chip ${paidBy === i ? 'on' : ''}`}
						onClick={() => setPaidBy(i)}
					>
						{p}
					</button>
				))}
			</div>

			<div className="split-head">
				<span className="label">
					Split{' '}
					<span className="muted">{splitAmong.length === people.length ? 'by everyone' : `by ${splitAmong.length}`}</span>
				</span>
				<div className="seg" role="tablist" aria-label="Split type">
					{MODES.map((m) => (
						<button
							type="button"
							key={m.kind}
							role="tab"
							aria-selected={mode === m.kind}
							className={mode === m.kind ? 'on' : ''}
							onClick={() => setMode(m.kind)}
						>
							{m.label}
						</button>
					))}
				</div>
			</div>
			<div className="chips" aria-label="Split between">
				{people.map((p, i) => (
					<button
						type="button"
						key={p}
						aria-pressed={splitAmong.includes(i)}
						className={`chip ${splitAmong.includes(i) ? 'on' : ''}`}
						onClick={() => toggle(i)}
					>
						{p}
					</button>
				))}
			</div>

			{mode !== 'equal' && splitAmong.length > 0 && (
				<div className="split-values">
					{splitAmong.map((i) => (
						<label key={i} className="split-row">
							<span>{people[i]}</span>
							<input
								className="mono"
								aria-label={`${people[i]} ${mode}`}
								inputMode={mode === 'shares' ? 'numeric' : 'decimal'}
								placeholder={mode === 'shares' ? '1' : mode === 'percent' ? '0%' : '€0.00'}
								value={values[i] ?? ''}
								onChange={(e) => setValues((v) => ({...v, [i]: e.target.value}))}
							/>
						</label>
					))}
					{hint && <div className={`hint ${hint.includes('✓') ? 'ok' : ''}`}>{hint}</div>}
				</div>
			)}

			{splitError && cents !== null && mode !== 'equal' && <div className="error small">{splitError}</div>}

			<div className="row">
				{onCancel && (
					<button type="button" onClick={onCancel}>
						Cancel
					</button>
				)}
				<button type="submit" className="primary grow" disabled={!valid}>
					{initial ? 'Save changes' : 'Add expense'}
				</button>
			</div>
		</form>
	);
}

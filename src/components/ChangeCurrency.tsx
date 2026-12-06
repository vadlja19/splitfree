import {useMemo, useState} from 'react';
import {useApp} from '../lib/app';
import {fetchRates, formatRate, parseRate} from '../lib/currency';
import {formatMoney} from '../lib/money';
import {rebaseState} from '../lib/rebase';
import {netBalances} from '../lib/settle';
import type {AppState} from '../lib/urlState';

type Props = {state: AppState; to: string; onConfirm: (rate: number) => void; onCancel: () => void};

/** Confirm box for switching the group currency: one rate, a live preview, then confirm. */
export function ChangeCurrency({state, to, onConfirm, onCancel}: Props) {
	const {t, locale} = useApp();
	const from = state.base;
	// If an expense already used the new currency, that rate is exactly "NEW per 1 OLD".
	const [input, setInput] = useState(state.rates[to] ? formatRate(state.rates[to]) : '');
	const [msg, setMsg] = useState('');
	const rate = parseRate(input);

	const preview = useMemo(() => {
		if (!rate) return null;
		const next = rebaseState(state, to, rate);
		const b0 = netBalances(state.people.length, state.expenses, state.payments, {base: from, rates: state.rates});
		const b1 = netBalances(next.people.length, next.expenses, next.payments, {base: to, rates: next.rates});
		return state.people
			.map((p, i) => ({name: p.name, before: b0[i], after: b1[i]}))
			.filter((r) => r.before !== 0)
			.sort((a, b) => Math.abs(b.before) - Math.abs(a.before))
			.slice(0, 3);
	}, [rate, state, to, from]);

	const signed = (minor: number, cur: string) => (minor > 0 ? '+' : minor < 0 ? '−' : '') + formatMoney(Math.abs(minor), cur, locale);

	return (
		<div className="confirm-box neutral" role="alertdialog" aria-label={t('changeCurrency')}>
			<strong>
				{t('changeCurrency')}: {from} → {to}
			</strong>
			<p className="small muted">{t('changeCurrencyHint')}</p>
			<div className="rate-row">
				<span className="mono small">{t('rateLabel', {base: from})}</span>
				<input aria-label={`Rate ${to} per ${from}`} className="mono" inputMode="decimal" placeholder="0.00" value={input} onChange={(e) => setInput(e.target.value)} />
				<span className="mono small">{to}</span>
				<button
					type="button"
					className="link-btn"
					onClick={async () => {
						setMsg('…');
						try {
							const r = await fetchRates(from, [to]);
							if (!r[to]) throw new Error('missing');
							setInput(formatRate(r[to]));
							setMsg(t('ratesOk'));
						} catch {
							setMsg(t('ratesFail'));
						}
					}}
				>
					{t('fetchRates')}
				</button>
				{msg && <span className="small muted rate-msg">{msg}</span>}
			</div>
			{preview && preview.length > 0 && (
				<ul className="preview" aria-label="Preview">
					{preview.map((r) => (
						<li key={r.name}>
							<span>{r.name}</span>
							<span className="mono muted">{signed(r.before, from)}</span>
							<span className="mono">→ {signed(r.after, to)}</span>
						</li>
					))}
				</ul>
			)}
			<div className="row">
				<button type="button" onClick={onCancel}>
					{t('cancel')}
				</button>
				<button type="button" className="primary grow" disabled={!rate} onClick={() => rate && onConfirm(rate)}>
					{t('switchTo', {cur: to})}
				</button>
			</div>
		</div>
	);
}

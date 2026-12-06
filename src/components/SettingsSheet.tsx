import {useState} from 'react';
import {useApp} from '../lib/app';
import {COUNTRIES, type Country, type Lang} from '../lib/countries';
import {CURRENCIES, fetchRates, formatRate, parseRate} from '../lib/currency';
import {GroupReset} from './GroupReset';
import {ChangeCurrency} from './ChangeCurrency';
import type {AppState} from '../lib/urlState';
import type {RecentGroup} from '../lib/recent';
import {Sheet} from './Sheet';

type Props = {
	base: string;
	rates: Record<string, number>;
	usedCurrencies: string[];
	canChangeBase: boolean;
	onCountry: (c: Country) => void;
	onLang: (l: Lang) => void;
	onBase: (code: string) => void;
	onRates: (r: Record<string, number>) => void;
	onClose: () => void;
	state: AppState;
	onRebase: (code: string, rate: number) => void;
	reset: {hasGroup: boolean; hasExpenses: boolean; recent: RecentGroup[]; onNewRound: () => void; onNewGroup: () => void; onOpen: (hash: string) => void};
};

export function SettingsSheet({base, rates, usedCurrencies, canChangeBase, onCountry, onLang, onBase, onRates, onClose, state, onRebase, reset}: Props) {
	const [pendingBase, setPendingBase] = useState<string | null>(null);
	const {t, lang, country} = useApp();
	const [msg, setMsg] = useState('');
	const listed = [...new Set([...usedCurrencies, ...Object.keys(rates)])].filter((c) => c !== base);

	return (
		<Sheet title={t('settings')} onClose={onClose}>
			<div className="form">
				<label className="field">
					<span className="label">{t('country')}</span>
					<select aria-label={t('country')} value={country.code} onChange={(e) => onCountry(COUNTRIES.find((c) => c.code === e.target.value)!)}>
						{COUNTRIES.map((c) => (
							<option key={c.code} value={c.code}>
								{c.flag} {lang === 'hr' ? c.hr : c.en}
							</option>
						))}
					</select>
				</label>

				<span className="label">{t('language')}</span>
				<div className="seg wide" role="tablist" aria-label={t('language')}>
					{(['en', 'hr'] as Lang[]).map((l) => (
						<button key={l} type="button" role="tab" aria-selected={lang === l} className={lang === l ? 'on' : ''} onClick={() => onLang(l)}>
							{l === 'en' ? 'English' : 'Hrvatski'}
						</button>
					))}
				</div>

				<label className="field">
					<span className="label">{t('baseCurrency')}</span>
					<select
						aria-label={t('baseCurrency')}
						className="mono"
						value={pendingBase ?? base}
						onChange={(e) => {
							const code = e.target.value;
							if (code === base) setPendingBase(null);
							else if (canChangeBase) onBase(code);
							else setPendingBase(code);
						}}
					>
						{[...new Set([base, ...CURRENCIES])].map((c) => (
							<option key={c}>{c}</option>
						))}
					</select>
					<span className="small muted">{t('baseHint')}</span>
				</label>
				{pendingBase && (
					<ChangeCurrency
						key={pendingBase}
						state={state}
						to={pendingBase}
						onCancel={() => setPendingBase(null)}
						onConfirm={(rate) => {
							onRebase(pendingBase, rate);
							setPendingBase(null);
						}}
					/>
				)}

				{listed.length > 0 && (
					<>
						<span className="label">{t('rates')}</span>
						{listed.map((c) => (
							<div className="rate-row" key={c}>
								<span className="mono small">{t('rateLabel', {base})}</span>
								<input
									aria-label={`Rate ${c}`}
									className="mono"
									inputMode="decimal"
									defaultValue={rates[c] ? formatRate(rates[c]) : ''}
									onBlur={(e) => {
										const r = parseRate(e.target.value);
										if (r) onRates({...rates, [c]: r});
									}}
								/>
								<span className="mono small">{c}</span>
							</div>
						))}
						<button
							type="button"
							className="link-btn"
							onClick={async () => {
								setMsg('…');
								try {
									const r = await fetchRates(base, listed);
									onRates({...rates, ...r});
									setMsg(t('ratesOk'));
								} catch {
									setMsg(t('ratesFail'));
								}
							}}
						>
							{t('fetchRates')}
						</button>
						{msg && <span className="small muted">{msg}</span>}
					</>
				)}
				<p className="small muted">{t('noTax')}</p>
				<GroupReset {...reset} />
			</div>
		</Sheet>
	);
}

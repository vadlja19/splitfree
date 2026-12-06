import {useMemo, useState} from 'react';
import {COUNTRIES, guessCountry, type Country} from '../lib/countries';
import {translate} from '../lib/i18n';

/** First-run screen: the user picks their country (pre-selected from the browser). */
export function CountryPicker({onDone}: {onDone: (c: Country) => void}) {
	const guess = useMemo(guessCountry, []);
	const [selected, setSelected] = useState<Country>(guess);
	const lang = selected.lang;
	const sorted = useMemo(() => [guess, ...COUNTRIES.filter((c) => c.code !== guess.code)], [guess]);

	return (
		<div className="picker">
			<div className="brand big">
				<span className="logo" aria-hidden>
					<i />
					<i />
					<i />
				</span>
				SplitFree
			</div>
			<p className="muted">{translate(lang, 'tagline')}</p>
			<h1>{translate(lang, 'chooseCountry')}</h1>
			<p className="muted small">{translate(lang, 'chooseCountrySub')}</p>
			<div className="country-list" role="radiogroup" aria-label={translate(lang, 'country')}>
				{sorted.map((c) => (
					<button
						key={c.code}
						role="radio"
						aria-checked={selected.code === c.code}
						className={`country ${selected.code === c.code ? 'on' : ''}`}
						onClick={() => setSelected(c)}
					>
						<span className="flag" aria-hidden>
							{c.flag}
						</span>
						<span className="cname">{lang === 'hr' ? c.hr : c.en}</span>
						<span className="ccur mono">{c.currency}</span>
					</button>
				))}
			</div>
			<button className="primary block" onClick={() => onDone(selected)}>
				{translate(lang, 'continue')}
			</button>
		</div>
	);
}

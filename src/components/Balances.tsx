import {useState} from 'react';
import {useApp} from '../lib/app';
import type {Transfer} from '../lib/settle';
import type {Person} from '../lib/urlState';
import {Avatar} from './Avatar';
import {SettlePanel} from './SettlePanel';

type Props = {
	people: Person[];
	balances: number[];
	transfers: Transfer[];
	rawCount: number;
	onAddPerson: (name: string) => void;
	onEditPerson: (index: number) => void;
	onMarkPaid: (t: Transfer) => void;
};

export function Balances({people, balances, transfers, rawCount, onAddPerson, onEditPerson, onMarkPaid}: Props) {
	const {t, fmt} = useApp();
	const [name, setName] = useState('');
	const max = Math.max(1, ...balances.map(Math.abs));

	return (
		<div className="balances">
			<SettlePanel people={people} transfers={transfers} rawCount={rawCount} onMarkPaid={onMarkPaid} />

			<section className="card list">
				<h3>{t('balances')}</h3>
				<ul>
					{people.map((p, i) => {
						const b = balances[i] ?? 0;
						const w = `${(Math.abs(b) / max) * 50}%`;
						return (
							<li key={p.name}>
								<button className="item person" onClick={() => onEditPerson(i)} aria-label={`${t('editPerson')}: ${p.name}`}>
									<Avatar name={p.name} index={i} />
									<div className="item-main">
										<div className="item-title">
											{p.name}
											{(p.revolut || p.paypal) && <span className="pay-dot" title={t('payHandles')} />}
										</div>
										<div className="bar">
											<span className={`bar-fill ${b >= 0 ? 'pos' : 'neg'}`} style={b >= 0 ? {left: '50%', width: w} : {right: '50%', width: w}} />
										</div>
									</div>
									<div className="item-amt">
										<span className={`mono ${b > 0 ? 'accent' : b < 0 ? 'amber' : 'muted'}`}>
											{b === 0 ? t('even') : (b > 0 ? '+' : '−') + fmt(Math.abs(b))}
										</span>
										<span className="item-sub">{b > 0 ? t('gets') : b < 0 ? t('owes') : ''}</span>
									</div>
								</button>
							</li>
						);
					})}
				</ul>
				<form
					className="row"
					onSubmit={(e) => {
						e.preventDefault();
						if (name.trim()) onAddPerson(name.trim().slice(0, 24));
						setName('');
					}}
				>
					<input aria-label="Person name" placeholder={t('addSomeone')} value={name} onChange={(e) => setName(e.target.value)} />
					<button type="submit" disabled={!name.trim()}>
						{t('add')}
					</button>
				</form>
			</section>
		</div>
	);
}

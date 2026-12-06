import {useApp} from '../lib/app';
import {amountInBase, type Expense, type Money, type Payment} from '../lib/settle';
import type {Person} from '../lib/urlState';
import {Avatar} from './Avatar';

type Props = {
	people: Person[];
	expenses: Expense[];
	payments: Payment[];
	money: Money;
	onEdit: (id: string) => void;
	onUndoPayment: (id: string) => void;
};

export function Activity({people, expenses, payments, money, onEdit, onUndoPayment}: Props) {
	const {t, fmt} = useApp();

	const splitLabel = (e: Expense) => {
		const n = e.splitAmong.length;
		switch (e.split?.kind) {
			case 'shares':
				return t('splitShares', {n});
			case 'percent':
				return t('splitPct', {n});
			case 'exact':
				return t('splitExact', {n});
			default:
				return n === people.length ? t('splitAll') : t('splitN', {n});
		}
	};

	if (expenses.length === 0 && payments.length === 0) {
		return <p className="empty muted">{t('emptyActivity')}</p>;
	}

	return (
		<div className="activity">
			{payments.length > 0 && (
				<section className="card list">
					<h3>{t('paymentsTitle')}</h3>
					<ul>
						{[...payments].reverse().map((p) => (
							<li key={p.id} className="item">
								<Avatar name={people[p.from].name} index={p.from} />
								<div className="item-main">
									<div className="item-title">{t('paidPerson', {a: people[p.from].name, b: people[p.to].name})}</div>
									<div className="item-sub">{t('settled')}</div>
								</div>
								<span className="mono accent">{fmt(p.amount)}</span>
								<button className="x" aria-label={`Undo payment from ${people[p.from].name}`} onClick={() => onUndoPayment(p.id)}>
									×
								</button>
							</li>
						))}
					</ul>
				</section>
			)}
			{expenses.length > 0 && (
				<section className="card list">
					<h3>{t('expensesTitle')}</h3>
					<ul>
						{[...expenses].reverse().map((e) => {
							const foreign = e.currency && e.currency !== money.base;
							return (
								<li key={e.id}>
									<button className="item" onClick={() => onEdit(e.id)} aria-label={`Edit ${e.description}`}>
										<Avatar name={people[e.paidBy].name} index={e.paidBy} />
										<div className="item-main">
											<div className="item-title">{e.description}</div>
											<div className="item-sub">{t('paidSplit', {name: people[e.paidBy].name, split: splitLabel(e)})}</div>
										</div>
										<div className="item-amt">
											<span className="mono">{fmt(e.amount, e.currency ?? money.base)}</span>
											{foreign && <span className="mono item-sub">{t('inBase', {x: fmt(amountInBase(e, money))})}</span>}
										</div>
									</button>
								</li>
							);
						})}
					</ul>
				</section>
			)}
		</div>
	);
}

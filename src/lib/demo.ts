import type {Expense} from './settle';

/** A weekend-trip example: 4 people, 10 expenses, 10 raw IOUs that settle in 3 payments. */
export const DEMO_PEOPLE = ['Ana', 'Marko', 'Luka', 'Ivana'];
export const DEMO_NAME = {en: 'Hvar weekend', hr: 'Vikend na Hvaru'};

const ALL = [0, 1, 2, 3];

export const DEMO_EXPENSES: Omit<Expense, 'id'>[] = [
	{description: 'Apartment', amount: 32000, paidBy: 0, splitAmong: ALL},
	{description: 'Groceries', amount: 6480, paidBy: 1, splitAmong: ALL},
	{description: 'Fuel', amount: 5840, paidBy: 2, splitAmong: ALL},
	{description: 'Dinner', amount: 11260, paidBy: 0, splitAmong: ALL},
	{description: 'Ferry tickets', amount: 4600, paidBy: 1, splitAmong: ALL},
	{description: 'Coffee', amount: 960, paidBy: 3, splitAmong: [3, 0]},
	{description: 'Ice cream', amount: 1200, paidBy: 2, splitAmong: [2, 1, 3]},
	{description: 'Beach parking', amount: 1500, paidBy: 0, splitAmong: [0, 2]},
	{description: 'Drinks', amount: 3840, paidBy: 1, splitAmong: ALL},
	{description: 'Pizza', amount: 4150, paidBy: 2, splitAmong: ALL},
];

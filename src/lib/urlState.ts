import {isCurrencyCode} from './currency';
import {cleanHandle} from './payLinks';
import {validateSplit, type Expense, type Payment, type SplitSpec} from './settle';

/**
 * The whole group lives in the URL hash, so sharing a link shares the group.
 * No backend, no accounts. The JSON is packed into short arrays, compressed with
 * the browser's built-in deflate (CompressionStream), and base64url-encoded.
 * The hash never reaches a server, so the data stays between the people with the link.
 *
 * Versions: v1 (equal splits), v2 (+ uneven splits, payments) and v3
 * (+ group name, currencies, payment handles). Older links still open.
 */
export type Person = {name: string; revolut?: string; paypal?: string};
export type AppState = {
	name: string;
	base: string;
	rates: Record<string, number>;
	people: Person[];
	expenses: Expense[];
	payments: Payment[];
};

export const emptyState = (base = 'EUR'): AppState => ({name: '', base, rates: {}, people: [], expenses: [], payments: []});

type PackedSplit = ['s' | 'p' | 'x', number[]];
type PackedExpense = [string, number, number, number[], (PackedSplit | 0)?, string?];
type PackedPerson = string | [string, string, string];
type Packed = {
	v: 1 | 2 | 3;
	n?: string;
	c?: string;
	r?: Record<string, number>;
	p: PackedPerson[];
	e: PackedExpense[];
	y?: [number, number, number][];
};

const PREFIX = 's=';
const KIND_CODE = {shares: 's', percent: 'p', exact: 'x'} as const;
const CODE_KIND = {s: 'shares', p: 'percent', x: 'exact'} as const;

function pack(state: AppState): Packed {
	const out: Packed = {
		v: 3,
		p: state.people.map((p) => (p.revolut || p.paypal ? [p.name, p.revolut ?? '', p.paypal ?? ''] : p.name)),
		e: state.expenses.map((x): PackedExpense => {
			const row: PackedExpense = [x.description, x.amount, x.paidBy, x.splitAmong];
			const split: PackedSplit | 0 = x.split && x.split.kind !== 'equal' ? [KIND_CODE[x.split.kind], x.split.values] : 0;
			const foreign = x.currency && x.currency !== state.base ? x.currency : undefined;
			if (split || foreign) row.push(split);
			if (foreign) row.push(foreign);
			return row;
		}),
	};
	if (state.name) out.n = state.name;
	if (state.base !== 'EUR') out.c = state.base;
	if (Object.keys(state.rates).length) out.r = state.rates;
	if (state.payments.length) out.y = state.payments.map((p) => [p.from, p.to, p.amount]);
	return out;
}

function unpack(data: Packed): AppState {
	if (![1, 2, 3].includes(data?.v) || !Array.isArray(data.p) || !Array.isArray(data.e)) {
		throw new Error('Unsupported link format');
	}
	const fail = () => {
		throw new Error('Corrupted link');
	};
	const base = data.c ?? 'EUR';
	if (!isCurrencyCode(base)) fail();
	const rates: Record<string, number> = {};
	for (const [code, rate] of Object.entries(data.r ?? {})) {
		if (!isCurrencyCode(code) || !Number.isSafeInteger(rate) || rate <= 0) fail();
		rates[code] = rate;
	}
	const people: Person[] = data.p.map((p) => {
		if (typeof p === 'string') return {name: p.slice(0, 24)};
		if (!Array.isArray(p) || typeof p[0] !== 'string') fail();
		const person: Person = {name: p[0].slice(0, 24)};
		if (p[1]) person.revolut = cleanHandle(String(p[1]));
		if (p[2]) person.paypal = cleanHandle(String(p[2]));
		return person;
	});
	const n = people.length;
	const validIndex = (i: unknown) => Number.isInteger(i) && (i as number) >= 0 && (i as number) < n;
	const validAmount = (a: unknown) => Number.isSafeInteger(a) && (a as number) > 0;

	const expenses = data.e.map(([description, amount, paidBy, splitAmong, packedSplit, currency], idx): Expense => {
		if (
			typeof description !== 'string' ||
			!validAmount(amount) ||
			!validIndex(paidBy) ||
			!Array.isArray(splitAmong) ||
			splitAmong.length === 0 ||
			!splitAmong.every(validIndex) ||
			new Set(splitAmong).size !== splitAmong.length
		) {
			fail();
		}
		let split: SplitSpec | undefined;
		if (packedSplit) {
			const [code, values] = packedSplit;
			const kind = CODE_KIND[code as keyof typeof CODE_KIND];
			if (!kind || !Array.isArray(values)) fail();
			split = {kind, values} as SplitSpec;
			if (validateSplit(amount, splitAmong, split)) fail();
		}
		if (currency !== undefined && (!isCurrencyCode(currency) || !rates[currency])) fail();
		return {
			id: `e${idx}`,
			description: description.slice(0, 60),
			amount,
			paidBy,
			splitAmong,
			...(split ? {split} : {}),
			...(currency ? {currency} : {}),
		};
	});

	const payments = (data.y ?? []).map(([from, to, amount], idx): Payment => {
		if (!validIndex(from) || !validIndex(to) || from === to || !validAmount(amount)) fail();
		return {id: `p${idx}`, from, to, amount};
	});

	return {name: typeof data.n === 'string' ? data.n.slice(0, 40) : '', base, rates, people, expenses, payments};
}

const toBase64Url = (bytes: Uint8Array) => {
	let bin = '';
	for (const b of bytes) bin += String.fromCharCode(b);
	return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const fromBase64Url = (s: string) => {
	const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
	return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
};

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
	const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
	return new Uint8Array(await new Response(out).arrayBuffer());
}

export async function encodeState(state: AppState): Promise<string> {
	const json = new TextEncoder().encode(JSON.stringify(pack(state)));
	return PREFIX + toBase64Url(await pipe(json, new CompressionStream('deflate-raw')));
}

export async function decodeState(hash: string): Promise<AppState | null> {
	const raw = hash.replace(/^#/, '');
	if (!raw.startsWith(PREFIX)) return null;
	const bytes = await pipe(fromBase64Url(raw.slice(PREFIX.length)), new DecompressionStream('deflate-raw'));
	return unpack(JSON.parse(new TextDecoder().decode(bytes)));
}

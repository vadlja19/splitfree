import {validateSplit, type Expense, type Payment, type SplitSpec} from './settle';

/**
 * The whole app state lives in the URL hash, so sharing a link shares the group.
 * No backend, no accounts. The JSON is packed into short arrays, compressed with
 * the browser's built-in deflate (CompressionStream), and base64url-encoded.
 * The hash never reaches a server, so the data stays between the people with the link.
 *
 * Format versions: v1 (equal splits only) links still open; new links are v2.
 */
export type AppState = {people: string[]; expenses: Expense[]; payments: Payment[]};

type PackedSplit = ['s' | 'p' | 'x', number[]];
type PackedExpense = [string, number, number, number[]] | [string, number, number, number[], PackedSplit];
type Packed = {v: 1 | 2; p: string[]; e: PackedExpense[]; y?: [number, number, number][]};

const PREFIX = 's=';
const KIND_CODE = {shares: 's', percent: 'p', exact: 'x'} as const;
const CODE_KIND = {s: 'shares', p: 'percent', x: 'exact'} as const;

function pack(state: AppState): Packed {
	return {
		v: 2,
		p: state.people,
		e: state.expenses.map((x): PackedExpense => {
			const base: [string, number, number, number[]] = [x.description, x.amount, x.paidBy, x.splitAmong];
			if (!x.split || x.split.kind === 'equal') return base;
			return [...base, [KIND_CODE[x.split.kind], x.split.values]];
		}),
		...(state.payments.length ? {y: state.payments.map((p) => [p.from, p.to, p.amount] as [number, number, number])} : {}),
	};
}

function unpack(data: Packed): AppState {
	if ((data?.v !== 1 && data?.v !== 2) || !Array.isArray(data.p) || !Array.isArray(data.e)) {
		throw new Error('Unsupported link format');
	}
	const n = data.p.length;
	const validIndex = (i: unknown) => Number.isInteger(i) && (i as number) >= 0 && (i as number) < n;
	const validAmount = (a: unknown) => Number.isSafeInteger(a) && (a as number) > 0;

	const expenses = data.e.map(([description, amount, paidBy, splitAmong, packedSplit], idx): Expense => {
		if (
			typeof description !== 'string' ||
			!validAmount(amount) ||
			!validIndex(paidBy) ||
			!Array.isArray(splitAmong) ||
			splitAmong.length === 0 ||
			!splitAmong.every(validIndex) ||
			new Set(splitAmong).size !== splitAmong.length
		) {
			throw new Error('Corrupted link');
		}
		let split: SplitSpec | undefined;
		if (packedSplit !== undefined) {
			const [code, values] = packedSplit;
			const kind = CODE_KIND[code as keyof typeof CODE_KIND];
			if (!kind || !Array.isArray(values)) throw new Error('Corrupted link');
			split = {kind, values} as SplitSpec;
			if (validateSplit(amount, splitAmong, split)) throw new Error('Corrupted link');
		}
		return {id: `e${idx}`, description, amount, paidBy, splitAmong, ...(split ? {split} : {})};
	});

	const payments = (data.y ?? []).map(([from, to, amount], idx): Payment => {
		if (!validIndex(from) || !validIndex(to) || from === to || !validAmount(amount)) throw new Error('Corrupted link');
		return {id: `p${idx}`, from, to, amount};
	});

	return {people: data.p.map(String), expenses, payments};
}

const toBase64Url = (bytes: Uint8Array) =>
	btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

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

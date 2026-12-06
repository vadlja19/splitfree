import type {Expense} from './settle';

/**
 * The whole app state lives in the URL hash, so sharing a link shares the group.
 * No backend, no accounts. The JSON is packed into short arrays, compressed with
 * the browser's built-in deflate (CompressionStream), and base64url-encoded.
 * The hash never reaches a server, so the data stays between the people with the link.
 */
export type AppState = {people: string[]; expenses: Expense[]};

type Packed = {v: 1; p: string[]; e: [string, number, number, number[]][]};

const PREFIX = 's=';

function pack(state: AppState): Packed {
	return {v: 1, p: state.people, e: state.expenses.map((x) => [x.description, x.amount, x.paidBy, x.splitAmong])};
}

function unpack(data: Packed): AppState {
	if (data?.v !== 1 || !Array.isArray(data.p) || !Array.isArray(data.e)) throw new Error('Unsupported link format');
	const n = data.p.length;
	const validIndex = (i: unknown) => Number.isInteger(i) && (i as number) >= 0 && (i as number) < n;
	const expenses = data.e.map(([description, amount, paidBy, splitAmong], idx) => {
		if (
			typeof description !== 'string' ||
			!Number.isSafeInteger(amount) ||
			amount <= 0 ||
			!validIndex(paidBy) ||
			!Array.isArray(splitAmong) ||
			splitAmong.length === 0 ||
			!splitAmong.every(validIndex)
		) {
			throw new Error('Corrupted link');
		}
		return {id: `e${idx}`, description, amount, paidBy, splitAmong};
	});
	return {people: data.p.map(String), expenses};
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

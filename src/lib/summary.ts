import type {Transfer} from './settle';

/** Plain-text settle-up summary, ready to paste into WhatsApp or a group chat. */
export function settleSummary(
	people: string[],
	transfers: Transfer[],
	url: string,
	format: (minor: number) => string,
	text = {title: '💸 Settle up (SplitFree)', even: 'Everyone is even. 🎉', details: 'Details'},
): string {
	const lines = transfers.length === 0 ? [text.even] : transfers.map((t) => `${people[t.from]} → ${people[t.to]}: ${format(t.amount)}`);
	return [text.title, ...lines, '', `${text.details}: ${url}`].join('\n');
}

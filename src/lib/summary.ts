import {formatCents} from './money';
import type {Transfer} from './settle';

/** Plain-text settle-up summary, ready to paste into WhatsApp or a group chat. */
export function settleSummary(people: string[], transfers: Transfer[], url: string): string {
	const lines =
		transfers.length === 0
			? ['Everyone is even. 🎉']
			: transfers.map((t) => `${people[t.from]} → ${people[t.to]}: ${formatCents(t.amount)}`);
	return ['💸 Settle up (SplitFree)', ...lines, '', `Details: ${url}`].join('\n');
}

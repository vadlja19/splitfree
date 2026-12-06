/**
 * Recently used groups, kept on this device only (localStorage), so a reset is
 * never a dead end: the old group can be reopened from Settings. The group data
 * itself lives in the link, so each entry is just a label plus that link's hash.
 */
export type RecentGroup = {hash: string; name: string; people: number; expenses: number; savedAt: number};

const KEY = 'splitfree.recent.v1';
export const MAX_RECENT = 8;

export function loadRecent(): RecentGroup[] {
	try {
		const list = JSON.parse(localStorage.getItem(KEY) ?? '[]') as RecentGroup[];
		return Array.isArray(list) ? list.filter((g) => typeof g?.hash === 'string' && g.hash.startsWith('s=')) : [];
	} catch {
		return [];
	}
}

/** Adds a group to the top of the list (replacing an older copy of the same link), newest first. */
export function addRecent(list: RecentGroup[], entry: RecentGroup): RecentGroup[] {
	return [entry, ...list.filter((g) => g.hash !== entry.hash)].slice(0, MAX_RECENT);
}

export function saveRecent(list: RecentGroup[]) {
	try {
		localStorage.setItem(KEY, JSON.stringify(list));
	} catch {
		// Storage unavailable: the undo button still works for this session.
	}
}

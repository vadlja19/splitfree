import {describe, expect, it} from 'vitest';
import {addRecent, MAX_RECENT, type RecentGroup} from './recent';

const g = (hash: string, savedAt = 0): RecentGroup => ({hash, name: hash, people: 2, expenses: 1, savedAt});

describe('recent groups', () => {
	it('puts the newest first and replaces an older copy of the same link', () => {
		const list = addRecent(addRecent([g('s=a', 1), g('s=b', 2)], g('s=c', 3)), g('s=a', 4));
		expect(list.map((x) => x.hash)).toEqual(['s=a', 's=c', 's=b']);
		expect(list[0].savedAt).toBe(4);
	});

	it(`keeps at most ${MAX_RECENT}`, () => {
		let list: RecentGroup[] = [];
		for (let i = 0; i < 20; i++) list = addRecent(list, g(`s=${i}`, i));
		expect(list).toHaveLength(MAX_RECENT);
		expect(list[0].hash).toBe('s=19');
	});
});

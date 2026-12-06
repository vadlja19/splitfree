import {describe, expect, it} from 'vitest';
import {isNewer} from './update';

describe('update check', () => {
	it('flags a different published version', () => {
		expect(isNewer('b2c3d4e', 'a1b2c3d')).toBe(true);
	});
	it('ignores the same version, missing data and dev builds', () => {
		expect(isNewer('a1b2c3d', 'a1b2c3d')).toBe(false);
		expect(isNewer(undefined, 'a1b2c3d')).toBe(false);
		expect(isNewer('b2c3d4e', 'dev')).toBe(false);
	});
});

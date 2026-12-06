/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import {execSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {defineConfig, type Plugin} from 'vite';

/**
 * Every build gets a version id: the Git commit on Vercel (or locally), else the
 * build time. It is compiled into the app and published as /version.json with
 * the release notes, so running copies can tell a newer version is live.
 */
function buildVersion(): string {
	if (process.env.VERCEL_GIT_COMMIT_SHA) return process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 7);
	try {
		const sha = execSync('git rev-parse --short HEAD', {stdio: ['ignore', 'pipe', 'ignore']}).toString().trim();
		const dirty = execSync('git status --porcelain', {stdio: ['ignore', 'pipe', 'ignore']}).toString().trim();
		return dirty ? `${sha}-${Date.now().toString(36)}` : sha;
	} catch {
		return Date.now().toString(36);
	}
}

const VERSION = process.env.APP_VERSION_OVERRIDE || buildVersion();

function versionFile(): Plugin {
	return {
		name: 'splitfree-version-file',
		apply: 'build',
		generateBundle() {
			const notes = JSON.parse(readFileSync('release-notes.json', 'utf8')) as Record<string, string>;
			this.emitFile({type: 'asset', fileName: 'version.json', source: JSON.stringify({version: VERSION, notes})});
		},
	};
}

export default defineConfig({
	plugins: [react(), versionFile()],
	define: {__APP_VERSION__: JSON.stringify(VERSION)},
	test: {exclude: ['e2e/**', 'node_modules/**']},
});

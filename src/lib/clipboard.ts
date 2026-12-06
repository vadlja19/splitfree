/** Copies text, falling back to a prompt when the clipboard is blocked (insecure context, permissions). */
export async function copyText(text: string): Promise<void> {
	try {
		await navigator.clipboard.writeText(text);
	} catch {
		window.prompt('Copy this', text);
	}
}

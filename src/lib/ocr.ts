import {parseReceipt, type ReceiptGuess} from './receipt';

/**
 * Reads a receipt photo entirely in the browser with Tesseract.js (WebAssembly).
 * The engine and English model are self-hosted under /ocr, loaded only when the
 * user scans for the first time, then cached by the service worker.
 */
export async function scanReceipt(image: File | Blob, onProgress?: (pct: number) => void): Promise<ReceiptGuess & {text: string}> {
	const {createWorker} = await import('tesseract.js');
	const worker = await createWorker('eng', 1, {
		workerPath: '/ocr/worker.min.js',
		corePath: '/ocr',
		langPath: '/ocr',
		logger: (m: {status: string; progress: number}) => {
			if (m.status === 'recognizing text') onProgress?.(Math.round(m.progress * 100));
		},
	});
	try {
		const {data} = await worker.recognize(image);
		return {...parseReceipt(data.text), text: data.text};
	} finally {
		await worker.terminate();
	}
}

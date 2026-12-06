// Copies the OCR engine and English model into public/ocr so receipt scanning is
// self-hosted (works offline after first use, no third-party CDN, photos never leave the device).
import {cpSync, mkdirSync, existsSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {createRequire} from 'node:module';

const require = createRequire(import.meta.url);
const out = join(process.cwd(), 'public', 'ocr');
mkdirSync(out, {recursive: true});

const tesseractDist = join(dirname(require.resolve('tesseract.js/package.json')), 'dist');
const core = dirname(require.resolve('tesseract.js-core/package.json'));
const eng = dirname(require.resolve('@tesseract.js-data/eng/package.json'));

cpSync(join(tesseractDist, 'worker.min.js'), join(out, 'worker.min.js'));
// LSTM-only builds: Tesseract picks the fastest one the device supports.
for (const f of ['tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js']) {
	cpSync(join(core, f), join(out, f));
}
cpSync(join(eng, '4.0.0_best_int', 'eng.traineddata.gz'), join(out, 'eng.traineddata.gz'));
if (!existsSync(join(out, 'eng.traineddata.gz'))) throw new Error('OCR model copy failed');
console.log('OCR assets copied to public/ocr');

// Copia el motor OCR (tesseract.js) y el idioma español a /public/ocr para no depender de CDNs externos.
import { cpSync, mkdirSync, existsSync, readdirSync } from "fs";
const out = "public/ocr";
mkdirSync(`${out}/core`, { recursive: true });
mkdirSync(`${out}/lang`, { recursive: true });
cpSync("node_modules/tesseract.js/dist/worker.min.js", `${out}/worker.min.js`);
for (const f of readdirSync("node_modules/tesseract.js-core")) if (/^tesseract-core.*\.(js|wasm)$/.test(f)) cpSync(`node_modules/tesseract.js-core/${f}`, `${out}/core/${f}`);
const lang = "node_modules/@tesseract.js-data/spa/4.0.0_best_int/spa.traineddata.gz";
if (existsSync(lang)) cpSync(lang, `${out}/lang/spa.traineddata.gz`);
console.log("✔ Recursos OCR copiados a public/ocr");

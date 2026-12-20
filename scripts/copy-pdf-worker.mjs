import { copyFileSync, cpSync, mkdirSync } from 'node:fs';
// Ship pdf.js's worker, fonts and character maps from our own site so PDFs render offline.
mkdirSync('public', { recursive: true });
try {
  copyFileSync('node_modules/pdfjs-dist/build/pdf.worker.min.mjs', 'public/pdf.worker.min.mjs');
  cpSync('node_modules/pdfjs-dist/standard_fonts', 'public/pdfjs/standard_fonts', { recursive: true });
  cpSync('node_modules/pdfjs-dist/cmaps', 'public/pdfjs/cmaps', { recursive: true });
} catch (e) {
  console.warn('pdf.js assets not copied yet:', e.message);
}

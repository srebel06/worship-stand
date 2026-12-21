import { build } from 'esbuild';
import { copyFileSync, mkdirSync, readFileSync } from 'fs';
import path from 'path';
mkdirSync('demo/out', { recursive: true });
const fixPaths = {
  name: 'demo-paths',
  setup(b) {
    b.onResolve({ filter: /^@\// }, (a) => { const base = path.resolve(a.path.replace(/^@\//, '')); for (const ext of ['', '.js', '.jsx']) { try { readFileSync(base + ext); return { path: base + ext }; } catch {} } return { path: base }; });
    b.onLoad({ filter: /(PdfChart\.jsx|pdfToChart\.js)$/ }, (a) => ({
      contents: readFileSync(a.path, 'utf8').replaceAll("'/pdf.worker.min.mjs'", "new URL('pdf.worker.min.mjs', location.href).href").replaceAll("'/pdfjs/standard_fonts/'", "undefined").replaceAll("'/pdfjs/cmaps/'", "undefined").replaceAll("'/words.txt'", "new URL('words.txt', location.href).href"),
      loader: a.path.endsWith('x') ? 'jsx' : 'js',
    }));
  },
};
await build({
  entryPoints: ['demo/main.jsx'], bundle: true, format: 'esm', outfile: 'demo/out/app.js', jsx: 'automatic', minify: true,
  plugins: [fixPaths], define: { 'process.env.NODE_ENV': '"production"' }, target: 'es2022', logLevel: 'warning',
});
copyFileSync('node_modules/pdfjs-dist/build/pdf.worker.min.mjs', 'demo/out/pdf.worker.min.mjs');

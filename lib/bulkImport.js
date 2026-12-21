// Bulk import: split one big PDF (or many files) into songs and convert each one.
import { leadSheetToChart, textItemsToChart, loadWordList } from './pdfToChart.js';
import { readDirectives, chordsOverLyricsToInline } from './music.js';
import { suggestTags } from './tags.js';

// Same clean-up used for the first big import: drop "(Capo 3)", doubled "(x) (x)", keep medley slashes.
export function cleanTitle(fileTitle, headerTitle) {
  let t = fileTitle;
  if (headerTitle && headerTitle.includes('/')) t = headerTitle.replace(/\s*\/\s*/g, ' / ');
  t = t.replace(/\s*\(capo \d+\)\s*$/i, '').replace(/\s+capo \d+\s*$/i, '').replace(/(\([^)]*\))\s*\1/g, '$1');
  return t.replace(/\s{2,}/g, ' ').trim();
}
export const normTitle = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]/g, '');

const SECTION = /^(intro|verse|chorus|pre-?chorus|bridge|interlude|instrumental|outro|tag|ending|turnaround|vamp|refrain|coda)\b/i;

async function loadPdf(buf) {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
  return pdfjs.getDocument({ data: new Uint8Array(buf), standardFontDataUrl: '/pdfjs/standard_fonts/', cMapUrl: '/pdfjs/cmaps/', cMapPacked: true }).promise;
}

// Read every page's text, then decide where each new song starts.
export async function splitPdf(file, onProgress = () => {}) {
  const buf = await file.arrayBuffer();
  const doc = await loadPdf(buf.slice(0));
  const pages = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    pages.push({ tc, height: vp.height });
    onProgress(`Reading page ${p} of ${doc.numPages}`);
  }
  const sizes = [];
  pages.forEach((pg) => pg.tc.items.forEach((it) => { if (it.str.trim()) sizes.push(Math.hypot(it.transform[2], it.transform[3])); }));
  sizes.sort((a, b) => a - b);
  const body = sizes[Math.floor(sizes.length / 2)] || 10;

  // A page starts a new song when, near its top, there's a line clearly bigger than the body text
  // that isn't a section label, and the page isn't marked as a continuation ("Page 2", "cont.").
  const titleOf = (pg) => {
    const top = pg.tc.items.filter((it) => it.str.trim() && it.transform[5] > pg.height * 0.72);
    const big = top.filter((it) => Math.hypot(it.transform[2], it.transform[3]) >= body * 1.3 && /[A-Za-z]{2,}/.test(it.str) && !SECTION.test(it.str.trim()));
    if (!big.length) return null;
    if (top.some((it) => /\b(page\s*[2-9]|cont(inued|\.)|\(2\/|\b2 of \d)/i.test(it.str))) return null;
    const t = big.reduce((a, b) => (Math.hypot(b.transform[2], b.transform[3]) > Math.hypot(a.transform[2], a.transform[3]) ? b : a));
    return t.str.trim();
  };
  const groups = [];
  pages.forEach((pg, i) => {
    const t = titleOf(pg);
    if (t || !groups.length) groups.push({ title: t, pages: [i] });
    else groups[groups.length - 1].pages.push(i);
  });
  // Same title on back-to-back pages = one song running onto a second page.
  const merged = [];
  for (const g of groups) {
    const prev = merged[merged.length - 1];
    if (prev && g.title && prev.title && g.title.toLowerCase() === prev.title.toLowerCase()) prev.pages.push(...g.pages);
    else merged.push(g);
  }

  const dict = await loadWordList();
  const songs = merged.map((g, n) => {
    const tcs = g.pages.map((i) => pages[i].tc);
    const textCount = tcs.reduce((a, tc) => a + tc.items.filter((it) => it.str.trim()).length, 0);
    const base = { id: `${file.name}#${n}`, source: file.name, pages: g.pages, include: true };
    if (!textCount) return { ...base, title: merged.length === 1 ? cleanTitle(file.name.replace(/\.pdf$/i, '')) : g.title || `${file.name.replace(/\.pdf$/i, '')} p${g.pages[0] + 1}`, kind: 'pdf', status: 'scanned', key: 'C', tags: [] };
    const r = leadSheetToChart(tcs, { fileName: file.name, dict }) || textItemsToChart(tcs, { fileName: file.name, dict });
    // One song per file: the file name is the team's own label for it.
    const title = merged.length === 1 ? cleanTitle(file.name.replace(/\.pdf$/i, ''), r.meta.title) : cleanTitle(r.meta.title || g.title || `Song ${n + 1}`, r.meta.title);
    const chords = (r.body.match(/\[[A-G]/g) || []).length;
    const issues = [];
    if (chords < 4) issues.push('few or no chords found');
    if (!r.meta.title && !g.title) issues.push('no title found');
    const notes = r.meta.keyGuessed || !r.meta.key ? ['key from first chord'] : [];
    return {
      ...base,
      title,
      artist: (r.meta.artist || '').split(' · ')[0].replace(/\s*\d+\s*\/\s*\d+\s*$/, '').trim(), key: r.meta.key || 'C', capo: r.meta.capo || 0,
      tags: suggestTags({ title, body: r.body }), ccli_number: r.meta.ccli_number || '', copyright: r.meta.copyright || '',
      body: chords < 4 ? '' : r.body, kind: chords < 4 ? 'pdf' : 'chart', chords, leadSheet: !!r.leadSheet,
      status: chords < 4 ? 'pdf' : issues.length ? 'check' : 'ok', issues, notes,
    };
  });
  return { songs, buffer: buf };
}

// Cut the pages for one song out of the big PDF so its original stays attached.
export async function slicePdf(buffer, pageIdx) {
  const { PDFDocument } = await import('pdf-lib');
  const src = await PDFDocument.load(buffer, { ignoreEncryption: true });
  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, pageIdx);
  copied.forEach((p) => out.addPage(p));
  return new Blob([await out.save()], { type: 'application/pdf' });
}

// ChordPro (.cho/.chordpro/.pro) or plain-text charts.
export async function readTextChart(file) {
  const text = await file.text();
  const meta = readDirectives(text);
  const body = /\[[A-G][^\]]*\]/.test(text) ? text : chordsOverLyricsToInline(text);
  const chords = (body.match(/\[[A-G]/g) || []).length;
  return {
    id: file.name, source: file.name, include: true, kind: 'chart', body,
    title: meta.title || file.name.replace(/\.[^.]+$/, ''), artist: meta.artist || '', key: meta.key || (/\[([A-G][#b]?m?)/.exec(body) || [])[1] || 'C',
    ccli_number: meta.ccli_number || '', copyright: meta.copyright || '', bpm: meta.bpm || '', time_sig: meta.time_sig || '',
    tags: suggestTags({ title: meta.title || file.name, body }), capo: 0,
    chords, status: chords ? 'ok' : 'check', issues: chords ? [] : ['no chords found'], notes: meta.key ? [] : ['key from first chord'],
  };
}

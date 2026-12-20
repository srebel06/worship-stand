// Turn the text of a chord-chart or lead-sheet PDF into a typed chart ([C]inline format).
// Works on PDFs that contain real text. Chords are lined up over the lyric syllable they sit above;
// on lead sheets, split syllables ("cru - ci - fied") are joined back into words and the staff is dropped.

import { isChord } from './music.js';

const BAR = /^(\||\|\||I|II|III|IIII|\/|\/\/|-|–|%|:\||\|:|x\d+|\(x\d+\)|\d+x|\(\d+x\))$/;
const LABEL = /^(intro|verse|chorus|pre-?chorus|bridge|interlude|instrumental|outro|tag|ending|turnaround|vamp|refrain|coda)\s*\d*:?$/i;
const SECTION_ROW = /^(intro|verse|chorus|pre-?chorus|bridge|interlude|instrumental|outro|tag|ending|turnaround|vamp|refrain|coda)(\s+\d+[a-z]?)?\s*:?$/i;
// Helvetica/Arial character widths (1/1000 em) for ASCII 32-126, used to place characters inside a text run.
const HW = '278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584'.split(',').map(Number);
const cw = (ch) => { const c = ch.charCodeAt(0); return c >= 32 && c <= 126 ? HW[c - 32] : 556; };

const isMusicGlyph = (s) => /[\uE000-\uF8FF\u{1D100}-\u{1D1FF}]/u.test(s) || /^[\u2669-\u266F]+$/.test(s);
const isFooter = (s) => /ccli|©|copyright|all rights reserved|used by permission|www\.|https?:/i.test(s);

// pages: [{ items: pdf.js text items }]  →  { body, meta }
export function textItemsToChart(pages, { fileName = '' } = {}) {
  const rows = [];
  pages.forEach((pg, pi) => {
    const toks = [];
    for (const it of pg.items) {
      if (!it.str || !it.str.trim()) continue;
      const [a, b, c, d, e, f] = it.transform;
      const size = Math.hypot(c, d) || Math.hypot(a, b) || 10;
      // x of every character in the run, spread by typical letter widths and scaled to the run's real width
      const cum = [0];
      for (const ch of it.str) cum.push(cum[cum.length - 1] + cw(ch));
      const total = cum[cum.length - 1] || 1;
      const scale = it.width ? it.width / total : size / 1000;
      const re = /\S+/g;
      let m;
      while ((m = re.exec(it.str))) {
        if (isMusicGlyph(m[0])) continue;
        const cx = [];
        for (let k = 0; k <= m[0].length; k++) cx.push(e + cum[m.index + k] * scale);
        toks.push({ t: m[0], x: cx[0], w: cx[cx.length - 1] - cx[0], per: (cx[cx.length - 1] - cx[0]) / m[0].length, cx, y: f, size });
      }
    }
    toks.sort((p, q) => q.y - p.y || p.x - q.x);
    for (const tk of toks) {
      const r = rows.find((row) => row.page === pi && Math.abs(row.y - tk.y) <= Math.max(2, tk.size * 0.25));
      if (r) r.toks.push(tk); else rows.push({ page: pi, y: tk.y, size: tk.size, toks: [tk] });
    }
  });
  rows.sort((p, q) => p.page - q.page || q.y - p.y);
  for (const r of rows) { r.toks.sort((p, q) => p.x - q.x); r.text = r.toks.map((t) => t.t).join(' '); r.size = Math.max(...r.toks.map((t) => t.size)); }

  const kind = (r) => {
    const real = r.toks.filter((t) => !BAR.test(t.t) && !LABEL.test(t.t) && !/^\(?(build|repeat|soft|loud|all|band|keys|tacet)\)?$/i.test(t.t));
    const chords = real.filter((t) => isChord(t.t));
    if (SECTION_ROW.test(r.text.trim())) return 'section';
    if (chords.length && chords.length / real.length >= 0.6) return 'chord';
    return 'text';
  };
  rows.forEach((r) => { r.kind = kind(r); });

  // Meta: title is the biggest text near the top of page 1.
  const meta = {};
  const firstChord = rows.findIndex((r) => r.kind !== 'text');
  const head = rows.slice(0, firstChord < 0 ? 3 : Math.min(firstChord, 6)).filter((r) => r.page === 0 && r.kind === 'text');
  if (head.length) {
    const big = head.reduce((p, q) => (q.size > p.size ? q : p));
    meta.title = big.text;
    const rest = head.filter((r) => r !== big && !/^key\b/i.test(r.text) && !isFooter(r.text));
    if (rest[0]) meta.artist = rest.map((r) => r.text).join(' · ').slice(0, 160);
  }
  const all = rows.map((r) => r.text).join('\n');
  const ccli = /CCLI\s*(?:Song)?\s*(?:#|No\.?|Number)?\s*:?\s*(\d{4,8})/i.exec(all);
  if (ccli) meta.ccli_number = ccli[1];
  const copy = /(?:©|copyright\b)\s*(.+)/i.exec(all);
  if (copy) meta.copyright = copy[1].replace(/CCLI.*$/i, '').trim().slice(0, 200);
  const keyM = /\bkey\s*(?:of|:|-|=)?\s*([A-G][#b♯♭]?m?)\b/i.exec(all) || /[([]\s*([A-G][#b]?m?)\s*[)\]]/.exec(fileName) || /[_\s-]([A-G][#b]?m?)[_\s-]*Chord/i.exec(fileName);
  if (keyM) meta.key = keyM[1].replace('♯', '#').replace('♭', 'b');

  // Small print after the last chord line (credits, website, license) isn't part of the song.
  const textSizes = rows.filter((r) => r.kind === 'text').map((r) => r.size).sort((p, q) => p - q);
  const median = textSizes[Math.floor(textSizes.length / 2)] || 10;
  let lastChord = -1;
  rows.forEach((r, k) => { if (r.kind === 'chord') lastChord = k; });
  const out = [];
  const used = new Set(head);
  rows.forEach((r, k) => { if (k > lastChord && r.kind === 'text' && r.size < median * 0.9) used.add(r); });
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (used.has(r) || isFooter(r.text)) continue;
    if (r.kind === 'section') { if (out.length && out[out.length - 1] !== '') out.push(''); out.push(titleCase(r.text.replace(/:$/, '')) + ':'); continue; }
    if (r.kind === 'chord') {
      // Pair with the next text row below it on the same page (the lyric line), if there is one.
      const next = rows[i + 1];
      const instrumental = r.toks.some((t) => LABEL.test(t.t));
      const gapOk = !instrumental && next && next.page === r.page && next.kind === 'text' && !isFooter(next.text) && r.y - next.y < Math.max(r.size, next.size) * 7;
      const label = r.toks.find((t) => LABEL.test(t.t));
      if (label) { if (out.length && out[out.length - 1] !== '') out.push(''); out.push(titleCase(label.t.replace(/:$/, '')) + ':'); }
      const chordToks = r.toks.filter((t) => t !== label);
      if (gapOk) {
        out.push(mergeLine(chordToks, next.toks));
        i++;
        // Lead sheets stack verses 2, 3… under the same staff: give each the same chords.
        while (rows[i + 1] && rows[i + 1].page === r.page && rows[i + 1].kind === 'text' && !isFooter(rows[i + 1].text)
          && rows[i].y - rows[i + 1].y < rows[i].size * 1.9 && Math.abs(rows[i + 1].toks[0].x - next.toks[0].x) < next.size * 3) {
          out.push(mergeLine(chordToks, rows[i + 1].toks));
          i++;
        }
      }
      else out.push(chordToks.map((t) => (isChord(t.t) ? `[${clean(t.t)}]` : t.t === 'I' ? '|' : t.t)).join(' '));
      continue;
    }
    out.push(joinSyllables(r.toks).text);
  }
  if (!meta.key) { const m = /\[([A-G][#b]?m?)/.exec(out.join('\n')); if (m) { meta.key = m[1]; meta.keyGuessed = true; } }
  return { body: out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n', meta };
}

const clean = (c) => c.replace('♯', '#').replace('♭', 'b');
const titleCase = (s) => s.toLowerCase().replace(/(^|\s)\S/g, (m) => m.toUpperCase());

// Join lyric tokens into a line, gluing hyphenated syllables, and remember each character's x.
function joinSyllables(toks) {
  let text = '';
  const xs = [];
  const starts = new Set(); // where words and sung syllables begin
  let glue = false;
  for (const t of toks) {
    if (/^[-–_]+$/.test(t.t)) { glue = true; continue; }
    let word = t.t;
    let trailing = false;
    if (/[-–]$/.test(word) && word.length > 1) { word = word.slice(0, -1); trailing = true; }
    word = word.replace(/_+$/, '');
    if (!word) continue;
    if (text && !glue) { text += ' '; xs.push(t.x - 1); }
    starts.add(text.length);
    for (let k = 0; k < word.length; k++) { text += word[k]; xs.push(t.cx ? t.cx[k] : t.x + t.per * k); }
    glue = trailing;
  }
  return { text, xs, starts };
}

function mergeLine(chordToks, lyricToks) {
  const { text, xs, starts } = joinSyllables(lyricToks);
  let s = text;
  const inserts = [];
  const taken = new Set();
  const lyricEnd = (xs[xs.length - 1] ?? -1e9) + 12;
  const tail = []; // chords and bar marks after the lyric ends ("| C | C |")
  for (const c of chordToks) {
    if (c.x > lyricEnd) { tail.push(isChord(c.t) ? `[${clean(c.t)}]` : c.t === 'I' ? '|' : c.t); continue; }
    if (!isChord(c.t)) continue;
    const name = `[${clean(c.t)}]`;
    // the character the chord's left edge sits over
    let idx = -1;
    for (let k = 0; k < xs.length; k++) if (xs[k] <= c.x + 1) idx = k;
    if (idx < 0) idx = 0;
    idx = snap(s, idx, starts, taken);
    taken.add(idx);
    inserts.push([idx, name, c.x]);
  }
  // Chords past the end of the lyric go after it, spaced out.
  inserts.sort((p, q) => q[0] - p[0] || q[2] - p[2]);
  for (const [idx, name] of inserts) {
    if (idx >= s.length) s = s + (s.endsWith(' ') ? '' : ' ') + name;
    else s = s.slice(0, idx) + name + s.slice(idx);
  }
  return tail.length ? s + ' ' + tail.join(' ') : s;
}

// Move a chord to the start of its syllable or short word so lyrics stay readable.
function snap(s, idx, starts, taken) {
  if (s[idx] === ' ') idx++;
  let w = idx;
  while (w > 0 && s[w - 1] !== ' ') w--;
  let e = idx;
  while (e < s.length && s[e] !== ' ') e++;
  // a chord over the last letter or two of a word belongs to the next word
  if ((e - idx <= 1 || (e - idx <= 2 && e - w >= 8)) && e - w > 3 && e < s.length && s[e] === ' ' && idx > w) return e + 1;
  const sylStarts = [...starts].filter((p) => p >= w && p <= idx);
  let best = sylStarts.length ? Math.max(...sylStarts) : w;
  // in a long single-syllable-marked word, keep a chord that clearly sits on a later syllable
  if (best === w && e - w > 6 && idx - w > (e - w) * 0.45) best = idx;
  if (taken.has(best)) best = idx;
  return best;
}

// Browser helper: read a PDF File/ArrayBuffer with pdf.js and convert it.
export async function pdfToChart(data, fileName) {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
  const doc = await pdfjs.getDocument({ data: new Uint8Array(data), standardFontDataUrl: '/pdfjs/standard_fonts/', cMapUrl: '/pdfjs/cmaps/', cMapPacked: true }).promise;
  const pages = [];
  for (let p = 1; p <= doc.numPages; p++) pages.push(await (await doc.getPage(p)).getTextContent());
  const count = pages.reduce((n, pg) => n + pg.items.length, 0);
  if (!count) return { scanned: true };
  return textItemsToChart(pages, { fileName });
}

// Turn the text of a chord-chart or lead-sheet PDF into a typed chart ([C]inline format).
// Works on PDFs that contain real text. Chords are lined up over the lyric syllable they sit above;
// on lead sheets, split syllables ("cru - ci - fied") are joined back into words and the staff is dropped.

import { isChord, inferKey, keyFit, transposeKey } from './music.js';

const BAR = /^(\||\|\||I|II|III|IIII|\/|\/\/|-|–|%|:\||\|:|x\d+|\(x\d+\)|\d+x|\(\d+x\))$/;
const LABEL = /^(intro|verse|chorus|pre-?chorus|bridge|interlude|instrumental|outro|tag|ending|turnaround|vamp|refrain|coda)\s*\d*:?$/i;
const SECTION_ROW = /^(intro|verse|chorus|pre-?chorus|bridge|interlude|instrumental|outro|tag|ending|turnaround|vamp|refrain|coda)(\s+\d+[a-z]?)?\s*:?$/i;
// Helvetica/Arial character widths (1/1000 em) for ASCII 32-126, used to place characters inside a text run.
const HW = '278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584'.split(',').map(Number);
const cw = (ch) => { const c = ch.charCodeAt(0); return c >= 32 && c <= 126 ? HW[c - 32] : 556; };

const isMusicGlyph = (s) => /[\uE000-\uF8FF\u{1D100}-\u{1D1FF}]/u.test(s) || /^[\u2669-\u266F]+$/.test(s);
const isFooter = (s) => /ccli|©|copyright|all rights reserved|used by permission|www\.|https?:/i.test(s);

// pages: [{ items: pdf.js text items }]  →  { body, meta }
export function textItemsToChart(pages, { fileName = '', dict = null } = {}) {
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
    const tk = /^(.*?\S)\s+([A-G][#b]?m?)(?:\s+\(?capo\s*(\d+)\)?)?$/i.exec(big.text);
    if (tk && tk[1].length > 2) { meta.title = tk[1]; meta.key = tk[2]; meta.keyFromHeader = true; if (tk[3]) meta.capo = +tk[3]; }
    const rest = head.filter((r) => r !== big && !/^key\b/i.test(r.text) && !isFooter(r.text) && !/^\d+\s*\/\s*\d+$/.test(r.text) && !/^capo\s*\d+$/i.test(r.text));
    if (rest[0]) meta.artist = rest.map((r) => r.text).join(' · ').slice(0, 160);
  }
  const all = rows.map((r) => r.text).join('\n');
  const ccli = /CCLI\s*(?:Song)?\s*(?:#|No\.?|Number)?\s*:?\s*(\d{4,8})/i.exec(all);
  if (ccli) meta.ccli_number = ccli[1];
  const copy = /(?:©|copyright\b)\s*(.+)/i.exec(all);
  if (copy) meta.copyright = copy[1].replace(/CCLI.*$/i, '').trim().slice(0, 200);
  const keyM = meta.keyFromHeader ? null : /\bkey\s*(?:of|:|-|=)?\s*([A-G][#b♯♭]?m?)\b/i.exec(all) || /[([]\s*([A-G][#b]?m?)\s*[)\]]/.exec(fileName) || /[_\s-]([A-G][#b]?m?)[_\s-]*Chord/i.exec(fileName);
  if (keyM) meta.key = keyM[1].replace('♯', '#').replace('♭', 'b');
  const capoM = /\bcapo\s*(\d{1,2})\b/i.exec(all);
  if (capoM && meta.capo == null) meta.capo = +capoM[1];

  // Small print after the last chord line (credits, website, license) isn't part of the song.
  const textSizes = rows.filter((r) => r.kind === 'text').map((r) => r.size).sort((p, q) => p - q);
  const median = textSizes[Math.floor(textSizes.length / 2)] || 10;
  let lastChord = -1;
  rows.forEach((r, k) => { if (r.kind === 'chord') lastChord = k; });
  const out = [];
  const used = new Set(head);
  rows.forEach((r, k) => { if (k > lastChord && r.kind === 'text' && r.size < median * 0.9) used.add(r); });
  const allSizes = rows.map((r) => r.size).sort((p, q) => p - q);
  const mainSize = allSizes[Math.floor(allSizes.length / 2)] || 10;
  const headText = head.length ? head.reduce((p, q) => (q.size > p.size ? q : p)).text : null;
  rows.forEach((r) => {
    if (r.size < mainSize * 0.75) used.add(r); // diagram labels, footers
    if (/^\d+\s*\/\s*\d+$/.test(r.text) || /^page\s*\d+(\s*of\s*\d+)?$/i.test(r.text)) used.add(r); // "1/2"
    if (headText && r.text === headText) used.add(r); // title repeated on page 2
    if (/^capo\s*\d+$/i.test(r.text)) used.add(r);
  });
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
  settleKey(meta, out.join('\n'));
  return { body: rejoinSplitWords(out.join('\n'), dict).replace(/\n{3,}/g, '\n\n').trim() + '\n', meta };
}

const SHORT_WORDS = new Set('a i o an as at be by do go he if in is it me my no of oh on or so to up us we ye and are but can did for god had has her him his how its let may not now our own see she the thy who why you all art one new day joy die way yes yet nor far few got put set lay say sin son sun win run'.split(' '));

// Chord charts often spread a word apart to fit a chord over it ("pr [Em]ovided", "tri [G]um [D]phant").
// With a word list: join pieces next to a chord when together they make a word and one piece alone doesn't.
// Without one: only join obvious fragments (1–2 letter non-words, or no vowel).
export function rejoinSplitWords(text, dict) {
  const W = "[A-Za-z']+", C = '((?:\\[[^\\]]+\\])+)';
  const isWord = (w) => dict.has(w.toLowerCase().replace(/'/g, ''));
  let out = text.replace(new RegExp(`([A-Za-z]+) ${C}-([A-Za-z]+)`, 'g'), '$1-$2$3'); // "all [Em]-knowing"
  if (dict) {
    out = out.replace(new RegExp(`(?<![A-Za-z'])(${W}) ${C}(${W}) ${C}(?=(${W}))`, 'g'), (m, a, c1, b, c2, c) =>
      isWord(a + b + c) && !(isWord(a) && isWord(b) && isWord(c)) ? a + c1 + b + c2 : m);
    for (let i = 0; i < 3; i++) {
      // the right-hand piece is only looked at, not consumed, so "to [A]Bethle [D]hem" can still join "Bethlehem"
      out = out.replace(new RegExp(`(?<![A-Za-z'])(${W}) ${C}(?=(${W}))`, 'g'), (m, a, ch, b) =>
        isWord(a + b) && !(isWord(a) && isWord(b)) ? a + ch : m);
    }
    return out;
  }
  return out.replace(/(^|\s)([A-Za-z]{1,3}) (\[[^\]]+\])([a-z])/g, (m, pre, frag, chord, next) =>
    (frag.length <= 2 && !SHORT_WORDS.has(frag.toLowerCase())) || !/[aeiouy]/i.test(frag) ? pre + frag + chord + next : m);
}

// Key = the key the chords are written in. A printed key is trusted; with a capo it may be either the
// shape key or the sounding key, so pick whichever the chords actually fit.
function settleKey(meta, body) {
  const printed = meta.key;
  const capo = meta.capo || 0;
  if (!printed) { const k = inferKey(body); if (k) { meta.key = k; meta.keyGuessed = true; } return; }
  if (!capo) return;
  const asShapes = printed, asSounding = transposeKey(printed, -capo);
  if (keyFit(body, asSounding) > keyFit(body, asShapes)) { meta.printedKey = printed; meta.key = asSounding; }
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


// ---------- Lead sheets (notation software exports: chords above a staff, verses stacked below) ----------

// Chord fonts in notation exports use special glyphs for chord qualities.
const GLYPHS = [[/‹/g, 'm'], [/“/g, 'sus'], [/„/g, 'a'], [/ˆ/g, 'd'], [/∆/g, 'maj'], [/º|°/g, 'dim'], [/ø/g, 'm7b5'], [/♯/g, '#'], [/♭/g, 'b']];
export function normalizeChord(raw) {
  let c = raw.trim();
  for (const [re, to] of GLYPHS) c = c.replace(re, to);
  c = c.replace(/\((sus\d*|add\d+|\d+)\)/g, '$1'); // C(sus4) → Csus4, C(add9) → Cadd9
  return c;
}

function rowsOf(items, tol = 2) {
  const rows = [];
  for (const it of [...items].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const r = rows.find((row) => Math.abs(row.y - it.y) <= tol);
    if (r) r.items.push(it); else rows.push({ y: it.y, items: [it] });
  }
  rows.forEach((r) => r.items.sort((a, b) => a.x - b.x));
  return rows.sort((a, b) => b.y - a.y);
}

export function leadSheetToChart(pages, { fileName = '', dict = null } = {}) {
  // 1. Classify fonts: chord font = mostly chord symbols; lyric font = the one with hyphenated syllables.
  const stats = {};
  const all = [];
  pages.forEach((pg, pi) => {
    for (const it of pg.items) {
      const str = it.str.trim();
      if (!str) continue;
      const [a, b, c, d, e, f] = it.transform;
      const o = { str, x: e, y: f, w: it.width || 0, size: Math.hypot(c, d) || Math.hypot(a, b), font: it.fontName, page: pi };
      all.push(o);
      const st = (stats[o.font] ||= { n: 0, chord: 0, hyph: 0, word: 0 });
      st.n++;
      if (isChord(normalizeChord(str))) st.chord++;
      if (/^[-–]$/.test(str)) st.hyph++;
      if (/[a-z]{2,}/.test(str)) st.word++;
    }
  });
  const fonts = Object.entries(stats);
  const chordFont = fonts.filter(([, s]) => s.n >= 3 && s.chord / s.n >= 0.7).sort((p, q) => q[1].chord - p[1].chord)[0]?.[0];
  const lyricFont = fonts.filter(([, s]) => s.hyph >= 3).sort((p, q) => q[1].n - p[1].n)[0]?.[0];
  if (!chordFont || !lyricFont) return null;

  // 2. Meta from the remaining text.
  const meta = {};
  const lyricSize = all.filter((o) => o.font === lyricFont).map((o) => o.size).sort((p, q) => p - q)[0] || 11;
  const p0 = all.filter((o) => o.page === 0 && o.font !== chordFont && /[A-Za-z]{2,}/.test(o.str) && (o.font !== lyricFont || o.size > lyricSize * 1.3));
  if (p0.length) {
    const title = p0.reduce((p, q) => (q.size > p.size ? q : p));
    meta.title = title.str;
    const byline = p0.filter((o) => o !== title && Math.abs(o.y - title.y) < 60 && /,| and |&/.test(o.str) && !/lead sheet/i.test(o.str));
    if (byline[0]) meta.artist = byline[0].str;
  }
  const allText = all.map((o) => o.str).join('\n');
  const copyItem = all.find((o) => /©|copyright/i.test(o.str));
  if (copyItem) meta.copyright = copyItem.str.replace(/^.*?(?:©|copyright)\s*(?:©\s*)?/i, '').replace(/CCLI.*$/i, '').trim().slice(0, 200);
  const ccli = /CCLI\s*(?:Song)?\s*(?:#|No\.?)?\s*:?\s*(\d{4,8})/i.exec(allText);
  if (ccli) meta.ccli_number = ccli[1];

  // 3. Systems: each chord row plus the lyric rows beneath it (down to the next chord row).
  const systems = [];
  pages.forEach((_, pi) => {
    const chordRows = rowsOf(all.filter((o) => o.page === pi && o.font === chordFont && isChord(normalizeChord(o.str))));
    const lyr = all.filter((o) => o.page === pi && o.font === lyricFont);
    const coda = all.filter((o) => o.page === pi && /last time|to coda|d\.s\.|d\.c\./i.test(o.str));
    chordRows.forEach((cr, k) => {
      const below = k + 1 < chordRows.length ? chordRows[k + 1].y : -1e9;
      let rows = rowsOf(lyr.filter((o) => o.y < cr.y && o.y > below && !/©|copyright|ccli/i.test(o.str)));
      // keep the stack of verse rows under the staff; drop stray text far below it
      rows = rows.filter((r, i) => i === 0 ? cr.y - r.y < 140 : rows[i - 1].y - r.y < r.items[0].size * 2.2);
      for (let i = 1; i < rows.length; i++) if (rows[i - 1].y - rows[i].y >= rows[i].items[0].size * 2.2) { rows = rows.slice(0, i); break; }
      systems.push({
        page: pi, y: cr.y,
        chords: cr.items.map((o) => ({ name: normalizeChord(o.str), x: o.x })),
        rows,
        codaMark: coda.some((o) => o.y < cr.y + 30 && o.y > below),
      });
    });
  });
  if (!systems.length) return null;
  const V = Math.max(...systems.map((s) => s.rows.length));

  // Turn one lyric row into syllables with centers, splitting off "2." style verse markers.
  const sylls = (row) => {
    const out = [];
    for (const o of row.items) {
      if (/^[-–_]+$/.test(o.str)) { if (out.length) out[out.length - 1].glue = true; continue; }
      // a run like "through Christ" holds two sung words: split it using letter widths
      const parts = o.str.split(/(\s+)/);
      const total = [...o.str].reduce((n, ch) => n + cw(ch), 0) || 1;
      let off = 0;
      for (const part of parts) {
        const pw = ([...part].reduce((n, ch) => n + cw(ch), 0) / total) * (o.w || total / 100);
        if (part.trim()) {
          const t = part.replace(/_+$/, '');
          out.push({ t, c: o.x + off + pw / 2, x: o.x + off, marker: /^\d+\.$/.test(t) ? +t.slice(0, -1) : null });
        }
        off += pw;
      }
    }
    return out;
  };

  // Build one chart line from chords + syllables; returns { line, pickup } where pickup words
  // at the end of a system (after a rest) move to the next line.
  const build = (chords, syl, prefix) => {
    const words = syl.filter((s) => s.marker == null);
    let pickupAt = words.length;
    if (words.length >= 4) {
      const gaps = [];
      for (let i = 1; i < words.length; i++) if (!words[i - 1].glue) gaps.push([words[i].c - words[i - 1].c, i]);
      const sorted = gaps.map((g) => g[0]).sort((p, q) => p - q);
      const med = sorted[Math.floor(sorted.length / 2)] || 1;
      const lastWords = gaps.filter(([g, i]) => words.length - i <= 4 && g > med * 1.45);
      if (lastWords.length) pickupAt = lastWords[lastWords.length - 1][1];
    }
    const render = (ws, cs) => {
      if (!ws.length) return cs.map((c) => `[${c.name}]`).join(' ');
      let text = '';
      const starts = [];
      ws.forEach((w, i) => {
        if (i && !ws[i - 1].glue) text += ' ';
        starts.push(text.length);
        text += w.t;
      });
      const ins = [];
      const tail = [];
      for (const ch of cs) {
        const ref = ch.x + 3.5;
        let best = -1, bd = 1e9;
        ws.forEach((w, i) => { const d = Math.abs(w.c - ref); if (d < bd) { bd = d; best = i; } });
        if (best < 0 || (bd > 30 && ref > ws[ws.length - 1].c)) tail.push(ch.name);
        else if (bd > 30 && ref < ws[0].c) ins.push([0, ch.name, ch.x]);
        else ins.push([starts[best], ch.name, ch.x]);
      }
      let line = text;
      // insert right-to-left; chords sharing a spot keep their left-to-right order
      for (const [i, n] of ins.sort((p, q) => q[0] - p[0] || q[2] - p[2])) line = line.slice(0, i) + `[${n}]` + line.slice(i);
      if (tail.length) line += (line ? ' ' : '') + tail.map((n) => `[${n}]`).join(' ');
      return line;
    };
    const main = words.slice(0, pickupAt);
    const pick = words.slice(pickupAt);
    const split = pick.length ? (main[main.length - 1].c + pick[0].c) / 2 : 1e9;
    const head = prefix && prefix.words.length ? render(prefix.words, prefix.chords) : '';
    const body = main.length ? render(main, chords.filter((c) => c.x + 3.5 < split)) : chords.filter((c) => c.x + 3.5 < split).map((c) => `[${c.name}]`).join(' ');
    return { line: [head, body].filter(Boolean).join(' '), pickup: pick.length ? { words: pick, chords: chords.filter((c) => c.x + 3.5 >= split) } : null };
  };

  const intro = [];
  const ending = [];
  const verses = Array.from({ length: V }, () => []);
  const pending = Array.from({ length: V }, () => null); // pickup carried to the verse's next line
  const opening = Array.from({ length: V }, () => null); // "2. The night is": first words of verse N
  let pendEnd = null;
  let started = false, inCoda = false;

  for (const sys of systems) {
    const chordLine = sys.chords.map((c) => `[${c.name}]`).join(' ');
    if (sys.rows.length === 0) {
      if (!started) intro.push(chordLine);
      else if (inCoda) ending.push(chordLine);
      else verses.forEach((v) => v.push(chordLine));
      continue;
    }
    const multi = sys.rows.length > 1;
    if (!started && !multi) {
      const syl = sylls(sys.rows[0]);
      const m = syl.findIndex((x) => x.marker != null);
      intro.push(chordLine);
      if (m >= 0 && syl[m].marker <= V) opening[syl[m].marker - 1] = { words: syl.slice(m + 1), chords: [] };
      else if (m < 0) opening[0] = { words: syl, chords: [] };
      continue;
    }
    if (multi) started = true;
    if (inCoda || !multi) {
      inCoda = true;
      const { line, pickup } = build(sys.chords, sylls(sys.rows[0]), pendEnd);
      ending.push(line);
      pendEnd = pickup;
      continue;
    }
    sys.rows.forEach((row, r) => {
      if (r >= V) return;
      let syl = sylls(row);
      const m = syl.findIndex((x) => x.marker != null);
      if (m >= 0) {
        const n = syl[m].marker - 1;
        if (n < V) opening[n] = { words: syl.slice(m + 1), chords: [] };
        syl = syl.slice(0, m);
      }
      const pre = pending[r];
      pending[r] = null;
      if (syl.length || pre) {
        const { line, pickup } = build(sys.chords, syl, pre);
        verses[r].push(line);
        pending[r] = pickup;
      }
    });
  }
  verses.forEach((v, r) => { if (pending[r]) v.push(build([], [], pending[r]).line); });
  if (pendEnd) ending.push(build([], [], pendEnd).line);
  // put each verse's opening pickup ("The night is") in front of its first line
  verses.forEach((v, r) => {
    if (opening[r] && opening[r].words.length && v.length) v[0] = opening[r].words.map((w, i, a) => w.t + (w.glue || i === a.length - 1 ? '' : ' ')).join('') + ' ' + v[0];
  });

  const out = [];
  if (intro.length) out.push('Intro:', intro.join(' | '), '');
  verses.forEach((v, i) => { out.push(`Verse ${i + 1}:`, ...v, ''); });
  if (ending.length) out.push('Ending:', ...ending, '');
  meta.key = (/[([]\s*([A-G][#b]?m?)\s*[)\]]/.exec(fileName) || [])[1] || null;
  settleKey(meta, out.join('\n'));
  return { body: rejoinSplitWords(out.join('\n'), dict).replace(/\n{3,}/g, '\n\n').trim() + '\n', meta, leadSheet: true };
}

let _dict = null;
export async function loadWordList() {
  if (_dict) return _dict;
  try { const t = await (await fetch('/words.txt')).text(); _dict = new Set(t.split('\n')); } catch { _dict = null; }
  return _dict;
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
  const dict = await loadWordList();
  return leadSheetToChart(pages, { fileName, dict }) || textItemsToChart(pages, { fileName, dict });
}

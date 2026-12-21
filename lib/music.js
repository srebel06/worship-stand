// Shared music helpers: keys, transposition, capo, Nashville numbers, ChordPro parsing.

export const KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
export const ALL_KEYS = KEYS.flatMap((k) => [k, k + 'm']);
const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const FLAT_KEYS = new Set(['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Dm', 'Gm', 'Cm', 'Fm', 'Bbm', 'Ebm']);
const NUMS = ['1', 'b2', '2', 'b3', '3', '4', '#4', '5', 'b6', '6', 'b7', '7'];

export function pc(note) {
  const m = /^([A-G])([#b]?)/.exec(note || '');
  if (!m) return -1;
  let v = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]];
  if (m[2] === '#') v++;
  if (m[2] === 'b') v--;
  return (v + 12) % 12;
}
export const keyRoot = (k) => (k || 'C').replace(/m$/, '');
export const isMinor = (k) => /m$/.test(k || '');

export function transposeKey(k, semis) {
  if (!k) return '';
  const v = (pc(k) + semis + 120) % 12;
  return KEYS[v] + (isMinor(k) ? 'm' : '');
}
export function semisBetween(fromKey, toKey) {
  return (pc(keyRoot(toKey)) - pc(keyRoot(fromKey)) + 12) % 12;
}
// With a capo, the player reads chord shapes a few half steps below the sounding key.
export function shapeKey(soundingKey, capo) {
  return capo ? transposeKey(soundingKey, -capo) : soundingKey;
}

function spell(v, key) {
  return (FLAT_KEYS.has(key) ? FLATS : SHARPS)[(v + 120) % 12];
}
function moveNote(n, semis, key, nashville) {
  const m = /^([A-G][#b]?)(.*)$/.exec(n);
  if (!m) return n;
  const v = (pc(m[1]) + semis + 120) % 12;
  if (nashville) return NUMS[(v - pc(keyRoot(key)) + 12) % 12] + m[2];
  return spell(v, key) + m[2];
}
// Transpose one chord symbol like "Em7", "C/E" or "Dsus4". `key` is the key being displayed.
export function transposeChord(chord, semis, key, nashville = false) {
  const paren = /^\(.*\)$/.test(chord);
  if (paren) return '(' + transposeChord(chord.slice(1, -1), semis, key, nashville) + ')';
  const [a, b] = chord.split('/');
  let r = moveNote(a.trim(), semis, key, nashville);
  if (b !== undefined) r += '/' + moveNote(b.trim(), semis, key, nashville);
  return r;
}

export const CHORD_RE =
  /^\(?[A-G][#b♯♭]?(?:m(?!aj)|min|maj|M|dim|aug|\+|°|ø)?(?:\d{1,2})?(?:(?:sus|add|maj|M|no)\d{0,2}|[b#]\d{1,2}|\(\w+\))*(?:\/[A-G][#b♯♭]?)?\)?$/;
export const isChord = (t) => CHORD_RE.test(t.replace(/[♯]/g, '#').replace(/[♭]/g, 'b'));

// Read {title: ...}-style ChordPro directives (SongSelect exports use these).
export function readDirectives(text) {
  const out = {};
  const map = { t: 'title', title: 'title', st: 'artist', subtitle: 'artist', artist: 'artist', key: 'key', tempo: 'bpm', time: 'time_sig', ccli: 'ccli_number', copyright: 'copyright' };
  for (const line of (text || '').split('\n')) {
    const m = /^\{\s*([a-z_]+)\s*:\s*(.*?)\s*\}$/i.exec(line.trim());
    if (m && map[m[1].toLowerCase()]) out[map[m[1].toLowerCase()]] = m[2];
  }
  return out;
}

// Convert "chords on their own line above lyrics" into inline [C]bracket format.
export function chordsOverLyricsToInline(text) {
  const lines = text.split('\n');
  const out = [];
  const isChordLine = (l) => l.trim() && l.trim().split(/\s+/).every((w) => isChord(w) || /^[|\-x/.]+$/.test(w));
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (!isChordLine(l)) { out.push(l); continue; }
    const pos = [];
    l.replace(/\S+/g, (m, o) => { if (isChord(m)) pos.push([o, m]); return m; });
    const next = lines[i + 1];
    if (next !== undefined && next.trim() && !isChordLine(next)) {
      let s = next.padEnd(Math.max(next.length, pos.length ? pos[pos.length - 1][0] : 0));
      for (const [o, c] of [...pos].reverse()) s = s.slice(0, o) + '[' + c + ']' + s.slice(o);
      out.push(s.replace(/\s+$/, ''));
      i++;
    } else {
      out.push(pos.map((p) => '[' + p[1] + ']').join(' '));
    }
  }
  return out.join('\n');
}

const SECTION_RE = /^((?:verse|chorus|bridge|pre-?chorus|intro|outro|tag|interlude|instrumental|ending|turnaround|vamp|refrain)[^:]*):?$/i;

// Parse a chart into sections of lines; each line is a list of {chord, text} segments.
export function parseChart(body) {
  const sections = [];
  let cur = null;
  const start = (label) => { cur = { label, lines: [] }; sections.push(cur); };
  for (const raw of (body || '').split('\n')) {
    const line = raw.replace(/\s+$/, '');
    const t = line.trim();
    const dir = /^\{\s*([a-z_]+)\s*(?::\s*(.*?))?\s*\}$/i.exec(t);
    if (dir) {
      const name = dir[1].toLowerCase();
      if (['c', 'comment', 'ci', 'comment_italic'].includes(name)) { if (!cur) start(''); cur.lines.push({ note: dir[2] || '' }); }
      else if (['soc', 'start_of_chorus'].includes(name)) start(dir[2] || 'Chorus');
      else if (['sov', 'start_of_verse'].includes(name)) start(dir[2] || 'Verse');
      else if (['sob', 'start_of_bridge'].includes(name)) start(dir[2] || 'Bridge');
      else if (!['title', 't', 'subtitle', 'st', 'artist', 'key', 'tempo', 'time', 'ccli', 'copyright', 'eoc', 'end_of_chorus', 'eov', 'end_of_verse', 'eob', 'end_of_bridge', 'capo'].includes(name)) start(dir[2] || dir[1]);
      continue;
    }
    if (SECTION_RE.test(t) && !t.includes('[')) { start(t.replace(/:$/, '')); continue; }
    if (!cur) start('');
    if (!t) { cur.lines.push({ blank: true }); continue; }
    if (t.startsWith('#')) { cur.lines.push({ note: t.slice(1).trim() }); continue; }
    const parts = line.split(/\[([^\]]*)\]/);
    const segs = [];
    if (parts[0]) segs.push({ chord: '', text: parts[0] });
    for (let i = 1; i < parts.length; i += 2) segs.push({ chord: parts[i], text: parts[i + 1] || '' });
    const between = parts.filter((_, i) => i % 2 === 0).join('');
    const chordOnly = parts.length > 1 && between.trim() === '';
    // Instrumental lines like "[C] | [F] [G] | [C]": keep chords and bar marks on one row.
    if (parts.length > 1 && !chordOnly && /^[\s|/\-%.:x\d()I]*$/.test(between)) {
      const bars = [];
      parts.forEach((p, i) => {
        if (i % 2) bars.push({ chord: p });
        else p.split(/(\s+)/).forEach((w) => { const t = w.trim(); if (t) bars.push({ mark: t === 'I' ? '|' : t }); });
      });
      cur.lines.push({ bars });
      continue;
    }
    cur.lines.push({ segs, chordOnly });
  }
  // Drop leading blank lines inside sections
  for (const s of sections) while (s.lines[0]?.blank) s.lines.shift();
  return sections.filter((s) => s.label || s.lines.length);
}

// How well a chart's chords fit a key (higher = better).
export function keyFit(body, key) {
  const chords = [...(body || '').matchAll(/\[([A-G][#b]?)([^\]/]*)/g)].map((m) => ({ r: pc(m[1]), minor: /^m(?!aj)/.test(m[2]) }));
  if (!chords.length || !key) return 0;
  const t = isMinor(key) ? (pc(key) + 3) % 12 : pc(key); // score minor keys on their relative major scale
  const tonic = pc(key);
  const DEG = { 0: 'M', 2: 'm', 4: 'm', 5: 'M', 7: 'M', 9: 'm' };
  let score = 0;
  for (const c of chords) { const d = (c.r - t + 12) % 12; const w = DEG[d]; if (w) score += (w === 'm') === c.minor ? 1 : 0.35; else if (d === 10 && !c.minor) score += 0.4; }
  if (chords[0].r === tonic) score += 2;
  if (chords[chords.length - 1].r === tonic) score += 2;
  return score / chords.length;
}

// Work out the key a chart is written in from its chords (scale fit + first/last chord).
export function inferKey(body) {
  const chords = [...(body || '').matchAll(/\[([A-G][#b]?)([^\]/]*)/g)].map((m) => ({ r: pc(m[1]), minor: /^m(?!aj)/.test(m[2]), dim: /dim|°/.test(m[2]) }));
  if (!chords.length) return null;
  const DEG = { 0: 'M', 2: 'm', 4: 'm', 5: 'M', 7: 'M', 9: 'm', 11: 'd' };
  let best = null;
  for (let t = 0; t < 12; t++) {
    let score = 0;
    for (const c of chords) {
      const d = (c.r - t + 12) % 12;
      const want = DEG[d];
      if (want) score += (want === 'm') === c.minor ? 1 : 0.35;
      else if (d === 10 && !c.minor) score += 0.4; // borrowed bVII
    }
    if (chords[0].r === t) score += 2;
    if (chords[chords.length - 1].r === t) score += 2;
    if (!best || score > best.score) best = { t, score };
  }
  // relative minor if the song starts and ends on the vi chord
  const rel = (best.t + 9) % 12;
  const minor = chords[0].r === rel && chords[0].minor && chords[chords.length - 1].r === rel;
  const t = minor ? rel : best.t;
  return KEYS[t] + (minor ? 'm' : '');
}

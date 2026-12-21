// Chord helper data: guitar voicings and piano notes for any chord symbol.
import { pc } from './music.js';

const NOTE = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

// Split "F#m7/C#" into root, quality and bass; quality is normalized to a known family.
export function parseChord(sym) {
  const s = String(sym).replace(/[()]/g, '').trim();
  const m = /^([A-G][#b]?)(.*?)(?:\/([A-G][#b]?))?$/.exec(s);
  if (!m) return null;
  let q = m[2].replace(/^min/, 'm').replace(/^M7|^ma7|^Δ7?/, 'maj7').replace(/^-/, 'm');
  const known = ['maj9', 'maj7', 'm7b5', 'm9', 'm7', 'm6', 'madd9', 'm', '7sus4', '7sus', 'sus2', 'sus4', 'sus', 'add9', 'add2', '9', '7', '6', 'dim7', 'dim', 'aug', '+', '5', '13', '11'];
  let quality = known.find((k) => q === k) ?? known.find((k) => q.startsWith(k));
  if (quality === undefined) quality = /^m(?!aj)/.test(q) ? 'm' : '';
  quality = { sus: 'sus4', '7sus': '7sus4', add2: 'add9', '+': 'aug', '13': '7', '11': '7sus4', maj9: 'maj7', m9: 'm7', madd9: 'm' }[quality] ?? quality;
  return { root: m[1], quality, bass: m[3] || null, name: s };
}

// Piano: semitones above the root for each chord family.
const INTERVALS = {
  '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], m6: [0, 3, 7, 9], 6: [0, 4, 7, 9],
  sus2: [0, 2, 7], sus4: [0, 5, 7], '7sus4': [0, 5, 7, 10], add9: [0, 4, 7, 14], 9: [0, 4, 7, 10, 14],
  dim: [0, 3, 6], dim7: [0, 3, 6, 9], m7b5: [0, 3, 6, 10], aug: [0, 4, 8], 5: [0, 7],
};
export function pianoNotes(sym) {
  const c = parseChord(sym);
  if (!c) return null;
  const r = pc(c.root);
  const keys = (INTERVALS[c.quality] || INTERVALS['']).map((i) => r + i); // semitones from C (can pass 12)
  const bass = c.bass ? pc(c.bass) : null;
  return { keys, bass, names: (INTERVALS[c.quality] || INTERVALS['']).map((i) => NOTE[(r + i) % 12]), bassName: c.bass };
}

// Guitar. Strings low E→high e; -1 = don't play, 0 = open.
// Movable shapes are written relative to the barre fret (0 = the barre / nut).
const E_SHAPE = {
  '': [0, 2, 2, 1, 0, 0], m: [0, 2, 2, 0, 0, 0], 7: [0, 2, 0, 1, 0, 0], maj7: [0, 2, 1, 1, 0, 0], m7: [0, 2, 0, 0, 0, 0],
  sus4: [0, 2, 2, 2, 0, 0], '7sus4': [0, 2, 0, 2, 0, 0], 6: [0, 2, 2, 1, 2, 0], m6: [0, 2, 2, 0, 2, 0], add9: [0, 2, 2, 1, 0, 2],
  9: [0, 2, 0, 1, 0, 2], 5: [0, 2, 2, -1, -1, -1],
};
const A_SHAPE = {
  '': [-1, 0, 2, 2, 2, 0], m: [-1, 0, 2, 2, 1, 0], 7: [-1, 0, 2, 0, 2, 0], maj7: [-1, 0, 2, 1, 2, 0], m7: [-1, 0, 2, 0, 1, 0],
  sus2: [-1, 0, 2, 2, 0, 0], sus4: [-1, 0, 2, 2, 3, 0], '7sus4': [-1, 0, 2, 0, 3, 0], 6: [-1, 0, 2, 2, 2, 2], m6: [-1, 0, 2, 2, 1, 2],
  add9: [-1, 0, 2, 4, 2, 0], 9: [-1, 0, 2, 4, 2, 3], dim: [-1, 0, 1, 2, 1, -1], dim7: [-1, 0, 1, 2, 1, 2], m7b5: [-1, 0, 1, 0, 1, -1],
  aug: [-1, 0, 3, 2, 2, 1], 5: [-1, 0, 2, 2, -1, -1],
};
// Common open shapes (absolute frets), keyed by chord name as written.
const OPEN = {
  C: [-1, 3, 2, 0, 1, 0], Cmaj7: [-1, 3, 2, 0, 0, 0], C7: [-1, 3, 2, 3, 1, 0], Cadd9: [-1, 3, 2, 0, 3, 0], Csus4: [-1, 3, 3, 0, 1, 1], Csus2: [-1, 3, 0, 0, 1, 3], C6: [-1, 3, 2, 2, 1, 0],
  D: [-1, -1, 0, 2, 3, 2], Dm: [-1, -1, 0, 2, 3, 1], D7: [-1, -1, 0, 2, 1, 2], Dmaj7: [-1, -1, 0, 2, 2, 2], Dm7: [-1, -1, 0, 2, 1, 1], Dsus4: [-1, -1, 0, 2, 3, 3], Dsus2: [-1, -1, 0, 2, 3, 0], Dadd9: [-1, -1, 0, 2, 3, 0],
  G: [3, 2, 0, 0, 0, 3], G7: [3, 2, 0, 0, 0, 1], Gmaj7: [3, 2, 0, 0, 0, 2], Gsus4: [3, 3, 0, 0, 1, 3], Gadd9: [3, 0, 0, 2, 0, 3], G6: [3, 2, 0, 0, 0, 0],
  Em7: [0, 2, 2, 0, 3, 3], Fmaj7: [-1, -1, 3, 2, 1, 0], B7: [-1, 2, 1, 2, 0, 2], Asus2: [-1, 0, 2, 2, 0, 0],
  'C/E': [0, 3, 2, 0, 1, 0], 'C/G': [3, 3, 2, 0, 1, 0], 'G/B': [-1, 2, 0, 0, 0, 3], 'D/F#': [2, -1, 0, 2, 3, 2], 'F/A': [-1, 0, 3, 2, 1, 1],
  'F/C': [-1, 3, 3, 2, 1, 1], 'Am/G': [3, 0, 2, 2, 1, 0], 'Em/D': [-1, -1, 0, 0, 0, 0], 'A/C#': [-1, 4, 2, 2, 2, 0], 'D/A': [-1, 0, 0, 2, 3, 2],
  'G/D': [-1, -1, 0, 0, 0, 3], 'E/G#': [4, -1, 2, 1, 0, 0], 'E7/G#': [4, -1, 0, 1, 0, 0], 'Am7/G': [3, 0, 2, 0, 1, 0], 'G/F#': [2, 2, 0, 0, 0, 3],
};
const ALIASES = { 'C#': 'Db', 'D#': 'Eb', 'Gb': 'F#', 'G#': 'Ab', 'A#': 'Bb' };

function fromShape(shape, fret) { return shape.map((v) => (v < 0 ? -1 : v + fret)); }

// All voicings for a chord: open shape first (if any), then the two barre shapes, lowest first.
export function guitarVoicings(sym) {
  const c = parseChord(sym);
  if (!c) return [];
  const out = [];
  const name = c.root + (c.quality || '') + (c.bass ? '/' + c.bass : '');
  const alt = (ALIASES[c.root] || c.root) + (c.quality || '') + (c.bass ? '/' + (ALIASES[c.bass] || c.bass) : '');
  const open = OPEN[name] || OPEN[alt] || OPEN[c.name];
  if (open) out.push({ frets: open, label: 'Open' });
  const r = pc(c.root);
  const eFret = (r - 4 + 12) % 12;
  const aFret = (r - 9 + 12) % 12;
  const add = (shape, fret, label) => {
    if (!shape) return;
    const f = fromShape(shape, fret);
    if (!out.some((v) => v.frets.join() === f.join())) out.push({ frets: f, label });
  };
  const eS = E_SHAPE[c.quality], aS = A_SHAPE[c.quality];
  const shapes = [[eS, eFret, eFret ? `Barre ${eFret}` : 'Open'], [aS, aFret, aFret ? `Barre ${aFret}` : 'Open']].filter((x) => x[0]).sort((p, q) => p[1] - q[1]);
  shapes.forEach(([s, f, l]) => add(s, f, l));
  // Slash chord with no stored shape: show the plain chord and note the bass.
  if (c.bass) out.forEach((v) => { if (v.frets !== open) v.bassNote = c.bass; });
  if (!out.length) { const base = parseChord(c.root + (c.quality.startsWith('m') && !c.quality.startsWith('maj') ? 'm' : '')); return guitarVoicings(base.name); }
  return out;
}

// Unique chords in a chart, in the order they first appear.
export function chordsInBody(body, transform) {
  const seen = new Set();
  const out = [];
  for (const m of (body || '').matchAll(/\[([^\]]+)\]/g)) {
    const raw = m[1].replace(/^\(|\)$/g, '').trim();
    if (!/^[A-G]/.test(raw)) continue;
    const name = transform ? transform(raw) : raw;
    if (!seen.has(name)) { seen.add(name); out.push(name); }
  }
  return out;
}

// ---------- Other band instruments ----------
// Chord tones (pitch classes) for a symbol, with which tones matter most.
function chordTones(sym) {
  const c = parseChord(sym);
  if (!c) return null;
  const r = pc(c.root);
  const iv = INTERVALS[c.quality] || INTERVALS[''];
  const tones = [...new Set(iv.map((i) => (r + i) % 12))];
  const third = iv.find((i) => [3, 4].includes(i % 12));
  const fifth = iv.find((i) => [6, 7, 8].includes(i % 12));
  const sus = iv.find((i) => [2, 5].includes(i % 12) && i < 12);
  const ext = iv.filter((i) => [9, 10, 11, 14].includes(i)).map((i) => (r + i) % 12);
  const must = [r];
  if (third !== undefined) must.push((r + third) % 12); else if (sus !== undefined) must.push((r + sus) % 12);
  must.push(...ext);
  if (third === undefined && sus === undefined && fifth !== undefined) must.push((r + fifth) % 12); // power chord
  if (c.quality === 'dim' || c.quality === 'aug' || c.quality === 'm7b5' || c.quality === 'dim7') must.push((r + fifth) % 12);
  return { c, root: r, tones, must: [...new Set(must)], bass: c.bass ? pc(c.bass) : null };
}

const TUNINGS = {
  ukulele: { open: [7, 0, 4, 9], names: ['G', 'C', 'E', 'A'], span: 3, reentrant: true },
  mandolin: { open: [7, 2, 9, 4], names: ['G', 'D', 'A', 'E'], span: 4, reentrant: false },
};

// Every 4-string shape (all strings played) that holds the chord, best first.
export function fourStringVoicings(sym, inst) {
  const t = TUNINGS[inst];
  const ct = chordTones(sym);
  if (!t || !ct) return [];
  const opts = t.open.map((o) => {
    const list = [];
    for (let f = 0; f <= 12; f++) if (ct.tones.includes((o + f) % 12)) list.push(f);
    return list;
  });
  const found = [];
  const walk = (s, acc) => {
    if (s === 4) {
      const fretted = acc.filter((f) => f > 0);
      const lo = fretted.length ? Math.min(...fretted) : 0, hi = fretted.length ? Math.max(...fretted) : 0;
      if (hi - lo > t.span) return;
      const notes = acc.map((f, i) => (t.open[i] + f) % 12);
      if (!ct.must.every((m) => notes.includes(m))) return;
      // A chord with open strings must sit low on the neck to be playable.
      if (acc.includes(0) && hi > 5) return;
      let score = fretted.reduce((a, f) => a + f, 0) + (hi - lo) * 2 + (lo > 4 ? lo : 0);
      score -= acc.filter((f) => f === 0).length * 0.5;
      if (ct.tones.length >= 3 && !ct.tones.every((x) => notes.includes(x)) && ct.tones.length <= 3) score += 6; // prefer full triads
      if (!t.reentrant) {
        if (notes[0] === (ct.bass ?? ct.root)) score -= 2; // bass note on the low G course
        if (new Set(fretted).size > 3 && fretted.length === 4 && lo === hi) score += 0; // barre is fine
      }
      if (fretted.length === 4 && new Set(fretted).size === 4) score += 4; // four different frets is a stretch
      found.push({ frets: [...acc], score, lo });
      return;
    }
    for (const f of opts[s]) walk(s + 1, [...acc, f]);
  };
  walk(0, []);
  found.sort((a, b) => a.score - b.score);
  // Keep the best shape from each area of the neck.
  const out = [];
  for (const v of found) {
    if (out.some((o) => Math.abs(o.lo - v.lo) < 3)) continue;
    out.push(v);
    if (out.length === 3) break;
  }
  return out.map((v, i) => ({
    frets: v.frets,
    label: i === 0 ? 'Easiest' : `Up the neck (${v.lo}fr)`,
    bassNote: ct.c.bass && inst === 'mandolin' && (t.open[0] + v.frets[0]) % 12 !== ct.bass ? ct.c.bass : null,
  }));
}

// Bass (E A D G): root, fifth and octave in one spot, plus the third.
const BASS_OPEN = [4, 9, 2, 7];
export function bassPattern(sym) {
  const ct = chordTones(sym);
  if (!ct) return null;
  const root = ct.bass ?? ct.root;
  const iv = INTERVALS[ct.c.quality] || INTERVALS[''];
  const fifthI = iv.find((i) => [6, 7, 8].includes(i)) ?? 7;
  const thirdI = iv.find((i) => [3, 4].includes(i));
  const eF = (root - 4 + 12) % 12, aF = (root - 9 + 12) % 12;
  const onE = eF <= aF + 1 && eF <= 7; // root on E string when it sits low
  const s = onE ? 0 : 1, f = onE ? eF : aF;
  const dots = [{ s, f, label: 'R' }];
  if (!ct.c.bass) {
    // Fifth: next string, two frets up (or same fret for b5 adjustments); octave: two strings up, two frets up.
    const fifthPc = (ct.root + fifthI) % 12;
    const ff = (fifthPc - BASS_OPEN[s + 1] + 12) % 12;
    if (Math.abs(ff - f) <= 3) dots.push({ s: s + 1, f: ff, label: '5' });
    if (s + 2 <= 3) dots.push({ s: s + 2, f: (ct.root - BASS_OPEN[s + 2] + 12) % 12, label: '8' });
    if (thirdI !== undefined) {
      const tp = (ct.root + thirdI) % 12;
      const tf = (tp - BASS_OPEN[s + 1] + 12) % 12;
      if (Math.abs(tf - f) <= 2 && !dots.some((d) => d.s === s + 1 && d.f === tf)) dots.push({ s: s + 1, f: tf, label: '3' });
      else { const tf0 = (tp - BASS_OPEN[s] + 12) % 12; if (tf0 > f && tf0 - f <= 4) dots.push({ s, f: tf0, label: '3' }); }
    }
  }
  return { dots, rootName: ct.c.bass || ct.c.root, note: ct.c.bass ? `Play ${ct.c.bass} (the bass note)` : `Root ${ct.c.root}` };
}

// Violin (G D A E, no frets): first-position fingers for each chord tone, plus a double stop.
const VIOLIN_OPEN = [7, 2, 9, 4];
const FINGER = (semi) => (semi === 0 ? '0' : semi <= 2 ? '1' : semi <= 4 ? '2' : semi <= 6 ? '3' : '4');
export function violinNotes(sym) {
  const ct = chordTones(sym);
  if (!ct) return null;
  const strings = VIOLIN_OPEN.map((o, s) => {
    const spots = [];
    for (let semi = 0; semi <= 7; semi++) if (ct.tones.includes((o + semi) % 12)) spots.push({ semi, finger: FINGER(semi), pc: (o + semi) % 12 });
    return spots;
  });
  // Best double stop: two neighbouring strings, two different chord tones, prefer root/third, open strings, easy fingers.
  let best = null;
  for (let s = 0; s < 3; s++) for (const a of strings[s]) for (const b of strings[s + 1]) {
    if (a.pc === b.pc) continue;
    let score = a.semi + b.semi;
    if (a.semi === b.semi && a.semi > 0) score += 1; // same finger across strings is a reach
    if (![a.pc, b.pc].includes(ct.root)) score += 4;
    if (!ct.must.slice(1).some((m) => [a.pc, b.pc].includes(m))) score += 2;
    if (!best || score < best.score) best = { s, a, b, score };
  }
  return { strings, best, root: ct.root, names: ct.tones };
}
export const NOTE_NAMES = NOTE;

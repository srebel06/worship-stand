// In-browser stand-in for the server API, so the real app screens run inside a Claude artifact.
// Data lives in this browser (localStorage); PDFs live in memory for the session.
const KEY = 'ws-demo-v3';
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const ME = { email: 'you@church.org', name: 'You', role: 'admin', userName: 'You' };
const pdfs = new Map();
window.__WS_DEMO = true; // the demo runs inside Claude, which can't show outside players

function seed() {
  const s = (o) => ({ id: uid(), scope: 'shared', status: 'library', kind: 'chart', bpm: '', time_sig: '4/4', ccli_number: '', copyright: 'Public domain', created_by: ME.email, updated_at: new Date().toISOString(), ...o });
  const songs = [
    s({ title: 'Amazing Grace', artist: 'John Newton', tags: ['Grace', 'Redemption', 'Salvation'], key: 'G', bpm: '72', time_sig: '3/4', ccli_number: '22025', body: `Intro:\n[G] | [C] [G] | [D] |\n\nVerse 1:\nA[G]mazing grace, how [G7]sweet the [C]sound\nThat [G]saved a wretch like [D]me\nI [G]once was lost, but [G7]now am [C]found\nWas [G]blind but [D]now I [G]see\n\nVerse 2:\n'Twas [G]grace that taught my [G7]heart to [C]fear\nAnd [G]grace my fears re[D]lieved\nHow [G]precious did that [G7]grace ap[C]pear\nThe [G]hour I [D]first be[G]lieved\n\n# Last verse: keys only, build on the final line` }),
    s({ title: 'Holy, Holy, Holy', artist: 'Reginald Heber', tags: ['Holiness & Majesty', 'Praise & Worship'], key: 'D', bpm: '84', ccli_number: '1156', body: `Verse 1:\n[D]Holy, holy, [Bm]holy! [G]Lord God Al[D]mighty!\n[D]Early in the [Bm]morning our [E]song shall rise to [A]Thee\n[D]Holy, holy, [Bm]holy! [G]Merciful and [D]mighty!\n[G]God in three [D]Persons, [A]blessed Trini[D]ty!` }),
    s({ title: 'Doxology', artist: 'Thomas Ken', tags: ['Praise & Worship', 'Thanksgiving'], key: 'A', bpm: '76', body: `Chorus:\n[A]Praise God from [D]whom all [E]blessings [A]flow\n[A]Praise Him all [F#m]creatures [E]here be[A]low\n[A]Praise Him a[D]bove ye [A]heavenly [E]host\n[D]Praise Father, [A]Son and [E]Holy [A]Ghost\n\nTag:\nA[D]men, a[A]men` }),
    s({ title: 'Were You There', artist: 'Spiritual', tags: ['The Cross', 'Easter', "Christ's Work"], key: 'C', copyright: 'Traditional', body: `Intro:\n[C] | [F] [G] | [C] | [C]\n\nVerse 1:\nWere you [C]there when they [F]crucified [G]my [C]Lord?\nWere you [C/E]there when they [Am]crucified my [G]Lord?\n[C]Oh, [F]oh, [C]oh, [C/E]sometimes it [Am]causes me to [F]tremble, [Fm]tremble, [C]tremble.\nWere you [Am]there when they [G]crucified my [(C)]Lord?\n\nInterlude:\n[C] | [C] | [C] | [C] |\n\nVerse 2:\nWere you [Am]there when they [G]nailed him to the [F]tree?\nWere you [C/E]there when they [Am]nailed him to the [G]tree?\n[Am7]Oh, [F]oh, [C/E]oh, [Am]sometimes it [C/G]causes me to [F]tremble, [Fm]tremble, [C]tremble.\nWere you [Am]there when they [G]nailed him to the [C]tree? | [C] |\n\nOutro:\n[Am] [E7/G#] | [F] [C] | [Am] [E7/G#] | [F] [C/E] [Dm] | [C] |` }),
    s({ title: 'Be Thou My Vision', artist: 'Irish hymn', tags: ['Surrender', 'Prayer'], key: 'D', status: 'requested', requested_by: 'Sarah (bass)', request_note: 'Would fit the January series on wisdom', reference_url: 'https://www.youtube.com/results?search_query=be+thou+my+vision', body: `Verse 1:\n[D]Be thou my [G]vision, O [D]Lord of my [A]heart\n[Bm]Naught be all [G]else to me, [D]save that thou [A]art` }),
  ];
  const ago = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const set = { id: uid(), name: 'Sunday service', service_date: ago(10), notes: 'Full band', published: true, created_by: ME.email, updated_at: new Date().toISOString() };
  const items = [[2, 'A', 0], [1, 'D', 0], [3, 'D', 2], [0, 'A', 2]].map(([i, key, capo], position) => ({ id: uid(), set_id: set.id, song_id: songs[i].id, position, key, capo, notes: null }));
  const next = { id: uid(), name: 'Next Sunday', service_date: ago(-4), notes: '', published: false, created_by: ME.email, updated_at: new Date().toISOString() };
  return {
    songs, sets: [set, next], items,
    members: [{ email: ME.email, name: 'You', role: 'admin', added_at: new Date().toISOString() }, { email: 'sarah@church.org', name: 'Sarah', role: 'musician', added_at: new Date().toISOString() }],
    settings: { church_name: 'Demo Church', ccli_license: '1234567', live_enabled: false, slack_webhook: '' },
    live: null,
  };
}
let db;
try { db = JSON.parse(localStorage.getItem(KEY)); } catch {}
if (!db || !db.songs) db = seed();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch {} };
save();

const ok = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
const histOf = (sid) => db.items.filter((i) => i.song_id === sid).map((i) => { const st = db.sets.find((x) => x.id === i.set_id); return st && st.service_date ? { set_id: st.id, name: st.name, date: st.service_date, key: i.key, capo: i.capo } : null; }).filter(Boolean).sort((a, b) => b.date.localeCompare(a.date));
  const visible = (s) => s.scope === 'shared' || s.owner_email === ME.email;

async function handle(path, method, body) {
  let m;
  if (path === '/api/songs' && method === 'GET') return ok(db.songs.filter(visible).filter((s) => s.status !== 'declined').sort((a, b) => a.title.localeCompare(b.title)).map(({ body, ...r }) => ({ ...r, tags: r.tags || [], capo: r.capo || 0, has_body: !!body, has_pdf: !!r.pdf_key, set_count: db.items.filter((i) => i.song_id === r.id).length, last_use: histOf(r.linked_song_id || r.id).find((h) => h.date <= today()) || null, recent_uses: db.items.filter((i) => i.song_id === r.id).map((i) => { const st = db.sets.find((x) => x.id === i.set_id); return st && st.service_date ? { date: st.service_date, set_id: st.id, name: st.name } : null; }).filter(Boolean).sort((a, b) => a.date.localeCompare(b.date)) })));
  if (path === '/api/songs' && method === 'POST') {
    const personal = body.scope === 'personal';
    const status = personal ? 'library' : body.status === 'requested' ? 'requested' : 'library';
    const row = { ...body, id: uid(), scope: personal ? 'personal' : 'shared', owner_email: personal ? ME.email : null, linked_song_id: personal ? body.linked_song_id || null : null, status, requested_by: status === 'requested' ? 'You' : null, created_by: ME.email, updated_at: new Date().toISOString() };
    db.songs.push(row); save();
    return ok({ id: row.id, status, scope: row.scope }, 201);
  }
  if ((m = /^\/api\/songs\/([^/]+)\/pdf$/.exec(path))) {
    const s = db.songs.find((x) => x.id === m[1]);
    const blob = s && pdfs.get(s.pdf_key);
    return blob ? new Response(blob, { headers: { 'Content-Type': 'application/pdf' } }) : ok({ error: 'This demo keeps uploaded PDFs only until you reload' }, 404);
  }
  if ((m = /^\/api\/songs\/([^/]+)$/.exec(path))) {
    const i = db.songs.findIndex((x) => x.id === m[1] && visible(x));
    if (i < 0) return ok({ error: 'Not found' }, 404);
    if (method === 'GET') return ok({ ...db.songs[i], key_history: histOf(db.songs[i].linked_song_id || db.songs[i].id) });
    if (method === 'PUT' && body.notesOnly) { db.songs[i].notes = body.notes || null; save(); return ok({ ok: true }); }
    if (method === 'DELETE') { db.songs.splice(i, 1); db.items = db.items.filter((x) => x.song_id !== m[1]); save(); return ok({ ok: true }); }
    if (body.moveToMine) {
      const n = db.items.filter((x) => x.song_id === m[1]).length;
      if (n) return ok({ error: `This song is in ${n} setlist${n === 1 ? '' : 's'}. Remove it from ${n === 1 ? 'that set' : 'those sets'} first, or use Copy to my library.` }, 409);
      Object.assign(db.songs[i], { scope: 'personal', owner_email: ME.email, linked_song_id: null, status: 'library' }); save(); return ok({ ok: true });
    }
    if (body.share) { Object.assign(db.songs[i], { scope: 'shared', owner_email: null, linked_song_id: null, status: 'library' }); save(); return ok({ ok: true, status: 'library' }); }
    const { id, scope, owner_email, linked_song_id, created_by, ...rest } = body;
    Object.assign(db.songs[i], rest, { updated_at: new Date().toISOString() }); save();
    return ok({ ok: true });
  }
  if (path === '/api/upload') {
    const file = body.get('file');
    const key = 'pdfs/' + uid() + '.pdf';
    pdfs.set(key, file);
    return ok({ pdf_key: key, pdf_name: file.name });
  }
  if (path === '/api/sets' && method === 'GET') return ok(db.sets.map((s) => ({ id: s.id, name: s.name, service_date: s.service_date, published: s.published, songs: db.items.filter((i) => i.set_id === s.id).length })).sort((a, b) => String(b.service_date).localeCompare(String(a.service_date))));
  if (path === '/api/sets' && method === 'POST') { const s = { id: uid(), name: body.name, service_date: body.service_date, published: false, notes: '' }; db.sets.push(s); save(); return ok({ id: s.id }, 201); }
  if ((m = /^\/api\/sets\/([^/]+)$/.exec(path))) {
    const i = db.sets.findIndex((x) => x.id === m[1]);
    if (i < 0) return ok({ error: 'Not found' }, 404);
    if (method === 'GET') {
      const items = db.items.filter((x) => x.set_id === m[1]).sort((a, b) => a.position - b.position).map((x) => { const s = db.songs.find((y) => y.id === x.song_id) || {}; return { ...x, title: s.title, song_key: s.key, kind: s.kind }; });
      return ok({ ...db.sets[i], items });
    }
    if (method === 'DELETE') { db.sets.splice(i, 1); db.items = db.items.filter((x) => x.set_id !== m[1]); save(); return ok({ ok: true }); }
    Object.assign(db.sets[i], { name: body.name, service_date: body.service_date, notes: body.notes, published: !!body.published });
    if (Array.isArray(body.items)) {
      db.items = db.items.filter((x) => x.set_id !== m[1]).concat(body.items.filter((it) => db.songs.find((s) => s.id === it.song_id && s.scope === 'shared')).map((it, position) => ({ id: it.id || uid(), set_id: m[1], song_id: it.song_id, position, key: it.key, capo: Number(it.capo) || 0, notes: it.notes || null })));
    }
    save();
    return ok({ ok: true });
  }
  if (path === '/api/members') {
    if (method === 'GET') return ok(db.members);
    if (method === 'POST') { const e = (body.email || '').toLowerCase(); const x = db.members.find((y) => y.email === e); if (x) Object.assign(x, { role: body.role, name: body.name || x.name }); else db.members.push({ email: e, name: body.name, role: body.role || 'musician', added_at: new Date().toISOString() }); save(); return ok({ ok: true }); }
    if (method === 'DELETE') { db.members = db.members.filter((y) => y.email !== body.email); save(); return ok({ ok: true }); }
  }
  if (path === '/api/settings') { if (method === 'GET') return ok(db.settings); Object.assign(db.settings, body); delete db.settings.test_slack; save(); return ok({ ok: true }); }
  if (path === '/api/capo') { db.capo = db.capo || {}; if (method === 'GET') return ok(db.capo); if (body.capo === null || body.capo === undefined) delete db.capo[body.song_id]; else db.capo[body.song_id] = Number(body.capo); save(); return ok({ ok: true }); }
  if (path === '/api/live') { if (method === 'GET') return ok(db.live); db.live = { ...body, leader: 'You', updated_at: new Date().toISOString() }; save(); return ok({ ok: true }); }
  if (path.startsWith('/api/report')) {
    const counts = {};
    for (const it of db.items) { const st = db.sets.find((s) => s.id === it.set_id); const s = db.songs.find((x) => x.id === it.song_id); if (!st || !s) continue; const c = (counts[s.id] ||= { title: s.title, artist: s.artist, ccli_number: s.ccli_number, times: 0, last_used: st.service_date }); c.times++; if (st.service_date > c.last_used) c.last_used = st.service_date; }
    return ok(Object.values(counts).sort((a, b) => b.times - a.times));
  }
  return ok({ error: 'Not in demo' }, 404);
}

const realFetch = window.fetch.bind(window);
window.fetch = async (input, opts = {}) => {
  const url = typeof input === 'string' ? input : input.url;
  if (url === '/pdf.worker.min.mjs' || url === '/' || url.startsWith('/pdfjs/')) return new Response('', { status: 200 });
  if (!url.startsWith('/api/')) return realFetch(input, opts);
  const [path] = url.split('?');
  const method = (opts.method || 'GET').toUpperCase();
  let body = opts.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch {} }
  return handle(path, method, body);
};
export const demoMe = ME;
export const demoSettings = () => db.settings;
export const resetDemo = () => { localStorage.removeItem(KEY); location.reload(); };

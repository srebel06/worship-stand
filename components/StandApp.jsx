'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import PdfChart from './PdfChart';
import { pdfToChart } from '@/lib/pdfToChart';
import { splitPdf, slicePdf, readTextChart, normTitle } from '@/lib/bulkImport';
import { searchUrls, embedFor } from '@/lib/links';
import { guitarVoicings, fourStringVoicings, bassPattern, violinNotes, NOTE_NAMES, pianoNotes, chordsInBody } from '@/lib/chords';
import { ALL_TAGS, suggestTags } from '@/lib/tags';
import {
  ALL_KEYS, parseChart, transposeChord, transposeKey, semisBetween, shapeKey,
  readDirectives, chordsOverLyricsToInline,
} from '@/lib/music';

const api = async (path, opts = {}) => {
  const res = await fetch(path, {
    ...opts,
    headers: opts.body && !(opts.body instanceof FormData) ? { 'Content-Type': 'application/json' } : undefined,
    body: opts.body && !(opts.body instanceof FormData) ? JSON.stringify(opts.body) : opts.body,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || (navigator.onLine ? 'Something went wrong' : 'You’re offline'));
  return data;
};

const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const fmtDate = (d) => {
  if (!d) return 'No date';
  const [y, m, dd] = String(d).slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, dd).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
};
const loadPrefs = () => { try { return JSON.parse(localStorage.getItem('ws-prefs') || '{}'); } catch { return {}; } };

export default function StandApp({ me, settings: initialSettings, signOut }) {
  const leader = me.role === 'admin' || me.role === 'leader';
  const admin = me.role === 'admin';
  const [settings, setSettings] = useState(initialSettings || {});
  const [tab, setTab] = useState('library');
  const [songs, setSongs] = useState([]);
  const [sets, setSets] = useState([]);
  const [songCache, setSongCache] = useState({});
  const [songId, setSongId] = useState(null);
  const [setData, setSetData] = useState(null); // full set with items
  const [setMode, setSetMode] = useState('edit'); // 'edit' | 'play'
  const [idx, setIdx] = useState(0);
  const [override, setOverride] = useState({}); // songId -> {key, capo} outside of sets
  const [myCapo, setMyCapo] = useState({}); // songId -> my own capo (saved to my account)
  const [draft, setDraft] = useState(null);
  const [q, setQ] = useState('');
  const [libScope, setLibScope] = useState('team'); // 'team' | 'mine'
  const [tagFilter, setTagFilter] = useState(''); // sermon theme filter for the library
  const [picker, setPicker] = useState(null); // { song } while choosing a setlist to add it to
  const [useMine, setUseMine] = useState({}); // team songId -> true/false: show my version in sets
  const [toast, setToast] = useState('');
  const [online, setOnline] = useState(true);
  const [prefs, setPrefs] = useState({ fit: true, fs: 18, two: true, nash: false, lyr: false, speed: 30, zoom: 1, stage: true, chords: false, inst: 'guitar', click: true });
  const [showPdf, setShowPdf] = useState(false);
  const [focus, setFocus] = useState(false); // chart only: hides header, list and toolbar
  const [lead, setLead] = useState(false);
  const [follow, setFollow] = useState(false);
  const [liveInfo, setLiveInfo] = useState(null);
  const [scrolling, setScrolling] = useState(false);
  const paneRef = useRef(null);

  const say = useCallback((m) => { setToast(m); clearTimeout(say.t); say.t = setTimeout(() => setToast(''), 2200); }, []);

  useEffect(() => {
    const saved = loadPrefs();
    const w = window.innerWidth;
    setPrefs((p) => ({ ...p, fs: w < 1100 ? 16 : w > 1600 ? 20 : 18, ...saved }));
    try { setUseMine(JSON.parse(localStorage.getItem('ws-mine') || '{}')); } catch {}
    try { setMyCapo(JSON.parse(localStorage.getItem('ws-capo') || '{}')); } catch {}
    api('/api/capo').then((c) => { setMyCapo(c); try { localStorage.setItem('ws-capo', JSON.stringify(c)); } catch {} }).catch(() => {});
  }, []);
  useEffect(() => { try { localStorage.setItem('ws-mine', JSON.stringify(useMine)); } catch {} }, [useMine]);
  useEffect(() => { try { localStorage.setItem('ws-prefs', JSON.stringify(prefs)); } catch {} }, [prefs]);

  // Offline support: register the service worker and track connection.
  useEffect(() => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
    const up = () => setOnline(navigator.onLine);
    up();
    addEventListener('online', up); addEventListener('offline', up);
    return () => { removeEventListener('online', up); removeEventListener('offline', up); };
  }, []);

  const loadSongs = useCallback(() => api('/api/songs').then(setSongs).catch((e) => say(e.message)), [say]);
  const loadSets = useCallback(() => api('/api/sets').then(setSets).catch((e) => say(e.message)), [say]);
  useEffect(() => { loadSongs(); loadSets(); }, [loadSongs, loadSets]);

  const getSong = useCallback(async (id, fresh) => {
    if (!fresh && songCache[id]) return songCache[id];
    const s = await api('/api/songs/' + id);
    setSongCache((c) => ({ ...c, [id]: s }));
    return s;
  }, [songCache]);

  const openSet = useCallback(async (id, mode = 'edit', position = 0) => {
    try {
      const s = await api('/api/sets/' + id);
      setSetData(s); setSetMode(mode); setIdx(position); setTab('sets');
    } catch (e) { say(e.message); }
  }, [say]);

  // What's on screen right now
  const current = useMemo(() => {
    if (tab === 'sets' && setData && setMode === 'play') {
      const it = setData.items[idx];
      if (!it) return null;
      const mine = songs.find((s) => s.scope === 'personal' && s.linked_song_id === it.song_id);
      const showMine = mine && useMine[it.song_id] !== false;
      const own = myCapo[it.song_id];
      return { id: showMine ? mine.id : it.song_id, teamId: it.song_id, mineId: mine?.id, key: it.key || it.song_key, capo: own ?? (it.capo || 0), setCapo: it.capo || 0, ownCapo: own !== undefined, inSet: true, setId: setData.id };
    }
    if ((tab === 'library' || tab === 'new') && songId) {
      const base = songs.find((s) => s.id === songId);
      const o = override[songId] || {};
      const capoKey = base?.linked_song_id || songId;
      const own = myCapo[capoKey];
      const capo = own ?? (base?.capo || 0);
      return { id: songId, teamId: capoKey, key: o.key || transposeKey(base?.key || 'G', base?.capo || 0), capo, setCapo: base?.capo || 0, ownCapo: own !== undefined, inSet: false };
    }
    return null;
  }, [tab, setData, setMode, idx, songId, songs, override, useMine, myCapo]);

  useEffect(() => { if (current?.id) getSong(current.id).catch((e) => say(e.message)); }, [current?.id]); // eslint-disable-line
  useEffect(() => { if (paneRef.current) paneRef.current.scrollTop = 0; setScrolling(false); setShowPdf(false); }, [current?.id, idx]);

  // ---------- Lead / Follow (only when turned on in Settings) ----------
  const liveOn = !!settings.live_enabled;
  useEffect(() => {
    if (!liveOn || !lead || !current?.inSet || !setData) return;
    api('/api/live', { method: 'POST', body: { set_id: setData.id, song_id: current.id, position: idx, key: current.key, capo: current.setCapo ?? current.capo } }).catch((e) => say(e.message));
  }, [lead, liveOn, setData?.id, idx, current?.key, current?.capo]); // eslint-disable-line

  useEffect(() => {
    if (!liveOn || !follow) return;
    let stop = false, lastAt = '';
    const poll = async () => {
      try {
        const l = await api('/api/live');
        if (!stop && l && l.updated_at !== lastAt && l.set_id) {
          lastAt = l.updated_at;
          setLiveInfo(l);
          if (!setData || setData.id !== l.set_id) await openSet(l.set_id, 'play', l.position || 0);
          else { setSetMode('play'); setIdx(l.position || 0); setTab('sets'); }
        }
      } catch {}
      if (!stop) setTimeout(poll, 2000);
    };
    poll();
    return () => { stop = true; };
  }, [follow, liveOn, setData?.id]); // eslint-disable-line

  // ---------- auto-scroll ----------
  useEffect(() => {
    if (!scrolling) return;
    let raf, last = 0;
    const tick = (t) => {
      const el = paneRef.current;
      if (el) {
        if (last) el.scrollTop += prefs.speed * (t - last) / 1000;
        if (el.scrollTop + el.clientHeight >= el.scrollHeight - 2) { setScrolling(false); return; }
      }
      last = t; raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [scrolling, prefs.speed]);

  useEffect(() => {
    if (!focus) return;
    const esc = (e) => { if (e.key === 'Escape') setFocus(false); };
    const fs = () => { if (!document.fullscreenElement) setFocus(false); };
    addEventListener('keydown', esc); document.addEventListener('fullscreenchange', fs);
    return () => { removeEventListener('keydown', esc); document.removeEventListener('fullscreenchange', fs); };
  }, [focus]);
  const exitFocus = () => { setFocus(false); try { if (document.fullscreenElement) document.exitFullscreen(); } catch {} };

  // ---------- page-turner pedals / keyboard ----------
  useEffect(() => {
    const onKey = (e) => {
      if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
      const el = paneRef.current;
      if (!el) return;
      const inSet = current?.inSet && setData;
      const last = setData ? setData.items.length - 1 : 0;
      const atEnd = el.scrollTop + el.clientHeight >= el.scrollHeight - 4;
      const atTop = el.scrollTop <= 2;
      if (['PageDown', 'ArrowDown', ' '].includes(e.key)) {
        e.preventDefault();
        if (atEnd && inSet && idx < last) setIdx(idx + 1); else el.scrollBy({ top: el.clientHeight * 0.8, behavior: 'smooth' });
      } else if (['PageUp', 'ArrowUp'].includes(e.key)) {
        e.preventDefault();
        if (atTop && inSet && idx > 0) setIdx(idx - 1); else el.scrollBy({ top: -el.clientHeight * 0.8, behavior: 'smooth' });
      } else if (e.key === 'ArrowRight' && inSet && idx < last) setIdx(idx + 1);
      else if (e.key === 'ArrowLeft' && inSet && idx > 0) setIdx(idx - 1);
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [current, setData, idx]);

  // ---------- key / capo changes ----------
  const changeKeyCapo = async (patch) => {
    // Capo is personal: save it to my account for this song, never to the set.
    if ('capo' in patch) {
      const songKey = current.teamId || current.id;
      const val = patch.capo; // number, or null to go back to the default
      setMyCapo((m) => {
        const n = { ...m };
        if (val === null) delete n[songKey]; else n[songKey] = val;
        try { localStorage.setItem('ws-capo', JSON.stringify(n)); } catch {}
        return n;
      });
      api('/api/capo', { method: 'PUT', body: { song_id: songKey, capo: val } }).catch((e) => say(e.message));
      const { capo, ...rest } = patch;
      if (!Object.keys(rest).length) return;
      patch = rest;
    }
    if (current.inSet) {
      const items = setData.items.map((it, i) => (i === idx ? { ...it, ...patch } : it));
      setSetData({ ...setData, items });
      if (leader) {
        try { await api('/api/sets/' + setData.id, { method: 'PUT', body: { ...setData, items } }); } catch (e) { say(e.message); }
      }
    } else {
      setOverride((o) => ({ ...o, [current.id]: { key: current.key, capo: current.capo, ...o[current.id], ...patch } }));
    }
  };

  // ---------- save set offline ----------
  const saveOffline = async () => {
    if (!setData) return;
    say('Saving set for offline…');
    try {
      await fetch('/'); await fetch('/api/songs'); await fetch('/api/sets'); await fetch('/api/sets/' + setData.id);
      for (const it of setData.items) {
        const ids = [it.song_id, ...songs.filter((x) => x.scope === 'personal' && x.linked_song_id === it.song_id).map((x) => x.id)];
        for (const id of ids) {
          const s = await getSong(id, true);
          if (s.kind === 'pdf') await fetch(`/api/songs/${s.id}/pdf`);
        }
      }
      await fetch('/pdf.worker.min.mjs'); await import('pdfjs-dist');
      say(`Saved ${setData.items.length} songs — this set will open without internet`);
    } catch { say('Could not save everything — check your connection'); }
  };

  // ---------- song editor ----------
  const newSong = (mode) => { // 'team' | 'request' | 'mine'
    setDraft({ title: '', artist: '', key: 'G', bpm: '', time_sig: '4/4', kind: 'chart', body: 'Verse 1:\n', ccli_number: '', copyright: '', reference_url: '', request_note: '',
      status: mode === 'request' ? 'requested' : 'library', scope: mode === 'mine' ? 'personal' : 'shared', tags: [], capo: 0 });
    setTab(mode === 'request' ? 'new' : 'library');
  };
  const copyToMine = async (src) => {
    try {
      const r = await api('/api/songs', { method: 'POST', body: { ...src, id: undefined, scope: 'personal', linked_song_id: src.id } });
      await loadSongs();
      setLibScope('mine'); setSongId(r.id);
      say('Copied to My library — edit it any way you like. In sets you’ll see your version.');
    } catch (e) { say(e.message); }
  };
  const updateTeamVersion = async (mine) => {
    try {
      const team = await getSong(mine.linked_song_id, true);
      const pick = ({ title, artist, key, bpm, time_sig, kind, body, pdf_key, pdf_name, ccli_number, copyright, spotify_url, apple_url, youtube_url, tags, capo }) => ({ title, artist, key, bpm, time_sig, kind, body, pdf_key, pdf_name, ccli_number, copyright, spotify_url, apple_url, youtube_url, tags, capo });
      await api('/api/songs/' + team.id, { method: 'PUT', body: { ...team, ...pick(mine), status: team.status } });
      setSongCache((c) => { const n = { ...c }; delete n[team.id]; return n; });
      await loadSongs();
      say('Team version updated from your copy');
    } catch (e) { say(e.message); }
  };
  const moveToMine = async (song) => {
    try {
      await api('/api/songs/' + song.id, { method: 'PUT', body: { moveToMine: true } });
      setSongCache((c) => { const n = { ...c }; delete n[song.id]; return n; });
      await loadSongs();
      setLibScope('mine'); setTagFilter(''); setSongId(song.id);
      say('Moved to My library — the team no longer sees it');
    } catch (e) { say(e.message); }
  };
  const deleteTeamSong = async (song) => {
    try {
      await api('/api/songs/' + song.id, { method: 'DELETE' });
      setSongId(null); await loadSongs(); await loadSets();
      say(`Deleted “${song.title}” from the team library`);
    } catch (e) { say(e.message); }
  };
  const openSong = (id, scope) => { setLibScope(scope); setTagFilter(''); setTab('library'); setSongId(id); };
  const shareWithTeam = async (id) => {
    try {
      const r = await api('/api/songs/' + id, { method: 'PUT', body: { share: true } });
      await loadSongs();
      setSongCache((c) => { const n = { ...c }; delete n[id]; return n; });
      say(r.status === 'library' ? 'Added to the team library' : 'Sent to New songs for the leaders to review');
    } catch (e) { say(e.message); }
  };
  const editSong = async (id) => { const s = await getSong(id, true); setDraft({ ...s }); };
  const saveSong = async () => {
    try {
      if (!(draft.tags || []).length && draft.body) draft.tags = suggestTags(draft);
      if (draft.id) await api('/api/songs/' + draft.id, { method: 'PUT', body: draft });
      else {
        const r = await api('/api/songs', { method: 'POST', body: draft });
        draft.id = r.id;
        if (r.status === 'requested') say('Request sent — leaders will see it in New songs');
      }
      setSongCache((c) => { const n = { ...c }; delete n[draft.id]; return n; });
      await loadSongs();
      setSongId(draft.id); setDraft(null); say('Saved');
    } catch (e) { say(e.message); }
  };
  const setStatus = async (id, status) => {
    try {
      const s = await getSong(id, true);
      await api('/api/songs/' + id, { method: 'PUT', body: { ...s, status } });
      await loadSongs();
      setSongCache((c) => { const n = { ...c }; delete n[id]; return n; });
      say(status === 'library' ? 'Added to the library' : 'Declined');
    } catch (e) { say(e.message); }
  };
  const deleteSong = async (id) => {
    if (!window.__confirmDelete || window.__confirmDelete !== id) { window.__confirmDelete = id; say('Tap Delete again to confirm'); return; }
    window.__confirmDelete = null;
    try { await api('/api/songs/' + id, { method: 'DELETE' }); setDraft(null); setSongId(null); loadSongs(); say('Deleted'); } catch (e) { say(e.message); }
  };

  // ---------- lists ----------
  const library = songs.filter((s) => s.scope === 'shared' && s.status === 'library');
  const mySongs = songs.filter((s) => s.scope === 'personal');
  const requests = songs.filter((s) => s.scope === 'shared' && s.status === 'requested');
  const ql = q.toLowerCase();
  const pool = tab === 'new' ? requests : libScope === 'mine' ? mySongs : library;
  const tagCounts = useMemo(() => { const c = {}; pool.forEach((s) => (s.tags || []).forEach((t) => { c[t] = (c[t] || 0) + 1; })); return Object.entries(c).sort((a, b) => b[1] - a[1]); }, [pool]);
  const filtered = pool.filter((s) => (!tagFilter || (tagFilter === '__missing' ? !s.has_body && !s.has_pdf : (s.tags || []).includes(tagFilter))) && (!ql || `${s.title} ${s.artist || ''} ${s.ccli_number || ''} ${(s.tags || []).join(' ')}`.toLowerCase().includes(ql)));

  const detailOpen = !!draft || (tab === 'sets' ? !!setData : (tab === 'library' || tab === 'new') ? !!songId : true);
  const listTab = ['library', 'new', 'sets'].includes(tab);

  const song = current ? songCache[current.id] : null;

  return (
    <div className={'app' + (focus ? ' focus' : '')}>
      {focus && <button className="exitFocus" onClick={exitFocus} aria-label="Exit focus mode">✕ Exit</button>}
      <div className="top">
        <div className="brand"><img className="brandLogo" src="/logo.png" alt="" width="30" height="30" />Worship <span>stand</span></div>
        <div className="tabs">
          <button className={tab === 'library' ? 'on' : ''} onClick={() => { setTab('library'); setDraft(null); }}>Library</button>
          <button className={tab === 'new' ? 'on' : ''} onClick={() => { setTab('new'); setDraft(null); setSongId(null); }}>New songs{requests.length > 0 && <span className="badge">{requests.length}</span>}</button>
          <button className={tab === 'sets' ? 'on' : ''} onClick={() => { setTab('sets'); setDraft(null); }}>Setlists</button>
          {leader && <button className={tab === 'import' ? 'on' : ''} onClick={() => { setTab('import'); setDraft(null); }}>Import</button>}
          {leader && <button className={tab === 'report' ? 'on' : ''} onClick={() => { setTab('report'); setDraft(null); }}>CCLI report</button>}
          {admin && <button className={tab === 'team' ? 'on' : ''} onClick={() => { setTab('team'); setDraft(null); }}>Team</button>}
          {admin && <button className={tab === 'settings' ? 'on' : ''} onClick={() => { setTab('settings'); setDraft(null); }}>Settings</button>}
        </div>
        <div className="right">
          {liveOn && (<>
            <span className={'dot' + (lead || (follow && liveInfo) ? ' go' : '')} />
            {leader && <button className={lead ? 'on' : ''} onClick={() => { setLead(!lead); setFollow(false); if (!lead) say('Open a set to lead it'); }}>Lead</button>}
            <button className={follow ? 'on' : ''} onClick={() => { setFollow(!follow); setLead(false); }}>Follow</button>
          </>)}
          <ThemePicker onPick={(t) => { if (t !== 'auto') setPrefs((pr) => ({ ...pr, stage: t === 'dark' })); }} />
          <form action={signOut}><button className="link" title={me.email}>Sign out</button></form>
        </div>
      </div>
      {!online && <div className="banner">Offline — showing songs saved on this device. Changes need a connection.</div>}
      {online && follow && liveInfo && <div className="banner">Following {liveInfo.leader || 'the leader'}</div>}

      <div className={'body' + (detailOpen ? ' open' : '')} style={!listTab ? { gridTemplateColumns: '1fr' } : undefined}>
        {listTab && (
          <aside>
            {tab === 'library' && (
              <div className="seg-toggle" role="group" aria-label="Which library" style={{ padding: '12px 12px 0' }}>
                <button style={{ flex: 1 }} className={libScope === 'team' ? 'on' : ''} onClick={() => { setLibScope('team'); setSongId(null); setTagFilter(''); }}>Team</button>
                <button style={{ flex: 1 }} className={libScope === 'mine' ? 'on' : ''} onClick={() => { setLibScope('mine'); setSongId(null); setTagFilter(''); }}>Mine{mySongs.length > 0 && ` (${mySongs.length})`}</button>
              </div>
            )}
            {tab !== 'sets' && tagCounts.length > 0 && (
              <div className="tagbar" role="group" aria-label="Filter by theme">
                <button className={!tagFilter ? 'on' : ''} onClick={() => setTagFilter('')}>All themes</button>
                {tab === 'library' && libScope === 'team' && pool.some((s) => !s.has_body && !s.has_pdf) && <button className={tagFilter === '__missing' ? 'on' : ''} onClick={() => setTagFilter(tagFilter === '__missing' ? '' : '__missing')}>Chart missing <span>{pool.filter((s) => !s.has_body && !s.has_pdf).length}</span></button>}
                {tagCounts.map(([t, n]) => <button key={t} className={tagFilter === t ? 'on' : ''} onClick={() => setTagFilter(tagFilter === t ? '' : t)}>{t} <span>{n}</span></button>)}
              </div>
            )}
            {tab !== 'sets' ? (
              <div className="search">
                <input placeholder="Search title, author or CCLI #" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search songs" />
                {tab === 'library' && libScope === 'team' && leader && <button className="pri" onClick={() => newSong('team')}>New</button>}
                {tab === 'library' && libScope === 'mine' && <button className="pri" onClick={() => newSong('mine')}>New</button>}
                {tab === 'new' && <button className="pri" onClick={() => newSong('request')}>Request</button>}
              </div>
            ) : (
              <div className="search">
                {leader ? <button className="pri" style={{ width: '100%' }} onClick={async () => {
                  try { const r = await api('/api/sets', { method: 'POST', body: { name: 'Sunday service', service_date: todayISO() } }); await loadSets(); openSet(r.id); } catch (e) { say(e.message); }
                }}>New setlist</button> : <p className="mut small" style={{ margin: 0 }}>All of the team’s setlists. Leaders build them; open one to play it.</p>}
              </div>
            )}
            <div className="list">
              {tab !== 'sets' && filtered.map((s) => (
                <div className="itemwrap" key={s.id}>
                <button className={'item' + (s.id === songId && !draft ? ' sel' : '')} onClick={() => { setSongId(s.id); setDraft(null); }}>
                  <span>
                    <span className="t">{s.title}{s.kind === 'pdf' && <span className="tag">PDF</span>}</span>
                    <span className="s">{tab === 'new' ? `Requested by ${s.requested_by || 'team'}` : s.linked_song_id ? 'My version of a team song' : s.artist || ''}{!s.has_body && !s.has_pdf && tab !== 'new' ? ' · chart missing' : ''}{recentLabel(s) && <em className="used"> · {recentLabel(s)}</em>}</span>
                  </span>
                  <span className="k">{transposeKey(s.key, s.capo || 0)}{s.capo ? <small> c{s.capo}</small> : null}</span>
                </button>
                {tab === 'library' && libScope === 'team' && leader && <button className="plus" aria-label={`Add ${s.title} to a setlist`} title="Add to a setlist" onClick={() => setPicker({ song: s })}>+</button>}
                {tab === 'new' && leader && <button className="approve" title="Add to team library" aria-label={`Add ${s.title} to the team library`} onClick={() => setStatus(s.id, 'library')}>✓ Add</button>}
                </div>
              ))}
              {tab !== 'sets' && filtered.length === 0 && (
                <p className="mut" style={{ padding: 16 }}>{tab === 'new' ? 'No song requests right now. Anyone on the team can tap Request to suggest one.'
                  : libScope === 'mine' ? 'Your own charts live here and only you can see them. Tap New, or open a team song and tap Make my copy.'
                  : leader ? 'No songs yet. Tap New to add a chart or upload a PDF.' : 'No songs yet.'}</p>
              )}
              {tab === 'sets' && sets.map((s) => (
                <button key={s.id} className={'item' + (setData?.id === s.id ? ' sel' : '')} onClick={() => openSet(s.id, leader ? 'edit' : 'play')}>
                  <span><span className="t">{s.name}{!s.published && <span className="tag">Draft</span>}</span><span className="s">{fmtDate(s.service_date)} · {s.songs} songs</span></span>
                </button>
              ))}
            </div>
          </aside>
        )}

        <main className="detail">
          {draft ? (
            <SongEditor draft={draft} setDraft={setDraft} onSave={saveSong} onCancel={() => setDraft(null)} onDelete={draft.id && (leader || draft.scope === 'personal') ? () => deleteSong(draft.id) : null} say={say} leader={leader} />
          ) : tab === 'team' ? <Team say={say} me={me} />
            : tab === 'settings' ? <Settings say={say} onSaved={setSettings} />
            : tab === 'report' ? <Report />
            : tab === 'import' ? <BulkImport say={say} existing={library} onDone={() => { loadSongs(); setTab('library'); setLibScope('team'); }} />
            : tab === 'sets' && setData && setMode === 'edit' ? (
              <SetEditor setData={setData} setSetData={setSetData} songs={library} leader={leader} say={say}
                onBack={() => setSetData(null)} onPlay={(i = 0) => { setIdx(i); setSetMode('play'); }}
                onSaveOffline={saveOffline} onDeleted={() => { setSetData(null); loadSets(); }} onSaved={loadSets} />
            ) : current && song ? (
              <>
                <Toolbar current={current} song={song} prefs={prefs} setPrefs={setPrefs} scrolling={scrolling} setScrolling={setScrolling} showPdf={showPdf} setShowPdf={setShowPdf} metro={{ bpm: song?.bpm }} onFocus={() => { setFocus(true); try { document.documentElement.requestFullscreen?.().catch(() => {}); } catch {} }}
                  onKeyCapo={changeKeyCapo}
                  onBack={() => { if (!current.inSet) setSongId(null); else if (leader) setSetMode('edit'); else setSetData(null); }}
                  extra={current.inSet ? (current.mineId && (
                    <button className={current.id === current.mineId ? 'on' : ''} onClick={() => setUseMine((m) => ({ ...m, [current.teamId]: current.id !== current.mineId }))}>
                      {current.id === current.mineId ? 'My version' : 'Team version'}
                    </button>
                  )) : (
                    <>
                      {(song.scope === 'personal' || leader || (song.status === 'requested' && song.created_by === me.email)) && <button onClick={() => editSong(song.id)}>Edit</button>}
                    </>
                  )} />
                <div className={'scrollpane' + (prefs.stage ? ' stage' : '')} ref={paneRef}>
                  {song.status === 'requested' && !current.inSet && (
                    <div className="req">
                      <strong>Song request from {song.requested_by || 'the team'}</strong>
                      {song.request_note && <span>{song.request_note}</span>}
                      {song.reference_url?.startsWith('https://') && <a href={song.reference_url} target="_blank" rel="noreferrer">Listen / reference link</a>}
                    </div>
                  )}
                  <SongView song={song} current={current} prefs={prefs} settings={settings} showPdf={showPdf} canEditNotes={song.scope === 'personal' || leader} onNotesSaved={(id) => getSong(id, true).catch(() => {})} onTag={(t) => { setTab('library'); setLibScope('team'); setTagFilter(t); setSongId(null); }}
                    onChord={(name) => { setPrefs((x) => ({ ...x, chords: true })); setTimeout(() => document.getElementById('chord-' + name)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60); }}
                    actions={!current.inSet && (
                      <SongActions song={song} songs={songs} me={me} leader={leader}
                        onCopy={() => copyToMine(song)} onShare={() => shareWithTeam(song.id)} onUpdateTeam={() => updateTeamVersion(song)}
                        onMove={() => moveToMine(song)} onDelete={() => deleteTeamSong(song)} listEntry={songs.find((x) => x.id === song.id)}
                        onAddToSet={() => setPicker({ song: songs.find((x) => x.id === song.id) || song })}
                        onOpen={openSong} onApprove={() => setStatus(song.id, 'library')} onDecline={() => setStatus(song.id, 'declined')} />
                    )} />
                </div>
                {current.inSet && (
                  <div className="nav">
                    <button disabled={idx === 0} onClick={() => setIdx(idx - 1)}>‹ Previous</button>
                    <span className="pos">{idx + 1} of {setData.items.length}</span>
                    <button disabled={idx >= setData.items.length - 1} onClick={() => setIdx(idx + 1)}>Next ›</button>
                    {!leader && <button style={{ flex: 'none' }} onClick={saveOffline}>Save offline</button>}
                  </div>
                )}
              </>
            ) : current ? <p className="empty">Loading…</p>
            : tab === 'sets' && setData && setMode === 'play' && setData.items.length === 0 ? <div className="empty"><h2>No songs in this set yet</h2></div>
            : <Welcome tab={tab} leader={leader} />}
        </main>
      </div>
      {picker && <SetPicker song={picker.song} sets={sets} say={say} onClose={() => setPicker(null)}
        onAdded={(setId) => { setPicker(null); loadSets(); loadSongs(); if (setData?.id === setId) openSet(setId, setMode, idx); }} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}

function Welcome({ tab, leader }) {
  if (tab === 'new') return (
    <div className="empty"><h2>New songs</h2>
      <p>This is the team’s list of songs to introduce. Anyone can tap <b>Request</b> to suggest a song: type the chart, upload a PDF, or just add a title and a YouTube link.</p>
      {leader ? <p>Tap <b>✓ Add</b> next to a request to put it straight into the team library, or open it to look it over first.</p> : <p>Your worship leaders review requests and add the ones the church will learn.</p>}
    </div>
  );
  if (tab === 'sets') return <div className="empty"><h2>Pick a setlist</h2><p>Open a set to see this week’s songs in order. Tap <b>Save offline</b> before service so it works without Wi-Fi.</p></div>;
  return (
    <div className="empty"><h2>Pick a song</h2>
      <p>Charts use chords in brackets before the syllable: <b>[G]Amazing [C]grace</b>. SongSelect ChordPro files paste straight in. PDFs can be uploaded too, and their chords can be transposed when the PDF has real text.</p>
    </div>
  );
}

function Toolbar({ current, song, prefs, setPrefs, scrolling, setScrolling, onKeyCapo, onBack, extra, showPdf, setShowPdf, onFocus, metro }) {
  const p = (patch) => setPrefs((x) => ({ ...x, ...patch }));
  const isPdf = song.kind === 'pdf' || showPdf;
  const [more, setMore] = useState(false);
  return (
    <div className="bar">
      <button className="back" onClick={onBack} aria-label="Back">‹</button>
      <div className="grp">
        <label htmlFor="keySel">Key</label>
        <button aria-label="Down a half step" onClick={() => onKeyCapo({ key: transposeKey(current.key, -1) })}>−</button>
        <select id="keySel" value={current.key} onChange={(e) => onKeyCapo({ key: e.target.value })}>
          {ALL_KEYS.map((k) => <option key={k}>{k}</option>)}
        </select>
        <button aria-label="Up a half step" onClick={() => onKeyCapo({ key: transposeKey(current.key, 1) })}>+</button>
      </div>
      <div className="grp">
        <label htmlFor="capoSel" title={current.ownCapo ? 'Your own capo for this song' : current.inSet ? 'Capo from the setlist' : "Song's usual capo"}>Capo{current.ownCapo ? ' (mine)' : ''}</label>
        <select id="capoSel" value={current.capo} onChange={(e) => onKeyCapo({ capo: Number(e.target.value) })}>
          {Array.from({ length: 10 }, (_, i) => <option key={i} value={i}>{i === 0 ? '0' : i}</option>)}
        </select>
        {current.ownCapo && <button className="iconBtn" title={`Go back to ${current.inSet ? 'the setlist' : 'the song'}'s capo (${current.setCapo || 'none'})`} aria-label="Use the default capo" onClick={() => onKeyCapo({ capo: null })}>↺</button>}
      </div>
      {song.kind === 'chart' && <button className={prefs.chords ? 'on' : ''} onClick={() => p({ chords: !prefs.chords })} title="Show how to play each chord">Chords</button>}
      {!isPdf && <button className={prefs.fit ? 'on' : ''} onClick={() => p({ fit: !prefs.fit })} title="Shrink or grow the chart so the whole song fits on the screen">Fit</button>}
      <Metronome key={song.id} bpm={metro?.bpm} timeSig={song.time_sig} click={prefs.click} setClick={(v) => p({ click: v })} />
      <button className="iconBtn" onClick={onFocus} aria-label="Focus mode — chart only" title="Focus mode">⛶</button>
      <button className={'moreBtn' + (more ? ' on' : '')} onClick={() => setMore(!more)} aria-expanded={more}>{more ? 'Less' : 'More'}</button>
      <div className={'more' + (more ? ' open' : '')}>
        <button className={prefs.nash ? 'on' : ''} onClick={() => p({ nash: !prefs.nash })}>1-4-5</button>
        {!isPdf && <button className={prefs.lyr ? 'on' : ''} onClick={() => p({ lyr: !prefs.lyr })}>Lyrics only</button>}
        <div className="grp">
          <button aria-label="Smaller" onClick={() => isPdf ? p({ zoom: Math.max(0.6, +(prefs.zoom - 0.1).toFixed(1)) }) : p({ fit: false, fs: Math.max(12, (prefs.fitFs || prefs.fs) - 2) })}>A−</button>
          <button aria-label="Bigger" onClick={() => isPdf ? p({ zoom: Math.min(2, +(prefs.zoom + 0.1).toFixed(1)) }) : p({ fit: false, fs: Math.min(44, (prefs.fitFs || prefs.fs) + 2) })}>A+</button>
        </div>
        {!isPdf && <button className={prefs.two && !prefs.fit ? 'on' : ''} disabled={prefs.fit} onClick={() => p({ two: !prefs.two })} title="Flow into as many columns as fit">Columns</button>}
        {isPdf && song.kind === 'pdf' && <button className={prefs.orig ? 'on' : ''} onClick={() => p({ orig: !prefs.orig })}>Original</button>}
        <div className="grp">
          <button className={scrolling ? 'on' : ''} onClick={() => setScrolling(!scrolling)}>{scrolling ? 'Stop' : 'Scroll'}</button>
          <input type="range" min="5" max="120" value={prefs.speed} onChange={(e) => p({ speed: +e.target.value })} aria-label="Scroll speed" className="speed" />
        </div>
        {song.kind === 'chart' && song.pdf_key && <button className={showPdf ? 'on' : ''} onClick={() => setShowPdf(!showPdf)}>Original PDF</button>}
        <button className={prefs.stage ? 'on' : ''} onClick={() => p({ stage: !prefs.stage })} title="Dark stage view">Stage</button>
        <button onClick={() => window.print()}>Print / PDF</button>
        {extra}
      </div>
    </div>
  );
}

// Light / Dark / Auto (follows the device). Saved per device; applied early by the layout script.
function ThemePicker({ onPick }) {
  const [theme, setTheme] = useState('auto');
  useEffect(() => { try { setTheme(localStorage.getItem('ws-theme') || 'auto'); } catch {} }, []);
  const pick = (t) => {
    setTheme(t);
    try { t === 'auto' ? localStorage.removeItem('ws-theme') : localStorage.setItem('ws-theme', t); } catch {}
    if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t;
    onPick?.(t);
  };
  return (
    <select className="themeSel" value={theme} onChange={(e) => pick(e.target.value)} aria-label="Theme" title="Light or dark theme">
      <option value="auto">◐ Auto</option>
      <option value="light">☀ Light</option>
      <option value="dark">☾ Dark</option>
    </select>
  );
}

function SongView({ song, current, prefs, settings, showPdf, onChord, actions, onTag, canEditNotes, onNotesSaved }) {
  const shown = shapeKey(current.key, current.capo); // the key the player reads
  const semis = semisBetween(song.key, shown);
  const compact = prefs.fit && song.kind === 'chart' && !showPdf && !!song.body;
  const hist = song.key_history || [];
  const usual = transposeKey(song.key, song.capo || 0);
  // Flag the last time it was played if that key differs from the key on screen now.
  const lastDiff = hist.find((h) => dayNum(h.date) <= todayNum() && h.key && h.set_id !== current.setId);
  const lastDiffShown = lastDiff && lastDiff.key !== current.key ? lastDiff : null;
  const metaRow = (
    <div className="meta">
      <span>Key <b>{current.key}</b>{current.key !== song.key && ` (written in ${song.key})`}</span>
      {lastDiffShown && <span className="keynote" title="Tap Song info for the full key history">last done in {lastDiffShown.key} · {shortDate(lastDiffShown.date)}</span>}
      {current.capo > 0 && <span className="capo">Capo {current.capo} · {shown} shapes</span>}
      {song.bpm && <span><b>{song.bpm}</b> bpm</span>}
      {song.time_sig && <span><b>{song.time_sig}</b></span>}
    </div>
  );
  const extras = (
    <>
      {(song.tags || []).length > 0 && <div className="tags">{song.tags.map((t) => <button key={t} className="tagchip" onClick={() => onTag?.(t)} title={`All songs about ${t}`}>{t}</button>)}</div>}
      {actions}
      <Listen song={song} />
      <SongNotes song={song} usual={usual} hist={hist} canEdit={canEditNotes} onSaved={onNotesSaved} />
    </>
  );
  return (
    <>
      {compact ? (
        <>
          <div className="songh compact">
            <h2>{song.title}</h2>
            {song.artist && <span className="writers">{song.artist}</span>}
            {metaRow}
          </div>
          <details className="songmore"><summary>Song info</summary>{extras}</details>
        </>
      ) : (
        <>
          <div className="songh"><h2>{song.title}</h2>{song.artist && <div className="writers">{song.artist}</div>}</div>
          {metaRow}
          {extras}
        </>
      )}
      {song.kind === 'pdf' || showPdf ? (
        song.pdf_key ? <PdfChart url={`/api/songs/${song.id}/pdf`} semis={semis} displayKey={shown} nashville={prefs.nash} zoom={prefs.zoom} showOriginal={prefs.orig} /> : <MissingChart song={song} />
      ) : (
        song.body ? <ChartBody body={song.body} semis={semis} keyName={shown} prefs={prefs} onChord={onChord} /> : <MissingChart song={song} />
      )}
      {prefs.chords && song.kind === 'chart' && !showPdf && (
        <ChordPanel names={chordsInBody(song.body, (c) => transposeChord(c, semis, shown, false))}
          sounding={chordsInBody(song.body, (c) => transposeChord(c, semisBetween(song.key, current.key), current.key, false))} capo={current.capo} />
      )}
      {(song.ccli_number || song.copyright) && (
        <div className="ccli">
          {song.copyright && <div>© {song.copyright}</div>}
          {song.ccli_number && <div>CCLI Song # {song.ccli_number}{settings.ccli_license ? ` · CCLI License # ${settings.ccli_license}` : ''}</div>}
        </div>
      )}
    </>
  );
}

// Notes for a song plus its key history: every set it was in and the key used, so a key change
// from earlier in the year is easy to spot the next time it comes up.
function SongNotes({ song, usual, hist, canEdit, onSaved }) {
  const [draft, setDraft] = useState(song.notes || '');
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => { setDraft(song.notes || ''); setEditing(false); }, [song.id, song.notes]);
  const changes = hist.filter((h) => h.key && h.key !== usual);
  const save = async () => {
    setBusy(true);
    try { await api('/api/songs/' + song.id, { method: 'PUT', body: { notesOnly: true, notes: draft } }); setEditing(false); onSaved?.(song.id); }
    catch (e) { alert(e.message); }
    setBusy(false);
  };
  return (
    <div className="songnotes">
      <div className="snhead"><b>Notes</b>{canEdit && !editing && <button className="linkish" onClick={() => setEditing(true)}>{song.notes ? 'Edit' : 'Add a note'}</button>}</div>
      {editing ? (
        <>
          <textarea rows={4} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Arrangement, who sings, intro/outro, why the key was changed…" />
          <div className="row"><button className="pri" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save note'}</button><button onClick={() => { setDraft(song.notes || ''); setEditing(false); }}>Cancel</button></div>
        </>
      ) : song.notes ? <p className="sntext">{song.notes}</p> : <p className="mut small">No notes yet.</p>}
      <div className="snhead"><b>Key history</b><span className="mut small">usual key {usual}{changes.length ? ` · changed ${changes.length} time${changes.length === 1 ? '' : 's'}` : ''}</span></div>
      {hist.length ? (
        <ul className="khist">
          {hist.map((h) => (
            <li key={h.set_id + h.date} className={h.key && h.key !== usual ? 'chg' : ''}>
              <span className="d">{shortDate(h.date)}{String(h.date).slice(0, 4) !== String(new Date().getFullYear()) ? ` ${String(h.date).slice(0, 4)}` : ''}</span>
              <span className="k">{h.key || usual}{h.capo ? ` · capo ${h.capo}` : ''}</span>
              <span className="mut">{h.name}{h.key && h.key !== usual ? ` — changed from ${usual}` : ''}</span>
            </li>
          ))}
        </ul>
      ) : <p className="mut small">Not in any setlist yet.</p>}
    </div>
  );
}

// Fit to page: find the largest text size and the column count (1-4) that show the whole song
// in the space left on screen, and redo it whenever the screen, song, key or view changes.
function useFitToPage(ref, on, deps) {
  const [fit, setFit] = useState(null); // { fs, cols, h } or null when off / can't fit
  useLayoutEffect(() => {
    const el = ref.current;
    if (!on || !el) { setFit(null); return; }
    const pane = el.closest('.scrollpane');
    if (!pane) return;
    let raf = 0;
    const measure = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const paneBox = pane.getBoundingClientRect();
        const top = el.getBoundingClientRect().top - paneBox.top + pane.scrollTop;
        const padB = parseFloat(getComputedStyle(pane).paddingTop) || 16;
        let after = 0; // keep the copyright/CCLI line on screen too
        for (let n = el.nextElementSibling; n; n = n.nextElementSibling) if (n.classList.contains('ccli')) after += n.offsetHeight + (parseFloat(getComputedStyle(n).marginTop) || 0);
        const H = Math.floor(pane.clientHeight - top - padB - after);
        const W = el.clientWidth;
        if (H < 160 || W < 200) { setFit(null); return; }
        const st = el.style, prev = { h: st.height, cc: st.columnCount, fs: st.getPropertyValue('--fs'), cf: st.columnFill };
        st.height = H + 'px'; st.columnFill = 'auto';
        const lines = [...el.querySelectorAll('.ln:not(.note)')];
        // Fits = nothing spills past the screen and no lyric line wraps onto a second row.
        const fits = (px) => {
          if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > H + 1) return false;
          const maxH = px * 2.75;
          for (const ln of lines) if (ln.offsetHeight > maxH) return false;
          return true;
        };
        const maxCols = Math.max(1, Math.min(4, Math.floor(W / 220)));
        let best = null;
        for (let c = 1; c <= maxCols; c++) {
          st.columnCount = String(c);
          let lo = 10, hi = 32, ok = 0;
          while (lo <= hi) {
            const mid = (lo + hi) >> 1;
            st.setProperty('--fs', mid + 'px');
            if (fits(mid)) { ok = mid; lo = mid + 1; } else hi = mid - 1;
          }
          // Bigger text wins; a second column must earn at least 2px to be worth splitting the song.
          if (ok && (!best || ok >= best.fs + (c > best.cols ? 3 : 0))) best = { fs: ok, cols: c, h: H };
        }
        st.height = prev.h; st.columnCount = prev.cc; st.columnFill = prev.cf;
        if (prev.fs) st.setProperty('--fs', prev.fs); else st.removeProperty('--fs');
        setFit(best);
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(pane);
    window.addEventListener('orientationchange', measure);
    if (document.fonts?.ready) document.fonts.ready.then(measure);
    pane.classList.add('fitting');
    return () => { cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener('orientationchange', measure); pane.classList.remove('fitting'); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, ...deps]);
  return fit;
}

function ChartBody({ body, semis, keyName, prefs, onChord }) {
  const sections = useMemo(() => parseChart(body), [body]);
  const ref = useRef(null);
  const fit = useFitToPage(ref, prefs.fit, [body, semis, keyName, prefs.lyr, prefs.nash, prefs.chords]);
  const style = fit ? { '--fs': fit.fs + 'px', height: fit.h + 'px', columnCount: fit.cols, columnFill: 'auto' } : { '--fs': prefs.fs + 'px' };
  const cls = 'sheet' + (fit ? ' fit' : prefs.two || prefs.fit ? ' two' : '') + (prefs.lyr ? ' lyr' : '');
  return (
    <div ref={ref} className={cls} style={style}>
      {sections.map((s, i) => (
        <div className="sec" key={i}>
          {s.label && <h3>{s.label}</h3>}
          {s.lines.map((l, j) => l.blank ? <div className="ln" key={j}>&nbsp;</div>
            : l.note !== undefined ? <div className="ln note" key={j}>{l.note}</div>
            : l.bars ? (
              <div className="ln barline chordonly" key={j}>
                {l.bars.map((b, k) => b.chord ? <span className="c" key={k} onClick={onChord ? () => onChord(transposeChord(b.chord.replace(/^\(|\)$/g, ''), semis, keyName, false)) : undefined}>{transposeChord(b.chord, semis, keyName, prefs.nash)}</span> : <span className="bm" key={k}>{b.mark}</span>)}
              </div>
            )
            : (
              <div className={'ln' + (l.chordOnly ? ' chordonly' : '')} key={j}>
                {l.segs.map((g, k) => (
                  <span className="seg" key={k}>
                    <span className="c" onClick={g.chord && onChord ? () => onChord(transposeChord(g.chord.replace(/^\(|\)$/g, ''), semis, keyName, false)) : undefined}>{g.chord ? transposeChord(g.chord, semis, keyName, prefs.nash) : ''}</span>
                    <span>{g.text || (l.chordOnly ? ' ' : '')}</span>
                  </span>
                ))}
              </div>
            ))}
        </div>
      ))}
    </div>
  );
}

function SongEditor({ draft, setDraft, onSave, onCancel, onDelete, say, leader }) {
  const f = (k) => (e) => setDraft({ ...draft, [k]: e.target.value });
  const [uploading, setUploading] = useState(false);
  const [pdfFile, setPdfFile] = useState(null);
  const convert = async () => {
    try {
      say('Reading the PDF…');
      const buf = pdfFile ? await pdfFile.arrayBuffer() : await (await fetch(`/api/songs/${draft.id}/pdf`)).arrayBuffer();
      const r = await pdfToChart(buf, pdfFile?.name || draft.pdf_name || '');
      if (r.scanned) { say('This PDF is a scanned image, so there’s no text to convert. Keep it as a PDF.'); return; }
      const m = r.meta;
      setDraft((d) => ({
        ...d, kind: 'chart', body: r.body,
        title: d.title && d.title !== (pdfFile?.name || '').replace(/\.pdf$/i, '') ? d.title : m.title || d.title,
        artist: d.artist || m.artist || '', ccli_number: d.ccli_number || m.ccli_number || '', copyright: d.copyright || m.copyright || '',
        key: m.key && !m.keyGuessed ? m.key : d.key === 'G' && m.key ? m.key : d.key,
      }));
      say(m.keyGuessed ? 'Converted. Check the key — I guessed it from the first chord.' : 'Converted. Give the chord placement a quick look, then Save.');
    } catch (e) { say('Couldn’t read that PDF'); }
  };
  const isRequest = draft.status === 'requested';
  const upload = async (file) => {
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData(); fd.append('file', file);
      const r = await api('/api/upload', { method: 'POST', body: fd });
      setPdfFile(file);
      setDraft((d) => ({ ...d, ...r, kind: 'pdf', title: d.title || file.name.replace(/\.pdf$/i, '') }));
      say('PDF uploaded — tap Convert to chart for the best view');
    } catch (e) { say(e.message); }
    setUploading(false);
  };
  const importChordPro = () => {
    const meta = readDirectives(draft.body);
    const keys = Object.keys(meta);
    if (!keys.length) { say('No {title:}, {key:} or {ccli:} lines found'); return; }
    setDraft({ ...draft, ...meta });
    say('Filled in ' + keys.join(', '));
  };
  return (
    <>
      <div className="bar">
        <button className="back" onClick={onCancel}>‹ Back</button>
        <strong style={{ marginRight: 'auto' }}>{draft.id ? 'Edit song' : isRequest ? 'Request a song' : draft.scope === 'personal' ? 'New song in My library' : 'New song'}</strong>
        <button onClick={onCancel}>Cancel</button>
        {onDelete && <button onClick={onDelete}>Delete</button>}
        <button className="pri" onClick={onSave} disabled={uploading}>{isRequest && !draft.id ? 'Send request' : 'Save'}</button>
      </div>
      <div className="form">
        {draft.scope === 'personal' && <p className="hint">Only you can see songs in My library.{draft.linked_song_id ? ' This is your version of a team song — when it comes up in a set, you’ll see yours (tap Team version to switch).' : ''}</p>}
        {isRequest && !leader && <p className="hint">Your request goes to the New songs list for the leaders to review. A title and a link is enough; a chart or PDF helps.</p>}
        <div className="row">
          <label>Title<input value={draft.title || ''} onChange={f('title')} /></label>
          <label>Written by<input value={draft.artist || ''} onChange={f('artist')} placeholder="Songwriters" /></label>
        </div>
        <div className="row">
          <label>Original key<select value={draft.key} onChange={f('key')}>{ALL_KEYS.map((k) => <option key={k}>{k}</option>)}</select></label>
          <label>BPM<input inputMode="numeric" value={draft.bpm || ''} onChange={f('bpm')} /></label>
          <label>Time<input value={draft.time_sig || ''} onChange={f('time_sig')} placeholder="4/4" /></label>
          <label>CCLI Song #<input inputMode="numeric" value={draft.ccli_number || ''} onChange={f('ccli_number')} /></label>
        </div>
        <div className="row">
          <label>Copyright line<input value={draft.copyright || ''} onChange={f('copyright')} placeholder="2019 Publisher Name" /></label>
          <label>Reference link (YouTube, Spotify)<input type="url" value={draft.reference_url || ''} onChange={f('reference_url')} placeholder="https://" /></label>
        </div>
        <div className="row">
          <label>Usual capo<select value={draft.capo || 0} onChange={(e) => setDraft({ ...draft, capo: Number(e.target.value) })}>{Array.from({ length: 10 }, (_, i) => <option key={i} value={i}>{i ? 'Capo ' + i : 'No capo'}</option>)}</select></label>
        </div>
        <div className="tagedit">
          <div className="grp" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <span className="mut small">Sermon themes {draft.tags?.length ? `(${draft.tags.length})` : ''}</span>
            <button onClick={() => { const t = suggestTags(draft); setDraft({ ...draft, tags: [...new Set([...(draft.tags || []), ...t])].slice(0, 8) }); say(t.length ? 'Suggested: ' + t.join(', ') : 'No clear themes found — pick some below'); }}>Suggest from lyrics</button>
          </div>
          <div className="tags">
            {[...new Set([...ALL_TAGS, ...(draft.tags || [])])].map((t) => {
              const on = (draft.tags || []).includes(t);
              return <button key={t} className={'tagchip' + (on ? ' on' : '')} aria-pressed={on} onClick={() => setDraft({ ...draft, tags: on ? draft.tags.filter((x) => x !== t) : [...(draft.tags || []), t] })}>{t}</button>;
            })}
          </div>
          <input placeholder="Add your own theme and press Enter" onKeyDown={(e) => { if (e.key === 'Enter' && e.target.value.trim()) { e.preventDefault(); setDraft({ ...draft, tags: [...new Set([...(draft.tags || []), e.target.value.trim()])] }); e.target.value = ''; } }} />
        </div>
        <div className="row">
          <label>Spotify link<input type="url" value={draft.spotify_url || ''} onChange={f('spotify_url')} placeholder="https://open.spotify.com/track/…" /></label>
          <label>Apple Music link<input type="url" value={draft.apple_url || ''} onChange={f('apple_url')} placeholder="https://music.apple.com/…" /></label>
          <label>YouTube link<input type="url" value={draft.youtube_url || ''} onChange={f('youtube_url')} placeholder="https://www.youtube.com/watch?v=…" /></label>
        </div>
        <p className="mut small" style={{ margin: 0 }}>In Spotify or Apple Music: Share → Copy Link, then paste. With a link saved, the song plays right on its page.</p>
        {isRequest && <label>Why this song? (optional)<input value={draft.request_note || ''} onChange={f('request_note')} /></label>}
        <div className="seg-toggle" role="group" aria-label="Chart type">
          <button className={draft.kind === 'chart' ? 'on' : ''} onClick={() => setDraft({ ...draft, kind: 'chart' })}>Type or paste chart</button>
          <button className={draft.kind === 'pdf' ? 'on' : ''} onClick={() => setDraft({ ...draft, kind: 'pdf' })}>Upload PDF</button>
        </div>
        {draft.kind === 'pdf' ? (
          <>
            <label>PDF chart (up to 4 MB)<input type="file" accept="application/pdf,.pdf" onChange={(e) => upload(e.target.files?.[0])} /></label>
            {uploading && <p className="mut">Uploading…</p>}
            {draft.pdf_name && <p className="mut">Current file: <b>{draft.pdf_name}</b></p>}
            {draft.pdf_key && <div className="grp"><button className="pri" onClick={convert}>Convert to chart (recommended)</button></div>}
            {draft.pdf_key && <p className="hint">Converting turns the PDF’s chords and lyrics into a typed chart: stage view, two columns, perfect transposing and capo. Works for chord charts and lead sheets that contain real text. The original PDF stays attached — tap <b>Original PDF</b> on the song to see it.</p>}
            <p className="hint">Set <b>Original key</b> to the key the PDF is written in, so transposing lands right. Chord changes work on PDFs with real text, like SongSelect or PraiseCharts downloads; scanned paper charts show as-is.</p>
          </>
        ) : (
          <>
            <p className="hint">Chords in brackets before the syllable: <b>[G]Amazing [G7]grace</b>. Sections: <b>Verse 1:</b>, <b>Chorus:</b> or <b>{'{Bridge}'}</b>. A line starting with <b>#</b> is a band note. From SongSelect, download <b>ChordPro</b> and paste it here, then tap Fill details.</p>
            {draft.pdf_key && <p className="mut small">Converted from <b>{draft.pdf_name}</b> — the original PDF stays attached.</p>}
            <label>Chart<textarea spellCheck={false} value={draft.body || ''} onChange={f('body')} /></label>
            <div className="grp">
              <button onClick={importChordPro}>Fill details from ChordPro</button>
              <button onClick={() => { setDraft({ ...draft, body: chordsOverLyricsToInline(draft.body || '') }); say('Converted — check chord placement'); }}>Convert chords-over-lyrics</button>
            </div>
          </>
        )}
      </div>
    </>
  );
}

function SetEditor({ setData, setSetData, songs, leader, say, onBack, onPlay, onSaveOffline, onDeleted, onSaved }) {
  const [dirty, setDirty] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const upd = (patch) => { setSetData({ ...setData, ...patch }); setDirty(true); };
  const items = setData.items;
  const move = (i, d) => { const a = [...items]; [a[i], a[i + d]] = [a[i + d], a[i]]; upd({ items: a }); };
  const save = async (extra = {}) => {
    try {
      await api('/api/sets/' + setData.id, { method: 'PUT', body: { ...setData, ...extra } });
      setSetData({ ...setData, ...extra }); setDirty(false); onSaved(); say(extra.published ? 'Posted to the team' : 'Saved');
    } catch (e) { say(e.message); }
  };
  return (
    <>
      <div className="bar">
        <button className="back" onClick={onBack}>‹ Back</button>
        <strong style={{ marginRight: 'auto' }}>{setData.name}</strong>
        {leader && <button onClick={() => confirmDel ? api('/api/sets/' + setData.id, { method: 'DELETE' }).then(onDeleted).catch((e) => say(e.message)) : setConfirmDel(true)}>{confirmDel ? 'Tap again to delete' : 'Delete'}</button>}
        <button onClick={onSaveOffline}>Save offline</button>
        {leader && dirty && <button onClick={() => save()}>Save</button>}
        {leader && !setData.published && <button onClick={() => save({ published: true })}>Post to team</button>}
        {items.length > 0 && <button className="pri" onClick={() => { if (dirty) save(); onPlay(0); }}>Open set</button>}
      </div>
      <div className="form">
        <div className="row">
          <label>Name<input value={setData.name || ''} onChange={(e) => upd({ name: e.target.value })} disabled={!leader} /></label>
          <label>Service date<input type="date" value={String(setData.service_date || '').slice(0, 10)} onChange={(e) => upd({ service_date: e.target.value })} disabled={!leader} /></label>
        </div>
        <label>Notes for the team<input value={setData.notes || ''} onChange={(e) => upd({ notes: e.target.value })} disabled={!leader} /></label>
        {setData.published ? <p className="mut small">Posted — the team can see this set.</p> : <p className="mut small">Draft — only leaders can see it until you tap Post to team.</p>}
        <div className="setrows">
          {items.map((it, i) => (
            <div className="setrow" key={it.id || i}>
              <span className="n">{i + 1}</span>
              <span className="t">{it.title}{it.kind === 'pdf' && <span className="tag">PDF</span>}{(() => { const s = songs.find((x) => x.id === it.song_id); const k = it.key || it.song_key; if (!s || !k) return null; const u = usualKey(s); const lu = s.last_use; return k !== u ? <span className="keynote" title="This set uses a different key than the song's usual key">usually {u}{lu?.key && lu.set_id !== setData.id && lu.key !== u ? ` · last ${lu.key} ${shortDate(lu.date)}` : ''}</span> : lu?.key && lu.key !== u ? <span className="keynote" title="Last time it was played in a different key">last time {lu.key} ({shortDate(lu.date)})</span> : null; })()}</span>
              <select aria-label="Key" value={it.key || it.song_key} disabled={!leader} onChange={(e) => upd({ items: items.map((x, j) => j === i ? { ...x, key: e.target.value } : x) })}>{ALL_KEYS.map((k) => <option key={k}>{k}</option>)}</select>
              <select aria-label="Capo" value={it.capo || 0} disabled={!leader} onChange={(e) => upd({ items: items.map((x, j) => j === i ? { ...x, capo: Number(e.target.value) } : x) })}>{Array.from({ length: 10 }, (_, c) => <option key={c} value={c}>{c ? 'Capo ' + c : 'No capo'}</option>)}</select>
              {leader && <><button aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>↑</button><button aria-label="Move down" disabled={i === items.length - 1} onClick={() => move(i, 1)}>↓</button><button aria-label="Remove" onClick={() => upd({ items: items.filter((_, j) => j !== i) })}>✕</button></>}
              <button onClick={() => { if (dirty) save(); onPlay(i); }}>Open</button>
            </div>
          ))}
          {items.length === 0 && <p className="hint">No songs yet.</p>}
        </div>
        {leader && <AddToSet songs={songs} items={items} setDate={String(setData.service_date || '').slice(0, 10)} setId={setData.id} onAdd={(s) => upd({ items: [...items, { song_id: s.id, title: s.title, song_key: s.key, key: lastKey(s), capo: s.last_use?.key ? (s.last_use.capo || 0) : (s.capo || 0), kind: s.kind }] })} />}
      </div>
    </>
  );
}

function Team({ say, me }) {
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState({ email: '', name: '', role: 'musician' });
  const load = () => api('/api/members').then(setRows).catch((e) => say(e.message));
  useEffect(() => { load(); }, []); // eslint-disable-line
  const add = async (e) => {
    e.preventDefault();
    try {
      const r = await api('/api/members', { method: 'POST', body: form });
      setForm({ email: '', name: '', role: 'musician' }); load();
      say(r?.account === 'ready'
        ? 'Added. Tell them to open the site, tap "Set up your account", and use this email.'
        : 'Added to the team, but their sign-in account could not be created yet. Ask Brandon to check the NEON_API_KEY setting.');
    } catch (x) { say(x.message); }
  };
  return (
    <div className="form">
      <h2 className="brand" style={{ fontSize: 30 }}>Team</h2>
      <p className="mut">Only people on this list can create an account. <b>Leaders</b> edit songs and setlists and can lead. <b>Musicians</b> view, follow and request songs. <b>Admins</b> also manage the team and settings.</p>
      <form className="row" onSubmit={add}>
        <label>Email<input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
        <label>Name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
        <label>Role<select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}><option value="musician">Musician</option><option value="leader">Leader</option><option value="admin">Admin</option></select></label>
        <button className="pri" style={{ alignSelf: 'end' }}>Add</button>
      </form>
      <table className="stack">
        <thead><tr><th>Name</th><th>Email</th><th>Role</th><th></th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.email}>
              <td data-l="Name">{r.name}</td><td data-l="Email">{r.email}</td>
              <td data-l="Role"><select value={r.role} disabled={r.email === me.email} onChange={async (e) => { await api('/api/members', { method: 'POST', body: { ...r, role: e.target.value } }).catch((x) => say(x.message)); load(); }}><option value="musician">Musician</option><option value="leader">Leader</option><option value="admin">Admin</option></select></td>
              <td>{r.email !== me.email && <button onClick={async () => { await api('/api/members', { method: 'DELETE', body: { email: r.email } }).catch((x) => say(x.message)); load(); }}>Remove</button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Settings({ say, onSaved }) {
  const [s, setS] = useState(null);
  useEffect(() => { api('/api/settings').then(setS).catch((e) => say(e.message)); }, []); // eslint-disable-line
  if (!s) return <p className="empty">Loading…</p>;
  const save = async (test) => {
    try { await api('/api/settings', { method: 'PUT', body: { ...s, test_slack: test } }); onSaved({ church_name: s.church_name, ccli_license: s.ccli_license, live_enabled: s.live_enabled }); say(test ? 'Saved — check Slack for a test message' : 'Saved'); } catch (e) { say(e.message); }
  };
  return (
    <div className="form">
      <h2 className="brand" style={{ fontSize: 30 }}>Settings</h2>
      <div className="row">
        <label>Church name<input value={s.church_name || ''} onChange={(e) => setS({ ...s, church_name: e.target.value })} /></label>
        <label>CCLI License #<input inputMode="numeric" value={s.ccli_license || ''} onChange={(e) => setS({ ...s, ccli_license: e.target.value })} /></label>
      </div>
      <label className="check"><input type="checkbox" checked={!!s.live_enabled} onChange={(e) => setS({ ...s, live_enabled: e.target.checked })} /> Turn on Lead / Follow (a leader drives the set and everyone’s screen follows)</label>
      <label>Slack incoming webhook URL<input value={s.slack_webhook || ''} onChange={(e) => setS({ ...s, slack_webhook: e.target.value })} placeholder="https://hooks.slack.com/services/…" /></label>
      <p className="hint">Posts to Slack when someone requests a song and when a setlist is posted. In Slack: Apps → Incoming Webhooks → Add to a channel, then paste the URL here.</p>
      <div className="grp"><button className="pri" onClick={() => save(false)}>Save</button><button onClick={() => save(true)} disabled={!s.slack_webhook}>Save and send Slack test</button></div>
    </div>
  );
}

function Report() {
  const y = new Date().getFullYear();
  const [from, setFrom] = useState(`${y}-01-01`);
  const [to, setTo] = useState(todayISO());
  const [rows, setRows] = useState(null);
  useEffect(() => { api(`/api/report?format=json&from=${from}&to=${to}`).then(setRows).catch(() => setRows([])); }, [from, to]);
  return (
    <div className="form">
      <h2 className="brand" style={{ fontSize: 30 }}>CCLI usage report</h2>
      <p className="mut">Songs used in setlists with a service date in this range. Use it for your CCLI reporting; download the CSV to keep a copy.</p>
      <div className="row">
        <label>From<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label>To<input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <a href={`/api/report?from=${from}&to=${to}`} style={{ alignSelf: 'end' }}><button className="pri" style={{ width: '100%' }}>Download CSV</button></a>
      </div>
      <table>
        <thead><tr><th>Song</th><th>CCLI #</th><th>Times</th><th>Last used</th></tr></thead>
        <tbody>
          {(rows || []).map((r, i) => <tr key={i}><td>{r.title}<div className="mut small">{r.artist}</div></td><td>{r.ccli_number || <span className="mut">missing</span>}</td><td>{r.times}</td><td>{fmtDate(r.last_used)}</td></tr>)}
          {rows && rows.length === 0 && <tr><td colSpan={4} className="mut">No songs used in this range yet.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

function Listen({ song }) {
  const [open, setOpen] = useState(false);
  const urls = searchUrls(song);
  const embed = embedFor(song);
  const canEmbed = !(typeof window !== 'undefined' && window.__WS_DEMO);
  return (
    <div className="listen">
      <span className="mut small">Listen</span>
      <a className="lbtn sp" href={urls.spotify} target="_blank" rel="noreferrer">Spotify</a>
      <a className="lbtn am" href={urls.apple} target="_blank" rel="noreferrer">Apple Music</a>
      <a className="lbtn yt" href={urls.youtube} target="_blank" rel="noreferrer">YouTube</a>
      {embed && canEmbed && <button className={'lbtn' + (open ? ' on' : '')} onClick={() => setOpen(!open)}>{open ? 'Hide player' : '▶ Play here'}</button>}
      {!(song.spotify_url || song.apple_url || song.youtube_url) && <span className="mut small">searches by title</span>}
      {open && embed && (
        <div className={'player ' + embed.kind}>
          <iframe title={`${song.title} player`} src={embed.src} style={embed.height ? { height: embed.height } : undefined}
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy" />
        </div>
      )}
    </div>
  );
}

function BulkImport({ say, existing, onDone }) {
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState('');
  const buffers = useRef({});
  // Match on the title with punctuation ignored. A matching song that has no chart yet gets filled in.
  const byTitle = useMemo(() => { const m = new Map(); existing.forEach((s) => m.set(normTitle(s.title), s)); return m; }, [existing]);
  const have = useMemo(() => ({ has: (t) => byTitle.has(normTitle(t)) }), [byTitle]);
  const matchOf = (t) => byTitle.get(normTitle(t));
  const modeOf = (r) => { const m = matchOf(r.title); if (!m) return 'new'; return !m.has_body && !m.has_pdf ? 'fill' : r.kind === 'pdf' || !m.has_pdf ? 'attach' : 'dupe'; };
  const prep = (x) => { const mode = modeOf(x); return { ...x, include: mode !== 'dupe' }; };
  const addFiles = async (files) => {
    const list = [...files];
    for (const f of list) {
      try {
        if (/\.pdf$/i.test(f.name) || f.type === 'application/pdf') {
          setBusy(`Reading ${f.name}…`);
          const { songs, buffer } = await splitPdf(f, (m) => setBusy(`${f.name}: ${m}`));
          buffers.current[f.name] = buffer;
          setRows((r) => [...r, ...songs.map(prep)]);
        } else if (/\.(cho|chordpro|chopro|pro|crd|txt|onsong)$/i.test(f.name)) {
          const song = await readTextChart(f);
          setRows((r) => [...r, prep(song)]);
        } else say(`Skipped ${f.name}: PDF or ChordPro/text files only`);
      } catch (e) { say(`Couldn’t read ${f.name}`); }
    }
    setBusy('');
  };
  const upd = (id, patch) => setRows((r) => r.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const chosen = rows.filter((r) => r.include);
  const run = async () => {
    let done = 0, failed = 0;
    for (const r of chosen) {
      setBusy(`Adding ${done + 1} of ${chosen.length}: ${r.title}`);
      try {
        let pdf = {};
        const buf = buffers.current[r.source];
        if (buf && r.pages) {
          const blob = await slicePdf(buf, r.pages);
          if (blob.size < 4 * 1024 * 1024) {
            const fd = new FormData();
            fd.append('file', new File([blob], `${r.title.replace(/[^\w\s-]/g, '').trim() || 'song'}.pdf`, { type: 'application/pdf' }));
            pdf = await api('/api/upload', { method: 'POST', body: fd });
          }
        }
        const mode = modeOf(r);
        const m = matchOf(r.title);
        if (mode === 'fill' || mode === 'attach') {
          // keep the existing song's title, key, capo and tags; add the chart and/or original PDF
          const cur = await api('/api/songs/' + m.id);
          const fillChart = mode === 'fill' && r.kind === 'chart' && r.body;
          await api('/api/songs/' + m.id, { method: 'PUT', body: { ...cur, ...pdf,
            kind: fillChart || cur.body ? 'chart' : 'pdf', body: fillChart ? r.body : cur.body,
            artist: cur.artist || r.artist, ccli_number: cur.ccli_number || r.ccli_number, copyright: cur.copyright || r.copyright,
            tags: cur.tags?.length ? cur.tags : r.tags, status: cur.status } });
        } else {
          await api('/api/songs', { method: 'POST', body: { title: r.title, artist: r.artist, key: r.key, capo: r.capo, tags: r.tags, ccli_number: r.ccli_number, copyright: r.copyright, bpm: r.bpm, time_sig: r.time_sig, kind: r.kind === 'chart' ? 'chart' : 'pdf', body: r.body, ...pdf, status: 'library' } });
        }
        done++;
      } catch { failed++; }
    }
    setBusy('');
    say(`Added ${done} song${done === 1 ? '' : 's'}${failed ? ` — ${failed} failed, try those again` : ''}`);
    if (done) { setRows((r) => r.filter((x) => !x.include)); onDone(); }
  };
  const label = { ok: 'Ready', check: 'Check', pdf: 'Keep as PDF', scanned: 'Scanned — PDF' };
  return (
    <div className="form wide">
      <h2 className="brand" style={{ fontSize: 30 }}>Import songs</h2>
      <p className="mut">Drop in one big PDF of your songs, separate PDFs, or ChordPro/text files from SongSelect. Each song is split out and converted to a chart; you review the list before anything is added. The original pages stay attached to each song.</p>
      <label className="drop" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files); }}>
        <span><b>Choose files</b> or drop them here</span>
        <input type="file" multiple accept=".pdf,.cho,.chordpro,.chopro,.pro,.crd,.txt,.onsong,application/pdf,text/plain" onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
      </label>
      {busy && <p className="hint" role="status">{busy}</p>}
      {rows.length > 0 && (
        <>
          <div className="grp" style={{ flexWrap: 'wrap' }}>
            <strong style={{ marginRight: 'auto' }}>{rows.length} songs found · {chosen.length} selected</strong>
            <button onClick={() => setRows((r) => r.map((x) => ({ ...x, include: modeOf(x) !== 'dupe' })))}>Skip complete duplicates</button>
            <button onClick={() => setRows([])}>Clear</button>
            <button className="pri" disabled={!chosen.length || !!busy} onClick={run}>Import {chosen.length}</button>
          </div>
          <table className="stack imp">
            <thead><tr><th></th><th>Title</th><th>Key</th><th>Result</th><th>Themes</th><th>From</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className={r.include ? '' : 'off'}>
                  <td data-l="Add"><input type="checkbox" checked={r.include} onChange={(e) => upd(r.id, { include: e.target.checked })} aria-label={`Add ${r.title}`} /></td>
                  <td data-l="Title"><input value={r.title} onChange={(e) => upd(r.id, { title: e.target.value })} />{{ fill: <span className="tag fill">Fills in existing song</span>, attach: <span className="tag">Attaches PDF to existing song</span>, dupe: <span className="tag">Already in library</span> }[modeOf(r)]}</td>
                  <td data-l="Key"><select value={r.key} onChange={(e) => upd(r.id, { key: e.target.value })}>{ALL_KEYS.map((k) => <option key={k}>{k}</option>)}</select></td>
                  <td data-l="Result"><span className={'res ' + r.status}>{label[r.status]}</span>{r.chords ? <span className="mut small"> · {r.chords} chords{r.leadSheet ? ' · lead sheet' : ''}</span> : null}{[...(r.issues || []), ...(r.notes || [])].length > 0 && <div className="mut small">{[...(r.issues || []), ...(r.notes || [])].join(' · ')}</div>}</td>
                  <td data-l="Themes" className="small">{(r.tags || []).join(', ') || <span className="mut">—</span>}</td>
                  <td data-l="From" className="mut small">{r.source}{r.pages ? ` · p${r.pages[0] + 1}${r.pages.length > 1 ? '–' + (r.pages[r.pages.length - 1] + 1) : ''}` : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mut small">Themes are suggested from the lyrics and can be changed on each song later. “Fills in existing song” adds the chart and original PDF to a song already in your library, keeping its key, capo and themes. “Check” means give the chart a quick look. “Keep as PDF” songs had no readable chords and are added as PDFs.</p>
        </>
      )}
    </div>
  );
}

function SongActions({ song, songs, me, leader, onCopy, onShare, onUpdateTeam, onOpen, onApprove, onDecline, onMove, onDelete, listEntry, onAddToSet }) {
  const [confirm, setConfirm] = useState('');
  useEffect(() => setConfirm(''), [song.id]);
  const inSets = listEntry?.set_count || 0;
  const myCopy = song.scope === 'shared' ? songs.find((x) => x.scope === 'personal' && x.linked_song_id === song.id) : null;
  const team = song.scope === 'personal' && song.linked_song_id ? songs.find((x) => x.id === song.linked_song_id) : null;
  return (
    <div className="actions">
      <a className="lbtn ss" href={songSelectUrl(song)} target="_blank" rel="noreferrer" title="Open this song in SongSelect">SongSelect</a>
      <span className={'where ' + song.scope}>{song.scope === 'personal' ? 'My library' : song.status === 'requested' ? 'New song request' : 'Team library'}</span>
      {song.scope === 'shared' && song.status === 'library' && leader && <button className="pri" onClick={onAddToSet}>Add to setlist</button>}
      {song.scope === 'shared' && song.status === 'requested' && leader && <><button className="pri" onClick={onApprove}>Add to team library</button><button onClick={onDecline}>Decline</button></>}
      {song.scope === 'shared' && song.status === 'library' && (myCopy
        ? <button onClick={() => onOpen(myCopy.id, 'mine')}>Open my copy</button>
        : <button onClick={onCopy}>Copy to my library</button>)}
      {song.scope === 'shared' && song.status === 'requested' && <button onClick={onCopy}>Copy to my library</button>}
      {song.scope === 'personal' && !song.linked_song_id && <button onClick={onShare}>{leader ? 'Move to team library' : 'Suggest to team'}</button>}
      {team && <button onClick={() => onOpen(team.id, 'team')}>Open team version</button>}
      {team && leader && <button onClick={onUpdateTeam} title="Replace the team’s chart with your copy">Update team version</button>}
      {song.scope === 'shared' && song.status === 'library' && leader && !myCopy && (
        <button onClick={() => (inSets ? onMove() : confirm === 'move' ? onMove() : setConfirm('move'))} title="Take it out of the team library and keep it as your own">
          {confirm === 'move' ? 'Tap again: team won’t see it' : 'Move to my library'}
        </button>
      )}
      {song.scope === 'shared' && leader && (
        <button className={confirm === 'delete' ? 'pri' : ''} onClick={() => (confirm === 'delete' ? onDelete() : setConfirm('delete'))}>
          {confirm === 'delete' ? (inSets ? `Tap again: also removes it from ${inSets} setlist${inSets === 1 ? '' : 's'}` : 'Tap again to delete for everyone') : 'Delete from team'}
        </button>
      )}
    </div>
  );
}

// Metronome: click on beat 1 accented, light flashes on every beat. Sound can be turned off (flash only).
function Metronome({ bpm: songBpm, timeSig, click, setClick }) {
  const initial = Math.min(240, Math.max(30, parseInt(songBpm, 10) || 72));
  const [bpm, setBpm] = useState(initial);
  const [on, setOn] = useState(false);
  const [beat, setBeat] = useState(-1);
  const [menu, setMenu] = useState(false);
  const beats = Math.max(1, Math.min(12, parseInt(String(timeSig || '4/4').split('/')[0], 10) || 4));
  const ctxRef = useRef(null);
  const clickRef = useRef(click);
  clickRef.current = click;
  useEffect(() => {
    if (!on) { setBeat(-1); return; }
    let ctx = ctxRef.current;
    try { if (!ctx) ctx = ctxRef.current = new (window.AudioContext || window.webkitAudioContext)(); ctx.resume?.(); } catch { ctx = null; }
    const spb = 60 / bpm;
    let n = 0;
    let next = ctx ? ctx.currentTime + 0.06 : performance.now() / 1000 + 0.06;
    const timers = [];
    const tick = setInterval(() => {
      const now = ctx ? ctx.currentTime : performance.now() / 1000;
      while (next < now + 0.12) {
        const b = n % beats;
        if (ctx && clickRef.current) {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.frequency.value = b === 0 ? 1500 : 1000;
          g.gain.setValueAtTime(0.0001, next);
          g.gain.exponentialRampToValueAtTime(b === 0 ? 0.6 : 0.35, next + 0.002);
          g.gain.exponentialRampToValueAtTime(0.0001, next + 0.05);
          o.connect(g).connect(ctx.destination);
          o.start(next); o.stop(next + 0.06);
        }
        const delay = Math.max(0, (next - now) * 1000);
        timers.push(setTimeout(() => setBeat(b), delay));
        n++; next += spb;
      }
    }, 25);
    return () => { clearInterval(tick); timers.forEach(clearTimeout); };
  }, [on, bpm, beats]);
  useEffect(() => () => { try { ctxRef.current?.close(); } catch {} }, []);
  return (
    <div className="metro grp">
      <button className={on ? 'on' : ''} onClick={() => setOn(!on)} aria-pressed={on} title={on ? 'Stop metronome' : 'Start metronome'}>
        <span className={'mdot' + (beat === 0 ? ' one' : beat > 0 ? ' hit' : '')} key={on ? beat + ':' + Date.now() : 'off'} /> ♩ {bpm}
      </button>
      <button className="iconBtn" onClick={() => setMenu(!menu)} aria-label="Metronome settings" aria-expanded={menu}>▾</button>
      {menu && (
        <div className="mmenu">
          <div className="grp"><button onClick={() => setBpm((b) => Math.max(30, b - 1))} aria-label="Slower">−</button>
            <input type="number" inputMode="numeric" min="30" max="240" value={bpm} onChange={(e) => setBpm(Math.min(240, Math.max(30, +e.target.value || 30)))} aria-label="Beats per minute" />
            <button onClick={() => setBpm((b) => Math.min(240, b + 1))} aria-label="Faster">+</button></div>
          <label className="check"><input type="checkbox" checked={click} onChange={(e) => setClick(e.target.checked)} /> Click sound (off = flash only)</label>
          <span className="mut small">{beats} beats per bar{songBpm ? '' : ' · set the song’s BPM in Edit to save it'}</span>
        </div>
      )}
    </div>
  );
}

const INSTRUMENTS = [['guitar', 'Guitar'], ['piano', 'Piano'], ['bass', 'Bass'], ['ukulele', 'Ukulele'], ['mandolin', 'Mandolin'], ['violin', 'Violin']];

function ChordPanel({ names, sounding, capo }) {
  const [inst, setInst] = useState(() => { try { return localStorage.getItem('ws-inst') || 'guitar'; } catch { return 'guitar'; } });
  useEffect(() => { try { localStorage.setItem('ws-inst', inst); } catch {} }, [inst]);
  if (!names.length) return null;
  // Only guitar reads capo shapes; everyone else plays the chords as they sound.
  const list = inst === 'guitar' || !sounding || sounding.length !== names.length ? names : sounding;
  const capoNote = capo ? (inst === 'guitar' ? ` · capo ${capo} shapes` : ' · real chords (no capo)') : '';
  return (
    <section className="chordpanel" aria-label="How to play the chords in this song">
      <div className="cphead">
        <h3>Chords in this song{capoNote}</h3>
        <div className="seg-toggle cpinst" role="group" aria-label="Instrument">
          {INSTRUMENTS.map(([k, l]) => <button key={k} className={inst === k ? 'on' : ''} onClick={() => setInst(k)}>{l}</button>)}
        </div>
      </div>
      {inst === 'violin' && <p className="cpnote cphelp">First position. Numbers are fingers (0 = open string). The highlighted pair is an easy double stop.</p>}
      {inst === 'bass' && <p className="cpnote cphelp">R = root, 5 = fifth, 8 = octave, 3 = third. Playing just the root is always safe.</p>}
      <div className="cpgrid">
        {list.map((n) => <ChordCard key={n + inst} name={n} inst={inst} />)}
      </div>
    </section>
  );
}

function ChordCard({ name, inst }) {
  const voicings = useMemo(() => (inst === 'guitar' ? guitarVoicings(name) : inst === 'ukulele' || inst === 'mandolin' ? fourStringVoicings(name, inst) : []), [name, inst]);
  const [i, setI] = useState(0);
  const v = voicings[i];
  let body;
  if (inst === 'piano') body = <PianoDiagram name={name} />;
  else if (inst === 'bass') body = <BassDiagram name={name} />;
  else if (inst === 'violin') body = <ViolinDiagram name={name} />;
  else body = v ? (
    <>
      <FretDiagram frets={v.frets} strings={inst === 'guitar' ? null : inst === 'ukulele' ? ['G', 'C', 'E', 'A'] : ['G', 'D', 'A', 'E']} />
      <div className="cpvar">
        {voicings.length > 1 && <button aria-label="Previous shape" onClick={() => setI((i - 1 + voicings.length) % voicings.length)}>‹</button>}
        <span>{v.label}{voicings.length > 1 ? ` · ${i + 1}/${voicings.length}` : ''}</span>
        {voicings.length > 1 && <button aria-label="Next shape" onClick={() => setI((i + 1) % voicings.length)}>›</button>}
      </div>
      {v.bassNote && <div className="cpnote">+ {v.bassNote} in the bass</div>}
    </>
  ) : <div className="cpnote">No diagram</div>;
  return (
    <div className="cpcard" id={'chord-' + name}>
      <div className="cpname">{name}</div>
      {body}
    </div>
  );
}

// Fretted chord box for guitar (6 strings), ukulele and mandolin (4).
function FretDiagram({ frets, strings }) {
  const n = frets.length;
  const played = frets.filter((f) => f > 0);
  const max = Math.max(0, ...played);
  const base = max <= 4 ? 1 : Math.min(...played);
  const W = 96, top = 22, fh = 18, rows = 5;
  const sw = n === 6 ? 13.6 : 20, left = (W - sw * (n - 1)) / 2 - (n === 6 ? 0 : 4);
  const H = strings ? 130 : 118;
  const x = (s) => left + s * sw;
  const counts = {};
  played.forEach((f) => { counts[f] = (counts[f] || 0) + 1; });
  const low = played.length ? Math.min(...played) : 0;
  const barreFret = n === 6 && low && !frets.includes(0) && counts[low] >= 2 && frets.lastIndexOf(low) - frets.indexOf(low) >= 2 ? low : null;
  let bFrom = -1, bTo = -1;
  if (barreFret) frets.forEach((f, s) => { if (f === barreFret) { if (bFrom < 0) bFrom = s; bTo = s; } });
  const right = x(n - 1);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={`Fingering: ${frets.map((f) => (f < 0 ? 'x' : f)).join(' ')}`}>
      {base === 1 ? <rect x={left - 1} y={top - 3} width={right - left + 2} height="3" fill="currentColor" /> : <text x={right + 5} y={top + fh * 0.7} fontSize="10" fill="currentColor">{base}fr</text>}
      {Array.from({ length: rows + 1 }, (_, r) => <line key={'f' + r} x1={left} x2={right} y1={top + r * fh} y2={top + r * fh} stroke="currentColor" strokeOpacity=".5" />)}
      {frets.map((_, s) => <line key={'s' + s} x1={x(s)} x2={x(s)} y1={top} y2={top + rows * fh} stroke="currentColor" strokeOpacity=".7" />)}
      {frets.map((f, s) => f < 0
        ? <text key={'m' + s} x={x(s)} y={top - 8} fontSize="10" textAnchor="middle" fill="currentColor">×</text>
        : f === 0 ? <circle key={'o' + s} cx={x(s)} cy={top - 11} r="3.2" fill="none" stroke="currentColor" /> : null)}
      {barreFret && <rect x={x(bFrom) - 5} y={top + (barreFret - base + 0.5) * fh - 5} width={x(bTo) - x(bFrom) + 10} height="10" rx="5" className="fdot" />}
      {frets.map((f, s) => f > 0 && f !== barreFret ? <circle key={'d' + s} cx={x(s)} cy={top + (f - base + 0.5) * fh} r="5" className="fdot" /> : null)}
      {strings && strings.map((l, s) => <text key={'n' + s} x={x(s)} y={top + rows * fh + 11} fontSize="9" textAnchor="middle" fill="currentColor" opacity=".7">{l}</text>)}
    </svg>
  );
}
const GuitarDiagram = FretDiagram;

// Bass: one box with root, fifth, octave and third, labelled.
function BassDiagram({ name }) {
  const p = useMemo(() => bassPattern(name), [name]);
  if (!p) return <div className="cpnote">No diagram</div>;
  const fs = p.dots.map((d) => d.f);
  const lo = Math.min(...fs), hi = Math.max(...fs);
  const base = hi <= 5 ? 1 : Math.max(1, lo);
  const W = 96, top = 22, fh = 18, rows = 5, sw = 20, left = 14;
  const x = (s) => left + s * sw;
  const right = x(3);
  return (
    <>
      <svg viewBox={`0 0 ${W} 130`} width={W} height={130} role="img" aria-label={`Bass: ${p.note}`}>
        {base === 1 ? <rect x={left - 1} y={top - 3} width={right - left + 2} height="3" fill="currentColor" /> : <text x={right + 5} y={top + fh * 0.7} fontSize="10" fill="currentColor">{base}fr</text>}
        {Array.from({ length: rows + 1 }, (_, r) => <line key={'f' + r} x1={left} x2={right} y1={top + r * fh} y2={top + r * fh} stroke="currentColor" strokeOpacity=".5" />)}
        {[0, 1, 2, 3].map((s) => <line key={'s' + s} x1={x(s)} x2={x(s)} y1={top} y2={top + rows * fh} stroke="currentColor" strokeOpacity=".7" strokeWidth={1.6 - s * 0.25} />)}
        {p.dots.map((d, k) => d.f === 0
          ? <g key={k}><circle cx={x(d.s)} cy={top - 11} r="6" fill="none" stroke="currentColor" /><text x={x(d.s)} y={top - 8} fontSize="8" textAnchor="middle" fill="currentColor">{d.label}</text></g>
          : <g key={k}><circle cx={x(d.s)} cy={top + (d.f - base + 0.5) * fh} r="7" className={d.label === 'R' ? 'fdot' : 'fdot soft'} /><text x={x(d.s)} y={top + (d.f - base + 0.5) * fh + 3} fontSize="8" fontWeight="700" textAnchor="middle" className={d.label === 'R' ? 'dotlbl' : 'dotlbl soft'}>{d.label}</text></g>)}
        {['E', 'A', 'D', 'G'].map((l, s) => <text key={l} x={x(s)} y={top + rows * fh + 11} fontSize="9" textAnchor="middle" fill="currentColor" opacity=".7">{l}</text>)}
      </svg>
      <div className="cpnote">{p.note}</div>
    </>
  );
}

// Violin: four strings, first position, chord tones marked with finger numbers.
function ViolinDiagram({ name }) {
  const v = useMemo(() => violinNotes(name), [name]);
  if (!v) return <div className="cpnote">No diagram</div>;
  const W = 96, top = 18, rh = 13, sw = 20, left = 18;
  const x = (s) => left + s * sw;
  const y = (semi) => top + semi * rh;
  const inBest = (s, semi) => v.best && ((v.best.s === s && v.best.a.semi === semi) || (v.best.s + 1 === s && v.best.b.semi === semi));
  return (
    <>
      <svg viewBox={`0 0 ${W} 132`} width={W} height={132} role="img" aria-label={`Violin, notes ${v.names.map((n) => NOTE_NAMES[n]).join(' ')}`}>
        <rect x={x(0) - 4} y={top - 4} width={x(3) - x(0) + 8} height="3" fill="currentColor" />
        {[0, 1, 2, 3].map((s) => <line key={s} x1={x(s)} x2={x(s)} y1={top} y2={y(7) + 6} stroke="currentColor" strokeOpacity=".7" strokeWidth={1.5 - s * 0.2} />)}
        {v.strings.map((spots, s) => spots.map((sp) => (
          <g key={s + '-' + sp.semi}>
            <circle cx={x(s)} cy={y(sp.semi) + 2} r="6.5" className={inBest(s, sp.semi) ? 'fdot' : 'fdot soft'} />
            <text x={x(s)} y={y(sp.semi) + 5} fontSize="8" fontWeight="700" textAnchor="middle" className={inBest(s, sp.semi) ? 'dotlbl' : 'dotlbl soft'}>{sp.finger}</text>
          </g>
        )))}
        {['G', 'D', 'A', 'E'].map((l, s) => <text key={l} x={x(s)} y={128} fontSize="9" textAnchor="middle" fill="currentColor" opacity=".7">{l}</text>)}
      </svg>
      <div className="cpnote">{v.names.map((n) => NOTE_NAMES[n]).join(' · ')}{v.best ? ` · pair ${'GDAE'[v.best.s]}+${'GDAE'[v.best.s + 1]}` : ''}</div>
    </>
  );
}

function PianoDiagram({ name }) {
  const p = pianoNotes(name);
  if (!p) return <div className="cpnote">No diagram</div>;
  const span = 29; // C to E two octaves up
  const on = new Set(p.keys);
  const isBlack = (k) => [1, 3, 6, 8, 10].includes(k % 12);
  const whites = [];
  for (let k = 0; k < span; k++) if (!isBlack(k)) whites.push(k);
  const ww = 8.4, W = whites.length * ww, H = 52;
  const wx = (k) => whites.indexOf(k) * ww;
  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: 150 }} role="img" aria-label={`Notes: ${p.names.join(', ')}${p.bassName ? `, bass ${p.bassName}` : ''}`}>
        {whites.map((k) => <rect key={k} x={wx(k)} y="0" width={ww - 0.6} height={H} rx="1.2" fill={on.has(k) ? 'var(--chordc)' : '#fff'} stroke="#888" strokeWidth=".5" />)}
        {Array.from({ length: span }, (_, k) => k).filter(isBlack).map((k) => (
          <rect key={k} x={wx(k - 1) + ww * 0.62} y="0" width={ww * 0.7} height={H * 0.6} rx="1" fill={on.has(k) ? 'var(--chordc)' : '#222'} />
        ))}
        {p.bass != null && <circle cx={(isBlack(p.bass) ? wx(p.bass - 1) + ww * 0.97 : wx(p.bass) + ww / 2 - 0.3)} cy={H - 6} r="2.6" fill="#2f6b3a" />}
      </svg>
      <div className="cpnote">{p.names.join(' · ')}{p.bassName ? ` · bass ${p.bassName}` : ''}</div>
    </>
  );
}

// Add songs to a set, optionally narrowed to a sermon theme.
function AddToSet({ songs, items, onAdd, setDate, setId }) {
  const [theme, setTheme] = useState('');
  const counts = useMemo(() => { const c = {}; songs.forEach((s) => (s.tags || []).forEach((t) => { c[t] = (c[t] || 0) + 1; })); return Object.entries(c).sort((a, b) => a[0].localeCompare(b[0])); }, [songs]);
  const inSet = new Set(items.map((i) => i.song_id));
  const list = songs.filter((s) => !theme || (s.tags || []).includes(theme));
  return (
    <div className="addset">
      <label>Sermon theme<select value={theme} onChange={(e) => setTheme(e.target.value)}>
        <option value="">Any theme</option>
        {counts.map(([t, n]) => <option key={t} value={t}>{t} ({n})</option>)}
      </select></label>
      {theme ? (
        <div className="suggest">
          <span className="mut small">{list.length} songs about {theme} — tap to add</span>
          <div className="tags">{list.map((s) => { const near = usesNear(s, setDate, setId); return <button key={s.id} className={'tagchip' + (inSet.has(s.id) ? ' on' : '') + (near.length ? ' warn' : '')} title={near.length ? nearText(near, setDate) : ''} onClick={() => !inSet.has(s.id) && onAdd(s)}>{inSet.has(s.id) ? '✓ ' : '+ '}{s.title}{near.length ? ' ⚠' : ''}</button>; })}</div>
          {list.some((s) => usesNear(s, setDate, setId).length) && <span className="mut small">⚠ = used within 3 weeks of this set’s date</span>}
        </div>
      ) : (
        <select value="" aria-label="Add a song" onChange={(e) => { const s = songs.find((x) => x.id === e.target.value); if (s) onAdd(s); }}>
          <option value="">Add a song from the library…</option>
          {list.map((s) => { const near = usesNear(s, setDate, setId); return <option key={s.id} value={s.id}>{near.length ? '⚠ ' : ''}{s.title} ({keyChanged(s) ? `last in ${s.last_use.key}, usually ${usualKey(s)}` : `${usualKey(s)}${s.capo ? `, capo ${s.capo}` : ''}`}){near.length ? ` — ${nearText(near, setDate)}` : ''}</option>; })}
        </select>
      )}
    </div>
  );
}

// SongSelect has no open connection for new apps, so: search it for this song, download, drop it back in.
export const songSelectUrl = (song) => `https://songselect.ccli.com/search/results?search=${encodeURIComponent(song.ccli_number || song.title.replace(/\s*\(.*?\)\s*/g, ' ').trim())}`;

function MissingChart({ song }) {
  return (
    <div className="missing">
      <h3>No chart yet</h3>
      <p>Get it from SongSelect with your church’s CCLI account, then bring it back here:</p>
      <ol>
        <li><a href={songSelectUrl(song)} target="_blank" rel="noreferrer">Find “{song.title.replace(/\s*\(.*?\)\s*/g, ' ').trim()}” on SongSelect</a></li>
        <li>On the song, download the <b>ChordPro</b> file (best: transposes exactly) or the chord chart PDF.</li>
        <li>A leader opens <b>Import</b> and drops the file in. It fills in this song and keeps its key, capo and themes. Or tap <b>Edit</b> and paste the ChordPro text.</li>
      </ol>
    </div>
  );
}

// ---- "Used recently" checks: a song used within 3 weeks (either side) of a set's date ----
const dayNum = (d) => { const [y, m, dd] = String(d).slice(0, 10).split('-').map(Number); return Math.round(new Date(y, m - 1, dd).getTime() / 86400000); };
const todayNum = () => { const t = new Date(); return Math.round(new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime() / 86400000); };
export function usesNear(song, date, excludeSetId, days = 21) {
  if (!song || !date) return [];
  const target = dayNum(date);
  return (song.recent_uses || []).filter((u) => u.set_id !== excludeSetId && Math.abs(dayNum(u.date) - target) <= days);
}
const shortDate = (d) => { const [y, m, dd] = String(d).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, dd).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }); };
// The key a song goes into a new set in: the key it was last played in, so a key change sticks.
export const usualKey = (s) => transposeKey(s?.key || 'G', s?.capo || 0);
export const lastKey = (s) => s?.last_use?.key || usualKey(s);
export const keyChanged = (s) => !!(s?.last_use?.key && s.last_use.key !== usualKey(s));
export function nearText(uses, date) {
  const t = dayNum(date);
  return uses.map((u) => { const diff = dayNum(u.date) - t; const w = Math.abs(diff); const span = w === 0 ? 'same day' : w < 7 ? `${w} day${w === 1 ? '' : 's'}` : `${Math.round(w / 7)} wk${Math.round(w / 7) === 1 ? '' : 's'}`; return `${diff < 0 ? 'used' : 'also planned'} ${shortDate(u.date)} (${u.name}${w ? `, ${span} ${diff < 0 ? 'before' : 'after'}` : ''})`; }).join('; ');
}
// Shown in the song list: played recently or coming up soon.
function recentLabel(s) {
  const t = todayNum();
  const uses = (s.recent_uses || []).map((u) => ({ ...u, d: dayNum(u.date) - t }));
  const past = uses.filter((u) => u.d <= 0 && u.d >= -21).sort((a, b) => b.d - a.d)[0];
  const next = uses.filter((u) => u.d > 0 && u.d <= 21).sort((a, b) => a.d - b.d)[0];
  if (next) return `planned ${shortDate(next.date)}`;
  if (past) return past.d === 0 ? 'used today' : past.d > -7 ? `used ${-past.d} day${past.d === -1 ? '' : 's'} ago` : `used ${Math.round(-past.d / 7)} wk${Math.round(-past.d / 7) === 1 ? '' : 's'} ago`;
  return '';
}

// Pick a setlist for a song from the library; warns if it's been used within 3 weeks of that set.
function SetPicker({ song, sets, say, onClose, onAdded }) {
  const [warnFor, setWarnFor] = useState(null);
  const [busy, setBusy] = useState(false);
  const [newName, setNewName] = useState('');
  const t = todayNum();
  const upcoming = sets.filter((s) => !s.service_date || dayNum(s.service_date) >= t - 1).sort((a, b) => String(a.service_date || '9').localeCompare(String(b.service_date || '9')));
  const add = async (set, force) => {
    const near = usesNear(song, set.service_date, set.id);
    if (near.length && !force) { setWarnFor({ set, near }); return; }
    setBusy(true);
    try {
      const full = await api('/api/sets/' + set.id);
      if (full.items.some((i) => i.song_id === song.id)) { say(`Already in ${full.name}`); setBusy(false); onClose(); return; }
      const items = [...full.items, { song_id: song.id, key: lastKey(song), capo: song.last_use?.key ? (song.last_use.capo || 0) : (song.capo || 0) }];
      await api('/api/sets/' + set.id, { method: 'PUT', body: { ...full, items } });
      say(`Added “${song.title}” to ${full.name}`);
      onAdded(set.id);
    } catch (e) { say(e.message); setBusy(false); }
  };
  const createAndAdd = async () => {
    try {
      const d = new Date(); d.setDate(d.getDate() + ((7 - d.getDay()) % 7 || 7)); // next Sunday
      const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const r = await api('/api/sets', { method: 'POST', body: { name: newName.trim() || 'Sunday service', service_date: date } });
      await add({ id: r.id, name: newName.trim() || 'Sunday service', service_date: date }, false);
    } catch (e) { say(e.message); }
  };
  return (
    <div className="modalbg" onClick={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={`Add ${song.title} to a setlist`} onClick={(e) => e.stopPropagation()}>
        {warnFor ? (
          <>
            <h3>Used recently</h3>
            <p><b>{song.title}</b> was {nearText(warnFor.near, warnFor.set.service_date)}.</p>
            <p className="mut small">Adding it to <b>{warnFor.set.name}</b> ({fmtDate(warnFor.set.service_date)}) would repeat it within 3 weeks.</p>
            <div className="grp" style={{ justifyContent: 'flex-end' }}>
              <button onClick={() => setWarnFor(null)}>Pick another set</button>
              <button className="pri" disabled={busy} onClick={() => add(warnFor.set, true)}>Add anyway</button>
            </div>
          </>
        ) : (
          <>
            <h3>Add “{song.title}” to…</h3>
            <div className="setpick">
              {upcoming.map((s) => { const near = usesNear(song, s.service_date, s.id); return (
                <button key={s.id} disabled={busy} onClick={() => add(s)}>
                  <span><b>{s.name}</b><span className="mut small"> · {fmtDate(s.service_date)} · {s.songs} songs</span></span>
                  {near.length > 0 && <span className="warnline">⚠ {nearText(near, s.service_date)}</span>}
                </button>
              ); })}
              {!upcoming.length && <p className="mut small">No upcoming setlists yet.</p>}
            </div>
            <div className="grp">
              <input placeholder="New set for next Sunday" value={newName} onChange={(e) => setNewName(e.target.value)} />
              <button disabled={busy} onClick={createAndAdd}>Create &amp; add</button>
            </div>
            <div className="grp" style={{ justifyContent: 'flex-end' }}><button onClick={onClose}>Cancel</button></div>
          </>
        )}
      </div>
    </div>
  );
}

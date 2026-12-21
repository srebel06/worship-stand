// Listen links: keep only https links to the right service, and build search / embed URLs.
export const link = (u, host) => (typeof u === 'string' && u.trim().startsWith('https://') && u.includes(host) ? u.trim().slice(0, 500) : null);

export function searchUrls(song) {
  const q = encodeURIComponent([song.title, song.artist].filter(Boolean).join(' ').replace(/\s*·.*$/, ''));
  return {
    spotify: song.spotify_url || `https://open.spotify.com/search/${q}`,
    apple: song.apple_url || `https://music.apple.com/us/search?term=${q}`,
    youtube: song.youtube_url || `https://www.youtube.com/results?search_query=${q}`,
  };
}

// The player that can be shown inside the app for a saved link (null if none).
export function embedFor(song) {
  const sp = /open\.spotify\.com\/(?:intl-[a-z-]+\/)?(track|album|playlist)\/([A-Za-z0-9]+)/.exec(song.spotify_url || '');
  if (sp) return { kind: 'spotify', src: `https://open.spotify.com/embed/${sp[1]}/${sp[2]}`, height: 152 };
  const am = /music\.apple\.com\/(.+)/.exec(song.apple_url || '');
  if (am) return { kind: 'apple', src: `https://embed.music.apple.com/${am[1]}`, height: 175 };
  const yt = /(?:youtube\.com\/watch\?(?:.*&)?v=|youtu\.be\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{6,})/.exec(song.youtube_url || song.reference_url || '');
  if (yt) return { kind: 'youtube', src: `https://www.youtube-nocookie.com/embed/${yt[1]}`, height: 0 };
  return null;
}

// Tags: up to 12 short strings. Capo: 0–11.
export const cleanTags = (t) => (Array.isArray(t) ? [...new Set(t.map((x) => String(x).trim().slice(0, 40)).filter(Boolean))].slice(0, 12) : []);
export const cleanCapo = (c) => Math.max(0, Math.min(11, parseInt(c, 10) || 0));

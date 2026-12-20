'use client';

import { useEffect, useRef, useState } from 'react';
import { isChord, transposeChord } from '@/lib/music';

// Renders a PDF chart and, when the key/capo/number view differs from the original,
// paints over each chord it finds with the new chord. Works on PDFs that contain real text
// (SongSelect, PraiseCharts, Word/Pages exports). Scanned images can be viewed but not transposed.
export default function PdfChart({ url, semis, displayKey, nashville, zoom = 1, showOriginal }) {
  const host = useRef(null);
  const [status, setStatus] = useState('loading');
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(Math.round(el.clientWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!width) return;
    let cancelled = false;
    const el = host.current;
    (async () => {
      try {
        const pdfjs = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
        const res = await fetch(url);
        if (!res.ok) throw new Error('Could not load PDF');
        const data = new Uint8Array(await res.arrayBuffer());
        const doc = await pdfjs.getDocument({ data, standardFontDataUrl: '/pdfjs/standard_fonts/', cMapUrl: '/pdfjs/cmaps/', cMapPacked: true }).promise;
        if (cancelled) return;
        const frag = document.createDocumentFragment();
        let textItems = 0, changed = 0;
        const dpr = window.devicePixelRatio || 1;
        for (let p = 1; p <= doc.numPages; p++) {
          const page = await doc.getPage(p);
          const base = page.getViewport({ scale: 1 });
          const scale = (Math.min(width, 1100) / base.width) * zoom;
          const vp = page.getViewport({ scale });
          const canvas = document.createElement('canvas');
          canvas.width = Math.floor(vp.width * dpr);
          canvas.height = Math.floor(vp.height * dpr);
          canvas.style.width = Math.floor(vp.width) + 'px';
          const ctx = canvas.getContext('2d');
          await page.render({ canvasContext: ctx, viewport: vp, transform: [dpr, 0, 0, dpr, 0, 0] }).promise;
          const tc = await page.getTextContent();
          textItems += tc.items.length;
          if (!showOriginal && (semis || nashville)) changed += paintChords(ctx, tc.items, vp, dpr, semis, displayKey, nashville);
          frag.appendChild(canvas);
          if (cancelled) return;
        }
        el.replaceChildren(frag);
        setStatus(textItems === 0 ? 'scanned' : (semis || nashville) && !showOriginal && changed === 0 ? 'nochords' : 'ok');
      } catch (e) {
        if (!cancelled) setStatus('error');
      }
    })();
    return () => { cancelled = true; };
  }, [url, semis, displayKey, nashville, zoom, width, showOriginal]);

  return (
    <div>
      {status === 'loading' && <p className="mut">Loading PDF…</p>}
      {status === 'scanned' && <p className="hint">This PDF is a scanned image, so its chords can’t be changed. It shows in its original key.</p>}
      {status === 'nochords' && <p className="hint">No chords were found in this PDF to change. It shows in its original key.</p>}
      {status === 'error' && <p className="hint">Couldn’t open this PDF. If you’re offline, save the set for offline next time you’re connected.</p>}
      <div className="pdfpages" ref={host} />
    </div>
  );
}

function paintChords(ctx, items, vp, dpr, semis, key, nashville) {
  // Split text into word tokens with their PDF positions, then group by baseline.
  const lines = new Map();
  for (const it of items) {
    if (!it.str || !it.str.trim()) continue;
    const [a, b, c, d, e, f] = it.transform;
    const size = Math.hypot(c, d) || Math.hypot(a, b);
    const yKey = Math.round(f / 2);
    const perChar = it.width / it.str.length;
    let m;
    const re = /\S+/g;
    while ((m = re.exec(it.str))) {
      const tok = { text: m[0], x: e + perChar * m.index, w: perChar * m[0].length, y: f, size, font: it.fontName };
      if (!lines.has(yKey)) lines.set(yKey, []);
      lines.get(yKey).push(tok);
    }
  }
  let count = 0;
  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  for (const toks of lines.values()) {
    const real = toks.filter((t) => !/^(\||\|\||I{1,4}|\/|-|%|x\d+|\(build\))$/i.test(t.text) && !/^(intro|verse|chorus|bridge|interlude|outro|tag|ending|instrumental)\s*\d*:?$/i.test(t.text));
    const chordToks = real.filter((t) => isChord(t.text));
    // A chord line is mostly chords (bar marks and labels aside); this keeps words like "A" in lyrics untouched.
    if (!chordToks.length || chordToks.length / real.length < 0.6) continue;
    for (const t of chordToks) {
      const inner = t.text.replace(/^\(|\)$/g, '');
      const next = transposeChord(inner.replace('♯', '#').replace('♭', 'b'), semis, key, nashville);
      const label = t.text.startsWith('(') ? `(${next})` : next;
      const [x0, y0] = vp.convertToViewportPoint(t.x, t.y);
      const [x1] = vp.convertToViewportPoint(t.x + t.w, t.y);
      const h = t.size * vp.scale;
      // Cover the old chord using the paper color sampled beside it.
      const px = ctx.getImageData(Math.max(0, Math.floor((x0 - 3) * dpr)), Math.floor((y0 - h * 0.5) * dpr), 1, 1).data;
      ctx.fillStyle = `rgb(${px[0]},${px[1]},${px[2]})`;
      ctx.fillRect(x0 - 1, y0 - h * 0.9, x1 - x0 + 2, h * 1.12);
      ctx.font = `700 ${h}px Inter, Arial, sans-serif`;
      ctx.fillStyle = '#c1121f';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(label, x0, y0);
      count++;
    }
  }
  ctx.restore();
  return count;
}

// Connect.js: Camelot key + BPM matching, pitch slider, cosine.club lookup
(function () {
  const { useState, useEffect } = React;

  // Accepts "8A", "Am", "A minor", "F#", "Bb maj"
  function toCamelot(raw) {
    const s = String(raw || '').trim().replace('♯', '#').replace('♭', 'b');
    let m = s.match(/^(1[0-2]|0?[1-9])\s*([ab])$/i);
    if (m) return { n: Number(m[1]), l: m[2].toUpperCase() };
    m = s.match(/^([a-g])([#b]?)\s*(m|min|minor|maj|major)?$/i);
    if (!m) return null;
    const base = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }[m[1].toLowerCase()];
    const pitch = (base + (m[2] === '#' ? 1 : m[2] ? -1 : 0) + 12) % 12;
    const minor = /^(m|min|minor)$/i.test(m[3] || '');
    const major = minor ? (pitch + 3) % 12 : pitch; // relative major
    return { n: ((major * 7 + 7) % 12) + 1, l: minor ? 'A' : 'B' };
  }
  const show = k => k ? k.n + k.l : '?';
  // One semitone up moves 7 places round the wheel
  const shift = (k, semis) => k && { n: (((k.n - 1 + 7 * semis) % 12) + 12) % 12 + 1, l: k.l };

  function relation(a, b) {
    if (!a || !b) return null;
    const d = (b.n - a.n + 12) % 12;
    if (a.l === b.l) return d === 0 ? 'same key' : d === 1 ? '+1 step' : d === 11 ? '-1 step' : null;
    return d === 0 ? 'relative major/minor' : null;
  }

  // % change for the open track to meet the other one (allows half/double time)
  function pitchNeeded(from, to) {
    return [to, to * 2, to / 2]
      .map(t => (t / from - 1) * 100)
      .sort((x, y) => Math.abs(x) - Math.abs(y))[0];
  }

  function Matches({ track, tracks, onSelect }) {
    const [pct, setPct] = useState(0);
    const [range, setRange] = useState(8);
    const [keyLock, setKeyLock] = useState(true);
    const key = toCamelot(track.key);
    if (!track.bpm) return <p>Add a BPM (and ideally a key) using Edit to see matches.</p>;

    const bpm = track.bpm * (1 + pct / 100);
    const semis = keyLock ? 0 : Math.round(12 * Math.log2(1 + pct / 100));
    const nowKey = shift(key, semis);

    const list = tracks
      .filter(t => t.id !== track.id && t.bpm)
      .map(t => ({ t, need: pitchNeeded(track.bpm, t.bpm), k: toCamelot(t.key) }))
      .map(x => ({ ...x, rel: relation(nowKey, x.k) }))
      // within 2% of the slider position, and keys compatible (or unknown)
      .filter(x => Math.abs(x.need - pct) <= 2 && (x.rel || !x.k || !nowKey))
      .sort((a, b) => (!!b.rel - !!a.rel) || Math.abs(a.need - pct) - Math.abs(b.need - pct));

    return (
      <div>
        <div><b>{bpm.toFixed(1)} BPM · {show(nowKey)}</b> ({pct > 0 ? '+' : ''}{pct.toFixed(1)}%)</div>
        <input type="range" min={-range} max={range} step="0.1" value={pct}
          onChange={e => setPct(Number(e.target.value))} style={{ width: '100%' }} />
        <button className="btn sm ghost" onClick={() => { setRange(range === 8 ? 16 : 8); setPct(0); }}>Range ±{range}%</button>{' '}
        <button className="btn sm ghost" onClick={() => setPct(0)}>Reset</button>{' '}
        <label><input type="checkbox" checked={keyLock} onChange={e => setKeyLock(e.target.checked)} /> Key lock</label>
        {list.length === 0 && <p>No matches at this setting.</p>}
        {list.map(({ t, need, k, rel }) => (
          <div key={t.id} onClick={() => onSelect(t.id)} style={{ cursor: 'pointer', padding: '6px 0', borderBottom: '1px solid var(--rule)' }}>
            {t.title} · <i>{t.artist}</i>
            <div style={{ fontSize: 11, color: 'var(--ink-3)' }}>
              {t.bpm} BPM · {show(k)} · {rel || 'key unknown'} · needs {need > 0 ? '+' : ''}{need.toFixed(1)}%
            </div>
          </div>
        ))}
      </div>
    );
  }

  const API = 'https://cosine.club/api/v1';
  const STORE = 'crate:cosineKey';
  const asList = j => [j, j?.data, j?.results, j?.tracks, j?.data?.results, j?.data?.tracks, j?.data?.similar_tracks].find(Array.isArray) || [];
  const nameOf = r => ({
    title: r.track || r.title || r.name || '',
    artist: r.artist || r.artist_name || '',
    link: [r.external_link, r.video_uri, r.url].find(u => /^https?:/.test(u || '')),
  });

  function Cosine({ track, onLog }) {
    const [state, setState] = useState({});

    async function get(path, token) {
      const res = await fetch(API + path, { headers: { Authorization: 'Bearer ' + token } });
      if (res.status === 401) { localStorage.removeItem(STORE); throw new Error('API key rejected. Try again.'); }
      if (!res.ok) throw new Error('cosine.club returned error ' + res.status);
      return res.json();
    }

    async function find() {
      const token = localStorage.getItem(STORE) || (window.prompt('Paste your cosine.club API key') || '').trim();
      if (!token) return;
      localStorage.setItem(STORE, token); // stays in this browser, never in your code
      setState({ msg: 'Searching…' });
      try {
        const hit = asList(await get('/search?q=' + encodeURIComponent(track.artist + ' - ' + track.title), token))[0];
        if (!hit) return setState({ msg: 'Track not found on cosine.club.' });
        const found = asList(await get('/tracks/' + hit.id + '/similar?limit=10', token));
        setState({ seed: nameOf(hit), list: found.map(nameOf), msg: found.length ? '' : 'No similar tracks returned.' });
      } catch (e) {
        console.error('[Crate] cosine.club:', e);
        setState({ msg: e.message });
      }
    }

    function log(r, i) {
      onLog({
        id: 'trk-' + Date.now(), title: r.title, artist: r.artist, year: null, label: '—', genre: '—',
        bpm: null, key: null, source: 'algo', sourceDetail: 'cosine.club, from ' + track.artist + ' - ' + track.title,
        mood: '', dateHeard: new Date().toISOString().slice(0, 10), notes: r.link || '', owned: false,
      });
      setState(s => ({ ...s, list: s.list.filter((_, n) => n !== i) }));
    }

    return (
      <div>
        <button className="btn sm" onClick={find}>Find similar tracks</button>
        {state.seed && <p>Matched as: {state.seed.artist} · {state.seed.title}</p>}
        {state.msg && <p>{state.msg}</p>}
        {(state.list || []).map((r, i) => (
          <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '6px 0' }}>
            <span>{r.link ? <a href={r.link} target="_blank" rel="noopener noreferrer">{r.artist} · {r.title}</a> : r.artist + ' · ' + r.title}</span>
            <button className="btn sm ghost" onClick={() => log(r, i)}>+ Log</button>
          </div>
        ))}
      </div>
    );
  }

  Object.assign(window, { Matches, Cosine, toCamelot });
})();

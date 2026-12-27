/* SPDX-FileCopyrightText: 2026 Eric G.
 * SPDX-License-Identifier: GPL-3.0-only
 */
/* Repetició espaiada amb caixes de Leitner, dates de repàs i historial desat al navegador. */
(function () {
  const DAY = 864e5;
  // Intervals de les cinc caixes. Les fitxes de la primera es repassen dins la mateixa sessió.
  const INTERVALS = [0, 0, 1 * DAY, 3 * DAY, 7 * DAY, 21 * DAY];
  const KEY = 'rc2.deck.v1';
  const HKEY = 'rc2.history.v1';

  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* L’emmagatzematge local no està disponible. */ } };

  let deck = load(KEY, {});        // Cada clau identifica una fitxa de repàs.
  let history = load(HKEY, { sessions: [], days: {} });

  const cardKey = (mode, q, pc) => mode + '|' + q + '|' + pc;
  function get(mode, q, pc) { return deck[cardKey(mode, q, pc)] || null; }
  function ensure(mode, q, pc) {
    const k = cardKey(mode, q, pc);
    if (!deck[k]) deck[k] = { mode, q, pc, box: 1, due: 0, n: 0, ok: 0, streak: 0, last: 0, scores: [], deg: {} };
    return deck[k];
  }

  // Registra un intent. El camp score va de 0 a 1 i degs conté els encerts i el total de cada grau.
  function review(mode, q, pc, res, opts) {
    const c = ensure(mode, q, pc);
    const now = Date.now();
    const from = c.box;
    c.n++; c.last = now;
    c.scores.push(Math.round(res.score * 100)); if (c.scores.length > 12) c.scores.shift();
    for (const [d, [h, t]] of Object.entries(res.degs || {})) { const a = c.deg[d] || [0, 0]; c.deg[d] = [a[0] + h, a[1] + t]; }
    if (res.pass && !res.assisted) {
      c.ok++; c.streak++;
      c.box = Math.min(5, c.box + 1);
      c.due = now + INTERVALS[c.box];
    } else if (res.pass && res.assisted) {
      c.ok++; c.streak = 0;
      c.due = now + Math.max(10 * 60e3, INTERVALS[c.box] / 2);
    } else {
      c.streak = 0;
      c.box = opts && opts.soft ? Math.max(1, c.box - 1) : 1;
      c.due = now;
    }
    save(KEY, deck);
    return { from, to: c.box, due: c.due, card: c };
  }

  // Ordena les fitxes pendents per caixa i data de repàs abans d’intercalar-hi les noves.
  function buildQueue(mode, qualities, roots, newLimit) {
    const now = Date.now();
    const due = [], fresh = [];
    for (const q of qualities) for (const pc of roots) {
      const c = get(mode, q, pc);
      if (!c || !c.n) fresh.push({ q, pc });
      else if (c.due <= now) due.push({ q, pc, box: c.box, due: c.due });
    }
    due.sort((a, b) => a.box - b.box || a.due - b.due);
    shuffle(fresh);
    const nw = fresh.slice(0, newLimit);
    // Intercala les fitxes noves entre les pendents per evitar una sèrie inicial d’acords desconeguts.
    const out = [];
    const step = nw.length ? Math.max(1, Math.floor(due.length / nw.length)) : 0;
    let di = 0;
    for (const n of nw) { for (let k = 0; k < step && di < due.length; k++) out.push(due[di++]); out.push(n); }
    while (di < due.length) out.push(due[di++]);
    return out.map(({ q, pc }) => ({ q, pc }));
  }

  // Quan s’esgota la cua, el reforç dona més pes als acords que costen més.
  function pickReinforce(mode, qualities, roots, avoid, scheduled = []) {
    const pool = [];
    for (const q of qualities) for (const pc of roots) {
      const c = get(mode, q, pc);
      // La precàrrega pot esgotar la cua abans del primer intent. Respecta el
      // límit d’acords nous també durant el reforç.
      if (!c?.n && !scheduled.some(ch => ch.q === q && ch.pc === pc)) continue;
      const box = c && c.n ? c.box : 1;
      const acc = c && c.scores.length ? c.scores.reduce((a, b) => a + b, 0) / c.scores.length / 100 : 0.5;
      pool.push({ q, pc, w: (6 - box) ** 2 * (1.5 - acc) });
    }
    if (!pool.length) return { q: qualities[0], pc: roots[0] };
    if (avoid && pool.length > 1) {
      const index = pool.findIndex(ch => ch.q === avoid.q && ch.pc === avoid.pc);
      if (index >= 0) pool.splice(index, 1);
    }
    let r = Math.random() * pool.reduce((a, p) => a + p.w, 0);
    for (const p of pool) { r -= p.w; if (r <= 0) return p; }
    return pool[pool.length - 1];
  }

  function counts(mode, qualities, roots) {
    const now = Date.now();
    const boxes = [0, 0, 0, 0, 0, 0]; let due = 0, unseen = 0, next = Infinity;
    for (const q of qualities) for (const pc of roots) {
      const c = get(mode, q, pc);
      if (!c || !c.n) { unseen++; continue; }
      boxes[c.box]++;
      if (c.due <= now) due++; else next = Math.min(next, c.due);
    }
    return { boxes, due, unseen, next, total: qualities.length * roots.length };
  }

  // Comptem tots els intents de la fitxa. Les puntuacions només en guarden els dotze últims.
  function mostStudied(mode, qualities, limit) {
    const cards = [];
    for (const q of qualities) for (let pc = 0; pc < 12; pc++) {
      const card = get(mode, q, pc);
      if (card?.n > 0) cards.push({ q, pc, n: Number(card.n), last: card.last });
    }
    return cards.sort((a, b) => b.n - a.n || b.last - a.last).slice(0, limit);
  }

  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  // ---- Historial de sessions i ratxa de dies consecutius ----
  function localDay(t) { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function addSession(s) {
    history.sessions.push(s);
    if (history.sessions.length > 200) history.sessions.shift();
    const day = localDay(s.start);
    history.days[day] = (history.days[day] || 0) + Math.round(s.secs / 60 * 10) / 10;
    save(HKEY, history);
  }
  function streak() {
    let n = 0; const d = new Date();
    if (!history.days[localDay(d)]) d.setDate(d.getDate() - 1);
    while (history.days[localDay(d)]) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }
  function minutesToday() { return history.days[localDay(Date.now())] || 0; }

  function exportAll() { return JSON.stringify({ app: 'RandomChord', v: 2, deck, history }, null, 1); }
  function importAll(txt) {
    const o = JSON.parse(txt);
    if (!o || typeof o.deck !== 'object') throw new Error('bad');
    deck = o.deck; history = o.history || { sessions: [], days: {} };
    save(KEY, deck); save(HKEY, history);
  }
  function resetAll() { deck = {}; history = { sessions: [], days: {} }; save(KEY, deck); save(HKEY, history); }

  window.SRS = {
    INTERVALS, DAY, get, ensure, review, buildQueue, pickReinforce, counts, mostStudied, shuffle,
    addSession, streak, minutesToday, localDay, exportAll, importAll, resetAll,
    get deck() { return deck; }, get history() { return history; }
  };
})();

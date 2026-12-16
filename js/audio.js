/* Motor d’àudio — programació anticipada dels sons, síntesi dels instruments i acompanyament. */
(function () {
  let ctx = null, master, backing, comp, rev, gen = null, kitReady;
  const buses = ['click', 'bass', 'keys', 'drums', 'perm'];
  const vol = {};
  const SMP = {};
  const uiQueue = [];
  const mtof = m => 440 * 2 ** ((m - 69) / 12);
  const A = { previewUntil: 0 };

  A.ensure = async function () {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC({ latencyHint: 'interactive' });
      build();
    }
    if (ctx.state !== 'running') await ctx.resume();
    await kitReady;
    return ctx;
  };
  A.ctx = () => ctx;
  A.now = () => (ctx ? ctx.currentTime : 0);
  A.outLat = () => (ctx ? (ctx.outputLatency || ctx.baseLatency || 0) : 0);

  function build() {
    master = ctx.createGain();
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 3; comp.attack.value = 0.004; comp.release.value = 0.2;
    master.connect(comp); comp.connect(ctx.destination);
    backing = ctx.createGain(); backing.connect(master);
    rev = ctx.createConvolver(); rev.buffer = impulse(2.2, 2.8);
    const rg = ctx.createGain(); rg.gain.value = 0.22; rev.connect(rg); rg.connect(backing);
    for (const b of buses) {
      vol[b] = ctx.createGain(); vol[b].connect(backing);
    }
    const sk = ctx.createGain(); sk.gain.value = 0.35; vol.keys.connect(sk); sk.connect(rev);
    const sd = ctx.createGain(); sd.gain.value = 0.18; vol.drums.connect(sd); sd.connect(rev);
    newGen();
    kitReady = renderKit();
    A.applyVolumes(A._vols || {});
  }
  // Agrupem els nodes per poder-los silenciar alhora quan s’atura la reproducció o es posa en pausa.
  function newGen() {
    const g = {};
    for (const b of buses) { g[b] = ctx.createGain(); g[b].connect(vol[b]); }
    gen = g;
  }
  A.cut = function (at) {
    if (!ctx || !gen) return;
    const old = gen, t = at ?? ctx.currentTime;
    T.sounds.length = 0;
    A.previewUntil = 0;
    backing.gain.cancelScheduledValues(t);
    backing.gain.setTargetAtTime(1, t, 0.02);
    for (const k in old) { old[k].gain.setTargetAtTime(0, t, 0.03); }
    setTimeout(() => { for (const k in old) try { old[k].disconnect(); } catch (e) { /* */ } }, 600);
    newGen();
  };
  // Silencia també les notes programades per endavant, sense tallar la resta del grup.
  A.cutPermutation = function () {
    if (!gen) return;
    T.sounds = T.sounds.filter(e => e.bus !== 'perm');
    const old = gen.perm;
    old.gain.setTargetAtTime(0, ctx.currentTime, 0.005);
    setTimeout(() => old.disconnect(), 60);
    gen.perm = ctx.createGain();
    gen.perm.connect(vol.perm);
  };
  A.applyVolumes = function (v) {
    A._vols = v;
    if (!ctx) return;
    master.gain.value = (v.master ?? 0.8);
    for (const b of buses) vol[b].gain.value = (v[b] ?? 0.7) * 1.1;
  };

  function impulse(sec, decay) {
    const n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** decay; }
    return b;
  }

  // ---- Síntesi prèvia de la bateria i el clic del metrònom amb OfflineAudioContext ----
  async function render(sec, fn) {
    const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const oc = new OC(1, Math.ceil(ctx.sampleRate * sec), ctx.sampleRate);
    const nb = oc.createBuffer(1, oc.length, oc.sampleRate); const d = nb.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const noise = () => { const s = oc.createBufferSource(); s.buffer = nb; return s; };
    fn(oc, noise);
    return oc.startRendering();
  }
  function env(g, t, a, peak, dec) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); }
  async function renderKit() {
    const metal = (oc, out, base, dur, peak) => {
      const g = oc.createGain(); env(g, 0, 0.002, peak, dur);
      const hp = oc.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 6500;
      const bp = oc.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 9000; bp.Q.value = 0.6;
      for (const r of [2, 3, 4.16, 5.43, 6.79, 8.21]) { const o = oc.createOscillator(); o.type = 'square'; o.frequency.value = base * r; o.connect(bp); o.start(0); o.stop(dur + 0.05); }
      bp.connect(hp); hp.connect(g); g.connect(out);
    };
    const jobs = {
      ride: render(1.4, (oc, noise) => {
        metal(oc, oc.destination, 300, 1.2, 0.16);
        const n = noise(), hp = oc.createBiquadFilter(), g = oc.createGain();
        hp.type = 'highpass'; hp.frequency.value = 7000; env(g, 0, 0.002, 0.22, 0.9); n.connect(hp); hp.connect(g); g.connect(oc.destination); n.start(0);
      }),
      hat: render(0.12, (oc, noise) => {
        const n = noise(), hp = oc.createBiquadFilter(), g = oc.createGain();
        hp.type = 'highpass'; hp.frequency.value = 7500; env(g, 0, 0.002, 0.5, 0.06); n.connect(hp); hp.connect(g); g.connect(oc.destination); n.start(0);
        metal(oc, oc.destination, 400, 0.05, 0.15);
      }),
      kick: render(0.4, (oc) => {
        const o = oc.createOscillator(), g = oc.createGain();
        o.frequency.setValueAtTime(120, 0); o.frequency.exponentialRampToValueAtTime(44, 0.12);
        env(g, 0, 0.003, 0.9, 0.32); o.connect(g); g.connect(oc.destination); o.start(0); o.stop(0.4);
      }),
      snare: render(0.3, (oc, noise) => {
        const n = noise(), bp = oc.createBiquadFilter(), g = oc.createGain();
        bp.type = 'bandpass'; bp.frequency.value = 2200; bp.Q.value = 0.7; env(g, 0, 0.002, 0.5, 0.18); n.connect(bp); bp.connect(g); g.connect(oc.destination); n.start(0);
        const o = oc.createOscillator(), g2 = oc.createGain(); o.type = 'triangle'; o.frequency.value = 190; env(g2, 0, 0.002, 0.4, 0.08); o.connect(g2); g2.connect(oc.destination); o.start(0); o.stop(0.3);
      }),
      rim: render(0.08, (oc, noise) => {
        const o = oc.createOscillator(), g = oc.createGain(); o.frequency.value = 1750; env(g, 0, 0.001, 0.5, 0.03); o.connect(g); g.connect(oc.destination); o.start(0); o.stop(0.08);
        const n = noise(), bp = oc.createBiquadFilter(), g2 = oc.createGain(); bp.type = 'bandpass'; bp.frequency.value = 3500; bp.Q.value = 2; env(g2, 0, 0.001, 0.4, 0.02); n.connect(bp); bp.connect(g2); g2.connect(oc.destination); n.start(0);
      }),
      brush: render(0.45, (oc, noise) => {
        const n = noise(), bp = oc.createBiquadFilter(), g = oc.createGain();
        bp.type = 'bandpass'; bp.frequency.value = 3200; bp.Q.value = 0.5;
        g.gain.setValueAtTime(0.0001, 0); g.gain.exponentialRampToValueAtTime(0.18, 0.08); g.gain.exponentialRampToValueAtTime(0.0001, 0.42);
        n.connect(bp); bp.connect(g); g.connect(oc.destination); n.start(0);
      }),
      shaker: render(0.1, (oc, noise) => {
        const n = noise(), hp = oc.createBiquadFilter(), g = oc.createGain();
        hp.type = 'highpass'; hp.frequency.value = 6000; g.gain.setValueAtTime(0.0001, 0); g.gain.exponentialRampToValueAtTime(0.25, 0.012); g.gain.exponentialRampToValueAtTime(0.0001, 0.08);
        n.connect(hp); hp.connect(g); g.connect(oc.destination); n.start(0);
      }),
      clickHi: render(0.06, (oc) => { const o = oc.createOscillator(), g = oc.createGain(); o.frequency.value = 1900; env(g, 0, 0.001, 0.8, 0.04); o.connect(g); g.connect(oc.destination); o.start(0); o.stop(0.06); }),
      clickLo: render(0.06, (oc) => { const o = oc.createOscillator(), g = oc.createGain(); o.frequency.value = 1250; env(g, 0, 0.001, 0.6, 0.035); o.connect(g); g.connect(oc.destination); o.start(0); o.stop(0.06); })
    };
    for (const [k, p] of Object.entries(jobs)) { try { SMP[k] = await p; } catch (e) { /* Si falla la síntesi d’un so, la resta continua disponible. */ } }
  }
  function hit(name, t, gain, bus) {
    schedule(bus || 'drums', t, 0, at => drum(name, at, gain, bus));
  }
  function drum(name, t, gain, bus) {
    if (!SMP[name] || !gen) return;
    const s = ctx.createBufferSource(); s.buffer = SMP[name];
    const g = ctx.createGain(); g.gain.value = gain;
    s.connect(g); g.connect(gen[bus || 'drums']); s.start(Math.max(t, ctx.currentTime));
    return { cancel: () => s.stop() };
  }
  A.click = (t, accent, gain) => hit(accent ? 'clickHi' : 'clickLo', t, (gain ?? 1) * (accent ? 0.9 : 0.6), 'click');

  // ---- Instruments de so determinat ----
  // Un atac pendent es pot anul·lar. Una nota que ja sona només canvia de durada.
  function voice(nodes, gain, end, release, tail) {
    return {
      cancel() { for (const o of nodes) o.stop(); },
      resize(until) {
        if (ctx.currentTime >= end) return;
        const next = Math.max(ctx.currentTime + 0.008, until);
        gain.cancelScheduledValues(Math.min(next, end));
        gain.setTargetAtTime(0.0001, next, release);
        for (const o of nodes) o.stop(next + tail);
        end = next;
      }
    };
  }
  function bass(m, t, dur, v) {
    const f = mtof(m), g = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 0.8;
    lp.frequency.setValueAtTime(f * 7 + 250, t); lp.frequency.exponentialRampToValueAtTime(f * 2.2 + 120, t + 0.22);
    const o1 = ctx.createOscillator(); o1.type = 'triangle'; o1.frequency.value = f;
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = f;
    const g2 = ctx.createGain(); g2.gain.value = 0.7;
    o1.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g); g.connect(gen.bass);
    const end = t + Math.max(0.12, dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.55 * v, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.22 * v, Math.min(t + 0.35, end - 0.04)); g.gain.setTargetAtTime(0.0001, end - 0.03, 0.035);
    for (const o of [o1, o2]) { o.start(t); o.stop(end + 0.25); }
    return voice([o1, o2], g.gain, end - 0.03, 0.035, 0.25);
  }
  function ep(m, t, dur, v) {
    const f = mtof(m), car = ctx.createOscillator(), mod = ctx.createOscillator(), mg = ctx.createGain();
    car.frequency.value = f; mod.frequency.value = f;
    mg.gain.setValueAtTime(f * 1.6 * v, t); mg.gain.exponentialRampToValueAtTime(f * 0.08 + 1, t + 0.7);
    mod.connect(mg); mg.connect(car.frequency);
    const tine = ctx.createOscillator(), tg = ctx.createGain(); tine.frequency.value = f * 7.1;
    tg.gain.setValueAtTime(0.03 * v, t); tg.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    const g = ctx.createGain(), end = t + Math.max(0.1, dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16 * v, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.05 * v, Math.min(t + 1.6, end - 0.01)); g.gain.setTargetAtTime(0.0001, end, 0.09);
    car.connect(g); tine.connect(tg); tg.connect(g); g.connect(gen.keys);
    for (const o of [car, mod, tine]) { o.start(t); o.stop(end + 0.6); }
    return voice([car, mod, tine], g.gain, end, 0.09, 0.6);
  }
  function marimba(m, t, dur) {
    const nodes = [];
    // Fonamental de la làmina i un parcial agut curt per a l’atac de la baqueta.
    for (const [ratio, peak, length] of [[1, 0.34, Math.min(dur, 1.8)], [4, 0.09, Math.min(dur, 0.12)]]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = mtof(m) * ratio;
      o.connect(g); g.connect(gen.perm);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + 0.004);
      g.gain.exponentialRampToValueAtTime(peak * 0.22, t + length * 0.7);
      g.gain.exponentialRampToValueAtTime(0.0001, t + length);
      o.start(t); o.stop(t + length);
      nodes.push(o);
    }
    return { cancel() { for (const o of nodes) o.stop(); } };
  }
  function pad(m, t, dur, v, preview) {
    const f = mtof(m), g = ctx.createGain(), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400;
    const os = [-6, 6].map(dt => { const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f; o.detune.value = dt; o.connect(lp); return o; });
    lp.connect(g); g.connect(preview || gen.keys);
    const end = t + dur, release = preview ? 0.04 : 0.25;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.06 * v, t + (preview ? 0.065 : 0.35));
    g.gain.setValueAtTime(0.06 * v, end - 0.05);
    g.gain.setTargetAtTime(0.0001, end - 0.05, release);
    for (const o of os) { o.start(t); o.stop(end + 6 * release); }
    return voice(os, g.gain, end - 0.05, release, 6 * release);
  }

  // El patró es decideix per acord. Només es creen nodes per als atacs imminents.
  const T = { on: false, next: 0, origin: 0, timer: 0, sounds: [] };
  const LOOKAHEAD = 0.14;
  function schedule(bus, t, dur, play) {
    const event = { bus, t, end: t + dur, play };
    if (!T.on || t <= ctx.currentTime + LOOKAHEAD) event.voice = play(t, dur);
    if (T.on || bus === 'perm') T.sounds.push(event);
  }
  function tick() {
    if (!T.on) return;
    const now = ctx.currentTime;
    while (T.next < now + LOOKAHEAD) {
      T.onBeat(T.next, T.spb);
      T.next += T.spb;
    }
    T.sounds = T.sounds.filter(e => {
      if (!e.voice && e.t <= now + LOOKAHEAD) e.voice = e.play(e.t, e.end - e.t);
      return e.t > now || (e.voice?.resize && e.end > now);
    });
  }
  A.start = function (bpm, onBeat, delay) {
    A.stop();
    T.spb = 60 / bpm; T.onBeat = onBeat; T.on = true;
    T.origin = T.next = ctx.currentTime + (delay ?? 0.12);
    tick(); T.timer = setInterval(tick, 25);
  };
  A.stop = function () {
    T.on = false; clearInterval(T.timer); uiQueue.length = 0; T.sounds.length = 0;
  };
  A.retime = function (oldBpm, bpm, sequences) {
    if (!ctx || oldBpm === bpm) return;
    // Conserva la fracció de pulsació recorreguda, fins i tot arrossegant el lliscador.
    const now = ctx.currentTime;
    const anchor = T.on ? Math.max(T.origin, now) : now;
    const shift = time => anchor + (time - anchor) * oldBpm / bpm;
    for (const e of T.sounds) {
      if (e.t > now) {
        e.voice?.cancel();
        e.t = shift(e.t); e.end = shift(e.end);
        e.voice = T.on ? null : e.play(e.t, e.end - e.t);
      } else if (e.end > now) {
        e.end = shift(e.end);
        e.voice?.resize?.(e.end);
      }
    }
    for (const events of sequences) for (const e of events || []) {
      if (e.end > now) { e.start = shift(e.start); e.end = shift(e.end); }
    }
    if (!T.on) return;
    for (const event of uiQueue) if (event.t > now) event.t = shift(event.t);
    T.spb = 60 / bpm;
    T.next = shift(T.next);
    tick();
  };
  A.running = () => T.on;
  // Els esdeveniments de la interfície se sincronitzen amb el moment en què se sent cada nota.
  A.at = (t, fn) => { const event = { t, fn }; uiQueue.push(event); return event; };
  A.pump = function () {
    if (!ctx || !uiQueue.length) return;
    const now = ctx.currentTime - A.outLat();
    uiQueue.sort((a, b) => a.t - b.t);
    while (uiQueue.length && uiQueue[0].t <= now) { const e = uiQueue.shift(); try { e.fn(e.t); } catch (err) { console.error(err); } }
  };

  // ---- Acompanyament ----
  // Triem la disposició de les notes sense fonamental que minimitza el moviment de les veus.
  function voicing(info, conc, prev) {
    const tones = info.tones.map(x => x.semis);
    const t9 = info.tens.find(x => x.deg === 9);
    const t13 = info.tens.find(x => x.deg === 13);
    let set = tones.filter(s => s !== 0);
    if (info.q === '7' && t13) set = set.map(s => s === 7 ? t13.semis : s);
    set.push(t9?.semis ?? 0);
    // Ordena les notes abans de provar les inversions, també quan la 13a substitueix la 5a.
    const pcs = [...new Set(set.map(s => (conc + s) % 12))].sort((a, b) => a - b);
    let best = null, bestScore = Infinity;
    for (let r = 0; r < pcs.length; r++) {
      const rot = pcs.slice(r).concat(pcs.slice(0, r));
      for (let lo = 48; lo < 60; lo++) {
        if (lo % 12 !== rot[0]) continue;
        const v = [lo]; for (let i = 1; i < rot.length; i++) { let n = v[i - 1] + 1; while (n % 12 !== rot[i]) n++; v.push(n); }
        if (v[v.length - 1] > 74) continue;
        let s = Math.abs((v[0] + v[v.length - 1]) / 2 - 60) * 0.6;
        if (prev && prev.length === v.length) s += v.reduce((a, n, i) => a + Math.abs(n - prev[i]), 0);
        if (s < bestScore) { bestScore = s; best = v; }
      }
    }
    return best || pcs.map(p => 48 + p);
  }
  const nearest = (pc, ref, lo, hi) => { let best = null; for (let m = lo; m <= hi; m++) if (m % 12 === pc && (best === null || Math.abs(m - ref) < Math.abs(best - ref))) best = m; return best; };
  function walk(info, conc, nextConc, beats, prev) {
    const LO = 28, HI = 50;
    const start = nearest(conc, prev ?? 38, LO, HI);
    const target = nextConc == null ? start : nearest(nextConc, start, LO, HI);
    if (beats === 1) return [start];
    const ct = info.tones.map(t => (conc + t.semis) % 12);
    const sc = info.scale.map(t => (conc + t.semis) % 12);
    let dir = target > start ? 1 : target < start ? -1 : (start < 39 ? 1 : -1);
    const out = [start]; let n = start;
    for (let i = 1; i < beats - 1; i++) {
      const pool = i % 2 ? ct : sc;
      let cand = null;
      for (let s = 1; s <= 5; s++) { const m = n + dir * s; if (m < LO || m > HI) break; if (pool.includes(m % 12) && m !== target) { cand = m; break; } }
      if (cand === null) { dir = -dir; cand = n + dir * 2; }
      n = Math.max(LO, Math.min(HI, cand)); out.push(n);
      if ((dir > 0 && n >= target + 4) || (dir < 0 && n <= target - 4)) dir = -dir;
    }
    let app = target + (Math.random() < 0.5 ? 1 : -1);
    if (app === n) app = target + (target - app);
    if (Math.random() < 0.2) { const f = target + 7 <= HI ? target + 7 : target - 5; if (f !== n) app = f; }
    out.push(app);
    return out;
  }
  const COMP_SWING = { 4: [[[0, 0.5]], [[0, 0.3], [1.66, 0.3]], [[0.66, 0.3], [2.66, 0.4]], [[1, 0.3], [2.66, 0.6]], [[0, 0.25], [2, 0.3], [3.66, 0.2]]], 2: [[[0, 0.4]], [[0.66, 0.3]], [[0, 0.25], [1.66, 0.2]]], 1: [[[0, 0.3]]] };
  const COMP_BOSSA = { 4: [[[0, 0.45], [1.5, 0.45], [3, 0.4]], [[0.5, 0.4], [2, 0.4], [3.5, 0.4]], [[0, 0.4], [1.5, 0.3], [2.5, 0.3]]], 2: [[[0, 0.45], [1.5, 0.4]], [[0.5, 0.4]]], 1: [[[0, 0.4]]] };
  const pick = a => a[Math.floor(Math.random() * a.length)];
  function compPattern(tbl, beats, swing) {
    const out = [];
    for (let b0 = 0; b0 < beats;) {
      const len = beats - b0 >= 4 ? 4 : beats - b0 >= 2 ? 2 : 1;
      for (const [o, d] of pick(tbl[len])) out.push([b0 + (swing ? o : o), d]);
      b0 += len;
    }
    return out;
  }
  const sw = (x, ratio) => { const f = x - Math.floor(x); return Math.abs(f - 0.66) < 0.02 ? Math.floor(x) + ratio : x; };

  const swingRatio = spb => 60 / spb > 200 ? 0.6 : 0.66;
  const melodyBase = conc => 60 + conc - (conc > 6 ? 12 : 0);
  // La marimba i el cursor comparteixen els mateixos instants absoluts.
  A.permutationTiming = function (count, rhythm, style, t, spb, beats) {
    // Desplacem les corxeres a contratemps sense acumular retard entre pulsacions.
    const ratio = style === 'swing' ? swingRatio(spb) : 0.5;
    const time = beat => {
      const whole = Math.floor(beat), f = beat - whole;
      const offset = f <= 0.5 ? 2 * f * ratio : ratio + (2 * f - 1) * (1 - ratio);
      return t + (whole + offset) * spb;
    };
    const events = [];
    let beat = 0;
    for (let i = 0; i < count && beat < beats; i++) {
      const end = Math.min(beats, beat + 4 / rhythm[i]);
      events.push({ start: time(beat), end: time(end) });
      beat = end;
    }
    return events;
  };
  A.schedulePermutation = function (conc, seq, events) {
    events.forEach(({ start, end }, i) => {
      schedule('perm', start, end - start, (at, dur) => marimba(melodyBase(conc) + seq[i], at, dur));
    });
  };

  // Programa el baix i l’harmonia de l’acord. La fonamental es dona en to de concert.
  A.scheduleChord = function (st, info, conc, nextConc, beats, t, spb) {
    const instrument = (bus, synth) => (m, at, dur, strength) =>
      schedule(bus, at, dur, (start, length) => synth(m, start, length, strength));
    const playBass = instrument('bass', bass), playKeys = instrument('keys', ep), playPad = instrument('keys', pad);
    const s = st.style;
    if (s === 'click') return;
    const ratio = swingRatio(spb);
    const v = voicing(info, conc, st.voicing); st.voicing = v;
    const fifthOffset = info.tones[2].semis;
    if (s === 'swing') {
      const line = walk(info, conc, nextConc, beats, st.bassPrev); st.bassPrev = line[0];
      line.forEach((m, i) => playBass(m, t + i * spb, spb * 0.92, i === 0 ? 1 : 0.85));
      st.bassPrev = line[line.length - 1];
      for (const [o, d] of compPattern(COMP_SWING, beats, true)) { const tt = t + sw(o, ratio) * spb; v.forEach(m => playKeys(m, tt, d * spb, 0.75)); }
    } else if (s === 'bossa') {
      const r = nearest(conc, st.bassPrev ?? 36, 31, 45), f = r + fifthOffset <= 50 ? r + fifthOffset : r + fifthOffset - 12;
      for (let b0 = 0; b0 < beats; b0 += 2) {
        playBass(b0 % 4 === 0 ? r : f, t + b0 * spb, spb * Math.min(1.4, beats - b0), 0.95);
        if (b0 + 1.5 < beats) playBass(f, t + (b0 + 1.5) * spb, spb * 0.45, 0.7);
      }
      st.bassPrev = r;
      for (const [o, d] of compPattern(COMP_BOSSA, beats, false)) v.forEach(m => playKeys(m, t + o * spb, d * spb, 0.65));
    } else if (s === 'reggae') {
      // Acords curts a contratemps i baix sincopat amb la cinquena real de l’acord.
      const root = nearest(conc, st.bassPrev ?? 36, 31, 43);
      const fifth = nearest((conc + fifthOffset) % 12, root + 5, 31, 47);
      st.bassPrev = root;
      for (let b = 0; b < beats; b++) {
        const offbeat = t + (b + 0.5) * spb;
        v.forEach(m => playKeys(m, offbeat, 0.16 * spb, 0.72));
        if (b % 4 === 0) playBass(root, t + b * spb, Math.min(1.15, beats - b) * spb, 1);
        if (b % 4 === 1) playBass(fifth, offbeat, 0.42 * spb, 0.78);
        if (b % 4 === 2) playBass(root, t + b * spb, Math.min(1.35, beats - b) * spb, 0.92);
      }
    } else if (s === 'ballad') {
      const r = nearest(conc, st.bassPrev ?? 36, 28, 47);
      const fifth = r + fifthOffset <= 50 ? r + fifthOffset : r + fifthOffset - 12;
      for (let b0 = 0; b0 < beats; b0 += 2) playBass(b0 === 0 ? r : fifth, t + b0 * spb, spb * Math.min(1.9, beats - b0), 0.9);
      st.bassPrev = r;
      v.forEach((m, i) => playKeys(m, t + i * 0.035, beats * spb * 0.97, 0.6));
    } else if (s === 'simple') {
      // El baix alterna la fonamental i la cinquena cada dos temps. El piano toca l’acord cada quatre temps.
      const r = nearest(conc, st.bassPrev ?? 36, 28, 47);
      const fifth = r + fifthOffset <= 50 ? r + fifthOffset : r + fifthOffset - 12;
      for (let b0 = 0; b0 < beats; b0 += 2) playBass(b0 % 4 === 0 ? r : fifth, t + b0 * spb, spb * Math.min(1.8, beats - b0), 0.85);
      st.bassPrev = r;
      for (let b0 = 0; b0 < beats; b0 += 4) v.forEach(m => playKeys(m, t + b0 * spb, Math.min(4, beats - b0) * spb * 0.6, 0.6));
    } else if (s === 'pad') {
      const r = nearest(conc, st.bassPrev ?? 36, 31, 45); st.bassPrev = r;
      playBass(r, t, beats * spb * 0.98, 0.7);
      v.forEach(m => playPad(m, t, beats * spb, 1));
    }
  };
  // Programa la bateria per a una pulsació. El paràmetre b indica el temps dins del compàs.
  A.scheduleDrums = function (style, t, spb, b) {
    const ratio = swingRatio(spb);
    if (style === 'swing') {
      hit('ride', t, b % 2 ? 0.75 : 0.62);
      if (b % 2) { hit('ride', t + ratio * spb, 0.4); hit('hat', t, 0.55); }
      hit('kick', t, 0.12);
      if (Math.random() < 0.12) hit('snare', t + ratio * spb, 0.12 + Math.random() * 0.1);
    } else if (style === 'bossa') {
      hit('shaker', t, 0.5); hit('shaker', t + spb / 2, 0.35);
      const bar2 = Math.floor(b / 4) % 2;
      const rims = bar2 ? [1, 2.5] : [0, 1.5, 3];
      const pos = b % 4;
      for (const r of rims) if (Math.floor(r) === pos) hit('rim', t + (r - pos) * spb, 0.5);
      if (pos === 0 || pos === 2) hit('kick', t, 0.45);
      if (pos === 1 || pos === 3) hit('kick', t + spb / 2, 0.3);
    } else if (style === 'reggae') {
      // En el patró de reggae «one drop», el bombo i el cop de vora coincideixen al tercer temps.
      hit('hat', t, 0.28);
      hit('hat', t + spb / 2, 0.62);
      if (b % 4 === 2) { hit('kick', t, 0.85); hit('rim', t, 0.92); }
    } else if (style === 'simple') {
      if (b % 2) hit('hat', t, 0.7); else hit('kick', t, 0.35);
    } else if (style === 'ballad') {
      hit('brush', t, b % 2 ? 0.9 : 0.6);
      if (b % 2) hit('hat', t, 0.3);
      if (b % 4 === 0) hit('kick', t, 0.2);
    }
  };
  // Un sol atac de coixí, sense reverberació ni canvis als volums de la mescla.
  A.preview = async function (info, conc, ninth) {
    await A.ensure();
    const now = ctx.currentTime, t = now + 0.02, base = melodyBase(conc);
    const old = gen.preview;
    if (old) {
      old.gain.setTargetAtTime(0, now, 0.005);
      setTimeout(() => old.disconnect(), 60);
    }
    gen.preview = ctx.createGain();
    gen.preview.connect(master);
    backing.gain.cancelScheduledValues(now);
    backing.gain.setTargetAtTime(0.22, now, 0.012);
    backing.gain.setTargetAtTime(1, t + 0.43, 0.055);
    for (const tone of info.tones) pad(base + tone.semis, t, 0.45, 0.85, gen.preview);
    if (ninth) pad(base + 12 + ninth.semis, t, 0.45, 0.85, gen.preview);
    A.previewUntil = t + 0.6 + A.outLat();
  };
  // Acord sostingut del nivell Fàcil.
  A.drone = function (info, conc, st) {
    if (!ctx) return;
    A.cut();
    const t = ctx.currentTime + 0.03;
    const v = voicing(info, conc, st.voicing); st.voicing = v;
    const r = nearest(conc, st.bassPrev ?? 36, 31, 45); st.bassPrev = r;
    bass(r, t, 30, 0.6); v.forEach(m => pad(m, t, 30, 0.9));
  };
  A.mtof = mtof;
  window.AudioEngine = A;
})();

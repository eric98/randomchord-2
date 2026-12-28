/* SPDX-FileCopyrightText: 2026 Eric G.
 * SPDX-License-Identifier: GPL-3.0-only
 */
/* Motor d’àudio — programació anticipada dels sons, síntesi dels instruments i acompanyament. */
(function () {
  let ctx = null, master, backing, inputs, kitReady;
  let levels = {};
  const buses = ['click', 'bass', 'keys', 'drums', 'perm', 'solo'];
  const vol = {};
  const SMP = {};
  const sustained = [];
  const uiQueue = [];
  const touch = window.matchMedia?.('(pointer: coarse)')?.matches;
  const mtof = m => 440 * 2 ** ((m - 69) / 12);
  const A = { previewUntil: 0 };

  A.ensure = async function () {
    // Totes les pulsacions comparteixen la mescla i la bateria de la primera arrencada.
    if (!ctx) {
      const Context = window.AudioContext || window.webkitAudioContext;
      // Als mòbils deixem marge al dispositiu per omplir el búfer de sortida.
      ctx = new Context({ latencyHint: touch ? 'playback' : 'interactive' });
      buildMixer();
    }
    const active = ctx;
    // El navegador pot deixar resume() pendent si bloqueja la sortida de so.
    // Permetem reintentar-ho amb un altre gest sense duplicar el mesclador.
    if (ctx.state !== 'running') {
      let timer;
      try {
        await Promise.race([
          ctx.resume(),
          new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error('Àudio suspès')), 5000);
          })
        ]);
      } finally { clearTimeout(timer); }
    }
    if (ctx !== active) throw new Error('Àudio reiniciat');
    if (!kitReady) kitReady = renderKit();
    await kitReady;
    if (ctx !== active) throw new Error('Àudio reiniciat');
    return ctx;
  };
  A.ctx = () => ctx;
  A.now = () => (ctx ? ctx.currentTime : 0);
  A.outLat = () => (ctx ? (ctx.outputLatency || ctx.baseLatency || 0) : 0);

  // Comptadors locals des de l’obertura del context. No guardem cap mostra
  // ni cap historial de notes. Només consultem el dispositiu en obrir el detall.
  const timing = { late: 0, skipped: 0, maxDelay: 0 };
  A.diagnostics = () => {
    let gaps;
    try {
      gaps = ctx?.playbackStats?.underrunEvents ?? ctx?.playoutStats?.fallbackFramesEvents;
    } catch { /* Alguns navegadors restringeixen l’accés a les estadístiques. */ }
    return { ...timing, gaps: Number.isFinite(gaps) ? gaps : null };
  };

  function gainInto(destination, level) {
    const node = ctx.createGain();
    if (level !== undefined) node.gain.value = level;
    node.connect(destination);
    return node;
  }

  // Les fonts d’una veu s’aturen juntes. Desconnectem només la sortida
  // d’aquesta veu quan acaba, sense esperar que el navegador la reculli.
  function releaseOutput(source, output) {
    source.onended = () => {
      source.onended = null;
      output.disconnect();
    };
  }

  function buildMixer() {
    const compressor = ctx.createDynamicsCompressor();
    const settings = { threshold: -16, ratio: 3, attack: 0.004, release: 0.2 };
    for (const [param, value] of Object.entries(settings)) compressor[param].value = value;
    // El compressor encara pot deixar passar pics quan coincideixen molts atacs.
    // La corba conserva el senyal fins a ±0,8 i limita suaument els pics a ±0,96.
    // Dividim per dos a l’entrada perquè WaveShaper només admet l’interval [-1, 1].
    const limiter = ctx.createWaveShaper();
    limiter.curve = Float32Array.from({ length: 2049 }, (_, i) => {
      const x = (i - 1024) / 512;
      if (Math.abs(x) <= 0.8) return x;
      return Math.sign(x) * (0.8 + 0.16 * Math.tanh((Math.abs(x) - 0.8) / 0.16));
    });
    compressor.connect(gainInto(limiter, 0.5));
    limiter.connect(ctx.destination);
    master = gainInto(compressor);
    backing = gainInto(master);

    // L’escolta de l’acord va directament al volum general.
    const room = createRoom();
    for (const bus of buses) vol[bus] = gainInto(backing);
    vol.keys.connect(gainInto(room, 0.35));
    vol.drums.connect(gainInto(room, 0.18));
    vol.solo.connect(gainInto(room, 0.32));
    inputs = openInputs();
    A.applyVolumes(levels);
  }

  function createRoom() {
    if (touch) {
      // Dues reflexions curtes i sense realimentació estalvien la convolució
      // estèreo contínua. El senyal directe conserva l’atac i el volum.
      const room = ctx.createBiquadFilter();
      room.type = 'lowpass';
      room.frequency.value = 4200;
      for (const [seconds, level] of [[0.019, 0.12], [0.043, 0.075]]) {
        const delay = ctx.createDelay(0.05);
        delay.delayTime.value = seconds;
        room.connect(delay);
        delay.connect(gainInto(backing, level));
      }
      return room;
    }
    const room = ctx.createConvolver();
    room.buffer = impulse();
    // El convolucionador normalitza l’RMS de l’impuls. Amb la meitat de mostres,
    // compensem els 3 dB de diferència només al retorn de la sala.
    room.connect(gainInto(backing, 0.22 * Math.SQRT2));
    return room;
  }

  A.applyVolumes = function (values) {
    levels = values;
    if (!master) return;
    master.gain.value = levels.master ?? 1;
    for (const bus of buses) vol[bus].gain.value = (levels[bus] ?? 0.7) * 1.1;
  };

  // Els controls de volum són permanents. Les entrades es renoven en tallar el so.
  function openInputs() {
    const channels = Object.fromEntries(buses.map(bus => [bus, gainInto(vol[bus])]));
    // L’entrada conserva el nivell de referència del clic i respecta el volum general.
    channels.countIn = gainInto(master, 0.6 * 1.1);
    return channels;
  }

  function fadeOut(nodes, at, release = 0.005, detachMs = 60) {
    for (const node of nodes) node.gain.setTargetAtTime(0, at, release);
    setTimeout(() => {
      for (const node of nodes) node.disconnect();
    }, detachMs);
  }

  A.cut = function (at) {
    if (!inputs) return;
    const time = at ?? ctx.currentTime;
    clearSounds(time);
    A.previewUntil = 0;
    backing.gain.cancelScheduledValues(time);
    backing.gain.setTargetAtTime(1, time, 0.02);
    fadeOut(Object.values(inputs), time, 0.03, 600);
    for (const node of sustained) node.stop(time + 0.3);
    sustained.length = 0;
    inputs = openInputs();
  };

  // Canviar de guia o de solista manté la resta de la mescla.
  function cutBus(bus) {
    if (!inputs) return;
    const now = ctx.currentTime;
    T.sounds = T.sounds.filter(e => {
      if (e.bus !== bus) return true;
      cancelSound(e, now);
      return false;
    });
    fadeOut([inputs[bus]], now);
    inputs[bus] = gainInto(vol[bus]);
  }
  A.cutPermutation = () => cutBus('perm');
  A.cutSolo = () => cutBus('solo');

  function impulse() {
    // La primera meitat de la resposta de 2,2 s concentra prop del 99 % de l’energia.
    // En conservem l’envolupant i esvaïm la cua per escurçar la convolució estèreo.
    const n = Math.floor(ctx.sampleRate * 1.1), b = ctx.createBuffer(2, n, ctx.sampleRate);
    const left = b.getChannelData(0), right = b.getChannelData(1);
    const fade = ctx.sampleRate * 0.06;
    for (let i = 0; i < n; i++) {
      const gain = (1 - i / (2 * n)) ** 2.8 * Math.min(1, (n - 1 - i) / fade);
      left[i] = (Math.random() * 2 - 1) * gain;
      right[i] = (Math.random() * 2 - 1) * gain;
    }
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
  // Les rampes exponencials necessiten un valor inicial estrictament positiu.
  const floorGain = 0.0001;
  function attack(gain, start, peak, rise) {
    gain.setValueAtTime(floorGain, start);
    gain.exponentialRampToValueAtTime(peak, start + rise);
  }
  function strike(node, peak, rise, decay) {
    attack(node.gain, 0, peak, rise);
    node.gain.exponentialRampToValueAtTime(floorGain, rise + decay);
  }

  async function renderKit() {
    if (touch && !pianoBank.size) {
      for (const base of [150, 210, 300, 420]) {
        pianoBank.set(base, [pianoBuffer(base, 0.48), pianoBuffer(base, 0.7)]);
      }
    }
    const metal = (oc, out, base, dur, peak) => {
      const g = oc.createGain(); strike(g, peak, 0.002, dur);
      const hp = oc.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 6500;
      const bp = oc.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 9000; bp.Q.value = 0.6;
      for (const r of [2, 3, 4.16, 5.43, 6.79, 8.21]) { const o = oc.createOscillator(); o.type = 'square'; o.frequency.value = base * r; o.connect(bp); o.start(0); o.stop(dur + 0.05); }
      bp.connect(hp); hp.connect(g); g.connect(out);
    };
    const jobs = {
      ride: render(1.4, (oc, noise) => {
        metal(oc, oc.destination, 300, 1.2, 0.16);
        const n = noise(), hp = oc.createBiquadFilter(), g = oc.createGain();
        hp.type = 'highpass'; hp.frequency.value = 7000; strike(g, 0.22, 0.002, 0.9); n.connect(hp); hp.connect(g); g.connect(oc.destination); n.start(0);
      }),
      hat: render(0.12, (oc, noise) => {
        const n = noise(), hp = oc.createBiquadFilter(), g = oc.createGain();
        hp.type = 'highpass'; hp.frequency.value = 7500; strike(g, 0.5, 0.002, 0.06); n.connect(hp); hp.connect(g); g.connect(oc.destination); n.start(0);
        metal(oc, oc.destination, 400, 0.05, 0.15);
      }),
      kick: render(0.4, (oc) => {
        const o = oc.createOscillator(), g = oc.createGain();
        o.frequency.setValueAtTime(120, 0); o.frequency.exponentialRampToValueAtTime(44, 0.12);
        strike(g, 0.9, 0.003, 0.32); o.connect(g); g.connect(oc.destination); o.start(0); o.stop(0.4);
      }),
      snare: render(0.3, (oc, noise) => {
        const n = noise(), bp = oc.createBiquadFilter(), g = oc.createGain();
        bp.type = 'bandpass'; bp.frequency.value = 2200; bp.Q.value = 0.7; strike(g, 0.5, 0.002, 0.18); n.connect(bp); bp.connect(g); g.connect(oc.destination); n.start(0);
        const o = oc.createOscillator(), g2 = oc.createGain(); o.type = 'triangle'; o.frequency.value = 190; strike(g2, 0.4, 0.002, 0.08); o.connect(g2); g2.connect(oc.destination); o.start(0); o.stop(0.3);
      }),
      rim: render(0.08, (oc, noise) => {
        const o = oc.createOscillator(), g = oc.createGain(); o.frequency.value = 1750; strike(g, 0.5, 0.001, 0.03); o.connect(g); g.connect(oc.destination); o.start(0); o.stop(0.08);
        const n = noise(), bp = oc.createBiquadFilter(), g2 = oc.createGain(); bp.type = 'bandpass'; bp.frequency.value = 3500; bp.Q.value = 2; strike(g2, 0.4, 0.001, 0.02); n.connect(bp); bp.connect(g2); g2.connect(oc.destination); n.start(0);
      }),
      brush: render(0.45, (oc, noise) => {
        const n = noise(), bp = oc.createBiquadFilter(), g = oc.createGain();
        bp.type = 'bandpass'; bp.frequency.value = 3200; bp.Q.value = 0.5;
        strike(g, 0.18, 0.08, 0.34);
        n.connect(bp); bp.connect(g); g.connect(oc.destination); n.start(0);
      }),
      shaker: render(0.1, (oc, noise) => {
        const n = noise(), hp = oc.createBiquadFilter(), g = oc.createGain();
        hp.type = 'highpass'; hp.frequency.value = 6000; strike(g, 0.25, 0.012, 0.068);
        n.connect(hp); hp.connect(g); g.connect(oc.destination); n.start(0);
      }),
      clickHi: render(0.06, (oc) => { const o = oc.createOscillator(), g = oc.createGain(); o.frequency.value = 1900; strike(g, 0.8, 0.001, 0.04); o.connect(g); g.connect(oc.destination); o.start(0); o.stop(0.06); }),
      clickLo: render(0.06, (oc) => { const o = oc.createOscillator(), g = oc.createGain(); o.frequency.value = 1250; strike(g, 0.6, 0.001, 0.035); o.connect(g); g.connect(oc.destination); o.start(0); o.stop(0.06); })
    };
    // Si falla la síntesi d’un so, la resta continua disponible.
    const rendered = await Promise.allSettled(Object.values(jobs));
    Object.keys(jobs).forEach((name, i) => {
      if (rendered[i].status === 'fulfilled') SMP[name] = rendered[i].value;
    });
  }
  const drumNotes = { kick: 36, rim: 37, snare: 38, brush: 40, hat: 42, ride: 51, shaker: 82 };
  function percussion(name, t, gain, bus, kit) {
    schedule(bus, t, 0, at => {
      const sample = kit?.(drumNotes[name], gain);
      const buffer = kit ? sample?.buffer : SMP[name];
      if (!buffer || !inputs) return;
      const s = ctx.createBufferSource();
      s.buffer = buffer;
      if (sample) s.playbackRate.value = sample.rate;
      const output = gainInto(inputs[bus], gain * (sample?.gain ?? 1));
      s.connect(output);
      releaseOutput(s, output);
      s.start(Math.max(at, ctx.currentTime));
      return { cancel: () => s.stop() };
    });
  }
  A.click = (t, accent, gain, countIn) => percussion(accent ? 'clickHi' : 'clickLo', t,
    (gain ?? 1) * (accent ? 0.9 : 0.6), countIn ? 'countIn' : 'click');

  // ---- Instruments de so determinat ----
  // Un atac pendent es pot anul·lar. Una nota que ja sona només canvia de durada.
  function voice(nodes, gain, end, release, tail, pressure) {
    return {
      cancel(at = ctx.currentTime) { for (const o of nodes) o.stop(at); },
      resize(until) {
        if (ctx.currentTime >= end) return;
        const next = Math.max(ctx.currentTime + 0.008, until);
        pressure?.(next);
        gain.cancelScheduledValues(Math.min(next, end));
        gain.setTargetAtTime(floorGain, next, release);
        for (const o of nodes) o.stop(next + tail);
        end = next;
      }
    };
  }
  // En mode fàcil, una durada nul·la manté el so fins que A.cut tanca l’acord.
  function sustain(nodes, t) {
    for (const node of nodes) node.start(t);
    sustained.push(...nodes);
  }
  function bass(m, t, dur, v, { held } = {}) {
    const f = mtof(m), g = ctx.createGain(), lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.Q.value = 0.8;
    lp.frequency.setValueAtTime(f * 7 + 250, t); lp.frequency.exponentialRampToValueAtTime(f * 2.2 + 120, t + 0.22);
    const o1 = ctx.createOscillator(); o1.type = 'triangle'; o1.frequency.value = f;
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = f;
    const g2 = ctx.createGain(); g2.gain.value = 0.7;
    o1.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g); g.connect(inputs.bass);
    releaseOutput(o1, g);
    const end = dur === null ? null : t + Math.max(0.12, dur);
    attack(g.gain, t, 0.55 * v, 0.01);
    g.gain.exponentialRampToValueAtTime(0.22 * v, end === null ? t + 0.35 : Math.min(t + 0.35, end - 0.04));
    if (end === null) return sustain([o1, o2], t);
    const releaseAt = held ? end : end - 0.03;
    g.gain.setTargetAtTime(floorGain, releaseAt, 0.035);
    for (const o of [o1, o2]) { o.start(t); o.stop(end + 0.25); }
    return voice([o1, o2], g.gain, releaseAt, 0.035, 0.25);
  }
  function pianoOscillators(f, t, v, output) {
    const car = ctx.createOscillator(), mod = ctx.createOscillator(), mg = ctx.createGain();
    car.frequency.value = f; mod.frequency.value = f;
    mg.gain.setValueAtTime(f * 1.6 * v, t); mg.gain.exponentialRampToValueAtTime(f * 0.08 + 1, t + 0.7);
    mod.connect(mg); mg.connect(car.frequency);
    const tine = ctx.createOscillator(), tg = ctx.createGain(); tine.frequency.value = f * 7.1;
    tg.gain.setValueAtTime(0.03 * v, t); tg.gain.exponentialRampToValueAtTime(floorGain, t + 0.12);
    car.connect(output); tine.connect(tg); tg.connect(output);
    return [car, mod, tine];
  }

  // Al mòbil sintetitzem el timbre FM una vegada per registre i intensitat.
  // A partir de 0,7 s la modulació és constant. Cada bucle de 0,1 s conté
  // un nombre enter de períodes de la portadora i de la moduladora.
  const pianoBank = new Map();
  function pianoBuffer(base, strength) {
    const rate = 24000, step = 2 * Math.PI * base / rate;
    const buffer = ctx.createBuffer(1, rate * 0.8, rate);
    const data = buffer.getChannelData(0);
    let phase = 0, depth = 1.6 * strength, tine = 0.03 * strength;
    const decay = ((0.08 + 1 / base) / depth) ** (1 / (0.7 * rate));
    const fade = (floorGain / tine) ** (1 / (0.12 * rate));
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.sin(phase);
      if (i < 0.12 * rate) {
        data[i] += tine * Math.sin(i * step * 7.1);
        tine *= fade;
      }
      phase += step * (1 + depth * Math.sin(i * step));
      if (i < 0.7 * rate) depth *= decay;
    }
    return buffer;
  }
  function pianoSample(f, v, output) {
    const base = f < 180 ? 150 : f < 250 ? 210 : f < 355 ? 300 : 420;
    const source = ctx.createBufferSource();
    source.buffer = pianoBank.get(base)[v < 0.58 ? 0 : 1];
    source.loop = true; source.loopStart = 0.7; source.loopEnd = 0.8;
    source.playbackRate.value = f / base;
    source.connect(output);
    return [source];
  }
  function ep(m, t, dur, v) {
    const g = gainInto(inputs.keys), end = t + Math.max(0.1, dur);
    const nodes = touch ? pianoSample(mtof(m), v, g) : pianoOscillators(mtof(m), t, v, g);
    attack(g.gain, t, 0.16 * v, 0.006);
    g.gain.exponentialRampToValueAtTime(0.05 * v, Math.min(t + 1.6, end - 0.01)); g.gain.setTargetAtTime(floorGain, end, 0.09);
    releaseOutput(nodes[0], g);
    for (const o of nodes) { o.start(t); o.stop(end + 0.6); }
    return voice(nodes, g.gain, end, 0.09, 0.6);
  }
  function marimba(m, t, dur) {
    const nodes = [];
    // Fonamental de la làmina i un parcial agut curt per a l’atac de la baqueta.
    for (const [ratio, peak, length] of [[1, 0.34, Math.min(dur, 1.8)], [4, 0.09, Math.min(dur, 0.12)]]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = mtof(m) * ratio;
      o.connect(g); g.connect(inputs.perm);
      releaseOutput(o, g);
      attack(g.gain, t, peak, 0.004);
      g.gain.exponentialRampToValueAtTime(peak * 0.22, t + length * 0.7);
      g.gain.exponentialRampToValueAtTime(floorGain, t + length);
      o.start(t); o.stop(t + length);
      nodes.push(o);
    }
    return { cancel() { for (const o of nodes) o.stop(); } };
  }

  // Solista. Pes relatiu dels parcials abans d’aplicar la dinàmica de cada atac.
  const soloVoices = {
    guitar: { gain: 0.39, partials: [1, 0.41, 0.14, 0.05, 0.02, 0.09, 0.06, 0.025] },
    piano: { gain: 0.26, partials: [1, 0.7, 0.43, 0.24, 0.16, 0.095, 0.035, 0.055, 0.035] },
    sax: { gain: 0.26, partials: [1, 0.59, 0.73, 0.14, 0.27, 0.08, 0.13, 0.065, 0.045] },
    trumpet: { gain: 0.22, partials: [0.63, 1, 0.81, 0.6, 0.5, 0.38, 0.26, 0.17, 0.12, 0.09, 0.07, 0.05] }
  };
  A.synthVoices = Object.keys(soloVoices);

  // La pressió de l’aire varia a poc a poc. Un guany independent preserva
  // l’atac de la mostra i permet escurçar la nota sense reiniciar el buf.
  function windPressure(level, t, end, brass) {
    const depth = (brass ? 0.22 : 0.28) + Math.random() * 0.10;
    const swell = Math.random() < 0.45;
    function shape(until) {
      const duration = until - t, now = Math.max(t, ctx.currentTime);
      level.cancelScheduledValues(now);
      if (duration < 0.19 || until <= now) return;
      const amount = Math.min(1, (duration - 0.19) / 0.48);
      const step = Math.min(0.18, duration * 0.17);
      // Alternem petites davallades amb recuperacions de suport irregulars.
      let up = swell;
      for (let at = Math.max(t + 0.065, now); at < until - step; at += step * (0.65 + Math.random() * 0.6)) {
        const x = (at - t) / duration;
        const drift = (up ? 1 : -1) * (0.025 + Math.random() * 0.045);
        const support = swell ? 0.09 * Math.sin(Math.PI * x) : 0;
        level.setTargetAtTime(1 + amount * (support + drift - depth * x ** 1.5), at, step * 0.42);
        up = !up;
      }
      // Al final encara queda aire. El tall ràpid fins al silenci el fa la veu.
      level.setTargetAtTime(1 - amount * depth, Math.max(now, until - step), step * 0.48);
    }
    shape(end);
    return shape;
  }
  let noiseBuffer;
  // Un mateix soroll filtrat fa de buf, cop de martellet o fregament de la pua.
  function soloNoise(out, t, wind, level) {
    if (!noiseBuffer) {
      noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
    noise.buffer = noiseBuffer; noise.loop = true;
    filter.type = 'bandpass'; filter.frequency.value = wind ? 2300 : 1600;
    filter.Q.value = 0.8;
    const g = gainInto(out, level);
    g.gain.setTargetAtTime(wind ? level * 0.24 : 0, t, wind ? 0.036 : 0.01);
    noise.connect(filter); filter.connect(g);
    return noise;
  }

  // Corbes breus en cents. La nota de destí manté l'afinació del banc
  // i el desplaçament només afecta aquesta corda, mai l'acompanyament.
  function guitarPitch(detune, note, t, dur) {
    if (!detune || !note) return;
    if (note.slide) {
      detune.setValueAtTime(note.slide, t);
      detune.setTargetAtTime(0, t, Math.min(0.014, dur / 7));
    } else if (note.inflection === 'bend') {
      detune.setTargetAtTime(42, t + dur * 0.25, Math.min(0.03, dur / 9));
      detune.setTargetAtTime(0, t + dur * 0.65, Math.min(0.025, dur / 12));
    } else if (note.inflection === 'fall') {
      detune.setTargetAtTime(-130, t + dur * 0.78, Math.min(0.04, dur / 6));
    }
  }
  // Compartim un sol oscil·lador entre els parcials de la mateixa nota.
  // L'amplada i la velocitat del vibrato són aproximacions de síntesi.
  function windVibrato(nodes, t, dur, brass, measured) {
    const lfo = ctx.createOscillator(), vibrato = ctx.createGain();
    lfo.frequency.value = 4.9 + Math.random() * 0.6;
    vibrato.gain.value = 0;
    if (measured) {
      vibrato.gain.setTargetAtTime(brass ? 7 : 11, t + Math.min(0.12, dur * 0.25), Math.min(0.09, dur * 0.15));
    } else vibrato.gain.setTargetAtTime(brass ? 9 : 16, t + 0.16, 0.14);
    lfo.connect(vibrato);
    nodes.push(lfo);
    return vibrato;
  }
  // En els perfils de vent només modulem les notes marcades pel generador.
  // Apliquem els mateixos desplaçaments en cents a la síntesi i als bancs.
  function windPitch(detune, note, t, dur) {
    if (!detune) return;
    if (note.slide) {
      detune.setValueAtTime(note.slide, t);
      detune.setTargetAtTime(0, t, Math.min(0.025, dur / 7));
    } else if (note.inflection === 'bend') {
      detune.setTargetAtTime(26, t + dur * 0.25, Math.min(0.035, dur / 9));
      detune.setTargetAtTime(0, t + dur * 0.65, Math.min(0.025, dur / 12));
    } else if (note.inflection === 'fall') {
      detune.setTargetAtTime(-75, t + dur * 0.78, Math.min(0.035, dur / 7));
    }
  }
  // Una cua llarga emmascara la separació entre dues notes curtes.
  const soloRelease = (note, dur) => note.lag == null ? 0.032 : Math.max(0.005, Math.min(0.016, dur * 0.08));
  const windRelease = (note, dur, limit) => note.wind ? Math.max(0.003, Math.min(limit, dur * 0.08)) : limit;
  function soloTone(instrument, midi, t, dur, v, legato, note) {
    const { gain, partials } = soloVoices[instrument];
    const piano = instrument === 'piano', sax = instrument === 'sax';
    const wind = sax || instrument === 'trumpet';
    const f = mtof(midi), end = t + dur, release = wind ? windRelease(note, dur, 0.016) : soloRelease(note, dur);
    const port = wind ? gainInto(inputs.solo, 1) : inputs.solo;
    const g = gainInto(port, 0);
    const breath = (sax ? 0.95 : 0.32) * (legato ? 0.45 : 1);
    const nodes = [soloNoise(g, t, wind, wind ? breath : piano ? 0.32 : 0.45)];
    let dest = g, vibrato;
    if (wind) {
      // L’embocadura obre el timbre i el vibrato entra només si la nota s’allarga.
      dest = ctx.createBiquadFilter(); dest.type = 'lowpass'; dest.Q.value = 0.65;
      dest.frequency.setValueAtTime(f * (legato ? 4 : 1.6), t);
      dest.frequency.setTargetAtTime(sax ? 1800 + v * 600 : 2100 + v * 3500, t, sax ? 0.025 : 0.013);
      dest.frequency.setTargetAtTime(sax ? 1550 : 2700, t + 0.06, 0.13);
      dest.connect(g);
      if (!note.wind || note.inflection === 'vibrato')
        vibrato = windVibrato(nodes, t, dur, !sax, note.wind);
    }

    const scoop = note.wind ? 0 : (sax ? -48 : -18) * (0.65 + Math.random() * 0.7);
    function partial(n, level, cents = 0) {
      const o = ctx.createOscillator();
      const amp = gainInto(dest, level * v ** ((n - 1) * 0.25));
      // El piano estira lleument els parcials aguts i té cordes quasi a l’uníson.
      o.frequency.value = f * n * (piano ? Math.sqrt(1 + 0.00042 * (n * n - 1)) : 1);
      if (wind) {
        if (note.wind) windPitch(o.detune, note, t, dur);
        else {
          o.detune.setValueAtTime(legato ? -6 : scoop, t);
          o.detune.setTargetAtTime(0, t, sax ? 0.027 : 0.016);
        }
        vibrato?.connect(o.detune);
      } else {
        if (!note.slide) {
          o.detune.setValueAtTime(piano ? cents : 9 * v, t);
          o.detune.setTargetAtTime(cents, t, 0.027);
        }
        if (!piano) guitarPitch(o.detune, note, t, dur);
        // En apagar-se la corda, les freqüències altes decauen primer.
        amp.gain.setTargetAtTime(0, t, (piano ? 1.3 : 0.64) / n ** 1.15);
      }
      o.connect(amp); nodes.push(o);
    }
    partials.forEach((level, i) => partial(i + 1, level));
    if (piano) { partial(1, 0.32, 3.4); partial(2, 0.2, -3.1); }
    g.gain.setTargetAtTime(v * gain, t, wind ? (legato ? 0.004 : sax ? 0.014 : 0.008) : 0.0015);
    const pressure = wind ? windPressure(port.gain, t, end, !sax) : null;
    g.gain.setTargetAtTime(floorGain, end, release);
    releaseOutput(nodes[0], wind ? port : g);
    for (const source of nodes) { source.start(t); source.stop(end + 6 * release); }
    return voice(nodes, g.gain, end, release, 6 * release, pressure);
  }
  function sampleTone(sample, t, dur, velocity, bus, release, wind, note, legato) {
    const source = ctx.createBufferSource();
    const nodes = [source];
    source.buffer = sample.buffer;
    source.playbackRate.value = sample.rate;
    if (wind && note.wind) {
      windPitch(source.detune, note, t, dur);
      if (source.detune && note.inflection === 'vibrato')
        windVibrato(nodes, t, dur, wind === 'trumpet', true).connect(source.detune);
    } else if (!wind && note) guitarPitch(source.detune, note, t, dur);
    if (sample.loopEnd > sample.loopStart) {
      source.loop = true;
      source.loopStart = sample.loopStart;
      source.loopEnd = sample.loopEnd;
    }
    const port = wind ? gainInto(inputs[bus], 1) : inputs[bus];
    const g = gainInto(port, 0), end = t + dur;
    const pressure = wind ? windPressure(port.gain, t, end, wind === 'trumpet') : null;
    source.connect(g);
    releaseOutput(source, wind ? port : g);
    // Suavitzem l'atac lligat sense retallar el començament de la mostra.
    g.gain.setTargetAtTime(sample.gain * velocity, t, wind && note.wind && legato ? Math.min(0.004, dur * 0.08) : 0.001);
    g.gain.setTargetAtTime(floorGain, end, release);
    for (const node of nodes) {
      if (node === source) source.start(t, sample.start || 0);
      else node.start(t);
      node.stop(end + 6 * release);
    }
    return voice(nodes, g.gain, end, release, 6 * release, pressure);
  }
  A.scheduleSolo = function (instrument, notes, t, spb) {
    const sampler = window.Samples.get(instrument);
    if (!sampler && !Object.prototype.hasOwnProperty.call(soloVoices, instrument)) return;
    const timbre = window.Samples.base(instrument);
    const wind = ['sax', 'alto', 'trumpet'].includes(timbre) ? timbre : null;
    notes.forEach((note, i) => {
      const { midi, offset, duration, velocity = 0.8, lag = 0 } = note;
      if (duration <= 0 || velocity <= 0) return;
      const start = t + (offset + lag) * spb;
      const prev = notes[i - 1];
      // Dues notes de vent s'enllacen si l'anterior ocupa almenys el
      // 90 % de l'interval efectiu entre atacs, inclòs el desfasament.
      const legato = prev && midi !== prev.midi && (wind && note.wind
        ? prev.duration >= 0.9 * (offset + lag - prev.offset - (prev.lag ?? 0))
        : offset - prev.offset - prev.duration < 0.09);
      if (sampler) {
        const sample = sampler(midi, velocity);
        const gesture = wind || timbre === 'guitar' ? note : null;
        if (sample) schedule('solo', start, duration * spb,
          (at, dur) => sampleTone(sample, at, dur, velocity, 'solo',
            wind ? windRelease(note, dur, 0.015) : soloRelease(note, dur), wind, gesture, legato));
        return;
      }
      schedule('solo', start, duration * spb,
        (at, dur) => soloTone(instrument, midi, at, dur, velocity, legato, note));
    });
  };
  function pad(m, t, v, preview) {
    const f = mtof(m), g = ctx.createGain(), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400;
    const os = [-6, 6].map(dt => { const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f; o.detune.value = dt; o.connect(lp); return o; });
    lp.connect(g); g.connect(preview || inputs.keys);
    releaseOutput(os[0], g);
    attack(g.gain, t, 0.06 * v, preview ? 0.065 : 0.35);
    if (!preview) return sustain(os, t);
    const end = t + 0.45, release = 0.04, releaseAt = end - 0.05;
    g.gain.setValueAtTime(0.06 * v, releaseAt);
    g.gain.setTargetAtTime(floorGain, releaseAt, release);
    for (const o of os) { o.start(t); o.stop(end + 6 * release); }
  }

  // El patró es decideix per acord. Només es creen nodes per als atacs imminents.
  const T = { on: false, next: 0, origin: 0, timer: 0, sounds: [] };
  function setTempo(bpm) {
    T.spb = 60 / bpm;
    // Evitem preparar dos acords d’un temps abans d’haver mostrat el primer.
    T.ahead = touch ? Math.max(0.14, Math.min(0.2, T.spb - A.outLat() - 0.04)) : 0.14;
  }
  function cancelSound(event, at) {
    if (!event.voice) return;
    if (event.t > at) event.voice.cancel();
    // Un acord lligat pot durar molts compassos. Un cop esvaïda l’entrada
    // del canal, aturem també les fonts que seguirien sonant en silenci.
    else if (event.voice.resize && event.end > at + 0.3) event.voice.cancel(at + 0.3);
  }
  function clearSounds(at) {
    for (const e of T.sounds) cancelSound(e, at);
    T.sounds.length = 0;
  }
  // Si el fil principal s’encalla, Web Audio tocaria tots els atacs vençuts de cop.
  // Recuperem només el baix i el piano si encara poden sostenir la nota. El pols
  // següent continua al seu instant original, sense arrossegar el retard.
  function launch(event) {
    const now = ctx.currentTime;
    let start = event.t;
    if (start < now) {
      const delay = now - start;
      timing.late++;
      timing.maxDelay = Math.max(timing.maxDelay, Math.round(delay * 1000));
      start = now + 0.006;
      const harmony = event.bus === 'bass' || event.bus === 'keys';
      const expired = event.end > event.t && event.end <= start;
      if (expired || (delay > 0.04 && (!harmony || event.end - start < 0.12))) {
        timing.skipped++;
        return false;
      }
    }
    event.voice = event.play(start, Math.max(0, event.end - start));
    return !!event.voice;
  }
  function schedule(bus, t, dur, play) {
    const event = { bus, t, end: t + dur, play };
    if (!T.on) event.voice = play(t, dur);
    else if (t <= ctx.currentTime + T.ahead && !launch(event)) return;
    if (T.on || bus === 'perm' || bus === 'solo') T.sounds.push(event);
  }
  function tick() {
    if (!T.on) return;
    const horizon = ctx.currentTime + T.ahead;
    while (T.next < horizon) {
      T.onBeat(T.next, T.spb);
      T.next += T.spb;
    }
    // Preparar el solista o l’harmonia pot haver consumit el marge del pols.
    // Cada atac ha de consultar el rellotge actual, no el d’abans d’onBeat.
    T.sounds = T.sounds.filter(e => {
      const now = ctx.currentTime;
      if (!e.voice && e.t <= now + T.ahead && !launch(e)) return false;
      return e.t > now || (e.voice?.resize && e.end > now);
    });
  }
  A.start = function (bpm, onBeat, delay) {
    A.stop();
    setTempo(bpm); T.onBeat = onBeat; T.on = true;
    T.origin = T.next = ctx.currentTime + (delay ?? 0.12);
    tick(); T.timer = setInterval(tick, 25);
  };
  A.stop = function () {
    T.on = false; clearInterval(T.timer); uiQueue.length = 0;
    clearSounds(A.now());
  };
  // El proper gest obrirà un context nou. Les mostres ja preparades es poden
  // reutilitzar, però cap node ni cap esdeveniment del rellotge anterior.
  A.release = async function () {
    if (!ctx) return;
    const previous = ctx;
    A.stop();
    sustained.length = 0;
    A.previewUntil = 0;
    ctx = master = backing = inputs = null;
    for (const bus of buses) delete vol[bus];
    timing.late = timing.skipped = timing.maxDelay = 0;
    if (previous.state !== 'closed') await previous.close();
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
    setTempo(bpm);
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
  // El baix ja dona la fonamental. Al piano hi afegim la novena i, en un dominant
  // sense alteracions, substituïm la cinquena per la tretzena.
  function voicing(info, root, previous) {
    const ninth = info.tens.find(note => note.deg === 9);
    const thirteenth = info.q === '7' && info.tens.find(note => note.deg === 13);
    const pitches = new Set([(root + (ninth?.semis ?? 0)) % 12]);
    for (const tone of info.tones) {
      if (tone.deg === 1) continue;
      const voice = tone.deg === 5 && thirteenth ? thirteenth : tone;
      pitches.add((root + voice.semis) % 12);
    }

    // Per a cada possible nota inferior, les classes més greus pugen una octava.
    // Les veus queden dins d’una octava, amb la primera entre do3 i si3.
    const positions = Array.from(pitches, bottom => {
      const notes = Array.from(pitches, pc => pc + (pc < bottom ? 60 : 48)).sort((a, b) => a - b);
      const center = (notes[0] + notes[notes.length - 1]) / 2;
      const travel = previous?.length === notes.length
        ? notes.reduce((sum, note, i) => sum + Math.abs(note - previous[i]), 0)
        : 0;
      return { notes, cost: travel + 0.6 * Math.abs(center - 60) };
    });
    // En cas d’empat, conservem la posició més greu.
    positions.sort((a, b) => a.cost - b.cost || a.notes[0] - b.notes[0]);
    return positions[0].notes;
  }

  function nearest(pc, reference, low, high) {
    const first = Math.ceil((low - pc) / 12);
    const last = Math.floor((high - pc) / 12);
    if (first > last) return null;
    // A mig camí entre dues octaves (sis semitons), preferim la inferior.
    const octave = Math.ceil((reference - pc - 6) / 12);
    return pc + 12 * Math.min(last, Math.max(first, octave));
  }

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
  const COMP_SWING = { 3: [[[0, 0.4], [1.66, 0.3]], [[0, 0.35], [2, 0.4]]], 4: [[[0, 0.5]], [[0, 0.3], [1.66, 0.3]], [[0.66, 0.3], [2.66, 0.4]], [[1, 0.3], [2.66, 0.6]], [[0, 0.25], [2, 0.3], [3.66, 0.2]]], 2: [[[0, 0.4]], [[0.66, 0.3]], [[0, 0.25], [1.66, 0.2]]], 1: [[[0, 0.3]]] };
  const COMP_BOSSA = { 3: [[[0, 0.45], [1.5, 0.4]], [[0, 0.4], [2.5, 0.35]]], 4: [[[0, 0.45], [1.5, 0.45], [3, 0.4]], [[0.5, 0.4], [2, 0.4], [3.5, 0.4]], [[0, 0.4], [1.5, 0.3], [2.5, 0.3]]], 2: [[[0, 0.45], [1.5, 0.4]], [[0.5, 0.4]]], 1: [[[0, 0.4]]] };
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const sw = (x, ratio) => { const f = x - Math.floor(x); return Math.abs(f - 0.66) < 0.02 ? Math.floor(x) + ratio : x; };

  const swingRatio = spb => 60 / spb > 200 ? 0.6 : 0.66;
  const melodyBase = conc => 60 + conc - (conc > 6 ? 12 : 0);
  // La marimba i el cursor avancen a corxeres. El swing només desplaça el contratemps.
  A.permutationTiming = function (count, style, t, spb, beats) {
    const ratio = style === 'swing' ? swingRatio(spb) : 0.5;
    const time = i => t + (Math.floor(i / 2) + (i % 2 ? ratio : 0)) * spb;
    const events = [];
    for (let i = 0; i < count && i < beats * 2; i++) {
      events.push({ start: time(i), end: time(i + 1) });
    }
    return events;
  };
  A.schedulePermutation = function (conc, seq, events) {
    events.forEach(({ start, end }, i) => {
      schedule('perm', start, end - start, (at, dur) => marimba(melodyBase(conc) + seq[i], at, dur));
    });
  };

  // Programa el baix i l’harmonia de l’acord. La fonamental es dona en to de concert.
  A.scheduleChord = function (st, info, conc, nextConc, beats, t, spb, groups, tied = false) {
    const instrument = (bus, synth, level, release) => {
      const sampler = st.band?.[bus];
      return (m, at, dur, strength, options) => schedule(bus, at, dur, (start, length) => {
        if (!sampler) return synth(m, start, length, strength, options);
        const note = sampler(m, strength);
        if (note) return sampleTone(note, start, length, strength * level, bus, release);
      });
    };
    // El piano reparteix el nivell de l’acord entre les veus que sonen alhora.
    const playBass = instrument('bass', bass, 1.05, 0.035);
    const playKeys = instrument('keys', ep, 0.46, 0.055);
    const s = st.style;
    const ratio = swingRatio(spb);
    const v = voicing(info, conc, st.voicing); st.voicing = v;
    const fifthOffset = info.tones[2].semis;
    const root = nearest(conc, st.bassPrev ?? 36, 31, 45);
    const fifth = root + fifthOffset <= 50 ? root + fifthOffset : root + fifthOffset - 12;
    // A la balada les veus entren esglaonades, però totes acaben al mateix instant.
    function pianoBlock(start, duration, accent) {
      const step = s === 'ballad' ? Math.min(0.035, spb * 0.1) : 0;
      v.forEach((m, i) => playKeys(m, start + i * step, duration - i * step, 0.6 * accent));
    }
    // La lligadura conserva les mateixes veus fins al canvi real d’harmonia.
    if (tied && (s === 'simple' || s === 'ballad')) {
      const duration = beats * spb;
      st.bassPrev = root;
      playBass(root, t, duration, 0.9, { held: true });
      pianoBlock(t, duration, 1);
      return;
    }
    // El baix de swing s’apropa al següent acord al final del tram que li correspon.
    const line = s === 'swing' ? walk(info, conc, nextConc, beats, st.bassPrev) : null;
    st.bassPrev = line ? line[line.length - 1] : root;
    let offset = 0;
    for (const length of groups) {
      const start = t + offset * spb;
      const accent = offset === 0 ? 1 : 0.9;
      const low = (m, b, d, gain) => {
        if (b < length) playBass(m, start + b * spb, Math.min(d, length - b) * spb, gain);
      };
      const chord = (b, d, gain) => {
        if (b < length) v.forEach(m => playKeys(m, start + b * spb, Math.min(d, length - b) * spb, gain));
      };
      if (s === 'swing' || s === 'bossa') {
        const swing = s === 'swing';
        if (swing) {
          for (let b = 0; b < length; b++) low(line[offset + b], b, 0.92, b === 0 ? accent : 0.76);
        } else {
          low(root, 0, 1.4, accent);
          low(fifth, 1.5, 0.42, 0.65);
          if (length === 4) { low(fifth, 2, 1.4, 0.8); low(fifth, 3.5, 0.42, 0.65); }
        }
        // En amalgama, el primer atac de cada grup fixa l’accent. La resta admet síncopes.
        const patterns = (swing ? COMP_SWING : COMP_BOSSA)[length];
        const accentGroup = groups.length > 1 && !(tied && length === 4);
        const pattern = pick(accentGroup ? patterns.filter(p => p[0][0] === 0) : patterns);
        for (const [o, d] of pattern) chord(swing ? sw(o, ratio) : o, d, (swing ? 0.75 : 0.65) * (o ? 0.85 : accent));
      } else if (s === 'reggae') {
        low(root, 0, 1.15, accent);
        low(fifth, 1.5, 0.42, 0.75);
        if (length === 4) low(root, 2, 1.35, 0.85);
        for (let b = 0; b < length; b++) chord(b + 0.5, 0.16, b ? 0.62 : 0.75);
      } else if (s === 'ballad' || s === 'simple') {
        low(root, 0, 1.8, 0.9 * accent);
        if (length > 2) low(fifth, 2, 1.8, 0.72);
        pianoBlock(start, length * spb * (s === 'simple' ? 0.6 : 0.97), accent);
      }
      offset += length;
    }
  };

  // La posició es reinicia a cada grup, també quan se salta un acord a mig compàs.
  A.scheduleDrums = function (style, t, spb, pos, length = 4, downbeat = pos === 0, alternate = false, kit) {
    const hit = (name, at, gain) => percussion(name, at, gain, 'drums', kit);
    const ratio = swingRatio(spb);
    const accent = downbeat ? 1 : pos === 0 ? 0.88 : 0.68;
    if (style === 'swing') {
      hit('ride', t, 0.85 * accent);
      if (pos % 2) { hit('ride', t + ratio * spb, 0.4); hit('hat', t, 0.55); }
      hit('kick', t, pos === 0 ? 0.28 * accent : 0.12);
      if (Math.random() < 0.12) hit('snare', t + ratio * spb, 0.12 + Math.random() * 0.1);
    } else if (style === 'bossa') {
      hit('shaker', t, 0.65 * accent); hit('shaker', t + spb / 2, 0.35);
      const rims = length === 4 && alternate ? [1, 2.5] : [0, 1.5, 3];
      for (const r of rims) if (Math.floor(r) === pos) hit('rim', t + (r - pos) * spb, 0.5);
      if (pos === 0 || (length === 4 && pos === 2)) hit('kick', t, 0.55 * accent);
      else if (pos % 2) hit('kick', t + spb / 2, 0.3);
    } else if (style === 'reggae') {
      // El «one drop» cau al tercer temps del grup de quatre i a l’inici dels grups curts.
      hit('hat', t, 0.4 * accent);
      hit('hat', t + spb / 2, 0.62);
      if (pos === (length === 4 ? 2 : 0)) { hit('kick', t, 0.85); hit('rim', t, 0.92); }
    } else if (style === 'simple') {
      if (pos === 0 || (length === 4 && pos === 2)) hit('kick', t, 0.6 * accent);
      else hit('hat', t, 0.5);
    } else if (style === 'ballad') {
      hit('brush', t, 0.85 * accent);
      if (pos % 2) hit('hat', t, 0.3);
      if (pos === 0) hit('kick', t, 0.25 * accent);
    }
  };
  // Un sol atac de coixí, sense reverberació ni canvis als volums de la mescla.
  A.preview = async function (info, conc, ninth) {
    await A.ensure();
    const now = ctx.currentTime, t = now + 0.02, base = melodyBase(conc);
    if (inputs.preview) fadeOut([inputs.preview], now);
    inputs.preview = gainInto(master);
    backing.gain.cancelScheduledValues(now);
    backing.gain.setTargetAtTime(0.22, now, 0.012);
    backing.gain.setTargetAtTime(1, t + 0.43, 0.055);
    for (const tone of info.tones) pad(base + tone.semis, t, 0.85, inputs.preview);
    if (ninth) pad(base + 12 + ninth.semis, t, 0.85, inputs.preview);
    A.previewUntil = t + 0.6 + A.outLat();
  };
  // Acord sostingut del nivell Fàcil.
  A.drone = function (info, conc, st) {
    if (!ctx) return;
    A.cut();
    const t = ctx.currentTime + 0.03;
    const v = voicing(info, conc, st.voicing); st.voicing = v;
    const r = nearest(conc, st.bassPrev ?? 36, 31, 45); st.bassPrev = r;
    bass(r, t, null, 0.6); v.forEach(m => pad(m, t, 0.9));
  };
  A.mtof = mtof;
  window.AudioEngine = A;
})();

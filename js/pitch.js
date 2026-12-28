/* SPDX-FileCopyrightText: 2026 Eric G.
 * SPDX-License-Identifier: GPL-3.0-only
 */
/* El dispositiu processa el senyal del micròfon amb el detector YIN, filtra el soroll i rep les notes MIDI. */
(function () {
  const defaultFloor = 0.004;
  const P = {
    on: false, level: 0, floor: defaultFloor, sens: 0.5, holdMs: 70, minF: 55, maxF: 1500, aec: false,
    onOnset: null, onPitch: null, midiOn: false, midiNames: [], error: null,
    noSignal: false, noisy: false, muted: false, fallback: false, denoise: false, belowGate: false
  };
  let stream = null, src = null, an = null, silent = null, buf, raw, stride, timer = 0, sr = 48000;
  let checkInput = null;
  let nextAnalysis = 0;
  let cand = null, candSince = 0, stable = null, quietSince = 0;

  P.gate = () => Math.min(0.08, Math.max(0.0005, P.floor) * 2.2 * (1.7 - P.sens * 1.2));
  // La mateixa escala de −60 a 0 dBFS al faristol i a Configuració.
  P.meter = () => P.on && !P.muted && P.level > 0 ? Math.min(1, Math.max(0, 1 + Math.log10(P.level) / 3)) : 0;
  P.usable = () => P.on && !P.muted && !P.noSignal && !P.noisy;

  P.start = async function (ctx, deviceId) {
    if (P.on) return true;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { P.error = 'unsupported'; return false; }
    try {
      const audio = { channelCount: 1, echoCancellation: P.aec, noiseSuppression: false, autoGainControl: false };
      if (deviceId) audio.deviceId = { ideal: deviceId };
      stream = await navigator.mediaDevices.getUserMedia({ audio, video: false });
      const track = stream.getAudioTracks()[0];
      track.onended = () => { P.stop(); P.onEnded?.(); };
      P.muted = !!track.muted;
      track.onmute = track.onunmute = () => {
        P.muted = !!track.muted;
        stable = cand = null;
        P.level = 0;
        P.onPitch?.(null);
        P.onSignalChange?.();
      };
      src = ctx.createMediaStreamSource(stream);
      // Reduïm només les dades que analitza YIN. A 48 kHz, per exemple,
      // 1.024 mostres a 24 kHz cobreixen el mateix temps que 2.048 a 48 kHz.
      stride = 1;
      while (ctx.sampleRate / stride > 27000) stride *= 2;
      sr = ctx.sampleRate / stride;
      an = ctx.createAnalyser(); an.fftSize = 1024 * stride; src.connect(an);
      // Mantenim el graf actiu fins i tot sense acompanyament, sense reproduir el micròfon.
      silent = ctx.createGain();
      silent.gain.value = 0;
      an.connect(silent); silent.connect(ctx.destination);
      raw = new Float32Array(an.fftSize);
      buf = stride === 1 ? raw : new Float32Array(1024);
      checkInput = monitorInput(track, audio);
    } catch (e) {
      P.stop();
      P.error = e.name === 'NotAllowedError' ? 'denied' : 'failed';
      return false;
    }
    P.on = true; P.error = null; clearInterval(timer); timer = setInterval(loop, 12);
    return true;
  };
  P.stop = function () {
    P.on = false; clearInterval(timer);
    if (stream) stream.getTracks().forEach(t => { t.onended = t.onmute = t.onunmute = null; t.stop(); });
    src?.disconnect(); an?.disconnect(); silent?.disconnect();
    stream = src = an = silent = checkInput = null; stable = cand = null; quietSince = 0; P.level = 0;
    P.noSignal = P.noisy = P.muted = P.fallback = P.denoise = P.belowGate = false;
    nextAnalysis = 0;
    calib = null;
    if (P.onPitch) P.onPitch(null);
  };
  P.devices = async function () {
    try { return (await navigator.mediaDevices.enumerateDevices()).filter(x => x.kind === 'audioinput'); } catch (e) { return []; }
  };

  // Una pista pot enviar només zeros o, a l’altre extrem, soroll fort sense
  // cap altura. El primer senyal no nul només descarta el silenci inicial.
  function monitorInput(track, audio) {
    const start = performance.now();
    let received = false, loudSince = null, loudFrames = 0, cleanSince = null;
    const tried = new Set();
    function recover(setting) {
      if (tried.has(setting) || audio[setting] || !track.applyConstraints ||
          track.muted || track.enabled === false || document.hidden) return;
      tried.add(setting);
      // Només modifiquem la pista activa, sense canviar preferències ni permisos.
      track.applyConstraints({ ...audio, [setting]: true }).then(() => {
        if (stream?.getAudioTracks()[0] !== track || track.getSettings?.()[setting] === false) return;
        audio = { ...audio, [setting]: true };
        if (setting === 'noiseSuppression') P.denoise = true;
        else P.fallback = true;
        P.onSignalChange?.();
      }).catch(() => { /* Si el navegador no ho admet, conservem la pista original. */ });
    }
    return (rms, now, pitched) => {
      if (rms > 0) received = true;
      if (!received && now - start >= 2000) recover('echoCancellation');
      const silent = !received && now - start >= 5000;
      // 0,12 era el sostre de l’antic indicador. Una nota forta i periòdica
      // continua sent vàlida. Exigim lectures consecutives, també si el fil s’atura.
      if (!pitched && !track.muted && P.level >= 0.12 && rms >= 0.08) {
        if (loudSince === null) loudSince = now;
        loudFrames++;
      } else {
        loudSince = null;
        loudFrames = 0;
      }
      // Si el filtre interromp la pista un instant, els zeros o una sola
      // lectura neta no han de reactivar l’avaluació.
      if (loudFrames || !rms || track.muted) cleanSince = null;
      else if (cleanSince === null) cleanSince = now;
      const noisy = P.noisy
        ? cleanSince === null || now - cleanSince < (pitched ? 36 : 250)
        : loudFrames >= 24 && now - loudSince >= 1200;
      if (noisy) recover('noiseSuppression');
      if (P.noisy === noisy && P.noSignal === silent) return;
      P.noSignal = silent;
      P.noisy = noisy;
      if (calib && (silent || noisy)) calib = null;
      P.onSignalChange?.();
    };
  }

  function loop() {
    if (!P.on) return;
    const now = performance.now();
    // El soroll sense període exigeix recórrer tots els retards de YIN.
    // Mentre persisteix, el comprovem cada tres lectures per deixar marge a l’àudio.
    if (P.noisy && now < nextAnalysis) return;
    nextAnalysis = now + 36;
    an.getFloatTimeDomainData(raw);
    if (stride > 1) {
      // Mitjanes de blocs i filtre triangular per atenuar el soroll agut del micròfon.
      for (let i = 0; i < buf.length; i++) {
        let sum = 0;
        for (let j = 0; j < stride; j++) sum += raw[i * stride + j];
        buf[i] = sum / stride;
      }
      let prev = buf[0];
      for (let i = 1; i < buf.length - 1; i++) {
        const cur = buf[i];
        buf[i] = (prev + 2 * cur + buf[i + 1]) / 4;
        prev = cur;
      }
    }
    // Un desplaçament constant del senyal no ha de fer pujar el nivell ni el calibratge.
    let sum = 0, energy = 0;
    for (let i = 0; i < buf.length; i++) { sum += buf[i]; energy += buf[i] * buf[i]; }
    const rms = Math.sqrt(Math.max(0, energy / buf.length - (sum / buf.length) ** 2));
    P.level = P.level * 0.7 + rms * 0.3;
    if (calib) calib.push(rms);
    // Sense calibratge, admetem notes fins a 12 dB més fluixes només si
    // són molt periòdiques. Respectem sempre el llindar mesurat amb la banda.
    const gate = P.gate(), faint = rms < gate;
    P.belowGate = rms < (P.floor === defaultFloor ? gate / 4 : gate);
    const r = P.belowGate || P.muted ? null : yin(buf, sr);
    const pitched = r && (!faint || r.clarity >= 0.94) && r.f >= P.minF * 0.99 && r.f <= P.maxF * 1.01;
    checkInput(rms, now, pitched);
    if (!pitched) {
      cand = null;
      if (!faint) quietSince = 0;
      else if (!quietSince) quietSince = now;
      if (P.noisy || (quietSince && now - quietSince > 60)) stable = null;
      if (P.onPitch) P.onPitch(null);
    } else {
      quietSince = 0;
      const mf = 69 + 12 * Math.log2(r.f / 440), m = Math.round(mf);
      if (P.onPitch) P.onPitch({ midi: m, cents: Math.round((mf - m) * 100), freq: r.f, clarity: r.clarity });
      if (cand !== m) { cand = m; candSince = now; }
      else if (!calib && P.usable() && now - candSince >= P.holdMs && stable !== m) {
        stable = m;
        if (P.onOnset) P.onOnset(m, 'mic', (now - candSince) / 1000 + buf.length / (2 * sr));
      }
    }
  }

  // Algorisme YIN (de Cheveigné i Kawahara) amb interpolació parabòlica.
  function yin(x, rate) {
    const tauMax = Math.min(Math.ceil(rate / (P.minF * 0.98)), x.length >> 1);
    const tauMin = Math.max(2, Math.floor(rate / P.maxF));
    const W = x.length - tauMax;
    // Tan bon punt tenim el primer mínim fiable, estalviem la cerca de períodes més llargs.
    let run = 0, a = 1, b = 1;
    for (let tau = 1; tau <= tauMax; tau++) {
      let s = 0;
      for (let j = 0; j < W; j++) { const v = x[j] - x[j + tau]; s += v * v; }
      run += s;
      const c = run ? s * tau / run : 1;
      if (tau > tauMin && b < 0.15 && c >= b) {
        const den = a + c - 2 * b, shift = den ? (a - c) / (2 * den) : 0;
        return { f: rate / (tau - 1 + shift), clarity: 1 - b };
      }
      a = b; b = c;
    }
    return null;
  }

  // El calibratge mesura el soroll de fons i la part de l’acompanyament que capta el micròfon.
  let calib = null;
  P.calibrate = function (ms) {
    return new Promise(res => {
      if (!P.usable()) { res(null); return; }
      const samples = calib = [];
      setTimeout(() => {
        if (calib !== samples) { res(null); return; }
        const v = calib.slice().sort((a, b) => a - b); calib = null;
        const p95 = v.length ? v[Math.floor(v.length * 0.95)] : P.floor;
        P.floor = Math.max(0.0005, p95);
        res(P.floor);
      }, ms || 1800);
    });
  };

  // Entrada MIDI de tots els teclats i controladors connectats.
  P.midi = async function () {
    if (!navigator.requestMIDIAccess) { P.midiError = 'unsupported'; return false; }
    try {
      const acc = await navigator.requestMIDIAccess();
      P.midiOn = true;
      P.midiError = null;
      const bind = () => {
        P.midiNames = [];
        for (const inp of acc.inputs.values()) {
          if (inp.state === 'disconnected') { inp.onmidimessage = null; continue; }
          P.midiNames.push(inp.name || 'MIDI');
          inp.onmidimessage = e => { const [st, n, v] = e.data; if ((st & 0xf0) === 0x90 && v > 0 && P.onOnset) P.onOnset(n, 'midi', 0); };
        }
        if (P.onMidi) P.onMidi(P.midiNames);
      };
      bind(); acc.onstatechange = bind; return true;
    } catch (e) { P.midiError = 'denied'; return false; }
  };

  P._yin = yin;
  window.Pitch = P;
})();

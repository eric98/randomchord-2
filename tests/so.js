/* SPDX-FileCopyrightText: 2026 Eric G.
 * SPDX-License-Identifier: GPL-3.0-only
 */
// Comparació local de les dues sortides amb exactament les mateixes mostres.
(function () {
  const rate = 48000, spb = 60 / 260, bars = 12, repeats = 13;
  const frames = Math.round(bars * 4 * spb * rate);
  const duration = frames * repeats / rate;
  const buttons = [...document.querySelectorAll('button')];
  const status = document.getElementById('status'), time = document.getElementById('time');
  let clip, active;

  async function render() {
    // En aquesta pàgina aïllada, el motor prepara la mescla sense obrir la
    // sortida de baixa latència del navegador. La prova WAV sempre va primer.
    const Context = window.AudioContext;
    const engine = window.AudioEngine;
    let prepared;
    try {
      window.AudioContext = class extends OfflineAudioContext {
        constructor() { super(2, frames + 2 * rate, rate); }
        async resume() {} // El rellotge només arrenca amb startRendering().
      };
      prepared = engine.ensure();
    } finally { window.AudioContext = Context; }
    const offline = await prepared;
    engine.applyVolumes({ master: 0.75, click: 0.6, bass: 0.8, keys: 0.6, drums: 0.55 });
    const band = { style: 'swing' };
    const changes = [[2, 'm7', 7, 4], [7, '7', 0, 4], [0, 'maj7', 2, 8]];
    let beat = 0;
    for (let cycle = 0; cycle < bars / 4; cycle++) {
      for (const [root, quality, next, length] of changes) {
        const info = Theory.chordInfo(root, quality);
        const groups = Array(length / 2).fill(2);
        engine.scheduleChord(band, info, root, next, length, beat * spb, spb, groups, length === 8);
        for (let i = 0; i < length; i++, beat++) {
          const t = beat * spb, down = beat % 4 === 0;
          engine.scheduleDrums('swing', t, spb, beat % 2, 2, down);
          engine.click(t, beat % 2 === 0, down ? 1 : beat % 2 ? 0.78 : 0.88);
        }
      }
    }
    const mix = await offline.startRendering();
    const buffer = offline.createBuffer(2, frames, rate);
    const pcm = new DataView(new ArrayBuffer(frames * 4));
    for (let c = 0; c < 2; c++) {
      const input = mix.getChannelData(c), channel = buffer.getChannelData(c);
      for (let i = 0; i < frames; i++) {
        // Pleguem la cua dels plats sobre l’inici per no tallar-la a cada volta.
        const value = input[i] + (i < 2 * rate ? input[frames + i] : 0);
        const sample = Math.round(32767 * Math.max(-1, Math.min(1, value)));
        pcm.setInt16((i * 2 + c) * 2, sample, true);
        channel[i] = sample / 32768;
      }
    }
    return { buffer, url: URL.createObjectURL(wave(pcm)) };
  }

  function wave(pcm) {
    // Un sol WAV continu evita reinicis del reproductor entre voltes.
    const head = new DataView(new ArrayBuffer(44)), bytes = pcm.byteLength * repeats;
    const tag = (at, s) => [...s].forEach((ch, i) => head.setUint8(at + i, ch.charCodeAt(0)));
    const word = (at, n) => head.setUint16(at, n, true);
    const size = (at, n) => head.setUint32(at, n, true);
    tag(0, 'RIFF'); size(4, bytes + 36); tag(8, 'WAVEfmt '); size(16, 16);
    word(20, 1); word(22, 2); size(24, rate); size(28, rate * 4);
    word(32, 4); word(34, 16); tag(36, 'data'); size(40, bytes);
    return new Blob([head, ...Array(repeats).fill(new Blob([pcm]))], { type: 'audio/wav' });
  }

  function clock(seconds) {
    const two = n => String(Math.floor(n)).padStart(2, '0');
    return two(seconds / 60) + ':' + two(seconds % 60);
  }
  function controls(selected) {
    for (const button of buttons) {
      button.disabled = !!selected && button !== selected;
      button.setAttribute('aria-pressed', String(button === selected));
      button.querySelector('span').textContent = button === selected ? 'Atura' : 'Escolta';
    }
  }
  async function finish(run, message, done = false) {
    if (active !== run) return;
    active = null;
    clearInterval(run.timer);
    clearTimeout(run.timeout);
    if (done) time.textContent = clock(Math.round(duration));
    status.textContent = message;
    if (run.audio) {
      run.audio.onended = run.audio.onerror = null;
      run.audio.pause();
      run.audio.removeAttribute('src');
      run.audio.load();
    }
    if (run.ctx) {
      run.source.onended = null;
      await run.ctx.close().catch(() => {});
    }
    controls(null);
  }
  async function start(button) {
    if (active) return finish(active, 'Prova aturada.');
    const wav = button.id === 'wav', name = wav ? 'WAV' : 'Web Audio';
    const run = active = {};
    const ended = () => finish(run, wav ? 'WAV acabat. Prova Web Audio.' : 'Web Audio acabat.', true);
    const failed = () => finish(run, 'No s’ha pogut reproduir el so. Torna-ho a provar.');
    controls(button);
    time.textContent = '00:00';
    status.textContent = name + ' · Iniciant…';
    run.timeout = setTimeout(failed, 10000);
    try {
      if (wav) {
        run.audio = new Audio(clip.url);
        run.audio.onended = ended;
        run.audio.onerror = failed;
        await run.audio.play();
      } else {
        run.ctx = new AudioContext({ latencyHint: 'playback' });
        run.source = run.ctx.createBufferSource();
        run.source.buffer = clip.buffer;
        run.source.loop = true;
        run.source.connect(run.ctx.destination);
        run.source.onended = ended;
        await run.ctx.resume();
        if (active !== run) return;
        run.start = run.ctx.currentTime;
        run.source.start(run.start);
        run.source.stop(run.start + duration);
      }
      if (active !== run) return;
      clearTimeout(run.timeout);
      status.textContent = name + ' · Sonant';
      run.timer = setInterval(() => {
        time.textContent = clock(wav ? run.audio.currentTime : run.ctx.currentTime - run.start);
      }, 500);
    } catch { failed(); }
  }
  for (const button of buttons) button.onclick = () => start(button);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && active) finish(active, 'Prova aturada en amagar la pàgina.');
  });
  window.addEventListener('pagehide', e => {
    if (!e.persisted && clip) URL.revokeObjectURL(clip.url);
  });
  render().then(result => {
    clip = result;
    status.textContent = 'A punt';
    controls(null);
  }).catch(() => { status.textContent = 'No s’ha pogut preparar la prova. Recarrega la pàgina.'; });
})();

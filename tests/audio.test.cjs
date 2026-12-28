/* SPDX-FileCopyrightText: 2026 Eric G.
 * SPDX-License-Identifier: GPL-3.0-only
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// El rellotge d’àudio avança encara que un bloqueig impedeixi executar el temporitzador.
async function setup({ touch = false } = {}) {
  const attacks = [];
  let tick;
  const param = () => ({
    targets: [], cancelScheduledValues() {}, setValueAtTime() {}, exponentialRampToValueAtTime() {},
    setTargetAtTime(...args) { this.targets.push(args); }
  });
  class AudioContext {
    constructor(options) { this.options = options; }
    sampleRate = 48000;
    state = 'running';
    currentTime = 0;
    createGain() {
      return { gain: param(), destinations: [],
        connect(dest) { this.destinations.push(dest); }, disconnect() { this.destinations.length = 0; } };
    }
    createConvolver() { this.convolver = this.createGain(); return this.convolver; }
    createDelay() {
      const delay = { ...this.createGain(), delayTime: param() };
      (this.delays ??= []).push(delay);
      return delay;
    }
    createWaveShaper() { return this.createGain(); }
    createDynamicsCompressor() {
      return { ...this.createGain(), threshold: param(), ratio: param(), attack: param(), release: param() };
    }
    createBiquadFilter() { return { ...this.createGain(), frequency: param(), Q: param() }; }
    createBuffer(channels, frames, sampleRate) {
      const data = Array.from({ length: channels }, () => new Float32Array(frames));
      return { sampleRate, getChannelData: i => data[i] };
    }
    createBufferSource() {
      const pitch = [], clock = this;
      return {
        ...this.createGain(), playbackRate: param(), pitch,
        detune: { setValueAtTime(...args) { pitch.push(args); }, setTargetAtTime(...args) { pitch.push(args); } },
        start(t) { this.t = t; attacks.push(this); },
        stop(end = clock.currentTime) { this.end = end; }
      };
    }
    createOscillator() { return { ...this.createBufferSource(), frequency: param() }; }
  }
  class OfflineAudioContext extends AudioContext {
    createBufferSource() { return { ...super.createBufferSource(), start() {} }; }
    startRendering() { return {}; }
  }
  const ctx = {
    AudioContext, OfflineAudioContext, clearInterval() {}, setTimeout(fn) { fn(); },
    matchMedia: query => ({ matches: touch && query === '(pointer: coarse)' }),
    setInterval(fn) { tick = fn; }
  };
  ctx.window = ctx;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../js/audio.js'), 'utf8'), ctx);
  const audio = ctx.AudioEngine;
  const clock = await audio.ensure();
  function wake(t) { clock.currentTime = t; tick(); audio.pump(); }
  return { audio, attacks, wake, ctx };
}

test('El retard del solista no desplaça el clic i els gestos de guitarra no afecten el piano', async () => {
  const { audio, attacks, ctx } = await setup();
  ctx.Samples = { base: id => id, get: () => () => ({ rate: 1, gain: 1 }) };
  const notes = [{ offset: 0, slide: -100 }, { offset: 1, inflection: 'bend' }, { offset: 2, inflection: 'fall' }]
    .map(n => ({ ...n, midi: 63, duration: 0.6, lag: 0.02 }));
  audio.scheduleSolo('guitar', notes, 1, 0.5);
  assert.deepEqual(attacks.map(a => a.t), [1.01, 1.51, 2.01]);
  assert.deepEqual(attacks.map(a => a.pitch.map(p => p[0])), [[-100, 0], [42, 0], [-130]]);
  for (const note of attacks) {
    assert.ok(note.pitch.every(([, t]) => t >= note.t && t < note.t + 0.3));
    assert.equal(note.playbackRate.value, 1);
  }
  audio.scheduleSolo('piano', notes, 1, 0.5);
  assert.ok(attacks.slice(3).every(n => !n.pitch.length));
  audio.click(1);
  assert.equal(attacks.at(-1).t, 1);
});

test('Als vents mesurats només les notes marcades modulen l’afinació, també als bancs enregistrats', async () => {
  const { audio, attacks, ctx } = await setup();
  ctx.Samples = {
    base: id => id.replace('sample-', ''),
    get: id => id.startsWith('sample-') ? () => ({ rate: 1.2, gain: 1 }) : null
  };
  for (const id of ['sax', 'trumpet', 'sample-sax', 'sample-alto', 'sample-trumpet']) {
    const bank = id.startsWith('sample-');
    const notes = [{}, { slide: -50 }, { slide: 38 }, { inflection: 'bend' }, { inflection: 'fall' }, { inflection: 'vibrato' }]
      .map((n, i) => ({ ...n, wind: true, midi: 60 + i, offset: i, duration: 0.8, lag: 0.02 }));
    attacks.length = 0;
    audio.scheduleSolo(id, notes, 1, 0.5);
    const tones = attacks.filter(a => bank ? a.playbackRate.value : a.frequency?.value > 100);
    const lfos = attacks.filter(a => a.frequency?.value < 10);
    assert.equal(lfos.length, 1, id);
    const amplitude = lfos[0].destinations[0];
    assert.equal(amplitude.gain.targets[0][0], id.endsWith('trumpet') ? 7 : 11);
    const curves = [[], [-50, 0], [38, 0], [26, 0], [-75], []];
    for (const [i, note] of notes.entries()) {
      const start = 1 + (i + note.lag) * 0.5;
      const voices = tones.filter(a => a.t === start);
      assert.ok(voices.length > 0, id);
      for (const voice of voices) {
        assert.deepEqual(voice.pitch.map(p => p[0]), curves[i]);
        assert.ok(voice.pitch.every(([, t]) => t >= start && t < start + 0.4));
        if (bank) assert.equal(voice.playbackRate.value, 1.2);
        assert.equal(amplitude.destinations.includes(voice.detune), note.inflection === 'vibrato');
        if (note.inflection === 'vibrato') {
          assert.equal(lfos[0].t, voice.t);
          assert.equal(lfos[0].end, voice.end);
        }
      }
    }
  }
});

test('El lligat dels vents té en compte el desfasament, les repeticions i la durada fins al següent atac', async () => {
  const { audio, attacks, ctx } = await setup();
  ctx.Samples = { base: () => 'sax', get: id => id === 'sax' ? null : () => ({ rate: 1, gain: 1 }) };
  for (const bank of [false, true]) {
    attacks.length = 0;
    const notes = [60, 62, 64, 64].map((midi, i) => ({
      midi, wind: true, offset: i * 0.25, lag: i === 1 ? 0.025 : 0, duration: 0.21
    }));
    audio.scheduleSolo(bank ? 'sample-sax' : 'sax', notes, 1, 0.5);
    const tones = attacks.filter(a => bank ? a.playbackRate.value : a.frequency?.value > 100);
    for (const [i, note] of notes.entries()) {
      const start = 1 + (note.offset + note.lag) * 0.5;
      const voice = tones.find(a => a.t === start);
      const gain = bank ? voice.destinations[0].gain : voice.destinations[0].destinations[0].destinations[0].gain;
      const [[, attack, rise], [, end, release]] = gain.targets;
      assert.equal(attack, start);
      assert.equal(rise, i === 2 ? 0.004 : bank ? 0.001 : 0.014);
      assert.equal(end, start + 0.105);
      assert.equal(release, 0.105 * 0.08);
      assert.equal(voice.end, end + 6 * release);
    }
  }
});

test('El vent lliure conserva el vibrato de síntesi i la cua habitual', async () => {
  const { audio, attacks, ctx } = await setup();
  ctx.Samples = { base: id => id, get: () => null };
  audio.scheduleSolo('trumpet', [{ midi: 60, offset: 0, duration: 0.2 }], 1, 0.5);
  const lfo = attacks.find(a => a.frequency?.value < 10);
  assert.deepEqual(lfo.destinations[0].gain.targets, [[9, 1.16, 0.14]]);
  assert.equal(lfo.end, 1.1 + 6 * 0.016);
});

test('Un bloqueig del navegador no apila clics, cops ni corxeres vençuts en reprendre el pols', async () => {
  const { audio, attacks, wake } = await setup();
  const beats = [];
  audio.start(120, (t, spb) => {
    audio.at(t, at => beats.push(at));
    audio.click(t);
    audio.scheduleDrums('simple', t, spb, 0);
    if (t === 0.15) audio.schedulePermutation(0, [0, 4, 7, 11], audio.permutationTiming(4, 'simple', t, spb, 4));
  }, 0.15);
  wake(0.06);
  assert.equal(attacks.length, 4);
  wake(0.85);
  // El clic, el bombo del segon temps i les dues corxeres passades es descarten.
  assert.deepEqual(attacks.slice(4).map(n => n.t), [0.9, 0.9]);
  wake(1.05);
  assert.deepEqual(attacks.slice(6).map(n => n.t), [1.15, 1.15]);
  wake(1.16);
  assert.deepEqual(beats, [0.15, 0.65, 1.15]);
});

test('El baix i el piano recuperen la durada restant sense endarrerir el següent atac', async () => {
  const { audio, attacks, wake } = await setup();
  const chord = { q: 'maj7', tones: [0, 4, 7, 11].map((semis, i) => ({ semis, deg: 2 * i + 1 })), tens: [] };
  audio.start(120, (t, spb) => {
    if (t === 0.15) audio.scheduleChord({ style: 'simple' }, chord, 0, 5, 4, t, spb, [4]);
    audio.click(t);
  }, 0.15);
  wake(0.48);
  assert.ok(attacks.every(n => n.t > 0.48 && n.t < 0.5));
  const bass = attacks.find(n => n.type === 'triangle');
  assert.ok(Math.abs(bass.end - (0.15 + 1.8 * 0.5 + 0.25)) < 1e-8);
  const piano = attacks.find(n => n.frequency.value > 100);
  assert.ok(Math.abs(piano.end - (0.15 + 4 * 0.5 * 0.6 + 0.6)) < 1e-8);
  wake(0.55);
  assert.equal(attacks.at(-1).t, 0.65);
});

test('Un bloqueig durant la preparació d’un compàs no fa coincidir els atacs pendents', async () => {
  const { audio, attacks, wake } = await setup();
  audio.start(120, t => {
    if (t === 0.1) {
      audio.click(0.55);
      audio.click(0.59);
      audio.click(0.8);
    } else {
      // El rellotge d’àudio segueix avançant mentre es prepara el segon temps.
      audio.ctx().currentTime = 0.68;
    }
  }, 0.1);
  wake(0.48);
  assert.deepEqual(attacks.map(a => a.t), [0.8]);
  assert.deepEqual({ ...audio.diagnostics() }, { late: 2, skipped: 2, maxDelay: 130, gaps: null });
  audio.stop();
  assert.equal(audio.diagnostics().skipped, 2);
});

test('En una pantalla tàctil el motor prepara el pols abans d’una pausa de 180 ms', async () => {
  const { audio, attacks, wake } = await setup({ touch: true });
  assert.equal(audio.ctx().options.latencyHint, 'playback');
  audio.start(120, t => audio.click(t), 0.15);
  assert.deepEqual(attacks.map(a => a.t), [0.15]);
  wake(0.18);
  wake(0.48);
  assert.deepEqual(attacks.map(a => a.t), [0.15, 0.65]);
  wake(0.66);
  assert.deepEqual(attacks.map(a => a.t), [0.15, 0.65]);
  assert.equal(audio.diagnostics().late, 0);
  assert.equal((await setup()).audio.ctx().options.latencyHint, 'interactive');
});

test('El piano mòbil conserva afinació i durada amb una font per tecla i reutilitza bucles sense salts', async () => {
  const chord = { q: 'maj7', tones: [0, 4, 7, 11].map((semis, i) => ({ semis, deg: 2 * i + 1 })), tens: [] };
  const desktop = await setup(), mobile = await setup({ touch: true });
  assert.ok(desktop.audio.ctx().convolver);
  assert.ok(!mobile.audio.ctx().convolver);
  assert.deepEqual(mobile.audio.ctx().delays.map(d => d.delayTime.value), [0.019, 0.043]);
  const banks = new Set();
  for (const style of ['simple', 'reggae']) for (let root = 0; root < 12; root++) {
    for (const { audio, attacks } of [desktop, mobile]) {
      attacks.length = 0;
      audio.scheduleChord({ style }, chord, root, 5, 4, 1, 0.5, [4], true);
    }
    const piano = mobile.attacks.filter(n => n.loop);
    const oscillators = desktop.attacks.filter(n => n.frequency && !n.type);
    assert.ok(piano.length >= 4);
    assert.equal(oscillators.length, piano.length * 3);
    for (const [i, note] of piano.entries()) {
      const car = oscillators[i * 3];
      assert.equal(note.t, car.t);
      assert.equal(note.end, car.end);
      const samples = note.buffer.getChannelData(0), rate = note.buffer.sampleRate;
      const start = Math.round(note.loopStart * rate), end = Math.round(note.loopEnd * rate);
      assert.equal(end, samples.length);
      assert.ok(Math.abs(samples[start] - samples[end - 1]) < 0.13);
      let cycles = 0;
      for (let k = start; k < end; k++) {
        if (samples[k] <= 0 && samples[k + 1 === end ? start : k + 1] > 0) cycles++;
      }
      const freq = cycles * rate / (end - start) * note.playbackRate.value;
      assert.ok(Math.abs(freq - car.frequency.value) < 0.001);
      banks.add(note.buffer);
    }
  }
  assert.ok(banks.size <= 8);
});

test('El diagnòstic diferencia els retards del programa dels talls que mesura el navegador', async () => {
  const { audio } = await setup();
  const clock = audio.ctx();
  assert.equal(audio.diagnostics().gaps, null);
  clock.playoutStats = { fallbackFramesEvents: 2 };
  assert.equal(audio.diagnostics().gaps, 2);
  clock.playbackStats = { underrunEvents: 0 };
  assert.deepEqual({ ...audio.diagnostics() }, { late: 0, skipped: 0, maxDelay: 0, gaps: 0 });
  Object.defineProperty(clock, 'playbackStats', { get() { throw new Error('Accés restringit'); } });
  assert.equal(audio.diagnostics().gaps, null);
});

test('Mitja hora a 200 bpm amb pauses del navegador conserva el pols i allibera les veus', async () => {
  const { audio, attacks, wake } = await setup({ touch: true });
  let beats = 0;
  audio.start(200, (t, spb) => {
    audio.click(t);
    audio.scheduleDrums('simple', t, spb, 0);
    beats++;
  }, 0.15);
  for (let ms = 0; ms < 1800000; ms += 25) {
    // Cada minut saltem sis execucions del temporitzador just abans d’un temps.
    const phase = ms % 60000;
    if (phase > 12000 && phase < 12175) continue;
    wake(ms / 1000);
    // Simulem el final de totes dues mostres al cap de mig segon.
    while (attacks.length && attacks[0].t + 0.5 <= ms / 1000) {
      const [click, kick] = attacks.splice(0, 2);
      const output = click.destinations[0], channel = output.destinations[0];
      click.onended();
      assert.equal(output.destinations.length, 0);
      assert.equal(channel.destinations.length, 1);
      assert.equal(kick.destinations[0].destinations.length, 1);
      kick.onended();
    }
  }
  assert.equal(beats, 6001); // El primer temps de la mitja hora següent ja està preparat.
  assert.equal(audio.diagnostics().late, 0);
  audio.stop();
});

test('Aturar una lligadura llarga allibera també les fonts de baix i piano i els atacs futurs', async () => {
  const { audio, attacks } = await setup();
  const chord = { q: 'maj7', tones: [0, 4, 7, 11].map((semis, i) => ({ semis, deg: 2 * i + 1 })), tens: [] };
  audio.start(120, (t, spb) => {
    audio.scheduleChord({ style: 'simple' }, chord, 0, 5, 32, t, spb, [4], true);
    audio.click(t + 0.08);
  }, 0.04);
  assert.ok(attacks.some(a => a.end > 16));
  audio.ctx().currentTime = 0.1;
  audio.stop();
  audio.cut();
  assert.ok(attacks.filter(a => a.frequency).every(a => a.end <= 0.4));
  assert.equal(attacks.at(-1).end, 0.1);
});

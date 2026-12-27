/* SPDX-FileCopyrightText: 2026 Eric G.
 * SPDX-License-Identifier: GPL-3.0-only
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// El rellotge d’àudio avança encara que un bloqueig impedeixi executar el temporitzador.
async function setup() {
  const attacks = [];
  let tick;
  const param = () => ({
    targets: [], cancelScheduledValues() {}, setValueAtTime() {}, exponentialRampToValueAtTime() {},
    setTargetAtTime(...args) { this.targets.push(args); }
  });
  class AudioContext {
    sampleRate = 48000;
    state = 'running';
    currentTime = 0;
    createGain() { return { gain: param(), destinations: [], connect(dest) { this.destinations.push(dest); } }; }
    createConvolver() { return this.createGain(); }
    createWaveShaper() { return this.createGain(); }
    createDynamicsCompressor() {
      return { ...this.createGain(), threshold: param(), ratio: param(), attack: param(), release: param() };
    }
    createBiquadFilter() { return { ...this.createGain(), frequency: param(), Q: param() }; }
    createBuffer(_channels, frames) { return { getChannelData: () => new Float32Array(frames) }; }
    createBufferSource() {
      const pitch = [];
      return {
        ...this.createGain(), playbackRate: param(), pitch,
        detune: { setValueAtTime(...args) { pitch.push(args); }, setTargetAtTime(...args) { pitch.push(args); } },
        start(t) { this.t = t; attacks.push(this); },
        stop(end) { this.end = end; }
      };
    }
    createOscillator() { return { ...this.createBufferSource(), frequency: param() }; }
  }
  class OfflineAudioContext extends AudioContext {
    createBufferSource() { return { ...super.createBufferSource(), start() {} }; }
    startRendering() { return {}; }
  }
  const ctx = {
    AudioContext, OfflineAudioContext, clearInterval() {},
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

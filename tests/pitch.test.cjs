/* SPDX-FileCopyrightText: 2026 Eric G.
 * SPDX-License-Identifier: GPL-3.0-only
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Injectem mostres al mateix analitzador que utilitza l’aplicació, sense obrir cap micròfon.
const script = new vm.Script(fs.readFileSync(path.join(__dirname, '../js/pitch.js'), 'utf8'));
async function microphone(sampleRate = 48000) {
  let time = 0, tick, finish, input, last, seed = 12;
  const attacks = [], window = {}, track = { stop() {} };
  const stream = { getTracks: () => [track], getAudioTracks: () => [track] };
  script.runInNewContext({
    window, performance: { now: () => time },
    navigator: { mediaDevices: { getUserMedia: async () => stream } },
    setInterval(fn) { tick = fn; }, clearInterval() {},
    setTimeout(fn) { finish = fn; }
  });
  const node = () => ({ connect() {}, disconnect() {}, gain: {} });
  const audio = {
    sampleRate, createGain: node, createMediaStreamSource: node,
    createAnalyser: () => ({ ...node(), getFloatTimeDomainData: data => input(data) })
  };
  const pitch = window.Pitch;
  pitch.onPitch = p => { last = p; };
  pitch.onOnset = note => attacks.push(note);
  assert.ok(await pitch.start(audio));
  function feed(hz, amplitude, { noise = 0, dc = 0, frames = 12 } = {}) {
    input = data => {
      for (let i = 0; i < data.length; i++) {
        const phase = 2 * Math.PI * hz * (time / 1000 + i / sampleRate);
        seed = (1664525 * seed + 1013904223) >>> 0;
        data[i] = dc + amplitude * (Math.sin(phase) + 0.3 * Math.sin(2 * phase)) + noise * (seed / 2 ** 31 - 1);
      }
    };
    for (let i = 0; i < frames; i++) { time += 12; tick(); }
    return last;
  }
  return { pitch, feed, attacks, finish: () => finish() };
}

test('El detector conserva el registre i l’afinació en reduir el mostreig intern', async () => {
  for (const rate of [16000, 32000, 44100, 48000, 88200, 96000, 192000]) {
    const { feed, attacks } = await microphone(rate);
    for (const hz of [55, 110, 220, 440, 880, 1500]) {
      const note = feed(hz, 0.12);
      assert.ok(note, rate + ' Hz, nota ' + hz);
      assert.ok(Math.abs(1200 * Math.log2(note.freq / hz)) < 10, rate + ' Hz, nota ' + hz + ' → ' + note.freq);
    }
    assert.deepEqual(attacks, [33, 45, 57, 69, 81, 90]);
  }
});

test('Una nota fluixa i periòdica es detecta amb poc guany i no es compta dues vegades', async () => {
  const { pitch, feed, attacks } = await microphone();
  assert.equal(feed(220, 0.005, { noise: 0.0005 }).midi, 57);
  assert.ok(pitch.level < pitch.gate());
  assert.equal(pitch.belowGate, false);
  feed(220, 0.006);
  assert.deepEqual(attacks, [57]);
  assert.equal(feed(220, 0.00005), null);
  assert.equal(pitch.belowGate, true);
  feed(220, 0.005);
  assert.deepEqual(attacks, [57, 57]);
  pitch.stop();
  assert.equal(pitch.belowGate, false);
});

test('El soroll no genera notes i una nota amb soroll afegit conserva l’altura', async () => {
  const { pitch, feed, attacks } = await microphone();
  assert.equal(feed(0, 0, { noise: 0.12 }), null);
  assert.equal(pitch.belowGate, false);
  assert.equal(feed(220, 0.005, { noise: 0.005 }), null);
  assert.equal(pitch.belowGate, false);
  assert.deepEqual(attacks, []);
  assert.equal(feed(220, 0.1, { noise: 0.075 }).midi, 57);
  assert.deepEqual(attacks, [57]);
});

test('El desplaçament continu no infla el calibratge i es respecta el llindar mesurat', async () => {
  const { pitch, feed, attacks, finish } = await microphone();
  const quiet = pitch.calibrate();
  feed(0, 0, { dc: 0.05, noise: 0.0002 });
  finish();
  assert.ok((await quiet) < 0.001);
  assert.equal(feed(440, 0.002, { dc: 0.05 }).midi, 69);
  const band = pitch.calibrate();
  feed(330, 0.01);
  finish();
  assert.ok((await band) > 0.006);
  assert.equal(feed(330, 0.01), null);
  assert.equal(pitch.belowGate, true);
  assert.deepEqual(attacks, [69]);
  assert.equal(feed(330, 0.06).midi, 64);
  assert.deepEqual(attacks, [69, 64]);
});

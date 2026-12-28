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
    window, document: { hidden: false }, performance: { now: () => time },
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
  return { pitch, feed, attacks, track, finish: () => finish() };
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

test('El soroll fort sostingut activa un únic reintent a la mateixa pista i el detector es recupera', async () => {
  const { pitch, feed, attacks, track, finish } = await microphone();
  const retries = [];
  track.applyConstraints = async options => { retries.push(options); };
  feed(0, 0, { noise: 0.0001 });
  const calibration = pitch.calibrate();
  feed(220, 0.1, { noise: 0.5, frames: 180 });
  await new Promise(setImmediate);
  assert.ok(pitch.noisy && pitch.denoise && !pitch.noSignal && !pitch.usable());
  finish();
  assert.equal(await calibration, null);
  assert.equal(pitch.floor, 0.004);
  feed(0, 0, { noise: 0.75, frames: 350 });
  assert.deepEqual(attacks, []);
  assert.equal(retries.length, 1);
  assert.deepEqual({ ...retries[0] }, { channelCount: 1, autoGainControl: false, echoCancellation: false, noiseSuppression: true });
  feed(0, 0, { frames: 40 });
  feed(220, 0.1, { frames: 3 });
  assert.ok(pitch.noisy && !pitch.usable());
  assert.equal(feed(220, 0.1, { noise: 0.1 }).midi, 57);
  assert.ok(!pitch.noisy && pitch.usable());
  assert.deepEqual(attacks, [57]);
  pitch.stop();
  assert.ok(!pitch.noisy && !pitch.denoise);
});

test('Les notes fortes i el soroll breu no canvien la captació ni omplen el mesurador', async () => {
  const { pitch, feed, attacks, track } = await microphone();
  let retries = 0;
  track.applyConstraints = async () => { retries++; };
  feed(0, 0, { noise: 0.8, frames: 80 });
  assert.equal(feed(440, 0.8, { frames: 200 }).midi, 69);
  assert.ok(pitch.meter() > 0.8 && pitch.meter() < 1);
  assert.ok(pitch.usable());
  assert.equal(retries, 0);
  assert.deepEqual(attacks, [69]);
});

test('Si el navegador rebutja la reducció de soroll, el micròfon continua disponible en tornar el senyal', async () => {
  const { pitch, feed, attacks, track } = await microphone(44100);
  let retries = 0;
  track.applyConstraints = async () => { retries++; throw new Error('No admès'); };
  feed(0, 0, { noise: 0.8, frames: 400 });
  await new Promise(setImmediate);
  assert.ok(!pitch.usable() && pitch.on && !pitch.denoise);
  assert.equal(retries, 1);
  assert.equal(feed(440, 0.05).midi, 69);
  assert.ok(pitch.usable());
  assert.deepEqual(attacks, [69]);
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

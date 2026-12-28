/* SPDX-FileCopyrightText: 2026 Eric G.
 * SPDX-License-Identifier: GPL-3.0-only
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const html = read('index.html');

// Executa els scripts reals amb un rellotge controlat i sense obrir dispositius.
function setup({ skipCountIn = false, ...settings } = {}, sampleRate = 48000,
               storage = new Map([['rc2.settings', JSON.stringify(settings)]]), legacy = false) {
  const elements = new Map();
  const intervals = new Map(), timers = new Map(), sounds = [];
  let time = 0, id = 0, frame;
  for (const [tag, name] of html.matchAll(/<[^<>]*\bid="([^"]+)"[^<>]*>/g)) {
    assert.ok(!elements.has(name), name);
    elements.set(name, {
      children: [],
      replaceChildren(...children) { this.children = children; },
      set textContent(value) { this.children = []; this.text = value; },
      get textContent() { return this.children.length ? this.children.map(c => c.textContent).join('') : this.text; },
      id: name, hidden: tag.includes(' hidden'), dataset: {}, classList: { add() {}, remove() {}, toggle() {} },
      style: { setProperty(k, v) { this[k] = String(v); } },
      getAttribute(k) { return this[k]; }, setAttribute(k, v) { this[k] = v; },
      getBoundingClientRect() { return { left: 1080, top: 0, right: 1160, bottom: 60 }; },
      focus() { document.activeElement = this; },
      addEventListener(k, fn) { this[k === 'close' ? 'onclose' : k] = fn; },
      showModal() { this.open = true; }, close() { this.open = false; this.onclose?.(); }
    });
  }
  const el = name => { assert.ok(elements.has(name), 'Element absent: ' + name); return elements.get(name); };
  const settingsNav = Array.from(html.matchAll(/aria-controls="(prefs-[^"]+)" data-i18n="([^"]+)"/g),
    ([, id, i18n]) => ({
      'aria-controls': id, dataset: { i18n },
      getAttribute(k) { return this[k]; }, setAttribute(k, v) { this[k] = v; }
    }));
  const document = {
    createElement: tag => ({ tagName: tag.toUpperCase(), className: '' }),
    body: { dataset: {}, classList: { toggle() {} } }, documentElement: {}, addEventListener(k, fn) { this[k] = fn; },
    querySelector: s => s === 'dialog[open]' ? null : el(s.slice(1).split(' ')[0]),
    querySelectorAll: s => s === '.view' ? ['v-practicar', 'v-progreso', 'v-ajustes'].map(el)
      : s === '#settings-nav button' || s === '[data-i18n]' ? settingsNav : []
  };
  const param = () => ({ cancelScheduledValues() {}, setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} });
  class AudioContext {
    sampleRate = sampleRate;
    state = 'running';
    async close() { this.state = 'closed'; }
    get currentTime() { return time / 1000; }
    createGain() { return { gain: param(), connect() {}, disconnect() {} }; }
    createOscillator() {
      let note;
      const o = { ...this.createGain(), frequency: param(), detune: param(),
        start(t) { note = { f: o.frequency.value, t, type: o.type }; sounds.push(note); },
        stop(t) { if (note) note.end = t ?? time / 1000; }
      };
      return o;
    }
    createBiquadFilter() { return { ...this.createGain(), frequency: param(), Q: param() }; }
    createDynamicsCompressor() { return { ...this.createGain(), threshold: param(), ratio: param(), attack: param(), release: param() }; }
    createBuffer() { return { getChannelData: () => [] }; }
    createConvolver() { return this.createGain(); }
    createWaveShaper() { return this.createGain(); }
    createBufferSource() {
      let note;
      return { ...this.createGain(), playbackRate: param(), start(t) { note = { t }; sounds.push(note); }, stop() { note.end = time / 1000; } };
    }
    createMediaStreamSource() { return this.createGain(); }
    createAnalyser() {
      return { connect() {}, disconnect() {}, getFloatTimeDomainData(buf) {
        for (let i = 0; i < buf.length; i++) {
          const phase = 2 * Math.PI * ctx.frequency * (time / 1000 + i / sampleRate);
          buf[i] = ctx.amplitude * (Math.sin(phase) + 0.3 * Math.sin(2 * phase));
        }
      } };
    }
  }
  class OfflineAudioContext extends AudioContext {
    createBufferSource() { return { ...this.createGain(), start() {} }; }
    createOscillator() { return { ...super.createOscillator(), start() {} }; }
    async startRendering() { return {}; }
  }
  const track = { stop() {} };
  const ctx = vm.createContext({
    console, document, crypto: require('node:crypto').webcrypto, location: { hash: '' }, AudioContext, OfflineAudioContext, frequency: 0, amplitude: 0.3,
    navigator: { language: 'es-ES', mediaDevices: {
      getUserMedia: async ({ audio }) => {
        ctx.micOptions = audio;
        return { getAudioTracks: () => [track], getTracks: () => [track] };
      },
      enumerateDevices: async () => []
    } },
    localStorage: { getItem: k => storage.get(k), setItem: (k, v) => storage.set(k, v) },
    performance: { now: () => time }, addEventListener(k, fn) { this[k] = fn; }, requestAnimationFrame: fn => { frame = fn; },
    setInterval(fn, ms) { intervals.set(++id, { fn, ms }); return id; }, clearInterval: k => intervals.delete(k),
    setTimeout(fn, ms) { timers.set(++id, { fn, due: time + ms }); return id; }, clearTimeout: k => timers.delete(k)
  });
  ctx.window = ctx;
  ctx.innerWidth = 1200;
  if (legacy) {
    vm.runInContext('delete Object.hasOwn; delete Array.prototype.at; delete String.prototype.replaceAll;', ctx);
    for (const id of ['panel', 'dlg-about', 'dlg-confirm', 'dlg-welcome', 'dlg-instrument']) {
      const dialog = el(id);
      delete dialog.showModal; delete dialog.close;
      dialog.setAttribute = (name, value) => { dialog[name] = name === 'open' || value; };
      dialog.querySelectorAll = () => [];
      dialog.removeAttribute = name => { delete dialog[name]; };
      dialog.dispatchEvent = event => dialog['on' + event.type]?.();
    }
    const queryAll = document.querySelectorAll;
    document.querySelectorAll = s => s === 'dialog' ? ['panel', 'dlg-about', 'dlg-confirm', 'dlg-welcome', 'dlg-instrument'].map(el) : queryAll(s);
    ctx.Event = Event;
    const guide = el('chord-guide');
    delete guide.replaceChildren;
    guide.append = (...children) => guide.children.push(...children);
  }
  for (const [, file] of html.matchAll(/<script src="([^"]+)"/g)) vm.runInContext(read(file.split("?")[0]), ctx, { filename: file });
  // Per mesurar des del primer acord, saltem el compte d’entrada només al simulador.
  if (skipCountIn) {
    const start = ctx.AudioEngine.start;
    ctx.AudioEngine.start = (...args) => { ctx.RC.P.countIn = 0; return start(...args); };
  }
  function tick(ms) {
    for (let i = 0; i < ms; i++) {
      time++;
      for (const task of intervals.values()) if (time % task.ms === 0) task.fn();
      for (const [k, task] of timers) if (time >= task.due) { timers.delete(k); task.fn(); }
      if (time % 16 === 0) frame();
    }
  }
  return { ctx, el, tick, sounds, storage, ...ctx.RC };
}

const fixed = { quals: ['maj7'], roots: [0], permDegs: [1, 3, 5, 7], advance: 'complete', hints: 'never', welcomed: true };

test('Arrencada en català, migració i canvi d’idioma persistent', () => {
  const { ctx, S, el, set, storage } = setup();
  assert.equal(S.mode, 'arp');
  assert.equal(ctx.document.documentElement.lang, 'ca');
  assert.ok(!el('dlg-welcome').open);
  assert.equal(el('input-tip').hidden, false);
  assert.equal(setup({ lang: 'es', v: 2, bpm: 105 }).S.lang, 'ca');
  for (const dict of Object.values(ctx.I18N)) {
    assert.deepEqual(Object.keys(dict).sort(), Object.keys(ctx.I18N.ca).sort());
    for (const [, k] of html.matchAll(/data-(?:i18n|title|aria)="([^"]+)"/g)) assert.ok(dict[k], k);
  }
  for (const [, k, text] of html.matchAll(/data-i18n="([^"]+)">([^<]+)/g)) assert.equal(text, ctx.I18N.ca[k], k);
  set('lang', 'en');
  assert.equal(setup(JSON.parse(storage.get('rc2.settings'))).S.lang, 'en');
});

test('El diagnòstic d’àudio es pot consultar sense micròfon i només s’actualitza quan està obert', async () => {
  const { ctx, el, tick } = setup(fixed);
  const clock = await ctx.AudioEngine.ensure();
  ctx.location.hash = '#configuracio';
  ctx.hashchange();
  const panel = el('audio-diagnostics');
  panel.open = true;
  panel.ontoggle();
  assert.equal(el('audio-late').textContent, 'Atacs amb retard · 0 (0 descartats)');
  assert.equal(el('audio-gaps').textContent, 'Talls de sortida · Sense dades del navegador');
  clock.playbackStats = { underrunEvents: 3 };
  tick(1050);
  assert.equal(el('audio-gaps').textContent, 'Talls de sortida · 3');
  panel.open = false;
  clock.playbackStats.underrunEvents++;
  tick(1050);
  assert.equal(el('audio-gaps').textContent, 'Talls de sortida · 3');
  assert.equal(ctx.Pitch.on, false);
});

test('Reiniciar l’àudio conserva la posició, tanca el micròfon i no puntua l’acord a mig fer', async () => {
  const { ctx, el, tick, play, P, onNote, S, sounds } = setup({
    ...melody, source: 'prog', prog: 'ii-V-I', beats: 2, mode: 'arp'
  });
  const engine = ctx.AudioEngine;
  await el('b-mic').onclick();
  await play();
  const first = engine.ctx();
  tick(1560);
  assert.equal(P.line[0].pc, 7);
  const chord = P.line[0], attempts = P.sess.n;
  onNote(67, 'mic');
  assert.equal(P.judge.hit.size, 1);
  first.playbackStats = { underrunEvents: 2 };
  ctx.location.hash = '#configuracio';
  ctx.hashchange();
  const panel = el('audio-diagnostics'), reset = el('audio-reset');
  panel.open = true;
  panel.ontoggle();
  assert.equal(reset.disabled, false);
  await reset.onclick();
  assert.equal(first.state, 'closed');
  assert.equal(reset.disabled, true);
  assert.equal(ctx.Pitch.on, false);
  assert.equal(engine.ctx(), null);
  assert.ok(P.playing && P.paused && !engine.running());
  assert.equal(engine.diagnostics().gaps, null);
  const n = sounds.length;
  tick(3000);
  assert.equal(sounds.length, n);
  await play();
  tick(300);
  assert.ok(engine.running() && engine.ctx() !== first && sounds.length > n);
  assert.equal(P.line[0], chord);
  assert.equal(P.sess.n, attempts);
  assert.equal(S.bpm, 120);
});

test('Les repeticions i les octaves no sumen punts. Aturar conserva un acord parcial', async () => {
  const { play, stop, P, onNote, ctx } = setup(fixed);
  await play();
  for (const m of [67, 60, 72, 64, 64]) onNote(m, 'midi');
  assert.equal(P.judge.hit.size, 3);
  stop();
  assert.doesNotMatch(html, /id="(dlg-sum|trail)"/);
  const c = ctx.SRS.get('arp', 'maj7', 0);
  assert.equal(c.scores[0], 75);
  assert.equal(c.box, 1);
  assert.equal(ctx.SRS.history.sessions[0].fail, 1);
  assert.equal(ctx.SRS.history.sessions[0].notesHit, 3);
  assert.equal(ctx.SRS.history.sessions[0].notesTotal, 4);
  assert.equal(ctx.SRS.buildQueue('arp', ['maj7'], [0], 0).length, 1);
});

test('Entrada monofònica amb harmònics, silenci, notes sostingudes i canvi d’acord', async () => {
  for (const rate of [44100, 48000, 96000]) {
    const { ctx, play, tick, el, P, stop } = setup(fixed, rate);
    await el('b-mic').onclick();
    assert.ok(ctx.Pitch.on);
    await play();
    tick(150);
    assert.equal(P.judge.lastNote, null);
    for (const m of [40, 55, 59, 60]) { ctx.frequency = ctx.AudioEngine.mtof(m); tick(180); }
    assert.equal(P.judge.hit.size, 4);
    tick(800);
    assert.equal(P.sess.pass, 1);
    assert.equal(P.judge.hit.size, 0);
    assert.equal(ctx.SRS.get('arp', 'maj7', 0).box, 2);
    assert.equal(ctx.SRS.buildQueue('arp', ['maj7'], [0], 0).length, 0);
    ctx.frequency = 0; tick(120); ctx.frequency = ctx.AudioEngine.mtof(60); tick(150);
    assert.equal(P.judge.hit.size, 1);
    stop();
    await el('b-mic').onclick();
    assert.equal(ctx.Pitch.on, false);
  }
});

test('El compàs d’entrada no puntua i la detecció tardana s’assigna a l’acord original', async () => {
  const { play, tick, stop, P, onNote } = setup({ ...fixed, advance: 'tempo', bpm: 120, beats: 2 });
  await play();
  tick(1000); onNote(60, 'mic');
  assert.equal(P.judge.lastNote, null);
  tick(200);
  for (const m of [60, 64, 67]) onNote(m, 'midi');
  tick(1000); onNote(71, 'mic', 0.1);
  assert.equal(P.judge.lastNote, null);
  tick(160);
  assert.equal(P.sess.pass, 1);
  stop();
});

test('Transposició en si bemoll i repàs amb ajuda', async () => {
  const { ctx, play, stop, onNote, P } = setup({ ...fixed, instr: 'Bb', hints: 'always' });
  await play();
  for (const m of [60, 64, 67, 71]) onNote(m, 'midi');
  assert.equal(P.judge.hit.size, 4);
  stop();
  assert.equal(ctx.SRS.history.sessions[0].assisted, 1);
  assert.equal(ctx.SRS.get('arp', 'maj7', 0).box, 1);
});

test('El metrònom i el compàs d’entrada són fixos fins i tot amb preferències antigues', async () => {
  assert.doesNotMatch(html, /id="(?:s-click|s-countin|s-style2|defaults-sound|mixer)"/);
  for (const click of ['off', 'countin', 'always']) {
    const old = { ...fixed, advance: 'tempo', v: 10, style: 'click', click, countIn: false, beats: 2, bpm: 100, vol: { click: 0.35 } };
    const { el, S, P, ctx, set, play, tick, stop, storage } = setup(old);
    assert.match(el('s-style').innerHTML, /Swing/);
    assert.doesNotMatch(el('s-style').innerHTML, /"click"|Només clic/);
    assert.equal(el('s-style').value, 'swing');
    set('style', 'click'); set('click', 'off'); set('countIn', false);
    for (const s of [S, JSON.parse(storage.get('rc2.settings'))])
      assert.deepEqual([s.style, s.bpm, s.click, s.countIn, s.vol.click], ['swing', 100, 'always', true, 0.35]);
    let pulses = 0;
    ctx.AudioEngine.click = () => pulses++;
    await play(); tick(1000);
    assert.equal(P.judge.tStart, Infinity);
    tick(1200);
    assert.equal(pulses, 4);
    assert.notEqual(P.judge.tStart, Infinity);
    stop();
  }
});

test('Cada estil programa àudio i avança sobre la roda ii–V–I', async () => {
  for (const style of ['swing', 'bossa', 'reggae', 'ballad', 'simple']) {
    const { play, stop, P, tick, sounds } = setup({ ...fixed, source: 'prog', advance: 'tempo', style, skipCountIn: true, bpm: 120 });
    await play();
    tick(200);
    assert.equal(P.judge.ch.q, 'm7');
    assert.ok(sounds.length, style);
    assert.ok(sounds.every(s => Number.isFinite(s.t)));
    tick(2000); assert.equal(P.judge.ch.q, '7');
    tick(2000); assert.equal(P.judge.ch.q, 'maj7');
    stop();
  }
});

test('La primera pista es pot ignorar i no torna a aparèixer després de recarregar', async () => {
  const { ctx, el, storage, P, play } = setup();
  assert.equal(ctx.micOptions, undefined);
  assert.ok(el('tip-alternative').hidden);
  ctx.document.pointerdown({ target: { closest: () => null } });
  assert.ok(el('input-tip').hidden);
  assert.ok(setup({}, 48000, storage).el('input-tip').hidden);
  assert.ok(setup({ welcomed: true }).el('input-tip').hidden);
  await play();
  assert.ok(P.playing);
  assert.ok(el('input-tip').hidden);
  assert.equal(ctx.micOptions, undefined);
});

test('Escales reserva la pista per al primer exercici avaluable i només ofereix MIDI si està disponible', async () => {
  const { ctx, S, el, set } = setup({ mode: 'scale' });
  assert.ok(el('input-tip').hidden && !S.welcomed);
  ctx.navigator.requestMIDIAccess = async () => ({ inputs: new Map([['1', { name: 'Piano MIDI' }]]) });
  set('mode', 'perm');
  assert.equal(el('input-tip').dataset.kind, 'intro');
  assert.ok(!el('input-tip').hidden && !el('tip-alternative').hidden);
  await el('tip-midi').onclick({ currentTarget: el('tip-midi') });
  assert.ok(el('input-tip').hidden);
  assert.equal(el('midi-res').textContent, 'Piano MIDI');
  assert.equal(ctx.micOptions, undefined);
  assert.equal(S.headphonesShown, false);
});

test('Només la primera activació correcta del micròfon mostra el consell dels auriculars', async () => {
  const { ctx, S, el, tick, storage } = setup();
  const getMic = ctx.navigator.mediaDevices.getUserMedia;
  ctx.navigator.mediaDevices.getUserMedia = async () => { throw { name: 'NotAllowedError' }; };
  await el('tip-mic').onclick();
  assert.ok(el('input-tip').hidden && !S.headphonesShown);
  ctx.navigator.mediaDevices.getUserMedia = getMic;
  ctx.frequency = 440;
  await el('b-mic').onclick();
  assert.ok(ctx.Pitch.on && S.headphonesShown);
  assert.ok(!el('input-tip').hidden && !el('tip-headphones').hidden && el('tip-actions').hidden);
  tick(5600);
  assert.ok(el('input-tip').hidden);
  const next = setup({}, 48000, storage);
  await next.el('b-mic').onclick();
  assert.ok(next.ctx.Pitch.on && next.el('input-tip').hidden);
});

test('Al nivell Fàcil, l’avís d’entrada es pot tancar sense sortir de la pràctica', async () => {
  const { ctx, el, play, P, tick } = setup(fixed);
  await play();
  const first = P.judge;
  assert.equal(el('input-tip').dataset.kind, 'easy');
  assert.equal(el('tip-purpose').textContent, ctx.I18N.ca['tip.easy']);
  el('tip-close').onclick();
  tick(5000);
  assert.ok(P.playing && P.judge === first && el('input-tip').hidden);
  assert.equal(P.sess.n, 0);
  await el('b-mic').onclick();
  await el('b-mic').onclick();
  assert.equal(el('input-tip').dataset.kind, 'easy');
  assert.ok(!el('input-tip').hidden);
});

test('La pista desapareix amb la reproducció, amb Esc o en sortir de Practicar', async () => {
  const { ctx, el, play, P } = setup();
  await play();
  assert.ok(P.playing && el('input-tip').hidden);
  const other = setup();
  other.ctx.document.keydown({ key: 'Escape', preventDefault() {} });
  assert.ok(other.el('input-tip').hidden && !other.ctx.Pitch.on);
  const third = setup();
  third.ctx.location.hash = '#progres';
  third.ctx.hashchange();
  assert.ok(third.el('input-tip').hidden);
  assert.equal(ctx.micOptions, undefined);
});

function openInputs(el) {
  el('b-about').onclick();
  el('b-welcome').onclick();
  assert.ok(el('dlg-welcome').open);
}

test('La guia permet provar el micròfon i desar l’afinació', async () => {
  const { ctx, el, S, storage } = setup();
  assert.equal(ctx.micOptions, undefined);
  openInputs(el);
  assert.deepEqual(Array.from(el('w-instr').innerHTML.matchAll(/<b>(.*?)<\/b>/g), m => m[1]), ['C', 'B♭', 'E♭', 'F']);
  assert.equal(el('w-mic')['aria-pressed'], 'false');
  await el('w-mic').onclick();
  assert.equal(el('w-mic').textContent, ctx.I18N.ca['mic.off']);
  assert.equal(el('b-mic')['aria-pressed'], 'true');
  await el('w-mic').onclick();
  assert.equal(ctx.Pitch.on, false);
  el('w-instr').onclick({ target: { closest: () => ({ dataset: { v: 'Bb' } }) } });
  assert.equal(S.instr, 'Bb');
  assert.equal(el('s-instr').value, 'Bb');
  el('dlg-welcome').close();
  const next = setup({}, 48000, storage);
  assert.equal(next.S.instr, 'Bb');
  assert.ok(!next.el('dlg-welcome').open);
  next.el('b-about').onclick();
  next.el('b-welcome').onclick();
  assert.equal(next.el('dlg-about').open, false);
  assert.equal(next.el('dlg-welcome').open, true);
  assert.match(next.el('w-instr').innerHTML, /data-v="Bb" aria-pressed="true"/);
});

test('L’exemple de lectura respecta el xifrat i l’afinació sense modificar l’acord real', () => {
  for (const [notation, suffix] of [['jazz', 'Δ7'], ['letters', 'maj7']]) {
    const { el, P } = setup({ notation, permDegs: [1, 3, 5, 7, 9] });
    openInputs(el);
    const start = P.judge.ch;
    for (const [v, root] of [['Bb', 'D'], ['Eb', 'A'], ['F', 'G'], ['C', 'C']]) {
      el('w-instr').onclick({ target: { closest: () => ({ dataset: { v } }) } });
      assert.equal(el('w-concert').textContent, 'C' + suffix);
      assert.equal(el('w-written').textContent, root + suffix);
      assert.equal(P.judge.ch, start);
    }
    el('dlg-welcome').close();
    el('b-about').onclick();
    assert.equal(el('about-chord').textContent, notation === 'jazz' ? 'D-7' : 'Dm7');
  }
});

test('La guia mostra la detecció en tots els modes i desactiva les entrades a Escales', () => {
  const { ctx, el, set } = setup({ ...fixed, mode: 'scale' });
  ctx.navigator.requestMIDIAccess = async () => { throw new Error(); };
  for (const mode of ['scale', 'perm', 'arp', 'scale']) {
    set('mode', mode);
    el('b-about').onclick();
    el('b-welcome').onclick();
    assert.ok(el('dlg-welcome').open);
    assert.equal(el('w-input').hidden, false);
    assert.equal(el('w-scale').hidden, mode !== 'scale');
    for (const id of ['w-intro', 'w-notice']) assert.equal(el(id).hidden, mode === 'scale');
    for (const id of ['w-mic', 'w-midi']) assert.equal(el(id).disabled, mode === 'scale');
    assert.equal(ctx.micOptions, undefined);
    el('dlg-welcome').close();
  }
});

test('La guia i Configuració comparteixen la connexió MIDI i els avisos', async () => {
  const { ctx, el } = setup();
  openInputs(el);
  assert.equal(el('w-midi').disabled, true);
  assert.equal(el('b-midi').disabled, true);
  assert.equal(el('w-midi-res').hidden, false);
  assert.equal(el('w-midi-res').textContent, ctx.I18N.ca['s.midino']);
  assert.equal(el('midi-res').textContent, ctx.I18N.ca['s.midino']);
  ctx.navigator.requestMIDIAccess = async () => { throw new Error(); };
  await el('w-midi').onclick();
  assert.equal(el('w-midi').disabled, false);
  assert.equal(el('b-midi').disabled, false);
  assert.equal(el('w-midi-res').textContent, ctx.I18N.ca['s.mididenied']);
  const access = { inputs: new Map([['1', { name: 'Piano MIDI' }]]) };
  ctx.navigator.requestMIDIAccess = async () => access;
  await el('w-midi').onclick();
  assert.equal(el('w-midi-res').hidden, false);
  assert.equal(el('midi-res').textContent, 'Piano MIDI');
  assert.equal(el('w-midi-res').textContent, 'Piano MIDI');
  access.inputs.clear();
  access.onstatechange();
  assert.equal(el('w-midi-res').textContent, ctx.I18N.ca['s.midinone']);
  assert.equal(ctx.micOptions, undefined);
});

test('Si es denega el micròfon, es veu l’avís i es pot tocar amb MIDI', async () => {
  const { ctx, el, play, P } = setup({ ...fixed, welcomed: false });
  openInputs(el);
  ctx.navigator.mediaDevices.getUserMedia = async () => { throw { name: 'NotAllowedError' }; };
  await el('w-mic').onclick();
  assert.equal(el('w-error').hidden, false);
  assert.equal(el('w-error').textContent, ctx.I18N.ca['mic.denied']);
  assert.equal(ctx.Pitch.on, false);
  el('dlg-welcome').close();
  await play();
  const keyboard = { name: 'Piano MIDI' };
  ctx.navigator.requestMIDIAccess = async () => ({ inputs: new Map([['1', keyboard]]) });
  await el('b-midi').onclick();
  keyboard.onmidimessage({ data: [0x90, 60, 110] });
  assert.equal(P.judge.hit.size, 1);
});

test('El reforç respecta el límit d’acords nous i els salts no puntuen', async () => {
  const { P, play, stop, skip, ctx } = setup({ ...fixed, roots: [0, 2, 4], newPer: 1 });
  assert.equal(new Set(P.line.map(ch => ch.pc)).size, 1);
  await play();
  skip();
  assert.equal(P.qTotal, 0);
  stop();
  assert.equal(ctx.SRS.history.sessions.length, 0);
});

test('Una errada es reincorpora a la cua i els encerts espaiats arriben a la caixa 5', async () => {
  const { P, play, tick, ctx, onNote, stop } = setup({ ...fixed, roots: [0, 2, 4, 5, 7, 9], advance: 'tempo', skipCountIn: true, bpm: 120, beats: 2 });
  await play();
  tick(200);
  const pc = P.judge.ch.pc;
  onNote(60 + pc, 'midi');
  tick(1200);
  assert.equal(P.sess.fail, 1);
  assert.ok(P.queue.some(ch => ch.pc === pc));
  stop();
  for (const [box, days] of [[2, 1], [3, 3], [4, 7], [5, 21], [5, 21]]) {
    const review = ctx.SRS.review('arp', 'maj7', pc, { pass: true, score: 1 });
    assert.equal(review.to, box);
    assert.equal(review.due - review.card.last, days * 86400000);
  }
});

test('El tempo canvia a mig temps i l’estil es conserva fins al canvi d’acord', async () => {
  const { P, play, tick, el, set } = setup({ ...fixed, source: 'prog', advance: 'tempo', skipCountIn: true, bpm: 120 });
  await play();
  tick(400); // mig temps a 120 bpm, després queden 3,5 temps a 80 bpm
  set('style', 'reggae');
  assert.equal(+el('bpm').textContent, 80);
  assert.equal(P.spb, 0.75);
  tick(325);
  assert.equal(P.beat, 0);
  tick(75);
  assert.equal(P.beat, 1);
  assert.equal(P.st.style, 'swing');
  tick(680);
  assert.equal(P.judge.hintVisible, false);
  tick(80);
  assert.equal(P.judge.hintVisible, false);
  tick(1430);
  assert.equal(P.judge.ch.q, 'm7');
  tick(65);
  assert.equal(P.judge.ch.q, '7');
  assert.equal(P.st.style, 'reggae');
  tick(3000);
  assert.equal(P.judge.ch.q, 'maj7');
});

test('Tots els acords tenen quatre notes diferents i admeten els dos modes', () => {
  const { ctx, P, set } = setup(fixed);
  for (const q of ctx.Theory.QUALITY_ORDER) {
    for (let pc = 0; pc < 12; pc++) {
      const info = ctx.Theory.chordInfo(pc, q);
      assert.equal(new Set(info.tones.map(x => x.pc)).size, 4);
      assert.ok([...info.tones, ...info.tens].every(x => !x.name.includes('undefined')));
    }
    set('quals', [q]);
    for (const mode of ['arp', 'perm']) {
      set('mode', mode);
      assert.ok(P.judge.targets.length);
      assert.equal(new Set(P.judge.targets.map(x => x.pc)).size, P.judge.targets.length);
    }
  }
  set('quals', ['6']);
  set('permDegs', [11, 13]);
  assert.ok(P.judge.targets.length);
});

test('Prova del README amb Cmaj7 i roda personalitzada', async () => {
  const { ctx, P, set, play, tick, stop, onNote, el } = setup();
  set('source', 'prog');
  set('prog', 'custom');
  set('custom', 'Cmaj7');
  set('advance', 'complete');
  await play();
  for (const note of [60, 64, 67, 72]) onNote(note, 'midi');
  assert.equal(P.judge.hit.size, 3);
  onNote(71, 'midi');
  assert.equal(P.judge.hit.size, 4);
  tick(700);
  stop();
  assert.equal(ctx.SRS.history.sessions[0].notesHit, 4);
  set('advance', 'tempo');
  set('custom', 'Dm7 G7 | Cmaj7');
  assert.deepEqual(Array.from(P.line.slice(0, 3), c => [c.pc, c.q, c.beats]), [[2, 'm7', 2], [7, '7', 2], [0, 'maj7', 4]]);
});

test('El volum general puja al 100 % una sola vegada i conserva la mescla personalitzada', () => {
  assert.equal(setup().S.vol.master, 1);
  const old = { v: 3, lang: 'en', vol: { master: 0.85, keys: 0.3 } };
  const migrated = setup(old);
  assert.equal(migrated.S.vol.master, 1);
  assert.equal(migrated.S.vol.keys, 0.3);
  assert.equal(migrated.S.lang, 'en');
  assert.equal(setup({ ...old, vol: { master: 0.5 } }).S.vol.master, 0.5);
  assert.equal(setup({ ...old, v: 4 }).S.vol.master, 0.85);
  const previous = { v: 9, vol: { master: 0.95, keys: 0.25 } };
  const { S, storage } = setup(previous);
  assert.equal(S.vol.master, 1);
  assert.equal(S.vol.keys, 0.25);
  assert.equal(setup({ ...previous, vol: { master: 0.45 } }).S.vol.master, 0.45);
  const saved = JSON.parse(storage.get('rc2.settings'));
  saved.vol.master = 0.95;
  assert.equal(setup(saved).S.vol.master, 0.95);
});

test('El selector únic ofereix de 2 a 12 temps i l’acord canvia al temps correcte', async () => {
  for (const beats of [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
    const { P, S, el, play, tick } = setup({ ...fixed, advance: 'tempo', skipCountIn: true, bpm: 120 });
    assert.doesNotMatch(html, /f-beats|beats-wrap/);
    assert.match(el('s-beats').innerHTML, new RegExp('value="' + beats + '"'));
    el('s-beats').onchange({ target: { value: String(beats) } });
    assert.equal(S.beats, beats);
    assert.equal(el('beats').innerHTML.match(/<i /g).length, beats);
    const first = P.line[0];
    await play();
    tick(100 + beats * 500);
    assert.equal(P.judge.ch, first);
    assert.equal(P.beat, beats - 1);
    tick(100);
    assert.notEqual(P.judge.ch, first);
    assert.equal(P.beat, 0);
  }
});

const degrees = el => el('chord-guide').children.map(c => c.textContent);
const hits = el => el('chord-guide').children.filter(c => c.className === 'hit').map(c => c.textContent);
const currentSymbol = el => el('chart').innerHTML.match(/aria-current="step"><b[^>]*>(.+?)<\/b>/)[1];
const chartCells = el => Array.from(el('chart').innerHTML.matchAll(/<div [^>]+>(.*?)<\/div>/g), m => m[1]);
const chartRoots = el => chartCells(el).map(cell => Array.from(cell.matchAll(/class="r">([^<]+)</g), m => m[1]).join(''));
const melody = { ...fixed, mode: 'perm', advance: 'tempo', skipCountIn: true, bpm: 120, style: 'simple' };

async function connectMidi(ctx, el, keyboard = { name: 'Piano MIDI' }) {
  const access = { inputs: new Map() };
  if (keyboard) access.inputs.set('1', keyboard);
  ctx.navigator.requestMIDIAccess = async () => access;
  await el('b-midi').onclick();
  return access;
}

test('Sense entrada, Acords i Permutacions avancen sense puntuar ni modificar el repàs', async () => {
  for (const mode of ['arp', 'perm']) for (const source of ['srs', 'prog', 'fourths', 'random']) {
    const { ctx, P, play, tick, stop } = setup({ mode, source, welcomed: true });
    const first = P.judge.ch;
    Object.assign(ctx.SRS.ensure(mode, first.q, first.pc), { box: 4, n: 3, ok: 3 });
    const before = ctx.SRS.exportAll();
    await play(); tick(10000);
    assert.ok(P.playing && P.judge.ch !== first);
    assert.equal(P.qDone, 0);
    assert.equal(P.sess.n, 0);
    assert.equal(P.sess.notesTotal, 0);
    stop();
    assert.equal(ctx.SRS.exportAll(), before);
  }
});

test('Activar el micròfon a mig acord no penalitza aquell silenci, però el següent ja compta', async () => {
  const { ctx, P, el, play, tick, stop } = setup({ ...melody, beats: 2 });
  await play(); tick(500);
  await el('b-mic').onclick();
  assert.ok(ctx.Pitch.on);
  tick(900);
  assert.equal(P.sess.n, 0);
  tick(1000);
  assert.equal(P.sess.fail, 1);
  stop();
  assert.equal(ctx.SRS.history.sessions[0].n, 1);
});

test('L’entrada es comprova quan sona l’acord, independentment del compte inicial i del retard del detector', async () => {
  const { ctx, P, el, play, tick } = setup({ ...melody, beats: 2, skipCountIn: false });
  await play(); tick(500);
  await el('b-mic').onclick();
  // El primer acord sona dels 1.150 als 2.150 ms. El detector encara pot confirmar notes fins als 2.280 ms.
  tick(1700);
  assert.ok(P.pending);
  await el('b-mic').onclick();
  tick(200);
  assert.equal(P.sess.fail, 1);
  tick(1000);
  assert.equal(P.sess.fail, 1);
  assert.equal(ctx.SRS.get('perm', 'maj7', 0).n, 1);
});

test('Un tall del micròfon no penalitza l’acord interromput ni els que sonen fins que es recupera', async () => {
  const { ctx, el, play, tick, P } = setup({ ...melody, beats: 2 });
  const track = { muted: false, stop() {} };
  ctx.navigator.mediaDevices.getUserMedia = async () => ({ getAudioTracks: () => [track], getTracks: () => [track] });
  await el('b-mic').onclick();
  await play(); tick(500);
  track.muted = true; track.onmute();
  tick(2000);
  assert.equal(P.sess.n, 0);
  track.muted = false; track.onunmute();
  tick(1000);
  assert.equal(P.sess.n, 0);
  tick(1000);
  assert.equal(P.sess.fail, 1);
});

test('Desactivar el micròfon amb un acord incomplet no registra cap errada en aturar o canviar d’acord', async () => {
  for (const wait of [0, 1000]) {
    const { ctx, el, play, tick, P, stop } = setup({ ...melody, mode: 'arp', beats: 2 });
    const before = ctx.SRS.exportAll();
    await el('b-mic').onclick();
    await play(); tick(200);
    ctx.frequency = ctx.AudioEngine.mtof(60);
    tick(200);
    assert.equal(P.judge.hit.size, 1);
    await el('b-mic').onclick();
    tick(wait);
    stop();
    assert.equal(ctx.SRS.exportAll(), before);
  }
});

test('El permís MIDI sol no activa l’avaluació. Connectar i desconnectar un teclat canvia quins acords compten', async () => {
  const { ctx, el, play, tick, P, stop } = setup({ ...melody, beats: 2 });
  const access = await connectMidi(ctx, el, { state: 'disconnected' });
  assert.equal(ctx.Pitch.midiNames.length, 0);
  await play(); tick(1400);
  assert.equal(P.sess.n, 0);
  const keyboard = { name: 'Piano MIDI' };
  access.inputs.set('1', keyboard);
  access.onstatechange();
  tick(1000);
  assert.equal(P.sess.n, 0);
  tick(1000);
  assert.equal(P.sess.fail, 1);
  keyboard.onmidimessage({ data: [0x90, 60 + P.judge.targets[0].pc, 100] });
  assert.equal(P.judge.hit.size, 1);
  access.inputs.clear();
  access.onstatechange();
  tick(2000);
  assert.equal(P.sess.n, 1);
  stop();
  assert.equal(ctx.SRS.history.sessions[0].n, 1);
});

test('Desactivar el micròfon manté l’avaluació si queda un teclat MIDI connectat', async () => {
  const { ctx, el, play, tick, P } = setup({ ...melody, beats: 2 });
  const keyboard = { name: 'Piano MIDI' };
  await connectMidi(ctx, el, keyboard);
  await el('b-mic').onclick();
  await play(); tick(200);
  const [first, ...rest] = P.judge.targets;
  const press = note => keyboard.onmidimessage({ data: [0x90, 60 + note.pc, 100] });
  press(first);
  await el('b-mic').onclick();
  rest.forEach(press);
  tick(1200);
  assert.equal(P.sess.pass, 1);
  assert.equal(ctx.SRS.get('perm', 'maj7', 0).box, 2);
});

test('Escales continua sense puntuació amb un teclat MIDI connectat', async () => {
  const { ctx, el, play, tick, stop } = setup({ ...melody, mode: 'scale', source: 'prog', beats: 2 });
  const keyboard = { name: 'Piano MIDI' };
  await connectMidi(ctx, el, keyboard);
  const before = ctx.SRS.exportAll();
  await play(); tick(200);
  keyboard.onmidimessage({ data: [0x90, 60, 100] });
  tick(2400);
  stop();
  assert.equal(ctx.SRS.exportAll(), before);
});

test('Practicar mostra les quatre afinacions, en tradueix el nom i recorda la selecció', () => {
  const { el, set, storage } = setup({ ...melody, instr: 'Eb' });
  const stage = html.slice(html.indexOf('id="stage"'), html.indexOf('id="listening"'));
  assert.doesNotMatch(stage, /stage-foot|id="s-instr"/);
  assert.match(html.slice(html.indexOf('id="listening"'), html.indexOf('id="ear"')), /id="s-instr"/);
  assert.doesNotMatch(html.slice(html.indexOf('id="v-ajustes"')), /id="s-instr"|tuning-choice/);
  const tuning = el('s-instr');
  const options = () => Array.from(tuning.innerHTML.matchAll(/<option value="([^"]+)">([^<]+)<\/option>/g), m => [m[1], m[2]]);
  assert.deepEqual(options(), [
    ['C', 'C · Concert'], ['Bb', 'B♭ · Transposat'], ['Eb', 'E♭ · Transposat'], ['F', 'F · Transposat'],
  ]);
  assert.equal(tuning.value, 'Eb');
  set('lang', 'es');
  assert.deepEqual(options()[0], ['C', 'C · Concierto']);
  assert.deepEqual(options()[2], ['Eb', 'E♭ · Transpuesto']);
  set('lang', 'en');
  assert.equal(tuning.value, 'Eb');
  assert.deepEqual(options()[2], ['Eb', 'E♭ · Transposed']);
  tuning.onchange({ target: { value: 'F' } });
  assert.equal(setup({}, 48000, storage).el('s-instr').value, 'F');
});

test('Canviar l’afinació en directe només transposa la lectura i conserva el rellotge i els encerts', async () => {
  const { ctx, el, set, play, tick, stop, P, S, onNote } = setup({ ...melody, notation: 'letters', mode: 'arp',
    source: 'prog', prog: 'custom', custom: 'Cmaj7 | Fmaj7 | G7 | Cmaj7', hints: 'always' });
  const chords = [], audio = ctx.AudioEngine;
  audio.scheduleChord = (_st, info, pc, next, _beats, t) => chords.push([info.pc, pc, next, Math.round(t * 1000)]);
  await play(); tick(350);
  const judge = P.judge, line = P.line, start = judge.tStart;
  onNote(60, 'midi');
  for (const [instrument, note] of [['Bb', 'D'], ['Eb', 'A'], ['F', 'G'], ['C', 'C']]) {
    el('s-instr').onchange({ target: { value: instrument } });
    assert.ok(audio.running());
    assert.equal(P.judge, judge);
    assert.equal(P.judge.tStart, start);
    assert.equal(P.line, line);
    assert.equal(P.judge.hit.size, 1);
    assert.equal(el('heard').textContent, note);
    assert.equal(chartRoots(el)[0], note);
    assert.ok(el('chord')['aria-label'].endsWith(note + 'maj7'));
    assert.ok(el('staff').innerHTML.includes('aria-label="' + note + 'maj7"'));
    assert.ok(el('f-custom').value.startsWith(note + 'maj7'));
    assert.equal(S.custom, 'Cmaj7 | Fmaj7 | G7 | Cmaj7');
  }
  set('instr', 'Bb');
  assert.deepEqual(chartRoots(el), ['D', 'G', 'A', 'D']);
  assert.deepEqual(Array.from(el('scale').innerHTML.matchAll(/class="ct">([^<]+)/g), m => m[1]), ['D', 'F♯', 'A', 'C♯']);
  for (const n of [64, 67, 71]) onNote(n, 'midi');
  assert.equal(P.judge.hit.size, 4);
  tick(1100);
  assert.ok(el('chord')['aria-label'].endsWith('Gmaj7'));
  assert.match(el('staff').innerHTML, /aria-label="Gmaj7"/);
  tick(1000);
  assert.deepEqual(chords, [[0, 0, 5, 150], [5, 5, 7, 2150]]);
  stop();
  assert.equal(ctx.SRS.get('arp', 'maj7', 0).n, 1);
  assert.equal(ctx.SRS.get('arp', 'maj7', 2), null);
});

test('La lectura en si bemoll conserva la tonalitat de la roda, l’escala triada i les fitxes en to real', () => {
  const { ctx, el, set, P, S } = setup({ ...melody, source: 'prog', prog: 'ii-V-I', mode: 'scale', hints: 'always', keyMode: 'random', progKeys: [0] });
  const first = P.judge.ch, scale = el('chord-guide').textContent;
  set('instr', 'Bb');
  assert.equal(P.judge.ch, first);
  assert.equal(el('chord-guide').textContent, scale);
  assert.deepEqual(Array.from(S.progKeys), [0]);
  assert.match(el('f-keys').innerHTML, /data-r="0" aria-pressed="true">D</);
  assert.match(el('cardinfo').textContent, /D/);
  assert.match(el('f-roots').innerHTML, /data-r="0" aria-pressed="true">D</);
  assert.deepEqual(chartRoots(el), ['E', 'A', 'D', '']);
  set('progKeys', [10]);
  assert.match(el('f-keys').innerHTML, /data-r="10" aria-pressed="true">C</);
  assert.deepEqual(chartRoots(el), ['D', 'G', 'C', '']);
  assert.equal(P.judge.ch.pc, 0);
  ctx.location.hash = '#progres'; ctx.hashchange();
  el('map').click({ target: { closest: () => ({ dataset: { pc: '0', q: 'maj7' } }) } });
  assert.match(el('map').innerHTML, /data-q="maj7" data-pc="0" aria-label="DΔ7"/);
  assert.match(el('detail').innerHTML, /D · F♯ · A · C♯/);
});

test('En mode Fàcil, transposar i restablir Lectura conserva la guia i el coixí', async () => {
  const { ctx, set, play, tick, el, P } = setup({ ...melody, advance: 'complete' });
  await play(); tick(100);
  const events = P.judge.events;
  for (const method of ['cut', 'cutPermutation', 'drone', 'schedulePermutation']) {
    ctx.AudioEngine[method] = () => assert.fail(method);
  }
  set('instr', 'Bb');
  assert.equal(chartRoots(el)[0], 'D');
  await el('defaults-instr').onclick();
  assert.equal(chartRoots(el)[0], 'D');
  el('s-instr').onchange({ target: { value: 'C' } });
  assert.equal(chartRoots(el)[0], 'C');
  assert.equal(P.judge.events, events);
});

test('L’editor mostra la tonalitat escrita i desa en to real, també en tornar a obrir l’aplicació', async () => {
  const { el, S, set, P, play, tick, storage } = setup({ ...melody, source: 'prog', instr: 'Bb',
    prog: 'custom', custom: 'Dm7 G7 | Cmaj7 | %' });
  assert.equal(el('f-custom').value, 'Em7 A7 | Dmaj7 | %');
  await play(); tick(500);
  el('f-custom').value = 'Dm7 G7 | Cmaj7 | %';
  el('f-custom').oninput();
  assert.ok(!P.playing);
  tick(500);
  assert.equal(P.judge.ch.pc, 0);
  assert.equal(S.custom, 'Cm7 F7 | B♭maj7 | %');
  const reload = setup({}, 48000, storage);
  assert.equal(reload.el('f-custom').value, 'Dm7 G7 | Cmaj7 | %');
  assert.equal(reload.P.judge.ch.pc, 0);
  set('instr', 'C');
  assert.equal(el('f-custom').value, S.custom);
});

test('La permutació anticipada conserva els set graus quan comença el nou compàs', async () => {
  const { P, el, play, tick } = setup({ ...melody, permDegs: [1, 3, 5, 7, 9, 11, 13] });
  assert.doesNotMatch(html, /id="(targets|next-perm)"/);
  const next = P.line[1];
  await play(); tick(1200);
  assert.equal(el('stage').dataset.preview, 'true');
  const announced = degrees(el);
  assert.equal(announced.length, 7);
  assert.deepEqual(announced, Array.from(next.perm, t => String(t.deg)));
  tick(1000);
  assert.equal(P.judge.ch, next);
  assert.equal(el('stage').dataset.preview, 'false');
  assert.deepEqual(degrees(el), announced);
  assert.deepEqual(announced, Array.from(P.judge.targets, t => String(t.deg)));
});

test('La progressió es manté estable i només es marquen els graus encertats en ordre', async () => {
  const { P, el, set, play, onNote, skip } = setup({ ...fixed, mode: 'perm', source: 'prog',
    prog: 'custom', custom: 'Cmaj7 A7 Dm7 G7', keyMode: 'random', progKeys: [0], notation: 'letters' });
  await play();
  assert.equal(el('listening').hidden, false);
  const chart = () => el('chart').innerHTML;
  const start = chart();
  assert.match(start, />C<.*>maj7<.*>A<.*>7<.*>D<.*>m7<.*>G<.*>7</);
  const [first, second] = P.judge.targets;
  onNote(60 + second.pc, 'midi');
  assert.deepEqual(hits(el), []);
  onNote(60 + first.pc, 'midi');
  for (const hint of ['always', 'never']) {
    set('hints', hint);
    assert.deepEqual(hits(el), [String(first.deg)]);
    assert.equal(chart(), start);
    assert.equal(el('hints').hidden, hint === 'never');
  }
  onNote(60 + second.pc, 'midi');
  assert.equal(hits(el).length, 2);
  for (const root of 'CADGC') {
    assert.match(currentSymbol(el), new RegExp('>' + root + '<'));
    assert.equal(chart().replace(' aria-current="step"', ''), start.replace(' aria-current="step"', ''));
    skip();
    assert.deepEqual(hits(el), []);
  }
  set('mode', 'arp');
  assert.equal(el('perm-voice').hidden, true);
});

test('El mode i l’interruptor de la guia només es trien a la pantalla de pràctica', () => {
  const { el, S } = setup(fixed);
  assert.doesNotMatch(html, /id="(f-mode|voice-settings|guide-setting|perm-rhythm|voice-free)"/);
  assert.equal(el('perm-voice').hidden, true);
  el('quick-mode').onchange({ target: { value: 'perm' } });
  assert.equal(S.mode, 'perm');
  assert.equal(el('perm-voice').hidden, false);
  el('perm-enabled').change({ target: { checked: false } });
  assert.equal(S.permVoice, false);
  el('b-session').onclick();
  assert.equal(el('panel').open, true);
  assert.equal(el('panel').style['--panel-top'], '66px');
  assert.equal(el('panel').style['--panel-right'], '40px');
  assert.equal(el('b-session')['aria-expanded'], 'true');
  assert.equal(el('stage-source')['aria-expanded'], 'true');
  assert.equal(el('degs-wrap').hidden, false);
  el('b-close-panel').onclick();
  assert.equal(el('panel').open, false);
  assert.equal(el('b-session')['aria-expanded'], 'false');
  assert.equal(el('stage-source')['aria-expanded'], 'false');
  el('quick-mode').onchange({ target: { value: 'scale' } });
  assert.equal(el('quick-mode').value, 'scale');
  assert.equal(el('listening').hidden, false);
  assert.equal(el('solo-voice').hidden, false);
  assert.equal(el('perm-voice').hidden, true);
  el('quick-mode').onchange({ target: { value: 'perm' } });
  assert.equal(el('solo-voice').hidden, true);
  assert.equal(el('perm-enabled').checked, false);
  el('perm-enabled').change({ target: { checked: true } });
  assert.equal(S.permVoice, true);
});

test('Esc tanca el menú o el lliscador de tempo sense interrompre la pràctica', async () => {
  const { ctx, el, play, P, tick } = setup(melody);
  const escape = () => ctx.document.keydown({ key: 'Escape', target: { closest: () => null } });
  await play(); tick(200);
  const first = P.judge;
  for (const id of ['nav-toggle', 'b-tempo']) {
    el(id).onclick();
    assert.equal(el(id)['aria-expanded'], 'true');
    if (id === 'b-tempo') {
      assert.equal(el('tempo-adjust').hidden, false);
      assert.equal(ctx.document.activeElement, el('bpm-slider'));
    }
    escape();
    assert.equal(el(id)['aria-expanded'], 'false');
    assert.equal(ctx.document.activeElement, el(id));
    assert.equal(el('tempo-adjust').hidden, true);
    assert.equal(P.judge, first);
    assert.ok(P.playing && !P.paused);
  }
  escape();
  assert.equal(P.playing, false);
});

test('La franja sempre comença a l’esquerra i deixa les caselles sobrants en blanc', () => {
  const { P, el, skip } = setup({ ...melody, source: 'prog', prog: 'custom', custom: 'Cmaj7 A7 Dm7 G7 Fmaj7 Em7', keyMode: 'random', progKeys: [0] });
  for (const [step, root] of [...'CADGFECAD'].entries()) {
    const index = step % 6;
    assert.deepEqual(chartRoots(el), index < 4 ? ['C', 'A', 'D', 'G'] : ['F', 'E', '', '']);
    assert.equal(chartCells(el).findIndex(cell => cell.includes('aria-current')), index % 4);
    assert.equal(el('chart').innerHTML.match(/aria-current="step"/g).length, 1);
    assert.match(currentSymbol(el), new RegExp('>' + root + '<'));
    const next = P.line[1];
    skip();
    assert.equal(P.judge.ch, next);
  }
});

const sharedBars = { ...melody, v: 9, source: 'prog', prog: 'custom', custom: 'Dm7 G7 | Cmaj7 | Cm7 F7 | Bbmaj7' };

test('La cadena per tons desapareix del selector i una preferència antiga recupera el ii–V–I', () => {
  const { ctx, el, S, P, storage } = setup({ ...sharedBars, v: 8, prog: 'ii-V-down' });
  assert.equal(S.prog, 'ii-V-I');
  assert.equal(JSON.parse(storage.get('rc2.settings')).prog, S.prog);
  assert.equal(ctx.Theory.PROGS['ii-V-down'], undefined);
  assert.doesNotMatch(el('f-prog').innerHTML, /ii-V-down|Cadena/);
  assert.deepEqual(Array.from(P.line.slice(0, 3), c => c.pc), [2, 7, 0]);
  assert.deepEqual(chartRoots(el), ['D', 'G', 'C', '']);
});

const chartSymbols = el => chartCells(el).map(cell =>
  Array.from(cell.matchAll(/<b [^>]+>(.*?)<\/b>/g), m => m[1].replace(/<[^>]+>/g, '')).join(' '));

test('el ii–V–I respecta la grafia de les dotze tonalitats a la franja, l’acord i l’ajuda', () => {
  const { ctx, el, set, skip } = setup({ ...sharedBars, prog: 'ii-V-I', notation: 'letters', hints: 'always' });
  const cadences = [
    'Dm7 G7 Cmaj7', 'Gm7 C7 Fmaj7', 'Cm7 F7 B♭maj7', 'Fm7 B♭7 E♭maj7',
    'B♭m7 E♭7 A♭maj7', 'E♭m7 A♭7 D♭maj7', 'G♯m7 C♯7 F♯maj7', 'C♯m7 F♯7 Bmaj7',
    'F♯m7 B7 Emaj7', 'Bm7 E7 Amaj7', 'Em7 A7 Dmaj7', 'Am7 D7 Gmaj7'
  ];
  set('keyMode', 'random');
  assert.match(el('f-keys').innerHTML, /data-r="6" aria-pressed="true">F♯</);
  assert.doesNotMatch(el('f-roots').innerHTML, /G♭/);
  for (const [i, key] of ctx.Theory.FOURTHS.entries()) {
    set('progKeys', [key]);
    const expected = cadences[i].split(' ');
    assert.deepEqual(chartSymbols(el), [...expected, '𝄎']);
    for (const [index, symbol] of expected.entries()) {
      if (index) skip();
      assert.ok(el('chord')['aria-label'].endsWith(symbol));
      assert.ok(el('staff').innerHTML.includes('aria-label="' + symbol + '"'));
      assert.ok(el('cardinfo').textContent.includes(expected[2].slice(0, -4)));
    }
  }
});

test('en Si♭, la lectura d’un ii–V–I en E passa a F♯ sense alterar el so real', () => {
  const { el, set, P, skip } = setup({ ...sharedBars, prog: 'ii-V-I', keyMode: 'random', progKeys: [4], notation: 'letters', hints: 'always' });
  const line = P.line;
  set('instr', 'Bb');
  assert.equal(P.line, line);
  assert.deepEqual(chartSymbols(el), ['G♯m7', 'C♯7', 'F♯maj7', '𝄎']);
  const tones = () => Array.from(el('scale').innerHTML.matchAll(/class="ct">([^<]+)/g), m => m[1]);
  assert.deepEqual(tones(), ['G♯', 'B', 'D♯', 'F♯']);
  skip();
  assert.deepEqual(tones(), ['C♯', 'E♯', 'G♯', 'B']);
  skip();
  assert.deepEqual(tones(), ['F♯', 'A♯', 'C♯', 'E♯']);
  assert.equal(P.judge.ch.pc, 4);
});

test('L’afinació conserva la disminuïda escollida i el ii–V de la tonalitat de destí', () => {
  const { ctx, el, set, P, skip } = setup({ ...sharedBars, prog: 'thirdsDom', keyMode: 'cycle', hints: 'always', notation: 'letters' });
  ctx.crypto = { getRandomValues: bytes => bytes.fill(2) };
  set('mode', 'scale');
  skip(); // B7 en to real.
  const ch = P.judge.ch;
  assert.equal(ch.info.scaleId, 'dimHW');
  ctx.crypto = { getRandomValues: () => assert.fail('L’escala ja s’ha triat') };
  set('instr', 'Bb');
  assert.deepEqual(chartSymbols(el), ['B♭maj7 C♯7', 'F♯maj7 A7', 'Dmaj7', 'Fm7 B♭7']);
  assert.equal(P.judge.ch, ch);
  assert.deepEqual([ch.pc, ch.key, ch.nextKey], [11, 0, 5]);
  assert.equal(el('staff').innerHTML.match(/<svg /g).length, 2);
  assert.match(el('staff').innerHTML, /C♯7/);
});

test('Una preferència antiga de Turnaround torna al ii–V–I i desapareix del selector', () => {
  const { S, storage, el, ctx } = setup({ ...sharedBars, prog: 'turnaround' });
  assert.equal(S.prog, 'ii-V-I');
  assert.equal(JSON.parse(storage.get('rc2.settings')).prog, S.prog);
  assert.equal(ctx.Theory.PROGS.turnaround, undefined);
  assert.doesNotMatch(el('f-prog').innerHTML, /turnaround/i);
});

test('Terceres majors escriu A♭maj7 i lliga la tònica fins al canvi de tonalitat', async () => {
  const { el, play, tick, stop, P } = setup({ ...sharedBars, prog: 'thirds', keyMode: 'cycle', notation: 'letters' });
  assert.deepEqual(chartSymbols(el), ['A♭maj7', 'Emaj7', 'Cmaj7', '𝄎']);
  assert.deepEqual(Array.from(P.judge.ch.info.tones, n => n.name), ['A♭', 'C', 'E♭', 'G']);
  assert.match(el('chord')['aria-label'], /A♭maj7/);
  await play();
  tick(2200);
  assert.equal(P.judge.ch.pc, 4);
  tick(2000);
  const tonic = P.judge.ch;
  assert.deepEqual([tonic.pc, tonic.beats], [0, 8]);
  tick(2000);
  assert.equal(P.judge.ch, tonic);
  assert.match(currentSymbol(el), />𝄎</);
  tick(2000);
  assert.deepEqual(chartSymbols(el), ['D♭maj7', 'Amaj7', 'Fmaj7', '𝄎']);
  assert.equal(P.judge.ch.key, 5);
  stop();
});

test('El ii–V i l’anticipació de D♭maj7 comparteixen la grafia de l’ajuda sense alterar el so', async () => {
  const { el, P, play, tick, stop, ctx } = setup({ ...sharedBars, prog: 'thirdsDom', keyMode: 'cycle',
    anticipation: '1', notation: 'letters', hints: 'always' });
  const attacks = [];
  ctx.AudioEngine.scheduleChord = (_st, info, pc) => attacks.push([pc, info.q]);
  chooseChart(el, 3);
  const check = (name, notes) => {
    assert.ok(el('chord')['aria-label'].endsWith(name));
    assert.ok(el('staff').innerHTML.includes('aria-label="' + name + '"'));
    assert.deepEqual(Array.from(el('scale').innerHTML.matchAll(/class="ct">([^<]+)/g), m => m[1]), notes);
  };
  check('E♭m7', ['E♭', 'G♭', 'B♭', 'D♭']);
  await play();
  tick(700);
  check('A♭7', ['A♭', 'C', 'E♭', 'G♭']);
  tick(1000);
  check('D♭maj7', ['D♭', 'F', 'A♭', 'C']);
  assert.equal(P.judge.ch.pc, 8);
  assert.equal(chartSymbols(el)[3], 'E♭m7 A♭7');
  tick(500);
  assert.deepEqual(attacks, [[3, 'm7'], [8, '7'], [1, 'maj7']]);
  assert.equal(chartSymbols(el)[0], 'D♭maj7 E7');
  stop();
});

test('El ii–V de Terceres majors amb dominants resol al primer acord real de les dotze voltes, a l’atzar o per quartes', () => {
  for (const keyMode of ['random', 'cycle']) {
    const { el, set, skip, P } = setup({ ...sharedBars, prog: 'thirdsDom', keyMode, progKeys: [0], notation: 'letters' });
    const cadence = keyMode === 'cycle' ? 'E♭m7 A♭7' : 'B♭m7 E♭7';
    assert.deepEqual(chartSymbols(el), ['A♭maj7 B7', 'Emaj7 G7', 'Cmaj7', cadence]);
    for (let i = 0; i < 12; i++) {
      const key = i * 5 % 12, next = keyMode === 'cycle' ? (key + 5) % 12 : key;
      if (keyMode === 'random') set('progKeys', [key]);
      const page = chartSymbols(el);
      const arrival = (next + 8) % 12;
      const attacks = [[key + 8, 'maj7'], [key + 11, '7'], [key + 4, 'maj7'], [key + 7, '7'],
        [key, 'maj7'], [arrival + 2, 'm7'], [arrival + 7, '7']];
      for (const [j, [pc, quality]] of attacks.entries()) {
        const ch = P.judge.ch;
        assert.deepEqual([ch.key, ch.pc, ch.q, ch.beats], [key, pc % 12, quality, j === 4 ? 4 : 2]);
        assert.deepEqual(chartSymbols(el), page);
        assert.ok(ch.info.scale.every(n => !n.name.includes('undefined')));
        skip();
      }
      assert.equal(P.judge.ch.key, next);
      assert.equal(P.judge.ch.pc, arrival);
    }
  }
});

test('La cadència aleatòria anunciada es conserva en triar el quart compàs i sona abans del nou to', async () => {
  const { ctx, el, set, play, tick, P, stop } = setup({ ...sharedBars, mode: 'arp', style: 'simple',
    keyMode: 'random', notation: 'letters', anticipation: '1' });
  vm.runInContext('Math.random = () => 0.75', ctx);
  set('prog', 'thirdsDom'); // La volta en la comença amb Fmaj7.
  assert.deepEqual(chartSymbols(el), ['A♭maj7 B7', 'Emaj7 G7', 'Cmaj7', 'Gm7 C7']);
  vm.runInContext('Math.random = () => 0', ctx);
  chooseChart(el, 3);
  assert.equal(P.judge.ch.pc, 7);
  assert.equal(chartSymbols(el)[3], 'Gm7 C7');
  set('beats', 5);
  set('beats', 4);
  const attacks = [];
  ctx.AudioEngine.scheduleChord = (_st, info, pc) => attacks.push([pc, info.q]);
  await play(); tick(700);
  assert.match(el('chord')['aria-label'], /C7/);
  tick(1000);
  assert.match(el('chord')['aria-label'], /Fmaj7/);
  assert.equal(chartSymbols(el)[3], 'Gm7 C7');
  tick(500);
  assert.deepEqual(attacks, [[7, 'm7'], [0, '7'], [5, 'maj7']]);
  assert.equal(P.judge.ch.key, 9);
  assert.equal(chartSymbols(el)[3], 'B♭m7 E♭7');
  stop();
});

test('Les barres delimiten compassos i les rodes sense barres conserven un compàs per acord', () => {
  const { ctx, el, P, set } = setup(sharedBars);
  const parse = ctx.Theory.parseProgression;
  for (const text of [sharedBars.custom, '{' + sharedBars.custom + '}', '| Dm7 G7 || Cmaj7 | Cm7 F7 | Bbmaj7 |']) {
    const r = parse(text);
    assert.deepEqual(Array.from(r.bars, bar => bar.length), [2, 1, 2, 1]);
    assert.deepEqual(Array.from(r.chords, c => c.pc), [2, 7, 0, 0, 5, 10]);
    assert.equal(r.bad.length, 0);
  }
  assert.deepEqual(Array.from(parse('Dm7, G7 Cmaj7').bars, bar => bar.length), [1, 1, 1]);
  assert.deepEqual(Array.from(parse('Dm7 G7 | desconegut Cmaj7').bad), ['desconegut']);
  set('custom', 'Dm7 G7 Cmaj7 | A7');
  el('s-beats').onchange({ target: { value: '2' } });
  assert.deepEqual(chartRoots(el), ['DG', 'C', 'A', '']);
  assert.match(el('custom-status').textContent, /2\/4/);
  assert.deepEqual(Array.from(P.line.slice(0, 3), c => c.beats), [1, 1, 2]);
  set('beats', 4);
  assert.deepEqual(chartRoots(el), ['DGC', 'A', '', '']);
  assert.deepEqual(Array.from(P.line.slice(0, 3), c => c.beats), [2, 1, 1]);
});

test('En quatre compassos amb sis acords, groc, baix, guia i avaluació canvien junts sense reiniciar el clic', async () => {
  const { ctx, el, play, P, tick, onNote, sounds } = setup({ ...sharedBars, keyMode: 'random', progKeys: [0], style: 'simple', click: 'always', anticipation: 'off' });
  const drums = [], clicks = [], changes = [], A = ctx.AudioEngine;
  const schedule = A.scheduleChord;
  A.scheduleChord = (...args) => {
    const [, , root, , beats, t, , groups] = args;
    changes.push([root, beats, Math.round(t * 1000), Array.from(groups)]);
    schedule(...args);
  };
  A.scheduleDrums = (...args) => drums.push(args);
  A.click = (...args) => clicks.push(args);
  await play();
  for (let b = 0; b < 17; b++) {
    tick(b ? 500 : 200);
    const ch = P.judge.ch;
    assert.equal(ch.barOffset + P.beat, b % 4);
    assert.equal(ch.barBeats, 4);
    assert.equal(el('beats').innerHTML.match(/<i /g).length, 4);
    assert.equal(el('beats').innerHTML.split('now')[0].match(/<i /g).length, b % 4 + 1);
    assert.deepEqual(chartRoots(el), ['DG', 'C', 'CF', 'B']);
    assert.equal(chartCells(el).findIndex(cell => cell.includes('aria-current')), Math.floor(b / 4) % 4);
    assert.equal(el('chart').innerHTML.match(/aria-current="step"/g).length, 1);
    assert.match(currentSymbol(el), new RegExp('>' + ch.info.rootName + '<'));
    if (!P.beat) {
      assert.equal(P.judge.hit.size, 0);
      assert.equal(P.judge.events.length, 4);
      assert.equal(P.judge.events[0].start, P.judge.tStart);
      for (const note of P.judge.targets) onNote(60 + note.pc, 'midi');
    }
  }
  assert.deepEqual(changes, [[2, 2, 150, [2]], [7, 2, 1150, [2]], [0, 4, 2150, [4]],
    [0, 2, 4150, [2]], [5, 2, 5150, [2]], [10, 4, 6150, [4]], [2, 2, 8150, [2]]]);
  // L'estil senzill també toca la quinta al tercer temps dels acords de quatre temps.
  const bass = sounds.filter(s => s.type === 'triangle');
  assert.deepEqual(bass.map(s => Math.round(s.t * 1000)), [150, 1150, 2150, 3150, 4150, 5150, 6150, 7150, 8150]);
  assert.deepEqual(bass.map(s => Math.round(69 + 12 * Math.log2(s.f / 440)) % 12), [2, 7, 0, 7, 0, 5, 10, 5, 2]);
  assert.deepEqual(drums.map(d => d[3]), Array.from({ length: 17 }, (_, i) => i % 4));
  assert.deepEqual(drums.map(d => d[6]), Array.from({ length: 17 }, (_, i) => Math.floor(i / 4) % 2 === 1));
  assert.deepEqual(clicks.flatMap(([, accent], i) => accent ? [i] : []), [0, 4, 8, 12, 16]);
  tick(150);
  assert.equal(P.sess.pass, 6);
  assert.equal(P.sess.notesHit, 24);
});

test('El 5/4 reparteix els acords segons l’agrupació i manté el compàs en curs fins a la barra', async () => {
  const { P, set, play, tick, ctx } = setup({ ...sharedBars, custom: 'Dm7 G7 | Cm7 F7', beats: 5, skipCountIn: false, click: 'always' });
  const clicks = [];
  ctx.AudioEngine.click = (_, accent) => clicks.push(accent);
  await play(); tick(2750);
  assert.equal(P.judge.ch.beats, 3);
  set('group', '2+3');
  assert.deepEqual(Array.from(P.line.slice(0, 4), c => c.beats), [3, 2, 2, 3]);
  tick(1500);
  assert.equal(P.judge.ch.pc, 7);
  assert.equal(P.judge.ch.barOffset, 3);
  tick(1000);
  assert.equal(P.judge.ch.pc, 0);
  assert.equal(P.judge.ch.beats, 2);
  set('beats', 4);
  tick(1000);
  assert.equal(P.judge.ch.pc, 5);
  assert.equal(P.judge.ch.barBeats, 5);
  assert.equal(P.judge.ch.beats, 3);
  tick(1500);
  assert.equal(P.judge.ch.barBeats, 4);
  assert.equal(P.judge.ch.beats, 2);
  assert.deepEqual(clicks.flatMap((strong, i) => strong ? [i] : []), [0, 3, 5, 8, 10, 12, 15]);
});

test('Els acords d’un temps no deixen atacs de baix fora del seu tram', async () => {
  for (const style of ['bossa', 'reggae', 'swing']) {
    const { P, play, tick, sounds } = setup({ ...sharedBars, style, custom: 'Cmaj7 A7 Dm7 G7 | Cmaj7' });
    await play(); tick(200);
    assert.equal(P.judge.events.length, 2);
    tick(1600);
    assert.deepEqual(sounds.filter(n => n.type === 'triangle').map(n => Math.round(n.t * 1000)), [150, 650, 1150, 1650]);
    assert.equal(P.judge.ch.pc, 7);
    assert.equal(P.judge.ch.barOffset, 3);
  }
});

test('Una nota detectada tard al mig del compàs puntua per a la permutació que acabava de sonar', async () => {
  const { P, play, tick, onNote, el } = setup({ ...sharedBars, anticipation: 'off' });
  await play(); tick(200);
  const first = P.judge;
  for (const tone of first.targets.slice(0, -1)) onNote(60 + tone.pc, 'midi');
  tick(1000);
  assert.equal(P.judge.ch.pc, 7);
  onNote(60 + first.targets.at(-1).pc, 'mic', 0.06);
  assert.equal(first.done, true);
  assert.equal(P.judge.hit.size, 0);
  assert.deepEqual(hits(el), []);
  tick(100);
  assert.equal(P.sess.pass, 1);
});

test('Canviar el tempo durant l’anticipació manté l’escala i la posició del segon acord del compàs', async () => {
  const { P, play, el, tick, ctx } = setup({ ...sharedBars, mode: 'scale', anticipation: '1' });
  await play(); tick(1050);
  const next = P.line[1];
  assert.match(currentSymbol(el), />D</);
  assert.match(el('chord').innerHTML, />G</);
  const scale = el('chord-guide').textContent;
  el('bpm-slider').oninput({ target: { value: '60' } });
  tick(160);
  assert.equal(P.judge.ch.pc, 2);
  tick(90);
  assert.equal(P.judge.ch, next);
  assert.equal(P.judge.ch.barOffset, 2);
  assert.equal(el('chord-guide').textContent, scale);
  assert.equal(scale, ctx.I18N.ca['sc.' + next.info.scaleId]);
  assert.match(currentSymbol(el), />G</);
  tick(2000);
  assert.equal(P.judge.ch.pc, 0);
  assert.equal(P.sess.n, 0);
});

test('La barra s’amaga durant tota l’anticipació sense tallar la guia ni canviar el ritme', async () => {
  for (const permDegs of [[1, 3, 5, 7], [1, 3, 5, 7, 9, 11, 13]]) {
    const { P, el, play, tick, sounds } = setupGuide({ source: 'prog', prog: 'custom',
      custom: 'Cmaj7 A7 Dm7 G7', permDegs });
    const guide = el('chord-guide');
    await play(); tick(200);
    const first = P.judge;
    assert.equal(guide.dataset.step, '0');
    tick(900);
    assert.equal(guide.dataset.step, '3');
    tick(100);
    assert.equal(el('stage').dataset.preview, 'true');
    assert.match(currentSymbol(el), />C</);
    assert.match(el('chord').innerHTML, />A</);
    assert.equal(guide.dataset.step, undefined);
    assert.deepEqual(degrees(el), Array.from(P.line[1].perm, t => String(t.deg)));
    tick(500);
    assert.equal(P.judge, first);
    assert.equal(guide.dataset.step, undefined);
    assert.deepEqual(starts(sounds), permDegs.map((_, i) => 150 + 250 * i));
    tick(500);
    assert.match(currentSymbol(el), />A</);
    assert.equal(el('stage').dataset.preview, 'false');
    assert.equal(guide.dataset.step, '0');
  }
});

// Aïllem la guia i el clic per mesurar-ne els atacs sense comptar els de la banda.
function setupGuide({ includeClick = false, ...settings } = {}) {
  const app = setup({ ...melody, ...settings });
  const audio = app.ctx.AudioEngine;
  audio.scheduleChord = audio.scheduleDrums = () => {};
  if (!includeClick) audio.click = () => {};
  audio.drone = () => audio.cut();
  return app;
}
// Cada cop de marimba genera la fonamental i el parcial agut.
const fundamentals = sounds => sounds.filter((_, i) => i % 2 === 0);
const starts = sounds => fundamentals(sounds).map(note => Math.round(note.t * 1000));

test('Acords i Permutacions comencen amb la novena i tots els tipus disponibles i conserven la tria desada', () => {
  const { S, P, set, el, storage } = setup({}, 48000, new Map());
  const degrees = [1, 3, 5, 7, 9];
  const qualities = ['maj7', '7', '7b9', 'm7', 'm7b5', 'm7b5b9', '7#5', '7#5b9', 'mMaj7'];
  for (const mode of ['arp', 'perm']) {
    set('mode', mode);
    assert.deepEqual(Array.from(S.permDegs), degrees);
    assert.deepEqual(Array.from(S.quals), qualities);
    assert.deepEqual(Array.from(P.judge.targets, x => x.deg).sort((a, b) => a - b), degrees);
    assert.deepEqual(Array.from(el('f-degs').innerHTML.matchAll(/data-d="(\d+)" aria-pressed="true"/g), m => +m[1]), degrees);
    assert.deepEqual(Array.from(el('f-qual').innerHTML.matchAll(/data-q="([^"]+)" aria-pressed="true"/g), m => m[1]), qualities);
  }
  const oldDegrees = [1, 3, 5, 7], oldQualities = ['maj7', '7', 'm7', 'm7b5'];
  set('permDegs', oldDegrees);
  set('quals', oldQualities);
  const saved = setup({}, 48000, storage).S;
  assert.deepEqual(Array.from(saved.permDegs), oldDegrees);
  assert.deepEqual(Array.from(saved.quals), oldQualities);
});

test('Els dos modes comparteixen graus i es recuperen els ajustos antics', () => {
  for (const mode of ['guide', 'target', 'tens', 'order']) {
    const { S, el, ctx } = setup({ ...fixed, mode, v: 4, permDegs: [1, 3, 5, 7, 9] });
    assert.equal(S.mode, 'arp');
    assert.deepEqual(Array.from(S.permDegs), [1, 3, 5, 7, 9]);
    ctx.location.hash = '#progres'; ctx.hashchange();
    assert.deepEqual(Array.from(el('quick-mode').innerHTML.matchAll(/value="([^"]+)"/g), m => m[1]), ['arp', 'perm', 'scale']);
    assert.deepEqual(Array.from(el('g-mode').innerHTML.matchAll(/value="([^"]+)"/g), m => m[1]), ['arp', 'perm']);
  }
  const { P, set, el, storage } = setup({ ...fixed, permDegs: [3, 7], v: 4 });
  assert.deepEqual(Array.from(P.judge.targets, x => x.deg), [3, 7]);
  for (const d of [1, 5, 9, 11, 13]) el('f-degs').onclick({ target: { closest: () => ({ dataset: { d } }) } });
  for (const mode of ['perm', 'arp']) {
    set('mode', mode);
    assert.equal(el('degs-wrap').hidden, false);
    const order = Array.from(P.judge.targets, x => x.deg);
    if (mode === 'perm') order.sort((a, b) => a - b);
    assert.deepEqual(order, [1, 3, 5, 7, 9, 11, 13]);
  }
  set('quals', ['7']);
  assert.deepEqual(Array.from(P.judge.targets, x => x.deg), [1, 3, 5, 7, 9, 13]);
  set('permDegs', [1, 3, 5, 7, 9]);
  assert.equal(setup(JSON.parse(storage.get('rc2.settings'))).P.judge.targets.length, 5);
});

test('El cursor segueix les corxeres de la marimba amb la latència de sortida', async () => {
  const { play, tick, ctx, el, sounds, P, onNote } = setupGuide({ anticipation: 'off' });
  await play();
  ctx.AudioEngine.ctx().outputLatency = 0.05;
  const row = el('chord-guide');
  tick(180);
  assert.equal(row.dataset.step, undefined);
  tick(44);
  assert.deepEqual(Array.from(P.judge.events, e => Math.round(e.start * 1000)), [150, 400, 650, 900]);
  assert.equal(row.dataset.step, '0');
  assert.ok(Math.abs(+row.style['--cursor'] - (224 - 150 - 50) / 250) < 0.001);
  tick(144);
  assert.ok(+row.style['--cursor'] > 0.5);
  tick(96);
  assert.equal(row.dataset.step, '1');
  onNote(60 + P.judge.targets[1].pc, 'midi');
  assert.equal(P.judge.hit.size, 0);
  onNote(60 + P.judge.targets[0].pc, 'midi');
  assert.equal(P.judge.hit.size, 1);
  tick(256);
  assert.equal(row.dataset.step, '2');
  tick(250);
  assert.equal(row.dataset.step, '3');
  tick(250);
  assert.deepEqual(starts(sounds), [150, 400, 650, 900]);
  assert.equal(row.dataset.step, undefined);
});

test('Amb marimba i sense, cal respectar l’ordre però es pot avançar o endarrerir cada nota', async () => {
  for (const permVoice of [true, false]) {
    const { P, play, tick, onNote, stop } = setup({ ...melody, permVoice });
    await play();
    const notes = Array.from(P.judge.targets, x => 60 + x.pc);
    tick(149); onNote(notes[0], 'midi');
    assert.equal(P.judge.hit.size, 0);
    tick(100);
    onNote(notes[1], 'midi');
    assert.equal(P.judge.hit.size, 0);
    onNote(notes[0], 'midi');
    tick(120); onNote(notes[1], 'midi');
    assert.equal(P.judge.hit.size, 2);
    tick(1450); onNote(notes[3], 'midi');
    assert.equal(P.judge.hit.size, 2);
    onNote(notes[2], 'midi');
    tick(180); onNote(notes[3], 'midi');
    assert.equal(P.judge.hit.size, 4);
    const session = P.sess;
    stop();
    assert.equal(session.notesHit, 4);
    assert.equal(session.notesTotal, 4);
    assert.equal(session.pass, 1);
  }
});

test('El micròfon en si bemoll accepta una nota al segon temps i compensa la detecció tardana', async () => {
  const { P, ctx, play, tick, el } = setup({ ...melody, instr: 'Bb' });
  await el('b-mic').onclick();
  await play();
  const [a, b] = P.judge.targets;
  tick(900);
  ctx.frequency = ctx.AudioEngine.mtof(60 + a.pc);
  tick(120);
  assert.equal(P.judge.hit.has(a.label), true);
  assert.deepEqual(hits(el), [String(a.deg)]);
  ctx.frequency = 0; tick(340); // La segona nota arriba durant l’anticipació.
  ctx.frequency = ctx.AudioEngine.mtof(60 + b.pc);
  tick(120);
  assert.equal(el('stage').dataset.preview, 'true');
  assert.equal(el('chord-guide').dataset.step, undefined);
  assert.equal(P.judge.hit.has(b.label), true);
  await el('b-mic').onclick();
});

test('Només puntuen els graus que caben en corxeres, fins i tot al límit de l’acord', async () => {
  const { P, play, tick, el, onNote, set } = setup({ ...melody, beats: 2, permDegs: [1, 3, 5, 7, 9, 11, 13] });
  assert.ok(el('chord-guide').children.every(c => c.className !== 'omitted'));
  assert.equal(degrees(el).length, P.judge.targets.length);
  await play(); tick(160);
  const first = P.judge;
  assert.equal(first.events.length, 4);
  assert.equal(first.ch.perm.length, 7);
  assert.deepEqual(first.targets, first.ch.perm.slice(0, 4));
  for (const tone of first.targets.slice(0, -1)) onNote(60 + tone.pc, 'midi');
  set('permDegs', [3, 5, 7]);
  assert.equal(P.judge, first);
  tick(1040);
  onNote(60 + first.targets.at(-1).pc, 'mic', 0.06); // inici a 1140 ms, canvi a 1150 ms
  assert.ok(first.done);
  assert.equal(P.judge.hit.size, 0);
  tick(120);
  assert.equal(P.sess.pass, 1);
  assert.equal(P.sess.notesTotal, 4);
});

test('La permutació barreja tots els graus abans de limitar l’anticipació, la guia i l’intent', async () => {
  for (const permVoice of [true, false]) {
    const { ctx, P, set, el, play, tick, stop } = setup({
      ...sharedBars, custom: 'Dm7 | Cmaj7 G7 | Am7 %', anticipation: '1', permVoice
    });
    ctx.SRS.shuffle = tones => tones.reverse();
    set('permDegs', [1, 3, 5, 7, 9]);
    assert.deepEqual(degrees(el), ['9', '7', '5', '3', '1']);
    await play(); tick(1700);
    assert.deepEqual(degrees(el), ['9', '7', '5', '3']);
    set('beats', 2);
    assert.equal(P.judge.targets.length, 5);
    assert.deepEqual(degrees(el), ['9', '7']);
    tick(500);
    assert.deepEqual(degrees(el), ['9', '7']);
    assert.equal(P.judge.targets.length, 2);
    assert.equal(P.judge.events?.length ?? 0, permVoice ? 2 : 0);
    tick(1000);
    assert.equal(P.judge.ch.beats, 2);
    assert.equal(P.judge.targets.length, 4);
    stop();
  }
});

test('La permutació recupera el mateix ordre quan s’allarga l’acord o es passa a Fàcil', async () => {
  const { ctx, P, el, set, play, tick, onNote, stop } = setup({
    ...sharedBars, beats: 5, custom: 'C7b9 F7 | Dm7 G7'
  });
  ctx.SRS.shuffle = tones => tones;
  const all = [1, 3, 5, 7, 9, 13];
  set('permDegs', all);
  const full = P.judge.ch.perm;
  assert.deepEqual(degrees(el), all.map(String));
  set('group', '2+3');
  assert.deepEqual(degrees(el), ['1', '3', '5', '7']);
  assert.match(el('chord').innerHTML, /7♭9\(♭13\)/);
  set('group', '3+2');
  assert.equal(P.judge.targets, full);
  set('beats', 2);
  assert.deepEqual(degrees(el), ['1', '3']);
  set('advance', 'complete');
  assert.deepEqual(degrees(el), all.map(String));
  await play();
  onNote(60, 'midi');
  set('advance', 'tempo'); tick(200);
  assert.deepEqual(degrees(el), ['1', '3']);
  assert.deepEqual(hits(el), ['1']);
  set('advance', 'complete');
  assert.equal(P.judge.targets, full);
  assert.deepEqual(hits(el), ['1']);
  stop();
});

test('El cursor respecta el Swing, la pausa i la represa', async () => {
  const { P, play, tick, el, onNote } = setup({ ...melody, style: 'swing' });
  await play(); tick(420);
  assert.equal(el('chord-guide').dataset.step, '0');
  onNote(60 + P.judge.targets[0].pc, 'midi');
  tick(85);
  assert.equal(el('chord-guide').dataset.step, '1');
  onNote(60 + P.judge.targets[1].pc, 'midi');
  assert.equal(P.judge.hit.size, 2);
  el('b-play').onclick();
  assert.equal(el('chord-guide').dataset.step, undefined);
  tick(300);
  await play(); tick(200);
  assert.equal(el('chord-guide').dataset.step, '0');
  assert.equal(P.judge.hit.size, 0);
});

test('Sense marimba cal seguir l’ordre però tots els graus caben i puntuen durant tot l’acord', async () => {
  const { P, play, tick, el, onNote, sounds } = setupGuide({ permVoice: false });
  await play(); tick(250);
  const notes = Array.from(P.judge.targets, x => x.pc + 60);
  assert.equal(notes.length, 4);
  assert.equal(sounds.length, 0);
  assert.equal(el('chord-guide').dataset.step, undefined);
  assert.ok(el('chord-guide').children.every(c => c.className !== 'omitted'));
  assert.equal(degrees(el).length, P.judge.targets.length);
  onNote(notes[1], 'midi');
  assert.equal(P.judge.hit.size, 0);
  tick(1520);
  for (const n of notes) { onNote(n, 'midi'); tick(70); }
  assert.equal(P.judge.hit.size, 4);
  tick(300);
  assert.equal(P.sess.pass, 1);
  assert.equal(P.sess.notesTotal, 4);
});

test('Desmarcar la marimba a mig acord treu el cursor, conserva els encerts i manté l’ordre', async () => {
  const { P, play, tick, el, onNote } = setup({ ...melody, beats: 2, anticipation: 'off' });
  await play(); tick(750);
  assert.equal(el('chord-guide').dataset.step, '2');
  const notes = Array.from(P.judge.ch.perm, x => x.pc + 60);
  onNote(notes[0], 'midi');
  assert.equal(P.judge.hit.size, 1);
  el('perm-enabled').change({ target: { checked: false } });
  assert.equal(el('chord-guide').dataset.step, undefined);
  assert.equal(P.judge.targets.length, 4);
  assert.ok(el('chord-guide').children.every(c => c.className !== 'omitted'));
  assert.equal(degrees(el).length, P.judge.targets.length);
  for (const i of [1, 2, 3]) onNote(notes[i], 'midi');
  assert.equal(P.judge.hit.size, 4);
  tick(600);
  assert.equal(P.sess.pass, 1);
});

test('La marimba toca la permutació en corxeres i en to real i no dona punts', async () => {
  const { P, el, play, tick, sounds, ctx } = setupGuide({ instr: 'Bb' });
  assert.equal(el('perm-enabled').checked, true);
  await play(); tick(1000);
  assert.deepEqual(starts(sounds), [150, 400, 650, 900]);
  function frequencies(tones) {
    return Array.from(tones, x => ctx.AudioEngine.mtof(60 + x.semis + (x.deg > 7 ? 12 : 0)));
  }
  assert.deepEqual(fundamentals(sounds).map(s => s.f), frequencies(P.judge.targets));
  const next = frequencies(P.line[1].perm);
  tick(2000);
  assert.deepEqual(fundamentals(sounds).slice(4).map(s => s.f), next);
  assert.equal(P.judge.hit.size, 0);
  assert.equal(P.judge.lastNote, null);
  assert.equal(P.judge.hintAt, null);
});

test('La migració de la versió 8 descarta les durades antigues i la guia torna a tocar corxeres', async () => {
  const permDegs = [1, 3, 5, 7, 9, 11, 13];
  const { S, storage, play, tick, sounds, P } = setupGuide({ v: 8, beats: 2, permDegs,
    permRhythm: [4, 16, 2, 1, 8, 8, 16], vol: { perm: 0.35 } });
  assert.equal('permRhythm' in S, false);
  const saved = JSON.parse(storage.get('rc2.settings'));
  assert.equal('permRhythm' in saved, false);
  assert.deepEqual(saved.permDegs, permDegs);
  assert.equal(saved.vol.perm, 0.35);
  await play(); tick(1000);
  assert.deepEqual(starts(sounds), [150, 400, 650, 900]);
  assert.equal(P.judge.events.at(-1).end, 1.15);
  assert.equal(fundamentals(sounds).at(-1).end, 1.15);
  tick(1000);
  assert.deepEqual(starts(sounds).slice(4), [1150, 1400, 1650, 1900]);
});

test('La marimba es pot silenciar, respecta l’entrada i només sona en permutacions', async () => {
  const { el, play, tick, sounds, storage } = setupGuide({ skipCountIn: false });
  await play(); tick(1800);
  assert.equal(sounds.length, 0);
  tick(400);
  assert.equal(starts(sounds)[0], 2150);
  el('perm-enabled').change({ target: { checked: false } });
  assert.equal(el('perm-enabled').checked, false);
  tick(2000);
  assert.deepEqual(starts(sounds), [2150]);
  const muted = setup(JSON.parse(storage.get('rc2.settings')));
  assert.equal(muted.S.permVoice, false);
  const arp = setupGuide({ mode: 'arp' });
  await arp.play(); arp.tick(500);
  assert.equal(arp.sounds.length, 0);
});

test('Al teu ritme toca la sèrie sencera i el swing desplaça el contratemps', async () => {
  const { play, sounds } = setupGuide({ beats: 2, advance: 'complete', permDegs: [1, 3, 5, 7, 9], v: 5 });
  await play();
  assert.deepEqual(starts(sounds), [30, 280, 530, 780, 1030]);
  const swing = setup({ ...melody, style: 'swing' });
  await swing.ctx.AudioEngine.ensure();
  const events = swing.ctx.AudioEngine.permutationTiming(4, 'swing', 0, 0.5, 4);
  swing.ctx.AudioEngine.schedulePermutation(0, [0, 4, 7, 11], events);
  assert.deepEqual(starts(swing.sounds), [0, 330, 500, 830]);
});

test('El botó i la tecla H actualitzen l’ajuda del mateix acord sense esborrar els encerts', async () => {
  const { P, el, ctx, play, set, onNote, stop } = setup({ ...fixed, hints: 'always' });
  await play();
  const judge = P.judge;
  onNote(60, 'midi');
  const pressH = () => ctx.document.keydown({ key: 'h', target: { closest: () => null } });
  assert.match(el('hint-action').textContent, /Amaga/);
  el('b-reveal').onclick();
  assert.match(el('hint-action').textContent, /Mostra/);
  assert.equal(el('staff').innerHTML.match(/<ellipse/g).length, 1);
  assert.match(el('scale').innerHTML, /Prem H/);
  assert.ok(degrees(el).every(d => /^\d+$/.test(d)));
  assert.doesNotMatch(html, /id="kbd"/);
  pressH();
  assert.match(el('staff').innerHTML, /<ellipse/);
  pressH();
  assert.equal(judge.hintVisible, false);
  set('hints', 'always');
  assert.equal(judge.hintVisible, true);
  set('hints', 'never');
  assert.equal(judge.hintVisible, false);
  assert.equal(P.judge, judge);
  assert.equal(judge.hit.size, 1);
  for (const note of [64, 67, 71]) onNote(note, 'midi');
  stop();
  assert.equal(ctx.SRS.history.sessions[0].assisted, 1);
});

test('El missatge de la tecla H distingeix les notes de l’escala en cada idioma', () => {
  const { el, set } = setup(fixed);
  for (const [lang, notes, scale] of [
    ['ca', 'Prem H per veure les notes', "Prem H per veure l'escala"],
    ['es', 'Pulsa H para ver las notas', 'Pulsa H para ver la escala'],
    ['en', 'Press H to see the notes', 'Press H to see the scale']
  ]) {
    set('lang', lang);
    for (const mode of ['arp', 'scale', 'perm']) {
      set('mode', mode);
      assert.equal(el('scale').innerHTML.replaceAll('&#39;', "'"), mode === 'scale' ? scale : notes);
    }
  }
});

test('L’ajuda comença apagada i no apareix sola en cap nivell', async () => {
  for (const advance of ['tempo', 'complete']) {
    const { P, S, play, tick } = setup({ advance, skipCountIn: true, bpm: 120, welcomed: true });
    assert.equal(S.hints, 'never');
    await play();
    for (let i = 0; i < 16; i++) {
      tick(500);
      assert.equal(P.judge.hintVisible, false);
    }
  }
});

test('Les preferències antigues d’ajuda automàtica passen a desactivades', () => {
  const { S, P, set, storage } = setup({ ...fixed, hints: 'after' });
  assert.equal(S.hints, 'never');
  assert.equal(JSON.parse(storage.get('rc2.settings')).hints, 'never');
  set('hints', 'after');
  assert.equal(S.hints, 'never');
  assert.equal(P.judge.hintVisible, false);
});

test('El botó i H mantenen l’ajuda en canviar d’acord, reprendre i recarregar', async () => {
  for (const advance of ['tempo', 'complete']) {
    const { P, S, el, play, skip, ctx, tick, storage } = setup({ ...fixed, advance, skipCountIn: true, bpm: 120 });
    el('b-reveal').onclick();
    assert.equal(S.hints, 'always');
    assert.equal(el('b-reveal')['aria-expanded'], 'true');
    await play();
    const first = P.judge.ch;
    if (advance === 'tempo') tick(2300);
    else skip();
    assert.notEqual(P.judge.ch, first);
    assert.equal(P.judge.hintVisible, true);
    assert.ok(degrees(el).every(d => /^\d+$/.test(d)));
    el('b-play').onclick();
    await el('b-play').onclick();
    assert.equal(P.judge.hintVisible, true);
    assert.equal(setup(JSON.parse(storage.get('rc2.settings'))).P.judge.hintVisible, true);
    ctx.document.keydown({ key: 'h', target: el('bpm-slider') });
    assert.equal(S.hints, 'never');
    if (advance === 'tempo') tick(3600);
    else { skip(); tick(6500); }
    assert.equal(P.judge.hintVisible, false);
    assert.equal(setup(JSON.parse(storage.get('rc2.settings'))).P.judge.hintVisible, false);
  }
});

test('El lliscador, els botons i les fletxes comparteixen un tempo persistent entre 30 i 260 bpm', () => {
  const { el, ctx, S, P, storage } = setup({ bpm: 97 });
  const slider = el('bpm-slider');
  const check = bpm => {
    assert.equal(S.bpm, bpm);
    assert.equal(+slider.value, bpm);
    assert.equal(+el('bpm').textContent, bpm);
    assert.equal(slider['aria-valuetext'], bpm + ' bpm');
    assert.equal(JSON.parse(storage.get('rc2.settings')).bpm, bpm);
  };
  check(97);
  slider.oninput({ target: { value: '131' } });
  check(131);
  el('b-faster').onclick();
  check(132);
  el('b-slower').onclick();
  check(131);
  const chord = P.judge.ch;
  ctx.document.keydown({ key: 'ArrowRight', target: slider });
  assert.equal(P.judge.ch, chord);
  ctx.document.keydown({ key: 'ArrowDown', shiftKey: true, target: slider, preventDefault() {} });
  check(126);
  slider.oninput({ target: { value: '30' } });
  el('b-slower').onclick();
  check(30);
  slider.oninput({ target: { value: '260' } });
  el('b-faster').onclick();
  check(260);
});

test('El tempo progressiu també mou el lliscador', async () => {
  const { play, tick, el, onNote } = setup({ ...fixed, advance: 'tempo', skipCountIn: true, bpm: 120, ramp: true, rampN: 2, rampS: 4 });
  await play();
  tick(300);
  for (let i = 0; i < 2; i++) {
    for (const note of [60, 64, 67, 71]) onNote(note, 'midi');
    tick(2000);
  }
  assert.equal(+el('bpm-slider').value, 124);
  assert.equal(+el('bpm').textContent, 124);
});

test('Configuració sincronitza el menú i el selector compacte en canviar de secció i d’idioma', () => {
  const { ctx, el, set } = setup(fixed);
  ctx.location.hash = '#configuracio'; ctx.hashchange();
  const menu = ctx.document.querySelectorAll('#settings-nav button');
  const picker = el('settings-picker');
  const visible = () => menu.map(b => b.getAttribute('aria-controls')).filter(id => !el(id).hidden);
  assert.deepEqual(visible(), ['prefs-mic']);
  assert.equal(picker.value, 'prefs-mic');
  assert.match(picker.innerHTML, />Escolta</);
  for (const button of menu) {
    button.onclick();
    assert.equal(picker.value, button.getAttribute('aria-controls'));
    assert.equal(el('settings-name').textContent, button.textContent);
    assert.deepEqual(visible(), [picker.value]);
  }
  picker.value = 'prefs-instr';
  picker.onchange();
  assert.equal(el('settings-name').textContent, 'Lectura');
  set('lang', 'en');
  assert.equal(picker.value, 'prefs-instr');
  assert.deepEqual(visible(), ['prefs-instr']);
  assert.match(picker.innerHTML, />Listening</);
  assert.equal(el('settings-name').textContent, 'Reading');
  assert.deepEqual(menu.filter(b => b.getAttribute('aria-current') === 'true').map(b => b.textContent), ['Reading']);
});

test('Configuració restableix cada grup per separat i manté el progrés', async () => {
  const { el, S, ctx, storage } = setup({ ...fixed, v: 5, instr: 'Bb', lang: 'en', clef: 'bass',
    notation: 'letters', vol: { master: 0.45, perm: 0.2 }, style: 'simple', countIn: false, click: 'off',
    ramp: true, rampN: 12, rampS: 9, sens: 0.9, hold: 120, floor: 0.02, aec: true, dev: 'old',
    thr: 0.75, newPer: 12, soft: true, outFail: true, recordAll: false, bpm: 135 });
  ctx.SRS.ensure('arp', 'maj7', 0).box = 4;
  const before = ctx.SRS.exportAll();
  ctx.location.hash = '#configuracio'; ctx.hashchange();
  assert.equal(el('v-ajustes').hidden, false);
  assert.deepEqual([S.style, S.click, S.countIn, S.vol.master, S.vol.perm], ['simple', 'always', true, 0.45, 0.2]);
  assert.equal(S.instr, 'Bb');
  assert.ok(S.ramp);
  await el('defaults-instr').onclick();
  assert.deepEqual([ctx.document.documentElement.lang, S.instr, S.clef, S.notation], ['ca', 'Bb', 'treble', 'jazz']);
  await el('b-mic').onclick();
  await el('defaults-mic').onclick();
  assert.equal(ctx.Pitch.on, true);
  assert.deepEqual([S.dev, ctx.Pitch.sens, ctx.Pitch.holdMs, ctx.Pitch.floor, ctx.Pitch.aec], ['', 0.5, 70, 0.004, false]);
  await el('defaults-ramp').onclick();
  assert.deepEqual([S.ramp, S.rampN, S.rampS], [false, 8, 4]);
  assert.equal(S.thr, 0.75);
  await el('defaults-srs').onclick();
  assert.deepEqual([S.thr, S.newPer, S.soft, S.outFail, S.recordAll], [1, 8, false, false, true]);
  el('quick-mixer').input({ target: { dataset: { k: 'master' }, value: '0.1', nextElementSibling: {}, setAttribute() {} } });
  await el('defaults-all').onclick();
  assert.equal(S.instr, 'C');
  assert.equal(el('s-instr').value, 'C');
  assert.equal(S.style, 'swing');
  assert.equal(JSON.parse(storage.get('rc2.settings')).vol.master, 1);
  assert.equal(S.bpm, 135);
  assert.equal(ctx.SRS.exportAll(), before);
});

test('El panell informatiu es pot obrir durant la pràctica sense acumular errades', async () => {
  const { el, P, play, tick } = setup(melody);
  await play(); tick(400);
  el('b-about').onclick();
  assert.ok(el('dlg-about').open);
  assert.ok(P.paused);
  tick(4000);
  assert.equal(P.sess.n, 0);
  assert.ok(html.includes('href="https://github.com/dudutorne/jazzdojo"'));
  assert.ok(html.includes('href="https://github.com/eric98/RandomChord"'));
});

test('Obrir la guia durant l’arrencada impedeix que la base comenci a sonar al darrere', async () => {
  const { play, P, el, sounds } = setup(fixed);
  const starting = play();
  assert.ok(P.starting);
  el('b-about').onclick();
  await starting;
  assert.ok(el('dlg-about').open);
  assert.ok(!P.starting && !P.playing);
  assert.equal(sounds.length, 0);
});

test('La migració desactiva l’eco una vegada i respecta les preferències posteriors', async () => {
  const { ctx, el, storage, S } = setup({ ...fixed, v: 5, aec: true, quals: ['7sus4', 'm6', '6', 'm7'] });
  assert.deepEqual(Array.from(S.quals), ['m7']);
  assert.doesNotMatch(el('f-qual').innerHTML, /data-q="(7sus4|m6|6)"/);
  assert.equal(el('s-aec').checked, false);
  await el('b-mic').onclick();
  assert.equal(ctx.micOptions.echoCancellation, false);
  await el('b-mic').onclick();
  el('s-aec').onchange({ target: { checked: true } });
  const next = setup(JSON.parse(storage.get('rc2.settings')));
  await next.el('b-mic').onclick();
  assert.equal(next.ctx.micOptions.echoCancellation, true);
  assert.ok(setup({ ...fixed, v: 5, quals: ['m6'] }).S.quals.length);
});

test('El calibratge inclou la marimba activa i permet distingir la mateixa nota a més volum', async () => {
  for (const permVoice of [true, false]) {
    const { ctx, P, sounds, el, tick, play } = setupGuide({ permVoice });
    await el('b-mic').onclick();
    ctx.amplitude = 0.02;
    ctx.frequency = ctx.AudioEngine.mtof(60 + P.judge.targets[0].pc);
    const calibration = el('b-calib2').onclick();
    assert.deepEqual(starts(sounds), permVoice ? [100, 350, 600, 850] : []);
    tick(2010);
    await calibration;
    assert.ok(ctx.Pitch.gate() > 0.02);
    await play(); tick(360);
    assert.equal(P.judge.hit.size, 0);
    ctx.amplitude = 0.15; tick(125);
    assert.equal(P.judge.hit.size, 1);
  }
});

test('El calibratge de Fàcil manté un sol acord i el talla en acabar', async () => {
  const { el, tick, sounds } = setup({ ...fixed, style: 'swing', beats: 2, bpm: 160 });
  await el('b-mic').onclick();
  const calibration = el('b-calib2').onclick();
  tick(1900);
  assert.equal(sounds.length, 10);
  assert.ok(sounds.every(n => n.end == null));
  tick(110);
  await calibration;
  assert.ok(sounds.every(n => Number.isFinite(n.end)));
});

test('La tecla L toca l’acord complet en to real amb un únic atac breu de coixí', async () => {
  const { ctx, sounds, P, S, play, tick } = setup({ ...melody, instr: 'Bb', permDegs: [3, 7], permVoice: false });
  await play(); tick(180);
  const mix = JSON.stringify(S.vol);
  sounds.length = 0;
  await ctx.document.keydown({ key: 'L', target: { closest: () => null } });
  assert.equal(sounds.length, 8);
  assert.ok(sounds.every(n => n.type === 'triangle' && n.t === sounds[0].t && n.end - n.t < 0.75));
  assert.deepEqual(fundamentals(sounds).map(n => n.f), [60, 64, 67, 71].map(ctx.AudioEngine.mtof));
  tick(150); await ctx.document.keydown({ key: 'l', target: { closest: () => null } });
  assert.equal(sounds.length, 16);
  assert.equal(JSON.stringify(S.vol), mix);
  assert.ok(ctx.AudioEngine.previewUntil < ctx.AudioEngine.now() + 0.75);
  assert.equal(P.judge.hit.size, 0);
  assert.ok(P.judge.hintAt !== null);
});

test('La nota detectada sempre és visible en permutacions i respecta la transposició', async () => {
  const { ctx, P, el, storage, tick } = setup({ ...melody, instr: 'Bb', showHeard: false });
  assert.doesNotMatch(html, /id="show-heard"/);
  const judge = P.judge;
  assert.equal(el('ear').hidden, false);
  await el('b-mic').onclick();
  ctx.frequency = ctx.AudioEngine.mtof(58);
  tick(180);
  assert.equal(el('heard').textContent, 'C');
  assert.equal(P.judge, judge);
  const next = setup(JSON.parse(storage.get('rc2.settings')));
  assert.equal(next.el('ear').hidden, false);
  assert.ok(!('showHeard' in next.S));
});

test('A Repetició espaiada, Cap pausa la sessió fins que es triï una fonamental', async () => {
  const { P, S, el, play, set, storage, tick } = setup(melody);
  assert.doesNotMatch(html, /f-hints|data-roots="(easy|hard)"/);
  const quick = roots => el('roots-quick').onclick({ target: { closest: () => ({ dataset: { roots } }) } });
  assert.equal(el('roots-quick').hidden, false);
  await play(); tick(500);
  quick('none');
  assert.equal(S.roots.length, 0);
  assert.ok(P.paused);
  assert.equal(el('no-roots').hidden, false);
  assert.equal(el('stage').hidden, false);
  assert.equal(el('perm-voice').hidden, false);
  assert.ok(el('b-play').disabled);
  await play(); tick(3000);
  assert.equal(P.sess.n, 0);
  assert.ok(P.paused);
  const empty = setup(JSON.parse(storage.get('rc2.settings')));
  await empty.play();
  assert.equal(empty.P.playing, false);
  empty.set('source', 'prog');
  assert.equal(empty.el('b-play').disabled, false);
  el('f-roots').onclick({ target: { closest: () => ({ dataset: { r: '4' } }) } });
  assert.equal(el('no-roots').hidden, true);
  assert.equal(P.judge.ch.pc, 4);
  set('source', 'fourths');
  assert.equal(P.judge.ch.pc, 0);
  set('source', 'random');
  assert.equal(el('roots-quick').hidden, true);
  assert.deepEqual(Array.from(S.roots), [4]);
  assert.ok(P.line.every(ch => ch.pc === 4));
  set('source', 'srs');
  quick('all');
  assert.equal(S.roots.length, 12);
});

test('La selecció de tonalitats només apareix a l’atzar i es desa independentment de les fonamentals', () => {
  const { el, S, P, set, skip, storage } = setup({ ...melody, source: 'prog', roots: [3] });
  const select = value => el('f-keymode').onchange({ target: { value } });
  const toggle = r => el('f-keys').onclick({ target: { closest: () => ({ dataset: { r } }) } });
  assert.deepEqual(Array.from(el('f-keymode').innerHTML.matchAll(/value="(.*?)"/g), m => m[1]), ['cycle', 'random']);
  assert.ok(el('key-wrap').hidden);
  select('random');
  assert.equal(el('key-wrap').hidden, false);
  assert.equal(el('f-keys').innerHTML.match(/aria-pressed="true"/g).length, 12);
  assert.doesNotMatch(html.slice(html.indexOf('id="key-wrap"'), html.indexOf('id="custom-wrap"')), /data-roots|class="quick"/);
  for (let pc = 0; pc < 12; pc++) if (pc !== 10) toggle(String(pc));
  select('cycle');
  assert.ok(el('key-wrap').hidden);
  assert.equal(el('b-play').disabled, false);
  assert.equal(P.judge.ch.key, 0);
  select('random');
  toggle('5'); toggle('5');
  assert.equal(el('b-play').disabled, false);
  assert.deepEqual(Array.from(S.progKeys), [10]);
  assert.deepEqual(Array.from(S.roots), [3]);
  assert.match(el('f-keys').innerHTML, /data-r="10" aria-pressed="true">B♭</);
  for (let i = 0; i < 9; i++) {
    assert.equal(P.judge.ch.key, 10);
    skip();
  }
  const saved = setup({}, 48000, storage);
  assert.equal(saved.P.judge.ch.key, 10);
  assert.deepEqual(Array.from(saved.S.progKeys), [10]);
  set('source', 'random');
  assert.ok(el('key-wrap').hidden);
  assert.equal(P.judge.ch.pc, 3);
  set('source', 'prog');
  assert.deepEqual(Array.from(S.progKeys), [10]);
});

test('L’última tria a l’atzar mostra un avís dins de Seqüència sense interrompre la reproducció', async () => {
  for (const [source, setting, id, noun] of [
    ['random', 'roots', 'f-roots', 'fonamental'], ['prog', 'progKeys', 'f-keys', 'tonalitat']
  ]) {
    const { el, P, S, play, tick, storage } = setup({ ...melody, source, keyMode: 'random', [setting]: [5] });
    await play(); tick(200);
    el('b-session').onclick();
    assert.ok(el('roots-quick').hidden);
    const current = P.judge, saved = storage.get('rc2.settings');
    el(id).onclick({ target: { closest: () => ({ dataset: { r: '5' } }) } });
    assert.equal(el('sequence-toast').textContent, 'Deixa almenys una ' + noun);
    assert.ok(el('panel').open);
    assert.deepEqual(Array.from(S[setting]), [5]);
    assert.match(el(id).innerHTML, /data-r="5" aria-pressed="true"/);
    assert.equal(storage.get('rc2.settings'), saved);
    assert.equal(P.judge, current);
    assert.ok(P.playing && !P.paused && !el('b-play').disabled);
  }
});

test('Les dues tries a l’atzar comencen amb les dotze opcions, també si la selecció antiga era buida', () => {
  for (const [source, setting, id] of [['random', 'roots', 'f-roots'], ['prog', 'progKeys', 'f-keys']]) {
    for (const saved of [{}, { [setting]: [] }]) {
      const { S, el, storage } = setup({ source, keyMode: 'random', ...saved });
      assert.equal(el('roots-quick').hidden, true);
      assert.equal(el(id).innerHTML.match(/aria-pressed="true"/g).length, 12);
      assert.equal(S[setting].length, 12);
      assert.equal(JSON.parse(storage.get('rc2.settings'))[setting].length, 12);
      assert.equal(el('b-play').disabled, false);
    }
  }
});

test('El sorteig tria únicament els tons marcats i conserva el destí per a tota la volta', () => {
  const { ctx, P, set, skip } = setup({ ...melody, mode: 'arp', source: 'prog', progKeys: [1, 5, 11] });
  vm.runInContext('const draws = [0, 0.4, 0.999, 0.7, 0.2]; Math.random = () => draws.shift() ?? 0', ctx);
  set('keyMode', 'random');
  // La mateixa tonalitat pot sortir en dues voltes consecutives.
  const rounds = [1, 5, 11, 11, 1];
  for (const [i, key] of rounds.slice(0, -1).entries()) {
    for (const offset of [2, 7, 0]) {
      const ch = P.judge.ch;
      assert.deepEqual([ch.key, ch.nextKey, ch.pc], [key, rounds[i + 1], (key + offset) % 12]);
      skip();
    }
  }
});

test('En una progressió pròpia la tonalitat marcada és el destí del primer ii–V i el text es conserva', () => {
  const custom = 'Em7 A7 | Dmaj7 | Dm7 G7 | Cmaj7';
  const { el, P, S, set } = setup({ ...sharedBars, custom, notation: 'letters', keyMode: 'random', progKeys: [5] });
  assert.deepEqual(chartSymbols(el), ['Gm7 C7', 'Fmaj7', 'Fm7 B♭7', 'E♭maj7']);
  assert.equal(S.custom, custom);
  assert.equal(el('f-custom').value, custom);
  set('custom', 'A7');
  assert.equal(P.judge.ch.pc, 5);
  set('instr', 'Bb');
  assert.match(el('f-keys').innerHTML, /data-r="5" aria-pressed="true">G</);
  assert.equal(P.judge.ch.pc, 5);
  assert.equal(el('f-custom').value, 'B7');
});

test('La preferència antiga de to fix es recupera amb una única tonalitat seleccionada', () => {
  for (const [prog, key] of [['ii-V-I', 8], ['custom', 2]]) {
    const { S, P, storage, el } = setup({ ...sharedBars, prog, custom: 'Em7 A7 | Dmaj7', keyMode: 'fixed', progKey: 8 });
    assert.equal(S.keyMode, 'random');
    assert.deepEqual(Array.from(S.progKeys), [key]);
    assert.ok(!el('key-wrap').hidden);
    assert.equal(P.judge.ch.pc, (key + 2) % 12);
    assert.equal(P.judge.ch.key, P.judge.ch.nextKey);
    assert.ok(!('progKey' in JSON.parse(storage.get('rc2.settings'))));
  }
});

test('El cicle de quartes recorre les dotze fonamentals des de do i en aturar-lo torna a do', async () => {
  for (const mode of ['arp', 'perm', 'scale']) {
    const { el, P, S, play, tick, stop, skip, set, storage } = setup({
      ...melody, mode, source: 'fourths', roots: [2, 9], instr: 'Bb', beats: 2
    });
    assert.equal(el('roots-wrap').hidden, true);
    assert.equal(el('qual-wrap').hidden, false);
    assert.deepEqual(chartRoots(el), ['D', 'G', 'C', 'F']);
    for (const pc of [0, 5, 10, 3, 8, 1, 6, 11, 4, 9, 2, 7, 0]) {
      assert.equal(P.judge.ch.pc, pc);
      assert.equal(P.judge.ch.q, 'maj7');
      skip();
    }
    assert.equal(P.judge.ch.pc, 5);
    await play(); tick(200);
    assert.equal(P.judge.ch.pc, 5);
    stop();
    assert.equal(P.judge.ch.pc, 0);
    await play(); tick(200);
    assert.equal(P.judge.ch.pc, 0);
    tick(1000);
    assert.equal(P.judge.ch.pc, 5);
    stop();
    set('source', 'random');
    assert.equal(el('roots-wrap').hidden, false);
    assert.deepEqual(Array.from(S.roots), [2, 9]);
    assert.deepEqual(JSON.parse(storage.get('rc2.settings')).roots, [2, 9]);
    assert.ok(P.line.every(ch => S.roots.includes(ch.pc)));
  }
});

test('Deixar Fonamentals buit només bloqueja Repetició espaiada i Aleatori recupera totes les fonamentals', async () => {
  const { el, P, S, play, tick, set } = setup({ ...melody, source: 'srs', roots: [] });
  assert.equal(el('b-play').disabled, true);
  set('source', 'fourths');
  assert.equal(el('roots-wrap').hidden, true);
  assert.equal(el('no-roots').hidden, true);
  assert.equal(el('b-play').disabled, false);
  await play(); tick(200);
  assert.ok(P.playing && !P.paused);
  assert.deepEqual(Array.from(P.line.slice(0, 4), ch => ch.pc), [0, 5, 10, 3]);
  set('source', 'srs');
  assert.equal(S.roots.length, 0);
  assert.equal(el('roots-wrap').hidden, false);
  assert.equal(el('no-roots').hidden, false);
  assert.equal(el('b-play').disabled, true);
  set('source', 'random');
  assert.equal(S.roots.length, 12);
  assert.equal(el('no-roots').hidden, true);
  assert.equal(el('b-play').disabled, false);
});

test('Acords conserva els graus sense interrogants ni noms quan es mostra l’ajuda', async () => {
  const { P, play, onNote, el } = setup({ ...fixed, source: 'prog', prog: 'custom', custom: 'Cmaj7 | Dm7' });
  await play();
  assert.match(el('chart').innerHTML, />C<.*>D</);
  onNote(67, 'midi');
  for (const visible of [true, false]) {
    el('b-reveal').onclick();
    assert.equal(el('hints').hidden, !visible);
    assert.deepEqual(degrees(el), ['1', '3', '5', '7']);
    assert.deepEqual(hits(el), ['5']);
  }
  assert.equal(P.judge.hit.size, 1);
});

test('El requadre blau indica l’ordre i el nom de cada progressió', () => {
  const { ctx, el, set } = setup(fixed);
  const session = html.slice(html.indexOf('id="panel"'), html.indexOf('</dialog>', html.indexOf('id="panel"')));
  assert.match(session, /for="f-prog" data-i18n="p\.progType">Tipus</);
  assert.doesNotMatch(session, /cta-play|#i-play|Començar/);
  assert.match(html, /id="chart"[^>]+data-aria="p\.prog"/);
  for (const [lang, type] of [['ca', 'Tipus'], ['es', 'Tipo'], ['en', 'Type']])
    assert.equal(ctx.I18N[lang]['p.progType'], type);
  const title = () => el('stage-source').textContent;
  assert.equal(title(), 'Repetició espaiada');
  assert.match(el('f-source').innerHTML, /Repetició espaiada/);
  assert.match(el('f-source').innerHTML, /Progressions/);
  for (const [source, expected] of [['fourths', 'Cicle de quartes'], ['random', 'Aleatori'], ['prog', 'ii–V–I major']]) {
    set('source', source);
    assert.equal(title(), expected);
  }
  for (const prog of ctx.Theory.PROG_ORDER) {
    set('prog', prog);
    assert.equal(title(), ctx.I18N.ca['prog.' + prog]);
  }
  set('prog', 'custom');
  assert.equal(title(), 'Progressió personalitzada');
  assert.match(el('f-prog').innerHTML, /<option value="custom">Progressió personalitzada<\/option>/);
  for (const label of ['Normal', 'Fàcil']) assert.ok(el('f-advance').innerHTML.includes(label));
  assert.match(html, /id="advance-help".*advh.tempo.*advh.complete/);
});

test('El repàs és a Progrés i correspon al mode seleccionat', async () => {
  const { ctx, el, onNote, play, tick } = setup(fixed);
  const practice = html.slice(html.indexOf('id="v-practicar"'), html.indexOf('id="v-progreso"'));
  assert.doesNotMatch(practice, /id="srsbar"|id="kbd"|id="show-heard"/);
  assert.match(practice, /id="stage"[\s\S]*id="chord"[\s\S]*id="staff"[\s\S]*id="beats"/);
  await play();
  for (const m of [60, 64, 67, 71]) onNote(m, 'midi');
  tick(660);
  ctx.location.hash = '#progres'; ctx.hashchange();
  assert.equal(el('srs-fill').style.width, '100%');
  assert.equal(el('srs-title').textContent, 'Repàs d’avui acabat');
  el('g-mode').onchange({ target: { value: 'perm' } });
  assert.equal(el('srs-title').textContent, 'Repàs d’avui');
  assert.match(el('srs-sub').textContent, /0 de 1 fets/);
  assert.equal(el('srs-fill').style.width, '0%');
});

test('Progrés combina set dies locals d’activitat i filtra les caixes pel mode seleccionat', () => {
  const { ctx, el } = setup(fixed);
  const srs = ctx.SRS, now = new Date();
  const day = n => new Date(now.getFullYear(), now.getMonth(), now.getDate() - n).getTime();
  srs.addSession({ start: day(9), secs: 3600, n: 50, pass: 0, assisted: 0, mode: 'arp' });
  srs.addSession({ start: day(1), secs: 300, n: 5, pass: 3, assisted: 1, mode: 'arp' });
  srs.addSession({ start: now.getTime(), secs: 1080, n: 5, pass: 4, assisted: 0, mode: 'perm' });
  srs.review('arp', 'maj7', 0, { score: .5, pass: false });
  ctx.location.hash = '#progres'; ctx.hashchange();
  const summary = () => [...el('kpis').innerHTML.matchAll(/<b>(.*?)<\/b>/g)].map(m => m[1]);
  assert.deepEqual(summary(), ['18 min', '1', '0/12', '80 %']);
  const activity = el('activity').innerHTML;
  assert.deepEqual([...activity.matchAll(/title="[^"]+ · (\d+) min"/g)].map(m => +m[1]), [0, 0, 0, 0, 0, 5, 18]);
  assert.equal(el('g-streak').textContent, '2 dies seguits');
  const boxes = () => [...el('leitner').innerHTML.matchAll(/<i [^>]+><span>(\d+)<\/span>/g)].map(m => +m[1]);
  assert.deepEqual(boxes(), [11, 1, 0, 0, 0, 0]);
  el('g-mode').onchange({ target: { value: 'perm' } });
  assert.equal(el('activity').innerHTML, activity);
  assert.deepEqual(summary(), ['18 min', '0', '0/12', '80 %']);
  assert.deepEqual(boxes(), [12, 0, 0, 0, 0, 0]);
});

test('El detall de Progrés distingeix els repassos pendents, els futurs i els acords nous', () => {
  const { ctx, el } = setup(fixed);
  const review = pass => ctx.SRS.review('arp', 'maj7', 0, { score: Number(pass), pass });
  review(false);
  ctx.location.hash = '#progres'; ctx.hashchange();
  const times = () => el('detail').innerHTML.match(/class="dt-times">([^<]+)</)[1];
  assert.equal(times(), 'Última vegada: fa un moment · Convé repassar-lo avui');
  assert.match(el('map').innerHTML, /class="cell b1 due"[^>]+aria-description="Pendent de repàs"[^>]+title="CΔ7 · Caixa 1"/);
  review(true);
  ctx.hashchange();
  assert.match(times(), / · Proper repàs /);
  assert.doesNotMatch(times(), /Convé repassar-lo avui/);
  assert.doesNotMatch(el('map').innerHTML, /class="cell b\d due"/);
  el('map').click({ target: { closest: () => ({ dataset: { pc: '5', q: 'maj7' } }) } });
  assert.match(el('detail').innerHTML, /Encara no l’has practicat en aquest mode/);
  assert.doesNotMatch(el('detail').innerHTML, /Convé repassar-lo avui|Proper repàs/);
});

test('El detall ordena els graus alterats i permet practicar l’acord sense registrar cap intent', () => {
  const { ctx, el, P } = setup({ ...fixed, quals: ['m7'] });
  const srs = ctx.SRS;
  srs.review('arp', 'm7', 2, { score: .75, pass: false, degs: {
    1: [1, 1], '♭3': [0, 1], 5: [1, 1], '♭7': [1, 1]
  } });
  const before = srs.exportAll();
  ctx.location.hash = '#progres'; ctx.hashchange();
  const detail = el('detail');
  const degrees = [...detail.innerHTML.matchAll(/class="dg" [^>]+><b>(.*?)<\/b>/g)].map(m => m[1]);
  assert.deepEqual(degrees, ['1 (D)', '♭3 (F)', '5 (A)', '♭7 (C)']);
  detail.onclick({ target: { closest: s => s === '#d-practice' } });
  assert.equal(ctx.location.hash, '#practicar');
  assert.equal(P.judge.ch.q, 'm7');
  assert.equal(P.judge.ch.pc, 2);
  assert.equal(srs.exportAll(), before);
});

test('Progrés separa els intents per mode i amaga les qualitats retirades sense esborrar-ne les fitxes', () => {
  const { ctx, el, set } = setup({ ...fixed, notation: 'letters' });
  const srs = ctx.SRS;
  assert.doesNotMatch(html, /id="sessions"|g\.sessions|Quines notes et costen/);
  ctx.location.hash = '#progres'; ctx.hashchange();
  assert.match(el('studied').innerHTML, /Encara no hi ha dades/);
  const add = (mode, q, pc, n, last) => {
    const card = srs.ensure(mode, q, pc);
    Object.assign(card, { n, last, scores: [50], deg: { 3: [1, 2] } });
  };
  for (const q of ['6', 'm6', '7sus4']) add('arp', q, 0, 100, 1);
  add('arp', 'maj7', 0, 18, 1);
  add('arp', 'm7', 2, 13, 2);
  add('arp', '7', 7, 13, 3);
  add('arp', '7', 5, 6, 4);
  add('arp', 'm7', 5, 4, 5);
  add('arp', '7', 0, 3, 6);
  add('perm', 'maj7', 5, 1, 7);
  const backup = srs.exportAll();
  ctx.hashchange();
  const rows = () => [...el('studied').innerHTML.matchAll(/<b>([^<]+)<\/b>.*?<span class="sr-only">([^<]+)<\/span>/gs)].map(m => m.slice(1));
  assert.deepEqual(rows(), [['Cmaj7', '18 intents'], ['G7', '13 intents'], ['Dm7', '13 intents'], ['F7', '6 intents'], ['Fm7', '4 intents']]);
  assert.doesNotMatch(el('map').innerHTML, /data-q="(?:6|m6|7sus4)"/);
  assert.equal(el('map').innerHTML.match(/data-q=/g).length, 9 * 12);
  set('instr', 'Bb');
  ctx.hashchange();
  assert.equal(rows()[0][0], 'Dmaj7');
  el('studied').click({ target: { closest: () => ({ dataset: { pc: '0', q: 'maj7' } }) } });
  assert.equal(ctx.document.activeElement, el('detail'));
  assert.match(el('detail').innerHTML, /intents: 18/);
  assert.match(el('detail').innerHTML, /1\/2/);
  el('g-mode').onchange({ target: { value: 'perm' } });
  assert.deepEqual(rows(), [['Gmaj7', '1 intent']]);
  assert.match(el('detail').innerHTML, /Practica Gmaj7/);
  assert.doesNotMatch(el('detail').innerHTML, /intents: 18/);
  assert.equal(srs.exportAll(), backup);
});

test('El pentagrama admet totes les tensions en les dues claus i amaga les solucions amb H', () => {
  const { ctx } = setup(fixed);
  for (const clef of ['treble', 'bass']) for (const q of ctx.Theory.QUALITY_ORDER) for (let pc = 0; pc < 12; pc++) {
    const info = ctx.Theory.chordInfo(pc, q), tones = [...info.tones, ...info.tens];
    const visible = ctx.Notation.staff(tones, { clef, show: true });
    const ys = Array.from(visible.matchAll(/<ellipse [^>]*cy="([^"]+)"/g), m => +m[1]);
    assert.equal(ys.length, tones.length);
    assert.ok(ys.every(y => y >= 5 && y <= 99), clef + ' ' + pc + q);
    const hidden = ctx.Notation.staff(tones, { clef, show: false });
    assert.equal(hidden.match(/<line /g).length, 5);
    assert.doesNotMatch(hidden, /<ellipse/);
  }
});

test('Canviar la dificultat conserva els encerts i recarregar recupera les caixes sense duplicar intents', async () => {
  const { ctx, P, set, play, onNote, tick, storage } = setup(fixed);
  await play();
  const first = P.judge;
  onNote(60, 'midi');
  set('advance', 'tempo');
  tick(250);
  onNote(64, 'midi');
  set('advance', 'complete');
  assert.equal(P.judge, first);
  assert.equal(P.judge.hit.size, 2);
  assert.equal(P.playing, true);
  assert.equal(ctx.SRS.history.sessions.length, 0);
  onNote(67, 'midi');
  onNote(71, 'midi');
  ctx.document.hidden = true;
  ctx.document.visibilitychange();
  ctx.pagehide();
  ctx.pagehide();
  const next = setup({}, 48000, storage);
  assert.equal(next.ctx.SRS.get('arp', 'maj7', 0).box, 2);
  assert.equal(next.ctx.SRS.get('arp', 'maj7', 0).n, 1);
  assert.equal(next.ctx.SRS.history.sessions.length, 1);
  assert.equal(next.P.qTotal, 0);
});

test('Temps a Progressions aplica la durada nova sense perdre la posició de la roda', async () => {
  const { P, el, set, tick, play } = setup({ ...melody, source: 'prog', beats: 3 });
  const select = beats => el('s-beats').onchange({ target: { value: String(beats) } });
  const durations = () => Array.from(P.line.slice(0, 3), c => c.beats);
  assert.equal(el('s-beats').disabled, false);
  assert.deepEqual(Array.from(el('s-beats').innerHTML.matchAll(/value="(\d+)"/g), m => +m[1]), [2,3,4,5,6,7,8,9,10,11,12]);
  assert.deepEqual(durations(), [3, 3, 6]);
  select(2);
  assert.deepEqual(durations(), [2, 2, 4]);
  await play(); tick(350);
  const second = P.line[1];
  select(6);
  assert.deepEqual(durations(), [2, 6, 12]);
  tick(900);
  assert.equal(P.judge.ch, second);
  assert.equal(P.judge.ch.beats, 6);
  set('advance', 'complete');
  assert.equal(el('s-beats').disabled, true);
});

test('El selector respecta les durades vàlides desades i les rodes amb barres', () => {
  for (const [beats, expected] of [[1,2], [3,3], [16,12]]) {
    const { P, el, S } = setup({ ...melody, v: 7, source: 'prog', prog: 'custom', custom: 'Dm7 G7 | Cmaj7', beats, progBeats: 0 });
    assert.equal(S.beats, expected);
    assert.ok(P.line.every(c => c.barBeats === expected));
    assert.deepEqual(Array.from(P.line.slice(0, 3), c => c.beats), [Math.ceil(expected / 2), Math.floor(expected / 2), expected]);
    el('s-beats').onchange({ target: { value: '11' } });
    assert.deepEqual(Array.from(P.line.slice(0, 3), c => c.beats), [6, 5, 11]);
  }
  assert.equal(setup({ ...melody, v: 7, source: 'prog', progBeats: 8 }).S.beats, 8);
});

test('Eliminació del disminuït a les preferències, el mapa, el xifrat i les rodes', () => {
  const { S, ctx, el } = setup({ ...fixed, v: 6, quals: ['dim7', 'm7b5'] });
  assert.deepEqual(Array.from(S.quals), ['m7b5']);
  assert.ok(!ctx.Theory.QUALITY_ORDER.includes('dim7'));
  assert.ok(Object.values(ctx.Theory.PROGS).flat(2).every(({ q }) => q !== 'dim7'));
  assert.equal(ctx.Theory.parseChord('Cdim7'), null);
  assert.equal(ctx.Theory.parseChord('C°7'), null);
  assert.doesNotMatch(el('f-qual').innerHTML, /dim7/);
  assert.ok(setup({ ...fixed, v: 6, quals: ['dim7'] }).S.quals.length);
});

test('Els nou xifrats demanen la novena correcta en els dos modes i en totes les tonalitats', async () => {
  const cases = [
    ['Maj9', 2, 'ionian'], ['9', 2, 'mixolydian'], ['7b9', 1, 'mixoFlat'],
    ['m9', 2, 'dorian'], ['m9b5', 2, 'locrian2'], ['m7b5b9', 1, 'locrian'],
    ['9#5', 2, 'wholetone'], ['7#5b9', 1, 'wholeFlat'], ['mMaj9', 2, 'melmin']
  ];
  for (const mode of ['arp', 'perm']) {
    const { ctx, P, play, onNote, tick, el } = setup({ ...fixed, mode, notation: 'letters', source: 'prog', prog: 'custom',
      custom: cases.map(([suffix]) => 'C' + suffix).join(' '), permDegs: [1, 9] });
    await play();
    for (const [suffix, interval, scale] of cases) {
      const expected = 'C' + suffix.replaceAll('b', '♭').replaceAll('#', '♯');
      assert.equal(el('chord').innerHTML.replace(/<[^>]+>/g, ''), expected);
      const q = ctx.Theory.parseChord(expected).q;
      assert.equal(P.judge.ch.q, q);
      for (let pc = 0; pc < 12; pc++) {
        const info = ctx.Theory.chordInfo(pc, q);
        const ninth = info.tens.find(x => x.deg === 9);
        assert.equal(ninth.pc, (pc + interval) % 12);
        assert.equal(info.scaleId, scale);
        assert.ok(info.scale.some(note => note.pc === ninth.pc));
      }
      onNote(63 - interval, 'midi');
      assert.equal(P.judge.hit.size, 0);
      for (const note of P.judge.targets) onNote(note.deg === 9 ? 60 + interval : 60, 'midi');
      assert.equal(P.judge.hit.size, 2);
      tick(700);
    }
    assert.equal(P.sess.pass, cases.length);
  }
});

test('El pentagrama només revela els encerts sense ajuda i alinea els sostinguts de G♯ø7', async () => {
  for (const mode of ['arp', 'perm']) for (const clef of ['treble', 'bass']) {
    const { el, P, play, onNote, set } = setup({ ...fixed, mode, clef, source: 'prog', prog: 'custom', custom: 'G#m7b5' });
    const staff = () => el('staff').innerHTML;
    await play();
    assert.doesNotMatch(staff(), /<ellipse|class="acc"/);
    onNote(60, 'midi');
    assert.doesNotMatch(staff(), /<ellipse/);
    for (const [i, note] of P.judge.targets.entries()) {
      onNote(60 + note.pc, 'midi');
      assert.equal(staff().match(/class="nh quiet"/g).length, i + 1);
      assert.doesNotMatch(staff(), /<text|nh hit/);
      assert.equal(P.judge.hintAt, null);
    }
    const coords = svg => Array.from(svg.matchAll(/<ellipse [^>]+cy="([^"]+)"/g), m => +m[1]);
    const hidden = coords(staff());
    set('hints', 'always');
    assert.deepEqual(coords(staff()), hidden);
    assert.doesNotMatch(staff(), /<text/);
    const sharps = Array.from(staff().matchAll(/class="acc" transform="translate\(\d+ ([\d.]+)\)"/g), m => +m[1]);
    assert.deepEqual(sharps, [hidden[0], hidden[3]]);
    assert.deepEqual(Array.from(P.judge.ch.info.tones, n => n.name), ['G♯', 'B', 'D', 'F♯']);
  }
});

test('L’ajuda continua apagada a mig acord de durada senar', async () => {
  const { P, play, tick } = setup({ ...melody, beats: 3, hints: 'never' });
  await play();
  tick(875);
  assert.equal(P.judge.hintVisible, false);
  tick(60);
  assert.equal(P.judge.hintVisible, false);
  tick(760);
  assert.equal(P.judge.hintVisible, false);
});

test('El model sonor reprodueix la novena del xifrat i la guia respecta la permutació', async () => {
  for (const [q, ninth] of [['7', 2], ['7b9', 1], ['m7b5', 2], ['m7b5b9', 1], ['7#5', 2], ['7#5b9', 1]]) {
    const { ctx, P, sounds, play, tick } = setupGuide({ quals: [q], permDegs: [1, 9] });
    await play(); tick(500);
    const frequencies = fundamentals(sounds).map(note => note.f);
    assert.deepEqual(frequencies, Array.from(P.judge.targets, n => ctx.AudioEngine.mtof(n.deg === 1 ? 60 : 72 + ninth)));
    sounds.length = 0;
    await ctx.document.keydown({ key: 'l', target: { closest: () => null } });
    assert.equal(fundamentals(sounds).at(-1).f, ctx.AudioEngine.mtof(72 + ninth));
  }
});

test('El mode Escales mostra les escales de la roda, bloqueja el repàs i recupera les preferències', () => {
  const { el, set, S, storage, P } = setup({ ...fixed, hints: 'always', permDegs: [1, 9] });
  set('mode', 'scale');
  assert.equal(S.source, 'prog');
  assert.match(el('f-source').innerHTML, /data-v="srs"[^>]+ disabled>/);
  assert.equal(el('degs-wrap').hidden, true);
  assert.equal(el('advance-wrap').hidden, true);
  assert.match(el('f-advance').innerHTML, /data-v="tempo" aria-pressed="true">Normal/);
  assert.match(el('f-advance').innerHTML, /data-v="complete" aria-pressed="false" disabled>Fàcil/);
  assert.equal(el('s-beats').disabled, false);
  set('advance', 'complete');
  assert.equal(S.advance, 'tempo');
  assert.equal(el('perm-voice').hidden, true);
  assert.equal(el('chord-guide').textContent, 'Dòrica');
  assert.match(el('chart').innerHTML, />D<.*>G<.*>C</);
  assert.deepEqual(degrees(el), []);
  assert.equal(el('listening').hidden, false);
  assert.equal(P.judge.targets.length, 0);
  assert.equal(P.line[0].fromQueue, undefined);
  set('source', 'srs');
  assert.equal(S.source, 'prog');
  const reload = setup({}, 48000, storage);
  assert.equal(reload.S.mode, 'scale');
  assert.equal(reload.S.advance, 'tempo');
  assert.equal(reload.S.source, 'prog');
  reload.set('mode', 'perm');
  assert.equal(reload.S.source, 'srs');
  assert.equal(reload.S.advance, 'complete');
  assert.doesNotMatch(reload.el('f-advance').innerHTML, /disabled/);
  assert.equal(reload.el('degs-wrap').hidden, false);
  assert.doesNotMatch(reload.el('f-source').innerHTML, /disabled/);
  assert.deepEqual(Array.from(reload.S.permDegs), [1, 9]);
  assert.equal(setup({ ...fixed, mode: 'scale', source: 'srs' }).S.source, 'prog');
});

test('El mode Escales canvia l’acord, el baix i l’escala a temps sense puntuar en cap dels tres ordres', async () => {
  for (const source of ['prog', 'fourths', 'random']) {
    const { ctx, el, P, play, skip, stop, tick, onNote, sounds } = setup({
      ...fixed, source, mode: 'scale', style: 'reggae', bpm: 120, beats: 2, skipCountIn: true, roots: [0, 5, 7],
      hints: 'always', recordAll: true, ramp: true, rampN: 1
    });
    const deck = ctx.SRS.exportAll();
    const [first, next, third] = P.line;
    await play(); tick(200);
    for (let m = 60; m <= 72; m++) onNote(m, 'midi');
    assert.equal(el('heard').textContent, '—');
    assert.equal(P.judge.done, false);
    tick(930);
    assert.equal(P.judge.ch, first);
    assert.equal(P.line[1], next);
    const announced = el('chord-guide').textContent;
    assert.equal(announced, ctx.I18N.ca['sc.' + next.info.scaleId]);
    tick(50);
    assert.equal(P.judge.ch, next);
    assert.match(currentSymbol(el), new RegExp('>' + ctx.Theory.symbol(next.pc, next.q, 'letters').root + '<'));
    assert.equal(el('chord-guide').textContent, announced);
    assert.equal(el('stage').dataset.preview, 'false');
    tick(500);
    assert.equal(el('chord-guide').textContent, ctx.I18N.ca['sc.' + third.info.scaleId]);
    assert.ok(el('staff').innerHTML.includes(ctx.I18N.ca['sc.' + third.info.scaleId]));
    const bass = sounds.find(n => n.type === 'triangle' && Math.round(n.t * 1000) === 1150);
    assert.equal(Math.round(69 + 12 * Math.log2(bass.f / 440)) % 12, next.pc);
    tick(500);
    assert.equal(P.judge.ch, third);
    const upcoming = P.line[1];
    skip(); tick(550);
    assert.equal(P.judge.ch, upcoming);
    tick(3400);
    assert.notEqual(P.judge.ch, upcoming);
    assert.equal(P.pending, null);
    assert.equal(P.sess.n, 0);
    stop();
    assert.equal(ctx.SRS.exportAll(), deck);
  }
});

test('L’escala es llegeix horitzontalment amb tètrades blanques i notes de pas liles', () => {
  const { ctx, el, set } = setup({ ...fixed, source: 'prog', prog: 'custom', custom: 'C7 Cmaj7', hints: 'always' });
  ctx.crypto = { getRandomValues: bytes => bytes.fill(0) };
  set('mode', 'scale');
  assert.match(currentSymbol(el), />C<.*>7</);
  assert.equal(el('chord-guide').textContent, 'Mixolídia');
  assert.equal(ctx.I18N.ca['sc.' + ctx.RC.P.line[1].info.scaleId], 'Major');
  const svg = () => el('staff').innerHTML;
  assert.equal(svg().match(/class="nh"/g).length, 4);
  assert.equal(svg().match(/class="nh passing"/g).length, 3);
  set('hints', 'never');
  assert.doesNotMatch(svg(), /ellipse|class="acc"/);
  set('hints', 'always');
  set('custom', 'Cmaj7');
  assert.match(el('scale').innerHTML, /Major/);
  assert.doesNotMatch(el('scale').innerHTML, /Lídia|♯/);
  for (const clef of ['treble', 'bass']) for (const q of ctx.Theory.QUALITY_ORDER) for (let pc = 0; pc < 12; pc++) {
    const info = ctx.Theory.chordInfo(pc, q);
    const targets = new Set(info.tones.map(n => n.pc));
    const rendered = ctx.Notation.staff(info.scale, { clef, show: true, targets, scaleMode: true });
    const notes = Array.from(rendered.matchAll(/<g class="nh( passing)?">.*?<ellipse cx="([\d.]+)" cy="([\d.]+)"/g));
    assert.equal(notes.length, info.scale.length);
    assert.equal(notes.filter(n => !n[1]).length, 4);
    notes.forEach((n, i) => {
      assert.equal(!n[1], targets.has(info.scale[i].pc));
      if (i) assert.ok(+n[2] > +notes[i - 1][2] && +n[3] < +notes[i - 1][3]);
    });
  }
});

test('El micròfon és a la franja d’escolta i hi ha un sol altaveu a la dreta del tempo', async () => {
  const { el, ctx, tick, play } = setup(fixed);
  const panel = html.slice(html.indexOf('id="stage"'), html.indexOf('id="panel"'));
  const footer = html.slice(html.indexOf('<footer'), html.indexOf('</footer>'));
  assert.match(panel, /id="ear"[\s\S]*id="b-mic"[\s\S]*id="lvl"/);
  assert.doesNotMatch(footer, /b-mic|mic-label/);
  assert.equal(html.match(/aria-controls="mix-panel"/g).length, 1);
  assert.match(footer, /bpm-slider[\s\S]*b-faster[\s\S]*id="b-listen"[\s\S]*id="mix-panel"[\s\S]*s-beats[\s\S]*Acompanyament/);
  assert.equal(el('lvl').style.width, '0%');
  await el('b-mic').onclick();
  ctx.frequency = 440; tick(200);
  assert.equal(el('b-mic')['aria-pressed'], 'true');
  assert.ok(parseFloat(el('lvl').style.width) > 0);
  await el('b-mic').onclick(); tick(50);
  assert.equal(el('b-mic')['aria-pressed'], 'false');
  assert.equal(el('lvl').style.width, '0%');
  assert.match(el('b-play').innerHTML, /#i-play/);
  await play();
  assert.match(el('b-play').innerHTML, /#i-pause/);
  el('b-play').onclick();
  assert.match(el('b-play').innerHTML, /#i-play/);
});

test('Reggae situa l’acord a les contras i el bombo i la vora al tercer temps', async () => {
  const { ctx, play, tick, sounds, el } = setup({ ...melody, mode: 'arp', style: 'reggae' });
  assert.match(el('s-style').innerHTML, /Reggae/);
  ctx.AudioEngine.click = () => {};
  await play(); tick(1900);
  const keys = sounds.filter(n => n.f > 100 && !n.type);
  assert.deepEqual([...new Set(keys.map(n => Math.round(n.t * 1000)))], [400, 900, 1400, 1900]);
  const drums = sounds.filter(n => !n.f);
  assert.equal(drums.filter(n => Math.round(n.t * 1000) === 1150).length, 3);
  assert.equal(drums.filter(n => Math.round(n.t * 1000) === 150).length, 1);
});

test('Canviar els BPM reprograma la guia, el clic i els atacs pendents sense duplicar notes', async () => {
  const { play, tick, el, sounds, P, onNote } = setupGuide({ includeClick: true });
  await play(); tick(300);
  const first = P.judge;
  onNote(60 + first.targets[0].pc, 'midi');
  el('bpm-slider').oninput({ target: { value: '60' } });
  assert.equal(first.hit.size, 1);
  assert.equal(P.judge, first);
  assert.equal(P.spb, 1);
  tick(1900);
  const active = sounds.filter(n => n.end == null || n.end > n.t);
  assert.deepEqual(starts(active.filter(n => n.f)), [150, 500, 1000, 1500]);
  assert.deepEqual(active.filter(n => !n.f).map(n => Math.round(n.t * 1000)), [150, 1000, 2000]);
  assert.equal(el('chord-guide').dataset.step, undefined);
  tick(1760); assert.equal(P.judge, first);
  tick(100); assert.notEqual(P.judge, first);
});

test('El mode Escales segueix el tempo quan es mou un canvi d’acord que ja estava programat', async () => {
  const { el, ctx, tick, play, P, sounds, stop } = setup({
    ...fixed, anticipation: 'off', mode: 'scale', source: 'prog', beats: 2, bpm: 120, style: 'simple', skipCountIn: true, click: 'always'
  });
  const deck = ctx.SRS.exportAll();
  await play(); tick(1050);
  const next = P.line[1];
  el('bpm-slider').oninput({ target: { value: '60' } });
  tick(140);
  assert.equal(P.judge.ch.q, 'm7');
  tick(90);
  assert.equal(P.judge.ch, next);
  assert.ok(el('chord-guide').textContent.includes(ctx.I18N.ca['sc.' + next.info.scaleId]));
  const activeBass = sounds.filter(n => n.type === 'triangle' && n.end > n.t);
  assert.deepEqual(activeBass.map(n => Math.round(n.t * 1000)), [150, 1250]);
  tick(1990);
  assert.match(el('chord-guide').textContent, /Major/);
  stop();
  assert.equal(ctx.SRS.exportAll(), deck);
});

test('Canviar entre un exercici i Escales respecta la pausa i separa els resultats', async () => {
  const { el, ctx, tick, play, P, S, set, onNote, stop } = setup({ ...fixed, beats: 2, bpm: 120, skipCountIn: true });
  await play();
  for (const note of P.judge.targets) onNote(note.pc + 60, 'midi');
  tick(700);
  set('mode', 'scale');
  const deck = ctx.SRS.exportAll();
  assert.equal(ctx.SRS.history.sessions.length, 1);
  assert.equal(ctx.SRS.history.sessions[0].notesHit, 4);
  assert.equal(S.advance, 'tempo');
  tick(1200);
  assert.equal(P.judge.ch.q, '7');
  el('b-play').onclick();
  set('mode', 'arp');
  assert.equal(P.paused, true);
  assert.match(el('b-play').innerHTML, /#i-play/);
  assert.equal(S.advance, 'complete');
  assert.equal(S.source, 'srs');
  stop();
  assert.equal(ctx.SRS.exportAll(), deck);
});

test('Els noms catalans es mostren al selector i a la roda desada', () => {
  const { el } = setup({ ...fixed, mode: 'scale', source: 'prog', prog: 'thirds' });
  assert.match(el('quick-mode').innerHTML, />Escales</);
  assert.match(el('f-prog').innerHTML, />Terceres majors</);
  assert.match(el('f-prog').innerHTML, />Terceres majors amb dominants</);
  assert.equal(el('stage-source').textContent, 'Terceres majors');
});

test('Les repeticions de C9 poden triar les tres escales i mantenen la que s’ha anunciat', () => {
  const { ctx, el, set, skip, P } = setup({ ...fixed, source: 'prog', prog: 'custom', custom: 'C9', keyMode: 'random', progKeys: [0], hints: 'always' });
  const draws = [0, 1, 2];
  ctx.crypto = { getRandomValues: bytes => bytes.fill(draws.shift() ?? 0) };
  set('mode', 'scale');
  const expected = [
    ['Mixolídia', 'C D E F G A B♭'],
    ['Bebop', 'C B B♭ A G F E D C'],
    ['Disminuïda semitò-to', 'C D♭ D♯ E F♯ G A B♭']
  ];
  for (const [label, notes] of expected) {
    const current = P.judge.ch;
    assert.equal(current.ninth, true);
    assert.ok(el('chord-guide').textContent.includes(label));
    assert.deepEqual(Array.from(el('scale').innerHTML.matchAll(/<span[^>]*>([^<]*)<\/span>/g), m => m[1]), notes.split(' '));
    assert.ok(el('staff').innerHTML.includes('C9 · ' + label));
    const announced = P.line[1].info.scaleId;
    set('hints', 'never');
    set('clef', 'bass');
    set('hints', 'always');
    assert.equal(P.judge.ch, current);
    assert.equal(P.line[1].info.scaleId, announced);
    skip();
    assert.equal(el('chord-guide').textContent, ctx.I18N.ca['sc.' + announced]);
  }
  set('mode', 'arp');
  assert.ok(P.line.every(ch => ch.info.scaleId === 'mixolydian'));
});

test('La tria respecta les escales de cada tipus d’acord en les dotze tonalitats', () => {
  const { ctx } = setup(fixed);
  const variants = {
    '7': ['mixolydian', 'bebop', 'dimHW'], '7b9': ['mixoFlat', 'bebop', 'dimHW'],
    '7#5b9': ['wholeFlat', 'altered'], mMaj7: ['melmin', 'harmonic']
  };
  const semis = {
    bebop: [12, 11, 10, 9, 7, 5, 4, 2, 0], dimHW: [0, 1, 3, 4, 6, 7, 9, 10],
    altered: [0, 1, 3, 4, 6, 8, 10], harmonic: [0, 2, 3, 5, 7, 8, 11]
  };
  for (const q of ctx.Theory.QUALITY_ORDER) for (let pc = 0; pc < 12; pc++) {
    const primary = ctx.Theory.chordInfo(pc, q);
    const choices = variants[q] || [primary.scaleId];
    assert.deepEqual([primary.scaleId, ...primary.alternatives], choices);
    for (const id of choices) {
      const info = ctx.Theory.chordInfo(pc, q, options => {
        assert.deepEqual([...options], choices);
        return id;
      });
      assert.equal(info.scaleId, id);
      if (semis[id]) {
        const offsets = id === 'bebop' && q === '7b9' ? [12, 11, 10, 9, 7, 5, 4, 1, 0] : semis[id];
        assert.deepEqual(Array.from(info.scale, n => n.pc), offsets.map(s => (pc + s) % 12));
      }
      assert.ok(info.tones.every(t => info.scale.some(n => n.pc === t.pc)));
      for (const clef of ['treble', 'bass']) {
        const targets = new Set(info.tones.map(t => t.pc));
        const svg = ctx.Notation.staff(info.scale, { clef, show: true, targets, scaleMode: true });
        assert.doesNotMatch(svg, /undefined|NaN/);
        const heads = [...svg.matchAll(/<g class="nh( passing)?">.*?<ellipse cx="([\d.]+)" cy="([\d.]+)"/g)];
        assert.equal(heads.length, info.scale.length);
        heads.forEach((head, i) => {
          assert.equal(!head[1], targets.has(info.scale[i].pc));
          if (i) {
            assert.ok(+head[2] > +heads[i - 1][2]);
            const dy = +head[3] - +heads[i - 1][3];
            assert.ok(id === 'bebop' ? dy >= 0 : dy <= 0);
          }
        });
        if (id === 'bebop') {
          assert.equal(+heads.at(-1)[3] - +heads[0][3], 31.5);
          assert.equal(heads[1][3], heads[2][3]);
          if (pc === 7) assert.match(heads[2][0], /class="acc"/);
        }
      }
    }
  }
});

test('El sorteig independent reparteix els valors a parts iguals i permet ratxes', () => {
  for (const [custom, choices] of [['C9', 3], ['C7b9', 3], ['CmMaj9', 2], ['C7#5b9', 2]]) {
    const { ctx, P, set, skip } = setup({ ...fixed, source: 'prog', prog: 'custom', custom });
    const ids = [P.line[0].info.scaleId, ...P.line[0].info.alternatives];
    let draws = 0;
    ctx.crypto = { getRandomValues: bytes => bytes.fill(draws++ % 256) };
    set('mode', 'scale');
    const counts = new Map(ids.map(id => [id, 0]));
    const accepted = 256 - 256 % choices;
    for (let i = 0; i < accepted; i++) {
      const id = P.line[0].info.scaleId;
      counts.set(id, counts.get(id) + 1);
      skip();
    }
    assert.equal(draws, 256 + P.line.length);
    assert.deepEqual([...counts.values()], Array(choices).fill(accepted / choices));
    ctx.crypto = { getRandomValues: bytes => bytes.fill(1) };
    for (let i = 0; i < 10; i++) {
      skip();
      assert.equal(P.line.at(-1).info.scaleId, ids[1]);
    }
  }
});

test('El micròfon es controla des de la pantalla principal i la guia, sense duplicar-lo a Seqüència', async () => {
  const { ctx, el } = setup(fixed);
  assert.doesNotMatch(html, /micnote|mic\.title|mic\.body/);
  openInputs(el);
  await el('w-mic').onclick();
  assert.equal(ctx.Pitch.on, true);
  assert.equal(el('b-mic')['aria-pressed'], 'true');
  await el('b-mic').onclick();
  assert.equal(ctx.Pitch.on, false);
  assert.equal(el('w-mic')['aria-pressed'], 'false');
});

test('Escales allibera el micròfon i en restaura l’estat en tots dos modes', async () => {
  for (const mode of ['arp', 'perm']) for (const enabled of [true, false]) {
    const { el, ctx, set, tick, play, P, stop } = setup({ ...fixed, skipCountIn: true });
    let requests = 0, closed = 0;
    ctx.navigator.mediaDevices.getUserMedia = async () => {
      requests++;
      const track = { stop() { closed++; } };
      return { getAudioTracks: () => [track], getTracks: () => [track] };
    };
    if (enabled) await el('b-mic').onclick();
    await play(); tick(200);
    await set('mode', 'scale');
    assert.equal(ctx.Pitch.on, false);
    assert.equal(closed, Number(enabled));
    assert.equal(el('b-mic')['aria-pressed'], 'false');
    assert.equal(el('lvl').style.width, '0%');
    set('lang', 'es');
    tick(3500);
    assert.ok(P.playing && !P.paused);
    assert.equal(ctx.Pitch.on, false);
    await set('mode', mode);
    assert.equal(ctx.Pitch.on, enabled);
    assert.equal(requests, enabled ? 2 : 0);
    assert.equal(el('b-mic')['aria-pressed'], String(enabled));
    stop();
  }
});

test('Escales bloqueja la drecera M, el micròfon i el calibratge, també en recarregar', async () => {
  const { ctx, el, set, storage } = setup(fixed);
  await set('mode', 'scale');
  await ctx.document.keydown({ key: 'm', target: { closest: () => null } });
  for (const id of ['b-mic', 'w-mic', 'b-calib', 'b-calib2']) {
    assert.equal(el(id).disabled, true);
    await el(id).onclick();
  }
  assert.equal(ctx.Pitch.on, false);
  assert.equal(ctx.micOptions, undefined);
  assert.equal(el('b-mic').title, ctx.I18N.ca['mic.unavailable']);
  assert.equal(el('listening').hidden, false);
  await set('mode', 'perm');
  for (const id of ['b-mic', 'w-mic', 'b-calib', 'b-calib2']) assert.equal(el(id).disabled, false);
  assert.equal(ctx.Pitch.on, false);
  await el('b-mic').onclick();
  await set('mode', 'scale');
  const reload = setup({}, 48000, storage);
  assert.equal(reload.el('b-mic').disabled, true);
  await reload.set('mode', 'arp');
  assert.equal(reload.ctx.Pitch.on, false);
  assert.equal(reload.ctx.micOptions, undefined);
});

test('Un permís que arriba tard no deixa el micròfon obert a Escales', async () => {
  const { ctx, el, set } = setup(fixed);
  await el('b-mic').onclick();
  await set('mode', 'scale');
  let resolvePermission, started;
  const waiting = new Promise(resolve => { started = resolve; });
  ctx.navigator.mediaDevices.getUserMedia = () => new Promise(resolve => {
    resolvePermission = resolve;
    started();
  });
  const restore = set('mode', 'perm');
  await waiting;
  await set('mode', 'scale');
  let closed = false;
  const track = { stop() { closed = true; } };
  resolvePermission({ getAudioTracks: () => [track], getTracks: () => [track] });
  await restore;
  assert.ok(closed);
  assert.equal(ctx.Pitch.on, false);
  ctx.navigator.mediaDevices.getUserMedia = async () => { throw { name: 'NotAllowedError' }; };
  await set('mode', 'arp');
  assert.equal(ctx.Pitch.on, false);
  assert.equal(el('toast').textContent, ctx.I18N.ca['mic.denied']);
});

test('El pentagrama d’Escales conserva les dimensions amb qualsevol escala i ajuda', () => {
  const { ctx } = setup(fixed);
  const lengths = new Set(), layouts = new Set();
  for (const q of ctx.Theory.QUALITY_ORDER) {
    const main = ctx.Theory.chordInfo(0, q);
    for (const id of [main.scaleId, ...main.alternatives]) {
      const { scale, tones } = ctx.Theory.chordInfo(0, q, () => id);
      lengths.add(scale.length);
      const targets = new Set(tones.map(n => n.pc));
      for (const clef of ['treble', 'bass']) for (const show of [true, false]) {
        const svg = ctx.Notation.staff(scale, { clef, show, targets, scaleMode: true });
        layouts.add(svg.match(/viewBox="([^"]+)"/)[1]);
        assert.equal((svg.match(/<ellipse /g) || []).length, show ? scale.length : 0);
      }
    }
  }
  assert.deepEqual([...lengths].sort(), [6, 7, 8, 9]);
  assert.equal(layouts.size, 1);
});

test('El selector del solista és al faristol i el panell de seqüència només configura la roda', () => {
  const { ctx, el, set } = setup({ ...fixed, mode: 'scale' });
  const faristol = html.slice(html.indexOf('id="listening"'), html.indexOf('<dialog'));
  const panell = html.slice(html.indexOf('id="panel"'), html.indexOf('</dialog>', html.indexOf('id="panel"')));
  assert.match(faristol, /<button(?=[^>]*id="solo-toggle")[^>]*aria-controls="solo-panel"/);
  const opcions = faristol.slice(faristol.indexOf('id="solo-panel"'), faristol.indexOf('id="solo-voice"'));
  assert.match(opcions, /id="f-articulation"[\s\S]*id="f-solo"[\s\S]*id="solo-edit"/);
  assert.match(opcions, /data-i18n="solo.turns"[^>]*>Torns de quatre compassos</);
  assert.doesNotMatch(faristol, /Solista · Cada quatre compassos|solo-preview|Prova el so/);
  assert.match(panell, /id="f-source"/);
  assert.doesNotMatch(panell, /solo|source-help/);
  for (const [lang, arp, scale, title] of [
    ['ca', 'Acords', 'Escales', 'Seqüència'],
    ['es', 'Acordes', 'Escalas', 'Secuencia'],
    ['en', 'Chords', 'Scales', 'Sequence']
  ]) {
    set('lang', lang);
    assert.ok(el('quick-mode').innerHTML.includes('>' + arp + '<'));
    assert.ok(el('quick-mode').innerHTML.includes('>' + scale + '<'));
    assert.equal(ctx.I18N[lang]['p.title'], title);
  }
});

test('El resum del solista reflecteix l’articulació i l’instrument, també quan es trien per separat', () => {
  const { el, set, storage } = setup({ ...melody, mode: 'scale' });
  const summary = el('solo-summary');
  el('solo-enabled').change({ target: { checked: true } });
  assert.equal(summary.textContent, 'Lliure · Guitarra');
  el('f-articulation').onchange({ target: { value: 'parker' } });
  assert.equal(summary.textContent, 'Charlie Parker · Saxo alt');
  assert.match(el('f-solo').innerHTML, /Saxo alt · Weresax/);
  set('lang', 'es');
  assert.equal(summary.textContent, 'Charlie Parker · Saxo alto');
  set('lang', 'en');
  assert.equal(summary.textContent, 'Charlie Parker · Alto sax');
  set('lang', 'ca');
  el('f-solo').onchange({ target: { value: 'sample-club' } });
  assert.equal(summary.textContent, 'Charlie Parker · Piano de club');
  el('f-articulation').onchange({ target: { value: 'free' } });
  assert.equal(summary.textContent, 'Lliure · Piano de club');
  assert.equal(setup({}, 48000, storage).el('solo-summary').textContent, summary.textContent);
});

test('Consultar el solista manté la reproducció i el menú es tanca en desactivar-lo o sortir d’Escales', async () => {
  const { el, set, play, tick, P } = setup({ ...melody, mode: 'scale' });
  const button = el('solo-toggle'), panel = el('solo-panel');
  const enable = checked => el('solo-enabled').change({ target: { checked } });
  assert.ok(button.disabled && panel.hidden);
  enable(true);
  assert.equal(button.disabled, false);
  await play(); tick(200);
  const judge = P.judge;
  button.onclick();
  assert.equal(panel.hidden, false);
  assert.equal(button.getAttribute('aria-expanded'), 'true');
  button.onclick();
  assert.equal(panel.hidden, true);
  assert.equal(button.getAttribute('aria-expanded'), 'false');
  assert.ok(P.playing && !P.paused);
  assert.equal(P.judge, judge);
  button.onclick();
  enable(false);
  assert.ok(button.disabled && panel.hidden);
  assert.equal(button.getAttribute('aria-expanded'), 'false');
  enable(true);
  button.onclick();
  await set('mode', 'perm');
  assert.ok(panel.hidden && el('solo-wrap').hidden);
  await set('mode', 'scale');
  assert.equal(button.disabled, false);
  assert.equal(panel.hidden, true);
  assert.equal(button.getAttribute('aria-expanded'), 'false');
});

test('Cancel·lar la primera càrrega d’un so conserva l’instrument i l’articulació', () => {
  for (const solo of ['guitar', 'sample-sax']) {
    const { el, S, storage } = setup({ ...fixed, mode: 'scale', solo, articulation: 'baker' });
    el('solo-toggle').onclick();
    el('f-solo').onchange({ target: { value: 'local' } });
    assert.equal(el('dlg-instrument').open, true);
    assert.equal(el('solo-panel').hidden, true);
    assert.equal(el('solo-toggle').getAttribute('aria-expanded'), 'false');
    assert.equal(S.solo, 'local');
    el('dlg-instrument').close();
    assert.equal(S.solo, solo);
    assert.equal(el('solo-enabled').checked, true);
    assert.equal(el('f-solo').value, solo);
    assert.equal(el('f-articulation').value, 'baker');
    assert.equal(setup({}, 48000, storage).S.soloVoice, solo);
  }
});

test('Escales substitueix els controls d’escolta pel selector i l’interruptor del solista', async () => {
  const { el, set, play, tick, storage, onNote } = setup({
    ...fixed, mode: 'scale', source: 'prog', prog: 'custom', custom: 'C9 F7#5b9 Bmaj7',
    hints: 'never', beats: 2, bpm: 120, skipCountIn: true
  });
  assert.match(html, /id="listening"[\s\S]*id="ear"[\s\S]*id="b-mic"[\s\S]*id="solo-voice"[\s\S]*?>Solista<\/span>/);
  assert.equal(el('listening').hidden, false);
  assert.equal(el('stage').dataset.mode, 'scale');
  await play();
  for (let i = 0; i < 8; i++) {
    tick(500);
    onNote(60, 'midi');
    assert.equal(el('listening').hidden, false);
    assert.equal(el('heard').textContent, '—');
    assert.equal(el('ear')['aria-disabled'], 'true');
    assert.equal(el('b-mic').disabled, true);
    assert.equal(el('solo-voice').hidden, false);
    assert.equal(el('stage').dataset.mode, 'scale');
    if (i === 1) el('b-reveal').onclick();
    assert.equal(el('b-reveal')['aria-expanded'], String(i >= 1));
  }
  assert.equal(setup({}, 48000, storage).el('listening').hidden, false);
  for (const mode of ['arp', 'scale', 'perm']) {
    await set('mode', mode);
    assert.equal(el('stage').dataset.mode, mode);
    assert.equal(el('listening').hidden, false);
    assert.equal(el('ear').hidden, mode === 'scale');
    assert.equal(el('b-mic').hidden, mode === 'scale');
    assert.equal(el('solo-wrap').hidden, mode !== 'scale');
    assert.equal(el('ear')['aria-disabled'], String(mode === 'scale'));
    assert.equal(el('b-mic').disabled, mode === 'scale');
    assert.equal(el('solo-voice').hidden, mode !== 'scale');
    assert.equal(el('perm-voice').hidden, mode !== 'perm');
    assert.equal(el('b-listen').hidden, false);
  }
});

test('Cada compàs ofereix només agrupacions vàlides i en recorda la tria', () => {
  const { el, set, S, P, storage } = setup(melody);
  assert.match(el('s-beats').innerHTML, />2\/4<.*>5\/4<.*>12\/4</);
  const footer = html.slice(html.indexOf('<footer'), html.indexOf('</footer>'));
  assert.doesNotMatch(footer, />Temps<|>Acompanyament</);
  for (let b = 2; b <= 12; b++) {
    set('beats', b);
    const choices = Array.from(el('s-group').innerHTML.matchAll(/value="([^"]+)"/g), m => m[1]);
    assert.ok(choices.length);
    for (const choice of choices) {
      el('s-group').onchange({ target: { value: choice } });
      const groups = choice.split('+').map(Number);
      assert.equal(groups.reduce((a, n) => a + n), b);
      assert.deepEqual(Array.from(P.line[0].groups), groups);
      assert.equal((el('beats').innerHTML.match(/group/g) || []).length, groups.length - 1);
    }
  }
  set('beats', 5);
  set('group', '4+4');
  assert.equal(S.groupings[5], '2+3');
  const reload = setup(JSON.parse(storage.get('rc2.settings')));
  assert.equal(reload.el('s-group').value, '2+3');
  reload.set('advance', 'complete');
  assert.ok(reload.el('s-group').disabled && reload.el('s-beats').disabled);
});

test('El clic d’entrada, la bateria i el baix comparteixen els accents de cada compàs', async () => {
  for (const [beats, group, strong] of [[5, '3+2', [0, 3]], [5, '2+3', [0, 2]], [7, '2+2+3', [0, 2, 4]],
    [7, '3+2+2', [0, 3, 5]], [9, '3+3+3', [0, 3, 6]], [11, '3+3+3+2', [0, 3, 6, 9]]]) {
    const { ctx, play, tick, sounds, P } = setup({ ...melody, mode: 'arp', beats, groupings: { [beats]: group },
      style: 'reggae', click: 'always', skipCountIn: false });
    const clicks = [], drums = [], A = ctx.AudioEngine;
    const click = A.click, drum = A.scheduleDrums;
    A.click = (...args) => { clicks.push(args); click(...args); };
    A.scheduleDrums = (...args) => { drums.push(args); drum(...args); };
    await play();
    tick(200 + (3 * beats - 1) * 500);
    assert.equal(P.beat, beats - 1);
    assert.equal(clicks.length, 3 * beats);
    assert.equal(drums.length, 2 * beats);
    for (let bar = 0; bar < 3; bar++) {
      const row = clicks.slice(bar * beats, (bar + 1) * beats);
      assert.deepEqual(row.flatMap(([, accent], i) => accent ? [i] : []), strong);
      assert.ok(row[0][2] > row[strong[1]][2]);
      if (bar === 0) continue;
      const percussion = drums.slice((bar - 1) * beats, bar * beats);
      assert.deepEqual(percussion.flatMap((a, i) => a[3] === 0 ? [i] : []), strong);
      for (const i of strong) assert.ok(sounds.some(n => n.type === 'triangle' && n.t === row[i][0]));
    }
  }
});

test('Canviar l’agrupació a mig compàs conserva els accents i la cua fins al següent acord', async () => {
  const { set, P, tick, play } = setup({ ...melody, beats: 5, style: 'swing' });
  await play(); tick(400);
  const next = P.line[1];
  set('group', '2+3');
  assert.deepEqual(Array.from(P.line[0].groups), [3, 2]);
  assert.deepEqual(Array.from(next.groups), [2, 3]);
  tick(2300);
  assert.equal(P.judge.ch, next);
  assert.equal(P.beat, 0);
});

test('L’anticipació només canvia la zona superior i conserva l’ordre dels graus o l’escala', async () => {
  for (const mode of ['arp', 'perm', 'scale']) {
    const { play, tick, el, P, S, ctx } = setup({ ...melody, mode, beats: 5, skipCountIn: false, source: 'prog',
      prog: 'custom', custom: 'Dm7 G7 Cmaj7', hints: 'always', permDegs: [1, 3, 5, 7, 11] });
    const [current, next] = P.line;
    const guide = () => mode === 'scale' ? el('chord-guide').textContent
      : el('chord-guide').children.map(c => c.textContent).join(' ');
    const expected = ch => mode === 'scale' ? ctx.I18N.ca['sc.' + ch.info.scaleId]
      : mode === 'perm' ? ch.perm.map(n => n.deg).join(' ') : ch === current ? '1 3 5 7 11' : '1 3 5 7';
    assert.equal(S.anticipation, '2');
    assert.match(currentSymbol(el), />D</);
    assert.equal(guide(), expected(current));
    await play();
    const start = el('chart').innerHTML;
    tick(2600);
    assert.match(el('chord').innerHTML, />D</);
    assert.equal(el('chart').innerHTML, start);
    tick(1500);
    assert.equal(P.beat, 2);
    assert.match(el('staff').innerHTML, /aria-label="D/);
    tick(100);
    assert.equal(P.beat, 3);
    assert.equal(P.judge.ch, current);
    assert.equal(el('chart').innerHTML, start);
    assert.equal(el('stage').dataset.preview, 'true');
    assert.equal(el('chord-guide').dataset.step, undefined);
    assert.match(el('chord').innerHTML, />G</);
    assert.match(el('staff').innerHTML, /aria-label="G7/);
    assert.equal(guide(), expected(next));
    const upper = [el('chord').innerHTML, guide(), el('staff').innerHTML, el('scale').innerHTML];
    tick(1000);
    assert.equal(P.judge.ch, next);
    assert.match(currentSymbol(el), />G</);
    assert.equal(el('stage').dataset.preview, 'false');
    assert.match(el('chart').innerHTML, />D<.*>G<.*>C</);
    assert.deepEqual([el('chord').innerHTML, guide(), el('staff').innerHTML, el('scale').innerHTML], upper);
  }
});

test('La franja manté l’acord que sona amb qualsevol anticipació, també a Fàcil', async () => {
  const { play, tick, el, set, storage, S } = setup({ ...melody, source: 'prog', prog: 'custom', custom: 'Dm7 G7 Cmaj7' });
  const lead = value => el('s-anticipation').onchange({ target: { value } });
  function check(root) {
    assert.match(el('chord').innerHTML, new RegExp('>' + root + '<'));
    assert.match(currentSymbol(el), />D</);
    assert.match(el('chart').innerHTML, />D<.*>G<.*>C</);
    assert.equal(el('stage').dataset.preview, String(root === 'G'));
  }
  lead('1');
  await play(); tick(1500);
  check('D');
  tick(200);
  check('G');
  lead('off');
  check('D');
  set('advance', 'complete');
  check('D');
  lead('always');
  check('D');
  set('advance', 'tempo');
  tick(200);
  check('G');
  assert.equal(setup(JSON.parse(storage.get('rc2.settings'))).S.anticipation, 'always');
  await el('defaults-practice').onclick();
  assert.equal(S.anticipation, '2');
  check('D');
});

test('Durant l’anticipació els encerts es compten sense cursor i H ajuda el futur acord', async () => {
  const { el, play, tick, onNote, P, ctx } = setup({ ...melody, source: 'prog', prog: 'custom',
    custom: 'Dm7 G7 Cmaj7' });
  const pressH = () => ctx.document.keydown({ key: 'h', target: { closest: () => null } });
  await play(); tick(200);
  const first = P.judge;
  const playStep = i => onNote(60 + first.targets[i].pc, 'midi');
  playStep(0);
  assert.match(el('staff').innerHTML, /nh quiet/);
  tick(1000);
  assert.equal(el('chord-guide').dataset.step, undefined);
  assert.equal(el('hints').hidden, true);
  assert.match(el('staff').innerHTML, /aria-label="G7/);
  assert.doesNotMatch(el('staff').innerHTML, /ellipse/);
  playStep(1);
  assert.equal(first.hit.size, 2);
  assert.doesNotMatch(el('staff').innerHTML, /ellipse/);
  pressH();
  assert.equal(first.hintAt, null);
  assert.match(el('staff').innerHTML, /ellipse/);
  assert.doesNotMatch(el('staff').innerHTML, /nh hit/);
  pressH();
  playStep(2); playStep(3);
  assert.equal(first.hit.size, 4);
  assert.deepEqual(hits(el), []);
  tick(1200);
  assert.equal(P.sess.pass, 1);
  assert.equal(P.judge.hit.size, 0);
  assert.equal(P.judge.hintVisible, false);
  assert.notEqual(P.judge.hintAt, null);
  for (const tone of P.judge.targets) onNote(60 + tone.pc, 'midi');
  tick(2000);
  assert.equal(P.sess.assisted, 1);
});

test('Els graus són numèrics i la correcció, el xifrat i Progrés conserven les alteracions', async () => {
  assert.doesNotMatch(html, /id="score"/);
  for (const mode of ['arp', 'perm']) {
    const { play, el, P, set, onNote, stop, ctx } = setup({ ...fixed, mode, source: 'prog', prog: 'custom',
      custom: 'C7b9 Cm7b5 C7#5', permDegs: [1, 3, 5, 7, 9, 13], permVoice: false });
    await play();
    assert.match(el('chord').innerHTML, /7♭9\(♭13\)/);
    assert.match(currentSymbol(el), /7♭9\(♭13\)/);
    assert.ok(degrees(el).every(d => /^\d+$/.test(d)));
    assert.ok(degrees(el).includes('13'));
    assert.doesNotMatch(el('cardinfo').textContent, /Caixa|%|Nou|Reforç/);
    for (const tone of P.judge.targets) {
      if (tone.deg === 13) {
        onNote(69, 'midi');
        assert.equal(P.judge.hit.has('♭13'), false);
        assert.equal(tone.pc, 8);
      }
      onNote(60 + tone.pc, 'midi');
      assert.ok(P.judge.hit.has(tone.label));
    }
    assert.ok(hits(el).includes('13'));
    stop();
    assert.equal(ctx.SRS.get(mode, '7b9', 0).scores[0], 100);
    set('permDegs', [1, 3, 5, 7, 9]);
    assert.doesNotMatch(el('chord').innerHTML, /♭13/);
    set('custom', 'C7#5');
    set('permDegs', [3, 5, 11]);
    assert.match(el('chord').innerHTML, /7♯5\(♯11\)/);
  }
});

test('La progressió personalitzada accepta els xifrats amb tensions explícites de la pràctica', () => {
  const { ctx, el } = setup({ ...fixed, source: 'prog', prog: 'custom', custom: 'C7♭9(♭13) G7#5(#11)' });
  assert.match(el('chord').innerHTML, /7♭9\(♭13\)/);
  assert.match(el('chart').innerHTML, /7♯5\(♯11\)/);
  assert.equal(ctx.Theory.parseChord('Cmaj7(♭13)'), null);
});

test('Els graus de la capçalera marquen només els encerts, sense desplaçar les altres notes', async () => {
  const { el, play, onNote, set, skip } = setup({ ...fixed, quals: ['m7b5'], permDegs: [1, 3, 5, 7, 9, 11, 13] });
  const guide = el('chord-guide');
  await play();
  const cells = [...guide.children];
  assert.deepEqual(cells.map(c => c.textContent), ['1', '3', '5', '7', '9', '11', '13']);
  assert.equal(guide.style['--cells'], '7');
  assert.equal(guide.dataset.step, undefined);
  onNote(67, 'midi');
  assert.ok(cells.every(c => !c.className));
  onNote(66, 'midi');
  onNote(63, 'midi');
  assert.deepEqual(cells.filter(c => c.className === 'hit').map(c => c.textContent), ['3', '5']);
  assert.ok(cells.every((cell, i) => cell === guide.children[i]));
  skip();
  assert.ok(guide.children.every(c => !c.className));
  set('mode', 'scale');
  assert.equal(guide.children.length, 0);
  assert.ok(guide.textContent);
});

test('El cursor segueix la guia amb swing, canvis de tempo i marimba silenciada', async () => {
  const { el, play, tick, P, onNote } = setup({ ...melody, style: 'swing', anticipation: 'off' });
  const guide = el('chord-guide');
  function check(step) {
    assert.equal(guide.dataset.step, step);
    if (step !== undefined) {
      assert.equal(guide.style['--step'], step);
      assert.ok(+guide.style['--cursor'] >= 0 && +guide.style['--cursor'] < 1);
    }
  }
  await play(); tick(200);
  check('0');
  const start = +guide.style['--cursor'];
  tick(180);
  check('0');
  assert.ok(+guide.style['--cursor'] > start);
  const [a, b] = P.judge.targets;
  onNote(60 + b.pc, 'midi');
  assert.ok(guide.children.every(c => !c.className));
  onNote(60 + a.pc, 'midi');
  assert.equal(guide.children[0].className, 'hit');
  el('bpm-slider').oninput({ target: { value: '60' } });
  tick(250);
  check('1');
  el('perm-enabled').change({ target: { checked: false } });
  check(undefined);
  assert.equal(guide.children[0].className, 'hit');
});

test('L’anticipació separa els encerts i el cursor fins i tot si es repeteix el xifrat', async () => {
  const { el, play, tick, P, onNote, set } = setup({ ...melody, permDegs: [1, 3, 5, 7, 9, 11, 13] });
  const guide = el('chord-guide');
  await play(); tick(200);
  const first = P.judge;
  onNote(60 + first.targets[0].pc, 'midi');
  assert.equal(guide.children[0].className, 'hit');
  tick(1000);
  assert.equal(P.judge, first);
  assert.equal(el('stage').dataset.preview, 'true');
  assert.ok(first.events[4].start <= 1.2 && first.events[4].end > 1.2);
  assert.equal(guide.dataset.step, undefined);
  onNote(60 + first.targets[1].pc, 'midi');
  assert.ok(guide.children.every(c => !c.className));
  set('anticipation', 'off');
  assert.equal(guide.dataset.step, '4');
  assert.equal(guide.children.filter(c => c.className === 'hit').length, 2);
  set('anticipation', '2');
  assert.equal(guide.dataset.step, undefined);
  tick(1000);
  assert.notEqual(P.judge, first);
  assert.ok(guide.children.every(c => !c.className));
  assert.equal(guide.dataset.step, '0');
  el('b-play').onclick();
  assert.equal(guide.dataset.step, undefined);
});

// Programem un sol acord amb prou antelació per inspeccionar la planificació sense generar àudio.
function planChord(audio, info, root, state) {
  audio.start(120, () => {}, 1);
  audio.scheduleChord(state, info, root, null, 1, 1, 0.5, [1]);
  audio.stop();
  return state;
}

test('El piano conserva les tensions, el registre i la conducció de veus en els 144 acords i les seves transicions', async () => {
  const { ctx } = setup(fixed);
  const { AudioEngine: audio, Theory: theory } = ctx;
  await audio.ensure();

  // Intervals aprovats per al piano. El baix completa l’acord amb la fonamental.
  const intervals = {
    maj7: [2, 4, 7, 11], '7': [2, 4, 9, 10], '7b9': [1, 4, 7, 10], m7: [2, 3, 7, 10],
    m7b5: [2, 3, 6, 10], m7b5b9: [1, 3, 6, 10], '7#5': [2, 4, 8, 10], '7#5b9': [1, 4, 8, 10],
    mMaj7: [2, 3, 7, 11], '6': [2, 4, 7, 9], m6: [2, 3, 7, 9], '7sus4': [2, 5, 7, 10]
  };
  assert.deepEqual(Object.keys(intervals).sort(), Array.from(theory.QUALITY_ORDER).sort());
  const keyboard = Array.from({ length: 24 }, (_, i) => 48 + i);
  const cases = Object.entries(intervals).flatMap(([q, semis]) =>
    Array.from({ length: 12 }, (_, root) => {
      // Quatre tecles consecutives de les vuit que queden en filtrar dues octaves.
      const keys = keyboard.filter(m => semis.includes((m - root) % 12));
      const shapes = [0, 1, 2, 3].map(i => keys.slice(i, i + 4));
      return { info: theory.chordInfo(root, q), root, shapes };
    })
  );
  function expected(shapes, previous) {
    // Cost en dècimes per comparar també els empats sense arrodoniments.
    const costs = shapes.map(notes => {
      const travel = previous ? notes.reduce((sum, m, i) => sum + Math.abs(m - previous[i]), 0) : 0;
      return 10 * travel + 3 * Math.abs(notes[0] + notes[3] - 120);
    });
    return shapes[costs.indexOf(Math.min(...costs))];
  }
  const starts = [null, ...cases.map(c => expected(c.shapes, null))];
  for (const { info, root, shapes } of cases) for (const previous of starts) {
    const state = planChord(audio, info, root, { style: 'simple', voicing: previous });
    assert.deepEqual(Array.from(state.voicing), expected(shapes, previous),
      `Fonamental ${root}, acord ${info.q}, veus anteriors ${previous}`);
  }
});

test('El baix tria l’octava més propera en tots dos registres i la més greu en cas d’empat', async () => {
  const { ctx } = setup(fixed);
  const { AudioEngine: audio, Theory: theory } = ctx;
  await audio.ensure();
  for (const [style, low, high] of [['swing', 28, 50], ['simple', 31, 45]]) {
    for (let root = 0; root < 12; root++) {
      const info = theory.chordInfo(root, 'maj7');
      const options = Array.from({ length: high - low + 1 }, (_, i) => low + i).filter(m => m % 12 === root);
      for (let reference = 0; reference < 128; reference++) {
        const distances = options.map(m => Math.abs(m - reference));
        const expected = options[distances.indexOf(Math.min(...distances))];
        const state = planChord(audio, info, root, { style, bassPrev: reference });
        assert.equal(state.bassPrev, expected, `${style}, fonamental ${root}, referència ${reference}`);
      }
    }
  }
});

test('Les arrencades simultànies comparteixen el mesclador i la bateria, fins i tot si falla un so', async () => {
  const { ctx, sounds } = setup(fixed);
  const audio = ctx.AudioEngine;
  let renders = 0, mixers = 0;
  ctx.OfflineAudioContext.prototype.startRendering = async () => {
    if (++renders === 1) throw new Error('No s’ha pogut sintetitzar el plat');
    return {};
  };
  const compressor = ctx.AudioContext.prototype.createDynamicsCompressor;
  ctx.AudioContext.prototype.createDynamicsCompressor = function () {
    mixers++;
    return compressor.call(this);
  };
  const [first, second] = await Promise.all([audio.ensure(), audio.ensure()]);
  assert.equal(first, second);
  assert.equal(mixers, 1);
  assert.equal(renders, 9);
  audio.click(0, true);
  assert.equal(sounds.length, 1);
  assert.equal(await audio.ensure(), first);
  assert.equal(renders, 9);
});

test('Silenciar la guia, tornar a escoltar l’acord i fer pausa desconnecten només les entrades anteriors', async () => {
  const { ctx, tick } = setup(fixed);
  const audio = ctx.AudioEngine;
  const fades = [], disconnected = [];
  const gain = ctx.AudioContext.prototype.createGain;
  ctx.AudioContext.prototype.createGain = function () {
    const node = gain.call(this);
    node.gain.setTargetAtTime = (value, time, release) => {
      if (value === 0) fades.push({ node, time, release });
    };
    node.disconnect = () => disconnected.push(node);
    return node;
  };
  await audio.ensure();
  const info = ctx.Theory.chordInfo(0, 'maj7');
  await audio.preview(info, 0);
  audio.cutPermutation();
  await audio.preview(info, 0);
  assert.equal(fades.length, 2);
  assert.ok(fades.every(x => x.release === 0.005 && x.time === 0));
  tick(59);
  assert.equal(disconnected.length, 0);
  tick(1);
  assert.deepEqual(disconnected, fades.map(x => x.node));

  audio.cut(0.15);
  assert.equal(audio.previewUntil, 0);
  assert.equal(fades.length, 10);
  assert.ok(fades.slice(2).every(x => x.release === 0.03 && x.time === 0.15));
  assert.equal(new Set(fades.map(x => x.node)).size, 10);
  tick(600);
  assert.deepEqual(disconnected, fades.map(x => x.node));
});

test('El projecte identifica la GPLv3 i els crèdits enllacen el codi font en els tres idiomes', () => {
  const license = read('LICENSE');
  assert.match(license, /^\s*GNU GENERAL PUBLIC LICENSE\s+Version 3, 29 June 2007/);
  assert.ok(license.includes('END OF TERMS AND CONDITIONS'));
  for (const file of ['README.md', 'THIRD_PARTY_NOTICES.md']) {
    assert.ok(read(file).includes('GPL-3.0-only'), file);
  }
  assert.ok(html.includes('href="https://github.com/eric98/randomchord-2"'));
  assert.ok(html.includes('download="RandomChord-GPLv3.txt"'));
  const credits = html.split('<div class="credit">')[1].split('</main>')[0];
  assert.match(credits, /<h2>RandomChord<\/h2>/);
  const headings = [...credits.matchAll(/<h2 data-i18n="([^"]+)">/g)].map(m => m[1]);
  assert.deepEqual(headings, ['s.externalData', 's.sounds', 's.codeLicenses']);
  for (const dict of Object.values(setup().ctx.I18N)) {
    for (const key of headings) assert.ok(dict[key], key);
    assert.match(dict['s.gpl'], /GPLv3/);
    assert.match(dict['s.terms'], /GPLv3/);
    assert.ok(dict['s.source']);
  }
});

test('Els crèdits ofereixen els tres avisos locals i les tipografies conserven l’OFL', () => {
  for (const file of ['LICENSE', 'THIRD_PARTY_NOTICES.md', 'assets/OFL.txt']) {
    assert.ok(html.includes(`href="${file}" download`), file);
    assert.ok(read('README.md').includes(`(${file})`), file);
  }
  assert.match(read('assets/OFL.txt'), /SIL OPEN FONT LICENSE Version 1\.1/i);
  const notices = read('THIRD_PARTY_NOTICES.md');
  for (const name of fs.readdirSync(path.join(__dirname, '..', 'assets'))) {
    assert.ok(notices.includes(`assets/${name}`), name);
  }
  for (const dir of ['backing', 'solo']) {
    for (const name of fs.readdirSync(path.join(__dirname, '..', 'assets', dir))) {
      if (name.endsWith('.sf2')) assert.ok(notices.includes(`assets/${dir}/${name}`), name);
    }
  }
  for (const doc of [html, notices]) {
    assert.match(doc, /github\.com\/sfzinstruments\/jlearman\.jRhodes3d/);
    assert.match(doc, /Jeffrey Learman/);
    assert.match(doc, /creativecommons\.org\/licenses\/by\/4\.0\//);
  }
  assert.ok(notices.includes('randomchord.png'));
});

test('El coixí i el baix de Fàcil duren fins al canvi d’acord, la pausa o l’aturada', async () => {
  const { play, tick, P, sounds, el, skip, stop } = setup({ ...fixed, source: 'prog' });
  await play();
  const first = sounds.slice();
  assert.equal(first.length, 10);
  tick(65000);
  assert.equal(P.judge.ch.pc, 2);
  assert.ok(first.every(n => n.end == null));
  skip();
  assert.ok(first.every(n => n.end >= 65 && n.end < 66));
  assert.equal(P.judge.ch.pc, 7);
  const second = sounds.slice(first.length);
  assert.equal(second.length, 10);
  assert.ok(second.every(n => n.end == null));
  el('b-play').onclick();
  assert.ok(second.every(n => n.end < 66));
  tick(1000);
  await play();
  assert.equal(sounds.filter(n => n.end == null).length, 10);
  stop();
  assert.ok(sounds.every(n => Number.isFinite(n.end)));
});

test('El blues conserva els quinze acords en dotze compassos i modula en començar el tretzè', async () => {
  const { play, P, tick, ctx, el } = setup({ ...melody, mode: 'scale', source: 'prog', prog: 'blues', keyMode: 'cycle', beats: 4 });
  const starts = [];
  const schedule = ctx.AudioEngine.scheduleChord;
  ctx.AudioEngine.scheduleChord = (...args) => {
    const [, info, root,, beats, time] = args;
    starts.push([root, info.q, beats, Math.round((time - 0.15) * 2)]);
    schedule(...args);
  };
  await play();
  assert.equal(P.sequence.length, 15);
  assert.equal(P.line[0].position.bars.length, 12);
  assert.deepEqual(chartRoots(el), ['C', 'F', 'C', 'GC']);
  tick(23200);
  assert.deepEqual(chartRoots(el), ['D', 'G', 'CA', 'DG']);
  assert.equal(P.judge.ch.position.index, 11);
  assert.equal(P.judge.ch.position.slot, 1);
  tick(1000);
  assert.equal(P.judge.ch.position.index, 0);
  assert.equal(P.judge.ch.key, 5);
  assert.deepEqual(starts, [
    [0,'7',4,0], [5,'7',4,4], [0,'7',4,8], [7,'m7',2,12], [0,'7',2,14],
    [5,'7',4,16], [5,'7',4,20], [0,'7',4,24], [9,'7',4,28],
    [2,'m7',4,32], [7,'7',4,36], [0,'7',2,40], [9,'7',2,42], [2,'m7',2,44], [7,'7',2,46],
    [5,'7',4,48]
  ]);
});

test('Canviar la progressió en pausa fa coincidir el primer acord de la franja, la guia i el so', async () => {
  for (const mode of ['arp', 'perm', 'scale']) for (const advance of ['tempo', 'complete']) {
    if (mode === 'scale' && advance === 'complete') continue;
    const { P, el, tick, play, ctx, set } = setup({ ...melody, source: 'prog', style: 'simple', mode, advance });
    const audio = ctx.AudioEngine;
    const attacks = [];
    for (const [fn, pos] of [['drone', 1], ['scheduleChord', 2], ['schedulePermutation', 0]]) {
      const original = audio[fn];
      audio[fn] = (...args) => { attacks.push(args[pos]); return original(...args); };
    }
    await play(); tick(400);
    el('b-play').onclick();
    attacks.length = 0;
    el('f-prog').onchange({ target: { value: 'blues' } });
    assert.equal(P.judge.ch.pc, 0);
    set('keyMode', 'random');
    set('progKeys', [5]);
    assert.equal(P.judge.ch.pc, 5);
    set('keyMode', 'cycle');
    set('prog', 'custom');
    set('custom', 'A7 Dm7 | G7');
    assert.equal(P.judge.ch.pc, 9);
    assert.equal(P.line[1].pc, 2);
    assert.ok(!P.playing && !P.paused);
    assert.deepEqual(attacks, []);
    await play(); tick(300);
    assert.deepEqual(attacks, mode === 'perm' ? [9, 9] : [9]);
    assert.match(currentSymbol(el), />A</);
    assert.equal(P.sess.fail, 0);
  }
});

test('Tipus, tonalitat, repetició i solista aturen la roda, també durant el compte d’entrada', async () => {
  for (const [id, value, root] of [['f-prog', 'blues', 0], ['f-keys', '0', 7], ['f-keymode', 'random', 2], ['f-solo', 'guitar', 2], ['f-articulation', 'baker', 2]]) {
    for (const skipCountIn of [true, false]) {
      const { play, P, ctx, el, tick, stop } = setup({ ...melody, skipCountIn, source: 'prog', mode: 'scale', solo: 'sax',
        keyMode: id === 'f-keys' ? 'random' : 'cycle', progKeys: [0, 5] });
      ctx.fetch = async url => soloBank(url);
      await play(); tick(1700);
      if (id === 'f-keys') {
        el(id).onclick({ target: { closest: () => ({ dataset: { r: value } }) } });
      } else {
        const change = v => el(id).onchange({ target: { value: v } });
        change(el(id).value);
        assert.ok(P.playing);
        change(value);
      }
      assert.deepEqual([P.playing, P.paused, ctx.AudioEngine.running(), P.turn, P.countIn], [false, false, false, null, 0]);
      const first = P.judge.ch;
      assert.equal(first.pc, root);
      assert.equal(first.position.index, 0);
      tick(3000);
      assert.equal(P.judge.ch, first);
      await play(); tick(skipCountIn ? 300 : 2300);
      assert.equal(P.judge.ch, first);
      assert.ok(P.playing);
      if (id === 'f-solo') assert.equal(P.turn.instrument, value);
      if (id === 'f-articulation') {
        assert.equal(P.turn.profile, value);
        assert.equal(P.turn.instrument, 'sample-trumpet');
      }
      stop();
    }
  }
});

test('El canvi de tonalitat anul·la l’arrencada pendent d’àudio', async () => {
  const { ctx, set, P, play, tick } = setup({ ...melody, source: 'prog', keyMode: 'random' });
  let ready;
  ctx.AudioEngine.ensure = () => new Promise(resolve => { ready = resolve; });
  const pending = play();
  set('progKeys', [5]);
  ready(); await pending; tick(2000);
  assert.ok(!P.playing && !ctx.AudioEngine.running());
  assert.equal(P.judge.ch.pc, 7);
});

test('Play aplica la progressió personalitzada encara que no hagin passat els 450 ms d’edició', async () => {
  const { play, P, el, tick } = setup({ ...melody, source: 'prog', prog: 'custom' });
  await play(); tick(250);
  el('b-play').onclick();
  el('f-custom').value = 'E7 | Am7';
  el('f-custom').oninput();
  assert.ok(!P.playing && !P.paused);
  await play(); tick(550);
  assert.equal(P.judge.ch.pc, 4);
  assert.equal(P.line[1].pc, 9);
});

test('Si el navegador deixa l’àudio suspès, avisa i permet tornar a prémer Play', async () => {
  const { play, ctx, el, P, tick } = setup(fixed);
  const Original = ctx.AudioContext;
  ctx.AudioContext = class extends Original {
    state = 'suspended';
    resume() { return new Promise(() => {}); }
  };
  const failed = play();
  tick(5100);
  await failed;
  assert.equal(P.playing, false);
  assert.equal(el('toast').textContent, ctx.I18N.ca['audio.failed']);
  ctx.AudioEngine.ctx().resume = async function () { this.state = 'running'; };
  await play();
  assert.equal(P.playing, true);
});

test('Si el micròfon només envia zeros, reintenta una vegada amb la mateixa pista sense canviar les preferències', async () => {
  const { ctx, el, tick, S, P } = setup({ ...fixed, dev: 'entrada' });
  let opens = 0, retries = 0, stops = 0;
  const track = {
    stop() { stops++; },
    async applyConstraints(audio) {
      retries++;
      assert.equal(audio.echoCancellation, true);
      assert.equal(audio.deviceId.ideal, 'entrada');
      ctx.frequency = 440;
    }
  };
  ctx.navigator.mediaDevices.getUserMedia = async ({ audio }) => {
    opens++;
    assert.equal(audio.channelCount, 1);
    assert.equal(audio.echoCancellation, false);
    return { getAudioTracks: () => [track], getTracks: () => [track] };
  };
  await el('b-mic').onclick();
  tick(1999);
  assert.equal(retries, 0);
  tick(30);
  await Promise.resolve();
  tick(250);
  assert.equal(P.pitch.midi, 69);
  assert.equal(ctx.Pitch.fallback, true);
  assert.equal(el('mic-signal').textContent, ctx.I18N.ca['mic.fallback']);
  assert.equal(S.aec, false);
  assert.equal(ctx.Pitch.aec, false);
  ctx.frequency = 0;
  tick(5500);
  assert.equal(ctx.Pitch.noSignal, false);
  assert.deepEqual([opens, retries], [1, 1]);
  await el('b-mic').onclick();
  assert.equal(stops, 1);
  assert.equal(el('mic-signal').hidden, true);
});

test('Escolta indica si el nivell és baix, si falta una altura clara o si es detecta la nota', async () => {
  const { ctx, el, tick, set } = setup(fixed);
  ctx.location.hash = '#configuracio'; ctx.hashchange();
  const reading = el('mic-reading');
  const meter = el('mic-level');
  assert.equal(meter.value, 0);
  assert.equal(reading.hidden, true);
  ctx.frequency = 220; ctx.amplitude = 0.0001;
  await el('b-mic').onclick();
  tick(350);
  assert.equal(reading.hidden, false);
  assert.match(reading.textContent, /dBFS · Senyal per sota del llindar/);
  ctx.amplitude = 0.04; ctx.frequency = 20;
  tick(350);
  assert.match(reading.textContent, /Senyal sense una nota clara/);
  ctx.frequency = 220;
  tick(350);
  assert.match(reading.textContent, /Nota detectada · 220 Hz/);
  assert.ok(meter.value > 0 && meter.value < 20);
  const quiet = meter.value;
  ctx.amplitude = 0.4;
  tick(350);
  assert.ok(meter.value > quiet && meter.value < 20);
  set('lang', 'en');
  assert.match(reading.textContent, /Detected note/);
  ctx.location.hash = '#practicar'; ctx.hashchange();
  tick(50);
  assert.equal(el('heard').textContent, 'A');
  await el('b-mic').onclick();
  assert.equal(reading.hidden, true);
});

async function noisyInput(ctx) {
  const audio = await ctx.AudioEngine.ensure();
  const normal = audio.createAnalyser();
  let seed = 123;
  audio.createAnalyser = () => ({
    connect() {}, disconnect() {},
    getFloatTimeDomainData(buf) {
      if (ctx.frequency) return normal.getFloatTimeDomainData(buf);
      for (let i = 0; i < buf.length; i++) {
        seed = (1664525 * seed + 1013904223) >>> 0;
        buf[i] = seed / 2 ** 31 - 1;
      }
    }
  });
}

test('Si la reducció de soroll recupera la nota, el faristol la mostra sense reobrir el micròfon', async () => {
  const { ctx, el, tick, S } = setup({ ...fixed, dev: 'integrat' });
  await noisyInput(ctx);
  let opens = 0;
  const attempts = [];
  const track = { stop() {}, async applyConstraints(opts) {
    attempts.push(opts);
    if (opts.noiseSuppression) ctx.frequency = 440;
  } };
  ctx.navigator.mediaDevices.getUserMedia = async () => {
    opens++;
    return { getAudioTracks: () => [track], getTracks: () => [track] };
  };
  await el('b-mic').onclick();
  tick(1800);
  await new Promise(setImmediate);
  tick(2000);
  assert.equal(opens, 1);
  assert.equal(attempts.length, 1);
  assert.equal(attempts[0].deviceId.ideal, 'integrat');
  assert.equal(S.aec, false);
  assert.ok(ctx.Pitch.usable());
  assert.equal(el('b-calib').disabled, false);
  assert.equal(el('heard').textContent, 'A');
  assert.equal(el('mic-signal').textContent, ctx.I18N.ca['mic.denoise']);
});

test('Amb soroll fort sense altura s’atura l’avaluació del micròfon i el MIDI continua funcionant', async () => {
  const { ctx, el, tick, play, P } = setup({ ...melody, beats: 2, mode: 'arp' });
  await noisyInput(ctx);
  await el('b-mic').onclick();
  tick(1800);
  assert.ok(ctx.Pitch.noisy);
  assert.equal(el('heard').textContent, '—');
  assert.equal(el('b-calib').disabled, true);
  assert.equal(el('mic-signal').textContent, ctx.I18N.ca['mic.noisy']);
  await play(); tick(2400);
  assert.equal(P.sess.n, 0);
  const keyboard = { name: 'Piano MIDI' };
  await connectMidi(ctx, el, keyboard);
  for (const note of P.judge.targets) keyboard.onmidimessage({ data: [0x90, 60 + note.pc, 110] });
  tick(40);
  assert.notEqual(el('heard').textContent, '—');
  tick(960);
  assert.equal(P.sess.pass, 1);
  assert.equal(P.sess.fail, 0);
});

test('El soroll de fons per sota del llindar és un senyal vàlid i no activa la recuperació', async () => {
  const { ctx, el, tick } = setup(fixed);
  let retries = 0;
  const track = { stop() {}, async applyConstraints() { retries++; } };
  ctx.navigator.mediaDevices.getUserMedia = async () => ({ getAudioTracks: () => [track], getTracks: () => [track] });
  ctx.frequency = 220; ctx.amplitude = 0.00001;
  await el('b-mic').onclick();
  tick(6100);
  assert.ok(ctx.Pitch.level > 0 && ctx.Pitch.level < ctx.Pitch.gate());
  assert.equal(retries, 0);
  assert.equal(el('mic-signal').hidden, true);
});

test('L’avís de silenci digital desapareix en arribar el primer senyal i no es reactiva una pista silenciada', async () => {
  const { ctx, el, tick } = setup();
  let retries = 0;
  const track = { muted: true, stop() {}, async applyConstraints() { retries++; } };
  ctx.navigator.mediaDevices.getUserMedia = async () => ({ getAudioTracks: () => [track], getTracks: () => [track] });
  openInputs(el);
  await el('w-mic').onclick();
  tick(5100);
  assert.equal(retries, 0);
  assert.equal(ctx.Pitch.noSignal, true);
  assert.equal(el('w-error').hidden, false);
  assert.equal(el('w-error').textContent, ctx.I18N.ca['mic.noSignal']);
  assert.equal(el('mic-signal').textContent, ctx.I18N.ca['mic.noSignal']);
  track.muted = false; track.onunmute();
  ctx.frequency = 440; tick(120);
  assert.equal(ctx.Pitch.noSignal, false);
  assert.equal(el('w-error').hidden, true);
  assert.equal(el('mic-signal').hidden, true);
});

test('El micròfon queda connectat a una sortida de guany zero i es desconnecta en aturar-lo', async () => {
  const { ctx, el } = setup(fixed);
  const audio = await ctx.AudioEngine.ensure();
  audio.destination = {};
  const ends = [];
  audio.createMediaStreamSource = () => ({ connect() {}, disconnect() { ends.push('entrada'); } });
  let sink, output;
  audio.createGain = () => ({ gain: { value: 1 }, connect(dest) { output = dest; }, disconnect() { ends.push('sortida'); } });
  audio.createAnalyser = () => ({ connect(node) { sink = node; }, disconnect() { ends.push('analitzador'); } });
  await el('b-mic').onclick();
  assert.equal(output, audio.destination);
  assert.equal(sink.gain.value, 0);
  await el('b-mic').onclick();
  assert.deepEqual(ends, ['entrada', 'analitzador', 'sortida']);
});

test('Sense diàlegs natius ni els mètodes recents, s’inicien la guia, el faristol i l’acompanyament', async () => {
  const { ctx, el, S, play, tick } = setup({ ...melody, v: 8, welcomed: false, style: 'swing', hints: 'always',
    source: 'prog', prog: 'blues' }, 48000, undefined, true);
  const welcome = el('dlg-welcome');
  assert.ok(!welcome.open);
  openInputs(el);
  welcome.submit({ preventDefault() {}, submitter: { value: '' } });
  assert.ok(!welcome.open);
  assert.equal(S.welcomed, true);
  el('b-session').onclick();
  assert.ok(el('panel').open);
  el('b-close-panel').onclick();
  assert.ok(!el('panel').open);
  assert.equal(ctx.Theory.parseChord('B♭7').pc, 10);
  assert.equal(el('chord-guide').children.length, 4);
  assert.match(el('staff').innerHTML, /<svg/);
  await play(); tick(2400);
  assert.match(currentSymbol(el), />F</);
});

test('Progressions amaga els tres controls i conserva les preferències en sortir-ne', () => {
  for (const mode of ['arp', 'perm', 'scale']) {
    const { el, set, S } = setup({ ...fixed, mode, source: 'fourths' });
    const advance = S.advance;
    const visibility = hidden => {
      assert.equal(el('qual-wrap').hidden, hidden);
      assert.equal(el('roots-wrap').hidden, hidden || S.source === 'fourths');
      assert.equal(el('advance-wrap').hidden, hidden || mode === 'scale');
      assert.equal(el('prog-wrap').hidden, !hidden);
      assert.equal(el('degs-wrap').hidden, mode === 'scale');
      assert.equal(S.advance, advance);
    };
    visibility(false);
    set('source', 'prog'); visibility(true);
    set('prog', 'custom'); visibility(true);
    set('source', 'random'); visibility(false);
    assert.deepEqual(Array.from(S.roots), [0]);
    assert.deepEqual(Array.from(S.quals), ['maj7']);
  }
});

test('L’exemple personalitzat ocupa dues línies de quatre compassos i només substitueix els exemples antics', () => {
  const old = sharedBars.custom + ' | Bbm7 Eb7 | Abmaj7 | Dm7b5 G7 | Cmaj7';
  const example = 'Em7 A7 |  Dmaj7 |  Dm7  G7 | Cmaj7 |\nCm7 F7 | B♭maj7 | Em7b5 A7 | Dmaj7';
  const { el, S, P, skip, storage, set } = setup({ ...sharedBars, v: 8 });
  assert.equal(setup().S.custom, example);
  assert.equal(setup({ v: 10, custom: old }).S.custom, example);
  assert.equal(setup({ v: 10, custom: old + ' | Am7' }).S.custom, old + ' | Am7');
  assert.equal(el('f-custom').value, example);
  assert.equal(S.custom, example);
  assert.equal(P.sequence.length, 12);
  assert.deepEqual(Array.from(P.sequence, p => p.item.pc), [4,9,2,2,7,0,0,5,10,4,9,2]);
  assert.deepEqual(Array.from(P.sequence, p => p.item.q), ['m7','7','maj7','m7','7','maj7','m7','7','maj7','m7b5','7','maj7']);
  for (let i = 0; i < 12; i++) {
    assert.equal(P.judge.ch.position.index, 2 * Math.floor(i / 3) + Number(i % 3 === 2));
    assert.equal(P.judge.ch.beats, i % 3 === 2 ? 4 : 2);
    assert.deepEqual(chartRoots(el), i < 6 ? ['EA','D','DG','C'] : ['CF','B','EA','D']);
    skip();
  }
  assert.equal(P.judge.ch.position.index, 0);
  set('custom', old);
  assert.equal(setup({}, 48000, storage).S.custom, old);
  set('custom', sharedBars.custom);
  assert.equal(setup({}, 48000, storage).S.custom, sharedBars.custom);
  assert.equal(setup({ ...sharedBars, v: 8, custom: 'E7 | Am7' }).S.custom, 'E7 | Am7');
});

test('La descripció de la roda compta els acords identificats sense sumar-hi els signes de repetició', () => {
  const { ctx, el, set, tick } = setup({ ...sharedBars, custom: 'Dm7 G7 | Cmaj7 | %' });
  assert.equal(ctx.I18N.ca['p.customhelp'], "Escriu | per separar compassos i % per repetir l'últim acord. Sense |, cada acord ocupa un compàs.");
  assert.equal(el('custom-status').textContent, '3 acords identificats.');
  for (const [lang, one, many] of [
    ['ca', '1 acord identificat.', '2 acords identificats.'],
    ['es', '1 acorde identificado.', '2 acordes identificados.'],
    ['en', '1 chord identified.', '2 chords identified.']
  ]) {
    set('lang', lang);
    el('f-custom').value = 'Cmaj7 | %';
    el('f-custom').oninput();
    tick(500);
    assert.equal(el('custom-status').textContent, one);
    set('custom', 'D7 G7');
    assert.equal(el('custom-status').textContent, many);
  }
  el('f-custom').value = '';
  el('f-custom').onchange();
  assert.equal(el('custom-status').textContent, '0 chords identified.');
});

test('La roda personalitzada parteix dels acords escrits i pot recórrer les dotze tonalitats per quartes', () => {
  const custom = 'Em7 A7 | Dmaj7 | Dm7 G7 | Cmaj7 | %';
  const { el, set, P, S, skip } = setup({ ...sharedBars, custom, progKeys: [2], keyMode: 'random' });
  assert.ok(!el('key-wrap').hidden);
  assert.ok(!el('f-keymode').disabled);
  assert.equal(el('f-keymode').value, 'random');
  for (let i = 0; i < 2; i++) {
    assert.equal(P.judge.ch.pc, 4);
    for (let n = 0; n < 6; n++) skip();
  }
  el('f-keymode').onchange({ target: { value: 'cycle' } });
  for (let round = 0; round <= 12; round++) {
    for (const pc of [4, 9, 2, 2, 7, 0]) {
      const ch = P.judge.ch;
      assert.equal(ch.pc, (pc + 5 * round) % 12);
      assert.ok(currentSymbol(el).includes('>' + ch.info.rootName + '<'));
      if (pc === 0) assert.equal(ch.beats, 8);
      skip();
    }
  }
  assert.equal(S.custom, custom);
  assert.equal(el('f-custom').value, custom);
  set('prog', 'ii-V-I');
  assert.ok(el('key-wrap').hidden);
  assert.equal(P.judge.ch.key, 0);
  set('keyMode', 'random');
  assert.equal(P.judge.ch.key, 2);
});

test('La roda personalitzada conserva el sorteig de la volta següent en triar el punt d’entrada', async () => {
  const { ctx, el, set, P, play, tick } = setup({ ...sharedBars, custom: 'Dm7 G7 | Cmaj7 | %', instr: 'Bb',
    keyMode: 'cycle', notation: 'letters', anticipation: '1' });
  vm.runInContext('Math.random = () => 0.25', ctx);
  set('keyMode', 'random');
  vm.runInContext('Math.random = () => 0.75', ctx);
  chooseChart(el, 2);
  assert.deepEqual(chartSymbols(el), ['Em7 A7', 'Dmaj7', '𝄎', '']);
  const sound = [];
  ctx.AudioEngine.scheduleChord = (_st, info, pc) => sound.push(pc);
  await play(); tick(1750);
  assert.ok(el('chord')['aria-label'].endsWith('Gm7'));
  tick(500);
  assert.deepEqual(sound, [0, 5]);
  assert.equal(P.judge.ch.pc, 5);
  assert.deepEqual(chartSymbols(el), ['Gm7 C7', 'Fmaj7', '𝄎', '']);
  assert.equal(el('f-custom').value, 'Em7 A7 | Dmaj7 | %');
});

test('El signe % allarga l’últim acord vàlid amb les tensions i no copia tot el compàs', () => {
  const { ctx, el } = setup(sharedBars);
  const parse = ctx.Theory.parseProgression;
  const r = parse('{ Dm7 G7♭9(♭13) | % | % Cmaj9 | % % }');
  assert.deepEqual(Array.from(r.bars, b => b.length), [2, 1, 2, 2]);
  assert.deepEqual(Array.from(r.chords, c => c.pc), [2, 7, 7, 7, 0, 0, 0]);
  assert.equal(r.bad.length, 0);
  for (const chord of r.chords.slice(2, 4)) {
    assert.equal(chord.q, '7b9');
    assert.equal(chord.extension, '♭13');
    assert.equal(chord.repeat, true);
  }
  assert.equal(r.chords[6].ninth, true);
  assert.notEqual(r.chords[5], r.chords[6]);
  assert.deepEqual(Array.from(parse('C9 % %').bars, b => b.length), [1, 1, 1]);
  assert.deepEqual(Array.from(parse('% | G7').bad), ['%']);
  assert.equal(parse('%').chords.length, 0);
  el('f-custom').value = '%';
  el('f-custom').onchange();
  assert.equal(el('custom-status').textContent, ctx.I18N.ca['p.noPrevious']);
});

test('La franja mostra 𝄎 tant si s’ha escrit el signe musical com la drecera %', () => {
  const custom = 'Dm7 G7 | 𝄎 | % Cmaj7 | 𝄎 %';
  const { ctx, el, set } = setup({ ...sharedBars, custom, notation: 'letters' });
  const parse = ctx.Theory.parseProgression;
  assert.deepEqual(parse(custom), parse(custom.replaceAll('𝄎', '%')));
  assert.deepEqual(chartSymbols(el), ['Dm7 G7', '𝄎', '𝄎 Cmaj7', '𝄎 𝄎']);
  assert.match(chartCells(el)[1], /role="img" aria-label="Es manté G7" title="G7">𝄎</);
  set('instr', 'Bb');
  assert.equal(el('f-custom').value, 'Em7 A7 | 𝄎 | % Dmaj7 | 𝄎 %');
  assert.match(chartCells(el)[1], /aria-label="Comença aquí · Es manté A7"/);
  assert.deepEqual(Array.from(parse('𝄎 | G7').bad), ['𝄎']);
  el('f-custom').value = '𝄎';
  el('f-custom').onchange();
  assert.equal(el('custom-status').textContent, ctx.I18N.ca['p.noPrevious']);
});

test('El signe % allarga l’acord sense repetir l’atac, la guia ni l’avaluació', async () => {
  const { ctx, el, P, play, tick } = setup({ ...sharedBars, custom: 'Dm7 G7 | % | Cmaj7', anticipation: '1', style: 'simple' });
  await connectMidi(ctx, el);
  const roots = [], guide = [];
  for (const [fn, pos, output] of [['scheduleChord', 2, roots], ['schedulePermutation', 0, guide]]) {
    const original = ctx.AudioEngine[fn];
    ctx.AudioEngine[fn] = (...args) => { output.push(args[pos]); return original(...args); };
  }
  await play(); tick(1820);
  const prev = P.judge;
  assert.equal(prev.ch.pc, 7);
  assert.equal(prev.ch.beats, 6);
  assert.equal(el('stage').dataset.preview, 'false');
  assert.match(el('chord').innerHTML, />G</);
  const hits = prev.hit, guideEvents = prev.events;
  tick(450);
  assert.equal(P.judge, prev);
  assert.equal(P.judge.hit, hits);
  assert.equal(P.judge.events, guideEvents);
  assert.equal(P.sess.n, 1);
  assert.equal(P.judge.ch.position.index, 1);
  assert.match(currentSymbol(el), /aria-label="Es manté G7".*>𝄎</);
  assert.match(el('chord').innerHTML, />G</);
  assert.equal(el('stage').dataset.preview, 'false');
  tick(1500);
  assert.equal(el('stage').dataset.preview, 'true');
  assert.match(el('chord').innerHTML, />C</);
  tick(600);
  assert.equal(P.sess.n, 2);
  assert.deepEqual(roots, [2, 7, 0]);
  assert.deepEqual(guide, roots);
});

test('Els ii–V major i menor sostenen la tònica al quart compàs abans de modular', async () => {
  for (const [prog, quality] of [['ii-V-I', 'maj7'], ['ii-V-i', 'mMaj7']]) {
    const { P, el, play, tick, stop } = setup({ ...melody, source: 'prog', prog, keyMode: 'cycle' });
    await play();
    assert.equal(P.sequence.length, 4);
    assert.match(chartCells(el)[3], />𝄎<\/span>/);
    tick(4200);
    const tonic = P.judge.ch;
    tick(2000);
    const repeated = P.judge.ch;
    assert.equal(repeated.position.index, 3);
    assert.equal(repeated, tonic);
    assert.deepEqual([tonic.pc, tonic.q, tonic.beats], [0, quality, 8]);
    assert.match(chartCells(el)[3], /aria-current="step".*>𝄎<\/span>/);
    tick(2000);
    assert.deepEqual([P.judge.ch.position.index, P.judge.ch.key], [0, 5]);
    stop();
  }
});

test('Rhythm changes enllaça quatre seccions de vuit compassos i modula al compàs 33', async () => {
  const { P, el, play, tick, stop } = setup({ ...melody, mode: 'scale', source: 'prog', prog: 'rhythm', keyMode: 'cycle' });
  assert.match(el('stage-source').textContent, /AABA/);
  const bars = P.judge.ch.position.bars;
  assert.equal(bars.length, 32);
  assert.deepEqual(bars.slice(0, 8), bars.slice(24));
  assert.deepEqual(bars.slice(0, 6), bars.slice(8, 14));
  assert.equal(bars[15][0].repeat, true);
  await play();
  tick(200);
  for (let bar = 0; bar < 32; bar++) {
    const ch = P.judge.ch;
    assert.deepEqual([ch.key, ch.position.index, ch.position.slot], [0, bar, 0]);
    if (bar >= 16 && bar < 24) {
      const root = [4, 9, 2, 7][Math.floor((bar - 16) / 2)];
      assert.deepEqual([ch.pc, ch.q, ch.beats, !!ch.position.item.repeat], [root, '7', 8, !!(bar % 2)]);
    } else if (bar !== 14 && bar !== 15) {
      assert.equal(ch.beats, 2);
    }
    tick(2000);
  }
  assert.deepEqual([P.judge.ch.key, P.judge.ch.position.index, P.judge.ch.pc], [5, 0, 5]);
  stop();
});

test('El selector Exercici i la Guia comparteixen les etiquetes del faristol i el mesclador', () => {
  const { ctx, el, set } = setup({ ...melody, permVoice: false });
  assert.match(html, /id="perm-voice"[^>]*>\s*<span data-i18n="mix.perm">Guia<\/span>/);
  el('b-listen').onclick();
  for (const [lang, exercise, guide] of [['ca', 'Exercici', 'Guia'], ['es', 'Ejercicio', 'Guía'], ['en', 'Exercise', 'Guide']]) {
    set('lang', lang);
    assert.equal(ctx.I18N[lang]['p.mode'], exercise);
    assert.ok(el('quick-mixer').innerHTML.includes('<span>' + guide + '</span>'));
  }
  const mixer = el('quick-mixer');
  mixer.input({ target: { dataset: { k: 'perm' }, value: '0.35', nextElementSibling: {}, setAttribute() {} } });
  for (const mode of ['arp', 'perm', 'scale', 'arp', 'perm']) {
    set('mode', mode);
    assert.equal(el('perm-voice').hidden, mode !== 'perm');
    assert.equal(mixer.innerHTML.includes('data-k="perm"'), mode === 'perm');
    assert.equal(mixer.innerHTML.includes('data-k="solo"'), mode === 'scale');
    assert.equal(Array.from(mixer.innerHTML.matchAll(/data-k="(\w+)"/g)).at(-1)[1], 'master');
    if (mode === 'perm') assert.match(mixer.innerHTML, /data-k="perm"[^>]+value="0.35"/);
  }
});

test('La icona de volum reflecteix els llindars del canal general del mesclador', () => {
  const { el, set } = setup({ ...melody, vol: { master: 0 } });
  const icon = el('b-listen');
  assert.equal(icon.dataset.volume, 'mute');
  icon.onclick();
  for (const [v, level] of [[0, 'mute'], [5, 'low'], [25, 'low'], [30, 'medium'], [75, 'medium'], [80, 'high'], [100, 'high']]) {
    el('quick-mixer').input({ target: { dataset: { k: 'master' }, value: v / 100, nextElementSibling: {}, setAttribute() {} } });
    assert.equal(icon.dataset.volume, level);
    assert.equal(icon['aria-label'], 'Mesclador · General ' + v + ' %');
  }
  el('b-close-mix').onclick();
  set('lang', 'en');
  assert.equal(icon['aria-label'], 'Mixer · Master 100 %');
});

test('Restablir al mesclador només recupera els set volums i conserva la reproducció', async () => {
  const { ctx, S, P, el, play, tick, stop, storage } = setup({
    ...melody, style: 'bossa', bpm: 105, click: 'always', permVoice: false,
    vol: { master: 0, bass: 0, keys: 0, drums: 0, perm: 0, click: 0, solo: 0 }
  });
  assert.doesNotMatch(html, /id="b-preview"/);
  assert.equal(ctx.I18N.ca['mix.reset'], 'Restablir');
  await play(); tick(200);
  const judge = P.judge, expected = { ...setup().S.vol };
  const apply = ctx.AudioEngine.applyVolumes;
  let audio;
  ctx.AudioEngine.applyVolumes = levels => { audio = { ...levels }; apply(levels); };
  el('b-listen').onclick();
  el('b-reset-mix').onclick();
  assert.equal(el('mix-panel').hidden, false);
  assert.deepEqual(audio, expected);
  assert.deepEqual({ ...S.vol }, expected);
  assert.deepEqual(JSON.parse(storage.get('rc2.settings')).vol, expected);
  assert.deepEqual([S.style, S.bpm, S.click, S.countIn, S.permVoice], ['bossa', 105, 'always', true, false]);
  assert.equal(el('b-listen').dataset.volume, 'high');
  assert.match(el('quick-mixer').innerHTML, /data-k="master"[^>]+value="1"/);
  assert.equal(P.judge, judge);
  assert.equal(P.judge.hintAt, null);
  assert.equal(ctx.AudioEngine.previewUntil, 0);
  assert.ok(P.playing && !P.paused);
  stop();
});

test('L’altaveu permet mesclar en directe sense demanar ajuda ni aturar l’acompanyament', async () => {
  const { ctx, S, P, storage, el, play, tick, stop } = setup({ ...melody, mode: 'scale', source: 'prog', style: 'swing' });
  await play(); tick(200);
  const ch = P.judge.ch, mix = el('quick-mixer');
  const apply = ctx.AudioEngine.applyVolumes;
  const changes = [];
  ctx.AudioEngine.applyVolumes = levels => { changes.push({ ...levels }); apply(levels); };
  el('b-listen').onclick();
  assert.equal(el('mix-panel').hidden, false);
  assert.equal(el('b-listen')['aria-expanded'], 'true');
  const channels = ['bass', 'keys', 'drums', 'click', 'solo', 'master'];
  assert.deepEqual(Array.from(mix.innerHTML.matchAll(/data-k="(\w+)"/g), m => m[1]), channels);
  for (const [i, k] of channels.entries()) {
    const before = { ...S.vol }, value = i / 10;
    const target = { dataset: { k }, value: String(value), nextElementSibling: {}, setAttribute() {} };
    mix.input({ target });
    assert.equal(target.nextElementSibling.textContent, i * 10 + ' %');
    assert.deepEqual(changes[i], { ...before, [k]: value });
    assert.deepEqual(JSON.parse(storage.get('rc2.settings')).vol, changes[i]);
  }
  assert.equal(P.judge.ch, ch);
  assert.equal(P.judge.hintAt, null);
  assert.equal(ctx.AudioEngine.previewUntil, 0);
  ctx.document.keydown({ key: 'Escape' });
  assert.equal(el('mix-panel').hidden, true);
  assert.equal(ctx.document.activeElement, el('b-listen'));
  tick(2000);
  assert.notEqual(P.judge.ch, ch);
  stop();
  const next = setup({ ...JSON.parse(storage.get('rc2.settings')), mode: 'scale', source: 'prog' });
  assert.equal(next.el('b-listen').hidden, false);
  next.el('b-listen').onclick();
  assert.equal(next.el('mix-panel').hidden, false);
  assert.deepEqual({ ...next.S.vol }, changes[channels.length - 1]);
  next.el('b-close-mix').onclick();
  assert.equal(next.ctx.document.activeElement, next.el('b-listen'));
});

test('L’antic estil Coixí passa a Senzill i conserva el tempo i la mescla', () => {
  const { S, el, set, storage, ctx } = setup({ v: 11, style: 'pad', bpm: 97, vol: { master: 0.65, keys: 0.35 } });
  assert.equal(el('s-style').value, 'simple');
  for (const dict of Object.values(ctx.I18N)) assert.ok(!('style.pad' in dict));
  set('style', 'pad');
  for (const s of [S, JSON.parse(storage.get('rc2.settings'))]) {
    assert.deepEqual([s.style, s.bpm, s.vol.master, s.vol.keys], ['simple', 97, 0.65, 0.35]);
  }
});

test('Cada canvi d’estil adopta el tempo proposat i permet ajustar-lo després', () => {
  const { el, S, storage } = setup({ ...melody, bpm: 105 });
  assert.deepEqual(Array.from(el('s-style').innerHTML.matchAll(/value="(\w+)"/g), m => m[1]),
    ['ballad', 'reggae', 'simple', 'bossa', 'swing']);
  assert.equal(setup().el('s-style').value, 'swing');
  for (const [style, bpm] of Object.entries({ swing: 140, bossa: 120, reggae: 80, ballad: 70, simple: 80 })) {
    el('s-style').onchange({ target: { value: style } });
    assert.equal(S.bpm, bpm);
    assert.equal(+el('bpm-slider').value, bpm);
    assert.equal(+el('bpm').textContent, bpm);
    el('b-faster').onclick();
    assert.equal(S.bpm, bpm + 1);
  }
  assert.equal(setup({}, 48000, storage).S.bpm, 81);
  el('s-style').onchange({ target: { value: 'ballad' } });
  assert.equal(S.bpm, 70);
});

function chooseChart(el, bar, slot = 0) {
  el('chart').onclick({ target: { closest: () => ({ dataset: { bar: String(bar), slot: String(slot) } }) } });
}

const markedBar = el => chartCells(el).findIndex(cell => cell.includes('aria-current'));

test('La franja manté els quatre acords i mou el marcador fins al final de cada pàgina', async () => {
  for (const mode of ['arp', 'perm', 'scale']) {
    for (const source of ['random', 'fourths', 'srs']) {
      if (mode === 'scale' && source === 'srs') continue;
      const { P, el, play, tick } = setup({
        ...melody, mode, source, beats: 2, roots: [0, 2, 4, 5, 7, 9], quals: ['m7', 'maj7', '7']
      });
      await play();
      tick(200);
      for (let page = 0; page < 2; page++) {
        const row = () => el('chart').innerHTML.replace(' aria-current="step"', '');
        const start = row(), chords = P.line.slice(0, 4);
        assert.deepEqual(chartRoots(el), Array.from(chords, c => c.info.rootName));
        for (let i = 0; i < 4; i++) {
          assert.equal(P.judge.ch, chords[i]);
          assert.equal(markedBar(el), i);
          assert.equal(row(), start);
          tick(700);
          assert.equal(el('stage').dataset.preview, 'true');
          assert.equal(row(), start);
          assert.equal(markedBar(el), i);
          tick(300);
        }
      }
      assert.equal(markedBar(el), 0);
    }
  }
});

test('A Fàcil, tocar un acord o saltar-lo també mou només el marcador', async () => {
  const { P, el, play, tick, skip, onNote } = setup({ ...fixed, roots: [0, 2, 4, 5, 7, 9] });
  const row = chartRoots(el);
  await play();
  for (let i = 0; i < 4; i++) {
    assert.deepEqual(chartRoots(el), row);
    assert.equal(markedBar(el), i);
    if (i % 2) skip();
    else {
      for (const note of P.judge.targets) onNote(60 + note.pc, 'midi');
      tick(700);
    }
  }
  assert.equal(markedBar(el), 0);
  assert.equal(P.qDone, 2);
  assert.equal(P.sess.pass, 2);
});

test('En pausa es pot tornar enrere a la mateixa pàgina sense duplicar fitxes de repàs', async () => {
  const { P, el, play, tick, onNote } = setup({ ...melody, mode: 'arp', beats: 2, roots: [0, 2, 4, 5, 7, 9] });
  const first = P.line[0], row = chartRoots(el);
  await play(); tick(200);
  for (const note of P.judge.targets) onNote(60 + note.pc, 'midi');
  tick(1200);
  el('b-play').onclick();
  assert.equal(P.qDone, 1);
  const cards = () => [...P.line.filter(ch => ch.fromQueue), ...P.queue].map(ch => ch.pc).sort();
  const pending = cards();
  for (const i of [3, 0, 2, 1, 0]) {
    chooseChart(el, i);
    assert.equal(markedBar(el), i);
    assert.deepEqual(chartRoots(el), row);
    assert.deepEqual(cards(), pending);
    assert.equal(P.qDone, 1);
  }
  assert.equal(P.judge.ch.pc, first.pc);
  await play(); tick(200);
  for (const note of P.judge.targets) onNote(60 + note.pc, 'midi');
  tick(1200);
  assert.equal(P.qDone, 1);
  assert.equal(P.sess.pass, 2);
  assert.equal(markedBar(el), 1);
});

test('La franja permet triar el quart compàs en aleatori, cicle de quartes i repetició espaiada', async () => {
  for (const mode of ['arp', 'perm', 'scale']) {
    for (const source of ['random', 'fourths', 'srs']) {
      if (mode === 'scale' && source === 'srs') continue;
      const { P, el, play, tick, stop } = setup({
        ...melody, mode, source, skipCountIn: false, roots: [0, 2, 4, 5, 7, 9]
      });
      const checkChart = () => {
        assert.equal(chartCells(el).length, 4);
        assert.ok(chartCells(el).every(cell => cell.includes('class="chart-chord"')));
        assert.equal(P.judge.ch, P.line[0]);
      };
      checkChart();
      assert.match(chartCells(el)[3], /<button [^>]*data-bar="3"/);
      const fourth = P.line[3];
      const row = chartRoots(el);
      chooseChart(el, 3);
      checkChart();
      assert.deepEqual(chartRoots(el), row);
      assert.equal(markedBar(el), 3);
      assert.equal(P.judge.ch, fourth);
      const next = P.line[1];
      await play(); tick(2000);
      assert.equal(P.judge.ch, fourth);
      assert.equal(P.judge.tStart, Infinity);
      assert.doesNotMatch(el('chart').innerHTML, /<button/);
      tick(200);
      assert.equal(P.judge.ch, fourth);
      assert.equal(P.sess.n, 0);
      tick(2000);
      checkChart();
      assert.equal(markedBar(el), 0);
      assert.equal(P.judge.ch, next);
      stop();
    }
  }
});

test('El punt d’entrada segueix la casella triada, el compte d’entrada i la pausa', async () => {
  assert.doesNotMatch(html, /id="(?:b|i)-skip"/);
  for (const mode of ['arp', 'perm', 'scale']) {
    const { ctx, el, P, play, tick, stop } = setup({ ...sharedBars, mode, skipCountIn: false, style: 'simple' });
    const sounds = [];
    const playChord = ctx.AudioEngine.scheduleChord;
    ctx.AudioEngine.scheduleChord = (...args) => { sounds.push(args[2]); playChord(...args); };
    const preview = () => el('stage').dataset.preview;
    assert.equal(preview(), 'true');
    assert.match(el('chart').innerHTML, /<button [^>]*data-bar="0" data-slot="1"/);
    chooseChart(el, 0, 1);
    assert.equal(P.judge.ch.pc, 7);
    assert.equal(P.judge.ch.barOffset, 2);
    assert.match(currentSymbol(el), />G</);
    assert.match(el('chord').innerHTML, />G</);
    assert.equal(preview(), 'true');
    const chosen = P.judge.ch;
    await play(); tick(2000);
    assert.equal(preview(), 'true');
    assert.doesNotMatch(el('chart').innerHTML, /<button/);
    chooseChart(el, 1);
    assert.equal(P.judge.ch, chosen);
    tick(200);
    assert.deepEqual(sounds, [7]);
    assert.equal(P.judge.ch, chosen);
    assert.equal(preview(), 'false');
    tick(500);
    assert.equal(preview(), 'true');
    assert.match(el('chord').innerHTML, />C</);
    chooseChart(el, 2);
    assert.equal(P.judge.ch, chosen);
    el('b-play').onclick();
    assert.equal(P.paused, true);
    assert.match(el('chord').innerHTML, />G</);
    assert.match(el('chart').innerHTML, /<button/);
    chooseChart(el, 2, 1);
    assert.equal(preview(), 'true');
    assert.match(el('chord').innerHTML, />F</);
    assert.equal(P.sess.n, 0);
    await play(); tick(2000);
    assert.deepEqual(sounds, [7]);
    tick(200);
    assert.deepEqual(sounds, [7, 5]);
    assert.equal(preview(), 'false');
    stop();
    assert.equal(preview(), 'true');
  }
});

test('Es pot començar en un % i mantenir el to de la volta fins a la barra de repetició', async () => {
  const { P, el, play, tick, stop } = setup({ ...melody, source: 'prog', prog: 'ii-V-I', keyMode: 'cycle' });
  chooseChart(el, 3);
  assert.match(currentSymbol(el), />𝄎</);
  assert.equal(P.judge.ch.pc, 0);
  assert.equal(P.judge.ch.beats, 4);
  await play(); tick(2200);
  assert.equal(P.judge.ch.key, 5);
  el('b-play').onclick();
  chooseChart(el, 2);
  assert.equal(P.judge.ch.key, 5);
  assert.equal(P.judge.ch.pc, 5);
  assert.equal(P.judge.ch.beats, 8);
  stop();
});

test('Triar un acord del repàs conserva totes les fitxes pendents i els encerts', () => {
  const { P, el, ctx } = setup({ ...fixed, roots: [0, 2, 4, 6, 8, 10] });
  const cards = () => [...P.line.filter(ch => ch.fromQueue), ...P.queue].map(ch => ch.pc).sort();
  const before = cards(), target = P.line[2], history = ctx.SRS.exportAll();
  chooseChart(el, 2);
  assert.equal(P.judge.ch, target);
  assert.deepEqual(cards(), before);
  assert.equal(ctx.SRS.exportAll(), history);
  assert.equal(P.qDone, 0);
});

test('Els % encadenats travessen la pàgina i mantenen l’agrupació 3+2 i la mateixa escala', async () => {
  const { ctx, el, play, tick, P, stop } = setup({ ...sharedBars, mode: 'scale', style: 'bossa', beats: 5,
    custom: 'C7 | % | % | % | % F7 | Bbmaj7', anticipation: '1' });
  const changes = [], pulses = [];
  ctx.AudioEngine.scheduleChord = (st, info, pc, next, beats, time, spb, groups, tied) =>
    changes.push([pc, next, beats, Array.from(groups), tied]);
  ctx.AudioEngine.scheduleDrums = (s, t, spb, pos, len, down, alternate) => pulses.push([pos, down, alternate]);
  await play(); tick(200);
  const chord = P.judge.ch, scale = el('chord-guide').textContent;
  for (let b = 0; b < 23; b++) {
    if (b) tick(500);
    assert.equal(P.judge.ch, chord);
    assert.equal(chord.position.index, Math.floor(b / 5));
    assert.deepEqual(pulses[b], [[0, 1, 2, 0, 1][b % 5], b % 5 === 0, Math.floor(b / 5) % 2 === 1]);
    if (b < 22) assert.equal(el('chord-guide').textContent, scale);
    if (b >= 20) assert.match(chartCells(el)[0], /aria-current="step".*>𝄎</);
  }
  assert.deepEqual(changes, [[0, 5, 23, [3,2,3,2,3,2,3,2,3], true]]);
  tick(500);
  assert.equal(P.judge.ch.pc, 5);
  assert.equal(P.judge.ch.beats, 2);
  assert.equal(P.judge.ch.barOffset, 3);
  stop();
});

test('Les veus sostingudes travessen el % sense un segon atac, fins i tot si es canvia el tempo', async () => {
  for (const style of ['ballad', 'simple']) {
    const { P, tick, play, el, sounds, stop } = setup({ ...sharedBars, style, mode: 'arp', custom: 'G7 | % | Cmaj7' });
    await play(); tick(1150);
    const voices = sounds.filter(n => n.f);
    assert.ok(voices.length >= 10);
    el('bpm-slider').oninput({ target: { value: '60' } });
    tick(5500);
    assert.equal(P.judge.ch.pc, 7);
    assert.equal(P.judge.ch.position.index, 1);
    assert.equal(sounds.filter(n => n.f).length, voices.length);
    assert.ok(voices.every(n => n.end >= 7.15));
    tick(550);
    assert.equal(P.judge.ch.pc, 0);
    stop();
  }
});

const musicians = [
  ['metheny', 'Pat Metheny', 'sample-jazz-guitar', 'guitar'],
  ['hancock', 'Herbie Hancock', 'sample-club', 'piano'],
  ['parker', 'Charlie Parker', 'sample-alto', 'alto'],
  ['baker', 'Chet Baker', 'sample-trumpet', 'trumpet']
];

test('Les articulacions i les famílies d’instruments tenen selectors independents en cada idioma', () => {
  const { el, set } = setup({ ...melody, mode: 'scale', solo: 'sample-alto' });
  for (const [lang, free, labels, upload] of [
    ['ca', 'Lliure', ['Guitarra', 'Piano', 'Saxo', 'Trompeta'], 'Carrega un instrument'],
    ['es', 'Libre', ['Guitarra', 'Piano', 'Saxo', 'Trompeta'], 'Carga un instrumento'],
    ['en', 'Free', ['Guitar', 'Piano', 'Sax', 'Trumpet'], 'Load an instrument']
  ]) {
    set('lang', lang);
    const articulation = el('f-articulation');
    assert.equal(articulation.value, 'free');
    assert.equal(articulation.innerHTML, musicians.map(([id, name], i) =>
      `<optgroup label="${labels[i]}"><option value="${id}">${name}</option></optgroup>`
    ).join('') + `<option value="free">${free}</option>`);
    const menu = el('f-solo').innerHTML;
    const groups = [...menu.matchAll(/<optgroup label="([^"]+)">(.*?)<\/optgroup>/g)];
    assert.deepEqual(groups.map(g => g[1]), labels);
    assert.deepEqual(groups.map(g => [...g[2].matchAll(/value="([^"]+)"/g)].map(o => o[1])), [
      ['guitar', 'sample-jazz-guitar'],
      ['piano', 'sample-club', 'sample-rhodes', 'sample-piano'],
      ['sax', 'sample-alto', 'sample-sax'],
      ['trumpet', 'sample-trumpet']
    ]);
    assert.equal(menu.match(/<option /g).length, 12);
    assert.ok(menu.endsWith(`</optgroup><option value="local">${upload}</option>`));
    assert.equal(el('f-solo').value, 'sample-alto');
  }
});

test('Triar un músic recupera el seu banc i Lliure manté l’instrument triat manualment', () => {
  const { el, S, storage } = setup({ mode: 'scale', solo: 'piano' });
  const choose = value => el('f-articulation').onchange({ target: { value } });
  const instrument = value => el('f-solo').onchange({ target: { value } });
  for (const [profile, , bank] of musicians) {
    choose(profile);
    assert.equal(el('f-solo').value, bank);
    assert.equal(S.soloVoice, bank);
    assert.equal(setup({}, 48000, storage).S.solo, bank);
    instrument('sample-rhodes');
    assert.equal(S.articulation, profile);
    const reload = setup({}, 48000, storage);
    assert.equal(reload.S.articulation, profile);
    assert.equal(reload.S.solo, 'sample-rhodes');
    choose(profile);
    assert.equal(S.solo, bank);
  }
  const before = S.solo;
  instrument('local');
  el('dlg-instrument').close();
  assert.equal(S.solo, before);
  instrument('guitar');
  choose('free');
  assert.equal(S.soloVoice, 'guitar');
  assert.equal(S.solo, 'guitar');
});

test('El perfil s’aplica a l’anacrusa i als quatre compassos del ii–V–I amb el banc propi o un altre', async () => {
  const combinations = musicians.flatMap((musician, i) => [
    [musician, musician], [musician, musicians[(i + 1) % musicians.length]]
  ]);
  for (const [[profile, label, defaultBank], [, , bank, instrument]] of combinations) {
    const { ctx, el, S, P, storage, play, tick } = setup({
      ...melody, mode: 'scale', source: 'prog', prog: 'ii-V-I', skipCountIn: false, beats: 4
    });
    const requests = [], calls = [], voices = [];
    ctx.fetch = async url => { requests.push(url); return soloBank(url); };
    ctx.AudioEngine.scheduleSolo = id => voices.push(id);
    for (const method of ['pickup', 'segment']) {
      const render = ctx.Solo[method];
      ctx.Solo[method] = (phrase, options) => {
        calls.push([method, options.bar, options.profile, options.instrument]);
        return render(phrase, options);
      };
    }
    el('solo-enabled').change({ target: { checked: true } });
    el('f-articulation').onchange({ target: { value: profile } });
    assert.equal(S.solo, defaultBank);
    if (bank !== defaultBank) el('f-solo').onchange({ target: { value: bank } });
    assert.equal(el('f-articulation').value, profile);
    assert.equal(requests.length, 0);
    await play(); tick(2200);
    assert.equal(P.turn.instrument, bank);
    assert.equal(P.turn.profile, profile);
    // El piano de club també forma part de la base i només es carrega un cop.
    const banks = bank === 'sample-club' ? 3 : 4;
    assert.equal(new Set(requests).size, banks);
    assert.ok(P.st.band?.bass && P.st.band?.keys && P.st.band?.drums);
    assert.ok(el('cardinfo').textContent.endsWith(label + ' 1/4'));
    tick(8000);
    assert.ok(el('cardinfo').textContent.endsWith('El teu torn 1/4'));
    assert.deepEqual(calls, [
      ['pickup', undefined, profile, instrument],
      ...[0, 1, 2, 3].map(bar => ['segment', bar, profile, instrument])
    ]);
    assert.ok(voices.length && voices.every(voice => voice === bank));
    const reload = setup({}, 48000, storage);
    assert.equal(reload.S.solo, bank);
    assert.equal(reload.S.articulation, profile);
    el('f-articulation').onchange({ target: { value: 'free' } });
    assert.equal(el('f-solo').value, bank);
    assert.equal(P.playing, false);
    await play(); tick(2200);
    assert.equal(P.turn.instrument, bank);
    assert.equal(P.turn.profile, undefined);
    assert.equal(requests.length, banks);
  }
});

test('Els bancs retirats es reemplacen dins la mateixa família sense canviar l’estat del solista', () => {
  for (const [old, voice] of [['sample-baritone', 'sample-sax'], ['sample-guitar', 'sample-jazz-guitar']]) {
    for (const enabled of [true, false]) {
      const { S, el, storage } = setup({ mode: 'scale', v: 11, solo: enabled ? old : 'off', soloVoice: old });
      assert.equal(el('f-solo').value, voice);
      assert.equal(el('solo-enabled').checked, enabled);
      assert.equal(S.solo, enabled ? voice : 'off');
      assert.equal(JSON.parse(storage.get('rc2.settings')).soloVoice, voice);
      el('solo-enabled').change({ target: { checked: true } });
      assert.equal(S.solo, voice);
    }
  }
});

test('En migrar la selecció antiga es recuperen l’articulació i l’instrument, fins i tot amb el solista apagat', () => {
  for (const [profile, bank] of [['parker', 'sample-alto'], ['baker', 'sample-trumpet']]) {
    for (const enabled of [false, true]) {
      const { S, el, storage } = setup({ mode: 'scale', solo: enabled ? profile : 'off', soloVoice: profile });
      assert.equal(S.articulation, profile);
      assert.equal(S.solo, enabled ? bank : 'off');
      assert.equal(el('f-solo').value, bank);
      assert.equal(el('f-articulation').value, profile);
      assert.equal(setup({}, 48000, storage).S.soloVoice, bank);
    }
  }
});

test('Amb el solista apagat no es pot canviar l’articulació ni l’instrument ni obrir la càrrega local', () => {
  const { el, S, storage } = setup({ mode: 'scale', solo: 'off', soloVoice: 'sample-alto', articulation: 'baker' });
  for (const [id, value] of [['f-solo', 'local'], ['f-articulation', 'parker']]) {
    assert.equal(el(id).disabled, true);
    el(id).onchange({ target: { value } });
  }
  assert.ok(!el('dlg-instrument').open);
  assert.equal(S.solo, 'off');
  assert.equal(S.articulation, 'baker');
  assert.equal(S.soloVoice, 'sample-alto');
  const again = setup({}, 48000, storage);
  again.el('solo-enabled').change({ target: { checked: true } });
  assert.equal(again.el('f-articulation').disabled, false);
  assert.equal(again.el('f-solo').disabled, false);
  assert.equal(again.S.articulation, 'baker');
  assert.equal(again.S.solo, 'sample-alto');
});

test('L’interruptor Solista i el selector d’Escales comparteixen la veu, aturen el so i recorden la tria', async () => {
  const { el, P, S, storage, play, tick, ctx } = setup({ ...melody, mode: 'scale' });
  const toggle = checked => el('solo-enabled').change({ target: { checked } });
  assert.equal(el('solo-enabled').checked, false);
  toggle(true);
  assert.equal(S.solo, 'guitar');
  assert.equal(el('f-solo').value, 'guitar');
  await play(); tick(200);
  toggle(false);
  assert.equal(P.playing, false);
  assert.equal(ctx.AudioEngine.running(), false);
  assert.equal(S.solo, 'off');
  assert.equal(el('f-solo').value, 'guitar');
  toggle(true);
  el('f-solo').onchange({ target: { value: 'sax' } });
  assert.equal(el('solo-enabled').checked, true);
  toggle(false);
  assert.equal(el('f-solo').value, 'sax');
  assert.equal(el('solo-enabled').checked, false);
  const reload = setup({}, 48000, storage);
  await reload.play(); reload.tick(200);
  reload.el('solo-enabled').change({ target: { checked: true } });
  assert.equal(reload.P.playing, false);
  assert.equal(reload.S.solo, 'sax');
  assert.equal(reload.el('f-solo').value, 'sax');
  const old = setup({ ...melody, mode: 'scale', solo: 'piano' });
  old.el('solo-enabled').change({ target: { checked: false } });
  old.el('solo-enabled').change({ target: { checked: true } });
  assert.equal(old.S.solo, 'piano');
});

test('El solista es desa a Escales i respecta el nivell anterior en sortir', async () => {
  const { S, P, set, el, storage, play, tick } = setup({ ...fixed, mode: 'perm', skipCountIn: true });
  assert.equal(S.solo, 'off');
  set('solo', 'guitar');
  assert.equal(S.solo, 'off');
  assert.equal(S.advance, 'complete');
  await set('mode', 'scale');
  set('solo', 'unknown');
  assert.equal(S.solo, 'off');
  el('solo-enabled').change({ target: { checked: true } });
  assert.equal(S.advance, 'tempo');
  assert.equal(el('f-solo').value, 'guitar');
  assert.equal(setup(JSON.parse(storage.get('rc2.settings'))).S.solo, 'guitar');
  await play(); tick(200);
  assert.match(el('cardinfo').textContent, /Guitarra 1\/4/);
  await set('mode', 'perm');
  assert.equal(S.advance, 'complete');
  assert.equal(P.judge.solo, false);
  assert.equal(P.turn, null);
  assert.ok(P.playing);
  await set('mode', 'scale'); tick(200);
  assert.equal(P.turn.instrument, 'guitar');
});

function checkTurn(el, P, index) {
  const column = index % 4;
  assert.equal(markedBar(el), column);
  assert.equal(P.turn.index, index);
  assert.equal(P.judge.solo, index < 4);
  assert.ok(el('cardinfo').textContent.endsWith((index < 4 ? 'Saxo ' : 'El teu torn ') + (column + 1) + '/4'));
}

test('El comptador del solista comença a la casella triada i fa el relleu amb cada fila', async () => {
  for (const [source, prog, start, bars] of [
    ['prog', 'ii-V-I', 1, 4], ['prog', 'custom', 2, 8], ['prog', 'blues', 3, 12],
    ['random', null, 2, 8], ['fourths', null, 1, 8]
  ]) {
    const { ctx, el, play, tick, stop, P } = setup({ ...melody, mode: 'scale', solo: 'sax', source, prog,
      custom: 'Dm7 | G7 | Cmaj7 | % | Cm7 | F7 | Bbmaj7 | %', beats: 2, skipCountIn: false });
    const pickups = [];
    ctx.Solo.pickup = (phrase, { info, previous }) => { pickups.push({ phrase, info, previous }); return []; };
    chooseChart(el, start);
    await play(); tick(800);
    assert.equal(P.turn, null);
    assert.equal(pickups[0].previous, null);
    tick(400);
    for (let i = 0; i <= bars; i++) {
      const index = (start + i) % 8;
      checkTurn(el, P, index);
      if (!i || !index) {
        assert.equal(pickups.at(-1).phrase, P.turn.phrase);
        assert.equal(pickups.at(-1).info, P.judge.ch.info);
      }
      tick(1000);
    }
    stop();
  }
});

test('Terceres majors amb dominants comença a l’1 després del compte i després reparteix torns 4–1–2–3', async () => {
  const { ctx, el, P, play, tick, stop } = setup({ ...sharedBars, mode: 'scale', solo: 'sax', skipCountIn: false,
    prog: 'thirdsDom', keyMode: 'cycle', notation: 'letters', anticipation: 'off' });
  const backing = [], solos = [], attacks = [];
  ctx.AudioEngine.scheduleChord = (_st, info, pc) => backing.push([pc, info.q]);
  ctx.AudioEngine.scheduleSolo = (_voice, notes, t, spb) => {
    for (const n of notes) attacks.push(Math.round(1000 * (t + n.offset * spb)));
  };
  const segment = ctx.Solo.segment;
  ctx.Solo.segment = (phrase, opts) => {
    solos.push([opts.key, opts.bar, opts.beat, opts.info.pc]);
    return segment(phrase, opts);
  };
  ctx.Solo.pickup = () => assert.fail('L’anacrusa envairia el torn anterior');
  assert.equal(el('solo-help').textContent, ctx.I18N.ca['solo.thirds']);
  assert.equal(markedBar(el), 0);
  assert.deepEqual(chartSymbols(el), ['A♭maj7 B7', 'Emaj7 G7', 'Cmaj7', 'E♭m7 A♭7']);
  await play(); tick(2000);
  assert.equal(P.turn, null);
  assert.deepEqual(backing, []);
  assert.deepEqual(attacks, []);
  tick(200);
  for (const [round, name] of ['C', 'F', 'B♭'].entries()) {
    const key = round * 5, solo = round !== 1, phrase = P.turn.phrase;
    for (const [i, offset] of [10, 3, 8, 11, 4, 7, 0].entries()) {
      if (!round && i < 2) continue;
      const bar = Math.floor(i / 2), pc = (key + offset) % 12;
      assert.equal(markedBar(el), (bar + 3) % 4);
      assert.equal(P.turn.index, bar + (solo ? 0 : 4));
      assert.equal(P.turn.phrase, phrase);
      assert.equal(P.judge.solo, solo);
      assert.equal(el('v-practicar').dataset.solo, String(solo));
      const count = round ? (bar + 1) + '/4' : bar + '/3';
      assert.equal(el('cardinfo').textContent, 'En ' + name + ' · ' + (solo ? 'Saxo ' : 'El teu torn ') + count);
      assert.equal(P.judge.ch.pc, pc);
      assert.deepEqual(backing.shift(), [pc, !i ? 'm7' : i % 2 ? '7' : 'maj7']);
      if (solo) assert.deepEqual(solos.shift(), [key, bar, i % 2 * 2, pc]);
      else assert.equal(solos.length, 0);
      tick(bar === 3 ? 2000 : 1000);
    }
  }
  assert.ok(attacks.some(t => t >= 2150 && t < 8150));
  assert.ok(attacks.every(t => t < 8150 || t >= 16150));
  assert.ok(attacks.some(t => t >= 16150));
  stop();
  assert.equal(markedBar(el), 0);
  await play(); tick(2200);
  assert.equal(el('cardinfo').textContent, 'En C · Saxo 1/3');
  stop();
});

test('El primer torn de tres compassos conserva el destí aleatori en pausa i amb salts', async () => {
  const { ctx, el, P, set, play, tick, skip } = setup({ ...sharedBars, mode: 'scale', prog: 'thirdsDom',
    progKeys: [2, 9], keyMode: 'cycle', notation: 'letters', anticipation: 'off' });
  assert.equal(markedBar(el), 0);
  vm.runInContext('Math.random = () => { Math.random = () => 0.75; return 0; }', ctx);
  set('keyMode', 'random');
  chooseChart(el, 0, 1);
  vm.runInContext('Math.random = () => 0', ctx);
  set('solo', 'sax');
  assert.equal(markedBar(el), 0);
  assert.equal(chartSymbols(el)[3], 'Gm7 C7');
  await play(); tick(200);
  assert.deepEqual([P.judge.ch.pc, P.turn.index], [1, 1]);
  assert.equal(el('cardinfo').textContent, 'En D · Saxo 1/3');
  skip(); tick(500);
  assert.deepEqual([P.judge.ch.key, P.turn.index], [2, 2]);
  assert.equal(el('cardinfo').textContent, 'En D · Saxo 2/3');
  assert.equal(chartSymbols(el)[3], 'Gm7 C7');
  el('b-play').onclick();
  chooseChart(el, 3);
  assert.deepEqual([P.judge.ch.pc, P.turn.index], [7, 4]);
  assert.equal(el('cardinfo').textContent, 'En A · El teu torn 1/4');
  chooseChart(el, 2);
  assert.deepEqual([P.judge.ch.pc, P.turn.index], [2, 3]);
  assert.equal(el('cardinfo').textContent, 'En D · Saxo 3/3');
  skip(); skip();
  assert.deepEqual([P.judge.ch.pc, P.turn.index], [0, 4]);
  await play(); tick(1200);
  assert.deepEqual([P.judge.ch.key, P.turn.index], [9, 5]);
  assert.equal(el('cardinfo').textContent, 'En A · El teu torn 2/4');
  set('solo', 'off');
  assert.equal(P.playing, false);
  assert.equal(markedBar(el), 0);
  assert.equal(P.judge.ch.key, 2);
  assert.equal(el('solo-help').textContent, ctx.I18N.ca['solo.idle']);
});

test('Una entrada manual pel ii–V inicia un torn complet de terceres amb dominants', async () => {
  const { el, P, play, tick, stop } = setup({ ...sharedBars, mode: 'scale', prog: 'thirdsDom',
    keyMode: 'cycle', solo: 'sax', notation: 'letters', anticipation: 'off' });
  chooseChart(el, 3, 1);
  await play(); tick(200);
  assert.equal(P.judge.ch.pc, 8);
  assert.equal(el('cardinfo').textContent, 'En F · Saxo 1/4');
  tick(1000);
  assert.equal(el('cardinfo').textContent, 'En F · Saxo 2/4');
  el('b-play').onclick();
  await play(); tick(200);
  assert.equal(el('cardinfo').textContent, 'En F · Saxo 2/4');
  tick(6000);
  assert.equal(el('cardinfo').textContent, 'En B♭ · El teu torn 1/4');
  stop();
});

test('Dos acords al mateix compàs comparteixen casella i una fila incompleta acaba amb el darrer compàs', async () => {
  const { ctx, el, P, play, tick, stop } = setup({ ...sharedBars, mode: 'scale', solo: 'sax', beats: 2,
    custom: 'Am7 | Dm7 G7 | Cmaj7 | % | % | A7' });
  const pickups = [];
  ctx.Solo.pickup = (phrase, { previous }) => { pickups.push({ phrase, previous }); return []; };
  chooseChart(el, 1, 1);
  await play(); tick(200);
  checkTurn(el, P, 1);
  assert.equal(P.judge.ch.pc, 7);
  tick(500);
  for (const index of [2, 3, 4, 5]) {
    checkTurn(el, P, index);
    tick(1000);
  }
  checkTurn(el, P, 0);
  assert.equal(pickups.length, 1);
  assert.equal(pickups[0].previous.pc, 9);
  assert.equal(pickups[0].phrase, P.turn.phrase);
  tick(1000); checkTurn(el, P, 1);
  tick(500); checkTurn(el, P, 1);
  stop();
});

test('En pausa, triar una altra casella manté el torn de l’intèrpret fins al canvi de fila', async () => {
  for (const source of ['prog', 'fourths', 'random']) {
    const { el, P, play, tick, stop } = setup({ ...melody, mode: 'scale', solo: 'sax', source, prog: 'ii-V-I', beats: 2 });
    chooseChart(el, 3);
    await play(); tick(200);
    checkTurn(el, P, 3);
    tick(1000); checkTurn(el, P, 4);
    el('b-play').onclick();
    chooseChart(el, 2);
    assert.equal(P.turn.index, 6);
    await play(); tick(200);
    checkTurn(el, P, 6);
    tick(1000); checkTurn(el, P, 7);
    tick(1000); checkTurn(el, P, 0);
    stop();
  }
});

test('El marcador i el comptador es mantenen junts en saltar una lligadura o canviar els filtres', async () => {
  const tied = setup({ ...sharedBars, mode: 'scale', solo: 'sax', beats: 2,
    custom: 'Cmaj7 | % | % | % | % | % F7 | Dm7 G7 | Cmaj7' });
  await tied.play(); tied.tick(200);
  tied.skip(); tied.tick(500);
  checkTurn(tied.el, tied.P, 5);
  assert.equal(tied.P.judge.ch.position.slot, 1);
  tied.stop();

  const { el, P, set, play, tick, skip, stop } = setup({ ...melody, mode: 'scale', solo: 'sax', source: 'random', beats: 2 });
  await play(); tick(1200);
  set('quals', ['7']);
  checkTurn(el, P, 1);
  tick(1000); checkTurn(el, P, 2);
  el('b-play').onclick();
  skip(); skip();
  assert.equal(P.turn.index, 4);
  await play(); tick(200);
  checkTurn(el, P, 4);
  stop();
});

test('L’anacrusa sona un temps abans de l’entrada i del relleu sense avançar el marcador', async () => {
  const { ctx, play, tick, stop, P, el } = setup({ ...melody, mode: 'scale', solo: 'sax', skipCountIn: false,
    source: 'prog', prog: 'custom', custom: 'Cmaj7 | % | % | %', keyMode: 'random', progKeys: [0], style: 'swing' });
  vm.runInContext('Math.random = () => 0.1', ctx);
  const attacks = [];
  ctx.AudioEngine.scheduleSolo = (_name, notes, t, spb) => {
    for (const n of notes) attacks.push(Math.round(1000 * (t + n.offset * spb)));
  };
  await play(); tick(2000);
  assert.equal(P.turn, null);
  assert.deepEqual(attacks, [1650, 1925]);
  tick(250);
  checkTurn(el, P, 0);
  assert.equal(attacks[2], 2150);
  tick(15750);
  checkTurn(el, P, 7);
  assert.deepEqual(attacks.filter(t => t >= 10150), [17650, 17925]);
  tick(250);
  checkTurn(el, P, 0);
  assert.ok(attacks.includes(18150));
  stop();
});

test('El solista segueix els acords, deixa quatre compassos lliures i reprèn el torn després de la volta', async () => {
  const { ctx, play, tick, P, el, stop } = setup({ ...melody, mode: 'scale', solo: 'sax', skipCountIn: false,
    source: 'prog', prog: 'custom', custom: 'Dm7 G7 | Cmaj7 | % | Cm7 F7 | Bbmaj7 | A7 | Dm7 | G7', beats: 5, instr: 'Bb' });
  // Aquesta prova aïlla els atacs dels acords de l’anacrusa i dels cromatismes.
  ctx.Solo.pickup = () => [];
  vm.runInContext('Math.random = () => 0.6', ctx);
  const calls = [], bass = [];
  const A = ctx.AudioEngine;
  A.scheduleSolo = (name, notes, t, spb) => calls.push({ name, notes, t, spb });
  A.scheduleChord = (_st, info, pc, _n, beats, t) => bass.push({ info, pc, beats, t });
  await play(); tick(2400);
  assert.equal(P.turn, null);
  assert.equal(el('v-practicar').dataset.solo, 'false');
  assert.equal(calls.length, 0);
  tick(300);
  for (let i = 0; i < 9; i++) {
    assert.equal(P.turn.index, i % 8);
    assert.equal(el('v-practicar').dataset.solo, String(i % 8 < 4));
    assert.ok(el('cardinfo').textContent.endsWith((i % 8 < 4 ? 'Saxo ' : 'El teu torn ') + (i % 4 + 1) + '/4'));
    if (i !== 8) tick(2500);
  }
  // El % és interior. El solista continua cap al Cm7 sense repetir la base.
  assert.deepEqual(calls.map(c => +((c.t - 2.65) * 2).toFixed(6)), [0, 3, 5, 10, 15, 18, 40]);
  assert.equal(bass.filter(c => c.t < 12.65 && c.pc === 0 && c.info.q === 'maj7').length, 1);
  assert.ok(bass.some(c => c.t >= 12.65 && c.t < 22.65));
  for (const { name, notes, t, spb } of calls) {
    const ch = bass.find(c => c.t <= t && t < c.t + c.beats * spb);
    assert.equal(name, 'sax');
    const opening = notes[0];
    assert.equal(ch.info.tones.some(n => n.pc === opening.midi % 12), opening.offset === 0);
    assert.ok(notes.every(n => ch.info.scale.some(s => s.pc === n.midi % 12)));
    assert.ok(notes.every(n => t + spb * (n.offset + n.duration) <= ch.t + spb * ch.beats));
  }
  assert.equal(P.sess.n, 0);
  stop();
  assert.equal(P.turn, null);
  assert.equal(el('v-practicar').dataset.solo, 'false');
});

test('Una lligadura que travessa dos relleus manté l’harmonia sense guia ni puntuació', async () => {
  const { ctx, play, tick, onNote, P, el } = setup({ ...melody, mode: 'scale', solo: 'piano', source: 'prog',
    prog: 'custom', custom: 'Cmaj7 | % | % | % | % | % | % | % | % | G7', beats: 2 });
  ctx.Solo.pickup = () => [];
  const A = ctx.AudioEngine, guide = [], solos = [], chords = [];
  A.scheduleChord = (_s, _i, root) => chords.push(root);
  A.scheduleSolo = (_v, _n, t) => solos.push(t);
  A.schedulePermutation = (_r, _s, events) => guide.push(events[0].start);
  await play(); tick(3200);
  assert.equal(P.judge.events, null);
  onNote(60, 'midi');
  assert.equal(P.judge.hit.size, 0);
  assert.match(el('cardinfo').textContent, /Piano 4\/4/);
  tick(1100);
  assert.equal(P.sess.n, 0);
  assert.equal(P.judge.solo, false);
  assert.equal(P.judge.events, null);
  onNote(60, 'midi');
  tick(4000);
  assert.equal(P.judge.solo, true);
  assert.deepEqual(guide, []);
  assert.deepEqual(solos, [0.15, 1.15, 2.15, 3.15, 8.15]);
  assert.deepEqual(chords, [0]);
  assert.equal(P.sess.n, 0);
  assert.equal(P.sess.pass, 0);
});

test('Ni el solista ni la pausa consumeixen fitxes de repàs. El canvi de veu atura la reproducció', async () => {
  const { ctx, el, set, play, tick, P } = setup({ ...melody, mode: 'scale', source: 'srs', solo: 'trumpet', beats: 2 });
  await play(); tick(1300);
  assert.equal(P.turn.index, 1);
  el('b-play').onclick();
  tick(2000);
  assert.ok(P.paused);
  await play(); tick(200);
  assert.equal(P.turn.index, 1);
  set('solo', 'guitar');
  assert.equal(P.playing, false);
  assert.equal(P.turn, null);
  await play(); tick(3250);
  assert.equal(P.turn.instrument, 'guitar');
  assert.equal(P.turn.index, 3);
  assert.equal(P.sess.n, 0);
  assert.equal(P.qDone, 0);
  assert.equal(P.queue.length + P.line.filter(ch => ch.fromQueue).length, P.qTotal);
  tick(1250);
  assert.equal(P.judge.solo, false);
  assert.equal(P.sess.n, 0);
  assert.equal(ctx.SRS.get('perm', 'maj7', 0), null);
  set('solo', 'off');
  assert.equal(P.playing, false);
  tick(1000);
  assert.equal(P.turn, null);
  assert.equal(P.sess.n, 0);
  assert.equal(P.judge.events, null);
});

test('Els quatre timbres generen frases acotades i deixen aire abans del relleu, de 2/4 a 12/4', () => {
  const { ctx: { Solo, Theory } } = setup();
  for (const instrument of Solo.instruments) for (let beats = 2; beats <= 12; beats++) {
    const state = Solo.phrase();
    for (let bar = 0; bar < 4; bar++) {
      const info = Theory.chordInfo(beats % 12, Theory.QUALITY_ORDER[(beats + bar) % Theory.QUALITY_ORDER.length]);
      const notes = Solo.segment(state, { instrument, info, next: info, transpose: 9, bar, beat: 0,
        beats, groups: [beats], length: beats, style: 'swing', bpm: beats * 20 });
      assert.ok(notes.length);
      let end = 0;
      for (const n of notes) {
        const [low, high] = Solo.range(instrument);
        assert.ok(n.midi >= low && n.midi <= high && info.scale.some(s => s.pc === (n.midi + 9) % 12));
        assert.ok(n.velocity > 0 && n.velocity <= 1 && n.duration > 0);
        assert.ok(n.offset >= end);
        end = n.offset + n.duration;
      }
      assert.ok(end <= beats - (bar === 3 ? 0.75 : 0));
      if (bar === 3) assert.ok(info.tones.some(t => t.pc === (notes.at(-1).midi + 9) % 12));
    }
  }
});

test('Permutacions manté la guia i l’avaluació més enllà de vuit compassos amb un solista desat', async () => {
  const { ctx, P, el, play, tick } = setup({ ...melody, v: 10, solo: 'sax', source: 'prog', prog: 'custom',
    custom: 'Cmaj7 | % | % | % | % | % | % | Dm7 G7 | % | Cmaj7', permDegs: [1, 3, 5, 7, 9] });
  await connectMidi(ctx, el);
  await play(); tick(14700);
  assert.equal(P.turn, null);
  assert.equal(el('stage').dataset.preview, 'true');
  const announced = degrees(el);
  assert.equal(announced.length, 5);
  tick(500);
  assert.deepEqual(degrees(el), announced);
  assert.equal(P.judge.events.length, 5);
  const events = P.judge.events;
  tick(1000);
  assert.equal(P.turn, null);
  assert.equal(P.judge.events, events);
  assert.ok(P.sess.n > 0);
});

test('El canvi de tempo reajusta la veu solista i tallar-la manté la marimba', async () => {
  for (const voice of ['guitar', 'piano', 'sax', 'trumpet']) {
    const { ctx, tick, sounds } = setup({}, 48000, undefined, true);
    const audio = ctx.AudioEngine;
    await audio.ensure();
    audio.start(120, () => {}, 0);
    const notes = [60, 63, 67].map((midi, offset) => ({ midi, offset, duration: 1, velocity: 0.75 }));
    audio.scheduleSolo(voice, notes, 0, 0.5);
    const first = sounds.find(x => x.f === audio.mtof(60)), end = first.end;
    tick(250);
    audio.retime(120, 60, []);
    assert.ok(Math.abs(first.end - end - 0.25) < 1e-8);
    tick(400);
    const second = sounds.find(x => x.f === audio.mtof(63));
    assert.equal(second.t, 0.75);
    audio.schedulePermutation(0, [0], [{ start: 0.75, end: 1 }]);
    const guide = sounds.filter(x => x.f === audio.mtof(60)).at(-1);
    audio.cutSolo();
    assert.equal(second.end, 0.65);
    assert.equal(guide.end, 1);
    tick(2000);
    assert.equal(sounds.filter(x => x.f === audio.mtof(67)).length, 0);
    audio.stop(); audio.cut();
  }
});

test('L’ajuda de la disminuïda mostra quatre parelles per sentit només quan està oberta', () => {
  const { ctx, el, set } = setup({ ...melody, source: 'prog', prog: 'custom', custom: 'C7', hints: 'always' });
  ctx.crypto = { getRandomValues: bytes => bytes.fill(2) };
  set('mode', 'scale');
  const staff = () => el('staff').innerHTML;
  for (const clef of ['treble', 'bass']) {
    set('clef', clef);
    const staves = staff().match(/<svg.*?<\/svg>/g);
    assert.equal(staves.length, 2);
    assert.match(staves[0], /Ascendent · C → D♭, D♯ → E, F♯ → G, A → B♭/);
    assert.match(staves[1], /Descendent · C → B♭, A → G, F♯ → E, D♯ → D♭/);
    for (const [i, svg] of staves.entries()) {
      const heads = [...svg.matchAll(/<ellipse cx="([\d.]+)" cy="([\d.]+)"/g)];
      assert.equal(heads.length, 8);
      const onBeat = Array.from(svg.matchAll(/<g class="nh( passing)?">/g), m => !m[1]);
      assert.deepEqual(onBeat, Array.from({ length: 8 }, (_, j) => j % 2 !== i));
      const arrows = [...svg.matchAll(/class="pair-arrow" d="M([\d. ]+)C([\d. ]+)m/g)];
      assert.equal(arrows.length, 4);
      for (const [k, arrow] of arrows.entries()) {
        const [, from] = arrow[1].split(' ').map(Number);
        const [, arc1, , arc2, , to] = arrow[2].split(' ').map(Number);
        assert.ok(from > +heads[2 * k][2] && to > +heads[2 * k + 1][2]);
        assert.ok(Math.min(arc1, arc2) > Math.max(from, to));
      }
      for (let j = 1; j < heads.length; j++) {
        assert.ok(+heads[j][1] > +heads[j - 1][1]);
        assert.ok(i === 0 ? +heads[j][2] <= +heads[j - 1][2] : +heads[j][2] >= +heads[j - 1][2]);
      }
    }
    assert.deepEqual(Array.from(el('scale').innerHTML.matchAll(/class="ct">([^<]+)</g), m => m[1]), ['C', 'E', 'G', 'B♭']);
    set('hints', 'never');
    assert.doesNotMatch(staff(), /pair-arrow|ellipse/);
    set('hints', 'always');
  }
  set('custom', 'Dmaj7');
  assert.equal(staff().match(/<svg/g).length, 1);
  assert.doesNotMatch(staff(), /pair-arrow/);
});

test('En 5/4 el solista pot tocar les quatre parelles seguides de la disminuïda en pujar i en baixar', () => {
  const { ctx } = setup();
  const { Theory, Solo } = ctx;
  vm.runInContext('Math.random = () => 0.2', ctx);
  const state = Solo.phrase();
  state.direction = 1;
  const info = Theory.chordInfo(0, '7', () => 'dimHW');
  const opts = { instrument: 'guitar', info, transpose: 0, beat: 0, length: 5, beats: 5, groups: [3, 2], style: 'bossa', bpm: 120 };
  // Amb entrada a temps i sense salt entre parelles.
  vm.runInContext('Math.random = () => { Math.random = () => 0.95; return 0.2; }', ctx);
  const up = Solo.segment(state, { ...opts, bar: 0 });
  vm.runInContext('Math.random = () => 0.7', ctx);
  const down = Solo.segment(state, { ...opts, bar: 1 });
  assert.ok(info.tones.some(n => n.pc === up[0].midi % 12));
  assert.equal(up[0].offset, 0);
  assert.deepEqual(Array.from(up.slice(1), n => n.midi), [60, 61, 63, 64, 66, 67, 69, 70]);
  assert.deepEqual(Array.from(up.slice(1), n => n.offset), [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4]);
  assert.deepEqual(Array.from(down, n => n.midi), [72, 70, 69, 67, 66, 64, 63, 61]);
  assert.deepEqual(Array.from(down, n => n.offset), [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5]);
});

test('Les parelles del solista respecten l’escala, la transposició, el swing i el límit de l’acord', () => {
  const { ctx: { Theory, Solo } } = setup();
  const ascending = [[0, 1], [3, 4], [6, 7], [9, 10]];
  const descending = [[0, 10], [9, 7], [6, 4], [3, 1]];
  for (let pc = 0; pc < 12; pc++) for (const transpose of [0, 2, 9, 7]) {
    const info = Theory.chordInfo(pc, pc % 2 ? '7b9' : '7', () => 'dimHW');
    for (const instrument of Solo.instruments) for (const direction of [1, -1]) {
      for (let length = 1; length <= 12; length++) {
        let up = direction > 0 && length > 1;
        const bpm = length % 2 ? 150 : 220;
        const offbeat = bpm > 200 ? 0.52 : 0.55;
        const notes = Solo.segment({ ...Solo.phrase(), direction }, {
          instrument, info, transpose, bar: 3, beat: length === 1 ? 1 : 0, length, beats: Math.max(2, length),
          groups: [Math.max(2, length)], style: 'swing', bpm
        });
        assert.ok(notes.length >= 2);
        const relative = n => (n.midi + transpose - pc) % 12;
        assert.equal([0, 4, 7, 10].includes(relative(notes[0])), notes[0].offset === 0);
        const intro = Number((notes[0].offset === 0) === up);
        let end = intro ? notes[0].offset + notes[0].duration : 0;
        for (let i = intro; i < notes.length; i += 2) {
          if (!up && notes[i + 1].midi - notes[i].midi === -3) {
            // Una sola nota a temps dóna pas a l’anacrusa ascendent.
            const pivot = notes[i++];
            assert.ok(i >= intro + 3 && Number.isInteger(pivot.offset));
            assert.ok(pivot.offset >= end && pivot.duration > 0);
            assert.equal(notes[i].offset, pivot.offset + offbeat);
            end = pivot.offset + pivot.duration;
            up = true;
          }
          const a = notes[i], b = notes[i + 1];
          assert.ok((up ? ascending : descending).some(([x, y]) => relative(a) === x && relative(b) === y));
          assert.equal(b.midi - a.midi, up ? 1 : -2);
          const [weak, strong] = up ? [a, b] : [b, a];
          assert.equal(weak.offset, Math.floor(a.offset) + offbeat);
          assert.equal(strong.offset, Math.floor(a.offset) + Number(up));
          assert.ok(weak.velocity < strong.velocity);
          assert.ok(a.offset >= end && a.duration > 0 && b.duration > 0 && a.offset + a.duration <= b.offset);
          end = b.offset + b.duration;
        }
        assert.ok(end <= length - (length > 1 ? 0.75 : 0));
      }
    }
  }
});

test('El solista baixa per la bebop, amb sensible, setena menor i la novena de l’acord', () => {
  const { ctx } = setup();
  const { Theory, Solo } = ctx;
  // Triem vuit graus inicials. El segon sorteig deixa la baixada sense ornaments.
  vm.runInContext('Math.random = () => { const r = degree; degree = 0.95; return r; }', ctx);
  for (const q of ['7', '7b9']) for (let pc = 0; pc < 12; pc++) {
    const info = Theory.chordInfo(pc, q, () => 'bebop');
    const steps = [0, 11, 10, 9, 7, 5, 4, q === '7b9' ? 1 : 2];
    for (const instrument of Solo.instruments) for (const transpose of [0, 2, 9, 7]) {
      const [low, high] = Solo.range(instrument);
      for (let length = 1; length <= 12; length++) {
        const style = length % 3 ? 'swing' : 'bossa', bpm = length % 2 ? 150 : 220;
        const offbeat = style === 'bossa' ? 0.5 : bpm > 200 ? 0.52 : 0.55;
        const degree = (pc + length) % 8;
        ctx.degree = (degree + 0.5) / 8;
        const notes = Solo.segment({}, {
          instrument, info, transpose, bar: 3, beat: length === 1 ? 1 : 0, length,
          beats: Math.max(2, length), groups: [Math.max(2, length)], style, bpm
        });
        assert.ok(notes.length >= 2);
        const first = steps.indexOf((notes[0].midi + transpose - pc) % 12);
        if (length > 1) assert.equal(first, degree);
        assert.equal(notes[0].offset, first % 2 ? offbeat : 0);
        let end = 0;
        for (const [i, note] of notes.entries()) {
          assert.equal((note.midi + transpose - pc) % 12, steps[(first + i) % 8]);
          assert.equal(note.offset, Math.floor(note.offset) + ((first + i) % 2 ? offbeat : 0));
          assert.ok(!i || notes[i - 1].midi > note.midi);
          assert.ok(note.midi >= low && note.midi <= high);
          assert.ok(note.offset >= end && note.duration > 0);
          end = note.offset + note.duration;
        }
        assert.ok(end <= length - (length > 1 ? 0.75 : 0));
      }
    }
  }
});

test('El % manté una sola baixada bebop durant quatre compassos i el relleu en comença una altra', async () => {
  const { ctx, P, play, tick, stop, set, el } = setup({ ...melody, solo: 'guitar', source: 'prog',
    prog: 'custom', custom: 'C7 | % | % | %', keyMode: 'random', progKeys: [0], beats: 4, style: 'swing' });
  ctx.Solo.pickup = () => [];
  vm.runInContext('Math.random = () => 0.99', ctx);
  ctx.crypto = { getRandomValues: bytes => bytes.fill(1) };
  await set('mode', 'scale');
  set('hints', 'always');
  const announced = P.judge.ch.info;
  assert.equal(announced.scaleId, 'bebop');
  assert.match(el('staff').innerHTML, /Bebop/);
  ctx.crypto = { getRandomValues: bytes => bytes.fill(2) };
  const calls = [];
  ctx.AudioEngine.scheduleSolo = (_v, notes, t) => calls.push({ notes, t });
  await play(); tick(200);
  assert.equal(P.judge.ch.info, announced);
  tick(16000);
  assert.deepEqual(calls.map(c => c.t), [0.15, 2.15, 4.15, 6.15, 16.15]);
  const line = calls.slice(0, 4).flatMap(c => Array.from(c.notes, n => n.midi));
  assert.deepEqual(line.slice(0, 9), [74, 72, 71, 70, 69, 67, 65, 64, 62]);
  assert.ok(line.every((m, i) => !i || m < line[i - 1]));
  assert.equal(calls[4].notes[0].midi, 74);
  stop();
});

test('El solista intercala semicorxeres entre dues pulsacions i recupera el swing del motiu', () => {
  const { ctx } = setup();
  const { Solo, Theory } = ctx;
  vm.runInContext('Math.random = () => 0', ctx);
  const info = Theory.chordInfo(0, 'maj7');
  const bar = (state, index, bpm = 120, style = 'swing') => Solo.segment(state, {
    instrument: 'guitar', info, transpose: 0, bar: index, beat: 0, length: 4, beats: 4, groups: [4], style, bpm
  });
  const state = Solo.phrase();
  const line = bar(state, 0), fast = bar(Solo.phrase(), 0, 170);
  // El registre i el contorn determinen en quina pulsació hi cap el gir.
  const start = line.findIndex((n, i) => line[i + 1]?.offset - n.offset === 0.25);
  assert.ok(start >= 0);
  const beat = line[start].offset;
  assert.ok(Number.isInteger(beat));
  assert.deepEqual(Array.from(line.slice(start, start + 6), n => n.offset),
    [0, 0.25, 0.5, 0.75, 1, 1.55].map(x => beat + x));
  for (const i of [0, 1]) assert.equal(line[start + 4 * i].midi, fast.find(n => n.offset === beat + i).midi);
  for (const [i, n] of line.entries()) {
    assert.ok(n.midi >= 52 && n.midi <= 74 && info.scale.some(s => s.pc === n.midi % 12));
    assert.ok(n.duration > 0 && n.offset + n.duration <= (line[i + 1]?.offset ?? 4));
  }
  const hasRun = notes => notes.some((n, i) => i && n.offset - notes[i - 1].offset < 0.29);
  assert.ok(!hasRun(fast));
  assert.ok(!hasRun(bar(state, 1)));
  assert.ok(hasRun(bar(state, 2)));
  assert.ok(!hasRun(bar(state, 3)));
  assert.ok(!hasRun(bar(Solo.phrase(), 3)));
  vm.runInContext('Math.random = () => 0.25', ctx);
  assert.ok(hasRun(bar(Solo.phrase(), 0)));
  assert.ok(!hasRun(bar(Solo.phrase(), 0, 120, 'ballad')));
  assert.ok(!hasRun(bar(Solo.phrase(), 0, 160)));
});

test('Canviar l’ordre dels acords atura el so i la cua, també durant l’entrada, en pausa i a Fàcil', async () => {
  for (const [source, dest, mode, advance, countIn, paused] of [
    ['srs', 'prog', 'perm', 'tempo', false, false],
    ['prog', 'fourths', 'scale', 'tempo', true, false],
    ['fourths', 'random', 'arp', 'complete', false, false],
    ['random', 'srs', 'perm', 'tempo', false, true]
  ]) {
    const { ctx, el, set, play, tick, stop, S, P } = setup({ ...melody, mode, advance, source, skipCountIn: !countIn, solo: 'sax' });
    const audio = ctx.AudioEngine;
    let cuts = 0;
    const cut = audio.cut;
    audio.cut = (...args) => { cuts++; cut(...args); };
    await play(); tick(350);
    set('source', source);
    if (mode === 'scale') set('source', 'srs');
    assert.ok(P.playing);
    if (paused) el('b-play').onclick();
    const before = cuts;
    el('f-source').onclick({ target: { closest: () => ({ dataset: { v: dest } }) } });
    assert.ok(cuts > before);
    assert.deepEqual([S.source, P.sess.source, P.judge.source], [dest, dest, dest]);
    assert.deepEqual([P.playing, P.paused, audio.running(), P.turn, P.countIn], [false, false, false, null, 0]);
    const first = P.judge.ch;
    tick(5000);
    assert.equal(P.judge.ch, first);
    assert.equal(P.sess.n, 0);
    await play(); tick(countIn ? 2300 : 300);
    assert.equal(P.judge.ch, first);
    assert.ok(P.playing);
    stop();
  }
});

test('El canvi d’ordre conserva la puntuació anterior i cancel·la un Play pendent del navegador', async () => {
  const { ctx, set, P, onNote, play, tick } = setup({ ...melody, source: 'srs' });
  await play(); tick(200);
  for (const n of P.judge.targets) onNote(60 + n.pc, 'midi');
  set('source', 'prog');
  assert.equal(ctx.SRS.history.sessions[0].source, 'srs');
  assert.equal(ctx.SRS.history.sessions[0].pass, 1);
  assert.equal(P.sess.n, 0);
  let ready;
  ctx.AudioEngine.ensure = () => new Promise(resolve => { ready = resolve; });
  const pending = play();
  set('source', 'random');
  ready(); await pending; tick(2000);
  assert.equal(P.playing, false);
  assert.equal(ctx.AudioEngine.running(), false);
  assert.equal(P.judge.source, 'random');
});

test('El solista i el seu volum només estan disponibles a Escales, fins i tot amb una preferència desada', async () => {
  for (const mode of ['arp', 'perm']) {
    const { ctx, el, S, P, set, tick, play, stop } = setup({ ...melody, source: 'prog', mode, solo: 'trumpet' });
    const voices = [];
    ctx.AudioEngine.scheduleSolo = instrument => voices.push(instrument);
    function check(available) {
      assert.equal(el('solo-wrap').hidden, !available);
      assert.equal(el('f-solo').disabled, !available);
      assert.equal(el('f-articulation').disabled, !available);
      el('b-listen').onclick();
      assert.equal(el('quick-mixer').innerHTML.includes('data-k="solo"'), available);
      el('b-close-mix').onclick();
    }
    check(false);
    set('solo', 'piano');
    await play(); tick(2500);
    assert.equal(P.turn, null);
    assert.equal(P.judge.solo, false);
    assert.deepEqual(voices, []);
    await set('mode', 'scale'); tick(250);
    check(true);
    assert.equal(S.solo, 'trumpet');
    assert.deepEqual(voices, ['trumpet']);
    assert.equal(el('v-practicar').dataset.solo, 'true');
    tick(1000);
    assert.equal(el('stage').dataset.preview, 'true');
    assert.equal(el('v-practicar').dataset.solo, 'true');
    await set('mode', mode); tick(2500);
    check(false);
    assert.equal(el('v-practicar').dataset.solo, 'false');
    assert.equal(P.turn, null);
    assert.equal(P.judge.solo, false);
    assert.deepEqual(voices, ['trumpet']);
    stop();
  }
});

test('La roda personalitzada enllaça les dues tonalitats de la fila i tanca a l’última', async () => {
  const { ctx, play, tick, stop, S } = setup({ ...melody, mode: 'scale', solo: 'piano', source: 'prog',
    prog: 'custom', beats: 4, bpm: 120, skipCountIn: true, keyMode: 'random', progKeys: [2] });
  assert.match(S.custom, /^Em7 A7/);
  const calls = [];
  const segment = ctx.Solo.segment;
  ctx.Solo.segment = (state, opts) => {
    const notes = segment(state, opts);
    calls.push([opts.info.pc, opts.turnLeft, !!state.closed, notes]);
    return notes;
  };
  await play(); tick(7900);
  assert.deepEqual(calls.map(c => c.slice(0, 3)), [
    [4, 16, false], [9, 14, false], [2, 12, false], [2, 8, false], [7, 6, false], [0, 4, true]
  ]);
  const dMajor = calls[2][3], dMinor = calls[3][3];
  assert.ok(dMajor.at(-1).offset >= 3);
  assert.ok(Math.abs(dMajor.at(-1).midi - dMinor[0].midi) <= 2);
  stop();
});

test('El V guia la resolució cap a la fonamental o la tercera del I major o menor en totes les tonalitats', () => {
  const { ctx: { Theory, Solo } } = setup();
  for (const instrument of Solo.instruments) for (let key = 0; key < 12; key++) {
    for (const transpose of [0, 2, 9, 7]) for (const q of ['maj7', 'mMaj7']) {
      const phrase = Solo.phrase();
      const tonic = Theory.chordInfo(key, q);
      const dominant = Theory.chordInfo((key + 7) % 12, q === 'maj7' ? '7' : '7b9');
      const opts = { instrument, transpose, beat: 0, beats: 4, length: 4, groups: [4], style: 'swing', bpm: 120 };
      const v = Solo.segment(phrase, { ...opts, bar: 1, info: dominant, next: tonic });
      const i = Solo.segment(phrase, { ...opts, bar: 2, info: tonic, remaining: 8 });
      const end = Solo.segment(phrase, { ...opts, bar: 3, info: tonic });
      const prior = v.at(-1).midi;
      const degree = (prior + transpose - key + 12) % 12;
      assert.ok(degree === 11 || degree === 5);
      assert.equal(i[0].midi - prior, degree === 11 ? 1 : q === 'maj7' ? -1 : -2);
      assert.equal(i[0].offset, 0);
      assert.ok(i.length + end.length <= 3);
      assert.ok(end.length <= 1);
      const last = end[0] ?? i.at(-1);
      assert.ok(tonic.tones.slice(0, 2).some(n => n.pc === (last.midi + transpose) % 12));
      if (end.length) {
        assert.equal(last.offset, 0);
        assert.equal(last.midi, i.at(-1).midi - 2);
        assert.ok(last.duration <= 2);
      }
    }
  }
});

test('El ii–V–I tanca al tercer compàs o resol al quart sense reiniciar el motiu ni tallar l’acompanyament', async () => {
  for (const [prog, random] of [['ii-V-I', 0.9], ['ii-V-i', 0], ['custom', 0]]) {
    const { ctx, play, tick, stop, P, set } = setup({ ...melody, solo: 'piano', source: 'prog', prog,
      custom: 'Dm7 | G7 | Cmaj7 | Cmaj7', style: 'swing' });
    const a = ctx.AudioEngine, solos = [], chords = [], guides = [];
    ctx.crypto = { getRandomValues: bytes => bytes.fill(0) };
    vm.runInContext('Math.random = () => ' + random, ctx);
    await set('mode', 'scale');
    a.scheduleSolo = (_, notes, t) => solos.push({ notes, t });
    a.scheduleChord = (_s, _i, root, _n, beats) => chords.push([root, beats]);
    a.schedulePermutation = (_r, _s, events) => guides.push(events[0].start);
    await play(); tick(8300);
    assert.deepEqual(chords.slice(0, 3), [[2, 4], [7, 4], [0, prog === 'custom' ? 4 : 8]]);
    assert.equal(solos[2].t, 4.15);
    assert.equal(solos.length, random ? 3 : 4);
    if (!random) {
      assert.equal(solos[3].notes.length, 1);
      assert.equal(solos[3].t, 6.15);
      assert.equal(solos[3].notes[0].midi % 12, 0);
    }
    assert.deepEqual(guides, []);
    assert.equal(P.turn.index, 4);
    assert.equal(P.sess.n, 0);
    stop();
  }
});

// El simulador intercepta només les peticions als bancs del mateix projecte.
function soloBank(url) {
  assert.match(url, /^assets\/(solo\/(sax|alto|trumpet|piano|jazz-guitar|club|rhodes)|backing\/(bass|drums))\.sf2\?v=\d+$/);
  const bytes = fs.readFileSync(path.join(__dirname, '..', url.split('?')[0]));
  return { ok: true, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) };
}

test('El solista enregistrat carrega els sons en reproduir i recorda la veu', async () => {
  const { ctx, el, set, play, tick, stop, P, storage } = setup({ ...melody, mode: 'scale', source: 'prog' });
  const requested = [], notes = [];
  ctx.fetch = async url => { requested.push(url); return soloBank(url); };
  const audio = await ctx.AudioEngine.ensure();
  const original = audio.createBufferSource.bind(audio);
  audio.createBufferSource = () => {
    const source = original();
    notes.push(source);
    return source;
  };
  set('solo', 'sample-sax');
  assert.equal(requested.length, 0);
  await play();
  tick(1800);
  assert.equal(P.turn.instrument, 'sample-sax');
  assert.equal(requested.length, 4);
  assert.equal(new Set(requested).size, 4);
  assert.ok(notes.some(s => s.loop && s.playbackRate.value > 0));
  assert.match(el('cardinfo').textContent, /Saxo 1\/4/);
  tick(7000);
  assert.equal(P.turn.index, 4);
  stop();
  set('solo', 'off');
  const reload = setup({}, 48000, storage);
  reload.el('solo-enabled').change({ target: { checked: true } });
  assert.equal(reload.S.solo, 'sample-sax');
});

test('Aturar una càrrega pendent o canviar la veu impedeix que comenci la roda anterior', async () => {
  const { ctx, set, play, P, el, stop } = setup({ ...melody, mode: 'scale', solo: 'sample-piano' });
  let finish;
  const started = new Promise(resolve => {
    ctx.fetch = url => url.includes('/piano.') ?
      new Promise(done => { finish = () => done(soloBank(url)); resolve(); }) : Promise.resolve(soloBank(url));
  });
  const wait = play();
  await started;
  assert.equal(el('b-stop').disabled, false);
  assert.equal(P.playing, false);
  set('solo', 'guitar');
  finish();
  await wait;
  assert.equal(P.playing, false);
  assert.equal(el('b-stop').disabled, true);
  set('solo', 'sample-trumpet');
  ctx.fetch = async () => ({ ok: false });
  await play();
  assert.equal(P.playing, false);
  assert.equal(el('toast').textContent, ctx.I18N.ca['solo.retry']);
  ctx.fetch = async url => soloBank(url);
  await play();
  assert.equal(P.playing, true);
  stop();
});

test('Un so local accepta una nota amb altura editable i no es desa en recarregar', async () => {
  const { ctx, el, set, play, P, storage } = setup({ ...melody, mode: 'scale' });
  set('solo', 'local');
  assert.equal(el('solo-local').hidden, false);
  await play();
  assert.equal(P.playing, false);
  const data = new Float32Array(1500);
  data[403] = 0.1;
  const buffer = { duration: 1.5, sampleRate: 1000, numberOfChannels: 1, length: data.length, getChannelData: () => data };
  ctx.AudioEngine.ctx().decodeAudioData = async () => buffer;
  const open = file => el('solo-file').onchange({ target: { files: [file] } });
  const example = { name: 'Flauta_Bb3.wav', size: 100, arrayBuffer: async () => new ArrayBuffer(100) };
  await open(example);
  assert.equal(el('solo-root').value, '58');
  assert.equal(el('solo-preset-wrap').hidden, true);
  assert.equal(ctx.Samples.get('local')(70).rate, 2);
  assert.equal(ctx.Samples.get('local')(70).start, 0.4);
  assert.ok(Math.abs(ctx.Samples.get('local')(70).gain - 6.5) < 0.001);
  el('solo-root').onchange({ target: { value: '69' } });
  assert.equal(ctx.Samples.get('local')(57).rate, 0.5);
  await open({ ...example, size: 10 * 1024 * 1024 });
  assert.equal(el('solo-status').textContent, ctx.I18N.ca['solo.badFile']);
  assert.ok(!storage.get('rc2.settings').includes(example.name));
  const reload = setup({}, 48000, storage);
  assert.equal(reload.S.solo, 'off');
  assert.equal(reload.ctx.Samples.current(), null);
});

test('L’obertura d’un banc SF2 local no requereix cap petició de xarxa', async () => {
  const { ctx, set, el } = setup({ ...melody, mode: 'scale' });
  set('solo', 'local');
  const file = { name: 'so propi.SF2', size: 1000000, ...soloBank('assets/solo/jazz-guitar.sf2?v=1') };
  await el('solo-file').onchange({ target: { files: [file] } });
  assert.equal(el('solo-preset-wrap').hidden, false);
  assert.match(el('solo-preset').innerHTML, /FreePats Jazz/);
  assert.equal(el('solo-root-wrap').hidden, true);
  assert.ok(ctx.Samples.get('local')(67, 0.75).rate > 0);
  set('mode', 'perm');
  assert.equal(el('solo-wrap').hidden, true);
});

test('Canviar d’instrument dins d’un banc atura el torn i permet recuperar-se d’una veu incompatible', async () => {
  const { ctx, el, set, play, P } = setup({ ...melody, mode: 'scale' });
  set('solo', 'local');
  ctx.SoundFont.open = () => ({
    presets: ['<absent>', 'Segona veu'].map((name, program) => ({ name, program, bank: 0 })),
    instrument(_ctx, index) {
      const note = Object.assign(() => ({ rate: 1 }), { supports: n => !!index && n === 66 });
      return note;
    }
  });
  const file = { name: 'banc.sf2', size: 12, arrayBuffer: async () => new ArrayBuffer(12) };
  await el('solo-file').onchange({ target: { files: [file] } });
  assert.match(el('solo-preset').innerHTML, /&lt;absent&gt;/);
  assert.equal(el('solo-status').textContent, ctx.I18N.ca['solo.badPreset']);
  assert.ok(!ctx.Samples.get('local'));
  el('solo-preset').onchange({ target: { value: '1' } });
  assert.ok(ctx.Samples.get('local'));
  assert.ok(ctx.Samples.get('local').supports(66, 0.8));
  ctx.fetch = async url => soloBank(url);
  await play();
  assert.ok(P.playing);
  el('solo-preset').onchange({ target: { value: '0' } });
  assert.ok(!P.playing);
});

test('El canvi de mode en marxa espera el banc i no inicia cap solista fora d’Escales', async () => {
  const { ctx, set, play, P, stop, tick } = setup({ ...melody, source: 'prog', solo: 'sample-jazz-guitar' });
  let calls = 0;
  ctx.fetch = async url => { calls++; return soloBank(url); };
  ctx.AudioEngine.scheduleSolo = () => {};
  await play();
  assert.equal(calls, 0);
  set('mode', 'scale');
  await new Promise(resolve => setImmediate(resolve));
  tick(200);
  assert.equal(calls, 4);
  assert.equal(P.turn.instrument, 'sample-jazz-guitar');
  set('mode', 'arp');
  tick(200);
  assert.equal(P.turn, null);
  assert.equal(P.st.band, null);
  stop();
});

test('El registre d’una nota local guia el fraseig i es conserva en corregir l’altura de la mostra', async () => {
  const { ctx, el, set, play, P, tick } = setup({ ...melody, mode: 'scale' });
  set('solo', 'local');
  assert.equal(el('solo-range-wrap').hidden, true);
  const audio = await ctx.AudioEngine.ensure();
  audio.decodeAudioData = async () => ({
    duration: 0.1, sampleRate: 1000, numberOfChannels: 1, length: 100,
    getChannelData: () => new Float32Array(100).fill(0.1)
  });
  const load = name => el('solo-file').onchange({ target: { files: [{ name, size: 12, arrayBuffer: async () => new ArrayBuffer(12) }] } });
  await load('Saxo_tenor_C4.wav');
  assert.equal(el('solo-range-wrap').hidden, false);
  assert.equal(el('solo-range').value, 'sax');
  assert.match(el('solo-range').innerHTML, /Saxo tenor · B♭2–B♭4/);
  assert.equal(ctx.Samples.base('local'), 'sax');
  const instruments = [];
  ctx.Solo.segment = (_state, opts) => { instruments.push(opts.instrument); return []; };
  ctx.fetch = async url => soloBank(url);
  await play();
  tick(200);
  assert.deepEqual(instruments, ['sax']);
  assert.match(el('cardinfo').textContent, /Solista 1\/4/);
  assert.ok(P.st.band.bass && P.st.band.keys && P.st.band.drums);
  el('solo-range').onchange({ target: { value: 'piano' } });
  assert.equal(P.playing, false);
  el('solo-root').onchange({ target: { value: '69' } });
  assert.equal(ctx.Samples.base('local'), 'piano');
  assert.equal(ctx.Samples.get('local')(69).rate, 1);
  set('lang', 'en');
  assert.match(el('solo-range').innerHTML, /Tenor sax/);
  assert.equal(el('solo-range').value, 'piano');
  await load('nota_A4.wav');
  assert.equal(el('solo-range').value, 'guitar');
});

test('El registre del banc SF2 depèn del nom de la veu i es pot corregir encara que falti cobertura', async () => {
  const { ctx, el, set } = setup({ ...melody, mode: 'scale' });
  set('solo', 'local');
  ctx.SoundFont.open = () => ({
    presets: ['Tenor Sax', 'Sense nom', 'Trompeta'].map(name => ({ name, bank: 0, program: 66 })),
    instrument: () => Object.assign(() => ({}), { supports: n => n === 49 })
  });
  const file = { name: 'banc.sf2', size: 12, arrayBuffer: async () => new ArrayBuffer(12) };
  await el('solo-file').onchange({ target: { files: [file] } });
  assert.equal(el('solo-range').value, 'sax');
  assert.ok(ctx.Samples.get('local').supports(49, 0.8));
  el('solo-preset').onchange({ target: { value: '1' } });
  assert.equal(el('solo-range').value, 'guitar');
  assert.ok(!ctx.Samples.get('local'));
  el('solo-range').onchange({ target: { value: 'sax' } });
  assert.ok(ctx.Samples.get('local'));
  assert.equal(el('solo-preset').value, '1');
  el('solo-preset').onchange({ target: { value: '2' } });
  assert.equal(el('solo-range').value, 'trumpet');
  set('solo', 'sample-sax');
  assert.equal(el('solo-local').hidden, true);
});

test('La banda enregistrada segueix els dos torns en els cinc estils i comparteix el piano de club', async () => {
  for (const style of ['swing', 'ballad', 'bossa', 'reggae', 'simple']) {
    const { ctx, P, sounds, tick, play, stop, set } = setup({
      ...melody, style, source: 'prog', mode: 'scale', solo: 'sample-club', prog: 'custom', custom: 'Dm7 G7 | Cmaj7 | Fmaj7 | G7'
    });
    const requested = [], hits = [];
    ctx.fetch = async url => { requested.push(url); return soloBank(url); };
    const A = ctx.AudioEngine, audio = await A.ensure();
    const create = audio.createBufferSource.bind(audio);
    audio.createBufferSource = () => {
      const node = create();
      hits.push(node);
      return node;
    };
    await play();
    assert.equal(requested.length, 3);
    const band = P.st.band;
    assert.equal(band.keys, ctx.Samples.get('sample-club'));
    const buffers = (play, notes) => new Set(notes.flatMap(n => [0.1, 0.4, 0.6, 0.8, 1].map(v => play(n, v)?.buffer)));
    const pools = {
      bass: buffers(band.bass, Array.from({ length: 32 }, (_, i) => 24 + i)),
      keys: buffers(band.keys, Array.from({ length: 24 }, (_, i) => 48 + i)),
      drums: buffers(band.drums, [36, 37, 38, 40, 42, 51, 82])
    };
    for (const turn of [0, 1]) {
      hits.length = 0;
      tick(turn ? 8000 : 8100);
      assert.equal(P.st.band, band);
      assert.equal(!!P.turn.phrase, !turn);
      for (const [bus, bank] of Object.entries(pools)) {
        assert.ok(hits.some(n => bank.has(n.buffer) && n.playbackRate.value > 0), [style, turn, bus].join(' '));
      }
      assert.equal(sounds.some(n => n.f), false, style);
    }
    stop();
    set('solo', 'guitar');
    await play();
    tick(500);
    assert.equal(P.st.band, null);
    assert.ok(sounds.some(n => n.f));
    stop();
  }
});

test('El compte espera la bateria encara que el solista ja estigui a punt i es pot reintentar', async () => {
  const { ctx, P, el, play, stop } = setup({ ...melody, mode: 'scale', solo: 'sample-rhodes' });
  const calls = [];
  let failed = false;
  ctx.fetch = async url => {
    calls.push(url);
    if (!failed && url.includes('drums.sf2')) { failed = true; return { ok: false }; }
    return soloBank(url);
  };
  assert.equal(calls.length, 0);
  assert.equal(ctx.Samples.base('sample-rhodes'), 'piano');
  assert.equal(ctx.Samples.base('sample-jazz-guitar'), 'guitar');
  await play();
  assert.ok(!P.playing && !P.starting);
  assert.equal(el('toast').textContent, ctx.I18N.ca['solo.retry']);
  await play();
  assert.ok(P.playing && P.st.band.drums);
  assert.equal(calls.length, 5);
  assert.match(calls[4], /drums\.sf2/);
  stop();
});

test('El clic del mesclador només regula la roda i el compte inicial segueix el volum general', async () => {
  const { ctx, play, tick, stop, S } = setup({ ...melody, skipCountIn: false, mode: 'arp', vol: { click: 0, master: 0.4 } });
  const targets = new Map(), hits = [];
  const proto = ctx.AudioContext.prototype, create = proto.createGain;
  proto.createGain = function () {
    const node = create.call(this);
    node.connect = function (dest) { targets.set(this, dest); };
    return node;
  };
  const make = proto.createBufferSource;
  proto.createBufferSource = function () {
    const source = make.call(this);
    hits.push(source);
    return source;
  };
  const dest = node => targets.get(node);
  await play();
  tick(1900);
  assert.equal(hits.length, 4);
  const input = dest(dest(hits[0]));
  assert.ok(hits.every(hit => dest(dest(hit)) === input));
  assert.equal(input.gain.value, 0.6 * 1.1);
  assert.equal(dest(input).gain.value, 0.4);
  tick(400);
  const click = hits.slice(4).find(hit => hit.buffer === hits[0].buffer);
  const channel = dest(dest(dest(click)));
  assert.equal(channel.gain.value, 0);
  ctx.AudioEngine.applyVolumes({ ...S.vol, click: 1, master: 0.2 });
  assert.equal(channel.gain.value, 1.1);
  assert.equal(input.gain.value, 0.6 * 1.1);
  assert.equal(dest(input).gain.value, 0.2);
  stop();
});

test('El buf dels vents sosté la nota amb oscil·lacions petites i s’apaga abans del tall', async () => {
  const { ctx, el } = setup({ ...melody, mode: 'scale' });
  ctx.fetch = async url => soloBank(url);
  vm.runInContext('Math.random = () => 0.6', ctx);
  const A = ctx.AudioEngine, audio = await A.ensure();
  const create = audio.createGain.bind(audio), envelopes = [];
  audio.createGain = () => {
    const node = create(), targets = [];
    node.gain.setTargetAtTime = (v, t, release) => targets.push({ v, t, release });
    envelopes.push(targets);
    return node;
  };
  for (const id of ['sax', 'trumpet', 'sample-sax', 'sample-trumpet', 'sample-alto']) {
    await ctx.Samples.prepare(audio, id);
    const midi = ctx.Solo.preview(ctx.Samples.base(id));
    const note = duration => {
      envelopes.length = 0;
      A.scheduleSolo(id, [{ midi, duration, offset: 0 }], 0, 0.5);
      return envelopes.find(curve => curve.length > 3 && curve.every(p => p.v > 0.5 && p.v < 1.3));
    };
    assert.equal(note(0.25), undefined);
    const curve = note(2);
    assert.ok(curve, id);
    assert.ok(curve.some((p, i) => i && p.v > curve[i - 1].v), id);
    const last = curve[curve.length - 1];
    assert.ok(last.v >= 0.61 && last.v <= 0.79 && last.t >= 0.8 && last.t < 1, id);
    assert.ok(envelopes.some(env => env.some(p => p.t === 1 && p.v < 0.001 && p.release < 0.02)), id);
  }
  assert.match(el('f-solo').innerHTML, /Weresax/);
  assert.doesNotMatch(el('f-solo').innerHTML, /Bear Sax/);
  assert.doesNotMatch(el('f-solo').innerHTML, /value="(alto|baritone)"/);
});

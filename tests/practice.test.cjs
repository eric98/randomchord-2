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
function setup(settings = {}, sampleRate = 48000, storage = new Map([['rc2.settings', JSON.stringify(settings)]])) {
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
      focus() { document.activeElement = this; },
      addEventListener(k, fn) { this[k === 'close' ? 'onclose' : k] = fn; },
      showModal() { this.open = true; }, close() { this.open = false; this.onclose?.(); }
    });
  }
  const el = name => { assert.ok(elements.has(name), 'Element absent: ' + name); return elements.get(name); };
  const document = {
    createElement: tag => ({ tagName: tag.toUpperCase(), className: '' }),
    body: { dataset: {}, classList: { toggle() {} } }, documentElement: {}, addEventListener(k, fn) { this[k] = fn; },
    querySelector: s => s === 'dialog[open]' ? null : el(s.slice(1).split(' ')[0]),
    querySelectorAll: s => s === '.view' ? ['v-practicar', 'v-progreso', 'v-ajustes'].map(el) : []
  };
  const param = () => ({ cancelScheduledValues() {}, setValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {} });
  class AudioContext {
    sampleRate = sampleRate;
    state = 'running';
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
    createBufferSource() {
      let note;
      return { ...this.createGain(), start(t) { note = { t }; sounds.push(note); }, stop() { note.end = time / 1000; } };
    }
    createMediaStreamSource() { return this.createGain(); }
    createAnalyser() {
      return { getFloatTimeDomainData(buf) {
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
  for (const [, file] of html.matchAll(/<script src="([^"]+)"/g)) vm.runInContext(read(file.split("?")[0]), ctx, { filename: file });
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

const fixed = { quals: ['maj7'], roots: [0], advance: 'complete', hints: 'never', welcomed: true };

test('Arrencada en català, migració i canvi d’idioma persistent', () => {
  const { ctx, S, el, set, storage } = setup();
  assert.equal(S.mode, 'arp');
  assert.equal(ctx.document.documentElement.lang, 'ca');
  assert.equal(el('dlg-welcome').open, true);
  assert.equal(setup({ lang: 'es', v: 2, bpm: 105 }).S.lang, 'ca');
  for (const dict of Object.values(ctx.I18N)) {
    assert.deepEqual(Object.keys(dict).sort(), Object.keys(ctx.I18N.ca).sort());
    for (const [, k] of html.matchAll(/data-(?:i18n|title|aria)="([^"]+)"/g)) assert.ok(dict[k], k);
  }
  for (const [, k, text] of html.matchAll(/data-i18n="([^"]+)">([^<]+)/g)) assert.equal(text, ctx.I18N.ca[k], k);
  set('lang', 'en');
  assert.equal(setup(JSON.parse(storage.get('rc2.settings'))).S.lang, 'en');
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
  for (const m of [58, 62, 65, 69]) onNote(m, 'midi');
  assert.equal(P.judge.hit.size, 4);
  stop();
  assert.equal(ctx.SRS.history.sessions[0].assisted, 1);
  assert.equal(ctx.SRS.get('arp', 'maj7', 0).box, 1);
});

test('Cada estil programa àudio i avança sobre la roda ii–V–I', async () => {
  for (const style of ['swing', 'bossa', 'reggae', 'ballad', 'simple', 'pad', 'click']) {
    const { play, stop, P, tick, sounds } = setup({ ...fixed, source: 'prog', advance: 'tempo', style, countIn: false, bpm: 120 });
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

test('La benvinguda permet provar el micròfon, desar l’afinació i tornar-hi des de l’ajuda', async () => {
  const { ctx, el, S, storage } = setup();
  assert.equal(ctx.micOptions, undefined);
  assert.equal(el('w-mic')['aria-pressed'], 'false');
  await el('w-mic').onclick();
  assert.equal(el('w-mic').textContent, ctx.I18N.ca['mic.off']);
  assert.equal(el('b-mic')['aria-pressed'], 'true');
  await el('w-mic').onclick();
  assert.equal(ctx.Pitch.on, false);
  el('w-instr').onclick({ target: { closest: () => ({ dataset: { v: 'Bb' } }) } });
  assert.equal(S.instr, 'Bb');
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

test('La benvinguda i Configuració comparteixen la connexió MIDI i els avisos', async () => {
  const { ctx, el } = setup();
  await el('w-midi').onclick();
  assert.equal(el('w-midi-res').textContent, ctx.I18N.ca['s.midino']);
  ctx.navigator.requestMIDIAccess = async () => { throw new Error(); };
  await el('w-midi').onclick();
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
  const { P, play, tick, ctx, onNote, stop } = setup({ ...fixed, roots: [0, 2, 4, 5, 7, 9], advance: 'tempo', countIn: false, bpm: 120, beats: 2 });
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
  const { P, play, tick, el, set } = setup({ ...fixed, source: 'prog', advance: 'tempo', countIn: false, bpm: 120 });
  await play();
  tick(400); // mig temps a 120 bpm, després queden 3,5 temps a 80 bpm
  for (let i = 0; i < 40; i++) el('b-slower').onclick();
  set('style', 'bossa');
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
  assert.equal(P.st.style, 'bossa');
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
  assert.deepEqual(Array.from(P.line, c => [c.pc, c.q, c.beats]), [[2, 'm7', 2], [7, '7', 2], [0, 'maj7', 4]]);
});

test('El volum general puja al 95 % una sola vegada i conserva la mescla personalitzada', () => {
  assert.equal(setup().S.vol.master, 0.95);
  const old = { v: 3, lang: 'en', vol: { master: 0.85, keys: 0.3 } };
  const migrated = setup(old);
  assert.equal(migrated.S.vol.master, 0.95);
  assert.equal(migrated.S.vol.keys, 0.3);
  assert.equal(migrated.S.lang, 'en');
  assert.equal(setup({ ...old, vol: { master: 0.5 } }).S.vol.master, 0.5);
  assert.equal(setup({ ...old, v: 4 }).S.vol.master, 0.85);
});

test('El selector únic ofereix de 2 a 12 temps i l’acord canvia al temps correcte', async () => {
  for (const beats of [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
    const { P, S, el, play, tick } = setup({ ...fixed, advance: 'tempo', countIn: false, bpm: 120 });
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
const melody = { ...fixed, mode: 'perm', advance: 'tempo', countIn: false, bpm: 120, style: 'click', click: 'off' };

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
    prog: 'custom', custom: 'Cmaj7 A7 Dm7 G7', notation: 'letters' });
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
  assert.equal(el('degs-wrap').hidden, false);
  el('b-close-panel').onclick();
  assert.equal(el('panel').open, false);
  el('quick-mode').onchange({ target: { value: 'scale' } });
  assert.equal(el('quick-mode').value, 'scale');
  assert.equal(el('listening').hidden, true);
  assert.equal(el('perm-voice').hidden, true);
  el('quick-mode').onchange({ target: { value: 'perm' } });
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
  const { P, el, skip } = setup({ ...melody, source: 'prog', prog: 'custom', custom: 'Cmaj7 A7 Dm7 G7 Fmaj7 Em7' });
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

const sharedBars = { ...melody, source: 'prog', prog: 'custom', custom: 'Dm7 G7 | Cmaj7 | Cm7 F7 | Bbmaj7' };

test('La cadena per tons desapareix del selector i una preferència antiga recupera el ii–V–I', () => {
  const { ctx, el, S, P, storage } = setup({ ...sharedBars, v: 8, prog: 'ii-V-down' });
  assert.equal(S.prog, 'ii-V-I');
  assert.equal(JSON.parse(storage.get('rc2.settings')).prog, S.prog);
  assert.equal(ctx.Theory.PROGS['ii-V-down'], undefined);
  assert.doesNotMatch(el('f-prog').innerHTML, /ii-V-down|Cadena/);
  assert.deepEqual(Array.from(P.line, c => c.pc), [2, 7, 0]);
  assert.deepEqual(chartRoots(el), ['D', 'G', 'C', '']);
});

test('El cicle per trítons deixa dues caselles buides i canvia de tonalitat en tornar a l’esquerra', () => {
  const { el, skip, P } = setup({ ...sharedBars, prog: 'thirds', keyMode: 'cycle' });
  for (let i = 0; i < 12; i++) {
    const index = i % 6;
    assert.equal(P.judge.ch.key, i < 6 ? 0 : 5);
    assert.equal(chartCells(el).findIndex(cell => cell.includes('aria-current')), index % 4);
    assert.equal(chartCells(el).filter(Boolean).length, index < 4 ? 4 : 2);
    assert.match(currentSymbol(el), new RegExp('>' + P.judge.ch.info.rootName + '<'));
    skip();
  }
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
  const { ctx, el, play, P, tick, onNote, sounds } = setup({ ...sharedBars, style: 'simple', click: 'always', anticipation: 'off' });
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
  const { P, set, play, tick, ctx } = setup({ ...sharedBars, custom: 'Dm7 G7 | Cm7 F7', beats: 5, countIn: true, click: 'always' });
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
    const { P, el, play, tick, sounds } = setup({ ...melody, source: 'prog', prog: 'custom',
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

// Amb el clic apagat només sonen la fonamental i el parcial agut de cada cop de marimba.
const fundamentals = sounds => sounds.filter((_, i) => i % 2 === 0);
const starts = sounds => fundamentals(sounds).map(note => Math.round(note.t * 1000));

test('Els dos modes comparteixen graus i es recuperen els ajustos antics', () => {
  for (const mode of ['guide', 'target', 'tens', 'order']) {
    const { S, el, ctx } = setup({ ...fixed, mode, v: 4, permDegs: [1, 3, 5, 7, 9] });
    assert.equal(S.mode, 'arp');
    assert.deepEqual(Array.from(S.permDegs), [1, 3, 5, 7]);
    ctx.location.hash = '#progres'; ctx.hashchange();
    assert.deepEqual(Array.from(el('quick-mode').innerHTML.matchAll(/value="([^"]+)"/g), m => m[1]), ['arp', 'perm', 'scale']);
    assert.deepEqual(Array.from(el('g-mode').innerHTML.matchAll(/data-v="([^"]+)"/g), m => m[1]), ['arp', 'perm']);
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
  const { play, tick, ctx, el, sounds, P, onNote } = setup({ ...melody, anticipation: 'off' });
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
  ctx.frequency = ctx.AudioEngine.mtof(58 + a.pc);
  tick(120);
  assert.equal(P.judge.hit.has(a.label), true);
  assert.deepEqual(hits(el), [String(a.deg)]);
  ctx.frequency = 0; tick(340); // La segona nota arriba durant l’anticipació.
  ctx.frequency = ctx.AudioEngine.mtof(58 + b.pc);
  tick(120);
  assert.equal(el('stage').dataset.preview, 'true');
  assert.equal(el('chord-guide').dataset.step, undefined);
  assert.equal(P.judge.hit.has(b.label), true);
  await el('b-mic').onclick();
});

test('Tots els graus puntuen encara que la marimba es talli, fins i tot al límit de l’acord', async () => {
  const { P, play, tick, el, onNote, set } = setup({ ...melody, beats: 2, permDegs: [1, 3, 5, 7, 9, 11, 13] });
  assert.ok(el('chord-guide').children.every(c => c.className !== 'omitted'));
  assert.equal(degrees(el).length, P.judge.targets.length);
  await play(); tick(160);
  const first = P.judge;
  assert.equal(first.events.length, 4);
  assert.equal(first.targets.length, 7);
  for (const tone of first.targets.slice(0, -1)) onNote(60 + tone.pc, 'midi');
  set('permDegs', [3, 5, 7]);
  assert.equal(P.judge, first);
  tick(1040);
  onNote(60 + first.targets.at(-1).pc, 'mic', 0.06); // inici a 1140 ms, canvi a 1150 ms
  assert.ok(first.done);
  assert.equal(P.judge.hit.size, 0);
  tick(120);
  assert.equal(P.sess.pass, 1);
  assert.equal(P.sess.notesTotal, 7);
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
  const { P, play, tick, el, onNote, sounds } = setup({ ...melody, permVoice: false });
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

test('La marimba toca la permutació en corxeres, transposada, i no dona punts', async () => {
  const { P, el, play, tick, sounds, ctx } = setup({ ...melody, instr: 'Bb' });
  assert.equal(el('perm-enabled').checked, true);
  await play(); tick(1000);
  assert.deepEqual(starts(sounds), [150, 400, 650, 900]);
  function frequencies(tones) {
    return Array.from(tones, x => ctx.AudioEngine.mtof(58 + x.semis + (x.deg > 7 ? 12 : 0)));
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
  const { S, storage, play, tick, sounds, P } = setup({ ...melody, v: 8, beats: 2, permDegs,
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
  const { el, play, tick, sounds, storage } = setup({ ...melody, countIn: true });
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
  const arp = setup({ ...melody, mode: 'arp' });
  await arp.play(); arp.tick(500);
  assert.equal(arp.sounds.length, 0);
});

test('Al teu ritme toca la sèrie sencera i el swing desplaça el contratemps', async () => {
  const { play, sounds } = setup({ ...melody, beats: 2, advance: 'complete', permDegs: [1, 3, 5, 7, 9], v: 5 });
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
    const { P, S, play, tick } = setup({ advance, countIn: false, bpm: 120, welcomed: true });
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
    const { P, S, el, play, skip, ctx, tick, storage } = setup({ ...fixed, advance, countIn: false, bpm: 120 });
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
  const { play, tick, el, onNote } = setup({ ...fixed, advance: 'tempo', countIn: false, bpm: 120, ramp: true, rampN: 2, rampS: 4 });
  await play();
  tick(300);
  for (let i = 0; i < 2; i++) {
    for (const note of [60, 64, 67, 71]) onNote(note, 'midi');
    tick(2000);
  }
  assert.equal(+el('bpm-slider').value, 124);
  assert.equal(+el('bpm').textContent, 124);
});

test('Configuració restableix cada grup per separat i manté el progrés', async () => {
  const { el, S, ctx, storage } = setup({ ...fixed, v: 5, instr: 'Bb', lang: 'en', clef: 'bass',
    notation: 'letters', vol: { master: 0.45, perm: 0.2 }, style: 'pad', countIn: false, click: 'off',
    ramp: true, rampN: 12, rampS: 9, sens: 0.9, hold: 120, floor: 0.02, aec: true, dev: 'old',
    thr: 0.75, newPer: 12, soft: true, outFail: true, recordAll: false, bpm: 135 });
  ctx.SRS.ensure('arp', 'maj7', 0).box = 4;
  const before = ctx.SRS.exportAll();
  ctx.location.hash = '#configuracio'; ctx.hashchange();
  assert.equal(el('v-ajustes').hidden, false);
  await el('defaults-sound').onclick();
  assert.deepEqual([S.style, S.click, S.countIn, S.vol.master, S.vol.perm], ['swing', 'countin', true, 0.95, 0.65]);
  assert.equal(S.instr, 'Bb');
  assert.ok(S.ramp);
  await el('defaults-instr').onclick();
  assert.deepEqual([ctx.document.documentElement.lang, S.instr, S.clef, S.notation], ['ca', 'C', 'treble', 'jazz']);
  await el('b-mic').onclick();
  await el('defaults-mic').onclick();
  assert.equal(ctx.Pitch.on, true);
  assert.deepEqual([S.dev, ctx.Pitch.sens, ctx.Pitch.holdMs, ctx.Pitch.floor, ctx.Pitch.aec], ['', 0.5, 70, 0.004, false]);
  await el('defaults-ramp').onclick();
  assert.deepEqual([S.ramp, S.rampN, S.rampS], [false, 8, 4]);
  assert.equal(S.thr, 0.75);
  await el('defaults-srs').onclick();
  assert.deepEqual([S.thr, S.newPer, S.soft, S.outFail, S.recordAll], [1, 8, false, false, true]);
  el('mixer').input({ target: { dataset: { k: 'master' }, value: '0.1' } });
  await el('defaults-all').onclick();
  assert.equal(JSON.parse(storage.get('rc2.settings')).vol.master, 0.95);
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
    const { ctx, P, sounds, el, tick, play } = setup({ ...melody, permVoice });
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

test('Escoltar toca l’acord complet transposat amb un únic atac breu de coixí', async () => {
  const { ctx, el, sounds, P, S, play, tick } = setup({ ...melody, instr: 'Bb', permDegs: [3, 7], permVoice: false });
  await play(); tick(180);
  const mix = JSON.stringify(S.vol);
  sounds.length = 0;
  await el('b-listen').onclick();
  assert.equal(sounds.length, 8);
  assert.ok(sounds.every(n => n.type === 'triangle' && n.t === sounds[0].t && n.end - n.t < 0.75));
  assert.deepEqual(fundamentals(sounds).map(n => n.f), [58, 62, 65, 69].map(ctx.AudioEngine.mtof));
  tick(150); await el('b-listen').onclick();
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

test('Cap pausa la sessió i impedeix tocar fins que es triï una fonamental', async () => {
  const { P, S, el, play, set, storage, tick } = setup(melody);
  assert.doesNotMatch(html, /f-hints|data-roots="(easy|hard)"/);
  const quick = roots => el('roots-wrap').onclick({ target: { closest: () => ({ dataset: { roots } }) } });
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
  assert.ok(P.line.every(ch => ch.pc === 4));
  quick('all');
  assert.equal(S.roots.length, 12);
});

test('Notes de l’acord conserva els graus sense interrogants ni noms quan es mostra l’ajuda', async () => {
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
  el('g-mode').onclick({ target: { closest: () => ({ dataset: { v: 'perm' } }) } });
  assert.equal(el('srs-title').textContent, 'Repàs d’avui');
  assert.match(el('srs-sub').textContent, /0 de 1 fets/);
  assert.equal(el('srs-fill').style.width, '0%');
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
  assert.deepEqual(durations(), [3, 3, 3]);
  select(2);
  assert.deepEqual(durations(), [2, 2, 2]);
  await play(); tick(350);
  const second = P.line[1];
  select(6);
  assert.deepEqual(durations(), [2, 6, 6]);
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
  assert.ok(Object.values(ctx.Theory.PROGS).flat().every(([, q]) => q !== 'dim7'));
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
    const { ctx, P, sounds, el, play, tick } = setup({ ...melody, quals: [q], permDegs: [1, 9] });
    await play(); tick(500);
    const frequencies = fundamentals(sounds).map(note => note.f);
    assert.deepEqual(frequencies, Array.from(P.judge.targets, n => ctx.AudioEngine.mtof(n.deg === 1 ? 60 : 72 + ninth)));
    sounds.length = 0;
    await el('b-listen').onclick();
    assert.equal(fundamentals(sounds).at(-1).f, ctx.AudioEngine.mtof(72 + ninth));
  }
});

test('El mode Escales per acords mostra les escales de la roda, bloqueja el repàs i recupera les preferències', () => {
  const { el, set, S, storage, P } = setup({ ...fixed, hints: 'always', permDegs: [1, 9] });
  set('mode', 'scale');
  assert.equal(S.source, 'prog');
  assert.match(el('f-source').innerHTML, /data-v="srs"[^>]+ disabled>/);
  assert.equal(el('degs-wrap').hidden, true);
  assert.equal(el('advance-wrap').hidden, false);
  assert.match(el('f-advance').innerHTML, /data-v="tempo" aria-pressed="true">Normal/);
  assert.match(el('f-advance').innerHTML, /data-v="complete" aria-pressed="false" disabled>Fàcil/);
  assert.equal(el('s-beats').disabled, false);
  set('advance', 'complete');
  assert.equal(S.advance, 'tempo');
  assert.equal(el('perm-voice').hidden, true);
  assert.equal(el('chord-guide').textContent, 'Dòrica');
  assert.match(el('chart').innerHTML, />D<.*>G<.*>C</);
  assert.deepEqual(degrees(el), []);
  assert.equal(el('listening').hidden, true);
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

test('El mode Escales per acords canvia l’acord, el baix i l’escala a temps sense puntuar en cap dels tres ordres', async () => {
  for (const source of ['prog', 'fourths', 'random']) {
    const { ctx, el, P, play, skip, stop, tick, onNote, sounds } = setup({
      ...fixed, source, mode: 'scale', style: 'reggae', bpm: 120, beats: 2, countIn: false, roots: [0, 5, 7],
      hints: 'always', recordAll: true, ramp: true, rampN: 1
    });
    const deck = ctx.SRS.exportAll();
    const [first, next, third] = P.line;
    await play(); tick(200);
    for (let m = 60; m <= 72; m++) onNote(m, 'midi');
    assert.equal(el('heard').textContent, 'C');
    assert.equal(P.judge.done, false);
    tick(930);
    assert.equal(P.judge.ch, first);
    assert.equal(P.line[1], next);
    const announced = el('chord-guide').textContent;
    assert.equal(announced, ctx.I18N.ca['sc.' + next.info.scaleId]);
    tick(50);
    assert.equal(P.judge.ch, next);
    assert.match(currentSymbol(el), new RegExp('>' + ctx.Theory.symbol(next.pc, next.q, 'letters').root + '<'));
    assert.equal(el('chord-guide').textContent, ctx.I18N.ca['sc.' + third.info.scaleId]);
    assert.ok(el('staff').innerHTML.includes(ctx.I18N.ca['sc.' + third.info.scaleId]));
    const bass = sounds.find(n => n.type === 'triangle' && Math.round(n.t * 1000) === 1150);
    assert.equal(Math.round(69 + 12 * Math.log2(bass.f / 440)) % 12, next.pc);
    tick(1000);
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

test('L’escala es llegeix horitzontalment amb tetrades blanques i notes de pas grises', () => {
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

test('El micròfon i el model sonor són al requadre blau i en pausa no hi ha botó gran', async () => {
  const { el, ctx, tick, play } = setup(fixed);
  const panel = html.slice(html.indexOf('id="stage"'), html.indexOf('id="panel"'));
  const footer = html.slice(html.indexOf('<footer'), html.indexOf('</footer>'));
  assert.match(panel, /id="ear"[\s\S]*id="b-listen"[\s\S]*id="b-mic"[\s\S]*id="lvl"/);
  assert.doesNotMatch(footer, /b-listen|b-mic|mic-label/);
  assert.match(footer, /bpm-slider[\s\S]*s-beats[\s\S]*Acompanyament/);
  assert.equal(el('lvl').style.width, '0%');
  await el('b-mic').onclick();
  ctx.frequency = 440; tick(200);
  assert.equal(el('b-mic')['aria-pressed'], 'true');
  assert.ok(parseFloat(el('lvl').style.width) > 0);
  await el('b-mic').onclick(); tick(50);
  assert.equal(el('b-mic')['aria-pressed'], 'false');
  assert.equal(el('lvl').style.width, '0%');
  assert.equal(el('cta').hidden, false);
  await play();
  el('b-play').onclick();
  assert.equal(el('cta').hidden, true);
  assert.match(el('b-play').innerHTML, /#i-play/);
});

test('Reggae situa l’acord a les contras i el bombo i la vora al tercer temps', async () => {
  const { play, tick, sounds, el } = setup({ ...melody, mode: 'arp', style: 'reggae' });
  for (const id of ['s-style', 's-style2']) assert.match(el(id).innerHTML, /Reggae/);
  await play(); tick(1900);
  const keys = sounds.filter(n => n.f > 100 && !n.type);
  assert.deepEqual([...new Set(keys.map(n => Math.round(n.t * 1000)))], [400, 900, 1400, 1900]);
  const drums = sounds.filter(n => !n.f);
  assert.equal(drums.filter(n => Math.round(n.t * 1000) === 1150).length, 3);
  assert.equal(drums.filter(n => Math.round(n.t * 1000) === 150).length, 1);
});

test('Canviar els BPM reprograma la guia, el clic i els atacs pendents sense duplicar notes', async () => {
  const { play, tick, el, sounds, P, onNote } = setup({ ...melody, click: 'always' });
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

test('El mode Escales per acords segueix el tempo quan es mou un canvi d’acord que ja estava programat', async () => {
  const { el, ctx, tick, play, P, sounds, stop } = setup({
    ...fixed, anticipation: 'off', mode: 'scale', source: 'prog', beats: 2, bpm: 120, style: 'simple', countIn: false, click: 'always'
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

test('Canviar entre un exercici i Escales per acords respecta la pausa i separa els resultats', async () => {
  const { el, ctx, tick, play, P, S, set, onNote, stop } = setup({ ...fixed, beats: 2, bpm: 120, countIn: false });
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
  assert.equal(el('cta').hidden, true);
  assert.equal(S.advance, 'complete');
  assert.equal(S.source, 'srs');
  stop();
  assert.equal(ctx.SRS.exportAll(), deck);
});

test('Els noms catalans es mostren al selector i a la roda desada', () => {
  const { el } = setup({ ...fixed, mode: 'scale', source: 'prog', prog: 'thirds' });
  assert.match(el('quick-mode').innerHTML, />Escales per acords</);
  assert.match(el('f-prog').innerHTML, />Cicle per trítons</);
  assert.equal(el('stage-source').textContent, 'Cicle per trítons');
});

test('Les repeticions de C9 poden triar les tres escales i mantenen la que s’ha anunciat', () => {
  const { ctx, el, set, skip, P } = setup({ ...fixed, source: 'prog', prog: 'custom', custom: 'C9', hints: 'always' });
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

test('Escales per acords allibera el micròfon i en restaura l’estat en tots dos modes', async () => {
  for (const mode of ['arp', 'perm']) for (const enabled of [true, false]) {
    const { el, ctx, set, tick, play, P, stop } = setup({ ...fixed, countIn: false });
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
    assert.equal(el('micnote').hidden, true);
    set('lang', 'es');
    tick(3500);
    assert.ok(P.playing && !P.paused);
    assert.equal(el('micnote').hidden, true);
    assert.equal(ctx.Pitch.on, false);
    await set('mode', mode);
    assert.equal(ctx.Pitch.on, enabled);
    assert.equal(requests, enabled ? 2 : 0);
    assert.equal(el('b-mic')['aria-pressed'], String(enabled));
    assert.equal(el('micnote').hidden, enabled);
    stop();
  }
});

test('La drecera M a Escales per acords no altera la preferència anterior i recarregar no activa el micro', async () => {
  const { ctx, el, set, storage } = setup(fixed);
  await set('mode', 'scale');
  await ctx.document.keydown({ key: 'm', target: { closest: () => null } });
  assert.ok(ctx.Pitch.on);
  assert.equal(el('toast').textContent, ctx.I18N.ca['mic.statOn']);
  assert.equal(el('listening').hidden, true);
  await set('mode', 'perm');
  assert.equal(ctx.Pitch.on, false);
  assert.equal(el('micnote').hidden, false);
  await el('b-mic').onclick();
  await set('mode', 'scale');
  const reload = setup({}, 48000, storage);
  assert.equal(reload.el('micnote').hidden, true);
  await reload.set('mode', 'arp');
  assert.equal(reload.ctx.Pitch.on, false);
  assert.equal(reload.ctx.micOptions, undefined);
});

test('Un permís que arriba tard no deixa el micròfon obert a Escales per acords', async () => {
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
  assert.equal(el('micnote').hidden, true);
  await set('mode', 'scale');
  let closed = false;
  const track = { stop() { closed = true; } };
  resolvePermission({ getAudioTracks: () => [track], getTracks: () => [track] });
  await restore;
  assert.ok(closed);
  assert.equal(ctx.Pitch.on, false);
  assert.equal(el('micnote').hidden, true);
  ctx.navigator.mediaDevices.getUserMedia = async () => { throw { name: 'NotAllowedError' }; };
  await set('mode', 'arp');
  assert.equal(ctx.Pitch.on, false);
  assert.equal(el('micnote').hidden, false);
  assert.equal(el('toast').textContent, ctx.I18N.ca['mic.denied']);
});

test('El pentagrama d’Escales per acords conserva les dimensions amb qualsevol escala i ajuda', () => {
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

test('La franja d’escolta desapareix només a Escales per acords, també en recarregar i en canviar d’acord', async () => {
  const { el, set, play, tick, storage } = setup({
    ...fixed, mode: 'scale', source: 'prog', prog: 'custom', custom: 'C9 F7#5b9 Bmaj7',
    hints: 'never', beats: 2, bpm: 120, countIn: false
  });
  assert.match(html, /id="listening"[^>]*>\s*<div class="ear"[\s\S]*id="b-listen"[\s\S]*id="b-mic"[\s\S]*?<\/button>\s*<\/div>/);
  assert.equal(el('listening').hidden, true);
  assert.equal(el('stage').dataset.mode, 'scale');
  await play();
  for (let i = 0; i < 8; i++) {
    tick(500);
    assert.equal(el('listening').hidden, true);
    assert.equal(el('stage').dataset.mode, 'scale');
    if (i === 1) el('b-reveal').onclick();
    assert.equal(el('b-reveal')['aria-expanded'], String(i >= 1));
  }
  assert.equal(setup({}, 48000, storage).el('listening').hidden, true);
  for (const mode of ['arp', 'scale', 'perm']) {
    await set('mode', mode);
    assert.equal(el('stage').dataset.mode, mode);
    assert.equal(el('listening').hidden, mode === 'scale');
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
      style: 'reggae', click: 'always', countIn: true });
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
    const { play, tick, el, P, S, ctx } = setup({ ...melody, mode, beats: 5, countIn: true, source: 'prog',
      prog: 'custom', custom: 'Dm7 G7 Cmaj7', hints: 'always', permDegs: [1, 3, 5, 7, 11] });
    const [current, next] = P.line;
    const guide = () => mode === 'scale' ? el('chord-guide').textContent
      : el('chord-guide').children.map(c => c.textContent).join(' ');
    const expected = ch => mode === 'scale' ? ctx.I18N.ca['sc.' + ch.info.scaleId]
      : mode === 'perm' ? ch.perm.map(n => n.deg).join(' ') : ch === current ? '1 3 5 7 11' : '1 3 5 7';
    const start = el('chart').innerHTML;
    assert.equal(S.anticipation, '2');
    assert.match(currentSymbol(el), />D</);
    assert.equal(guide(), expected(current));
    await play(); tick(2600);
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
    const state = planChord(audio, info, root, { style: 'pad', voicing: previous });
    assert.deepEqual(Array.from(state.voicing), expected(shapes, previous),
      `Fonamental ${root}, acord ${info.q}, veus anteriors ${previous}`);
  }
});

test('El baix tria l’octava més propera en tots dos registres i la més greu en cas d’empat', async () => {
  const { ctx } = setup(fixed);
  const { AudioEngine: audio, Theory: theory } = ctx;
  await audio.ensure();
  for (const [style, low, high] of [['swing', 28, 50], ['pad', 31, 45]]) {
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
  assert.equal(fades.length, 8);
  assert.ok(fades.slice(2).every(x => x.release === 0.03 && x.time === 0.15));
  assert.equal(new Set(fades.map(x => x.node)).size, 8);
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
  for (const dict of Object.values(setup().ctx.I18N)) {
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
  assert.ok(notices.includes('randomchord.png'));
});

/* SPDX-FileCopyrightText: 2026 Eric G.
 * SPDX-License-Identifier: GPL-3.0-only
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Cada prova té una seqüència aleatòria reproduïble, sense modificar la del navegador.
function setup() {
  let seed = 375;
  const math = Object.create(Math);
  math.random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  const ctx = vm.createContext({ window: {}, Math: math });
  for (const name of ['theory', 'solo']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../js', name + '.js'), 'utf8'), ctx);
  }
  return ctx.window;
}

const bar = { instrument: 'sax', bar: 0, beat: 0, beats: 4, length: 4, groups: [4], style: 'swing', bpm: 135 };

function checkLine(notes, length) {
  let end = 0;
  for (const n of notes) {
    const start = n.offset + (n.lag ?? 0);
    assert.ok(start >= end && n.duration > 0);
    assert.ok(n.velocity > 0 && n.velocity <= 1);
    end = start + n.duration;
  }
  assert.ok(end <= length);
}

// Mateix tempo, tonalitats, escales del V i llavor per als dos perfils.
// La densitat inclou els silencis interiors, però no el relleu a l'usuari.
function measureProfile(profile, instrument, bpm) {
  const { Theory, Solo } = setup();
  const [low, high] = Solo.range(instrument);
  let count = 0, duration = 0, span = 0, weak = 0, late = 0;
  let windows = 0, steps = 0, thirds = 0, wide = 0, repeat = 0;
  const turns = 180;
  for (let turn = 0; turn < turns; turn++) {
    const key = turn % 12;
    const mode = ['mixolydian', 'bebop', 'dimHW'][Math.floor(turn / 12) % 3];
    const ii = Theory.chordInfo((key + 2) % 12, 'm7');
    const v = Theory.chordInfo((key + 7) % 12, '7', () => mode);
    const tonic = Theory.chordInfo(key, 'maj7');
    const state = Solo.phrase();
    const opts = { ...bar, profile, instrument, bpm, key };
    const pickup = Solo.pickup(state, { ...opts, info: ii });
    checkLine(pickup, 1);
    const pickupCount = pickup.length;
    const notes = pickup.map(n => ({ ...n, offset: n.offset - 1 }));
    for (const [b, info] of [ii, v, tonic, tonic].entries()) {
      const line = Solo.segment(state, {
        ...opts, info, bar: b, remaining: b === 2 ? 8 : 4, next: [v, tonic, null, ii][b]
      });
      checkLine(line, 4);
      if (b === 3) {
        assert.ok(line.length <= 1);
        if (line.length) { assert.equal(line[0].offset, 0); late++; }
      }
      for (const n of line) notes.push({ ...n, offset: 4 * b + n.offset });
    }
    const first = notes[0], last = notes.at(-1);
    assert.equal(pickup.length, pickupCount);
    const strong = Number.isInteger(first.offset);
    assert.equal(strong, ii.tones.some(t => t.pc === first.midi % 12));
    assert.ok(tonic.tones.slice(0, 2).some(t => t.pc === last.midi % 12));
    assert.ok(notes.every(n => n.midi >= low && n.midi <= high));
    weak += Number(!strong);
    count += notes.length;
    duration += notes.reduce((sum, n) => sum + n.duration, 0);
    span += last.offset + last.duration - first.offset;
    // Comptem totes les finestres del torn, fins i tot les que travessen
    // un canvi d'acord. Aquí contrastem tendències, sense exigir recurrència.
    for (let i = 5; i < notes.length; i++) {
      windows++;
      const d = notes.slice(i - 4, i + 1).map((n, k) => n.midi - notes[i - 5 + k].midi);
      steps += Number(d.every(n => Math.abs(n) === 1 || Math.abs(n) === 2));
      thirds += Number(d.some((n, k) => [3, 4].includes(Math.abs(n)) &&
        [3, 4].includes(Math.abs(d[k + 1])) && n * d[k + 1] > 0));
      wide += Number(d.some(n => Math.abs(n) >= 5));
      repeat += Number(d.includes(0));
    }
  }
  return { density: count / span, sustain: duration / count, weak: weak / turns, late: late / turns,
    steps: steps / windows, thirds: thirds / windows, wide: wide / windows, repeat: repeat / windows };
}

test('Els perfils de Jazzomat canvien el fraseig del ii–V–I fins i tot amb el mateix timbre', () => {
  for (const bpm of [70, 140, 165, 215]) {
    const parker = measureProfile('parker', 'alto', bpm);
    const baker = measureProfile('baker', bpm === 165 ? 'alto' : 'trumpet', bpm);
    assert.ok(parker.density > baker.density + 0.15);
    assert.ok(baker.sustain > parker.sustain + 0.04);
    if (bpm === 165) {
      assert.ok(parker.weak > baker.weak + 0.08);
      assert.ok(baker.late > parker.late + 0.1);
      assert.ok(parker.thirds > baker.thirds + 0.06);
      assert.ok(parker.wide > baker.wide);
      assert.ok(baker.steps > parker.steps);
      assert.ok(baker.repeat > parker.repeat);
    }
  }
});

test('Els quatre perfils conserven l’articulació mesurada amb el mateix piano en un ii–V–I', () => {
  const median = a => a.sort((x, y) => x - y)[Math.floor(a.length / 2)];
  // Ocupació, proporcions de notes curtes i connectades, durada final,
  // retard (ms) i contratemps. Els dos últims s’ajusten al tempo de la prova.
  for (const [profile, gate, brief, linked, final, delay, swing] of [
    ['metheny', 0.76631, 0.14997, 0.11096, 0.56677, 8.784, 0.517319],
    ['hancock', 0.94308, 0.04762, 0.72321, 0.73478, 14.297, 0.51127],
    ['parker', 0.91667, 0.03582, 0.58507, 0.93123, 17.436, 0.602803],
    ['baker', 0.82550, 0.12276, 0.24181, 0.64185, 23.367, 0.546841]
  ]) {
    const { Theory, Solo } = setup();
    const occupied = [], step = [], jump = [], lag = [], end = [], offbeat = [];
    for (let k = 0; k < 360; k++) {
      const key = k % 12, state = Solo.phrase();
      const opts = { ...bar, profile, instrument: 'piano', bpm: 165, key };
      const ii = Theory.chordInfo((key + 2) % 12, 'm7');
      const mode = ['mixolydian', 'bebop', 'dimHW'][Math.floor(k / 12) % 3];
      const v = Theory.chordInfo((key + 7) % 12, '7', () => mode);
      const tonic = Theory.chordInfo(key, 'maj7');
      const pickup = Solo.pickup(state, { ...opts, info: ii });
      checkLine(pickup, 1);
      let last;
      for (const [b, info] of [ii, v, tonic, tonic].entries()) {
        const line = Solo.segment(state, { ...opts, info, bar: b, turnLeft: (4 - b) * 4,
          remaining: b === 2 ? 8 : 4, next: [v, tonic, null, ii][b] });
        checkLine(line, 4);
        if (b === 3) assert.ok(line.length <= 1);
        for (const [i, n] of line.entries()) {
          assert.ok(!n.slide && !n.inflection);
          assert.ok(n.midi >= 60 && n.midi <= 83);
          lag.push(n.lag * 60000 / opts.bpm);
          last = n;
          if (n.offset % 1 > 0.5 && n.offset % 1 < 0.7) offbeat.push(n.offset % 1);
          const next = line[i + 1];
          // Com a la base, la pausa entre frases es compta a part.
          if (!next || n.phraseEnd) continue;
          const ratio = n.duration / (next.offset - n.offset);
          occupied.push(ratio);
          (Math.abs(next.midi - n.midi) >= 3 ? jump : step).push(ratio);
        }
      }
      assert.ok(tonic.tones.slice(0, 2).some(t => t.pc === last.midi % 12));
      end.push(last.duration);
    }
    const short = occupied.filter(v => v < 0.6).length / occupied.length;
    const connected = occupied.filter(v => v >= 0.9).length / occupied.length;
    assert.ok(Math.abs(short - brief) < 0.025, profile + ' · curtes ' + short);
    assert.ok(Math.abs(connected - linked) < 0.035, profile + ' · connectades ' + connected);
    assert.ok(Math.abs(median(occupied) - gate) < 0.015, profile + ' · ocupació');
    assert.ok(median(jump) < median(step));
    assert.ok(Math.abs(median(lag) - delay) < 0.5, profile + ' · retard');
    assert.ok(Math.abs(median(offbeat) - swing) < 0.001, profile + ' · contratemps');
    assert.ok(Math.abs(median(end) - final) < 0.04, profile + ' · final');
  }
});

test('El vibrato dels vents depèn de la durada i els gestos són exclusius de la família', () => {
  for (const [profile, instrument] of [['parker', 'alto'], ['baker', 'trumpet']]) {
    const { Theory, Solo } = setup();
    const counts = [0, 0, 0], vibrato = [0, 0, 0];
    let slides = 0;
    for (let k = 0; k < 800; k++) {
      const info = Theory.chordInfo(k % 12, 'maj7');
      const bpm = [34, 45, 70, 83, 95, 165][k % 6];
      const opts = { ...bar, profile, instrument, info, bpm };
      const notes = Solo.segment(Solo.phrase(), opts);
      checkLine(notes, 4);
      for (const n of notes) {
        assert.ok(n.wind);
        if (n.slide) {
          slides++;
          assert.ok(!n.inflection && Math.abs(n.slide) <= 80);
        }
        const duration = n.duration * 60 / bpm;
        if (duration < 0.3) assert.notEqual(n.inflection, 'vibrato');
        else {
          const i = duration < 0.4 ? 0 : duration < 0.6 ? 1 : 2;
          counts[i]++;
          if (n.inflection === 'vibrato') vibrato[i]++;
        }
      }
      if (k < 50) for (const instrument of ['piano', 'guitar']) {
        const swapped = Solo.segment(Solo.phrase(), { ...opts, instrument });
        assert.ok(swapped.every(n => !n.wind && !n.slide && !n.inflection));
      }
    }
    assert.ok(slides > 0);
    const target = profile === 'parker' ? [15 / 121, 79 / 126, 88 / 99] : [10 / 60, 47 / 94, 22 / 42];
    for (const [i, rate] of target.entries()) {
      assert.ok(counts[i] > 50);
      assert.ok(Math.abs(vibrato[i] / counts[i] - rate) < 0.1);
    }
  }
});

test('Amb el mateix piano, els perfils es distingeixen també pel ritme i el contorn dels motius', () => {
  const metheny = measureProfile('metheny', 'piano', 165);
  const hancock = measureProfile('hancock', 'piano', 165);
  assert.ok(metheny.weak > hancock.weak);
  assert.ok(metheny.repeat > hancock.repeat);
  assert.ok(hancock.steps > metheny.steps);
  assert.ok(hancock.sustain > metheny.sustain);
});

test('Metheny adapta la densitat al tempo i reserva els gestos de corda a la guitarra', () => {
  const slow = measureProfile('metheny', 'guitar', 128);
  const fast = measureProfile('metheny', 'guitar', 245);
  assert.ok(slow.density > fast.density + 0.25);
  const { Theory, Solo } = setup();
  for (const profile of ['metheny', 'hancock']) {
    let slides = 0, bends = 0, falls = 0, total = 0;
    for (let k = 0; k < 1000; k++) {
      const info = Theory.chordInfo(k % 12, 'maj7');
      const notes = Solo.segment(Solo.phrase(), { ...bar, instrument: 'guitar', profile, info });
      checkLine(notes, 4);
      total += notes.length;
      for (const [i, n] of notes.entries()) {
        if (n.slide) {
          assert.ok(i && Math.abs(n.slide) <= 200);
          assert.equal(Math.sign(n.slide), Math.sign(notes[i - 1].midi - n.midi));
          slides++;
        }
        if (n.inflection === 'bend') bends++;
        if (n.inflection === 'fall') falls++;
      }
    }
    if (profile === 'metheny') {
      assert.ok(Math.abs(slides / total - 78 / 2374) < 0.015);
      assert.ok(falls > bends && bends > 0 && falls / total < 0.015);
    } else assert.equal(slides + bends + falls, 0);
  }
});

// Fora de les aproximacions, un pas de l’escala bebop sempre baixa.
// En un arpegi, la setena menor i la fonamental poden pujar un to a negres.
function checkBebop(notes, info, transpose = 0) {
  for (const [i, note] of notes.entries()) {
    const pc = (note.midi + transpose) % 12;
    assert.ok(info.scale.some(n => n.pc === pc));
    assert.equal(info.tones.some(n => n.pc === pc), Number.isInteger(note.offset));
    if (!i) continue;
    const prev = notes[i - 1], jump = note.midi - prev.midi;
    assert.ok(jump !== 0 && Math.abs(jump) <= 8);
    if (jump > 0 && jump < 3) {
      assert.equal(jump, 2);
      assert.ok(Number.isInteger(note.offset) && note.offset === prev.offset + 1);
      assert.equal(pc, info.pc);
    }
  }
}

function checkPairs(notes, info, direction, transpose = 0) {
  const first = notes.length % 2;
  const degree = note => (note.midi + transpose + 12 - info.pc) % 12;
  let up = direction > 0;
  let i = first;
  while (i < notes.length) {
    const from = notes[i], to = notes[i + 1];
    assert.equal(degree(from) % 3, 0);
    assert.equal(Number.isInteger(from.offset), !up);
    if (!to) {
      // L’última corxera enllaça amb l’acord següent després del gir.
      assert.ok(up && direction < 0);
      assert.equal(from.midi - notes[i - 1].midi, 2);
      break;
    }
    if (!up && to.midi - from.midi === -3) {
      assert.ok(i >= first + 2 && i + 3 < notes.length);
      assert.equal(from.midi - notes[i - 1].midi, -1);
      assert.equal(Math.floor(to.offset), from.offset);
      up = true;
      i++;
      continue;
    }
    assert.equal(to.midi - from.midi, up ? 1 : -2);
    assert.equal(Number.isInteger(to.offset), up);
    assert.equal(Math.floor(to.offset), Math.floor(from.offset) + Number(up));
    i += 2;
  }
  return up && direction < 0;
}

test('Els perfils conserven el sentit dels trams bebop i la posició de les parelles disminuïdes', () => {
  const { Theory, Solo } = setup();
  for (const profile of ['parker', 'baker', 'metheny', 'hancock']) for (const bpm of [70, 165, 215]) {
    for (const direction of [-1, 1]) for (let k = 0; k < 12; k++) {
      const opts = { ...bar, profile, bpm, instrument: profile === 'parker' ? 'alto' : 'trumpet' };
      const state = Solo.phrase();
      const info = Theory.chordInfo(k, '7', () => 'bebop');
      const down = Solo.segment(state, { ...opts, info });
      checkLine(down, 4);
      if (!state.enclosed) checkBebop(down, info);
      const dim = Theory.chordInfo(k, '7', () => 'dimHW');
      const pairs = Solo.segment({ ...Solo.phrase(), direction }, { ...opts, info: dim });
      checkLine(pairs, 4);
      checkPairs(pairs, dim, direction);
    }
  }
});

test('Les resolucions interiors guien el canvi de tonalitat sense tancar el torn', () => {
  const { Theory, Solo } = setup();
  for (const profile of [undefined, 'parker', 'baker', 'metheny', 'hancock']) for (const mode of ['mixolydian', 'bebop', 'dimHW']) {
    for (let key = 0; key < 12; key++) {
      const state = Solo.phrase();
      const opts = { ...bar, profile, key };
      const make = (distance, q) => Theory.chordInfo((key + distance) % 12, q, () => mode);
      const chords = [make(8, 'maj7'), make(11, '7'), make(4, 'maj7'), make(7, '7'), make(0, 'maj7')];
      let prior;
      for (const [k, info] of chords.entries()) {
        const length = k < 4 ? 2 : 4;
        const line = Solo.segment(state, {
          ...opts, info, length, next: chords[k + 1], bar: 1 + Math.floor(k / 2), beat: k % 2 * 2
        });
        checkLine(line, length);
        assert.ok(line.length > 0);
        assert.equal(!!state.closed, k === 4);
        if (k === 2) {
          assert.ok(line.length >= 2 && line[0].offset === 0 && line.at(-1).offset >= 1);
          assert.ok(info.tones.some(t => t.pc === line[0].midi % 12));
          assert.ok(Math.abs(line[0].midi - prior) <= 4);
        }
        prior = line.at(-1).midi;
      }
    }
  }
});

test('Sense tonalitat, una arribada a maj7 depèn de l’harmonia pendent fins al relleu', () => {
  const { Theory, Solo } = setup();
  for (let key = 0; key < 12; key++) {
    const from = Theory.chordInfo((key + 7) % 12, '7');
    const tonic = Theory.chordInfo(key, 'maj7');
    const minor = Theory.chordInfo(key, 'm7');
    for (const next of [tonic, minor, Theory.chordInfo((key + 1) % 12, 'maj7')]) {
      const phrase = Solo.phrase();
      Solo.segment(phrase, { ...bar, bar: 1, info: from, next: tonic });
      const notes = Solo.segment(phrase, { ...bar, bar: 2, info: tonic, next });
      assert.equal(!!phrase.closed, next === tonic);
      if (next !== tonic) {
        assert.ok(notes.at(-1).offset >= 3);
        const tail = Solo.segment(phrase, { ...bar, bar: 3, info: next });
        checkLine(tail, 4);
        assert.ok(tail.length);
      }
    }
  }
});

test('Cada grau pot obrir la frase i només les notes de l’acord comencen a pulsació', () => {
  const { Theory, Solo } = setup();
  for (const q of Theory.QUALITY_ORDER) {
    const base = Theory.chordInfo(5, q);
    for (const scale of [base.scaleId, ...base.alternatives]) {
      const info = Theory.chordInfo(5, q, () => scale);
      const pending = new Set(info.scale.map(n => n.pc));
      for (let i = 0; i < 500 && pending.size; i++) {
        const [start] = Solo.segment(Solo.phrase(), { ...bar, info });
        const pc = start.midi % 12;
        assert.ok(info.scale.some(n => n.pc === pc));
        assert.equal(start.offset, info.tones.some(n => n.pc === pc) ? 0 : 0.55);
        pending.delete(pc);
      }
      assert.equal(pending.size, 0, q + ' ' + scale + ' graus absents ' + [...pending]);
    }
  }
});

test('Les quatre aproximacions dòriques arriben a 1, 3, 5 i 7 a pulsació i tenen continuació', () => {
  const { Theory, Solo } = setup();
  const next = Theory.chordInfo(7, '7'), info = Theory.chordInfo(2, 'm7');
  const found = new Set();
  for (let i = 0; i < 1200 && found.size < 16; i++) {
    const state = Solo.phrase();
    const notes = Solo.segment(state, { ...bar, info, next, length: 6, beats: 6, groups: [3, 3] });
    if (!state.enclosed) continue;
    checkLine(notes, 6);
    // El destí és la darrera pulsació exacta. La resta del motiu conserva
    // les petites desviacions de temps del fraseig.
    const dest = notes.findLastIndex(n => Number.isInteger(n.offset));
    assert.ok(dest >= 2 && dest < notes.length - 1);
    const target = notes[dest];
    const degree = info.tones.find(n => n.pc === target.midi % 12).deg;
    const patterns = [[-1, 2], [-1], degree === 7 ? [-2, 2, 1] : [-2, -1, 2, 1], [2, 3, -1, 2]];
    const pattern = patterns.findLastIndex(steps => {
      if (dest <= steps.length) return false;
      return [2, 4].some(subdivision => steps.every((delta, j) => {
        const remaining = steps.length - j;
        const n = notes[dest - remaining];
        const at = subdivision === 4 ? target.offset - remaining / 4
          : target.offset - Math.ceil(remaining / 2) + (remaining % 2 ? 0.55 : 0);
        return n.midi === target.midi + delta && n.offset === at;
      }));
    });
    assert.ok(pattern >= 0);
    found.add(degree + '-' + pattern);
  }
  assert.equal(found.size, 16);
});

test('La dòrica fora del II i els acords massa breus no generen aproximacions aïllades', () => {
  const { Theory, Solo } = setup();
  const info = Theory.chordInfo(2, 'm7'), next = Theory.chordInfo(7, '7');
  for (let i = 0; i < 150; i++) {
    for (const opts of [{ key: 5 }, { next, length: 1 }]) {
      const state = Solo.phrase();
      const notes = Solo.segment(state, { ...bar, info, ...opts });
      assert.ok(!state.enclosed);
      assert.ok(notes.every(n => info.scale.some(s => s.pc === n.midi % 12)));
    }
  }
});

test('En bebop els únics girs cromàtics envolten la fonamental o la cinquena dins la baixada', () => {
  const { Theory, Solo } = setup();
  for (const pc of [0, 7, 11]) for (const q of ['7', '7b9']) {
    const info = Theory.chordInfo(pc, q, () => 'bebop');
    const seen = new Set();
    for (let i = 0; i < 100; i++) {
      const state = Solo.phrase();
      const notes = Solo.segment(state, { ...bar, info });
      checkLine(notes, 4);
      if (state.enclosed) {
        const dest = notes.findIndex((n, k) => k >= 3 && Number.isInteger(n.offset) &&
          notes[k - 2].midi === n.midi + 1 && notes[k - 1].midi === n.midi - 1);
        assert.ok(dest >= 3 && dest < notes.length - 1);
        const target = notes[dest];
        assert.ok(notes[dest - 2].offset >= target.offset - 1);
        seen.add((target.midi - pc) % 12);
        // Retirar l’ornament crearia un interval que el solista no ha tocat.
        checkBebop(notes.slice(0, dest - 2), info);
        checkBebop(notes.slice(dest), info);
      } else checkBebop(notes, info);
    }
    assert.deepEqual(seen, new Set([0, 7]));
  }
});

test('L’anacrusa ocupa un temps i resol al primer atac sense sortir de la tessitura', () => {
  const { Theory, Solo } = setup();
  const instruments = { piano: [60, 83], guitar: [52, 74], trumpet: [56, 76], sax: [46, 70], alto: [49, 76] };
  for (const [instrument, [low, high]] of Object.entries(instruments)) {
    for (const scale of ['mixolydian', 'dimHW', 'bebop']) {
      const info = Theory.chordInfo(7, '7', () => scale);
      let count = 0;
      for (let i = 0; i < 60; i++) {
        const state = Solo.phrase(), opts = { ...bar, instrument, info, length: i % 4 + 1 };
        const pickup = Solo.pickup(state, opts);
        if (!pickup.length) continue;
        count++;
        const target = state.pickup;
        checkLine(pickup, 1);
        assert.deepEqual(Array.from(pickup, n => n.offset), [0, 0.55]);
        const notes = Solo.segment(state, opts);
        assert.equal(notes[0].offset, 0);
        assert.equal(notes[0].midi, target);
        assert.ok(pickup.concat(notes).every(n => n.midi >= low && n.midi <= high));
        assert.ok(info.tones.some(n => n.pc === target % 12));
        assert.equal(Solo.pickup(state, opts).length, 0);
      }
      assert.ok(count > 0 && count < 60);
    }
  }
});

test('Cada veu improvisa en el seu registre de concert i el tenor es concentra a la zona mitjana', () => {
  const { Theory, Solo } = setup();
  const expected = { sax: [46, 70], alto: [49, 76], trumpet: [56, 76], guitar: [52, 74], piano: [60, 83] };
  for (const [instrument, [low, high]] of Object.entries(expected)) {
    assert.deepEqual(Array.from(Solo.range(instrument)), [low, high]);
    const middle = Solo.preview(instrument);
    assert.ok(middle > low && middle < high);
    const played = [];
    for (let k = 0; k < 12; k++) for (const transpose of [0, 2, 7, 9]) {
      for (const scale of ['mixolydian', 'bebop', 'dimHW']) {
        const state = Solo.phrase();
        const ii = Theory.chordInfo((k + 2) % 12, 'm7');
        const v = Theory.chordInfo((k + 7) % 12, '7', () => scale);
        const i = Theory.chordInfo(k, 'maj7');
        const chords = [ii, v, i, i];
        const options = { ...bar, instrument, transpose, key: k };
        const anacrusis = Solo.pickup(state, { ...options, info: ii });
        played.push(...anacrusis.map(n => n.midi));
        for (const [b, info] of chords.entries()) {
          const notes = Solo.segment(state, { ...options, info, next: chords[b + 1], bar: b });
          checkLine(notes, 4);
          played.push(...notes.map(n => n.midi));
        }
      }
    }
    assert.ok(played.every(midi => low <= midi && midi <= high));
    const average = played.reduce((a, b) => a + b) / played.length;
    assert.ok(Math.abs(average - middle) < 3, instrument + ' ' + average);
    if (instrument === 'sax') {
      assert.ok(played.some(n => n < 52));
      assert.ok(played.filter(n => n > 65).length < played.length * 0.15);
    }
  }
});

test('Les frases alternen graus conjunts amb arpegis ascendents i descendents fins a la novena de cada escala', () => {
  const { Theory, Solo } = setup();
  for (const q of Theory.QUALITY_ORDER) {
    const base = Theory.chordInfo(2, q);
    for (const scale of [base.scaleId, ...base.alternatives]) {
      if (['bebop', 'dimHW'].includes(scale)) continue;
      const info = Theory.chordInfo(2, q, () => scale);
      const degrees = [...info.tones, info.scale.find(n => n.deg === 2)].map(n => n.pc);
      const ids = new Set();
      let mixed = 0;
      for (let i = 0; i < 160; i++) {
        const state = Solo.phrase(), transpose = [0, 2, 7, 9][i % 4];
        const notes = Solo.segment(state, { ...bar, info, transpose });
        checkLine(notes, 4);
        const pitches = notes.map(n => n.midi);
        assert.equal(state.last, pitches[pitches.length - 1]);
        const pcs = pitches.map(m => (m + transpose) % 12);
        assert.ok(pcs.every(pc => info.scale.some(n => n.pc === pc)));
        if (state.arpBar !== 0) continue;
        const steps = pitches.slice(1).map((m, j) => m - pitches[j]);
        const index = pcs.map(pc => degrees.indexOf(pc));
        let found = false;
        for (let j = 0; j + 2 < index.length; j++) {
          const window = index.slice(j, j + 3);
          if (window.includes(-1)) continue;
          for (const dir of [-1, 1]) {
            if (window[1] - window[0] !== dir || window[2] - window[1] !== dir) continue;
            if (steps.slice(j, j + 2).some(n => n * dir < 1 || n * dir > 5)) continue;
            found = true;
            ids.add(dir);
            if (window.includes(4)) ids.add('novena');
          }
        }
        assert.ok(found, q + ' ' + scale + ' ' + pitches);
        if (steps.some(n => Math.abs(n) <= 2)) mixed++;
      }
      assert.equal(ids.size, 3, q + ' ' + scale + ' ' + [...ids]);
      assert.ok(mixed >= 15 && mixed < 145, q + ' ' + scale + ' ' + mixed);
    }
  }
});

test('Una aproximació dòrica pot continuar amb un arpegi en la mateixa frase', () => {
  const { Theory, Solo } = setup();
  const info = Theory.chordInfo(2, 'm7'), next = Theory.chordInfo(7, '7');
  let matches = 0;
  for (let i = 0; i < 500; i++) {
    const state = Solo.phrase();
    const notes = Solo.segment(state, { ...bar, info, next });
    if (state.enclosed === info && state.arpBar === 0) {
      checkLine(notes, 4);
      assert.ok(notes.length >= 5);
      matches++;
    }
  }
  assert.ok(matches > 5);
});

test('A G7 hi caben la baixada bebop amb arpegi, el canvi de registre entre parelles i el gir en anacrusa', () => {
  const { Theory, Solo } = setup();
  const expected = [
    { mode: 'bebop', offsets: [0, 0.5, 1, 2, 3, 3.5], intervals: [0, -1, -2, 0, 4, 2] },
    { mode: 'dimHW', intervals: [0, -2, -3, -5, 3, 1, 0, -2] },
    { mode: 'dimHW', intervals: [0, -2, -3, -6, -5, -3, -2, 0] }
  ];
  for (const mode of ['bebop', 'dimHW']) {
    const info = Theory.chordInfo(7, '7', () => mode);
    const pending = new Set(expected.filter(row => row.mode === mode));
    for (let i = 0; i < 2000 && pending.size; i++) {
      const state = Solo.phrase(), direction = state.direction;
      const notes = Solo.segment(state, { ...bar, info, instrument: 'piano', style: 'bossa' });
      checkLine(notes, 4);
      assert.equal(state.last, notes.at(-1).midi);
      if (state.enclosed) continue;
      if (mode === 'bebop') checkBebop(notes, info);
      else checkPairs(notes, info, direction);
      const root = notes[0].midi;
      if (root % 12 !== info.pc) continue;
      for (const pattern of pending) {
        if (pattern.intervals.length !== notes.length || !pattern.intervals.every((d, j) => notes[j].midi === root + d)) continue;
        assert.deepEqual(Array.from(notes, n => n.offset), pattern.offsets ?? pattern.intervals.map((_, j) => j / 2));
        pending.delete(pattern);
      }
    }
    assert.deepEqual([...pending], []);
  }
});

test('En un % la darrera anacrusa de la disminuïda travessa el compàs i resol a temps', () => {
  const { Theory, Solo } = setup();
  const info = Theory.chordInfo(7, '7', () => 'dimHW');
  for (const profile of [undefined, 'parker', 'baker', 'metheny', 'hancock']) {
    let turns = 0;
    for (let i = 0; i < 100; i++) {
      const state = { ...Solo.phrase(), direction: -1 };
      const opts = { ...bar, profile, info, instrument: 'piano', bpm: 165 };
      const before = Solo.segment(state, { ...opts, remaining: 8 });
      if (!checkPairs(before, info, -1)) continue;
      const after = Solo.segment(state, { ...opts, bar: 1, remaining: 4 });
      checkLine(before, 4);
      checkLine(after, 4);
      assert.equal(after[0].offset, 0);
      assert.equal(after[0].midi, before.at(-1).midi + 1);
      assert.ok(after[0].midi <= 83);
      turns++;
    }
    assert.ok(turns > 0);
  }
});

test('Els salts conviuen amb els graus conjunts en els cinc perfils, també amb pocs atacs i amb novena menor', () => {
  const { Theory, Solo } = setup();
  for (const profile of [undefined, 'parker', 'baker', 'metheny', 'hancock']) {
    for (const mode of ['bebop', 'dimHW']) {
      const heard = new Set();
      for (let i = 0; i < 960; i++) {
        const info = Theory.chordInfo(i % 12, '7b9', () => mode);
        const state = Solo.phrase(), direction = state.direction;
        const transpose = [0, 2, 7, 9][Math.floor(i / 12) % 4], length = Math.floor(i / 48) % 3 ? 4 : 2;
        const opts = { ...bar, profile, info, transpose, length, bpm: 165 };
        const notes = Solo.segment(state, opts);
        checkLine(notes, length);
        assert.ok(notes.every(n => n.midi >= 46 && n.midi <= 70));
        if (state.enclosed) continue;
        if (mode === 'bebop') checkBebop(notes, info, transpose);
        else if (checkPairs(notes, info, direction, transpose)) heard.add('gir');
        const steps = notes.slice(1).map((n, j) => n.midi - notes[j].midi);
        if (steps.every(d => d < 0 && d >= -2)) heard.add('baixada');
        if (mode === 'bebop') {
          if (length === 2 && steps.some(d => Math.abs(d) >= 3)) heard.add('curt');
          if (steps.some(d => d >= 3)) heard.add('salt');
        } else {
          // Excloem el salt d’entrada anterior a la primera parella.
          const intro = notes.length % 2;
          for (let j = intro + 2; j < notes.length; j += 2)
            if ((notes[j].midi - notes[j - 2].midi) * direction === 6) heard.add(direction);
        }
      }
      const required = mode === 'bebop' ? ['baixada', 'curt', 'salt'] : ['baixada', 'gir', -1, 1];
      for (const event of required) assert.ok(heard.has(event), [profile, mode, event].join(' '));
    }
  }
});

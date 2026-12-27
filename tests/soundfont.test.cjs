/* SPDX-FileCopyrightText: 2026 Eric G.
 * SPDX-License-Identifier: GPL-3.0-only
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const window = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../js/soundfont.js'), 'utf8'), { window });
const { SoundFont } = window;

function chunk(id, ...fields) {
  const body = Buffer.concat(fields.map(f => Buffer.isBuffer(f) ? f : Buffer.from(f)));
  const header = Buffer.alloc(8);
  header.write(id);
  header.writeUInt32LE(body.length, 4);
  return Buffer.concat([header, body, Buffer.alloc(body.length % 2)]);
}

function directory(items, preset) {
  const heads = [], bags = [], generators = [];
  for (const [name, zones, bank, program] of items) {
    const header = Buffer.alloc(preset ? 38 : 22);
    header.write(name);
    if (preset) {
      header.writeUInt16LE(program, 20);
      header.writeUInt16LE(bank, 22);
    }
    header.writeUInt16LE(bags.length, preset ? 24 : 20);
    heads.push(header);
    for (const zone of zones) {
      const bag = Buffer.alloc(4);
      bag.writeUInt16LE(generators.length);
      bags.push(bag);
      for (const [op, amount] of zone) {
        const gen = Buffer.alloc(4);
        gen.writeUInt16LE(op);
        gen.writeInt16LE(amount, 2);
        generators.push(gen);
      }
    }
  }
  const end = Buffer.alloc(4);
  end.writeUInt16LE(generators.length);
  return [
    chunk(preset ? 'phdr' : 'inst', ...heads),
    chunk(preset ? 'pbag' : 'ibag', ...bags, end),
    chunk(preset ? 'pmod' : 'imod', Buffer.alloc(10)),
    chunk(preset ? 'pgen' : 'igen', ...generators, Buffer.alloc(4))
  ];
}

// Banc artificial amb un sol to sinusoïdal en dues intensitats, sense fitxers externs.
function fixture({ stereo = false, change = () => {} } = {}) {
  const pcm = Buffer.alloc(2 * 640);
  const samples = [0, 320].map((start, i) => {
    for (let j = 0; j < 256; j++) {
      const value = (i ? 16384 : 8192) * Math.sin(2 * Math.PI * j / 32);
      pcm.writeInt16LE(Math.round(value), 2 * (start + j));
    }
    const header = Buffer.alloc(46);
    header.write('To');
    header.writeUInt32LE(start, 20);
    header.writeUInt32LE(start + 256, 24);
    header.writeUInt32LE(start + 32, 28);
    header.writeUInt32LE(start + 224, 32);
    header.writeUInt32LE(32000, 36);
    header.writeUInt8(60, 40);
    header.writeInt8(-5, 41);
    header.writeUInt16LE(stereo ? 1 - i : 0, 42);
    header.writeUInt16LE(stereo ? [4, 2][i] : 1, 44);
    return header;
  });
  const range = (a, b) => a + b * 256;
  const file = chunk('RIFF', 'sfbk',
    chunk('LIST', 'INFO', chunk('ifil', Buffer.from([2, 0, 1, 0])), chunk('INAM', 'Prova')),
    chunk('LIST', 'sdta', chunk('smpl', pcm)),
    chunk('LIST', 'pdta',
      ...directory([
        ['Veu 1', [[[48, 60], [51, 1]], [[43, range(55, 80)], [41, 0]]], 4, 77],
        ['Veu 2', [[[41, 1]]], 0, 2],
        ['EOP', [], 0, 0]
      ], true),
      ...directory([
        ['Dinàmica', [
          [[43, range(60, 90)], [48, 40], [52, 5]],
          [[44, range(1, 63)], [54, 1], [53, 0]],
          [[44, range(64, 127)], [48, 0], [58, 61], [53, 1]]
        ]],
        ['Bucle', [[[0, 8], [1, -8], [2, 8], [3, -8], [54, 3], [53, 1]]]],
        ['EOI', []]
      ], false),
      chunk('shdr', ...samples, Buffer.alloc(46))));
  change(file);
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
}

function audio() {
  return {
    count: 0,
    createBuffer(numberOfChannels, length, sampleRate) {
      this.count++;
      const channels = Array.from({ length: numberOfChannels }, () => new Float32Array(length));
      return { numberOfChannels, length, sampleRate, getChannelData: i => channels[i] };
    }
  };
}

test('SF2 identifica les veus sense descodificar i selecciona la zona per nota i velocitat', () => {
  const bank = SoundFont.open(fixture()), ctx = audio();
  assert.deepEqual(Array.from(bank.presets, p => ({ ...p })), [
    { name: 'Veu 1', bank: 4, program: 77 },
    { name: 'Veu 2', bank: 0, program: 2 }
  ]);
  const voice = bank.instrument(ctx, 0);
  assert.equal(voice(59, 0.3), null);
  assert.equal(voice(81, 0.3), null);
  assert.equal(ctx.count, 0);
  const soft = voice(60, 63 / 127), loud = voice(60, 64 / 127);
  assert.equal(soft.buffer.getChannelData(0)[8], 0.25);
  assert.equal(loud.buffer.getChannelData(0)[24], -0.5);
  assert.equal(voice(80, 1).buffer, loud.buffer);
  assert.equal(ctx.count, 2);
  assert.equal(soft.gain, 10 ** -0.5);
  assert.equal(loud.gain, 10 ** -0.3);
  assert.equal(soft.rate, 2 ** (1 / 12));
  assert.equal(loud.rate, 1);
  assert.equal(voice(72, 1).rate, 2);
  assert.equal(soft.loopStart, 32 / 32000);
  assert.equal(soft.loopEnd, 224 / 32000);
  assert.equal(loud.loopStart, undefined);
});

test('SF2 reconstrueix els canals esquerre i dret i ajusta els límits del bucle', () => {
  const voice = SoundFont.open(fixture({ stereo: true })).instrument(audio(), 1);
  const note = voice(60, 0.7);
  assert.equal(note.buffer.length, 240);
  assert.equal(note.buffer.numberOfChannels, 2);
  assert.equal(note.buffer.getChannelData(0)[0], 0.25);
  assert.equal(note.buffer.getChannelData(1)[0], 0.5);
  assert.equal(note.loopStart, 32 / 32000);
  assert.equal(note.loopEnd, 208 / 32000);
  assert.equal(note.rate, 2 ** (-5 / 1200));
});

test('SF2 rebutja blocs truncats, versions incompatibles i índexs fora de rang', () => {
  const invalid = /SoundFont 2/;
  assert.throws(() => SoundFont.open(new ArrayBuffer(0)), invalid);
  assert.throws(() => SoundFont.open(fixture().slice(0, -1)), invalid);
  for (const change of [
    b => b.writeUInt32LE(0xffffffff, b.indexOf('smpl') + 4),
    b => b.writeUInt16LE(3, b.indexOf('ifil') + 8),
    b => b.writeUInt16LE(65535, b.indexOf('pbag') + 12),
    b => b.writeUInt16LE(65535, b.indexOf('inst') + 8 + 22 + 20)
  ]) assert.throws(() => SoundFont.open(fixture({ change })), invalid);
  const bank = SoundFont.open(fixture());
  for (const index of [-1, 1.1, 2]) assert.throws(() => bank.instrument(audio(), index), invalid);
});

test('SF2 evita llegir fora del bloc de mostres i no reserva memòria per a mostres impossibles', () => {
  const ctx = audio();
  const input = fixture({ change: b => b.writeUInt32LE(0xffffffff, b.indexOf('shdr') + 8 + 46 + 24) });
  const bank = SoundFont.open(input);
  assert.throws(() => bank.instrument(ctx, 1), /mostres compatibles/);
  assert.equal(bank.instrument(ctx, 0)(65, 1), null);
  assert.equal(ctx.count, 0);
});

test('Els bancs cobreixen la tessitura del solista i del piano d’acompanyament amb notes afinades', () => {
  for (const [id, min, max] of [
    ['piano', 60, 83], ['sax', 46, 70], ['trumpet', 56, 76],
    ['alto', 49, 80], ['club', 48, 83], ['rhodes', 60, 83], ['jazz-guitar', 52, 74]
  ]) {
    const file = fs.readFileSync(path.join(__dirname, '../assets/solo', id + '.sf2'));
    const bank = SoundFont.open(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
    const voice = bank.instrument(audio(), 0);
    for (let midi = min; midi <= max; midi++) {
      const soft = voice(midi, 0.66), loud = voice(midi, 0.81);
      if (!id.endsWith('guitar')) assert.notEqual(soft.buffer, loud.buffer);
      for (const { rate, buffer, loopStart, loopEnd } of [soft, loud]) {
        const sustained = ['sax', 'alto', 'trumpet', 'club'].includes(id);
        assert.equal(loopEnd > loopStart && loopEnd * buffer.sampleRate <= buffer.length, sustained);
        // Una volta de la fonamental ha de tornar a la mateixa fase.
        const data = buffer.getChannelData(0);
        const period = Math.round(buffer.sampleRate * rate / (440 * 2 ** ((midi - 69) / 12)));
        let energy = 0, diff = 0;
        for (let i = 3200; i < 9600; i++) {
          energy += data[i] ** 2;
          diff += (data[i] - data[i - period]) ** 2;
        }
        assert.ok(energy > 1 && diff < energy * 0.25, id + ' ' + midi + ' ' + diff / energy);
      }
    }
  }
});

test('El contrabaix i els set sons de bateria cobreixen totes les intensitats', () => {
  for (const id of ['bass', 'drums']) {
    const file = fs.readFileSync(path.join(__dirname, '../assets/backing', id + '.sf2'));
    const bank = SoundFont.open(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));
    const play = bank.instrument(audio(), 0);
    const notes = id === 'bass' ? Array.from({ length: 32 }, (_, i) => 24 + i) : [36, 37, 38, 40, 42, 51, 82];
    for (const midi of notes) {
      for (let v = 0; v <= 127; v++) assert.ok(play.supports(midi, v / 127), [id, midi, v].join(' '));
      const soft = play(midi, 0.1), loud = play(midi, 1);
      assert.notEqual(soft.buffer, loud.buffer);
      for (const note of [soft, loud]) {
        assert.ok(note.rate > 0 && note.buffer.getChannelData(0).some(x => Math.abs(x) > 0.01));
        assert.equal(note.loopEnd > note.loopStart, id === 'bass');
      }
    }
  }
});

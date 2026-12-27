/* SPDX-FileCopyrightText: 2026 Eric G.
 * SPDX-License-Identifier: GPL-3.0-only
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const window = {};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'theory.js'), 'utf8'), { window });
const Th = window.Theory;

test('les terceres i els seus dominants segueixen el to de cada arribada, inclosa la volta següent', () => {
  const bars = Th.PROGS.thirdsDom;
  const name = ({ pc, q, root }) => Th.symbolText(pc, q, 'jazz', false, root);
  const cadences = [
    'D-7 G7 CΔ7', 'E♭-7 A♭7 D♭Δ7', 'E-7 A7 DΔ7', 'F-7 B♭7 E♭Δ7',
    'F♯-7 B7 EΔ7', 'G-7 C7 FΔ7', 'G♯-7 C♯7 F♯Δ7', 'A-7 D7 GΔ7',
    'B♭-7 E♭7 A♭Δ7', 'B-7 E7 AΔ7', 'C-7 F7 B♭Δ7', 'C♯-7 F♯7 BΔ7'
  ].map(text => text.split(' '));
  for (const key of Th.FOURTHS) for (const i of [0, 1, 2]) {
    const arrival = Th.progressionChord(bars[i][0], key);
    const [, dominant, tonic] = cadences[arrival.pc];
    assert.equal(name(arrival), tonic);
    assert.equal(name(Th.progressionChord(Th.PROGS.thirds[i][0], key)), tonic);
    if (i > 0) assert.equal(name(Th.progressionChord(bars[i - 1][1], key)), dominant);
  }
  for (const key of Th.FOURTHS) for (const next of Th.FOURTHS) {
    const first = Th.progressionChord(bars[0][0], next);
    const [ii, v] = bars[3].map(item => Th.progressionChord(item, key, next));
    assert.deepEqual([ii.q, v.q, first.q], ['m7', '7', 'maj7']);
    assert.equal((ii.pc + 5) % 12, v.pc);
    assert.equal((v.pc + 5) % 12, first.pc);
    assert.deepEqual([ii, v, first].map(name), cadences[first.pc]);
    for (const ch of [ii, v]) for (const scale of [null, 'bebop', 'dimHW']) {
      const info = Th.chordInfo(ch.pc, ch.q, scale ? () => scale : null, ch.root);
      assert.equal(info.pc, ch.pc);
      assert.ok(info.scale.every(n => Th.ACC[n.a] != null));
    }
  }
});

test('les rodes pròpies adopten la grafia de cada tonalitat major i conserven el IV diatònic', () => {
  const display = text => Array.from(Th.parseProgression(text).chords, item => {
    const { pc, q, root } = Th.progressionChord(item, 0);
    return Th.symbolText(pc, q, 'letters', false, root);
  }).join(' ');
  assert.equal(display('Emaj7 | G#maj7 | C#maj7 | D#maj7 | A#maj7'),
    'Emaj7 A♭maj7 D♭maj7 E♭maj7 B♭maj7');
  assert.equal(display('B#m7 E#7 | A#maj7 | A#m7 D#7 | G#maj7 | D#m7 G#7 | C#maj7 | E#m7 A#7 | D#maj7'),
    'Cm7 F7 B♭maj7 B♭m7 E♭7 A♭maj7 E♭m7 A♭7 D♭maj7 Fm7 B♭7 E♭maj7');
  assert.equal(display('Dbmaj7 | Gbmaj7 | Ab7 | Dbmaj7'), 'D♭maj7 G♭maj7 A♭7 D♭maj7');
});

test('els set graus de cada tonalitat conserven la lletra diatònica en transportar la roda', () => {
  const scales = [
    'C D E F G A B', 'F G A B♭ C D E', 'B♭ C D E♭ F G A', 'E♭ F G A♭ B♭ C D',
    'A♭ B♭ C D♭ E♭ F G', 'D♭ E♭ F G♭ A♭ B♭ C', 'F♯ G♯ A♯ B C♯ D♯ E♯',
    'B C♯ D♯ E F♯ G♯ A♯', 'E F♯ G♯ A B C♯ D♯', 'A B C♯ D E F♯ G♯',
    'D E F♯ G A B C♯', 'G A B C D E F♯'
  ];
  const suffixes = ['maj7', 'm7', 'm7', 'maj7', '7', 'm7', 'm7♭5'];
  const harmonize = scale => scale.split(' ').map((note, i) => note + suffixes[i]).join(' | ');
  const source = harmonize(scales[0]);
  const chords = Th.parseProgression(source).chords;
  for (const [i, key] of Th.FOURTHS.entries()) {
    const expected = harmonize(scales[i]);
    assert.equal(Th.transposeProgression(source, key), expected);
    const display = Array.from(chords, item => {
      const { pc, q, root } = Th.progressionChord(item, key);
      assert.equal(pc, (item.pc + key) % 12);
      return Th.symbolText(pc, q, 'letters', false, root);
    });
    assert.equal(display.join(' | '), expected);
  }
});

test('els ii–V determinen la grafia local, també en canviar de tonalitat dins d’una roda pròpia', () => {
  const text = 'Abm7 Db7 | Gbmaj7 | % | Dbm7 Gb7 | Bmaj7 | Ebm7 Ab7 | Dbmaj7';
  const display = Array.from(Th.parseProgression(text).chords, item => {
    const { pc, q, root } = Th.progressionChord(item, 0);
    return Th.symbolText(pc, q, 'jazz', false, root);
  });
  assert.deepEqual(display, ['G♯-7', 'C♯7', 'F♯Δ7', 'F♯Δ7', 'C♯-7', 'F♯7', 'BΔ7', 'E♭-7', 'A♭7', 'D♭Δ7']);
  assert.equal(Th.transposeProgression('F#m7 B7 | Emaj7/G# | Bm7 E7 | Amaj7', 2),
    'G♯m7 C♯7 | F♯maj7/A♯ | C♯m7 F♯7 | Bmaj7');
  assert.equal(Th.transposeProgression('Cmaj7 A7 | Dm7 G7', 6), 'F♯maj7 D♯7 | G♯m7 C♯7');
});

test('la transposició conserva el format, les repeticions i els sufixos originals', () => {
  const text = '  {Dm7  G7 | Cmaj7, % |\nCm7\tF7 | Bbmaj7 | Dø7 G7♭9(♭13) | CΔ7} ';
  const written = '  {Em7  A7 | Dmaj7, % |\nDm7\tG7 | Cmaj7 | Eø7 A7♭9(♭13) | DΔ7} ';
  assert.equal(Th.transposeProgression(text, 2), written);
  assert.equal(Th.transposeProgression(written, -2), text.replace('Bb', 'B♭'));
});

test('les octaves senceres conserven fins i tot les grafies alternatives', () => {
  const text = '{ dbm7 | F#maj7 | C♭7 | % }';
  for (const shift of [0, 12, -12, 24]) assert.equal(Th.transposeProgression(text, shift), text);
});

test('es transposa el baix sense confondre’l amb el sufix 6/9', () => {
  assert.equal(Th.transposeProgression('C/E | G7/Bb | C6/9 | Cm6/9/E♭', 2),
    'D/F♯ | A7/C | D6/9 | Dm6/9/F');
  assert.equal(Th.transposeProgression('A7#5/E#', 2), 'B7#5/G');
  assert.equal(Th.transposeProgression('B7#5/G', -2), 'A7#5/E♯');
});

test('els acords incomplets o incorrectes es conserven durant l’edició', () => {
  const text = 'H7 | Cfoo | G7/ | Cmaj7/xyz | C7/D/O | C7/9 | ? | %';
  assert.equal(Th.transposeProgression(text + ' | Dm7', -2), text + ' | Cm7');
});

test('la grafia coincideix amb la de la pantalla en tots els tipus d’acord', () => {
  for (const q of Th.QUALITY_ORDER) {
    for (const style of ['jazz', 'letters']) {
      for (let pc = 0; pc < 12; pc++) {
        const source = Th.symbolText(pc, q, style);
        for (const shift of [2, 7, 9, -2, -7, -9]) {
          assert.equal(Th.transposeProgression(source, shift), Th.symbolText(pc + shift, q, style));
        }
      }
    }
  }
});

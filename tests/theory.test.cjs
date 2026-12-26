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

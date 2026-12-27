/* SPDX-FileCopyrightText: 2026 Eric G.
 * SPDX-License-Identifier: GPL-3.0-only
 */
/* Teoria musical — grafia de les notes, tipus d’acord, escales, progressions i interpretació del xifrat. */
(function () {
  const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
  const NAT = [0, 2, 4, 5, 7, 9, 11];
  const ACC = { '-2': '𝄫', '-1': '♭', '0': '', '1': '♯', '2': '𝄪' };
  const mod = (n, m) => ((n % m) + m) % m;

  // Cada parella indica el grau (de l’1 al 13) i la distància en semitons des de la fonamental.
  const QUALITIES = {
    maj7: { tones: [[1, 0], [3, 4], [5, 7], [7, 11]], tens: [[9, 2], [11, 5], [13, 9]], jazz: 'Δ7', txt: 'maj7', minor: false, scale: 'ionian' },
    '7': { tones: [[1, 0], [3, 4], [5, 7], [7, 10]], tens: [[9, 2], [13, 9]], jazz: '7', txt: '7', minor: false, scale: 'mixolydian' },
    m7: { tones: [[1, 0], [3, 3], [5, 7], [7, 10]], tens: [[9, 2], [11, 5], [13, 9]], jazz: '-7', txt: 'm7', minor: true, scale: 'dorian' },
    m7b5: { tones: [[1, 0], [3, 3], [5, 6], [7, 10]], tens: [[9, 2], [11, 5], [13, 8]], jazz: 'ø7', txt: 'm7♭5', minor: true, scale: 'locrian2' },
    '7#5': { tones: [[1, 0], [3, 4], [5, 8], [7, 10]], tens: [[9, 2], [11, 6]], jazz: '7♯5', txt: '7♯5', minor: false, scale: 'wholetone' },
    mMaj7: { tones: [[1, 0], [3, 3], [5, 7], [7, 11]], tens: [[9, 2], [11, 5], [13, 9]], jazz: '-Δ7', txt: 'm(maj7)', minor: true, scale: 'melmin' },
    '7b9': { tones: [[1, 0], [3, 4], [5, 7], [7, 10]], tens: [[9, 1], [13, 8]], jazz: '7♭9', txt: '7♭9', scale: 'mixoFlat' },
    m7b5b9: { tones: [[1, 0], [3, 3], [5, 6], [7, 10]], tens: [[9, 1], [11, 5], [13, 8]], jazz: 'ø7♭9', txt: 'm7♭5♭9', minor: true, scale: 'locrian' },
    '7#5b9': { tones: [[1, 0], [3, 4], [5, 8], [7, 10]], tens: [[9, 1], [11, 6]], jazz: '7♯5♭9', txt: '7♯5♭9', scale: 'wholeFlat' },
    '6': { tones: [[1, 0], [3, 4], [5, 7], [6, 9]], tens: [[9, 2]], jazz: '6', txt: '6', minor: false, scale: 'ionian' },
    m6: { tones: [[1, 0], [3, 3], [5, 7], [6, 9]], tens: [[9, 2], [11, 5]], jazz: '-6', txt: 'm6', minor: true, scale: 'melmin' },
    '7sus4': { tones: [[1, 0], [4, 5], [5, 7], [7, 10]], tens: [[9, 2], [13, 9]], jazz: '7sus4', txt: '7sus4', minor: false, scale: 'mixolydian' }
  };
  const QUALITY_ORDER = ['maj7', '7', '7b9', 'm7', 'm7b5', 'm7b5b9', '7#5', '7#5b9', 'mMaj7', '6', 'm6', '7sus4'];

  // La novena natural comparteix la fitxa de la seva tètrada. Les ♭9 tenen fitxa pròpia.
  const NINTH = {
    maj7: ['Δ9', 'Maj9'], '7': ['9', '9'], m7: ['-9', 'm9'],
    m7b5: ['ø9', 'm9♭5'], '7#5': ['9♯5', '9♯5'], mMaj7: ['-Δ9', 'mMaj9']
  };
  // Altres escales d’improvisació. La novena de l’exercici sempre la determina l’acord.
  const ALTERNATIVES = {
    '7': ['bebop', 'dimHW'], '7b9': ['bebop', 'dimHW'], '7#5b9': ['altered'], mMaj7: ['harmonic']
  };
  const SCALES = {
    ionian: [[1, 0], [2, 2], [3, 4], [4, 5], [5, 7], [6, 9], [7, 11]],
    mixolydian: [[1, 0], [2, 2], [3, 4], [4, 5], [5, 7], [6, 9], [7, 10]],
    dorian: [[1, 0], [2, 2], [3, 3], [4, 5], [5, 7], [6, 9], [7, 10]],
    locrian2: [[1, 0], [2, 2], [3, 3], [4, 5], [5, 6], [6, 8], [7, 10]],
    wholetone: [[1, 0], [2, 2], [3, 4], [4, 6], [5, 8], [7, 10]],
    melmin: [[1, 0], [2, 2], [3, 3], [4, 5], [5, 7], [6, 9], [7, 11]],
    mixoFlat: [[1, 0], [2, 1], [3, 4], [4, 5], [5, 7], [6, 8], [7, 10]],
    locrian: [[1, 0], [2, 1], [3, 3], [4, 5], [5, 6], [6, 8], [7, 10]],
    wholeFlat: [[1, 0], [2, 1], [3, 4], [4, 6], [5, 8], [7, 10]],
    // L’octava superior obre la baixada bebop. La sensible i la ♭7 comparteixen línia.
    bebop: [[8, 12], [7, 11], [7, 10], [6, 9], [5, 7], [4, 5], [3, 4], [2, 2], [1, 0]],
    dimHW: [[1, 0], [2, 1], [2, 3], [3, 4], [4, 6], [5, 7], [6, 9], [7, 10]],
    altered: [[1, 0], [2, 1], [2, 3], [3, 4], [4, 6], [5, 8], [7, 10]],
    harmonic: [[1, 0], [2, 2], [3, 3], [4, 5], [5, 7], [6, 8], [7, 11]]
  };

  // Tòniques de la roda de quartes. Al punt de canvi d’armadura fem servir F♯.
  const ROOT_MAJ = [[0, 0], [1, -1], [1, 0], [2, -1], [2, 0], [3, 0], [3, 1], [4, 0], [5, -1], [5, 0], [6, -1], [6, 0]];
  const ROOT_MIN = [[0, 0], [0, 1], [1, 0], [2, -1], [2, 0], [3, 0], [3, 1], [4, 0], [4, 1], [5, 0], [6, -1], [6, 0]];
  // D♯ø7 evita la doble alteració de la cinquena d’E♭ø7.
  const ROOT_HD = ROOT_MIN.map((r, i) => i === 3 ? [1, 1] : r);

  function noteName(n) { return LETTERS[n.l] + ACC[n.a]; }
  function spellRoot(pc, q) {
    // Sense una tonalitat explícita, escrivim el dominant com a V (C♯7 de F♯).
    if (q?.startsWith('7')) return spellInterval(spellRoot(pc - 7, 'maj7'), 5, 7);
    const tbl = q === 'm7b5' || q === 'm7b5b9' ? ROOT_HD : QUALITIES[q]?.minor ? ROOT_MIN : ROOT_MAJ;
    const [l, a] = tbl[mod(pc, 12)];
    return { l, a, pc: mod(pc, 12) };
  }
  // El grau determina la lletra de la nota i la distància en semitons en determina l’alteració.
  function spellInterval(root, deg, semis) {
    const l = mod(root.l + deg - 1, 7);
    const pc = mod(root.pc + semis, 12);
    const a = mod(pc - NAT[l] + 6, 12) - 6;
    return { l, a, pc };
  }
  function degLabel(deg, semis) {
    const major = { 1: 0, 2: 2, 3: 4, 4: 5, 5: 7, 6: 9, 7: 11, 8: 12, 9: 2, 11: 5, 13: 9 }[deg];
    let d = mod(semis - major + 6, 12) - 6;
    const pre = { '-2': '𝄫', '-1': '♭', '0': '', '1': '♯' }[d] ?? '';
    return pre + deg;
  }

  // Calcula les notes, les tensions i l’escala a partir de la fonamental indicada.
  function chordInfo(pc, q, chooseScale, root = spellRoot(pc, q)) {
    const Q = QUALITIES[q];
    const mk = ([deg, s]) => { const n = spellInterval(root, deg, s); return { deg, semis: s, label: degLabel(deg, s), name: noteName(n), l: n.l, a: n.a, pc: n.pc }; };
    const tones = Q.tones.map(mk);
    const tens = Q.tens.map(mk);
    const alternatives = ALTERNATIVES[q] || [];
    const scaleId = chooseScale && alternatives.length ? chooseScale([Q.scale, ...alternatives]) : Q.scale;
    // En un dominant amb ♭9, la baixada bebop també passa per la novena menor.
    const scale = SCALES[scaleId].map(interval =>
      mk(scaleId === 'bebop' && q === '7b9' && interval[0] === 2 ? [2, 1] : interval));
    const info = { pc: root.pc, q, root, rootName: LETTERS[root.l], rootAcc: ACC[root.a], tones, tens, scale, scaleId, alternatives };
    if (scaleId === 'dimHW') {
      // Mateixes parelles al pentagrama i al solo. En baixar partim de l’octava superior.
      const [one, flatTwo, sharpTwo, three, sharpFour, five, six, seven] = scale;
      info.dimPairs = {
        up: [[one, flatTwo], [sharpTwo, three], [sharpFour, five], [six, seven]],
        down: [[mk([8, 12]), seven], [six, five], [sharpFour, three], [sharpTwo, flatTwo]]
      };
    }
    return info;
  }
  function symbol(pc, q, style, ninth = false, r = spellRoot(pc, q)) {
    const Q = QUALITIES[q];
    const [jazz, letters] = ninth && NINTH[q] ? NINTH[q] : [Q.jazz, Q.txt];
    return { root: LETTERS[r.l], acc: ACC[r.a], suf: style === 'letters' ? letters : jazz };
  }
  function symbolText(pc, q, style, ninth, root) { const s = symbol(pc, q, style, ninth, root); return s.root + s.acc + s.suf; }

  // ---- Interpretació del xifrat introduït per l’usuari ----
  const SUFFIX = [
    [/^(maj9|Maj9|ma9|M9|Δ9|\^9)$/, 'maj7', true],
    [/^9$/, '7', true],
    [/^(m9|-9|min9)$/, 'm7', true],
    [/^(m9b5|-9b5|ø9)$/, 'm7b5', true],
    [/^9#5$/, '7#5', true],
    [/^(mMaj9|mmaj9|mM9|m\(maj9\)|-Δ9|mΔ9)$/, 'mMaj7', true],
    [/^(maj7|Maj7|maj13|ma7|M7|Δ7?|\^7?|maj|7M)$/, 'maj7'],
    [/^(m7b5|-7b5|ø7?|h7?|mi7b5|min7b5)$/, 'm7b5'],
    [/^(m\(maj7\)|mMaj7|mM7|mmaj7|m\^7|-Δ7?|-\^7?|-maj7|minmaj7|mΔ7?)$/, 'mMaj7'],
    [/^(7b9|13b9|7b9b13)$/, '7b9'],
    [/^(m7b5b9|-7b5b9|ø7?b9)$/, 'm7b5b9'],
    [/^(7#5b9|7b9#5)$/, '7#5b9'],
    [/^(7#5|\+7|7\+|aug7|7aug|7\+5)$/, '7#5'],
    [/^(7sus4?|9sus4?|sus4?|13sus4?|7sus2)$/, '7sus4'],
    [/^(m6|-6|mi6|min6|m69|-69)$/, 'm6'],
    [/^(6|69|6\/9|maj6|M6)$/, '6'],
    [/^(m7|m11|m13|-7|-11|-13|mi7|min7|-|m|mi|min)$/, 'm7'],
    [/^(7|11|13|7#9|7#11|7b13|7alt|alt|9#11|13#11)$/, '7'],
    [/^$/, 'maj7']
  ];
  function parseChord(tok) {
    const m = /^([A-Ga-g])([b#♭♯]?)(.*)$/.exec(tok.trim());
    if (!m) return null;
    const l = LETTERS.indexOf(m[1].toUpperCase());
    const a = m[2] === 'b' || m[2] === '♭' ? -1 : m[2] ? 1 : 0;
    const suf = m[3].replace(/♭/g, 'b').replace(/♯/g, '#').replace(/\/.*$/, '').replace(/\s/g, '');
    // Admet també el xifrat que apareix a la pràctica, com C7♭9(♭13).
    const extra = /\((b13|#11)\)$/.exec(suf);
    const base = extra ? suf.slice(0, extra.index) : suf;
    for (const [re, q, ninth] of SUFFIX) {
      if (!re.test(base)) continue;
      const chord = { pc: mod(NAT[l] + a, 12), q, ninth: !!ninth || q.endsWith('b9') };
      if (extra) {
        const label = extra[1].replace('b', '♭').replace('#', '♯');
        if (!QUALITIES[q].tens.some(([degree, semis]) => degLabel(degree, semis) === label)) return null;
        chord.extension = label;
      }
      return chord;
    }
    return null;
  }
  // En una roda pròpia, un ii–V o un V–I pot anunciar un canvi de tonalitat.
  // Només en deduïm la grafia. Les altures introduïdes sempre es conserven.
  function localKeys(chords) {
    const changes = chords.filter(ch => !ch.repeat);
    if (changes.length < 2) return;
    const tonic = ch => ['maj7', '6', 'mMaj7', 'm6'].includes(ch.q);
    let key;
    for (let i = 0; i < changes.length; i++) {
      const ch = changes[i], next = changes[i + 1];
      if (next && mod(next.pc - ch.pc, 12) === 5) {
        if (ch.q.startsWith('m7') && next.q.startsWith('7')) key = mod(ch.pc - 2, 12);
        if (ch.q.startsWith('7') && (tonic(next) || (key == null && next.q === 'm7'))) key = next.pc;
      }
      if (tonic(ch)) {
        // En una tonalitat major només el I i el IV són maj7 diatònics.
        // Per exemple, després d’Emaj7, Amaj7 pot ser el IV i A♭maj7 obre un altre to.
        const intervals = ch.q === 'maj7' ? [0, 5] : NAT;
        if (key == null || !intervals.includes(mod(ch.pc - key, 12))) key = ch.pc;
      }
      if (key != null) ch.tonic = key;
    }
    for (let i = 1; i < chords.length; i++) {
      if (chords[i].repeat) chords[i].tonic = chords[i - 1].tonic;
    }
  }
  // Conservem el xifrat i el format de la progressió mentre l’usuari l’edita.
  function transposeProgression(text, offset) {
    const shift = mod(offset, 12);
    if (!shift) return text;
    const tokens = /[^\s,|{}]+/g;
    const items = Array.from(text.matchAll(tokens), ([token]) => {
      // La barra de 6/9 forma part del sufix. Un baix explícit també s’ha de transposar.
      const parts = /^([A-Ga-g][b#♭♯]?)([^/]*(?:6\/9)?)(?:\/([A-Ga-g][b#♭♯]?))?$/.exec(token);
      if (!parts) return null;
      const [, name, suffix, bass] = parts;
      const chord = parseChord(name + suffix);
      return chord && { ...chord, suffix, bass };
    });
    localKeys(items.filter(Boolean));
    let index = 0;
    return text.replace(tokens, token => {
      const item = items[index++];
      if (!item) return token;
      const { pc, q, root, suffix, bass } = progressionChord(item, shift);
      const name = noteName(root || spellRoot(pc, q)) + suffix;
      if (!bass) return name;
      // En una inversió, el baix conserva la grafia del grau (C/E passa a D/F♯).
      const bassPc = mod(parseChord(bass).pc + shift, 12);
      // L’editor només admet alteracions simples.
      const tone = chordInfo(pc, q, null, root).tones.find(n => n.pc === bassPc && Math.abs(n.a) <= 1);
      return name + '/' + noteName(tone || spellRoot(bassPc, 'maj7'));
    });
  }
  // El percentatge permet escriure el signe musical amb qualsevol teclat.
  const isRepeat = token => token === '%' || token === '𝄎';
  // Amb barres, els acords entre dues barres comparteixen compàs.
  // Sense barres conservem les rodes antigues, amb un compàs per acord.
  function parseProgression(text, beats = Infinity, tonic) {
    const source = String(text || '').trim().replace(/^\{(.*)\}$/s, '$1');
    const limit = Number.isInteger(beats) && beats > 0 ? beats : Infinity;
    const bars = [], bad = [];
    let overflow = false, previous = null;
    for (const part of source.split(source.includes('|') ? '|' : /[\s,]+/)) {
      const bar = [];
      for (const token of part.split(/[\s,]+/).filter(Boolean)) {
        // El signe conserva una casella pròpia i allarga l’últim acord, fins i tot entre compassos.
        if (isRepeat(token) && previous) {
          bar.push({ ...previous, repeat: true });
          continue;
        }
        const chord = parseChord(token);
        if (chord) {
          bar.push(chord);
          previous = chord;
        } else bad.push(token);
      }
      // Si s'escurça el compàs, conservem tots els acords amb un mínim d'un temps.
      if (bar.length > limit) overflow = true;
      for (let i = 0; i < bar.length; i += limit) bars.push(bar.slice(i, i + limit));
    }
    const chords = bars.flat();
    if (tonic == null) localKeys(chords);
    else for (const chord of chords) chord.tonic = tonic;
    return { bars, chords, bad, overflow };
  }

  // Cada maj7 té tonalitat pròpia. El dominant anterior comparteix la seva grafia.
  function majorThirds(dominants) {
    const { bars } = parseProgression(dominants
      ? 'Abmaj7 B7 | Emaj7 G7 | Cmaj7 | Dm7 G7'
      : 'Abmaj7 | Emaj7 | Cmaj7 | %');
    // El ii–V del quart compàs està escrit en do i prepara l’obertura de la volta següent.
    if (dominants) for (const item of bars[3]) item.nextOpening = bars[0][0];
    return bars;
  }
  // La franja i el motor resolen cada acord respecte a la mateixa tonalitat.
  function progressionChord(item, key, nextKey = key) {
    if (key == null) return item;
    const offset = item.nextOpening ? nextKey + item.nextOpening.pc : key;
    const pc = mod(offset + item.pc, 12);
    if (item.tonic == null) return { ...item, pc };
    // Conservem el grau respecte a la tònica escrita, també en transportar un instrument.
    const distance = mod(item.pc - item.tonic, 12);
    const degree = NAT.indexOf(distance) + 1;
    if (!degree) return { ...item, pc };
    const tonic = spellRoot(offset + item.tonic, 'maj7');
    const root = spellInterval(tonic, degree, distance);
    // Evitem els dobles sostinguts a la fonamental i els triples a les escales
    // de dominant. El viiø de F♯ major sí que necessita la lletra E♯.
    if (Math.abs(root.a) > 1 || (root.a && NAT.includes(pc) && item.q.startsWith('7'))) return { ...item, pc };
    return { ...item, pc, root };
  }

  // A Rhythm changes, la segona A reposa a la tònica abans del pont de dominants.
  const rhythmA = 'C6 Am7 | Dm7 G7 | Em7 A7 | Dm7 G7 | Gm7 C7 | Fmaj7 Fm7';
  const turnaroundA = rhythmA + ' | Em7 A7 | Dm7 G7';
  const rhythmB = 'E7 | % | A7 | % | D7 | % | G7 | %';
  const inC = text => parseProgression(text, Infinity, 0).bars;
  const PROGS = {
    'ii-V-I': inC('Dm7 | G7 | Cmaj7 | %'),
    'ii-V-i': inC('Dm7b5 | G7 | CmMaj7 | %'),
    blues: inC('C7 | F7 | C7 | Gm7 C7 | F7 | F7 | C7 | A7 | Dm7 | G7 | C7 A7 | Dm7 G7'),
    rhythm: inC([turnaroundA, rhythmA + ' | C6 | %', rhythmB, turnaroundA].join(' | ')),
    thirds: majorThirds(false),
    thirdsDom: majorThirds(true)
  };
  const PROG_ORDER = Object.keys(PROGS);

  // Ordre de les fonamentals al mapa d’acords segons el cicle de quartes.
  const FOURTHS = [0, 5, 10, 3, 8, 1, 6, 11, 4, 9, 2, 7];

  window.Theory = { LETTERS, NAT, ACC, QUALITIES, QUALITY_ORDER, SCALES, PROGS, PROG_ORDER, FOURTHS, mod, chordInfo, symbol, symbolText, spellRoot, noteName, parseChord, transposeProgression, parseProgression, progressionChord, isRepeat };
})();

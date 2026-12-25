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

  // Grafia preferent de la fonamental segons el tipus d’acord.
  const ROOT_MAJ = [[0, 0], [1, -1], [1, 0], [2, -1], [2, 0], [3, 0], [4, -1], [4, 0], [5, -1], [5, 0], [6, -1], [6, 0]];
  const ROOT_MIN = [[0, 0], [0, 1], [1, 0], [2, -1], [2, 0], [3, 0], [3, 1], [4, 0], [4, 1], [5, 0], [6, -1], [6, 0]];
  // D♯ø7 evita la doble alteració de la cinquena d’E♭ø7.
  const ROOT_HD = ROOT_MIN.map((r, i) => i === 3 ? [1, 1] : r);

  function noteName(n) { return LETTERS[n.l] + ACC[n.a]; }
  function spellRoot(pc, q) {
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

  // Calcula les notes, les tensions i l’escala en el to escrit de l’instrument.
  function chordInfo(pc, q, chooseScale) {
    const Q = QUALITIES[q];
    const root = spellRoot(pc, q);
    const mk = ([deg, s]) => { const n = spellInterval(root, deg, s); return { deg, semis: s, label: degLabel(deg, s), name: noteName(n), l: n.l, a: n.a, pc: n.pc }; };
    const tones = Q.tones.map(mk);
    const tens = Q.tens.map(mk);
    const alternatives = ALTERNATIVES[q] || [];
    const scaleId = chooseScale && alternatives.length ? chooseScale([Q.scale, ...alternatives]) : Q.scale;
    // En un dominant amb ♭9, la baixada bebop també passa per la novena menor.
    const scale = SCALES[scaleId].map(interval =>
      mk(scaleId === 'bebop' && q === '7b9' && interval[0] === 2 ? [2, 1] : interval));
    return { pc: root.pc, q, root, rootName: LETTERS[root.l], rootAcc: ACC[root.a], tones, tens, scale, scaleId, alternatives };
  }
  function symbol(pc, q, style, ninth = false) {
    const Q = QUALITIES[q]; const r = spellRoot(pc, q);
    const [jazz, letters] = ninth && NINTH[q] ? NINTH[q] : [Q.jazz, Q.txt];
    return { root: LETTERS[r.l], acc: ACC[r.a], suf: style === 'letters' ? letters : jazz };
  }
  function symbolText(pc, q, style, ninth) { const s = symbol(pc, q, style, ninth); return s.root + s.acc + s.suf; }

  // ---- Progressions amb graus relatius a la tònica ----
  const PROGS = {
    'ii-V-I': [[2, 'm7'], [7, '7'], [0, 'maj7']],
    'ii-V-i': [[2, 'm7b5'], [7, '7'], [0, 'mMaj7']],
    blues: [[0, '7'], [5, '7'], [0, '7'], [7, 'm7'], [0, '7'], [5, '7'], [5, '7'], [0, '7'], [9, '7'], [2, 'm7'], [7, '7'], [0, '7'], [9, '7'], [2, 'm7'], [7, '7']],
    rhythm: [[0, '6'], [9, 'm7'], [2, 'm7'], [7, '7'], [4, 'm7'], [9, '7'], [2, 'm7'], [7, '7'], [7, 'm7'], [0, '7'], [5, 'maj7'], [5, 'm7'], [4, 'm7'], [9, '7'], [2, 'm7'], [7, '7']],
    thirds: [[7, '7'], [0, 'maj7'], [3, '7'], [8, 'maj7'], [11, '7'], [4, 'maj7']],
    turnaround: [[0, 'maj7'], [9, '7'], [2, 'm7'], [7, '7'], [4, 'm7'], [9, '7'], [2, 'm7'], [7, '7']]
  };
  const PROG_ORDER = ['ii-V-I', 'ii-V-i', 'blues', 'rhythm', 'turnaround', 'thirds'];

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
    const suf = m[3].replaceAll('♭', 'b').replaceAll('♯', '#').replace(/\/.*$/, '').replace(/\s/g, '');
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
  // Amb barres, els acords entre dues barres comparteixen compàs.
  // Sense barres conservem les rodes antigues, amb un compàs per acord.
  function parseProgression(text, beats = Infinity) {
    const source = String(text || '').trim().replace(/^\{(.*)\}$/s, '$1');
    const limit = Number.isInteger(beats) && beats > 0 ? beats : Infinity;
    const bars = [], bad = [];
    let overflow = false;
    for (const part of source.split(source.includes('|') ? '|' : /[\s,]+/)) {
      const bar = [];
      for (const token of part.split(/[\s,]+/).filter(Boolean)) {
        const chord = parseChord(token);
        if (chord) bar.push(chord);
        else bad.push(token);
      }
      // Si s'escurça el compàs, conservem tots els acords amb un mínim d'un temps.
      if (bar.length > limit) overflow = true;
      for (let i = 0; i < bar.length; i += limit) bars.push(bar.slice(i, i + limit));
    }
    return { bars, chords: bars.flat(), bad, overflow };
  }

  // Ordre de les fonamentals al mapa d’acords segons el cicle de quartes.
  const FOURTHS = [0, 5, 10, 3, 8, 1, 6, 11, 4, 9, 2, 7];

  window.Theory = { LETTERS, NAT, ACC, QUALITIES, QUALITY_ORDER, SCALES, PROGS, PROG_ORDER, FOURTHS, mod, chordInfo, symbol, symbolText, spellRoot, noteName, parseChord, parseProgression };
})();

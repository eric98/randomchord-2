/* SPDX-FileCopyrightText: 2026 Eric G.
 * SPDX-License-Identifier: GPL-3.0-only
 */
/* Frases originals de quatre compassos. Les durades s’expressen en pulsacions. */
{
  // Registres de fraseig en so real, independentment de l’afinació de lectura.
  // Reservem els extrems per al desenvolupament de la línia i les resolucions.
  const ranges = {
    guitar: [52, 74], piano: [60, 83], sax: [46, 70], trumpet: [56, 76],
    alto: [49, 76]
  };
  const center = ([low, high]) => Math.floor((low + high) / 2);
  const pick = list => list[Math.floor(Math.random() * list.length)];
  // El solista insinua el swing. La base i la marimba mantenen el seu propi patró.
  const offbeat = (style, bpm, p) => style === 'swing' ? p?.offbeat ?? (bpm > 200 ? 0.52 : 0.55) : 0.5;
  const inChord = (info, midi, transpose) => info.tones.some(n => n.pc === (midi + transpose) % 12);

  // Mediana entre solos amb el mateix pes per interpretació (Jazzomat, ODbL 1.0).
  // Les durades s'expressen en pulsacions i el retard en segons.
  // Franges de tempo: bpm medians, solos, notes per pulsació dins la frase,
  // durada de frase, fraccions d'inicis i atacs febles, posició del contratemps.
  // Ocupació: percentils 1, 5, 10, 25, 50, 75, 90, 95 i 99 de durada / interval.
  // Files per pulsació i contratemps, en cada cas abans de pas o repetició,
  // abans de salt i amb l'interval següent encara desconegut.
  const profiles = {
    parker: {
      density: 2.1227, span: 7.05186, start: 0.8461538, weak: 0.7240143,
      register: 65.0, repeat: 0.0114613, leap: 0.3915663, wide: 0.1086142, returnStep: 0.3529412,
      offbeat: 0.56802, lag: 0.01886621, lagBeats: 0.04795, final: 0.93123, pause: 2.02791,
      firstGain: 1.01951, lastGain: 0.9367, weakGain: 0.996, beatGain: 1.00757,
      wind: { vibrato: [15 / 121, 79 / 126, 88 / 99], slide: 143 / 5672, bend: 20 / 5672, fall: 4 / 5672 },
      tempi: [
        [72.1, 6, 3.66484, 4.38389, 0.9473684, 0.8513333, 0.48619],
        [165.0, 5, 2.14048, 7.87125, 0.8461538, 0.7240143, 0.60976],
        [225.7, 5, 1.78556, 7.57303, 0.7272727, 0.6353276, 0.56731],
        [299.4, 1, 1.81219, 10.9449, 0.5, 0.6189591, 0.52859],
      ],
      gates: [
        [0.56287, 0.67542, 0.7759, 0.86486, 0.92527, 0.96348, 0.99605, 1.0, 1.0],
        [0.54645, 0.62473, 0.70188, 0.81739, 0.8991, 0.95879, 0.98499, 0.99478, 1.0],
        [0.54533, 0.65548, 0.72374, 0.83333, 0.91892, 0.96154, 0.99154, 1.0, 1.0],
        [0.5729, 0.71944, 0.79496, 0.8655, 0.91667, 0.96922, 0.99231, 1.0, 1.0],
        [0.47231, 0.61272, 0.70268, 0.81111, 0.92308, 0.96552, 0.98754, 1.0, 1.0],
        [0.50119, 0.67396, 0.74835, 0.83918, 0.91667, 0.96562, 1.0, 1.0, 1.0],
      ]
    },
    baker: {
      density: 1.46145, span: 12.05567, start: 0.6458333, weak: 0.5521145,
      register: 68.0, repeat: 0.0548057, leap: 0.3281599, wide: 0.0640596, returnStep: 0.1625,
      offbeat: 0.53455, lag: 0.02336735, lagBeats: 0.06669, final: 0.64185, pause: 2.42789,
      firstGain: 1.01104, lastGain: 0.93573, weakGain: 1.00177, beatGain: 0.99943,
      wind: { vibrato: [10 / 60, 47 / 94, 22 / 42], slide: 20 / 1428, bend: 1 / 1428, fall: 2 / 1428 },
      tempi: [
        [65.2, 1, 2.59262, 4.60917, 0.6666667, 0.7751938, 0.51544],
        [169.8, 5, 1.44777, 12.07065, 0.625, 0.5672515, 0.55056],
        [213.8, 2, 1.2892, 10.20851, 0.7055556, 0.5286044, 0.5159],
      ],
      gates: [
        [0.37424, 0.48799, 0.59631, 0.73536, 0.83415, 0.90721, 0.94867, 0.96797, 0.97689],
        [0.47231, 0.51487, 0.5855, 0.72163, 0.8531, 0.90959, 0.93535, 0.96071, 0.97439],
        [0.36133, 0.49835, 0.5873, 0.73255, 0.84259, 0.89544, 0.94344, 0.96424, 0.97493],
        [0.45124, 0.55725, 0.63268, 0.75412, 0.8348, 0.90162, 0.94183, 0.95626, 0.97785],
        [0.37926, 0.47827, 0.53717, 0.68311, 0.78317, 0.88326, 0.92424, 0.94797, 0.96665],
        [0.40414, 0.51588, 0.59697, 0.72726, 0.82492, 0.89741, 0.94034, 0.95471, 0.97807],
      ]
    },
    metheny: {
      density: 1.47625, span: 11.94002, start: 0.6633333, weak: 0.568999,
      register: 63.5, repeat: 0.0682747, leap: 0.387044, wide: 0.0907147, returnStep: 0.1623048,
      offbeat: 0.51575, lag: 0.00878401, lagBeats: 0.03899, final: 0.56677, pause: 1.54802,
      firstGain: 1.02612, lastGain: 0.93251, weakGain: 1.00015, beatGain: 0.99775,
      guitar: { slide: 78 / 2374, bend: 3 / 2374, fall: 13 / 2374 },
      tempi: [
        [127.7, 1, 2.87614, 10.9321, 0.6666667, 0.7807229, 0.5185],
        [242.1, 1, 1.52788, 11.78102, 0.4705882, 0.5817308, 0.51969],
        [307.4, 2, 1.37026, 12.3913, 0.6633333, 0.5514669, 0.5114],
      ],
      gates: [
        [0.36548, 0.49004, 0.56254, 0.69112, 0.78372, 0.85412, 0.91949, 0.94072, 0.97573],
        [0.4134, 0.45928, 0.53313, 0.65731, 0.74267, 0.82231, 0.88388, 0.90551, 0.96339],
        [0.3702, 0.47072, 0.54866, 0.6794, 0.76037, 0.83752, 0.9013, 0.93408, 0.97311],
        [0.38619, 0.54785, 0.60294, 0.69342, 0.79343, 0.86173, 0.90945, 0.94051, 0.96387],
        [0.34038, 0.45103, 0.51426, 0.61612, 0.70567, 0.79865, 0.88376, 0.92871, 0.97773],
        [0.36386, 0.49837, 0.5554, 0.66072, 0.77166, 0.84525, 0.89993, 0.93907, 0.97805],
      ]
    },
    hancock: {
      density: 1.61384, span: 9.91431, start: 0.44, weak: 0.6028037,
      register: 65.0, repeat: 0.0170068, leap: 0.3555556, wide: 0.0969388, returnStep: 0.2352941,
      offbeat: 0.51127, lag: 0.01429705, lagBeats: 0.06659, final: 0.73478, pause: 3.34343,
      firstGain: 1.04113, lastGain: 0.99017, weakGain: 0.99962, beatGain: 1.00053,
      gates: [
        [0.48457, 0.74419, 0.79953, 0.90323, 0.95349, 0.98581, 1.0, 1.0, 1.0],
        [0.3372, 0.56935, 0.72359, 0.87805, 0.93421, 0.97971, 1.0, 1.0, 1.0],
        [0.4299, 0.63467, 0.77966, 0.88, 0.94872, 0.98571, 1.0, 1.0, 1.0],
        [0.50112, 0.73712, 0.8088, 0.9, 0.94737, 0.98238, 1.0, 1.0, 1.0],
        [0.29482, 0.48939, 0.66134, 0.8, 0.93333, 0.98276, 1.0, 1.0, 1.0],
        [0.28803, 0.63213, 0.73851, 0.88889, 0.94118, 0.98423, 1.0, 1.0, 1.0],
      ]
    },
  };
  // Finestres recurrents de sis notes en almenys dos solos del mateix músic.
  // Les etiquetes se solapen. Per als canvis sumem els recomptes dels tres
  // contextos harmònics abans de dividir, sense fer mitjanes de percentatges.
  const vocabularyStats = {
    parker: {
      share: 1454 / 4135, weak: 0.7448, steps: 455 / 1454, thirds: 396 / 1454,
      wide: 272 / 1454, repeat: 21 / 1454, semitone: 527 / 1454, enclosure: 143 / 1454,
      iiV: { cross: 154 / 190, motif: 86 / 152, stable: 38 / 190, carry: 161 / 190 },
      major: { cross: 88 / 106, motif: 46 / 87, stable: 26 / 106, carry: 80 / 106 },
      minor: { cross: 82 / 92, motif: 44 / 80, stable: 30 / 92, carry: 69 / 92 }
    },
    baker: {
      share: 183 / 1062, weak: 0.5738, steps: 85 / 183, thirds: 16 / 183,
      wide: 6 / 183, repeat: 7 / 183, semitone: 52 / 183, enclosure: 16 / 183,
      iiV: { cross: 58 / 63, motif: 21 / 56, stable: 18 / 63, carry: 58 / 63 },
      major: { cross: 24 / 26, motif: 7 / 24, stable: 10 / 26, carry: 21 / 26 },
      minor: { cross: 26 / 29, motif: 9 / 26, stable: 10 / 29, carry: 23 / 29 }
    },
    metheny: {
      share: 407 / 1895, weak: 0.6339, steps: 134 / 407, thirds: 19 / 407,
      wide: 6 / 407, repeat: 21 / 407, semitone: 205 / 407, enclosure: 20 / 407,
      iiV: { cross: 39 / 43, motif: 11 / 38, stable: 11 / 43, carry: 41 / 43 },
      major: { cross: 40 / 47, motif: 12 / 39, stable: 10 / 47, carry: 44 / 47 },
      minor: { cross: 20 / 22, motif: 8 / 19, stable: 7 / 22, carry: 19 / 22 }
    },
    hancock: {
      // Cap cadència classificada. Apliquem la conducció harmònica general.
      share: 615 / 2121, weak: 0.5951, steps: 373 / 615, thirds: 38 / 615,
      wide: 34 / 615, repeat: 2 / 615, semitone: 325 / 615, enclosure: 48 / 615
    }
  };
  // Cada interpretació pesa igual. Afegim a cada franja l’equivalent a
  // un solo amb la mediana del músic per moderar els extrems poc poblats.
  // Amb una sola franja (Hancock) conservem el perfil global a tot tempo.
  function phrasing(profile, bpm) {
    if (!Object.prototype.hasOwnProperty.call(profiles, profile)) return null;
    const p = { ...profiles[profile], vocab: vocabularyStats[profile] };
    const { tempi } = p;
    if (!tempi) return p;
    const b = tempi.findIndex(row => row[0] >= bpm);
    const hi = b < 0 ? tempi.length - 1 : b, lo = b > 0 ? b - 1 : hi;
    const mix = lo === hi ? 0 : (bpm - tempi[lo][0]) / (tempi[hi][0] - tempi[lo][0]);
    const smooth = (i, k, median) => (tempi[i][1] * tempi[i][k] + median) / (tempi[i][1] + 1);
    for (const [k, key] of ['density', 'span', 'start', 'weak', 'offbeat'].entries())
      p[key] = (1 - mix) * smooth(lo, k + 2, p[key]) + mix * smooth(hi, k + 2, p[key]);
    return p;
  }

  function phrase() {
    // Conservem el ritme i el contorn del motiu per reprendre’l al tercer compàs.
    const sign = Math.random() < 0.5 ? -1 : 1;
    return {
      direction: sign, last: null, target: null, rhythm: null,
      motif: pick([
        [2, 2, -1, -3], [3, -2, 4, 2], [4, -2, -2, -2], [2, 3, 2, -4], [-2, 5, -2, 3]
      ]).map(step => sign * step)
    };
  }

  // Caselles de corxera. Els buits entre grups deixen respirar la frase.
  function rhythm(bar, beats, style, bpm) {
    const slots = beats * 2, hits = [];
    const sparse = bpm > 185 || style === 'ballad';
    const end = slots - (bar === 3 ? 2 : bar === 1 ? 1 : 0);
    let i = bar === 3 ? 0 : pick(style === 'reggae' ? [0, 1, 1, 3] : [0, 0, 1, 2]);
    let run = 0;
    while (i < end) {
      hits.push(i);
      if (!run && !sparse && Math.random() < 0.3) run = pick([2, 3, 4]);
      if (run) { i++; run--; }
      else i += pick(sparse ? [1, 2, 2, 3, 4] : [1, 1, 2, 2, 3]);
    }
    return hits;
  }

  // El primer atac situa la frase respecte al pols. Després triem quines
  // corxeres lliguem, amb preferència per conservar els contratemps.
  function profileRhythm(p, beat, length, pickup, fast = false) {
    const first = !pickup && Math.random() < p.start ? 1 : 0;
    const slots = Array.from({ length: 2 * length - first }, (_, i) => 2 * beat + i + first);
    const count = Math.max(1, Math.round(length * p.density + Math.random() * 2 - 1));
    // Als tempos lents podem començar la ràfega a la primera semicorxera
    // feble. El darrer atac queda com a màxim a l’última corxera.
    const weakTarget = Math.floor(count * p.weak + Math.random());
    if (fast && p.density > 2 && slots.length > 2) {
      const room = slots.length - 1 + first;
      const extra = Math.min(room, Math.max(count - slots.length, weakTarget - length));
      if (extra > 0) {
        const start = Math.floor(Math.random() * (room - extra + 1));
        for (let i = start + extra - 1; i >= start; i--)
          slots.splice(i + 1 - first, 0, 2 * beat + i + 0.5);
      }
    }
    // Conservem l'atac inicial i aproximem el nombre mesurat d'atacs
    // febles sense exigir més contratemps dels que caben al tram.
    while (slots.length > count) {
      const weak = slots.filter(s => s % 2).length;
      const removeWeak = weak > Math.max(first, weakTarget) || slots.length - weak === 1 - first;
      const weights = slots.map((s, i) => {
        if (!i) return 0;
        if (Boolean(s % 2) !== removeWeak) return 0;
        const gap = (slots[i + 1] ?? 2 * (beat + length)) - slots[i - 1];
        return (s % 2 ? 1 - p.weak : p.weak) / (gap * gap);
      });
      let r = Math.random() * weights.reduce((sum, w) => sum + w, 0);
      slots.splice(weights.findIndex(w => (r -= w) < 0), 1);
    }
    return slots;
  }

  // Les semicorxeres són regulars. El swing s’aplica a les corxeres soltes.
  function attackTime(slots, k, swing) {
    const s = slots[k];
    if (!Number.isInteger(s) || s - slots[k - 1] === 0.5 || slots[k + 1] - s === 0.5) return s / 2;
    return Math.floor(s / 2) + (s % 2 ? swing : 0);
  }

  // Respectem la direcció del motiu dins de la classe d’interval triada.
  // Si el registre o l’acord la fan impossible, preval la conducció de veus.
  function profilePitch(p, pool, aim, prior, lastInterval) {
    // Les proporcions provenen de tots els intervals de les frases,
    // inclosos els dels motius que només s’han observat una vegada.
    const r = Math.random();
    if (r < p.repeat && pool.includes(prior)) return prior;
    const jump = r >= p.repeat && r < p.repeat + p.leap;
    const wide = jump && r < p.repeat + p.wide;
    if (Math.abs(lastInterval) >= 5) {
      const back = Math.random() < p.returnStep;
      const options = pool.filter(m => {
        const step = m - prior;
        if (!step || Math.abs(step) > 5) return false;
        return back === (step * lastInterval < 0 && Math.abs(step) <= 2);
      });
      if (options.length) return nearest(options, aim, prior);
    }
    const choices = pool.filter(m => {
      const distance = Math.abs(m - prior);
      if (wide) return distance >= 5 && distance <= 7;
      return jump ? distance >= 3 && distance <= 4 : distance > 0 && distance <= 2;
    });
    return nearest(choices.length ? choices : pool, aim, prior);
  }

  function pitches(tones, transpose, low, high) {
    const pcs = new Set(tones.map(n => (n.pc - transpose + 12) % 12));
    const pool = [];
    for (let m = low; m <= high; m++) if (pcs.has(m % 12)) pool.push(m);
    return pool;
  }

  function nearest(pool, aim, previous) {
    // Penalitzem les repeticions i els salts grans, fins i tot si canvia la tonalitat.
    const cost = m => Math.abs(m - aim) + (previous === null ? 0 :
      (m === previous ? 3 : 0) + 3 * Math.max(0, Math.abs(m - previous) - 5));
    return pool.reduce((a, b) => cost(a) <= cost(b) ? a : b);
  }

  function opening(pool, previous, range, p) {
    if (p) {
      const mid = register(p, range);
      const close = pool.filter(m => Math.abs(m - mid) <= (previous == null ? 4 : 6) &&
        (previous == null || (m !== previous && Math.abs(m - previous) <= 5)));
      if (close.length) return pick(close);
    }
    if (previous == null) {
      const middle = pool.filter(m => Math.abs(m - center(range)) <= 6);
      return pick(middle.length && Math.random() < 0.7 ? middle : pool);
    }
    const nearby = pool.filter(m => m !== previous && Math.abs(m - previous) <= 7);
    return nearby.length ? pick(nearby) : nearest(pool, previous, previous);
  }

  function register(p, range) {
    return p ? Math.max(range[0] + 4, Math.min(range[1] - 4, p.register)) : center(range);
  }

  // Dues ràfegues com a màxim, sempre separades per un compàs de respir.
  const canRun = (state, bar, bpm) => bar < 3 && bpm < 170 && bar > (state.runBar ?? -2) + 1;
  function embellish(state, notes, attacks, scale, bar, style, bpm, p) {
    if (!canRun(state, bar, bpm) || notes.length < 2) return;
    const chance = p ? Math.min(1, Math.max(0, p.density - 1.4))
      : style === 'ballad' ? 0.22 : style === 'swing' || style === 'bossa' ? 0.66 : 0.45;
    if (Math.random() >= chance * Math.min(1, (170 - bpm) / 40)) return;

    // Cada contorn enllaça dues notes del motiu separades una pulsació.
    // L’interval entre elles, en passos de l’escala, determina les notes de pas.
    const contours = { 1: [1, 0, 2], 2: [1, 2, 3], 3: [2, 1, 2], 4: [1, 2, 3] };
    const choices = [];
    for (let i = 0; i < notes.length - 1; i++) {
      if (attacks[i] % 2) continue;
      const j = attacks.indexOf(attacks[i] + 2, i + 1);
      if (!notes[j]) continue;
      const from = scale.indexOf(notes[i].midi), to = scale.indexOf(notes[j].midi);
      const contour = contours[Math.abs(to - from)];
      if (from < 0 || to < 0 || !contour) continue;
      const line = contour.map(step => scale[from + Math.sign(to - from) * step]);
      if (line.every(Number.isFinite)) choices.push({ i, j, line });
    }
    if (!choices.length) return;
    const { i, j, line } = pick(choices);
    const start = notes[i].offset, step = (notes[j].offset - start) / 4;
    const duration = step * 0.94;
    notes[i].duration = duration;
    notes.splice(i + 1, j - i - 1, ...line.map((midi, k) => ({
      midi, offset: start + (k + 1) * step, duration,
      velocity: (k === 1 ? 0.7 : 0.65) + Math.random() * 0.06
    })));
    state.runBar = bar;
  }

  // Distàncies en semitons respecte a la nota de destí. La tercera
  // aproximació a la setena té tres notes prèvies en lloc de quatre.
  const vocabulary = {
    dorian: [
      { steps: [-1, 2] },
      { steps: [-1] },
      { steps: [-2, -1, 2, 1], seventh: [-2, 2, 1] },
      { steps: [2, 3, -1, 2] }
    ],
    bebop: [{ steps: [1, -1] }]
  };
  function isSecond(info, key, following) {
    return info.q === 'm7' && ((key != null && info.pc === (key + 2) % 12) ||
      (following?.q.startsWith('7') && following.pc === (info.pc + 5) % 12));
  }

  // Calculem el ritme cap enrere des de la pulsació de destí. Així el
  // contratemps respecta el swing encara que hi hagi un nombre senar de notes.
  function placement(notes, steps, midi, at, after, swing, fast) {
    const time = left => fast ? at - left / 4 : at - Math.ceil(left / 2) + (left % 2 ? swing : 0);
    const first = time(steps.length);
    const start = notes.findIndex(n => n.offset >= first - 0.1);
    if (start < 1) return null;
    const before = notes[start - 1];
    if (first - before.offset > 1.1 || Math.abs(midi + steps[0] - before.midi) > 7) return null;
    const line = steps.concat(0).map((d, i) => ({ midi: midi + d, offset: time(steps.length - i) }));
    return { start, after, line, fast };
  }

  // Inserim l’aproximació dins d’un motiu que ja té inici i continuació.
  // No la retallem als extrems de la tessitura ni al canvi d’acord.
  function enclose(state, notes, info, transpose, range, bar, bpm, swing, p) {
    const chance = p ? Math.min(0.65, (p.density - 0.8) / 2) : 0.45;
    if (notes.length < 3 || state.enclosed === info || Math.random() >= chance) return false;
    const [low, high] = range, descending = info.scaleId === 'bebop';
    const options = [];
    for (const pattern of vocabulary[info.scaleId]) {
      const placements = [];
      for (const tone of info.tones) {
        if (descending && tone.deg !== 1 && tone.deg !== 5) continue;
        const steps = tone.deg === 7 && pattern.seventh ? pattern.seventh : pattern.steps;
        for (const midi of pitches([tone], transpose, low, high)) {
          if (steps.some(d => midi + d < low || midi + d > high)) continue;
          for (let at = 1; at < notes[notes.length - 1].offset - 0.1; at++) {
            if (descending && !notes.some(n => n.offset === at && n.midi === midi)) continue;
            const after = notes.findIndex(n => n.offset > at + 0.1);
            if (after < 0 || notes[after].offset - at > 1.15 || Math.abs(notes[after].midi - midi) > 7) continue;
            let fit = placement(notes, steps, midi, at, after, swing, false);
            if (!fit && steps.length > 1 && canRun(state, bar, bpm)) {
              fit = placement(notes, steps, midi, at, after, swing, true);
            }
            if (fit) placements.push(fit);
          }
        }
      }
      if (placements.length) options.push(placements);
    }
    if (!options.length) return false;
    // Primer sortegem el patró perquè les variants curtes, que caben en més
    // llocs, tinguin el mateix pes que les llargues.
    const { start, after, line, fast } = pick(pick(options));
    const before = notes[start - 1];
    before.duration = Math.min(before.duration, (line[0].offset - before.offset) * 0.94);
    const added = line.map(({ midi, offset }, i) => ({
      midi, offset, duration: ((line[i + 1] || notes[after]).offset - offset) * 0.94,
      velocity: i === line.length - 1 ? 0.81 : 0.68 + Math.random() * 0.06
    }));
    notes.splice(start, after - start, ...added);
    if (fast) state.runBar = bar;
    state.enclosed = info;
    return start + added.length - 1;
  }

  // Construïm l’arpegi fins a la novena de l’escala concreta. Una ♭9 o una
  // cinquena alterada canvien les distàncies entre graus, també en baixar.
  function arpeggios(info, transpose, [low, high]) {
    const degrees = info.tones.map(n => n.semis);
    const ninth = info.scale.find(n => n.deg === 2);
    if (ninth) degrees.push(12 + ninth.semis);
    const lines = [];
    // La fonamental pot quedar per sota de la tessitura i el fragment, a dins.
    for (const root of pitches([info.tones[0]], transpose, low - 14, high)) {
      const chord = degrees.map(d => root + d).filter(m => m >= low && m <= high);
      for (let size = 3; size <= 4; size++) {
        for (let i = 0; i + size <= chord.length; i++) {
          const line = chord.slice(i, i + size);
          lines.push(line, line.slice().reverse());
        }
      }
    }
    return lines;
  }

  // Substituïm tres o quatre atacs. L’entrada, el destí de l’aproximació
  // cromàtica i la nota que prepara el canvi d’acord es mantenen al seu lloc.
  function arpeggiate(state, notes, info, transpose, range, bar, from, keepLast, p) {
    const end = keepLast ? notes.length - 1 : notes.length;
    if (end - from < 3 || state.arpBar === bar) return;
    const chance = p ? 2 * p.vocab.thirds * (state.arpBar === bar - 1 ? 0.45 : 1)
      : state.arpBar === bar - 1 ? 0.3 : 0.68;
    if (Math.random() >= chance) return;
    const fragments = arpeggios(info, transpose, range);
    let best;
    for (let start = from; start + 3 <= end; start++) {
      // Els silencis i les ràfegues de semicorxeres delimiten el fragment.
      let room = 1;
      while (room < 4 && start + room < end) {
        const gap = notes[start + room].offset - notes[start + room - 1].offset;
        if (gap < 0.35 || gap > 1.05) break;
        room++;
      }
      if (room < 3) continue;
      for (const line of fragments) {
        if (line.length > room || (start === from && line[0] !== notes[start].midi)) continue;
        const first = line[0], last = line[line.length - 1];
        const before = notes[start - 1], after = notes[start + line.length];
        const into = before ? Math.abs(first - before.midi) : 0;
        const out = after ? Math.abs(after.midi - last) : 0;
        if ((before && !into) || (after && !out) || into > 5 || out > 5) continue;
        // Preferim enllaços per graus conjunts prop del registre central.
        const cost = Math.max(0, into - 2) + Math.max(0, out - 2) +
          Math.abs((first + last) / 2 - center(range)) / 6 + Math.random() * 2;
        if (!best || cost < best.cost) best = { start, line, cost };
      }
    }
    if (!best) return;
    const { start, line } = best;
    line.forEach((m, k) => { notes[start + k].midi = m; });
    state.arpBar = bar;
    if (start + line.length === notes.length) {
      state.last = line[line.length - 1];
      state.direction = Math.sign(line[0] - state.last);
      state.target = null;
    }
  }

  // Dues corxeres que condueixen al primer temps. Durant el relleu només
  // aprofitem notes comunes amb l’escala que encara sona.
  function pickup(state, { instrument, profile, info, previous, style, bpm, transpose = 0 }) {
    if (state.last != null || Math.random() >= 0.3) return [];
    const p = phrasing(profile, bpm);
    const scale = pitches(info.scale, transpose, ...ranges[instrument]);
    const choices = [], swing = offbeat(style, bpm, p);
    for (const [i, start] of scale.entries()) {
      if (!inChord(info, start, transpose)) continue;
      for (const dir of (info.scaleId === 'bebop' ? [-1] : [-1, 1])) {
        const passing = scale[i + dir], target = scale[i + 2 * dir];
        if (!target || inChord(info, passing, transpose) || !inChord(info, target, transpose)) continue;
        if (info.scaleId === 'bebop' && i < 6) continue;
        if (info.dimPairs && target !== passing + 1) continue;
        if (previous && ![start, passing].every(m => previous.scale.some(n => n.pc === (m + transpose) % 12))) continue;
        choices.push({ start, passing, target });
      }
    }
    if (!choices.length) return [];
    const middle = choices.filter(c => Math.abs(c.start - register(p, ranges[instrument])) <= 6);
    const { start, passing, target } = pick(middle.length && Math.random() < 0.7 ? middle : choices);
    state.pickup = target;
    state.last = passing;
    const notes = [
      { midi: start, offset: 0, duration: swing * 0.93, velocity: 0.71 },
      { midi: passing, offset: swing, duration: (1 - swing) * 0.95, velocity: 0.74 }
    ];
    if (!p) return notes;
    state.tail = Math.random() < p.start ? notes.slice(1) : notes;
    articulate(state, p, state.tail, { length: 1, instrument, bpm }, true);
    return state.tail;
  }

  // Triem un fragment consecutiu que càpiga sencer dins la tessitura.
  // Transposar la parella sencera evita invertir-ne el sentit en canviar d’octava.
  function pairRun(pairs, count, transpose, low, high, last, allowed) {
    const runs = [];
    for (let size = Math.min(count, pairs.length); size > 0 && !runs.length; size--) {
      for (let i = 0; i + size <= pairs.length; i++) {
        const tones = pairs.slice(i, i + size).flat();
        if (allowed && !allowed(tones[0])) continue;
        for (const start of pitches([tones[0]], transpose, low, high)) {
          const notes = tones.map(n => start + n.semis - tones[0].semis);
          if (last != null && Math.abs(start - last) > 12 && size > 1) continue;
          if (notes.every(m => m >= low && m <= high)) runs.push(notes);
        }
      }
    }
    if (last == null) return pick(runs);
    const start = nearest(runs.map(run => run[0]), last, last);
    return runs.find(run => run[0] === start);
  }

  // Entre els salts possibles, respectem la proporció de salts amplis del perfil.
  function chooseLeap(choices, p) {
    const wide = Math.random() < (p ? p.wide / p.leap : 0.4);
    const preferred = choices.filter(c => (c.jump >= 5) === wide);
    return pick(preferred.length ? preferred : choices);
  }

  // La disminuïda repeteix el mateix dibuix cada tres semitons. Desplacem
  // tot un grup de parelles, inclòs el canvi d’octava, sense invertir-les.
  function varyPairs(run, [low, high], p, canTurn, resolve) {
    if (run.length < 4 || Math.random() >= 1 - (p?.vocab.steps ?? 0.35)) return false;
    if (canTurn && run.length >= 6 && Math.random() < 0.48) {
      // Després d’una parella completa, l’origen següent queda sol a temps.
      // Saltem una tercera menor a l’anacrusa i pugem per parelles.
      const turns = [];
      for (let i = 2; i + 3 < run.length; i += 2) {
        const start = run[i] - 3;
        const tail = run.slice(i + 1).map((_, j) => start + 3 * Math.floor(j / 2) + j % 2);
        if (start >= low && tail[tail.length - 1] + Number(resolve) <= high) turns.push({ i, tail });
      }
      if (turns.length) {
        const { i, tail } = pick(turns);
        run.splice(i + 1, tail.length, ...tail);
        return true;
      }
    }
    const choices = [];
    for (let i = 2; i < run.length; i += 2) {
      for (const shift of [-9, -6, -3, 3, 6, 9]) {
        const jump = Math.abs(run[i] + shift - run[i - 1]);
        if (jump < 3 || jump > 8) continue;
        const tail = run.slice(i).map(m => m + shift);
        if (tail.every(m => m >= low && m <= high)) choices.push({ i, tail, jump });
      }
    }
    if (!choices.length) return false;
    const { i, tail } = chooseLeap(choices, p);
    run.splice(i, tail.length, ...tail);
    return false;
  }

  function diminished(state, info, transpose, range, length, remaining, swing, finish, p) {
    // Pujant cal un contratemps i la pulsació següent. Amb un sol temps
    // només hi cap una parella descendent, del temps fort al contratemps.
    const up = (state.direction > 0 || state.pickup != null) && length > 1;
    const pairs = up ? info.dimPairs.up : info.dimPairs.down;
    const available = length - (up || (finish && length > 1) ? 1 : 0);
    // Per espaiar la frase reduïm el nombre de parelles.
    const limit = p ? Math.min(available, Math.max(1, Math.round(p.density * length / 2))) : available;
    const stop = finish && length > 1 ? length - 0.75 : length;
    const notes = [];
    function add(midi, beat, weak) {
      const offset = beat + (weak ? swing : 0);
      const span = weak ? 1 - swing : swing;
      const duration = Math.min(span * 0.92, stop - offset);
      const velocity = (weak ? 0.7 : 0.77) + Math.random() * 0.055;
      notes.push({ midi, offset, duration, velocity });
    }
    let beat = 0;
    // Si l’entrada és una nota de suport abans de pujar o una nota
    // de pas abans de baixar, les parelles comencen a la corxera següent.
    const intro = p ? (up ? 1 - p.start : p.start) : 0.5;
    if (state.pickup != null || (limit > 1 && Math.random() < intro)) {
      const openings = pitches(info.scale, transpose, ...range).filter(m => inChord(info, m, transpose) === up);
      state.last = state.pickup ?? opening(openings, state.last, range, p);
      add(state.last, 0, !up && state.pickup == null);
      if (!up) beat++;
    }
    state.pickup = null;
    let turned = false;
    const beatAt = i => limit > 1 ? Math.round(i * (available - 1) / (limit - 1)) : i;
    while (beat < limit) {
      const allowed = notes.length ? null : n => info.tones.some(t => t.pc === n.pc) !== up;
      const count = limit - beat;
      const run = pairRun(pairs, count, transpose, ...range, state.last, allowed);
      // Només canviem de sentit si hi ha continuïtat fins al final del tram.
      // L’última corxera és l’enllaç amb l’harmonia següent, mai amb el silenci.
      const canTurn = !up && run.length === 2 * count &&
        beatAt(limit - 1) - beatAt(beat + 1) === count - 2;
      turned = varyPairs(run, range, p, canTurn, finish || remaining > length);
      for (let i = 0; i < run.length; i += 2) {
        // En una línia espaiada repartim les parelles fins al canvi d'acord.
        // El silenci sempre va entre parelles, fora de la resolució.
        const at = beatAt(beat);
        add(run[i], at, up);
        add(run[i + 1], up ? at + 1 : at, !up);
        beat++;
      }
      state.last = run[run.length - 1];
      // Als compassos llargs respirem després de les quatre parelles.
      if (run.length === 2 * pairs.length) beat++;
    }
    // Amb % la darrera anacrusa resol al primer temps del compàs següent.
    // Al final del torn fem servir el temps reservat abans del silenci.
    if (turned && finish) {
      state.last++;
      add(state.last, length - 1, false);
    } else if (turned && remaining > length) state.pickup = state.last + 1;
    state.direction = up || turned ? -1 : 1;
    state.target = state.rhythm = null;
    return notes;
  }

  // La línia baixa per graus conjunts a banda i banda de l’enllaç.
  // Moure el fragment un nombre parell de graus conserva la relació entre
  // les notes de l’acord i el pols, també a la bebop amb novena menor.
  function varyBebop(line, slots, scale, p) {
    if (line.length < 3 || Math.random() >= 1 - (p?.vocab.steps ?? 0.35)) return;
    const top = scale.indexOf(line[0]);
    // Tres notes de l’acord a negres. Si pugem, conservem una baixada
    // abans i després de l’arpegi i reprenem l’escala des del nou registre.
    const arps = [];
    for (let i = slots[0] % 2; i + 2 < line.length; i += 2) {
      // Si el perfil ja ha espaiat els atacs, aprofitem el buit entre pulsacions.
      const end = slots[i + 2] === slots[i] + 4 ? i + 2 : i + 4;
      if (slots[end] !== slots[i] + 4 || (!i && end === line.length - 1)) continue;
      if (top - i - 4 >= line.length - end - 1) arps.push({ i, end, step: -2 });
      if (i && end + 1 < line.length && top - i + 4 < scale.length) arps.push({ i, end, step: 2 });
    }
    if (arps.length && Math.random() < (p ? p.vocab.thirds * 2 : 0.55)) {
      const { i, end, step } = pick(arps);
      slots.splice(i + 1, end - i - 1, slots[i] + 2);
      line.splice(i + 1, end - i - 1, scale[top - i + step]);
      const landing = top - i + 2 * step;
      for (let j = i + 2; j < line.length; j++) line[j] = scale[landing - (j - i - 2)];
      return slots[i] / 2;
    }
    // També hi caben salts entre corxeres, fins i tot en un dominant de
    // dos temps. Deixem almenys una nota per reprendre el descens.
    const choices = [];
    for (let i = 1; i + 1 < line.length; i++) {
      for (const shift of [-4, -2, 4, 6]) {
        if (top - i + shift >= scale.length || top - line.length + 1 + shift < 0) continue;
        const jump = Math.abs(scale[top - i + shift] - line[i - 1]);
        if (jump >= 3 && jump <= 8) choices.push({ i, shift, jump });
      }
    }
    if (!choices.length) return;
    const { i, shift } = chooseLeap(choices, p);
    for (let j = i; j < line.length; j++) line[j] = scale[top - j + shift];
  }

  // La bebop alterna nota de l’acord i nota de pas. Triem el grau abans
  // de l’octava perquè els graus duplicats a la tessitura no tinguin més pes.
  function bebop(state, info, transpose, range, length, remaining, swing, finish, bar, bpm, p) {
    if (state.bebop?.info !== info) {
      const degrees = remaining === 1 ? info.tones : info.scale.slice(0, -1);
      const scale = pitches(info.scale, transpose, ...range);
      // Per a un tram curt sovint basta l’octava central. Deixem espai per
      // baixar fins a l’última corxera o fins al límit inferior de la veu.
      const starts = degrees.map(degree => {
        const octaves = pitches([degree], transpose, ...range);
        const size = remaining * 2 - Number(!inChord(info, octaves[0], transpose));
        const fits = octaves.filter(m => scale.indexOf(m) >= size - 1);
        const aim = state.last ?? register(p, range) + Math.min(7, remaining);
        return fits.length ? nearest(fits, aim, null) : octaves[octaves.length - 1];
      });
      const weak = p && Math.random() < p.start;
      const preferred = p ? starts.filter(m => inChord(info, m, transpose) !== weak) : starts;
      const pool = preferred.length ? preferred : starts;
      const nearby = state.last == null ? pool : pool.filter(m => Math.abs(m - state.last) <= 10);
      const top = state.pickup ?? (nearby.length ? pick(nearby) : nearest(pool, state.last, null));
      state.pickup = null;
      const strong = inChord(info, top, transpose);
      const slots = strong ? [0] : [];
      const max = remaining * 2 - Number(!strong);
      const count = p ? Math.min(max, Math.max(2, Math.round(remaining * p.density))) : max;
      const line = scale.slice(0, scale.indexOf(top) + 1).reverse().slice(0, count);
      // Repartim les parelles contratemps–temps sense reiniciar el descens als %.
      const pairs = Math.floor((line.length - slots.length) / 2);
      for (let i = 0; i < pairs; i++) {
        const beat = 1 + Math.round(i * (remaining - 2) / Math.max(1, pairs - 1));
        slots.push(2 * beat - 1, 2 * beat);
      }
      if (slots.length < line.length) slots.push(2 * remaining - 1);
      const arpStart = varyBebop(line, slots, scale, p);
      state.bebop = { info, line, slots, arpStart, elapsed: 0 };
    }
    const { line, slots, arpStart, elapsed } = state.bebop;
    const stop = finish && length > 1 ? length - 0.75 : length;
    const offsetAt = slot => Math.floor(slot / 2) - elapsed + (slot % 2 ? swing : 0);
    const notes = [];
    for (let i = 0; i < line.length; i++) {
      const offset = offsetAt(slots[i]), midi = line[i];
      if (offset < 0 || offset >= stop) continue;
      const end = i + 1 < line.length ? Math.min(stop, offsetAt(slots[i + 1])) : stop;
      const duration = Math.min(1.5, (end - offset) * 0.95);
      const velocity = (slots[i] % 2 ? 0.71 : 0.76) + Math.random() * 0.06;
      notes.push({ midi, offset, duration, velocity });
      state.last = midi;
    }
    // L’aproximació cromàtica podria esborrar una de les tres notes de
    // l’arpegi. En un acord llarg encara pot aparèixer en un altre compàs.
    if (arpStart == null || arpStart >= elapsed + length || arpStart + 2 < elapsed)
      enclose(state, notes, info, transpose, range, bar, bpm, swing, p);
    if (remaining > length) state.bebop.elapsed += length;
    else state.bebop = null;
    state.direction = -1;
    state.target = state.rhythm = null;
    return notes;
  }

  const tonicTypes = new Set(['maj7', '6', 'mMaj7', 'm7', 'm6']);
  function dominantToTonic(from, to) {
    return from && to && from.q.startsWith('7') && tonicTypes.has(to.q) && (from.pc + 5) % 12 === to.pc;
  }
  function sameTonic(from, to) {
    return from && to && from.pc === to.pc && tonicTypes.has(to.q) &&
      from.tones[1].semis === to.tones[1].semis;
  }

  // Un V–I pot ser una tonicització de pas. Només reservem el final per
  // a una tònica que es manté fins al relleu, escrita com a % o repetida.
  // En una sèrie aleatòria podem reconèixer el V–I sense conèixer la tonalitat.
  function phraseEnding(state, previous, info, key, remaining, turnLeft, beats, upcoming) {
    const arrival = dominantToTonic(previous, info) ||
      (previous && previous.pc !== info.pc && info.pc === key && tonicTypes.has(info.q));
    state.tonic = arrival || (state.tonic && sameTonic(previous, info));
    if (!state.tonic) return { close: false, connect: false };
    let stable = remaining;
    for (const chord of upcoming) {
      if (!sameTonic(info, chord.info)) break;
      stable += chord.beats;
    }
    const close = stable >= turnLeft && turnLeft <= 2 * beats;
    return { close, connect: !close && arrival };
  }

  // En un canvi de centre tonal busquem una nota que pugui conduir a la
  // tercera o la setena del nou acord sense saltar de registre.
  function linkToNext(chord, next, prior, transpose, low, high) {
    const guides = pitches([next.tones[1], next.tones[3]], transpose, low, high);
    const options = [];
    for (const from of chord) for (const to of guides) {
      const step = Math.abs(to - from);
      if (step > 2 || Math.abs(from - prior) > 5) continue;
      const cost = Math.abs(from - prior) + (from === prior ? 4 : 0) + (step === 1 ? 0 : 1);
      options.push({ from, to, cost });
    }
    if (!options.length) return null;
    const best = Math.min(...options.map(o => o.cost));
    return pick(options.filter(o => o.cost === best));
  }

  function passingArrival(info, chord, prior, transpose, low, high, movement) {
    if (movement && Math.random() >= movement.stable) {
      const colour = nearest(pitches(info.tones.slice(2), transpose, low, high), prior, null);
      if (Math.abs(colour - prior) <= 4) return colour;
    }
    const stable = nearest(pitches(info.tones.slice(0, 2), transpose, low, high), prior, null);
    // Als extrems del registre, una cinquena o setena propera manté
    // la línia després d'una baixada bebop o d'una parella disminuïda.
    return Math.abs(stable - prior) <= 4 ? stable : nearest(chord, prior, null);
  }

  // La sensible puja a la fonamental i la setena del dominant baixa a la
  // tercera. Reservem espai per a la resolució dins la tessitura de la veu.
  function approach(info, next, transpose, low, high) {
    const leads = info.q === '7sus4' ? [info.tones[3]] : [info.tones[1], info.tones[3]];
    return pitches(leads, transpose, low, high).filter(m => {
      const step = (m + transpose) % 12 === info.tones[3].pc ? next.tones[1].semis - 5 : 1;
      return m + step >= low && m + step <= high;
    });
  }

  function cadence(state, info, transpose, low, high, length, swing, finish, continues) {
    const stable = pitches(info.tones.slice(0, 2), transpose, low, high);
    const arrival = nearest(stable, state.last, null);
    const root = arrival - ((arrival + transpose - info.pc + 12) % 12);
    const stop = length - (finish ? Math.min(0.75, length / 2) : 0);
    const notes = [];
    state.closed = true;
    state.rhythm = state.target = null;
    // Arribada directa o un gir breu de tres notes que reposa a la tònica.
    // Després deixem respirar l’acompanyament, també si el I continua amb %.
    let offset = 0;
    if (stop >= 2 && root >= low && root + 2 <= high && Math.random() < 0.6) {
      // Si el I ocupa els dos darrers compassos podem deixar només la
      // resolució del segon grau per al primer temps del quart compàs.
      const late = continues && length <= 5 && Math.random() < 0.45;
      offset = late ? length : stop >= 3 && Math.random() < 0.5 ? 2 : 1;
      const weak = offset - 1 + swing;
      notes.push({ midi: arrival, offset: 0, duration: Math.min(2.5, weak * 0.94), velocity: 0.8 },
        { midi: root + 2, offset: weak, duration: (1 - swing) * 0.92, velocity: 0.58 });
      if (late) {
        state.last = root + 2;
        state.resolution = root;
        return notes;
      }
    }
    state.last = offset ? root : arrival;
    notes.push({ midi: state.last, offset, duration: Math.min(2.5, (stop - offset) * 0.92),
      velocity: (offset ? 0.66 : 0.74) + Math.random() * 0.06 });
    return notes;
  }

  // El perfil influeix en la durada del gir de tancament. Només l'última
  // resolució pot passar al compàs lligat. No hi obrim mai un altre motiu.
  function profileCadence(state, p, info, transpose, low, high, length, swing, bar, bpm) {
    const scale = pitches(info.scale, transpose, low, high);
    const stable = pitches(info.tones.slice(0, 2), transpose, low, high);
    const arrival = nearest(stable, state.last, null);
    // Una frase que sol ocupar tres compassos pot reservar la resolució
    // per al quart. Una pausa més llarga afavoreix tancar-la abans.
    const late = Math.random() < Math.min(1, p.span / (3 * length)) * p.span / (p.span + p.pause);
    const end = late ? length : Math.min(length - 1, Math.max(1, Math.round(p.span / 5 + Math.random() - 0.5)));
    const target = nearest(stable, arrival + state.direction * 3, arrival);
    const index = scale.indexOf(target);
    const neighbour = scale[index + (arrival > target ? 1 : -1)] ?? scale[index + 1];
    const notes = [{ midi: arrival, offset: 0, velocity: 0.8 }];
    // Lliguem l'arribada al brodat final amb notes de l'escala del I.
    const slots = profileRhythm(p, 0, end, true, canRun(state, bar, bpm));
    const free = slots.slice(1).filter(slot => slot <= 2 * end - 2);
    if (free.some(s => !Number.isInteger(s))) state.runBar = bar;
    let lastInterval = arrival - state.last;
    for (const [i, slot] of free.entries()) {
      const prior = notes[notes.length - 1].midi;
      const aim = slot >= 2 * end - 3 ? neighbour : prior + state.direction * 2;
      // Reservem el brodat de resolució i deixem que el perfil guiï
      // el camí fins a la nota veïna, sense forçar cap salt final.
      const distance = (free.length - i) * 4;
      const midi = slot < 2 * end - 3
        ? profilePitch(p, scale.filter(m => Math.abs(m - neighbour) <= distance), aim, prior, lastInterval)
        : nearest(scale, aim, prior);
      lastInterval = midi - prior;
      notes.push({ midi, offset: attackTime(slots, i + 1, swing), velocity: 0.72 });
    }
    if (notes[notes.length - 1].midi !== neighbour)
      notes.push({ midi: neighbour, offset: end - 1 + swing, velocity: 0.65 });
    if (late) state.resolution = target;
    else notes.push({ midi: target, offset: end, velocity: 0.69 });
    for (let i = 0; i < notes.length; i++) {
      const until = notes[i + 1]?.offset ?? (late ? end : length);
      notes[i].duration = Math.min(2.5, (until - notes[i].offset) * 0.96);
    }
    state.last = notes[notes.length - 1].midi;
    state.closed = true;
    state.rhythm = state.target = null;
    return notes;
  }

  // Cada tram acaba al primer canvi d’harmonia o de compàs. La frase els travessa tots.
  function line(state, p, { instrument, info, next, following = next, key, transpose = 0, bar, beat, length,
    remaining = length, beats, groups, style, bpm, turnLeft = (4 - bar) * beats - beat,
    upcoming = next ? [{ info: next, beats }] : [] }) {
    const finish = length === turnLeft;
    const swing = offbeat(style, bpm, p);
    const previous = state.previous;
    state.previous = info;
    const [low, high] = ranges[instrument];
    if (state.closed && sameTonic(previous, info)) {
      if (state.resolution == null) return [];
      state.last = state.resolution;
      state.resolution = null;
      return [{ midi: state.last, offset: 0, duration: Math.min(1.8, length / 2), velocity: 0.68 }];
    }
    state.closed = false;
    state.resolution = null;
    const { close, connect } = phraseEnding(state, previous, info, key, remaining, turnLeft, beats, upcoming);
    const linked = state.link;
    state.link = null;
    // Els dominants amb figures obligades també poden recollir la nota
    // d'enllaç, si queda prou registre per continuar el descens.
    if (linked != null && inChord(info, linked, transpose) && state.pickup == null) {
      if (info.dimPairs && length > 1) state.pickup = linked;
      if (info.scaleId === 'bebop' && pitches(info.scale, transpose, low, linked).length >= 2 * length)
        state.pickup = linked;
    }
    if (info.scaleId === 'bebop') return bebop(state, info, transpose, ranges[instrument], length, remaining, swing, finish, bar, bpm, p);
    state.bebop = null;
    if (info.dimPairs) return diminished(state, info, transpose, ranges[instrument], length, remaining, swing, finish, p);
    if (close) {
      const continues = turnLeft > length && beat + length === beats;
      if (p && continues && length >= 3 && length <= 5 && Math.random() < (p.move?.carry ?? 0.85))
        return profileCadence(state, p, info, transpose, low, high, length, swing, bar, bpm);
      return cadence(state, info, transpose, low, high, length, swing, finish, continues);
    }
    const chord = pitches(info.tones, transpose, low, high);
    const scale = pitches(info.scale, transpose, low, high);
    const passing = scale.filter(m => !chord.includes(m));
    const arrival = connect ? passingArrival(info, chord, state.last, transpose, low, high, p?.move)
      : linked && chord.includes(linked) ? linked
      : p?.move && p.move === p.vocab.iiV && Math.random() < p.move.stable
        ? nearest(pitches(info.tones.slice(0, 2), transpose, low, high), state.last, null) : null;
    if (p) {
      state.rhythm = profileRhythm(p, beat, length, state.pickup != null, canRun(state, bar, bpm));
      if (state.rhythm.some(i => !Number.isInteger(i))) state.runBar = bar;
      if (!beat || state.index == null) state.index = 0;
    } else if (!beat || !state.rhythm) {
      if (bar === 2 && state.opening && state.opening.beats === beats) {
        state.rhythm = state.opening.rhythm;
      } else {
        state.rhythm = rhythm(bar, beats, style, bpm);
        if (!bar) state.opening = { beats, rhythm: state.rhythm };
      }
      state.index = 0;
    }
    // Reservem el silenci final dins de l'últim acord. No ometem cap canvi
    // encara que el repòs observat sigui més llarg que el compàs.
    const stop = length - (finish ? Math.min(p?.pause ?? 0.75, length / 2) : 0);
    const attacks = state.rhythm.filter(i => i >= beat * 2 && i < (beat + length) * 2);
    // Fins i tot un acord d’un sol temps té una nota de suport pròpia.
    if (!attacks.length || attacks[0] > beat * 2 + 1 || (state.pickup != null && attacks[0] !== beat * 2)) attacks.unshift(beat * 2);
    if (arrival != null || (attacks.length === 1 && (finish || dominantToTonic(info, next)))) attacks[0] = beat * 2;
    // Arribem a la nota de resolució i continuem el motiu fins al canvi.
    if (connect && length > 1 && attacks[attacks.length - 1] < (beat + length - 1) * 2)
      attacks.push((beat + length - 1) * 2);
    const starts = attacks.map((_, k) => attackTime(attacks, k, swing) - beat)
      .filter(x => x < stop - 0.09)
      .map((x, i) => i && !p ? x + Math.random() * Math.min(0.018, bpm / 9000) : x);
    const accents = new Set();
    let sum = 0;
    for (const n of groups) { accents.add(sum); sum += n; }

    const notes = starts.map((offset, i) => {
      const first = i === 0, last = i === starts.length - 1;
      const strong = !(attacks[i] % 2) && accents.has(attacks[i] / 2);
      const resolve = last && finish;
      const prior = state.last;
      if (prior !== null && prior <= low + 3) state.direction = 1;
      if (prior >= high - 3) state.direction = -1;
      const step = bar % 2 === 0 ? state.motif[(state.index + 3) % state.motif.length]
        : state.direction * pick([1, 2, 2, 3, -2]);
      let aim = prior === null ? (low + high) / 2 + pick([-4, -2, 0, 3])
        : first && state.target !== null ? state.target : prior + step;
      if (p && prior != null) aim += (register(p, ranges[instrument]) - prior) * 0.45;
      // Preparem una tercera o una setena de l’acord següent per moviment conjunt.
      state.target = null;
      const leads = last && !finish && dominantToTonic(info, next) ? approach(info, next, transpose, low, high) : null;
      const link = last && !first && connect && next && !leads ? linkToNext(chord, next, prior, transpose, low, high) : null;
      if (link) state.link = link.to;
      if (!leads && !link && last && !finish && next && prior !== null) {
        const guides = pitches([next.tones[1], next.tones[3]], transpose, low, high);
        state.target = nearest(guides, prior + state.direction * 2, prior);
        if (!first && !strong) aim = state.target - state.direction * 2;
      }
      const span = (starts[i + 1] ?? stop) - offset;
      const pool = first ? (attacks[i] % 2 ? passing : chord) : strong || resolve || span > 1.1 ? chord : scale;
      // Si no hi ha una resolució preparada, qualsevol grau pot obrir el motiu.
      const midi = first && state.pickup != null ? state.pickup
        : first && arrival != null ? arrival
        : link ? link.from
        : leads?.length ? nearest(leads, aim, prior)
        : first && (prior == null || (!p?.joined && Math.random() < 0.35)) ? opening(pool, prior, ranges[instrument], p)
        : p ? profilePitch(p, pool, aim, prior, state.interval)
        : nearest(pool, aim, prior);
      state.pickup = null;
      if (p && prior != null) state.interval = midi - prior;
      if (prior !== null && Math.abs(midi - prior) >= 4) state.direction = Math.sign(prior - midi);
      state.last = midi;
      state.index++;
      const detached = !resolve && (span > 1.15 || Math.random() < 0.16);
      const duration = Math.min(span * (detached ? 0.65 : 0.97), resolve ? 2 : 1.35);
      const velocity = (strong ? 0.77 : first ? 0.75 : 0.7) + Math.random() * 0.07 - (resolve ? 0.06 : 0);
      return { midi, offset, duration, velocity };
    });
    const enclosed = info.scaleId === 'dorian' && isSecond(info, key, following) &&
      enclose(state, notes, info, transpose, ranges[instrument], bar, bpm, swing, p);
    if (!enclosed) embellish(state, notes, attacks, scale, bar, style, bpm, p);
    arpeggiate(state, notes, info, transpose, ranges[instrument], bar, enclosed || 0,
      finish || connect || !!dominantToTonic(info, next), p);
    return notes;
  }

  function movement(v, from, to) {
    if (!from || (from.pc + 5) % 12 !== to.pc) return null;
    if (from.q.startsWith('m7') && to.q.startsWith('7')) return v.iiV;
    if (dominantToTonic(from, to)) return to.tones[1].semis === 3 ? v.minor : v.major;
    return null;
  }

  // Mesurem un motiu de sis atacs amb les mateixes definicions de l'estudi.
  // Quan travessa un canvi, el centrem tant com permeten les dues harmonies.
  function lickScore(tail, notes, target) {
    const before = Math.min(tail.length, Math.max(3, 6 - notes.length));
    const motif = tail.slice(tail.length - before).concat(notes.slice(0, 6 - before));
    const intervals = motif.slice(1).map((note, i) => note.midi - motif[i].midi);
    const size = intervals.map(Math.abs);
    const third = i => size[i] === 3 || size[i] === 4;
    const last = intervals[4], prior = intervals[3] + last;
    const traits = {
      steps: size.every(d => d === 1 || d === 2),
      thirds: intervals.some((d, i) => third(i) && third(i + 1) && d * intervals[i + 1] > 0),
      wide: size.some(d => d >= 5), repeat: size.includes(0), semitone: size[4] === 1,
      enclosure: last * prior < 0 && Math.max(size[4], Math.abs(prior)) <= 2,
      weak: Math.abs(motif[0].offset - Math.round(motif[0].offset)) > 0.1
    };
    let score = 0;
    for (const key in traits) if (traits[key] === target[key]) score++;
    return score;
  }

  function profileLine(state, p, options) {
    const { info } = options, v = p.vocab;
    p.move = movement(v, state.previous, info);
    // Una respiració pot separar dos motius sense interrompre l'acompanyament.
    p.joined = p.move && Math.random() < p.move.cross;
    if (p.move && !p.joined) {
      state.tail = [];
      state.breath = null;
    }
    const tail = state.tail || [];
    // Quan la frase ja està en marxa, un canvi de compàs o d’acord
    // no equival a un inici de frase a la transcripció.
    if (tail.length) p.start = p.weak;
    const chance = tail.length && p.move ? p.move.motif : v.share;
    // Les parelles disminuïdes i la baixada bebop tenen un ordre propi.
    // No tornem a generar un final reservat ni una resolució ja preparada.
    if (state.closed || info.dimPairs || info.scaleId === 'bebop' || Math.random() >= chance)
      return line(state, p, options);

    // Triem trets, mai notes de les transcripcions. Les alternatives parteixen
    // del mateix estat i només la triada pot modificar el compàs següent.
    // Una línia íntegrament per graus conjunts exclou terceres, salts i repeticions.
    const steps = Math.random() < v.steps;
    const target = { steps, weak: Math.random() < v.weak, semitone: Math.random() < v.semitone,
      enclosure: Math.random() < v.enclosure };
    for (const key of ['thirds', 'wide', 'repeat'])
      target[key] = !steps && Math.random() * (1 - v.steps) < v[key];
    let best;
    for (let i = 0; i < 6; i++) {
      const trial = { ...state };
      const notes = line(trial, p, options);
      if (notes.length + tail.length < 6) {
        if (!best) best = { trial, notes };
        break;
      }
      const score = lickScore(tail, notes, target);
      if (!best || score > best.score) best = { trial, notes, score };
      if (score === 7) break;
    }
    Object.assign(state, best.trial);
    return best.notes;
  }

  // Interpolem els percentils observats, sense extrapolar les cues.
  // El salt i l’accent es mesuren conjuntament per no sumar dues vegades
  // l’efecte d’una mateixa nota. Al canvi d’acord només coneixem l’accent.
  const quantiles = [0.01, 0.05, 0.1, 0.25, 0.5, 0.75, 0.9, 0.95, 0.99];
  function occupation(p, leap, weak) {
    const row = p.gates[(weak ? 3 : 0) + (leap == null ? 2 : Number(leap))];
    const r = Math.random(), i = quantiles.findIndex(q => q >= r);
    if (i < 0) return row[row.length - 1];
    if (!i) return row[0];
    const weight = (r - quantiles[i - 1]) / (quantiles[i] - quantiles[i - 1]);
    return row[i - 1] + weight * (row[i] - row[i - 1]);
  }

  // Els informes donen la freqüència dels gestos, però no pas la corba
  // d'afinació. Limitem el lliscament a notes properes de la guitarra.
  function guitarGestures(notes, rates, bpm) {
    const slides = [], held = [];
    for (let i = 0; i < notes.length; i++) {
      const n = notes[i], seconds = n.duration * 60 / bpm;
      if (seconds >= 0.13) held.push(n);
      if (!i || seconds < 0.065) continue;
      const prev = notes[i - 1], step = prev.midi - n.midi;
      if (!prev.phraseEnd && Math.abs(step) >= 1 && Math.abs(step) <= 3 && n.offset - prev.offset - prev.duration < 0.25)
        slides.push({ note: n, step });
    }
    if (slides.length && Math.random() < notes.length * rates.slide) {
      const { note, step } = pick(slides);
      note.slide = Math.sign(step) * Math.min(2, Math.abs(step)) * 100;
    }
    const r = Math.random() / notes.length;
    if (held.length && r < rates.bend + rates.fall) {
      const n = r < rates.bend ? pick(held) : held[held.length - 1];
      if (!n.slide) n.inflection = r < rates.bend ? 'bend' : 'fall';
    }
  }

  // La modulació s’assigna només quan l’instrument la pot executar.
  // A les mostres de vent, el percentil 10 de les durades amb vibrato
  // s’acosta als 390 ms. Preferim les notes llargues de cada tram.
  function windGestures(notes, rates, bpm) {
    const slides = [], held = [];
    for (const [i, n] of notes.entries()) {
      n.wind = true;
      const seconds = n.duration * 60 / bpm;
      // Proporció de notes amb vibrato per durada en segons.
      // Per sota de 300 ms només set de les 6.558 notes en porten.
      if (seconds >= 0.3 && Math.random() < rates.vibrato[seconds < 0.4 ? 0 : seconds < 0.6 ? 1 : 2]) {
        n.inflection = 'vibrato';
        continue;
      }
      if (seconds >= 0.08) held.push(n);
      const prev = notes[i - 1];
      if (!prev || prev.phraseEnd || seconds < 0.055 || n.offset - prev.offset - prev.duration > 0.25) continue;
      const step = prev.midi - n.midi;
      if (step && Math.abs(step) <= 3) slides.push({ note: n, step });
    }
    const r = Math.random() / notes.length;
    if (held.length && r < rates.bend + rates.fall) {
      const bend = r < rates.bend;
      const n = bend ? pick(held) : held[held.length - 1];
      n.inflection = bend ? 'bend' : 'fall';
    }
    const candidates = slides.filter(s => !s.note.inflection);
    if (candidates.length && Math.random() < notes.length * rates.slide) {
      const { note, step } = pick(candidates);
      note.slide = Math.sign(step) * Math.min(80, 35 * Math.abs(step));
    }
  }

  function articulate(state, p, notes, options, pickup = false) {
    if (!notes.length) return notes;
    const { length, instrument, bpm, bar, beats, beat } = options;
    const turnLeft = pickup ? Infinity : options.turnLeft ?? (4 - bar) * beats - beat;
    const lag = Math.min(p.lagBeats, p.lag * bpm / 60) * (0.85 + Math.random() * 0.3);
    let tail = pickup ? [] : state.tail?.slice() || [];
    if (state.breath == null) state.breath = p.span * (0.8 + Math.random() * 0.4) + notes[0].offset;
    for (let i = 0; i < notes.length; i++) {
      const n = notes[i], after = notes[i + 1];
      const weak = Math.abs(n.offset - Math.round(n.offset)) > 0.1;
      const leap = after ? Math.abs(after.midi - n.midi) >= 3 : null;
      const next = after?.offset ?? length;
      const last = !after && !pickup && (state.closed ? state.resolution == null : length === turnLeft);
      const breathe = next >= state.breath && !state.closed;
      const final = last || breathe;
      // La graella manté la pulsació de destí. Només retardem la veu
      // solista i preservem el marge de silenci abans del relleu.
      n.lag = lag;
      const room = (after ? next + lag : length) - (n.offset + lag);
      const span = next - n.offset;
      const hold = final ? p.final * (0.85 + Math.random() * 0.3)
        : span * occupation(p, leap, weak);
      const limit = last && length === turnLeft ? Math.min(room, n.duration) : room;
      n.duration = Math.min(limit, hold, breathe ? span * 0.65 : 2);
      const accent = final ? p.lastGain : !tail.length ? p.firstGain : weak ? p.weakGain : p.beatGain;
      n.velocity = (0.75 + 0.3 * (n.velocity - 0.75)) * accent * (0.97 + 0.06 * Math.random());
      if (tail.length) state.interval = n.midi - tail[tail.length - 1].midi;
      if (final) {
        n.phraseEnd = true;
        tail = [];
        state.breath = next + p.span * (0.8 + Math.random() * 0.4);
      } else tail.push(n);
    }
    if (p.guitar && instrument === 'guitar') guitarGestures(notes, p.guitar, bpm);
    if (p.wind && ['sax', 'alto', 'trumpet'].includes(instrument)) windGestures(notes, p.wind, bpm);
    state.breath -= length;
    state.tail = tail.slice(-5);
    return notes;
  }

  function segment(state, options) {
    const p = phrasing(options.profile, options.bpm);
    if (!p) return line(state, null, options);
    const notes = profileLine(state, p, options);
    return articulate(state, p, notes, options);
  }

  window.Solo = {
    instruments: Object.keys(ranges), range: id => ranges[id].slice(), preview: id => center(ranges[id]),
    phrase, pickup, segment
  };
}

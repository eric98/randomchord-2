/* SPDX-FileCopyrightText: 2026 Eric G.
 * SPDX-License-Identifier: GPL-3.0-only
 */
/* Frases originals de quatre compassos. Les durades s’expressen en pulsacions. */
{
  const ranges = { guitar: [55, 76], piano: [60, 83], sax: [55, 77], trumpet: [58, 77] };
  const pick = list => list[Math.floor(Math.random() * list.length)];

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

  // Un sol gest ràpid per torn. Dins la pulsació fem quatre semicorxeres
  // regulars i conservem les corxeres de swing abans i després del gest.
  function embellish(state, notes, attacks, scale, bar, style, bpm) {
    if (state.embellished || bar === 3 || bpm >= 170 || notes.length < 2) return;
    const chance = style === 'ballad' ? 0.16 : style === 'swing' || style === 'bossa' ? 0.48 : 0.3;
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
      velocity: (k === 1 ? 0.67 : 0.57) + Math.random() * 0.08
    })));
    state.embellished = true;
  }

  // Triem un fragment consecutiu que càpiga sencer dins la tessitura.
  // Transposar la parella sencera evita invertir-ne el sentit en canviar d’octava.
  function pairRun(pairs, count, transpose, low, high, last) {
    const runs = [];
    for (let size = Math.min(count, pairs.length); size > 0 && !runs.length; size--) {
      for (let i = 0; i + size <= pairs.length; i++) {
        const tones = pairs.slice(i, i + size).flat();
        for (const start of pitches([tones[0]], transpose, low, high)) {
          const notes = tones.map(n => start + n.semis - tones[0].semis);
          if (notes.every(m => m >= low && m <= high)) runs.push(notes);
        }
      }
    }
    if (last == null) return pick(runs);
    const start = nearest(runs.map(run => run[0]), last, last);
    return runs.find(run => run[0] === start);
  }

  function diminished(state, info, transpose, range, length, swing, finish) {
    // Pujant cal un contratemps i la pulsació següent. Amb un sol temps
    // només hi cap una parella descendent, del temps fort al contratemps.
    const up = state.direction > 0 && length > 1;
    const pairs = up ? info.dimPairs.up : info.dimPairs.down;
    const limit = length - (up || (finish && length > 1) ? 1 : 0);
    const stop = finish && length > 1 ? length - 0.75 : length;
    const notes = [];
    function add(midi, beat, weak) {
      const offset = beat + (weak ? swing : 0);
      const span = weak ? 1 - swing : swing;
      const duration = Math.min(span * 0.92, stop - offset);
      const velocity = (weak ? 0.62 : 0.83) + Math.random() * 0.09;
      notes.push({ midi, offset, duration, velocity });
    }
    let beat = 0;
    while (beat < limit) {
      const run = pairRun(pairs, limit - beat, transpose, ...range, state.last);
      for (let i = 0; i < run.length; i += 2) {
        add(run[i], beat, up);
        add(run[i + 1], up ? beat + 1 : beat, !up);
        beat++;
      }
      state.last = run[run.length - 1];
      // Als compassos llargs respirem després de les quatre parelles.
      if (run.length === 2 * pairs.length) beat++;
    }
    state.direction = up ? -1 : 1;
    state.target = state.rhythm = null;
    return notes;
  }

  // La baixada comença a la fonamental aguda, passa per la sensible i la ♭7
  // i continua per graus conjunts. Un % prolonga la mateixa frase.
  function bebop(state, info, transpose, [low, high], length, remaining, swing, finish) {
    if (state.bebop?.info !== info) {
      const top = pitches([info.scale[0]], transpose, low, high).pop();
      const line = pitches(info.scale, transpose, low, top).reverse().slice(0, remaining * 2);
      // En un acord llarg, separem les resolucions sense canviar d’octava
      // cap amunt. La sensible sempre cau al primer contratemps.
      const slots = [0];
      const pairs = Math.floor((line.length - 1) / 2);
      for (let i = 0; i < pairs; i++) {
        const beat = 1 + Math.round(i * (remaining - 2) / Math.max(1, pairs - 1));
        slots.push(2 * beat - 1, 2 * beat);
      }
      if (slots.length < line.length) slots.push(2 * remaining - 1);
      state.bebop = { info, line, slots, elapsed: 0 };
    }
    const { line, slots, elapsed } = state.bebop;
    const stop = finish && length > 1 ? length - 0.75 : length;
    const offsetAt = slot => Math.floor(slot / 2) - elapsed + (slot % 2 ? swing : 0);
    const notes = [];
    for (let i = 0; i < line.length; i++) {
      const offset = offsetAt(slots[i]), midi = line[i];
      if (offset < 0 || offset >= stop || midi < low || midi > high) continue;
      const end = i + 1 < line.length ? Math.min(stop, offsetAt(slots[i + 1])) : stop;
      const duration = Math.min(1.5, (end - offset) * 0.95);
      const velocity = (i % 2 ? 0.67 : 0.81) + Math.random() * 0.1;
      notes.push({ midi, offset, duration, velocity });
      state.last = midi;
    }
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
        state.resolveRoot = true;
        return notes;
      }
    }
    state.last = offset ? root : arrival;
    notes.push({ midi: state.last, offset, duration: Math.min(2.5, (stop - offset) * 0.92),
      velocity: (offset ? 0.66 : 0.74) + Math.random() * 0.06 });
    return notes;
  }

  // Cada tram acaba al primer canvi d’harmonia o de compàs. La frase els travessa tots.
  function segment(state, { instrument, info, next, key, transpose, bar, beat, length, remaining = length, beats, groups, style, bpm }) {
    const finish = bar === 3 && beat + length === beats;
    const swing = style === 'swing' ? (bpm > 200 ? 0.6 : 0.66) : 0.5;
    const previous = state.previous;
    state.previous = info;
    const [low, high] = ranges[instrument];
    if (state.closed && sameTonic(previous, info)) {
      if (!state.resolveRoot) return [];
      state.resolveRoot = false;
      state.last = nearest(pitches([info.tones[0]], transpose, low, high), state.last - 2, null);
      return [{ midi: state.last, offset: 0, duration: Math.min(1.8, length / 2), velocity: 0.68 }];
    }
    state.closed = state.resolveRoot = false;
    if (info.scaleId === 'bebop') return bebop(state, info, transpose, ranges[instrument], length, remaining, swing, finish);
    state.bebop = null;
    if (info.dimPairs) return diminished(state, info, transpose, ranges[instrument], length, swing, finish);
    // A les rodes amb tonalitat coneguda també pot arribar el I sense un V previ.
    const home = previous && previous.pc !== info.pc && bar >= 2 && key === info.pc && tonicTypes.has(info.q);
    if (dominantToTonic(previous, info) || home) {
      const continues = bar === 2 && beat + length === beats && (remaining > length || sameTonic(info, next));
      return cadence(state, info, transpose, low, high, length, swing, finish, continues);
    }
    const chord = pitches(info.tones, transpose, low, high);
    const scale = pitches(info.scale, transpose, low, high);
    if (!beat || !state.rhythm) {
      if (bar === 2 && state.opening && state.opening.beats === beats) {
        state.rhythm = state.opening.rhythm;
      } else {
        state.rhythm = rhythm(bar, beats, style, bpm);
        if (!bar) state.opening = { beats, rhythm: state.rhythm };
      }
      state.index = 0;
    }
    const stop = length - (finish ? Math.min(0.75, length / 2) : 0);
    const attacks = state.rhythm.filter(i => i >= beat * 2 && i < (beat + length) * 2);
    // Fins i tot un acord d’un sol temps té una nota de suport pròpia.
    if (!attacks.length || attacks[0] > beat * 2 + 1) attacks.unshift(beat * 2);
    const starts = attacks.map(i => Math.floor(i / 2) - beat + (i % 2 ? swing : 0))
      .filter(x => x < stop - 0.09)
      .map(x => x + Math.random() * Math.min(0.034, bpm / 6000));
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
      // Preparem una tercera o una setena de l’acord següent per moviment conjunt.
      state.target = null;
      const leads = last && !finish && dominantToTonic(info, next) ? approach(info, next, transpose, low, high) : null;
      if (!leads && last && !finish && next && prior !== null) {
        const guides = pitches([next.tones[1], next.tones[3]], transpose, low, high);
        state.target = nearest(guides, prior + state.direction * 2, prior);
        if (!first && !strong) aim = state.target - state.direction * 2;
      }
      const span = (starts[i + 1] ?? stop) - offset;
      const pool = first || strong || resolve || span > 1.1 ? chord : scale;
      const midi = nearest(leads?.length ? leads : pool, aim, prior);
      if (prior !== null && Math.abs(midi - prior) >= 4) state.direction = Math.sign(prior - midi);
      state.last = midi;
      state.index++;
      const detached = !resolve && (span > 1.15 || Math.random() < 0.16);
      const duration = Math.min(span * (detached ? 0.65 : 0.97), resolve ? 2 : 1.35);
      // Accentuem els contratemps del swing i alleugerim el final de la resposta.
      const accent = strong || (style === 'swing' && attacks[i] % 2);
      const velocity = (accent ? 0.83 : first ? 0.76 : 0.63) + Math.random() * 0.13 - (resolve ? 0.08 : 0);
      return { midi, offset, duration, velocity };
    });
    embellish(state, notes, attacks, scale, bar, style, bpm);
    return notes;
  }

  window.Solo = { instruments: Object.keys(ranges), phrase, segment };
}

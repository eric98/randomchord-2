/* SPDX-FileCopyrightText: 2026 Eric G.
 * SPDX-License-Identifier: GPL-3.0-only
 */
/* Cada veu utilitza la tessitura del seu instrument i el mateix canal del solista. */
{
  const registers = {
    'sample-jazz-guitar': 'guitar',
    'sample-club': 'piano', 'sample-rhodes': 'piano', 'sample-piano': 'piano',
    'sample-alto': 'alto', 'sample-sax': 'sax',
    'sample-trumpet': 'trumpet'
  };
  const voices = Object.keys(registers);
  const base = id => id === 'local' ? local?.instrument ?? 'guitar' : registers[id] ?? id;
  const family = id => base(id) === 'alto' ? 'sax' : base(id);
  const banks = new Map(), pending = new Map();
  let local = null;
  const get = id => id === 'local' ? local?.play : banks.get(id);

  // El piano de club es comparteix entre el solista i la secció rítmica.
  const band = { bass: 'bass', keys: 'sample-club', drums: 'drums' };
  const recorded = id => id === 'local' || voices.includes(id);
  function required(id, withBacking) {
    if (!recorded(id)) return [];
    return withBacking ? [...new Set([id, ...Object.values(band)])] : [id];
  }
  const ready = (id, withBacking) => required(id, withBacking).every(get);
  const prepare = (ctx, id, withBacking) => Promise.all(required(id, withBacking).map(key => load(ctx, key)));
  function backing(id) {
    if (!recorded(id) || !ready(id, true)) return null;
    return Object.fromEntries(Object.entries(band).map(([bus, key]) => [bus, get(key)]));
  }

  // Si es torna a prémer Play durant la descàrrega reutilitzem la petició oberta.
  async function load(ctx, id) {
    if (get(id)) return;
    if (id === 'local') throw new Error('Falta el fitxer local.');
    if (pending.has(id)) return pending.get(id);
    const task = (async () => {
      const version = id === 'sample-sax' || id === 'sample-trumpet' ? 2 : 1;
      const path = voices.includes(id) ? 'solo/' + id.slice(7) : 'backing/' + id;
      const response = await fetch('assets/' + path + '.sf2?v=' + version);
      if (!response.ok) throw new Error('No s’ha pogut carregar el banc.');
      const bank = window.SoundFont.open(await response.arrayBuffer());
      banks.set(id, bank.instrument(ctx, 0));
    })();
    pending.set(id, task);
    try { await task; } finally { pending.delete(id); }
  }

  // Si el nom conté una nota com ara Bb3 o C#4, la proposem com a nota original.
  function rootNote(name) {
    const m = name.match(/(?:^|[\s_-])([A-G])([#♯b♭]?)(-?\d)(?=[\s_.-]|$)/i);
    if (!m) return 60;
    const pc = [9, 11, 0, 2, 4, 5, 7]['ABCDEFG'.indexOf(m[1].toUpperCase())];
    const accidental = /[#♯]/.test(m[2]) ? 1 : m[2] ? -1 : 0;
    const midi = 12 * (Number(m[3]) + 1) + pc + accidental;
    return midi >= 0 && midi <= 127 ? midi : 60;
  }

  // El silenci d’abans de l’atac es repetiria a cada corxera. Deixem 3 ms de marge
  // i limitem el guany per no amplificar excessivament el soroll d’una presa fluixa.
  function singleNote(buffer) {
    let peak = 0, first = buffer.length;
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const data = buffer.getChannelData(c);
      for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i]));
    }
    if (!(peak > 0)) throw new Error('La mostra és silenciosa.');
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const data = buffer.getChannelData(c);
      for (let i = 0; i < first; i++) if (Math.abs(data[i]) > peak * 0.02) { first = i; break; }
    }
    const start = Math.max(0, first / buffer.sampleRate - 0.003);
    const gain = Math.min(12, 0.65 / peak);
    return root => midi => ({ buffer, rate: 2 ** ((midi - root) / 12), gain, start });
  }

  // No desem el nom, el contingut ni cap permís d’accés al dispositiu.
  async function readLocal(ctx, file) {
    const sf2 = /\.sf2$/i.test(file.name);
    if (!file.size || file.size > (sf2 ? window.SoundFont.maxBytes : 8 * 1024 * 1024))
      throw new Error('Mida de fitxer no admesa.');
    const data = await file.arrayBuffer();
    if (sf2) {
      const bank = window.SoundFont.open(data);
      return { name: file.name, presets: bank.presets, voice: index => bank.instrument(ctx, index), index: 0 };
    }
    const buffer = await ctx.decodeAudioData(data);
    if (!buffer.duration || buffer.duration > 15) throw new Error('Cal una sola nota breu.');
    return { name: file.name, index: rootNote(file.name), voice: singleNote(buffer) };
  }

  // El nom pot orientar la tria, però els números de programa no sempre
  // segueixen General MIDI. El músic pot corregir el registre suggerit.
  function namedInstrument(name) {
    if (/alt.*sax|sax.*alt|were[ _-]?sax/i.test(name)) return 'alto';
    if (/tenor.*sax|sax.*tenor/i.test(name)) return 'sax';
    if (/trumpet|trompeta/i.test(name)) return 'trumpet';
    if (/piano|rhodes/i.test(name)) return 'piano';
    if (/guitar/i.test(name)) return 'guitar';
  }
  function select(sound, index, instrument) {
    if (!Number.isInteger(index) || index < 0 || index >= (sound.presets?.length ?? 128))
      throw new Error('Selecció no vàlida.');
    if (!window.Solo.instruments.includes(instrument)) {
      instrument = namedInstrument(sound.presets?.[index]?.name) || namedInstrument(sound.name) || 'guitar';
    }
    // Si una veu del banc és incompatible, encara es pot triar una altra veu o registre.
    local = { ...sound, index, instrument, play: null };
    const play = sound.voice(index);
    if (sound.presets) {
      const [low, high] = window.Solo.range(instrument);
      const notes = Array.from({ length: high - low + 1 }, (_, i) => low + i);
      const playable = [0.8, 0.72, 0.66].some(v => notes.some(m => play.supports(m, v)));
      if (!playable) throw new Error('Veu fora del registre del solista.');
    }
    local.play = play;
  }

  window.Samples = { voices, base, family, get, ready, prepare, backing, readLocal, select, current: () => local };
}

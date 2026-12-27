/* SPDX-FileCopyrightText: 2026 Eric G.
 * SPDX-License-Identifier: GPL-3.0-only
 */
/* Lector local de SoundFont 2. El solista controla l’envolupant i la dinàmica. */
{
  const maxBytes = 128 * 1024 * 1024;
  const maxFloats = 4 * 1024 * 1024; // 16 MiB de mostres descodificades per veu.
  const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
  function check(condition) {
    if (!condition) throw new Error('Banc SoundFont 2 no vàlid o no compatible.');
  }

  function open(input) {
    const data = new DataView(input);
    const u16 = i => data.getUint16(i, true), u32 = i => data.getUint32(i, true);
    const tag = i => String.fromCharCode(...new Uint8Array(input, i, 4));
    check(data.byteLength >= 12 && data.byteLength <= maxBytes &&
      tag(0) === 'RIFF' && tag(8) === 'sfbk' && u32(4) + 8 === data.byteLength);

    // Només recorrem els dos nivells de blocs RIFF que necessitem.
    const parts = new Map();
    let remaining = 4096;
    function chunks(start, end, group) {
      for (let i = start; i < end;) {
        check(--remaining >= 0 && i + 8 <= end);
        const id = tag(i), size = u32(i + 4), pos = i + 8;
        i = pos + size + (size & 1);
        check(i <= end);
        if (!group && id === 'LIST') {
          check(size >= 4);
          chunks(pos + 4, pos + size, tag(pos));
        } else if ((group === 'INFO' && id === 'ifil') || (group === 'sdta' && id === 'smpl') ||
                   (group === 'pdta' && ['phdr','pbag','pgen','inst','ibag','igen','shdr'].includes(id))) {
          check(!parts.has(id));
          parts.set(id, { pos, size });
        }
      }
    }
    chunks(12, data.byteLength);
    const version = parts.get('ifil'), pcm = parts.get('smpl');
    check(!version || (version.size >= 4 && u16(version.pos) === 2));
    check(pcm && pcm.size >= 4 && !(pcm.size & 1) && tag(pcm.pos) !== 'OggS');

    function table(id, stride) {
      const part = parts.get(id);
      check(part && part.size % stride === 0);
      const count = part.size / stride;
      check(count >= 1 && count <= 65536);
      return { count, at: i => part.pos + i * stride };
    }
    const samples = table('shdr', 46);
    check(samples.count >= 2);

    // L’última capçalera i l’última zona només delimiten el registre anterior.
    function directory(id, stride, offset, bag, gen) {
      const heads = table(id, stride), bags = table(bag, 4), gens = table(gen, 4);
      const zone = i => u16(heads.at(i) + offset), generator = i => u16(bags.at(i));
      check(heads.count >= 2 && zone(0) === 0 && zone(heads.count - 1) === bags.count - 1);
      check(generator(0) === 0 && generator(bags.count - 1) <= gens.count);
      for (let i = 1; i < heads.count; i++) check(zone(i) >= zone(i - 1));
      for (let i = 1; i < bags.count; i++) check(generator(i) >= generator(i - 1));
      return { heads, zone, generator, gens };
    }
    const voices = directory('phdr', 38, 24, 'pbag', 'pgen');
    const instruments = directory('inst', 22, 20, 'ibag', 'igen');
    const presets = Array.from({ length: voices.heads.count - 1 }, (_, index) => {
      const p = voices.heads.at(index);
      let name = '';
      for (let i = p; i < p + 20 && data.getUint8(i); i++) {
        const c = data.getUint8(i);
        if (c >= 32 && c !== 127) name += String.fromCharCode(c);
      }
      return { name: name.trim(), bank: u16(p + 22), program: u16(p + 20) };
    });

    function instrument(ctx, index) {
      // Limitem també la feina quan moltes zones apunten al mateix instrument.
      let budget = 131072;
      function zones(dir, n, link, visit) {
        check(Number.isInteger(n) && n >= 0 && n < dir.heads.count - 1);
        const first = dir.zone(n), end = dir.zone(n + 1);
        let global = null;
        for (let i = first; i < end; i++) {
          const begin = dir.generator(i), limit = dir.generator(i + 1);
          budget -= 1 + limit - begin;
          check(budget >= 0);
          const zone = Object.create(global);
          for (let j = begin; j < limit; j++) {
            const p = dir.gens.at(j), op = u16(p);
            if (op <= 58) zone[op] = op === link ? u16(p + 2) : data.getInt16(p + 2, true);
          }
          if (i === first && zone[link] === undefined) global = zone;
          else if (zone[link] !== undefined) visit(zone);
        }
      }

      const layers = [];
      zones(voices, index, 41, preset => zones(instruments, preset[41], 53, zone => {
        // Els rangs de la veu i de l’instrument s’intersequen.
        const low = op => Math.max((preset[op] ?? 0) & 255, (zone[op] ?? 0) & 255);
        const high = op => Math.min((preset[op] ?? 0x7f00) >> 8, (zone[op] ?? 0x7f00) >> 8);
        const minKey = low(43), maxKey = high(43), minVel = low(44), maxVel = high(44);
        if (minKey > maxKey || minVel > maxVel) return;
        check(zone[53] < samples.count - 1 && layers.length < 8192);
        const p = samples.at(zone[53]), kind = u16(p + 44), rate = u32(p + 36);
        if (![1, 2, 4, 8].includes(kind) || rate < 400 || rate > 192000) return;
        const offset = (fine, coarse) => (zone[fine] || 0) + 32768 * (zone[coarse] || 0);
        const start = u32(p + 20) + offset(0, 4), end = u32(p + 24) + offset(1, 12);
        const length = end - start;
        if (start < 0 || end > pcm.size / 2 || length <= 0 || length > maxFloats) return;
        const starts = [start];
        const link = u16(p + 42);
        if ((kind === 2 || kind === 4) && link < samples.count - 1 && length * 2 <= maxFloats) {
          const other = samples.at(link), second = u32(other + 20) + offset(0, 4);
          if (u16(other + 44) === 6 - kind && u16(other + 42) === zone[53] &&
              u32(other + 36) === rate && second >= 0 && second + length <= pcm.size / 2 &&
              second + length === u32(other + 24) + offset(1, 12)) {
            if (kind === 2) starts.unshift(second);
            else starts.push(second);
          }
        }
        const sum = (op, initial = 0) => (preset[op] || 0) + (zone[op] ?? initial);
        const root = zone[58] >= 0 ? zone[58] : data.getUint8(p + 40);
        const cents = 100 * sum(51) + sum(52) + data.getInt8(p + 41);
        const hz = clamp(rate, 8000, 96000);
        const sound = { gain: 10 ** (-clamp(sum(48), 0, 1440) / 200) };
        const a = u32(p + 28) + offset(2, 45), b = u32(p + 32) + offset(3, 50);
        if ((zone[54] & 1) && a >= start && b > a && b <= end) {
          sound.loopStart = (a - start) / hz;
          sound.loopEnd = (b - start) / hz;
        }
        layers.push({
          minKey, maxKey, minVel, maxVel, starts, length, hz, sound,
          key: [hz, length, ...starts].join('/'),
          speed(midi) {
            const note = zone[46] >= 0 && zone[46] <= 127 ? zone[46] : midi;
            const distance = note - (root <= 127 ? root : 60);
            return rate / hz * 2 ** (clamp(distance * sum(56, 100) + cents, -19200, 19200) / 1200);
          }
        });
      }));
      if (!layers.length) throw new Error('Aquesta veu no conté mostres compatibles.');

      // Descodifiquem només en tocar una nota. Expulsem primer la mostra menys recent.
      const cache = new Map();
      let used = 0;
      function decode({ key, starts, length, hz }) {
        let buffer = cache.get(key);
        if (buffer) cache.delete(key);
        else {
          const size = starts.length * length;
          while (used + size > maxFloats || cache.size >= 128) {
            const [old, value] = cache.entries().next().value;
            cache.delete(old);
            used -= value.length * value.numberOfChannels;
          }
          buffer = ctx.createBuffer(starts.length, length, hz);
          starts.forEach((start, ch) => {
            const out = buffer.getChannelData(ch);
            const pos = pcm.pos + start * 2;
            for (let i = 0; i < length; i++) out[i] = data.getInt16(pos + i * 2, true) / 32768;
          });
          used += size;
        }
        cache.set(key, buffer);
        return buffer;
      }
      function findLayer(midi, velocity) {
        const v = clamp(Math.round(velocity * 127), 0, 127);
        return layers.find(l => midi >= l.minKey && midi <= l.maxKey && v >= l.minVel && v <= l.maxVel);
      }
      function play(midi, velocity = 1) {
        const layer = findLayer(midi, velocity);
        return layer ? { ...layer.sound, buffer: decode(layer), rate: layer.speed(midi) } : null;
      }
      // Podem validar el registre sense descodificar totes les mostres del banc.
      play.supports = (midi, velocity) => !!findLayer(midi, velocity);
      return play;
    }
    return { presets, instrument };
  }
  window.SoundFont = { open, maxBytes };
}

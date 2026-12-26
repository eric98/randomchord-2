/* SPDX-FileCopyrightText: 2026 Eric G.
 * SPDX-License-Identifier: GPL-3.0-only
 */
/* Pentagrama en SVG. Totes les coordenades són relatives a la posició de la nota. */
(function () {
  // El centre del sostingut i la panxa del bemoll coincideixen amb el cap de la nota.
  // El traç vectorial evita desplaçaments per la línia de base de la font del navegador.
  const flat = 'M-2 -12V4Q6 -1 3 -3Q1 -5 -2 -1';
  const paths = {
    '-2': 'M-5 -12V4Q2 -1 -1 -3Q-3 -5 -5 -1 ' + 'M0 -12V4Q7 -1 4 -3Q2 -5 0 -1',
    '-1': flat,
    '0': 'M-2.5 -9V5L2.5 3V-5L-2.5 -3M2.5 3V9',
    '1': 'M-2 -8V9M2 -9V8M-4 -2L4 -4M-4 4L4 2',
    '2': 'M-4 -4L4 4M4 -4L-4 4M-4 -2V-4H-2M2 -4H4V-2M4 2V4H2M-2 4H-4V2'
  };

  function staff(tones, st) {
    const gap = 9, top = 34, cx = 104;
    const bass = st.clef === 'bass';
    const bottom = bass ? 18 : 30; // Sol2 o Mi4
    const root = tones[0];
    const oct = bass ? (root.l >= 3 ? 2 : 3) : 4;
    // Calculem el registre i les columnes amb l’acord complet perquè no es moguin en tocar.
    const highest = root.l + 7 * oct + Math.max(...tones.map(n => n.deg)) - 1;
    const D0 = root.l + 7 * oct - (highest > bottom + 13 ? 7 : 0);
    const y = D => top + 4 * gap - (D - bottom) * gap / 2;
    // Totes les escales comparteixen el mateix espai, fins a les nou notes de la Bebop.
    const width = st.paired ? 344 : st.scaleMode ? 286 : 176;
    const viewBox = st.paired ? `0 6 ${width} 88` : `0 -4 ${width} 110`;
    let s = `<svg viewBox="${viewBox}" class="staff" role="img" aria-label="${st.aria || ''}">`;
    for (let i = 0; i < 5; i++) s += `<line x1="6" x2="${width - 6}" y1="${top + i * gap}" y2="${top + i * gap}" class="sl"/>`;
    // Fa3 a la quarta línia i Sol4 a la segona.
    s += bass
      ? '<g fill="currentColor"><path d="M12 43C12 28 40 29 32 48Q28 58 11 63C29 55 33 33 21 35Q14 36 14 43Z"/><circle cx="15" cy="43" r="3.4"/><circle cx="37" cy="38.5" r="1.7"/><circle cx="37" cy="47.5" r="1.7"/></g>'
      : '<g fill="currentColor"><path d="M28 70C10 73 4 54 18 42C29 32 31 29 28 23C17 32 23 43 25 52L31 79C34 93 15 92 19 82L21 82C19 90 32 90 29 79L23 52C20 39 15 28 28 17C46 40 2 50 17 65C26 75 40 63 31 57C25 53 18 60 24 65C13 60 24 47 33 54C40 60 36 69 28 70Z"/><circle cx="21" cy="82" r="3.4"/></g>';
    const notes = tones.map(t => ({ ...t, D: D0 + t.deg - 1 }));
    // L’escala es llegeix d’esquerra a dreta. Cada nota té les seves línies addicionals.
    if (st.scaleMode) {
      if (st.show) notes.forEach((n, i) => {
        n.x = st.paired ? 59 + Math.floor(i / 2) * 74 + (i % 2) * 44
          : 59 + i * (width - 78) / (notes.length - 1);
        n.ax = n.x - 13;
        // Per exemple, en la bebop de sol, el fa♮ anul·la el fa♯ anterior.
        n.natural = !n.a && notes[i - 1]?.D === n.D && notes[i - 1].a;
        for (let d = bottom - 2; d >= n.D; d -= 2) s += ledger(d, n.x);
        for (let d = bottom + 10; d <= n.D; d += 2) s += ledger(d, n.x);
        if (st.paired && i % 2) {
          // La lligadura passa per sota dels dos caps i de l’alteració de destí.
          const a = notes[i - 1], from = y(a.D) + 8, to = y(n.D) + 8;
          const low = Math.max(from, to) + 8.5;
          s += `<path class="pair-arrow" d="M${a.x + 2} ${from}C${a.x + 12} ${low} ${n.x - 12} ${low} ${n.x - 2} ${to}m-6 1 6 -1 -1 6"/>`;
        }
        // A la disminuïda la pulsació és la segona nota de pujada i la primera de baixada.
        const bright = st.paired ? i % 2 === (st.paired === 'up' ? 1 : 0) : st.targets.has(n.pc);
        s += note(n, bright ? 'nh' : 'nh passing');
      });
      return s + '</svg>';
    }
    notes.sort((a, b) => b.D - a.D);
    const cols = [];
    let prev;
    for (const n of notes) {
      n.x = prev && prev.D - n.D === 1 && prev.x === cx ? cx + 12 : cx;
      prev = n;
      if (!n.a) continue;
      let c = 0;
      while (cols[c] !== undefined && cols[c] - n.D < 5) c++;
      cols[c] = n.D;
      n.ax = cx - 16 - c * 12;
    }
    const visible = notes.filter(n => st.show || st.hit?.has(n.label));
    if (!visible.length) return s + '</svg>';
    for (let D = bottom - 2; D >= visible[visible.length - 1].D; D -= 2) s += ledger(D);
    for (let D = bottom + 10; D <= visible[0].D; D += 2) s += ledger(D);
    function ledger(D, x = cx) {
      return `<line x1="${x - 10}" x2="${x + 11}" y1="${y(D)}" y2="${y(D)}" class="sl"/>`;
    }
    for (const n of visible) {
      const cls = !st.show ? 'nh quiet' : st.hit?.has(n.label) ? 'nh hit' : st.targets && !st.targets.has(n.label) ? 'nh dim' : 'nh';
      s += note(n, cls);
    }
    return s + '</svg>';

    function note(n, cls) {
      const cy = y(n.D);
      let glyph = `<g class="${cls}">`;
      if (n.a || n.natural) glyph += `<path class="acc" transform="translate(${n.ax} ${cy})" d="${paths[n.a]}"/>`;
      return glyph + `<ellipse cx="${n.x}" cy="${cy}" rx="6.4" ry="4.6" transform="rotate(-20 ${n.x} ${cy})"/></g>`;
    }
  }

  window.Notation = { staff };
})();

/* SPDX-FileCopyrightText: 2026 Eric G.
 * SPDX-License-Identifier: GPL-3.0-only
 */
/* RandomChord — estat de l’aplicació, bucle de pràctica, avaluació de cada acord i vistes. */
{
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const Th = window.Theory, A = window.AudioEngine, Pi = window.Pitch, N = window.Notation, SRS = window.SRS, I18N = window.I18N;
  const mod = Th.mod;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pickA = a => a[Math.floor(Math.random() * a.length)];

  // Sorteig independent. Amb tres escales descartem el 255 per donar 85 valors a cadascuna.
  function pickScale(options) {
    if (!window.crypto?.getRandomValues) return pickA(options);
    const byte = new Uint8Array(1);
    const limit = 256 - 256 % options.length;
    do { window.crypto.getRandomValues(byte); } while (byte[0] >= limit);
    return options[byte[0] % options.length];
  }

  // ---------------- Configuració ----------------
  const SCORED = ['arp', 'perm'];
  const MODES = [...SCORED, 'scale'];
  const Samples = window.Samples;
  // El banc suggerit només s'aplica en triar el perfil. Lliure manté el timbre actual.
  const ARTICULATIONS = new Map([
    ['parker', 'sample-alto'], ['baker', 'sample-trumpet'],
    ['metheny', 'sample-jazz-guitar'], ['hancock', 'sample-club'], ['free', null]
  ]);
  const SOLOISTS = ['off', ...A.synthVoices, ...Samples.voices, 'local'];
  // La primera agrupació de cada llista és la predeterminada.
  const GROUPS = {
    2: ['2'], 3: ['3'], 4: ['4', '2+2'], 5: ['3+2', '2+3'], 6: ['3+3', '2+2+2', '4+2', '2+4'],
    7: ['2+2+3', '2+3+2', '3+2+2', '4+3', '3+4'],
    8: ['4+4', '3+3+2', '3+2+3', '2+3+3', '2+2+2+2'],
    9: ['3+3+3', '2+2+2+3', '2+2+3+2', '2+3+2+2', '3+2+2+2'],
    10: ['3+2+3+2', '2+3+2+3', '3+3+2+2', '2+2+3+3', '4+3+3', '3+3+4'],
    11: ['3+3+3+2', '3+3+2+3', '3+2+3+3', '2+3+3+3', '4+4+3', '4+3+4', '3+4+4'],
    12: ['4+4+4', '3+3+3+3', '2+2+2+2+2+2']
  };
  const BEATS = Object.keys(GROUPS).map(Number);
  const STYLE_BPM = { swing: 140, bossa: 120, reggae: 80, ballad: 70, simple: 80 };
  const STYLES = Object.keys(STYLE_BPM).sort((a, b) => STYLE_BPM[a] - STYLE_BPM[b]);
  const LEADS = ['off', '1', '2', 'always'];
  const SESSION_QUALS = Th.QUALITY_ORDER.filter(q => !['7sus4', '6', 'm6'].includes(q));
  const DEGREES = [1, 3, 5, 7, 9, 11, 13];
  const KEY_MODES = ['cycle', 'random'];
  const ALL_KEYS = Array.from({ length: 12 }, (_, i) => i);
  const DEF = {
    lang: 'ca', instr: 'C', clef: 'treble', notation: 'jazz',
    mode: 'arp', permDegs: [1, 3, 5, 7, 9], source: 'srs', prog: 'ii-V-I', progKeys: ALL_KEYS.slice(), keyMode: 'cycle',
    custom: 'Em7 A7 |  Dmaj7 |  Dm7  G7 | Cmaj7 |\nCm7 F7 | B♭maj7 | Em7b5 A7 | Dmaj7',
    quals: SESSION_QUALS.slice(), roots: ALL_KEYS.slice(),
    bpm: 80, beats: 4, groupings: {}, anticipation: '2', style: 'swing', advance: 'tempo', hints: 'never',
    permVoice: true, solo: 'off', soloVoice: 'guitar', articulation: 'free',
    vol: { master: 1, solo: 0.75, click: 0.6, bass: 0.8, keys: 0.6, drums: 0.55, perm: 0.65 },
    click: 'always', countIn: true,
    thr: 1, soft: false, newPer: 8, outFail: false, recordAll: true,
    ramp: false, rampN: 8, rampS: 4,
    sens: 0.5, hold: 70, aec: false, floor: 0.004, dev: '', welcomed: false, headphonesShown: false
  };
  const SETTINGS = {
    instr: ['clef', 'notation', 'lang'],
    mic: ['dev', 'sens', 'hold', 'aec', 'floor'],
    practice: ['anticipation'],
    srs: ['thr', 'soft', 'newPer', 'outFail', 'recordAll'],
    ramp: ['ramp', 'rampN', 'rampS']
  };
  function loadS() {
    try { const v = JSON.parse(localStorage.getItem('rc2.settings')); if (v) return { ...DEF, ...v, vol: { ...DEF.vol, ...(v.vol || {}) } }; } catch (e) { /* */ }
    return { ...DEF, vol: { ...DEF.vol } };
  }
  const S = loadS();
  const saveS = () => { try { localStorage.setItem('rc2.settings', JSON.stringify(S)); } catch (e) { /* */ } };

  // La versió anterior desava automàticament l’idioma del navegador.
  if ((S.v || 0) < 3 || !Object.prototype.hasOwnProperty.call(I18N, S.lang)) S.lang = 'ca';
  if ((S.v || 0) < 4) {
    // Actualitza només l’antic valor per defecte i conserva la resta de la mescla.
    if (S.vol.master === 0.85) S.vol.master = DEF.vol.master;
  }
  if ((S.v || 0) < 6) S.aec = DEF.aec;
  if ((S.v || 0) < 7 || S.quals.some(q => !SESSION_QUALS.includes(q))) {
    S.quals = S.quals.filter(q => SESSION_QUALS.includes(q));
    if (!S.quals.length) S.quals = DEF.quals.slice();
    S.v = Math.max(7, S.v || 0); saveS();
  }

  if ((S.v || 0) < 8) {
    // Conserva una durada vàlida si ja s’havia triat per a la roda activa.
    if (S.source === 'prog' && S.progBeats) S.beats = S.progBeats;
    delete S.progBeats;
    S.beats = Math.max(2, Math.min(12, Math.round(+S.beats) || DEF.beats));
  }
  if ((S.v || 0) < 9) {
    // Conservem les rodes pròpies i ampliem només l’exemple anterior.
    if (S.custom === 'Dm7 G7 | Cmaj7 | Cm7 F7 | Bbmaj7') S.custom = DEF.custom;
  }
  if ((S.v || 0) < 10) {
    // Actualitzem l’antic volum predeterminat una sola vegada.
    if (S.vol.master === 0.95) S.vol.master = DEF.vol.master;
  }
  if ((S.v || 0) < 11) {
    // Substituïm només l’exemple de vuit compassos que es desava per defecte.
    if (S.custom === 'Dm7 G7 | Cmaj7 | Cm7 F7 | Bbmaj7 | Bbm7 Eb7 | Abmaj7 | Dm7b5 G7 | Cmaj7') S.custom = DEF.custom;
    S.v = 11; saveS();
  }

  if (!BEATS.includes(S.beats)) S.beats = DEF.beats;
  // El clic i el compàs d’entrada són fixos. Respectem el volum del clic desat al mesclador.
  if (S.click !== DEF.click || S.countIn !== DEF.countIn) {
    S.click = DEF.click; S.countIn = DEF.countIn; saveS();
  }
  // Senzill substitueix l’antic coixí sense canviar el tempo ni la mescla.
  if (!STYLES.includes(S.style)) { S.style = S.style === 'pad' ? 'simple' : DEF.style; saveS(); }
  // Substituïm els bancs retirats dins de la mateixa família, també amb el solista apagat.
  const savedSolo = S.solo, savedVoice = S.soloVoice, savedArticulation = S.articulation;
  // Abans el nom del músic també triava el banc. Separem els valors una
  // sola vegada, tant si sonava com si era l'última tria amb el solista apagat.
  const oldVoice = S.solo === 'off' ? S.soloVoice : S.solo;
  if (ARTICULATIONS.get(oldVoice)) {
    S.articulation = oldVoice;
    S.soloVoice = ARTICULATIONS.get(oldVoice);
    if (S.solo !== 'off') S.solo = S.soloVoice;
  }
  if (!ARTICULATIONS.has(S.articulation)) S.articulation = DEF.articulation;
  for (const key of ['solo', 'soloVoice']) {
    if (S[key] === 'sample-guitar') S[key] = 'sample-jazz-guitar';
    if (S[key] === 'sample-baritone') S[key] = 'sample-sax';
  }
  // El navegador no conserva l’accés als fitxers locals després de recarregar.
  if (!SOLOISTS.includes(S.solo) || S.solo === 'local') S.solo = DEF.solo;
  // L’interruptor recupera l’última veu escollida, també en tornar a obrir l’aplicació.
  if (S.solo !== 'off') S.soloVoice = S.solo;
  else if (!SOLOISTS.includes(S.soloVoice) || ['off', 'local'].includes(S.soloVoice)) S.soloVoice = DEF.soloVoice;
  if (savedSolo !== S.solo || savedVoice !== S.soloVoice || savedArticulation !== S.articulation) saveS();
  if (!LEADS.includes(S.anticipation)) S.anticipation = DEF.anticipation;
  if (S.prog !== 'custom' && !Th.PROG_ORDER.includes(S.prog)) { S.prog = DEF.prog; saveS(); }
  const customTonic = first => first?.tonic ?? first?.pc ?? 0;
  const validKeys = (keys, allowEmpty = false) => Array.isArray(keys) && (allowEmpty || keys.length > 0)
    && keys.every(pc => ALL_KEYS.includes(pc)) && new Set(keys).size === keys.length;
  // El filtre de fonamentals pot quedar buit a la repetició espaiada.
  if (!validKeys(S.roots, S.source !== 'random')) { S.roots = DEF.roots.slice(); saveS(); }
  // Una sola tonalitat marcada conserva les antigues rodes de to fix.
  if ('progKey' in S || !KEY_MODES.includes(S.keyMode) || !validKeys(S.progKeys)) {
    if (S.keyMode === 'fixed') {
      S.keyMode = 'random';
      const tonic = S.prog === 'custom' ? customTonic(Th.parseProgression(S.custom).chords[0]) : Number(S.progKey);
      S.progKeys = [ALL_KEYS.includes(tonic) ? tonic : 0];
    }
    if (!KEY_MODES.includes(S.keyMode)) S.keyMode = DEF.keyMode;
    if (!validKeys(S.progKeys)) S.progKeys = DEF.progKeys.slice();
    delete S.progKey;
    saveS();
  }
  function grouping(beats) {
    const saved = S.groupings?.[beats];
    return GROUPS[beats].includes(saved) ? saved : GROUPS[beats][0];
  }
  // Quan els acords coincideixen amb els grups, el canvi segueix l'accent.
  // En la resta de casos repartim els temps sencers, començant pels trams llargs.
  function slotBounds(position, beats, groups) {
    const { slot = 0, count = 1 } = position || {};
    const boundary = i => count === groups.length
      ? groups.slice(0, i).reduce((total, n) => total + n, 0)
      : i * Math.floor(beats / count) + Math.min(i, beats % count);
    return [boundary(slot), boundary(slot + 1)];
  }
  function setMeter(ch, beats) {
    ch.barBeats = beats;
    ch.groups = grouping(beats).split('+').map(Number);
    const [start, end] = slotBounds(ch.position, beats, ch.groups);
    ch.barOffset = start;
    ch.beats = end - start;
    if (!ch.position) return;
    // Cada % mou el marcador, però tota la lligadura té un sol atac i un sol intent.
    ch.ties = new Map();
    for (let i = ch.progIndex + 1; P.sequence[i]?.item.repeat; i++) {
      ch.ties.set(ch.beats, { index: i, position: P.sequence[i] });
      const [from, to] = slotBounds(P.sequence[i], beats, ch.groups);
      ch.beats += to - from;
    }
  }
  // Només el baix i l'harmonia es tallen al límit de cada acord.
  function harmonyGroups(ch) {
    if (!ch.barOffset && ch.beats === ch.barBeats) return ch.groups;
    const groups = [];
    for (let b = 0; b < ch.beats;) {
      const { pos, length } = pulse(ch, (ch.barOffset + b) % ch.barBeats);
      const span = Math.min(ch.beats - b, length - pos);
      groups.push(span);
      b += span;
    }
    return groups;
  }
  // Tant el clic com la bateria i els indicadors comparteixen la mateixa pulsació local.
  function pulse(ch, b) {
    let pos = b;
    for (const length of ch.groups) {
      if (pos < length) return { pos, length };
      pos -= length;
    }
  }

  if ('showHeard' in S) { delete S.showHeard; saveS(); }
  if ('permRhythm' in S) { delete S.permRhythm; saveS(); }
  if (!['always', 'never'].includes(S.hints)) { S.hints = DEF.hints; saveS(); }
  if (!MODES.includes(S.mode)) { S.mode = DEF.mode; saveS(); }

  const t = (k, v) => {
    let s = (I18N[S.lang] || {})[k] ?? I18N.ca[k] ?? k;
    if (v) for (const x in v) s = s.split('{' + x + '}').join(v[x]);
    return s;
  };
  function applyI18n() {
    document.documentElement.lang = S.lang;
    for (const el of $$('[data-i18n]')) el.textContent = t(el.dataset.i18n);
    for (const el of $$('[data-aria]')) el.setAttribute('aria-label', t(el.dataset.aria));
    for (const el of $$('[data-title]')) el.title = t(el.dataset.title);
    $('#streak').title = t('streak.title');
  }

  const INSTR = { C: 0, Bb: 2, Eb: 9, F: 7 };
  const instrumentKey = key => key.replace('b', '♭');
  if (!Object.prototype.hasOwnProperty.call(INSTR, S.instr)) S.instr = DEF.instr;
  const tr = () => INSTR[S.instr] ?? 0;
  // La cua, l’àudio, l’avaluació i les caixes treballen sempre en to real.
  const writtenPc = pc => mod(pc + tr(), 12);
  const concertPc = pc => mod(pc - tr(), 12);
  function writtenChord(ch, item = ch.position?.item) {
    // Conservem la grafia del grau i la tonalitat de destí dels ii–V.
    if (item && ch.key != null) return Th.progressionChord(item, writtenPc(ch.key), writtenPc(ch.nextKey));
    const { pc, q } = item || ch;
    return { pc: writtenPc(pc), q };
  }
  // Reutilitzem l’escala escollida per a l’acord, també quan encara només s’està anticipant.
  const writtenNotes = new WeakMap();
  function writtenInfo(ch) {
    if (!ch || !tr()) return ch?.info;
    const cached = writtenNotes.get(ch);
    if (cached?.offset === tr()) return cached.info;
    const { pc, q, root } = writtenChord(ch);
    const info = Th.chordInfo(pc, q, () => ch.info.scaleId, root);
    writtenNotes.set(ch, { offset: tr(), info });
    return info;
  }
  const timed = () => S.advance === 'tempo';
  const canSolo = () => S.mode === 'scale';
  // El ii–V prepara el primer acord del torn següent. El comptador i el
  // rètol de tonalitat mantenen la referència de la volta sencera.
  const cadenceTurns = () => canSolo() && S.solo !== 'off' && S.source === 'prog' && S.prog === 'thirdsDom';
  const phraseKey = ch => cadenceTurns() && ch.position?.item.nextOpening ? ch.nextKey : ch.key;
  function enterScale() {
    if (S.scoredSource == null) S.scoredSource = S.source;
    if (S.scoredAdvance == null) S.scoredAdvance = S.advance;
    if (S.source === 'srs') S.source = 'prog';
    S.advance = 'tempo';
  }
  if (S.mode === 'scale') { enterScale(); saveS(); }
  // En els acords sus4, la quarta ocupa el lloc de la tercera. En els acords de sisena, la sisena ocupa el lloc de la setena.
  function degTone(info, d) { return d <= 7 ? info.tones[[1, 3, 5, 7].indexOf(d)] : info.tens.find(x => x.deg === d) || null; }
  function selectedTones(info) {
    const pool = S.permDegs.map(d => degTone(info, d)).filter(Boolean);
    return pool.length ? pool : [info.tones[0]];
  }
  function permutation(ch, beats = timed() ? ch.beats : Infinity) {
    // Barregem tots els graus abans de limitar-los. Si s’allarga l’acord, recuperem el mateix ordre.
    const full = ch.perm || (ch.perm = makePerm(ch.info));
    const slots = Math.floor(beats * 2);
    return slots < full.length ? full.slice(0, slots) : full;
  }
  function chordTargets(ch) {
    if (S.mode === 'scale') return [];
    return S.mode === 'perm' ? permutation(ch) : selectedTones(ch.info);
  }
  function fitPermutation() {
    const J = P.judge;
    if (J.mode !== 'perm' || (P.playing && !P.paused && (J.done || J.skipped))) return;
    const targets = permutation(J.ch);
    if (targets.length === J.targets.length) return;
    // En canviar de nivell conservem els encerts comuns a les dues durades.
    for (const note of J.targets.slice(targets.length)) J.hit.delete(note.label);
    J.targets = targets;
    J.order = J.hit.size;
    J.done = J.order === targets.length;
    J.doneAt = J.done ? J.doneAt ?? performance.now() : null;
  }
  const intervals = tones => tones.map(x => x.semis + (x.deg > 7 ? 12 : 0));
  let lastPermSig = '';
  function makePerm(info) {
    const pool = selectedTones(info);
    let p, n = 0;
    do { p = SRS.shuffle(pool.slice()); } while (pool.length > 2 && p.map(x => x.deg).join() === lastPermSig && n++ < 12);
    lastPermSig = p.map(x => x.deg).join();
    return p;
  }
  const SOURCES = ['srs', 'prog', 'fourths', 'random'];
  const FLAT = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];
  const SHARP = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  const quals = () => (S.quals.length ? S.quals : ['maj7']);
  const needsSelection = () => S.source === 'srs' && !S.roots.length;
  const roots = () => (S.roots.length ? S.roots : [0]);
  const hasNinth = () => S.mode !== 'scale' && S.permDegs.includes(9);
  // L’acord que ja sona pot conservar la permutació anterior fins al proper canvi.
  function includesNinth(ch) {
    return ch.ninth || ch.q.endsWith('b9') || (ch.perm && S.mode === 'perm' ? ch.perm.some(n => n.deg === 9) : hasNinth());
  }
  const symHTML = ({ pc, q, root }, ninth = hasNinth(), extra = '') => {
    const s = Th.symbol(pc, q, S.notation, ninth, root);
    return `<span class="r">${s.root}</span><span class="a">${s.acc}</span><span class="q${extra ? ' tension' : ''}">${s.suf}${extra}</span>`;
  };
  const symText = ({ pc, q, root }, ninth = hasNinth(), extra = '') => Th.symbolText(pc, q, S.notation, ninth, root) + extra;
  const keyName = pc => Th.noteName(Th.spellRoot(writtenPc(pc), 'maj7'));

  // ---------------- Estat de la pràctica ----------------
  const P = {
    playing: false, paused: false, line: [], pagePast: [], sequence: [], si: 0, sBeat: 0, countIn: 0, countTotal: 0,
    preparedTurn: null, scheduledTurn: null, turn: null,
    judge: null, pending: null, cue: null, queue: [], qTotal: 0, qDone: 0, reinforce: false,
    progIdx: 0, key: null, nextKey: null, st: { style: 'swing', voicing: null, bassPrev: null }, sess: null,
    passStreak: 0, beat: 0, spb: 0.75, activeFrom: 0, pitch: null, midiPc: null, gmode: null, sel: null
  };
  let chordSeq = 0, lastPulled = null;

  function mkChord(pc, q, beats, progIndex, root) {
    // L’escala de l’anticipació ha de coincidir amb la que es tocarà.
    const info = Th.chordInfo(mod(pc, 12), q, S.mode === 'scale' ? pickScale : null, root);
    const c = { pc: info.pc, root: info.root, q, info, id: ++chordSeq, progIndex, position: P.sequence[progIndex] };
    setMeter(c, beats);
    if (S.mode === 'perm') c.perm = makePerm(c.info);
    return c;
  }
  // La franja llegeix compassos i el motor avança acord per acord.
  function progSeq() {
    if (S.source !== 'prog') return [];
    const bars = S.prog === 'custom' ? Th.parseProgression(S.custom, S.beats).bars
      : Th.PROGS[S.prog];
    return bars.flatMap((bar, index) => bar.map((item, slot) => ({
      item, bars, index, slot, count: bar.length
    })));
  }
  // Reservem el destí abans de dibuixar el ii–V, també quan és aleatori.
  // Cada acord el conserva encara que la cua ja prepari la volta següent.
  function startRound(key, index = 0, nextKey) {
    P.progIdx = index;
    if (S.source !== 'prog') { P.key = P.nextKey = null; return; }
    // Els botons indiquen tons de concert. El motor transporta l'original en semitons.
    const base = S.prog === 'custom' ? customTonic(P.sequence[0]?.item) : 0;
    const random = S.keyMode === 'random';
    const draw = () => mod(pickA(S.progKeys) - base, 12);
    // La primera volta manté el to original sempre que estigui permès.
    P.key = key ?? (random && !S.progKeys.includes(base) ? draw() : 0);
    P.nextKey = nextKey ?? (random ? draw() : mod(P.key + 5, 12));
  }
  function pull() {
    const B = +S.beats; let c;
    if (S.source === 'srs') {
      if (P.queue.length) { const x = P.queue.shift(); c = mkChord(x.pc, x.q, B); c.fromQueue = true; }
      else { P.reinforce = true; const x = SRS.pickReinforce(S.mode, quals(), roots(), lastPulled, P.line); c = mkChord(x.pc, x.q, B); }
    } else if (S.source === 'random') {
      let x, n = 0;
      do { x = { pc: pickA(roots()), q: pickA(quals()) }; } while (lastPulled && x.pc === lastPulled.pc && x.q === lastPulled.q && n++ < 20);
      c = mkChord(x.pc, x.q, B);
    } else if (S.source === 'fourths') {
      const pc = lastPulled ? mod(lastPulled.pc + 5, 12) : 0;
      c = mkChord(pc, pickA(quals()), B);
    } else {
      const seq = P.sequence;
      if (!seq.length) c = mkChord(0, 'maj7', B);
      else {
        if (P.progIdx >= seq.length) startRound(P.nextKey);
        const it = Th.progressionChord(seq[P.progIdx].item, P.key, P.nextKey);
        c = mkChord(it.pc, it.q, B, P.progIdx, it.root);
        c.ninth = it.ninth;
        c.extension = it.extension;
        if (P.key != null) { c.key = P.key; c.nextKey = P.nextKey; }
        P.progIdx += 1 + c.ties.size;
      }
    }
    lastPulled = c; return c;
  }
  const CHART_BARS = 4;
  // La cua d’àudio sempre comença a l’acord actual. La franja conserva els
  // compassos ja llegits fins que s’ha acabat tota la pàgina.
  function advanceLine() {
    const ch = P.line.shift();
    if (ch.position || P.line[0]?.position || P.pagePast.length === CHART_BARS - 1) P.pagePast = [];
    else P.pagePast.push({ ...ch, fromQueue: false, previewHint: false });
  }
  function fill(minimum = CHART_BARS) {
    while (P.line.length < P.si + minimum) P.line.push(pull());
    // Completem el compàs per conservar-lo sencer si canvia la mètrica.
    if (P.line[P.line.length - 1].position) {
      while (P.sequence[P.progIdx]?.slot) P.line.push(pull());
    }
  }
  function updateMeter(ch) {
    if (ch.progIndex !== undefined) ch.position = P.sequence[ch.progIndex];
    else if (ch.position) return; // Acord ja programat de la progressió anterior.
    setMeter(ch, S.beats);
  }

  // El permís MIDI per si sol no implica que hi hagi cap teclat connectat.
  const midiReady = () => Pi.midiOn && Pi.midiNames.length > 0;
  const inputReady = () => Pi.usable() || midiReady();
  function newJudge(ch, solo = false) {
    const targets = chordTargets(ch);
    const hintVisible = S.hints === 'always';
    const hintAt = hintVisible || ch.previewHint ? 0 : null;
    return { ch, solo, mode: S.mode, source: S.source, targets, hit: new Set(), order: 0, outs: 0, lastNote: null,
      listening: inputReady(), hintVisible, hintAt, doneAt: null, done: false, skipped: false, tStart: A.now(), events: null, final: false };
  }
  function resetTargets() {
    const { ch, tStart, solo } = P.judge;
    P.judge = { ...newJudge(ch, solo), tStart };
  }
  function buildQueue() {
    P.queue = SRS.buildQueue(S.mode, quals(), roots(), +S.newPer);
    P.qTotal = P.queue.length; P.qDone = 0; P.reinforce = !P.queue.length;
  }
  function newSession() {
    P.sess = { start: Date.now(), active: 0, n: 0, pass: 0, fail: 0, assisted: 0, up: 0, down: 0, notesHit: 0, notesTotal: 0, mode: S.mode, source: S.source };
    resetLine();
  }
  function resetLine() {
    P.midiPc = null;
    P.preparedTurn = P.scheduledTurn = P.turn = null;
    P.sequence = progSeq();
    startRound();
    lastPulled = null;
    P.skipReq = false; P.countIn = 0; P.beat = 0; P.cue = null;
    P.st.voicing = null; P.st.bassPrev = null;
    if (S.source === 'srs') buildQueue(); else { P.queue = []; P.qTotal = 0; P.qDone = 0; P.reinforce = false; }
    P.line = []; P.pagePast = []; P.si = 0; P.sBeat = 0; fill();
    P.judge = newJudge(P.line[0]); P.pending = null; P.passStreak = 0;
    renderPractice();
  }
  // Si canvia la configuració durant la sessió, refem la cua sense alterar l’acord que sona.
  function refreshUpcoming() {
    const cur = P.line[0];
    // Un filtre nou no desplaça els compassos ja llegits dins del torn.
    if (!P.turn && !P.scheduledTurn) P.pagePast = [];
    if (S.source === 'srs') {
      P.queue = SRS.buildQueue(S.mode, quals(), roots(), +S.newPer).filter(x => !(x.q === cur.q && x.pc === cur.pc));
      P.qTotal = P.qDone + Number(!!cur.fromQueue) + P.queue.length; P.reinforce = !P.queue.length;
    } else { P.queue = []; }
    const keep = Math.max(1, P.si + Number(P.sBeat > 0));
    P.line.length = Math.min(P.line.length, keep);
    // Els acords ja programats no formen part de la nova volta.
    P.sequence = progSeq();
    if (S.source === 'prog') startRound();
    for (const ch of P.line) delete ch.progIndex;
    lastPulled = P.line[P.line.length - 1];
    if (S.source === 'prog') lastPulled = null;
    fill();
    if (P.judge.mode !== S.mode) resetTargets();
    renderPractice();
  }

  // ---------------- Escolta i avaluació ----------------
  function classify(info, pc) {
    if (info.tones.some(x => x.pc === pc)) return 'ct';
    if (info.tens.some(x => x.pc === pc) || info.scale.some(x => x.pc === pc)) return 'tn';
    return 'out';
  }
  function spellIn(info, pc) {
    if (info) {
      const f = info.tones.find(x => x.pc === pc) || info.tens.find(x => x.pc === pc) || info.scale.find(x => x.pc === pc);
      if (f) return f.name;
      return (info.rootAcc === '♯' ? SHARP : FLAT)[pc];
    }
    return FLAT[pc];
  }
  // El cursor segueix la marimba. La puntuació només depèn de l’ordre dins de l’acord.
  const activeStep = (events, time) => events.findIndex(e => e.start <= time && time < e.end);
  function onNote(concMidi, src, age) {
    if (S.mode === 'scale') return;
    if (src === 'mic' && (Pi.muted || A.now() < A.previewUntil)) return;
    const pc = mod(concMidi, 12);
    // El rellotge de Web Audio s’avança al so que arriba a l’intèrpret.
    A.pump();
    const tOn = A.now() - (timed() ? A.outLat() : 0) - (age || 0);
    let J = P.judge;
    if (P.pending && tOn < P.pending.boundary) J = P.pending.judge;
    const info = J ? J.ch.info : null;
    const cls = info ? (J.targets.some(x => x.pc === pc) ? 'ct' : classify(info, pc)) : 'ct';
    const live = P.playing && !P.paused && J && !J.solo && J.mode !== 'scale' && !J.skipped && !J.final &&
      (!timed() || tOn >= J.tStart);
    if (live) {
      // Si l'entrada arriba a mig acord, només compta si el músic ja hi ha tocat.
      J.listening = true;
      const prev = J.lastNote;
      if (cls === 'ct' && prev && prev.cls === 'out' && (mod(pc - prev.pc, 12) === 1 || mod(prev.pc - pc, 12) === 1)) J.outs--;
      J.lastNote = { cls, pc };
      if (cls === 'out') J.outs++;
      const expected = J.mode === 'perm' ? J.targets[J.order] : J.targets.find(x => x.pc === pc);
      if (expected?.pc === pc && !J.hit.has(expected.label)) {
        J.hit.add(expected.label);
        if (J.mode === 'perm') J.order++;
        if (J === P.judge && upperChord() === J.ch) {
          // L'encert de l'acord que sona no ha de tenyir el que s'anticipa.
          $('#chord-guide').children[J.targets.indexOf(expected)].className = 'hit';
          renderHints(J.ch);
        }
      }
      if (!J.done && J.hit.size >= J.targets.length) { J.done = true; J.doneAt = performance.now(); onComplete(J); }
    }
    if (src !== 'mic' && !Pi.usable()) {
      P.midiPc = pc;
      $('#heard').textContent = spellIn(writtenInfo(J?.ch), writtenPc(pc));
    }
  }
  function onComplete(J) {
    if (J !== P.judge) return;
    if (!timed() && P.playing && !P.paused) setTimeout(() => { if (P.judge === J && P.playing && !P.paused && !timed()) advanceComplete(); }, 650);
  }
  function finalize(J) {
    if (!J || J.final) return;
    J.final = true;
    if (J.skipped || J.mode === 'scale' || !P.sess) return;
    if (!J.listening) {
      // La fitxa continua pendent, sense comptar un intent ni duplicar el repàs.
      const { fromQueue, pc, q } = J.ch;
      if (fromQueue && J.source === 'srs' && S.source === 'srs' && J.mode === S.mode &&
          S.roots.includes(pc) && quals().includes(q)) P.queue.push({ pc, q });
      return;
    }
    const ch = J.ch, n = J.targets.length, score = n ? J.hit.size / n : 0;
    const pass = score >= S.thr - 1e-9 && !(S.outFail && J.outs > 0);
    const assisted = pass && J.hintAt !== null && (J.doneAt === null || J.hintAt <= J.doneAt);
    const degs = {}; for (const x of J.targets) degs[x.label] = [J.hit.has(x.label) ? 1 : 0, 1];
    let res = null;
    if (J.source === 'srs' || S.recordAll) res = SRS.review(J.mode, ch.q, ch.pc, { score, pass, assisted, degs }, { soft: S.soft });
    if (J.source === 'srs' && S.source === 'srs' && J.mode === S.mode) {
      if (ch.fromQueue) P.qDone++;
      if (!pass) { P.queue.splice(Math.min(1, P.queue.length), 0, { q: ch.q, pc: ch.pc }); P.qTotal++; }
    }
    const s = P.sess; s.n++; s.notesHit += J.hit.size; s.notesTotal += n;
    if (pass && !assisted) s.pass++; else if (pass) s.assisted++; else s.fail++;
    if (res) { if (res.to > res.from) s.up++; if (res.to < res.from) s.down++; }
    if (pass && !assisted) {
      P.passStreak++;
      if (S.ramp && timed() && P.passStreak % S.rampN === 0 && S.bpm < 240) { setBpm(S.bpm + S.rampS); toast(t('ramp.up', { bpm: S.bpm })); }
    } else P.passStreak = 0;
    if (!$('#v-progreso').hidden) renderProgress();
  }

  // ---------------- Controls de reproducció ----------------
  function metronome(t0, beat, pos, countIn = false) {
    A.click(t0, pos === 0, beat === 0 ? 1 : pos === 0 ? 0.78 : 0.85, countIn);
  }
  // En terceres amb dominants s’entra a l’1 després del compte. Després
  // les caselles 4, 1, 2 i 3 formen un torn que acaba sempre a la tònica.
  const barInTurn = bar => (bar + (cadenceTurns() ? 1 : 0)) % CHART_BARS;
  // El torn segueix la casella del compàs que sonarà. L’àudio el prepara
  // abans que el marcador avanci, també quan un % travessa una fila.
  function nextTurn(ch, b, si) {
    if (!canSolo() || S.solo === 'off') return null;
    const prev = P.scheduledTurn;
    const position = ch.ties?.get(b)?.position ?? ch.position;
    const bar = position?.index ?? (P.pagePast.length + si) % CHART_BARS;
    if (prev && (ch.barOffset + b) % ch.barBeats && (b || bar === prev.bar)) return prev;
    // Si la darrera fila és incompleta, el relleu es fa en tornar a la primera
    // casella. També pot canviar de fila si se salta una lligadura amb N.
    const last = prev ?? P.turn;
    let user = last?.index >= CHART_BARS;
    const offset = barInTurn(bar);
    if (prev && (offset <= barInTurn(prev.bar) || Math.floor(bar / CHART_BARS) !== Math.floor(prev.bar / CHART_BARS))) user = !user;
    const index = offset + (user ? CHART_BARS : 0);
    // L’anacrusa i el primer temps han de compartir exactament la mateixa frase.
    const ready = P.preparedTurn;
    if (ready?.ch === ch && ready.b === b && ready.turn.index === index) return ready.turn;
    const phrase = user ? null : prev?.phrase ?? window.Solo.phrase();
    // El motor conserva l’índex de resolució (3). La primera fila es
    // recorda també en pausa, per poder tornar enrere des del primer ii–V.
    const firstRow = cadenceTurns() && (last ? last.firstRow && bar >= last.bar : offset !== 0);
    const profile = S.articulation === 'free' ? undefined : S.articulation;
    const turn = { index, bar, phrase, firstRow, profile, instrument: S.solo };
    P.preparedTurn = { ch, b, turn };
    return turn;
  }
  // L’anacrusa es programa amb una pulsació de marge, sense avançar el marcador.
  function playPickup(ch, b, si, t0, spb) {
    if (cadenceTurns()) return;
    const turn = nextTurn(ch, b, si);
    if (!turn?.phrase) return;
    const notes = window.Solo.pickup(turn.phrase, {
      profile: turn.profile, instrument: Samples.base(turn.instrument), info: ch.info, style: S.style, bpm: 60 / spb,
      previous: P.countIn ? null : P.line[P.si]?.info
    });
    if (notes.length) A.scheduleSolo(turn.instrument, notes, t0, spb);
  }
  // El solista segueix la mateixa escala que ja s’ha anunciat a l’ajuda.
  function playSolo(turn, ch, b, beat, t0, spb) {
    const length = Math.min(ch.beats - b, ch.barBeats - beat);
    // L'última fila pot tenir menys de quatre compassos. Si el torn comença
    // amb el ii–V de la fila anterior, l'índex ja inclou el desplaçament.
    const barsLeft = ch.position && !cadenceTurns()
      ? Math.min(CHART_BARS - turn.index, ch.position.bars.length - turn.bar)
      : CHART_BARS - turn.index;
    const turnLeft = barsLeft * ch.barBeats - beat;
    const remaining = Math.min(ch.beats - b, turnLeft);
    // Només llegim acords que ja estan a la cua, sense fer cap sorteig nou.
    const upcoming = [];
    for (let i = P.si + 1, left = turnLeft - remaining; left > 0 && i < P.line.length; i++) {
      const { info, beats } = P.line[i];
      upcoming.push({ info, beats });
      left -= beats;
    }
    const notes = window.Solo.segment(turn.phrase, {
      profile: turn.profile, instrument: Samples.base(turn.instrument), info: ch.info,
      key: S.prog === 'custom' ? undefined : phraseKey(ch),
      following: P.line[P.si + 1]?.info,
      remaining, turnLeft, upcoming,
      next: b + length === ch.beats ? P.line[P.si + 1]?.info : null,
      bar: turn.index, beat, length, beats: ch.barBeats, groups: ch.groups,
      style: P.st.style, bpm: 60 / spb
    });
    if (notes.length) A.scheduleSolo(turn.instrument, notes, t0, spb);
  }
  function onBeat(t0, spb) {
    if (P.countIn > 0) {
      const k = P.countTotal - P.countIn + 1;
      metronome(t0, k - 1, pulse(P.countMeter, k - 1).pos, true);
      A.at(t0, () => showCount(k));
      if (P.countIn === 1 && canSolo() && S.solo !== 'off') playPickup(P.line[0], 0, 0, t0, spb);
      P.countIn--;
      return;
    }
    if (P.skipReq) {
      P.skipReq = false;
      if (P.si === 0 && P.sBeat > 0) {
        A.cut(t0);
        P.sBeat = 0; P.si = 1;
      }
    }
    fill();
    const ch = P.line[P.si], b = P.sBeat;
    const beat = (ch.barOffset + b) % ch.barBeats;
    const wasSolo = !!P.scheduledTurn?.phrase;
    const turn = nextTurn(ch, b, P.si), solo = !!turn?.phrase;
    P.preparedTurn = null;
    P.scheduledTurn = turn;
    if (beat === 0) P.st.alternate = !P.st.alternate;
    if (b === 0) {
      const nx = P.line[P.si + 1];
      P.st.style = S.style;
      A.scheduleChord(P.st, ch.info, ch.pc, nx?.pc ?? null,
        ch.beats, t0, spb, harmonyGroups(ch), !!ch.ties?.size);
    }
    if (solo && (!b || !beat)) playSolo(turn, ch, b, beat, t0, spb);
    // Si el relleu cau sobre un %, actualitzem el torn sense tornar a atacar l’acord.
    if (!b || wasSolo !== solo) {
      const events = playPermutation(ch, t0, spb, ch.beats);
      P.cue = events ? { ch, events } : null;
      A.at(t0, at => uiChordStart(ch, at, 60 / S.bpm, b, turn));
    }
    const { pos, length } = pulse(ch, beat);
    A.scheduleDrums(P.st.style, t0, spb, pos, length, beat === 0, P.st.alternate, P.st.band?.drums);
    metronome(t0, beat, pos);
    A.at(t0, () => uiBeat(ch, b, turn));
    if (turn && !solo && beat + 1 === ch.barBeats) {
      const si = ch.beats === b + 1 ? P.si + 1 : P.si;
      playPickup(P.line[si], si === P.si ? b + 1 : 0, si, t0, spb);
    }
    P.sBeat++;
    if (P.sBeat >= ch.beats) {
      P.sBeat = 0;
      P.si++;
    }
  }
  function uiChordStart(ch, t0, spb, b, turn) {
    hideCount();
    const cue = P.cue?.ch === ch ? P.cue : null;
    P.cue = null;
    if (!P.line.includes(ch)) P.line.unshift(ch);
    P.turn = turn;
    const solo = !!turn?.phrase;
    if (P.line[0] !== ch || b) {
      while (P.line.length && P.line[0] !== ch) {
        advanceLine(); P.si = Math.max(0, P.si - 1);
      }
      const J = P.judge;
      if (J && J.mode !== 'scale' && !J.final) {
        if (P.pending) finalize(P.pending.judge);
        P.pending = { judge: J, boundary: t0 };
        // El detector necessita uns mil·lisegons per confirmar l’última nota.
        setTimeout(() => {
          if (P.pending?.judge === J) { finalize(J); P.pending = null; }
        }, Math.min(S.hold + 60, ch.beats * spb * 1000 - 40));
      }
    }
    // Durant el compàs d’entrada ja es pot canviar l’ajuda del primer acord.
    if (P.judge.ch !== ch || b || P.judge.solo !== solo) P.judge = newJudge(ch, solo);
    else if (S.mode === 'perm') P.judge.targets = permutation(ch);
    // L'entrada pot canviar durant el compàs inicial. L'acord anterior conserva
    // el seu propi estat durant els mil·lisegons de confirmació del detector.
    P.judge.listening = P.judge.done || inputReady();
    P.judge.tStart = t0;
    P.judge.events = cue?.events ?? null;
    P.beat = b; P.spb = spb;
    renderStageChord();
  }
  function uiBeat(ch, b, turn) {
    if (!P.judge || P.judge.ch !== ch) return;
    const previous = upperChord();
    P.beat = b;
    if (P.turn !== turn) {
      P.turn = turn;
      renderCardInfo(upperChord());
    }
    if (ch.ties?.has(b)) {
      const step = ch.ties.get(b);
      ch.position = step.position;
      if (ch.progIndex !== undefined) ch.progIndex = step.index;
      renderChart(false);
    }
    renderBeats();
    if (upperChord() !== previous) renderUpper();
  }
  function startTempo(resume = false) {
    // La secció rítmica es manté durant els dos torns de quatre compassos.
    P.st.band = canSolo() ? Samples.backing(S.solo) : null;
    P.preparedTurn = P.scheduledTurn = null;
    P.countTotal = P.countIn = resume ? 0 : S.beats;
    P.si = 0; P.sBeat = 0; P.beat = 0; P.skipReq = false; P.st.alternate = true;
    const ch = P.line[0];
    for (const item of P.line) updateMeter(item);
    P.countMeter = { groups: grouping(S.beats).split('+').map(Number) };
    if (!resume) P.judge = newJudge(ch);
    P.judge.tStart = Infinity;
    renderStageChord();
    if (!P.countIn) hideCount();
    A.start(S.bpm, onBeat, 0.15);
  }
  function playPermutation(ch, t0, spb, beats) {
    if (S.mode !== 'perm' || !S.permVoice) return null;
    const seq = permutation(ch, beats);
    const events = A.permutationTiming(seq.length, S.style, t0, spb, beats);
    A.schedulePermutation(ch.pc, intervals(seq), events);
    return events;
  }
  function droneFor(ch) {
    A.drone(ch.info, ch.pc, P.st);
    P.judge.events = playPermutation(ch, A.now() + 0.03, 60 / S.bpm, Infinity);
  }
  function startComplete() {
    P.countIn = 0; P.si = 0; P.judge = newJudge(P.line[0]);
    droneFor(P.line[0]); renderStageChord();
  }
  function nextAttempt() {
    finalize(P.judge);
    advanceLine(); P.si = 0; fill();
    P.judge = newJudge(P.line[0]);
  }
  function advanceComplete() {
    nextAttempt();
    droneFor(P.line[0]); renderStageChord();
  }
  // El compte d’entrada espera que s'hagin carregat el solista i tota la banda.
  let reading = null;
  function soloStatus(key) {
    const status = $('#solo-status');
    status.hidden = !key;
    status.textContent = key ? t(key) : '';
  }
  function cancelSoloLoad() {
    reading = null;
    soloStatus();
  }
  async function prepareVoice(attempt) {
    const active = () => P.starting === attempt;
    const message = key => {
      if (!active()) return;
      soloStatus(key);
      if (!$('#dlg-instrument').open) toast(t(key));
    };
    let ctx;
    try { ctx = await A.ensure(); } catch { message('audio.failed'); return false; }
    if (!active()) return false;
    const voice = S.solo;
    if (canSolo() && !Samples.ready(voice, true)) {
      if (voice === 'local' && !Samples.get('local')) {
        message(Samples.current() ? 'solo.badPreset' : 'solo.missing');
        return false;
      }
      $('#b-stop').disabled = false;
      $('#b-play').setAttribute('aria-busy', 'true');
      const notice = setTimeout(() => { if (active()) toast(t('solo.loading')); }, 400);
      try { await Samples.prepare(ctx, voice, true); }
      catch { message('solo.retry'); return false; }
      finally { clearTimeout(notice); }
      if (!active()) return false;
    }
    soloStatus();
    return true;
  }
  async function play(resume = false) {
    if (needsSelection() || P.starting || calibrating) return;
    if (customT && S.source === 'prog' && S.prog === 'custom') applyCustom();
    // Aturar o canviar la progressió també anul·la una arrencada pendent del navegador.
    if (reading) { toast(t('solo.loading')); return; }
    cancelSoloLoad();
    const attempt = P.starting = {};
    if (!await prepareVoice(attempt)) {
      if (P.starting === attempt) { P.starting = null; renderTransport(); }
      return;
    }
    if (P.starting !== attempt) return;
    P.starting = null;
    if (needsSelection()) { renderTransport(); return; }
    A.applyVolumes(S.vol);
    if (!P.playing) { if (!P.sess || P.sess.n) newSession(); P.sess.start = Date.now(); P.sess.active = 0; }
    P.playing = true; P.paused = false; P.activeFrom = Date.now();
    if (timed()) startTempo(resume); else startComplete();
    renderTransport();
  }
  function pause() {
    if (!P.playing || P.paused) return;
    P.paused = true; P.cue = null; A.stop(); A.cut();
    P.sess.active += Date.now() - P.activeFrom;
    P.si = 0; P.sBeat = 0; hideCount();
    renderPractice();
  }
  function togglePlay() {
    if (!P.playing || P.paused) {
      if ($('#v-practicar').hidden) location.hash = '#practicar';
      return play();
    }
    pause();
  }
  function stop({ reset = true } = {}) {
    if (P.starting) { P.starting = null; renderTransport(); }
    cancelSoloLoad();
    if (!P.playing) return;
    A.pump();
    if (!P.paused) P.sess.active += Date.now() - P.activeFrom;
    A.stop(); A.cut(); P.cue = null; hideCount();
    if (P.pending) { finalize(P.pending.judge); P.pending = null; }
    // Aturar la sessió conserva les notes tocades, sense penalitzar un acord encara buit.
    if (P.judge?.lastNote) finalize(P.judge);
    P.playing = false; P.paused = false;
    const s = P.sess; s.secs = Math.round(s.active / 1000);
    if (s.n > 0) {
      SRS.addSession({ start: s.start, secs: s.secs, n: s.n, notesHit: s.notesHit, notesTotal: s.notesTotal, pass: s.pass, fail: s.fail, assisted: s.assisted, up: s.up, down: s.down, mode: s.mode, source: s.source });
    }
    if (reset) newSession();
    renderStreak();
    if (!$('#v-progreso').hidden) renderProgress();
  }
  function skip() {
    if (needsSelection() || !P.judge) return;
    if (P.judge.skipped) return;
    if (P.judge.ch.fromQueue) P.qTotal--;
    if (!P.playing || P.paused || (P.judge.tStart === Infinity && !P.sBeat && !P.si)) {
      const waiting = P.judge.tStart === Infinity;
      advanceLine(); fill(); P.judge = newJudge(P.line[0]);
      if (P.turn) {
        P.scheduledTurn = P.turn;
        P.turn = nextTurn(P.line[0], 0, 0);
        P.preparedTurn = P.scheduledTurn = null;
      }
      if (waiting) P.judge.tStart = Infinity;
      renderStageChord(); return;
    }
    P.judge.skipped = true;
    if (!timed()) advanceComplete();
    else P.skipReq = true;
  }
  function setHintVisible(show) {
    if (!P.judge) return;
    P.judge.hintVisible = show;
    renderHints(upperChord());
  }
  function toggleHint() {
    set('hints', P.judge.hintVisible ? 'never' : 'always');
  }
  async function listen() {
    if (needsSelection() || !P.judge) return;
    // Escoltar el model compta com a ajuda, però no canvia la preferència visual.
    if (P.playing && !P.paused && P.judge.hintAt == null) P.judge.hintAt = performance.now();
    const ch = P.line[0];
    const ninth = includesNinth(ch) ? degTone(ch.info, 9) : null;
    try { await A.preview(ch.info, ch.pc, ninth); }
    catch { toast(t('audio.failed')); }
  }
  function renderTempo() {
    $('#bpm').textContent = S.bpm;
    $('#bpm-slider').value = S.bpm;
    $('#bpm-slider').setAttribute('aria-valuetext', S.bpm + ' bpm');
  }
  function setBpm(v) {
    const previous = S.bpm;
    S.bpm = Math.max(30, Math.min(260, Math.round(v)));
    if (P.playing && !P.paused && previous !== S.bpm) {
      A.retime(previous, S.bpm, [P.judge.events, P.cue?.events]);
      P.spb = 60 / S.bpm;
    }
    renderTempo(); saveS();
  }

  // ---------------- Micròfon ----------------
  Pi.onOnset = onNote;
  Pi.onPitch = p => { P.pitch = p; };
  // Aquest estat només pertany a la pestanya oberta. Recarregar no activa el micròfon.
  let openingMic = false, micWanted = false, micBeforeScale = false, calibrating = false;
  const inputTip = $('#input-tip');
  let tipTimer, waitingForInput = false;
  function positionInputTip() {
    if (inputTip.hidden) return;
    const mic = $('#mic-icon').getBoundingClientRect();
    const x = (mic.left + mic.right) / 2;
    inputTip.style.setProperty('--anchor', x - $('#stage').getBoundingClientRect().left + 'px');
    inputTip.style.setProperty('--tip', x - inputTip.getBoundingClientRect().left - 2 + 'px');
  }
  function hideInputTip() {
    clearTimeout(tipTimer);
    inputTip.hidden = true;
  }
  function showInputTip(kind) {
    clearTimeout(tipTimer);
    const headphones = kind === 'headphones';
    $('#tip-actions').hidden = headphones;
    $('#tip-headphones').hidden = !headphones;
    $('#tip-alternative').hidden = typeof navigator.requestMIDIAccess !== 'function';
    $('#tip-purpose').textContent = t(kind === 'easy' ? 'tip.easy' : 'tip.purpose');
    inputTip.dataset.kind = kind;
    inputTip.hidden = false;
    if (headphones) tipTimer = setTimeout(hideInputTip, 5500);
    positionInputTip();
  }
  function syncInputTip() {
    const practice = document.body.dataset.view === 'practicar' && S.mode !== 'scale';
    const playing = P.playing && !P.paused;
    const idle = !Pi.on && !midiReady() && !openingMic;
    const waiting = practice && idle && playing && !timed();
    const showWaiting = waiting && !waitingForInput;
    waitingForInput = waiting;
    if (!practice || (playing && timed())) return hideInputTip();
    if (showWaiting) return showInputTip('easy');
    if (idle && !playing && !S.welcomed) {
      // Respectem també els navegadors que ja havien vist la benvinguda antiga.
      S.welcomed = true;
      saveS();
      return showInputTip('intro');
    }
    if (inputTip.hidden) return;
    const visible = { intro: idle, easy: waiting, headphones: Pi.on };
    if (visible[inputTip.dataset.kind]) positionInputTip();
    else hideInputTip();
  }
  function inputChanged() {
    // Un tall no penalitza l'intent incomplet. L'acord anterior conserva
    // el resultat encara que el detector estigui confirmant l'última nota.
    if (!inputReady() && P.judge && !P.judge.done) P.judge.listening = false;
    if (!midiReady()) P.midiPc = null;
    renderMic();
  }
  function micError(key) {
    const message = t(key);
    if ($('#dlg-welcome').open) {
      $('#w-error').hidden = false; $('#w-error').textContent = message;
    } else toast(message, 5000);
  }
  let noiseNotice;
  Pi.onSignalChange = () => {
    inputChanged();
    clearTimeout(noiseNotice);
    if (Pi.noSignal) micError('mic.noSignal');
    else if (Pi.noisy) {
      // Donem temps a la pista per aplicar el filtre abans d’interrompre el músic.
      noiseNotice = setTimeout(() => { if (Pi.noisy) micError('mic.noisy'); }, 1400);
    } else if (['mic.noSignal', 'mic.noisy'].some(key => $('#w-error').textContent === t(key))) {
      $('#w-error').hidden = true;
    }
  };
  Pi.onEnded = () => { inputChanged(); micError('mic.failed'); };
  async function micToggle() {
    if (openingMic || S.mode === 'scale') return;
    await setMic(!Pi.on);
  }
  async function setMic(enabled) {
    micWanted = enabled;
    $('#w-error').hidden = true;
    if (!enabled) { clearTimeout(noiseNotice); Pi.stop(); inputChanged(); return; }
    if (Pi.on || openingMic) return;
    openingMic = true;
    inputChanged();
    $('#b-mic').classList.add('wait');
    try {
      const ctx = await A.ensure();
      if (!micWanted) return;
      Object.assign(Pi, { sens: S.sens, holdMs: S.hold, aec: S.aec, floor: S.floor });
      const ok = await Pi.start(ctx, S.dev);
      // El permís del navegador pot arribar quan ja hem canviat de mode.
      if (!micWanted) { Pi.stop(); return; }
      // El diàleg de permisos pot haver suspès el context d’àudio.
      if (ok && ctx.state !== 'running') await A.ensure();
      if (!ok) micError(Pi.error === 'denied' ? 'mic.denied' : Pi.error === 'unsupported' ? 'mic.unsupported' : 'mic.failed');
      else if (Pi.on && !S.headphonesShown) {
        S.headphonesShown = true;
        saveS();
        // El panell d'instrument ja conté l'avís al costat del botó.
        if (!$('#dlg-welcome').open) {
          const followingBeat = P.playing && !P.paused && timed();
          if (document.body.dataset.view === 'practicar' && !followingBeat) showInputTip('headphones');
          else toast(t('tip.headphones'), 5500);
        }
      }
    } catch { Pi.stop(); if (micWanted) micError('audio.failed'); }
    finally {
      openingMic = false;
      $('#b-mic').classList.remove('wait');
      inputChanged(); fillDevices();
    }
  }
  async function fillDevices() {
    const sel = $('#s-dev'); const devs = await Pi.devices();
    sel.innerHTML = `<option value="">${esc(t('s.devdef'))}</option>` + devs.map(d => `<option value="${esc(d.deviceId)}">${esc(d.label || t('s.device'))}</option>`).join('');
    sel.value = devs.some(d => d.deviceId === S.dev) ? S.dev : '';
  }
  async function calibrate(withBand) {
    if (S.mode === 'scale' || calibrating) return;
    if (!Pi.on) { await micToggle(); if (!Pi.on) return; }
    if (!Pi.usable()) return;
    if (P.playing && !P.paused) pause();
    const out = $('#calib-res');
    calibrating = true;
    renderMic();
    out.textContent = t(withBand ? 's.calibband' : 's.calibquiet');
    if (withBand) {
      const ctx = A.ctx();
      const st = { style: S.style, voicing: null, bassPrev: null };
      const ch = P.line[0], spb = 60 / S.bpm, t0 = ctx.currentTime + 0.1;
      const beats = Math.ceil(2 / spb);
      if (timed()) {
        for (let start = 0; start < beats; start += ch.barBeats) {
          A.scheduleChord(st, ch.info, ch.pc, null, ch.barBeats, t0 + start * spb, spb, ch.groups);
        }
        for (let b = 0; b < beats; b++) {
          const beat = b % ch.barBeats, { pos, length } = pulse(ch, beat);
          A.scheduleDrums(st.style, t0 + b * spb, spb, pos, length, beat === 0);
          metronome(t0 + b * spb, beat, pos);
        }
      } else A.drone(ch.info, ch.pc, st);
      playPermutation(ch, t0, spb, beats);
      A.previewUntil = t0 + 2;
    }
    const f = await Pi.calibrate(2000);
    calibrating = false;
    renderMic();
    if (withBand && (!P.playing || P.paused)) A.cut();
    if (f == null) out.textContent = '';
    if (f != null) { S.floor = f; saveS(); out.textContent = t('s.calibok', { v: (Pi.gate() * 1000).toFixed(1) }); }
  }

  // ---------------- Vista de pràctica ----------------
  function renderPractice() { renderStageChord(); renderTransport(); renderMic(); }
  function renderStageChord() {
    const empty = needsSelection();
    $('#v-practicar').dataset.solo = String(P.playing && !P.paused && P.judge.solo);
    $('#stage').dataset.mode = S.mode;
    $('#no-roots').hidden = !empty;
    if (empty) $('#no-roots').textContent = t('p.min1r');
    // L’avís se superposa a l’acord per conservar l’alçada i el desplaçament de la pàgina.
    $('#stage').classList.toggle('empty', empty);
    $('#b-play').disabled = empty;
    $('#stage-source').textContent = S.source === 'prog'
      ? progName(S.prog)
      : t('src.' + S.source);
    renderChart(empty); renderUpper(); renderBeats();
  }

  // Reserva prou amplada per a les alteracions i les tensions sense desplaçar els graus.
  function symbolUnits(text) {
    let units = 0;
    for (const c of text) {
      units += c === 'm' ? 1 : /[A-ZΔø]/.test(c) ? .78 : /[j()♭♯-]/.test(c) ? .42 : .64;
    }
    return units;
  }

  // Un compàs per casella. L'anticipació no mou el marcador de l'acord que sona.
  function renderChart(empty) {
    const el = $('#chart'), ch = P.judge.ch;
    const selectable = !P.playing || P.paused;
    const pos = ch.position;
    const start = pos ? pos.index - pos.index % CHART_BARS : 0;
    const bars = pos ? pos.bars.slice(start, start + CHART_BARS)
      : P.pagePast.concat(P.line).slice(0, CHART_BARS).map(item => [item]);
    el.classList.toggle('loop-start', !!pos && start === 0);
    el.classList.toggle('loop-end', !!pos && start + bars.length === pos.bars.length);
    if (empty) { el.innerHTML = ''; return; }
    const cells = bars.map((bar, i) => {
      const chords = bar.map((item, slot) => {
        const active = pos ? pos.index === start + i && pos.slot === slot : item === ch;
        // La lectura dels altres compassos no ha de sortejar escales ni permutacions.
        const chord = active ? ch : item;
        const written = pos ? writtenChord(ch, item) : writtenChord(chord);
        const ninth = includesNinth(chord), extra = extensions(chord);
        const text = symText(written, ninth, extra);
        const symbol = item.repeat
          ? `<span class="chart-repeat" role="img" aria-label="${esc(t('p.repeat', { c: text }))}" title="${esc(text)}">𝄎</span>`
          : symHTML(written, ninth, extra);
        const units = item.repeat ? 1 : symbolUnits(text);
        const attrs = `class="chart-chord"${active ? ' aria-current="step"' : ''}`;
        const content = `<b style="--units:${units}">${symbol}</b>`;
        if (!selectable) return `<span ${attrs}>${content}</span>`;
        const label = t('p.startHere', { c: item.repeat ? t('p.repeat', { c: text }) : text });
        return `<button type="button" data-bar="${start + i}" data-slot="${slot}" aria-label="${esc(label)}" ${attrs}>${content}</button>`;
      });
      return `<div role="listitem" style="--columns:${bar.length <= 2 ? bar.length : Math.ceil(bar.length / 2)}">${chords.join('')}</div>`;
    });
    while (cells.length < CHART_BARS) cells.push('<div aria-hidden="true"></div>');
    el.innerHTML = cells.join('');
  }

  // Triar el punt d’entrada no consumeix cap intent ni canvia la tonalitat de la volta.
  function chooseStart(bar, slot) {
    if (P.starting || (P.playing && !P.paused) || needsSelection()) return;
    const ch = P.line[0];
    if (ch.position) {
      const index = P.sequence.findIndex(p => p.index === bar && p.slot === slot);
      if (index < 0 || index === ch.progIndex) return;
      startRound(ch.key, index, ch.nextKey);
      P.line = []; P.pagePast = [];
    } else {
      const offset = bar - P.pagePast.length;
      if (!Number.isInteger(bar) || bar < 0 || bar >= CHART_BARS || !offset) return;
      if (offset > 0) {
        const prior = P.line.splice(0, offset);
        P.pagePast.push(...prior);
        // Les fitxes saltades queden pendents darrere dels acords preparats.
        if (S.source === 'srs') P.line.push(...prior.filter(c => c.fromQueue));
      } else {
        // Si es torna enrere, recuperem les mateixes fitxes sense duplicar-les.
        const prior = P.pagePast.splice(bar);
        prior.forEach(updateMeter);
        P.line = prior.concat(P.line.filter(c => !prior.includes(c)));
      }
      lastPulled = P.line[P.line.length - 1];
    }
    if (P.pending) { finalize(P.pending.judge); P.pending = null; }
    P.si = P.sBeat = P.beat = 0;
    // En pausa, el ii–V pot canviar de torn dins de la mateixa fila.
    if (P.turn) {
      const crossed = cadenceTurns() && (barInTurn(bar) === 0) !== (barInTurn(P.turn.bar) === 0);
      const solo = !!P.turn.phrase !== crossed;
      const phrase = solo ? P.turn.phrase ?? window.Solo.phrase() : null;
      P.turn = { ...P.turn, bar, phrase, index: barInTurn(bar) + (solo ? 0 : CHART_BARS) };
    }
    P.preparedTurn = P.scheduledTurn = null;
    P.skipReq = false;
    P.st.voicing = P.st.bassPrev = null;
    fill();
    P.judge = newJudge(P.line[0]);
    renderStageChord();
  }

  // Només s'anticipa la lectura. L'avaluació i l'instrument guia segueixen el so.
  function upperChord() {
    const [current, next] = P.line;
    if (!next || !timed() || !P.playing || P.paused || P.judge.tStart === Infinity || S.anticipation === 'off') return current;
    // Als compassos compartits, deixa veure l’atac abans de l’anticipació d’un o dos temps.
    return S.anticipation === 'always' || (P.beat > 0 && current.beats - P.beat <= +S.anticipation) ? next : current;
  }
  function displayedTargets(ch) {
    return ch === P.judge.ch ? P.judge.targets : chordTargets(ch);
  }

  // Només explicitem les tensions alterades demanades que el xifrat base no especifica.
  function extensions(ch) {
    if (ch.extension) return '(' + ch.extension + ')';
    if (S.mode === 'scale') return '';
    if (ch !== P.judge.ch && !S.permDegs.some(d => d > 9)) return '';
    // La durada de la permutació no ha de canviar el xifrat de l’acord.
    const tones = ch === P.judge.ch ? (S.mode === 'perm' && ch.perm ? ch.perm : P.judge.targets)
      : selectedTones(ch.info || Th.chordInfo(ch.pc, ch.q));
    const altered = tones.find(x => x.deg > 9 && x.label !== String(x.deg));
    return altered ? '(' + altered.label + ')' : '';
  }
  function renderUpper() {
    const ch = upperChord();
    const preview = !P.playing || P.paused || P.judge.tStart === Infinity || ch !== P.judge.ch;
    $('#stage').dataset.preview = String(preview);
    const ninth = includesNinth(ch), extra = extensions(ch);
    const written = writtenChord(ch);
    const text = symText(written, ninth, extra);
    $('#chord').setAttribute('aria-label', t(preview ? 'st.next' : 'st.current') + ' ' + text);
    $('#chord').style.setProperty('--units', symbolUnits(text));
    $('#chord').innerHTML = symHTML(written, ninth, extra);
    const guide = $('#chord-guide');
    if (S.mode === 'scale') {
      guide.textContent = t('sc.' + ch.info.scaleId);
    } else {
      const seq = displayedTargets(ch);
      const hits = ch === P.judge.ch ? P.judge.hit : null;
      guide.style.setProperty('--cells', seq.length);
      guide.style.setProperty('--digit-width', seq.some(x => x.deg > 9) ? 1.28 : .83);
      const cells = seq.map(x => {
        const cell = document.createElement('span');
        cell.textContent = String(x.deg);
        if (hits?.has(x.label)) cell.className = 'hit';
        return cell;
      });
      if (guide.replaceChildren) guide.replaceChildren(...cells);
      else { guide.textContent = ''; guide.append(...cells); }
    }
    renderCardInfo(ch);
    renderHints(ch);
    renderCursor();
  }
  function renderCardInfo(ch) {
    const key = ch.key != null && S.prog !== 'custom' ? t('card.key', { k: keyName(phraseKey(ch)) }) : '';
    // L’anticipació canvia l’acord de lectura, però el torn segueix el so.
    const turn = P.turn;
    const voice = turn?.instrument;
    const label = turn?.profile ? 'solo.' + turn.profile : voice === 'local' ? 'mix.solo' : 'solo.' + Samples.base(voice);
    const name = turn ? t(turn.phrase ? label : 'solo.user') : '';
    const omitted = turn?.firstRow && turn.phrase ? 1 : 0;
    const cue = turn ? name + ' ' + (1 + turn.index % CHART_BARS - omitted) + '/' + (CHART_BARS - omitted) : '';
    $('#cardinfo').textContent = [key, cue].filter(Boolean).join(' · ');
  }
  function renderCursor() {
    const guide = $('#chord-guide'), J = P.judge;
    // Dos compassos amb el mateix xifrat poden tenir permutacions diferents.
    const events = P.playing && !P.paused && J?.mode === 'perm' && upperChord() === J.ch && J.events;
    const now = A.now() - A.outLat();
    const i = events ? activeStep(events, now) : -1;
    if (i < 0) {
      if (guide.dataset.step !== undefined) delete guide.dataset.step;
      return;
    }
    if (guide.dataset.step !== String(i)) {
      guide.dataset.step = String(i);
      guide.style.setProperty('--step', i);
    }
    const e = events[i];
    guide.style.setProperty('--cursor', (now - e.start) / (e.end - e.start));
  }
  function boxPips(box) { let s = '<span class="pips">'; for (let i = 1; i <= 5; i++) s += `<i class="${i <= box ? 'on' : ''}"></i>`; return s + '</span>'; }
  function renderBeats() {
    const ch = P.line[0]; const el = $('#beats');
    if (!ch || !timed()) { el.innerHTML = ''; return; }
    const live = P.playing && !P.paused && P.judge.tStart !== Infinity;
    let s = '';
    const beat = (ch.barOffset + P.beat) % ch.barBeats;
    for (let i = 0; i < ch.barBeats; i++) {
      const group = i > 0 && pulse(ch, i).pos === 0;
      const state = !live || i > beat ? '' : i === beat ? 'now' : 'past';
      s += `<i class="${group ? 'group ' : ''}${state}"></i>`;
    }
    el.innerHTML = s;
  }
  function renderHints(ch) {
    const J = P.judge, current = ch === J.ch;
    const show = J.hintVisible;
    // L’ajuda compta per a l’acord consultat, encara que s’amagui abans del canvi.
    if (show && S.mode !== 'scale') {
      if (current) J.hintAt = J.hintAt ?? performance.now();
      else ch.previewHint = true;
    }
    $('#hint-action').textContent = t(show ? 'h.hide' : 'h.reveal');
    $('#b-reveal').setAttribute('aria-expanded', String(show));
    const info = writtenInfo(ch), targets = new Set(displayedTargets(ch).map(n => n.label));
    const ninth = includesNinth(ch);
    const tensions = info.tens.filter(n => targets.has(n.label) || (ninth && n.deg === 9));
    const tones = info.tones.concat(tensions);
    const scaleMode = J.mode === 'scale';
    const tset = scaleMode ? new Set(tones.map(n => n.pc)) : targets;
    const notation = {
      clef: S.clef, show, scaleMode, hit: current ? J.hit : null, targets: tset,
      aria: symText(info, ninth, extensions(ch)) + (scaleMode ? ' · ' + t('sc.' + info.scaleId) : '')
    };
    const paired = show && scaleMode && !!info.dimPairs;
    $('#staff').classList.toggle('paired', paired);
    $('#staff').innerHTML = paired ? ['up', 'down'].map(direction => {
      const pairs = info.dimPairs[direction];
      const names = pairs.map(([a, b]) => a.name + ' → ' + b.name).join(', ');
      const aria = [notation.aria, t('h.' + direction), names].join(' · ');
      return N.staff(pairs.flat(), { ...notation, paired: direction, aria });
    }).join('') : N.staff(scaleMode ? info.scale : tones, notation);
    $('#hints').hidden = !show;
    $('#stage').dataset.help = String(show);
    $('#b-reveal').title = t(show ? 'h.hide' : scaleMode ? 'h.hiddenScale' : 'h.hidden');
    const alternatives = !scaleMode && ninth && info.alternatives.length
      ? `<small>${info.alternatives.map(id => esc(t('sc.' + id))).join(' · ')}</small>` : '';
    $('#scale').innerHTML = show
      ? `<b>${esc(t('sc.' + info.scaleId))}</b> ${info.scale.map(x => `<span class="${tones.some(y => y.pc === x.pc) ? 'ct' : ''}">${esc(x.name)}</span>`).join(' ')}${alternatives}`
      : esc(t(scaleMode ? 'h.hiddenScale' : 'h.hidden'));
  }
  function rel(ms) {
    if (ms <= 60e3) return t('rel.now');
    const h = ms / 36e5, d = ms / 864e5;
    if (h < 1) return t('rel.min', { n: Math.round(ms / 6e4) });
    if (h < 20) return t('rel.h', { n: Math.round(h) });
    if (d < 1.5) return t('rel.tomorrow');
    if (d < 7) return t('rel.d', { n: Math.round(d) });
    return t('rel.w', { n: Math.round(d / 7) });
  }
  function ago(ms) {
    const h = ms / 36e5, d = ms / 864e5;
    if (ms < 60e3) return t('ago.now');
    if (h < 1) return t('ago.min', { n: Math.round(ms / 6e4) });
    if (d < 1) return t('ago.h', { n: Math.round(h) });
    if (d < 7) return t('ago.d', { n: Math.round(d) });
    return t('ago.w', { n: Math.round(d / 7) });
  }
  // A Progrés, la cua en curs només correspon al mode de pràctica seleccionat.
  function renderReview(mode) {
    const title = $('#srs-title'), sub = $('#srs-sub'), fill = $('#srs-fill');
    const counts = SRS.counts(mode, quals(), S.roots);
    const live = mode === S.mode && S.source === 'srs' && S.roots.length > 0;
    const fresh = live
      ? P.queue.concat(P.line.filter(ch => ch.fromQueue)).filter(ch => !SRS.get(mode, ch.q, ch.pc)?.n).length
      : Math.min(counts.unseen, S.newPer);
    const total = live ? P.qTotal : counts.due + fresh;
    const done = live ? P.qDone : 0;
    title.textContent = t(total && done >= total ? 'srs.done' : 'srs.today');
    if (!S.roots.length) sub.textContent = t('p.min1r');
    else if (!total) sub.textContent = counts.next < Infinity ? t('srs.nextdue', { w: rel(counts.next - Date.now()) }) : t('srs.nothing');
    else sub.textContent = t('srs.left', { d: done, n: total }) + (fresh ? ' · ' + t('srs.new', { n: fresh }) : '');
    fill.style.width = (total ? Math.round(done / total * 100) : S.roots.length ? 100 : 0) + '%';
  }
  const progName = id => t('prog.' + id);
  function renderTransport() {
    const playing = P.playing && !P.paused;
    $('#b-play').setAttribute('aria-busy', String(!!P.starting));
    $('#b-play').innerHTML = `<svg><use href="#i-${playing ? 'pause' : 'play'}"/></svg>`;
    $('#b-play').setAttribute('aria-label', t(playing ? 'tr.pause' : 'tr.play'));
    $('#b-stop').disabled = !P.playing && !P.starting;
    renderTempo();
    document.body.classList.toggle('playing', playing);
    syncInputTip();
  }
  function renderMic() {
    const b = $('#b-mic');
    const disabled = S.mode === 'scale';
    $('#ear').hidden = b.hidden = disabled;
    $('#ear').setAttribute('aria-disabled', String(disabled));
    b.disabled = disabled;
    $('#defaults-all').disabled = $('#defaults-mic').disabled = calibrating;
    $('#b-calib').disabled = $('#b-calib2').disabled = disabled || calibrating || (Pi.on && !Pi.usable());
    b.classList.toggle('on', Pi.on);
    b.classList.toggle('unavailable', Pi.on && !Pi.usable());
    b.setAttribute('aria-label', t('s.device'));
    b.setAttribute('aria-pressed', String(Pi.on));
    if (Pi.usable()) P.midiPc = null;
    else {
      $('#heard').textContent = P.midiPc == null ? '—' : spellIn(writtenInfo(P.judge?.ch), writtenPc(P.midiPc));
      lastHeard = ''; lastCents = null;
      $('#heard-c').textContent = ''; $('#needle').className = 'idle';
    }
    if (!Pi.on) { lastLevel = 0; $('#lvl').style.width = '0%'; }
    b.title = t(disabled ? 'mic.unavailable' : Pi.on ? 'mic.off' : 'mic.on');
    const welcomeMic = $('#w-mic');
    welcomeMic.textContent = t(Pi.on ? 'mic.off' : 'mic.on');
    welcomeMic.title = b.title;
    welcomeMic.disabled = disabled || openingMic;
    welcomeMic.setAttribute('aria-pressed', String(Pi.on));
    const hasMidi = typeof navigator.requestMIDIAccess === 'function';
    $('#w-intro').hidden = $('#w-notice').hidden = disabled;
    $('#w-scale').hidden = !disabled;
    $('#w-midi').disabled = disabled || !hasMidi;
    $('#b-midi').disabled = !hasMidi;
    const midi = !hasMidi ? t('s.midino') : Pi.midiOn ? Pi.midiNames.join(', ') || t('s.midinone')
      : Pi.midiError === 'denied' ? t('s.mididenied') : '';
    $('#midi-res').textContent = midi;
    $('#w-midi-res').textContent = midi;
    $('#w-midi-res').hidden = disabled || !midi;
    $('#ear').classList.toggle('off', !Pi.on);
    const notice = $('#mic-signal');
    const status = Pi.noSignal ? 'mic.noSignal' : Pi.noisy ? 'mic.noisy'
      : Pi.denoise ? 'mic.denoise' : Pi.fallback ? 'mic.fallback' : null;
    notice.hidden = !status;
    notice.textContent = status ? t(status) : '';
    const ms = $('#micstat');
    if (ms) ms.innerHTML = `<span class="dot ${Pi.on ? 'on' : ''}"></span>${esc(Pi.on ? t('mic.statOn') : t('mic.statOff'))}` + (Pi.midiOn ? ` · MIDI: ${esc(midi)}` : '');
    renderMicReading();
    syncInputTip();
  }
  function showCount(k) { const el = $('#count'); el.textContent = k; el.classList.add('show'); }
  function hideCount() { $('#count').classList.remove('show'); }
  let toastT = 0, activeToast;
  function toast(msg, ms = 2800) {
    // El diàleg modal deixa fora de la capa visible els avisos del faristol.
    const el = $('#panel').open ? $('#sequence-toast') : $('#toast');
    clearTimeout(toastT);
    activeToast?.classList.remove('show');
    activeToast = el;
    el.textContent = msg;
    el.classList.add('show');
    toastT = setTimeout(() => el.classList.remove('show'), ms);
  }
  function renderStreak() { $('#streak-n').textContent = SRS.streak(); }

  // A Configuració distingim l’entrada d’àudio de la detecció d’una altura.
  let nextReading = 0;
  function renderMicReading() {
    const reading = $('#mic-reading');
    reading.hidden = !Pi.on || Pi.noSignal || calibrating;
    nextReading = performance.now() + 250;
    if ($('#v-ajustes').hidden) return;
    // La mateixa escala d'entrada que a Practicar, també durant el calibratge.
    $('#mic-level').value = Math.round(Pi.meter() * 20);
    if (reading.hidden) return;
    const level = Pi.level > 0 ? Math.round(20 * Math.log10(Pi.level)) + ' dBFS' : '—';
    const status = P.pitch ? t('mic.detected') + ' · ' + Math.round(P.pitch.freq) + ' Hz'
      : t(Pi.belowGate || !Pi.level ? 'mic.soft' : 'mic.unclear');
    reading.textContent = t('mic.level') + ' ' + level + ' · ' + status;
  }

  // El detector manté el seu propi ritme. Només repintem els indicadors que canvien.
  let lastHeard = '', lastCents = null, lastLevel = 0;
  function renderTuner() {
    const level = Math.round(Pi.meter() * 100);
    if (level !== lastLevel) { $('#lvl').style.width = level + '%'; lastLevel = level; }
    if (!Pi.usable()) return;
    const p = P.pitch;
    const name = p ? spellIn(writtenInfo(P.judge?.ch), writtenPc(p.midi)) : '—';
    if (name !== lastHeard) { $('#heard').textContent = name; lastHeard = name; }
    const cents = p?.cents ?? null;
    if (cents === lastCents) return;
    lastCents = cents;
    $('#heard-c').textContent = p ? (cents > 0 ? '+' : '') + cents + '¢' : '';
    const nd = $('#needle');
    nd.style.left = (50 + (cents ?? 0)) + '%';
    nd.className = p ? (Math.abs(cents) <= 15 ? 'in' : 'off') : 'idle';
  }
  const diagnostics = $('#audio-diagnostics');
  const canReleaseAudio = () => typeof A.ctx()?.close === 'function' && !openingMic && !calibrating && !P.starting && !reading;
  let nextDiagnostics = 0;
  function renderDiagnostics() {
    if (!diagnostics.open || $('#prefs-mic').hidden) return;
    $('#audio-reset').disabled = !canReleaseAudio();
    const data = A.diagnostics();
    $('#audio-late').textContent = t('s.late', data);
    $('#audio-delay').textContent = t('s.delay', data);
    $('#audio-gaps').textContent = t('s.gaps', { gaps: data.gaps ?? t('s.noStats') });
    nextDiagnostics = performance.now() + 1000;
  }
  diagnostics.ontoggle = renderDiagnostics;
  $('#audio-reset').onclick = async () => {
    if (!canReleaseAudio()) return;
    $('#audio-reset').disabled = true;
    pause();
    // L’acord anterior ja ha sonat i el límit temporal pertany al rellotge vell.
    if (P.pending) { finalize(P.pending.judge); P.pending = null; }
    if (P.judge && !P.judge.done) P.judge.listening = false;
    if (Pi.on) await setMic(false);
    try {
      await A.release();
      toast(t('s.audioReset'));
    } catch { toast(t('audio.failed')); }
    renderDiagnostics();
  };
  function frame() {
    A.pump();
    if (document.body.dataset.view === 'practicar') {
      if (P.playing && !P.paused && P.judge?.mode === 'perm') renderCursor();
      if (Pi.on) renderTuner();
    } else if (document.body.dataset.view === 'ajustes') {
      if (Pi.on && performance.now() >= nextReading) renderMicReading();
      if (diagnostics.open && performance.now() >= nextDiagnostics) renderDiagnostics();
    }
    requestAnimationFrame(frame);
  }

  // ---------------- Controls de la sessió ----------------
  function seg(el, opts, cur, onPick, rich) {
    el.innerHTML = opts.map(([v, l, d, disabled]) => `<button type="button" data-v="${esc(v)}" aria-pressed="${String(v) === String(cur)}"${disabled ? ' disabled' : ''}>${rich ? `<b>${esc(l)}</b><small>${esc(d)}</small>` : esc(l)}</button>`).join('');
    el.onclick = e => { const b = e.target.closest('button'); if (b && !b.disabled) onPick(b.dataset.v); };
  }
  function restartSequence() {
    if (S.source === 'random' && !S.roots.length) S.roots = DEF.roots.slice();
    saveS(); newSession(); renderControls();
  }
  function set(k, v) {
    if (k === 'click' || k === 'countIn') return;
    if (k === 'mode' && !MODES.includes(v)) return;
    if (k === 'source' && !SOURCES.includes(v)) return;
    if (k === 'instr' && !Object.prototype.hasOwnProperty.call(INSTR, v)) return;
    if (k === 'progKey' || (k === 'keyMode' && !KEY_MODES.includes(v))) return;
    if (k === 'progKeys' || k === 'roots') {
      if (!validKeys(v, true)) return;
      if (!v.length && (k === 'progKeys' || S.source === 'random')) {
        toast(t(k === 'progKeys' ? 'p.keepKey' : 'p.keepRoot'));
        return;
      }
      if (v.length === S[k].length && v.every(pc => S[k].includes(pc))) return;
    }
    if (k === 'solo' && (!canSolo() || !SOLOISTS.includes(v))) return;
    if (k === 'articulation' && (!canSolo() || S.solo === 'off' || !ARTICULATIONS.has(v))) return;
    if (k === 'prog' && v !== 'custom' && !Th.PROG_ORDER.includes(v)) return;
    if (k === 'beats' && !BEATS.includes(v)) return;
    if (k === 'style' && !STYLES.includes(v)) return;
    if (k === 'anticipation' && !LEADS.includes(v)) return;
    if (k === 'group') {
      if (!GROUPS[S.beats].includes(v) || grouping(S.beats) === v) return;
      S.groupings = { ...S.groupings, [S.beats]: v };
      saveS(); onSetting(k); return;
    }
    if (k === 'hints' && !['always', 'never'].includes(v)) return;
    const defaultVoice = k === 'articulation' && ARTICULATIONS.get(v);
    if (S[k] === v && (!defaultVoice || S.solo === defaultVoice)) return;
    if (S.mode === 'scale' && (k === 'advance' || (k === 'source' && v === 'srs'))) return;
    // Tanquem l’intent amb la configuració anterior abans de preparar la nova roda.
    if (k === 'solo' && v !== 'off') S.soloVoice = v;
    if (['source', 'prog', 'progKeys', 'keyMode', 'custom'].includes(k)) {
      stop({ reset: false });
      S[k] = v; restartSequence();
      return;
    }
    if (k === 'solo' || k === 'articulation') stop();
    if (defaultVoice) S.solo = S.soloVoice = defaultVoice;
    if (k === 'instr' && customT) applyCustom();
    if (k === 'mode' && (v === 'scale' || S.mode === 'scale')) {
      // Mantén les preferències dels exercicis puntuats separades de la improvisació.
      const { playing, paused } = P;
      stop({ reset: false });
      if (v === 'scale') {
        micBeforeScale = Pi.on || (openingMic && micWanted);
        enterScale();
      } else {
        S.source = S.scoredSource || S.source;
        S.advance = S.scoredAdvance;
        delete S.scoredSource;
        delete S.scoredAdvance;
      }
      S.mode = v; restartSequence();
      if (playing && !paused && canSolo() && !Samples.ready(S.solo, true)) {
        play(true);
      } else if (playing) {
        P.playing = true; P.paused = paused || needsSelection();
        if (!P.paused) {
          P.activeFrom = Date.now();
          if (timed()) startTempo(true); else startComplete();
        }
        renderTransport();
      }
      return setMic(v !== 'scale' && micBeforeScale);
    }
    S[k] = v; saveS(); onSetting(k);
    if (!$('#v-ajustes').hidden) renderSettings();
  }
  function onSetting(k) {
    const liveTempo = timed() && P.playing && !P.paused;
    const resetVoice = k === 'mode' || (k === 'permVoice' && (!liveTempo || !S.permVoice)) ||
      (k === 'permDegs' && !liveTempo);
    if (k === 'mode') {
      P.cue = null;
      P.passStreak = 0;
      if (!P.sess.n) P.sess.mode = S.mode;
    }
    if (resetVoice) A.cutPermutation();
    if (k === 'permDegs') {
      // No alterem una seqüència que ja ha estat programada pel motor d’àudio.
      const keep = liveTempo && P.judge.events;
      for (const c of P.pagePast.concat(P.line)) {
        if (c !== P.cue?.ch && !(keep && c === P.judge.ch)) c.perm = null;
      }
      if (!keep) resetTargets();
      renderStageChord(); renderControls();
    } else if (k === 'permVoice') {
      if (!S.permVoice && P.judge.mode === 'perm') {
        P.cue = null;
        P.judge.events = null;
      }
      renderStageChord(); renderControls();
    } else if (k === 'solo' || k === 'articulation') {
      renderStageChord(); renderControls();
    } else if (k === 'anticipation') {
      renderUpper();
    } else if (k === 'beats' || k === 'group') {
      // L'agrupació i el compàs canvien a la barra següent, mai entre dos acords del mateix compàs.
      let first = liveTempo ? Math.max(1, P.si + Number(P.sBeat > 0)) : 0;
      while (liveTempo && P.line[first]?.barOffset) first++;
      if (k === 'beats') P.sequence = progSeq();
      for (const ch of P.line.slice(first)) updateMeter(ch);
      fill();
      if (!liveTempo) fitPermutation();
      renderStageChord(); renderControls();
    } else if (['mode', 'quals', 'roots', 'newPer'].includes(k)) {
      if (needsSelection()) {
        pause();
        if (P.pending) { finalize(P.pending.judge); P.pending = null; }
        renderStageChord();
      } else if (P.paused && (S.mode === 'scale' || k === 'roots')) {
        if (P.pending) finalize(P.pending.judge);
        resetLine();
      } else if (P.playing) refreshUpcoming();
      else newSession();
      renderControls();
    } else if (k === 'advance') {
      fitPermutation();
      // Reinicia el so de l’acord sense tancar l’intent ni buidar la cua.
      if (P.playing && !P.paused) {
        A.stop(); A.cut(); hideCount();
        if (P.pending) { finalize(P.pending.judge); P.pending = null; }
        P.cue = null; P.judge.events = null;
        P.si = P.sBeat = P.countIn = P.beat = 0;
        P.skipReq = false;
        if (P.judge.skipped || P.judge.done) nextAttempt();
        if (timed()) startTempo(true);
        else {
          P.judge.tStart = A.now();
          droneFor(P.line[0]);
        }
      }
      renderControls(); renderPractice();
    } else if (k === 'hints') setHintVisible(S.hints === 'always');
    else if (['instr', 'clef', 'notation', 'lang'].includes(k)) {
      if (k === 'lang') { applyI18n(); fillDevices(); }
      renderControls(); renderPractice(); renderSettings();
      if (!$('#v-progreso').hidden) renderProgress();
    }
    else if (k === 'style') {
      setBpm(STYLE_BPM[S.style]);
      renderControls(); renderSettings();
      if (P.playing && !P.paused && !timed()) droneFor(P.line[0]);
    }
    if (resetVoice && P.playing && !P.paused && !timed()) {
      P.judge.events = playPermutation(P.line[0], A.now() + 0.03, 60 / S.bpm, Infinity);
    }
  }
  function renderSolo() {
    const option = id => {
      const suffix = A.synthVoices.includes(id) ? ' · ' + t('solo.synth') : '';
      return `<option value="${id}">${esc(t('solo.' + id) + suffix)}</option>`;
    };
    // Els músics segueixen la família del banc predeterminat encara que
    // l'usuari triï un altre timbre. Lliure i la càrrega local van al final.
    const grouped = (ids, voice) => A.synthVoices.map(family => {
      const members = ids.filter(id => Samples.family(voice(id)) === family);
      if (!members.length) return '';
      return `<optgroup label="${esc(t('solo.' + family))}">${members.map(option).join('')}</optgroup>`;
    }).join('');
    const articulation = $('#f-articulation');
    articulation.innerHTML = grouped([...ARTICULATIONS.keys()], id => ARTICULATIONS.get(id)) + option('free');
    articulation.value = S.articulation;
    const menu = $('#f-solo');
    menu.innerHTML = grouped([...A.synthVoices, ...Samples.voices], id => id) + option('local');
    menu.value = S.soloVoice;
    // El nom complet del banc continua disponible al selector d’instrument.
    const voice = S.soloVoice === 'local' ? t('solo.localSound') : t('solo.' + S.soloVoice).split(' · ')[0];
    const summary = t('solo.' + S.articulation) + ' · ' + voice;
    $('#solo-summary').textContent = summary;
    soloToggle.title = summary;
    const local = S.solo === 'local', sound = Samples.current();
    $('#solo-edit').hidden = $('#solo-local').hidden = !local;
    if (!local) return;
    $('#solo-filename').textContent = sound?.name || '';
    $('#solo-preset-wrap').hidden = !sound?.presets;
    $('#solo-root-wrap').hidden = !sound || !!sound.presets;
    $('#solo-range-wrap').hidden = !sound;
    if (!sound) return;
    const pitchName = n => 'C C♯ D E♭ E F F♯ G A♭ A B♭ B'.split(' ')[n % 12] + (Math.floor(n / 12) - 1);
    $('#solo-range').innerHTML = window.Solo.instruments.map(id => {
      const label = t(id === 'sax' ? 'solo.tenor' : 'solo.' + id);
      return `<option value="${id}">${esc(label)} · ${window.Solo.range(id).map(pitchName).join('–')}</option>`;
    }).join('');
    $('#solo-range').value = Samples.base('local');
    const select = $(sound.presets ? '#solo-preset' : '#solo-root');
    // Els noms del banc es tracten com a text de l’usuari.
    const labels = sound.presets
      ? sound.presets.map(p => `${p.bank}.${p.program} · ${p.name}`)
      : Array.from({ length: 128 }, (_, n) => pitchName(n) + ' · MIDI ' + n);
    select.innerHTML = labels.map((name, i) => `<option value="${i}">${esc(name)}</option>`).join('');
    select.value = String(sound.index);
  }
  function renderControls() {
    const hideSolo = !canSolo();
    if (!$('#mix-panel').hidden) renderMixer();
    $('#solo-wrap').hidden = hideSolo;
    soloToggle.disabled = $('#f-articulation').disabled = $('#f-solo').disabled = hideSolo || S.solo === 'off';
    if (soloToggle.disabled) toggleSoloPanel(false);
    renderSolo();
    $('#solo-help').textContent = t(S.solo === 'off' ? 'solo.idle' : cadenceTurns() ? 'solo.thirds' : 'solo.help');
    $('#solo-voice').hidden = hideSolo;
    $('#solo-enabled').checked = S.solo !== 'off';
    $('#perm-voice').hidden = S.mode !== 'perm';
    $('#perm-enabled').checked = S.permVoice;
    $('#mode-name').textContent = t('mode.' + S.mode);
    $('#quick-mode').innerHTML = MODES.map(m => `<option value="${m}">${esc(t('mode.' + m))}</option>`).join('');
    $('#quick-mode').value = S.mode;
    const tuning = $('#s-instr');
    tuning.innerHTML = Object.keys(INSTR).map(key => {
      const pitch = t(key === 'C' ? 'instr.concert' : 'instr.transposed');
      return `<option value="${key}">${instrumentKey(key)} · ${esc(pitch)}</option>`;
    }).join('');
    tuning.value = S.instr;
    $('#f-degs').innerHTML = DEGREES.map(d => `<button type="button" data-d="${d}" aria-pressed="${S.permDegs.includes(d)}">${d}</button>`).join('');
    seg($('#f-source'), SOURCES.map(s => [s, t('src.' + s), null, S.mode === 'scale' && s === 'srs']), S.source, v => set('source', v));
    const progression = S.source === 'prog';
    $('#prog-wrap').hidden = !progression;
    $('#qual-wrap').hidden = progression;
    $('#roots-wrap').hidden = progression || S.source === 'fourths';
    $('#roots-quick').hidden = S.source !== 'srs';
    $('#advance-wrap').hidden = progression || S.mode === 'scale';
    $('#f-prog').innerHTML = Th.PROG_ORDER.concat(['custom']).map(id => `<option value="${id}">${esc(progName(id))}</option>`).join('');
    $('#f-prog').value = S.prog;
    const keys = ALL_KEYS.map(concertPc);
    const buttons = selected => keys.map(i => `<button type="button" data-r="${i}" aria-pressed="${selected.includes(i)}">${esc(keyName(i))}</button>`).join('');
    $('#f-keys').innerHTML = buttons(S.progKeys);
    $('#f-roots').innerHTML = buttons(S.roots);
    $('#f-keymode').innerHTML = KEY_MODES.map(m => `<option value="${m}">${esc(t('km.' + m))}</option>`).join('');
    $('#f-keymode').value = S.keyMode;
    $('#custom-wrap').hidden = S.prog !== 'custom';
    $('#key-wrap').hidden = !progression || S.keyMode !== 'random';
    const editor = $('#f-custom');
    editor.placeholder = Th.transposeProgression(DEF.custom, tr());
    if (document.activeElement !== editor) {
      editor.value = Th.transposeProgression(S.custom, tr());
      if (S.prog === 'custom') customStatus(editor.value);
    }
    $('#f-qual').innerHTML = SESSION_QUALS.map(q => `<button type="button" data-q="${q}" aria-pressed="${S.quals.includes(q)}" title="${esc(t('q.' + q))}">${esc(Th.symbol(0, q, S.notation, hasNinth()).suf)}</button>`).join('');
    $('#degs-wrap').hidden = S.mode === 'scale';
    const untimed = !timed();
    seg($('#f-advance'), ['tempo', 'complete'].map(h => [h, t('adv.' + h), null, S.mode === 'scale' && h === 'complete']), S.advance, v => set('advance', v));
    $('#s-beats').innerHTML = BEATS.map(b => `<option value="${b}">${b}/4</option>`).join('');
    $('#s-beats').value = S.beats;
    $('#s-beats').disabled = untimed;
    const choices = GROUPS[S.beats];
    $('#s-group').innerHTML = choices.map(g => `<option value="${g}">${g}</option>`).join('');
    $('#s-group').value = grouping(S.beats);
    $('#s-group').dataset.wide = String(grouping(S.beats).length > 7);
    $('#s-group').disabled = untimed || choices.length === 1;
    $('#s-style').innerHTML = STYLES.map(s => `<option value="${s}">${esc(t('style.' + s))}</option>`).join('');
    $('#s-style').value = S.style;
  }
  // Restableix només les preferències del panell, sense modificar les caixes ni l’historial.
  async function restoreSettings(section) {
    const keys = section === 'all' ? [...Object.values(SETTINGS).flat(), 'instr', 'style', 'vol'] : SETTINGS[section];
    const changed = key => keys.includes(key) && S[key] !== DEF[key];
    const restartMic = Pi.on && (changed('dev') || changed('aec'));
    const refreshQueue = changed('newPer');
    const changeStyle = changed('style');
    for (const key of keys) S[key] = key === 'vol' ? { ...DEF.vol } : DEF[key];
    saveS();
    if (keys.includes('lang')) applyI18n();
    if (keys.includes('vol')) A.applyVolumes(S.vol);
    if (keys.includes('sens')) {
      Object.assign(Pi, { sens: S.sens, holdMs: S.hold, aec: S.aec, floor: S.floor });
      $('#calib-res').textContent = '';
      if (restartMic) { Pi.stop(); await micToggle(); }
    }
    if (keys.includes('lang') || keys.includes('dev')) await fillDevices();
    if (refreshQueue && S.source === 'srs') {
      if (P.playing) refreshUpcoming(); else newSession();
    }
    if (changeStyle && P.playing && !P.paused && !timed()) droneFor(P.line[0]);
    renderSettings(); renderControls(); renderPractice();
    if (!$('#v-progreso').hidden) renderProgress();
    if (!restartMic || Pi.on) toast(t('s.defaultsDone'));
  }
  const channels = ['bass', 'keys', 'drums', 'perm', 'click', 'solo', 'master'];
  const mixButton = $('#b-listen');
  const percent = value => Math.round(value * 100) + ' %';
  function renderVolumeIcon() {
    const v = S.vol.master;
    const level = v === 0 ? 'mute' : v <= 0.25 ? 'low' : v <= 0.75 ? 'medium' : 'high';
    const label = `${t('mix.title')} · ${t('mix.master')} ${percent(v)}`;
    mixButton.dataset.volume = level;
    mixButton.title = label;
    mixButton.setAttribute('aria-label', label);
  }
  function renderMixer() {
    const visible = channels.filter(k => (k !== 'perm' || S.mode === 'perm') && (k !== 'solo' || canSolo()));
    $('#quick-mixer').innerHTML = visible.map(k => {
      const id = 'quick-mx-' + k, value = S.vol[k];
      return `<label for="${id}"><span>${esc(t('mix.' + k))}</span>
        <input type="range" id="${id}" data-k="${k}" min="0" max="1" step="0.05" value="${value}" aria-valuetext="${percent(value)}">
        <span aria-hidden="true">${percent(value)}</span></label>`;
    }).join('');
  }
  function adjustVolume({ target }) {
    const k = target.dataset.k;
    if (!channels.includes(k)) return;
    S.vol[k] = +target.value;
    A.applyVolumes(S.vol);
    if (k === 'master') renderVolumeIcon();
    saveS();
    const label = percent(S.vol[k]);
    target.setAttribute('aria-valuetext', label);
    target.nextElementSibling.textContent = label;
  }
  function resetMix() {
    S.vol = { ...DEF.vol };
    A.applyVolumes(S.vol);
    saveS();
    renderVolumeIcon();
    renderMixer();
  }
  // El menú lateral i el selector compacte comparteixen secció i traduccions.
  const settingsPicker = $('#settings-picker');
  const settingsButtons = $$('#settings-nav button');
  function showSettingsPage(id) {
    settingsPicker.value = id;
    for (const button of settingsButtons) {
      const page = $('#' + button.getAttribute('aria-controls'));
      const selected = page.id === id;
      page.hidden = !selected;
      button.setAttribute('aria-current', String(selected));
      if (selected) {
        $('#settings-name').textContent = button.textContent;
        page.scrollTop = 0;
      }
    }
  }
  for (const button of settingsButtons) {
    button.onclick = () => showSettingsPage(button.getAttribute('aria-controls'));
  }
  settingsPicker.onchange = () => showSettingsPage(settingsPicker.value);

  const ranges = {
    '#s-sens': ['sens', percent],
    '#s-hold': ['hold', v => v + ' ms'],
    '#s-new': ['newPer', v => v],
    '#s-rampn': ['rampN', v => v],
    '#s-ramps': ['rampS', v => '+' + v + ' bpm']
  };
  function renderRange(id) {
    const [key, format] = ranges[id], input = $(id);
    const label = format(S[key]);
    input.value = S[key];
    input.setAttribute('aria-valuetext', label);
    input.style.setProperty('--fill', (input.value - input.min) / (input.max - input.min) * 100 + '%');
    $(id.replace('#s-', '#o-')).textContent = label;
  }
  function renderSettings() {
    renderVolumeIcon();
    if (settingsPicker.dataset.lang !== S.lang) {
      const active = settingsPicker.value || 'prefs-mic';
      settingsPicker.innerHTML = Array.from(settingsButtons, button =>
        `<option value="${button.getAttribute('aria-controls')}">${esc(button.textContent)}</option>`).join('');
      showSettingsPage(active);
      settingsPicker.dataset.lang = S.lang;
    }
    for (const section of Object.keys(SETTINGS)) {
      const label = t('s.defaultsLabel', { section: t('s.' + section) });
      const button = $('#defaults-' + section);
      button.title = label;
      button.setAttribute('aria-label', label);
    }
    seg($('#s-clef'), [['treble', t('clef.treble')], ['bass', t('clef.bass')]], S.clef, v => set('clef', v));
    seg($('#s-notation'), [['jazz', 'C-7 · CΔ7 · Cø7'], ['letters', 'Cm7 · Cmaj7 · Cm7♭5']], S.notation, v => set('notation', v));
    seg($('#s-lang'), [['ca', 'Català'], ['es', 'Español'], ['en', 'English']], S.lang, v => set('lang', v));
    $('#s-anticipation').innerHTML = LEADS.map(v => `<option value="${v}">${esc(t('lead.' + v))}</option>`).join('');
    $('#s-anticipation').value = S.anticipation;
    seg($('#s-thr'), [['1', t('thr.all')], ['0.75', t('thr.75')]], String(S.thr), v => set('thr', +v));
    seg($('#s-fail'), [['false', t('fail.hard')], ['true', t('fail.soft')]], String(S.soft), v => set('soft', v === 'true'));
    for (const id of Object.keys(ranges)) renderRange(id);
    for (const [id, k] of [['#s-aec', 'aec'], ['#s-outfail', 'outFail'], ['#s-recall', 'recordAll'], ['#s-ramp', 'ramp']]) $(id).checked = !!S[k];
    renderMic();
  }

  // ---------------- Progrés ----------------
  // Els dos gràfics comparteixen l’eix vertical però tenen unitats i escales independents.
  function renderPlot(id, bars) {
    const max = Math.max(1, ...bars.map(b => b.value));
    const base = 10 ** Math.floor(Math.log10(max));
    const ceiling = [1, 2, 4, 6, 8, 10].find(n => n * base >= max) * base;
    const steps = ceiling % 4 === 0 ? 4 : ceiling % 3 === 0 ? 3 : ceiling % 2 === 0 ? 2 : 1;
    const ticks = Array.from({ length: steps + 1 }, (_, i) => '<span>' + (ceiling - i * ceiling / steps) + '</span>');
    $(id).innerHTML = '<div class="ticks" aria-hidden="true">' + ticks.join('') + '</div>' +
      bars.map(({ label, value, caption, color }) => {
        const height = value / ceiling * 100;
        const number = value.toLocaleString(S.lang, { maximumFractionDigits: 1 });
        return `<div class="plot-column ${color}" title="${esc(caption)}" role="img" aria-label="${esc(caption)}">
          <div class="plot-well"><i class="${height > 82 ? 'tall' : ''}" style="height:${height}%"><span>${esc(number)}</span></i></div>
          <b>${esc(label)}</b></div>`;
      }).join('');
  }

  function renderActivity(counts) {
    // Avancem pel calendari local perquè els canvis d’hora no repeteixin ni saltin dies.
    const today = new Date();
    const weekdays = t('g.weekdays').split(' ');
    const activity = Array.from({ length: 7 }, (_, i) => {
      const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6 + i);
      const value = Number(SRS.history.days[SRS.localDay(day)]) || 0;
      const caption = day.toLocaleDateString(S.lang) + ' · ' + value.toLocaleString(S.lang, { maximumFractionDigits: 1 }) + ' min';
      return { label: weekdays[day.getDay()], value, caption, color: i === 6 ? 'b5' : 'b3' };
    });
    const streak = SRS.streak();
    $('#g-streak').textContent = streak > 1 ? streak + ' ' + t('k.streak') : '';
    renderPlot('#activity', activity);
    const boxes = [counts.unseen, ...counts.boxes.slice(1)].map((value, b) => {
      const name = b ? t('card.box', { b }) + ' · ' + t('ivl.' + b) : t('g.unseen');
      return { label: b || '—', value, name, caption: name + ' · ' + value, color: 'b' + b };
    });
    renderPlot('#leitner', boxes);
    $('#g-intervals').textContent = boxes.map((b, i) => i ? b.name : b.name + ' (—)').join(' / ');
  }

  function renderProgress() {
    const gm = P.gmode || (S.mode === 'scale' ? 'arp' : S.mode);
    renderReview(gm);
    const mode = $('#g-mode');
    if (mode.value !== gm || mode.dataset.lang !== S.lang) {
      mode.innerHTML = SCORED.map(m => `<option value="${m}">${esc(t('mode.' + m))}</option>`).join('');
      mode.value = gm;
      mode.dataset.lang = S.lang;
    }
    $('#g-mode-name').textContent = t('mode.' + gm);
    const c = SRS.counts(gm, quals(), ALL_KEYS);
    const weekAgo = Date.now() - 7 * 864e5;
    const wk = SRS.history.sessions.filter(s => s.start >= weekAgo);
    const wn = wk.reduce((a, s) => a + s.n, 0), wp = wk.reduce((a, s) => a + s.pass + s.assisted, 0);
    const metrics = [
      [Math.ceil(SRS.minutesToday()) + ' min', 'k.today'], [c.due, 'k.due'],
      [(c.boxes[4] + c.boxes[5]) + '/' + c.total, 'k.mastered'], [wn ? Math.round(wp / wn * 100) + ' %' : '—', 'k.acc7']
    ];
    const labels = t('g.summary').split('|');
    $('#kpis').innerHTML = metrics.map(([value, key], i) =>
      `<div class="kpi" title="${esc(t(key))}"><b>${esc(value)}</b><span aria-hidden="true">${esc(labels[i])}</span><span class="sr-only">${esc(t(key))}</span></div>`
    ).join('');
    renderActivity(c);

    const studied = SRS.mostStudied(gm, SESSION_QUALS, 5);
    // Fins que es triï una casella, mostrem el detall de l’acord més estudiat del mode.
    const selection = P.sel || studied[0];
    const selected = (q, pc) => selection?.q === q && selection.pc === pc;
    $('#studied').innerHTML = studied.length ? studied.map(({ q, pc, n }) => {
      const chord = symText({ pc: writtenPc(pc), q });
      const attempts = t(n === 1 ? 'g.attempt' : 'g.attempts', { n });
      const width = 100 * n / studied[0].n;
      return `<button type="button" class="study-row" data-q="${q}" data-pc="${pc}" aria-controls="detail" aria-pressed="${selected(q, pc)}" title="${esc(attempts)}">
        <b>${esc(chord)}</b><span class="bar" aria-hidden="true"><i style="width:${width}%"></i></span>
        <span aria-hidden="true">${n}</span><span class="sr-only">${esc(attempts)}</span></button>`;
    }).join('') : `<p class="help">${esc(t('g.nodata'))}</p>`;
    const now = Date.now();
    const columns = Th.FOURTHS.map(concertPc);
    let m = `<div class="mr hd"><span></span>${columns.map(pc => `<span>${esc(keyName(pc))}</span>`).join('')}</div>`;
    for (const q of SESSION_QUALS) {
      m += `<div class="mr${S.quals.includes(q) ? '' : ' off'}"><span class="qn">${esc(Th.symbol(0, q, S.notation, hasNinth()).suf)}</span>`;
      for (const pc of columns) {
        const k = SRS.get(gm, q, pc);
        const box = k?.n ? k.box : 0;
        const due = box && k.due <= now;
        const state = box ? t('card.box', { b: box }) : t('g.unseen');
        const pending = due ? ` aria-description="${esc(t('d.pending'))}"` : '';
        const name = symText({ pc: writtenPc(pc), q });
        m += `<button type="button" class="cell b${box}${due ? ' due' : ''}" data-q="${q}" data-pc="${pc}" aria-label="${esc(name)}"${pending} aria-pressed="${selected(q, pc)}" aria-controls="detail" title="${esc(name + ' · ' + state)}"></button>`;
      }
      m += '</div>';
    }
    $('#map').innerHTML = m;
    renderDetail(gm, selection, now);
  }
  function renderDetail(gm, selection, now) {
    const el = $('#detail');
    if (!selection) { el.innerHTML = ''; return; }
    const { q, pc } = selection, k = SRS.get(gm, q, pc);
    const info = Th.chordInfo(writtenPc(pc), q);
    const notes = hasNinth() || q.endsWith('b9') ? info.tones.concat(degTone(info, 9)) : info.tones;
    let h = `<div class="dt-h"><b class="dsym">${symHTML(info)}</b><span>${notes.map(x => esc(x.name)).join(' · ')}</span></div>`;
    if (!k?.n) h += `<p class="help">${esc(t('d.unseen'))}</p>`;
    else {
      const acc = k.scores.length ? Math.round(k.scores.reduce((a, b) => a + b, 0) / k.scores.length) : '—';
      h += `<div class="dt-k"><span>${boxPips(k.box)} ${esc(t('card.box', { b: k.box }))}</span><span>${esc(t('d.att', { n: k.n, p: acc }))}</span></div>`;
      // Les claus sense alteració són numèriques i JavaScript les enumera abans que ♭3 o ♭7.
      const tones = info.tones.concat(info.tens);
      const degree = label => Number(label.replace(/[^0-9]/g, ''));
      const results = Object.entries(k.deg).sort(([a], [b]) => degree(a) - degree(b));
      h += '<div class="dt-deg">' + results.map(([d, [hh, n]]) => {
        const note = tones.find(x => x.label === d);
        const rate = n ? Math.round(hh / n * 100) : 0;
        return `<div class="dg" title="${esc(t('g.degree') + ' ' + d)}"><b>${esc(d)}${note ? ' (' + esc(note.name) + ')' : ''}</b>
          <div class="bar"><i style="width:${rate}%"></i></div><span>${esc(hh)}/${esc(n)}</span><b>${rate} %</b></div>`;
      }).join('') + '</div>';
      const times = [t('d.last', { w: ago(now - k.last) })];
      if (k.due > now) times.push(t('d.due', { w: rel(k.due - now) }));
      else if (k.due <= now) times.push(t('d.reviewToday'));
      h += `<div class="dt-times">${esc(times.join(' · '))}</div>
        <div class="spark" role="img" aria-label="${esc(t('d.history') + ' · ' + k.scores.join('%, ') + '%')}">${k.scores.map(s => `<i style="height:${Math.max(6, s)}%" class="${s >= 100 ? 'ok' : ''}" title="${esc(s)} %"></i>`).join('')}</div>`;
    }
    el.innerHTML = h + `<button class="btn primary" id="d-practice">${esc(t('d.play', { c: symText(info) }))}</button>`;
    el.onclick = e => {
      if (!e.target.closest('#d-practice')) return;
      if (S.mode !== gm) set('mode', gm);
      const c = mkChord(pc, q, S.beats);
      if (P.playing) P.line.splice(Math.max(1, P.si + 1), 0, c);
      else { P.line.unshift(c); P.judge = newJudge(c); }
      location.hash = '#practicar'; renderStageChord(); toast(t('d.added', { c: symText(info) }));
    };
  }

  // En navegadors sense <dialog> natiu mantenim la guia, els formularis i la seqüència.
  for (const dialog of $$('dialog')) {
    if (typeof dialog.showModal === 'function') continue;
    let previousFocus;
    const controls = () => [...dialog.querySelectorAll('button, input, select, textarea, a[href]')]
      .filter(el => !el.disabled && el.getClientRects().length);
    dialog.classList.add('fallback');
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.showModal = () => {
      previousFocus = document.activeElement;
      document.body.classList.toggle('dialog-open', true);
      dialog.open = true;
      dialog.setAttribute('open', '');
      controls()[0]?.focus();
    };
    dialog.close = (value = '') => {
      if (!dialog.open) return;
      dialog.returnValue = value;
      dialog.open = false;
      dialog.removeAttribute('open');
      document.body.classList.toggle('dialog-open', false);
      previousFocus?.focus();
      dialog.dispatchEvent(new Event('close'));
    };
    dialog.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        e.preventDefault(); e.stopPropagation(); dialog.close();
      } else if (e.key === 'Tab') {
        const items = controls(), first = items[0], last = items[items.length - 1];
        if (document.activeElement === (e.shiftKey ? first : last)) {
          e.preventDefault(); (e.shiftKey ? last : first).focus();
        }
      }
    });
    // A Safari antic, prémer un botó amb el ratolí no sempre li dona el focus.
    for (const button of dialog.querySelectorAll('form[method="dialog"] button:not([type="button"])')) {
      button.addEventListener('click', e => { e.preventDefault(); dialog.close(button.value); });
    }
    dialog.addEventListener('submit', e => {
      e.preventDefault();
      dialog.close(e.submitter?.value);
    });
  }

  function confirmBox(title, body) {
    return new Promise(res => {
      const d = $('#dlg-confirm'); $('#cf-title').textContent = title; $('#cf-body').textContent = body;
      d.returnValue = ''; d.showModal();
      d.addEventListener('close', () => res(d.returnValue === 'yes'), { once: true });
    });
  }

  // ---------------- Navegació ----------------
  function route() {
    const v = (location.hash || '#practicar').slice(1);
    // Conserva els enllaços antics.
    const name = ['progres', 'progreso'].includes(v) ? 'progreso'
      : ['configuracio', 'ajustos', 'ajustes'].includes(v) ? 'ajustes' : 'practicar';
    toggleMenu(false);
    toggleMixer(false);
    toggleSoloPanel(false);
    if (name !== 'practicar' && panel.open) panel.close();
    if (name !== 'practicar' && instrumentDialog.open) instrumentDialog.close();
    for (const s of $$('.view')) s.hidden = s.id !== 'v-' + name;
    for (const a of $$('.tabs a')) a.setAttribute('aria-current', a.dataset.v === name ? 'page' : 'false');
    document.body.dataset.view = name;
    syncInputTip();
    if (name === 'progreso') renderProgress();
    if (name === 'ajustes') { renderSettings(); fillDevices(); }
  }

  // ---------------- Esdeveniments ----------------
  $('#b-about').onclick = () => {
    hideInputTip();
    // Si les mostres encara es carreguen, evita que la base arrenqui darrere la guia.
    if (P.starting) { P.starting = null; renderTransport(); }
    pause();
    // L’exemple és un re menor escrit, independent de l’exercici en curs.
    $('#about-chord').textContent = symText({ pc: 2, q: 'm7' }, false);
    if (menu.getAttribute('aria-expanded') === 'true') menu.focus();
    $('#dlg-about').showModal();
  };
  for (const section of [...Object.keys(SETTINGS), 'all']) {
    $('#defaults-' + section).onclick = () => restoreSettings(section);
  }
  const panel = $('#panel'), sequenceButton = $('#b-session'), sequenceSource = $('#stage-source');
  // El faristol canvia de capçalera en girar el mòbil.
  function positionSequence() {
    const anchor = sequenceButton.getBoundingClientRect();
    panel.style.setProperty('--panel-top', (anchor.bottom + 6) + 'px');
    panel.style.setProperty('--panel-right', (window.innerWidth - anchor.right) + 'px');
  }
  function sequenceExpanded(open) {
    for (const button of [sequenceButton, sequenceSource]) button.setAttribute('aria-expanded', String(open));
  }
  function openSequence() {
    positionSequence();
    panel.showModal();
    sequenceExpanded(true);
    $('#sequence-fields').scrollTop = 0;
  }
  sequenceButton.onclick = openSequence;
  sequenceSource.onclick = () => {
    openSequence();
    $('#f-source').scrollIntoView({ block: 'center' });
    $('#f-source').querySelector('[aria-pressed=true]').focus({ preventScroll: true });
  };
  window.addEventListener('resize', () => { if (panel.open) positionSequence(); });
  panel.addEventListener('close', () => {
    sequenceExpanded(false);
    $('#sequence-toast').classList.remove('show');
  });
  $('#b-close-panel').onclick = () => panel.close();
  panel.onclick = e => {
    if (e.target !== panel) return;
    const rect = panel.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) panel.close();
  };
  $('#quick-mode').onchange = e => set('mode', e.target.value);
  $('#chart').onclick = e => {
    const button = e.target.closest('button[data-bar]');
    if (!button) return;
    const { bar, slot } = button.dataset;
    chooseStart(+bar, +slot);
    if (e.detail === 0) $('#b-play').focus();
  };
  const menu = $('#nav-toggle'), tempo = $('#b-tempo');
  const mixPanel = $('#mix-panel');
  const soloToggle = $('#solo-toggle'), soloPanel = $('#solo-panel');
  function toggleSoloPanel(open) {
    soloPanel.hidden = !open;
    soloToggle.setAttribute('aria-expanded', String(open));
  }
  soloToggle.onclick = () => toggleSoloPanel(!soloToggle.disabled && soloPanel.hidden);
  function toggleMixer(open) {
    mixPanel.hidden = !open;
    mixButton.setAttribute('aria-expanded', String(open));
    if (open) {
      renderMixer();
      $('#b-close-mix').focus();
    }
  }
  function closeMixer() {
    toggleMixer(false);
    mixButton.focus();
  }
  function toggleMenu(open) { menu.setAttribute('aria-expanded', String(open)); }
  function toggleTempo(open) {
    tempo.setAttribute('aria-expanded', String(open));
    $('#tempo-adjust').hidden = !open;
    if (open) $('#bpm-slider').focus();
  }
  menu.onclick = () => toggleMenu(menu.getAttribute('aria-expanded') !== 'true');
  tempo.onclick = () => toggleTempo($('#tempo-adjust').hidden);
  $('#site-menu').onclick = () => toggleMenu(false);
  for (const event of ['pointerdown', 'focusin']) {
    document.addEventListener(event, e => {
      if (event === 'pointerdown' && !inputTip.hidden && !e.target.closest('#input-tip')) hideInputTip();
      if (!e.target.closest('.top')) toggleMenu(false);
      if (!e.target.closest('.tempo')) toggleTempo(false);
      if (!mixPanel.hidden && !e.target.closest('.mix-toggle, #mix-panel')) toggleMixer(false);
      if (!soloPanel.hidden && !e.target.closest('#solo-wrap')) toggleSoloPanel(false);
    });
  }
  $('#b-play').onclick = togglePlay;
  $('#b-stop').onclick = stop;
  $('#b-faster').onclick = () => setBpm(S.bpm + 1);
  $('#b-slower').onclick = () => setBpm(S.bpm - 1);
  $('#bpm-slider').oninput = e => setBpm(+e.target.value);
  mixButton.onclick = () => toggleMixer(mixPanel.hidden);
  $('#b-close-mix').onclick = closeMixer;
  $('#b-reset-mix').onclick = resetMix;
  $('#b-mic').onclick = micToggle;
  $('#w-mic').onclick = micToggle;
  function dismissTip() {
    const hadFocus = document.activeElement?.closest?.('#input-tip');
    hideInputTip();
    if (hadFocus) $('#b-mic').focus();
  }
  $('#tip-close').onclick = dismissTip;
  $('#tip-mic').onclick = () => { dismissTip(); return micToggle(); };
  window.addEventListener('resize', positionInputTip);
  document.fonts?.ready.then(positionInputTip);
  $('#b-reveal').onclick = toggleHint;
  $('#s-instr').onchange = e => set('instr', e.target.value);
  $('#s-beats').onchange = e => {
    set('beats', +e.target.value);
    if (S.source === 'prog' && S.prog === 'custom' && Th.parseProgression(S.custom, S.beats).overflow) {
      toast(t('p.overflow', { b: S.beats }));
    }
  };
  $('#s-group').onchange = e => set('group', e.target.value);
  $('#s-anticipation').onchange = e => set('anticipation', e.target.value);
  $('#s-style').onchange = e => set('style', e.target.value);
  $('#f-prog').onchange = e => set('prog', e.target.value);
  $('#f-keymode').onchange = e => set('keyMode', e.target.value);
  function customStatus(text) {
    const r = Th.parseProgression(text, S.beats);
    const status = $('#custom-status');
    const n = r.chords.filter(ch => !ch.repeat).length;
    status.textContent = r.bad.some(Th.isRepeat) ? t('p.noPrevious')
      : r.bad.length ? t('p.bad', { x: r.bad.join(', ') })
      : r.overflow ? t('p.overflow', { b: S.beats })
      : t(n === 1 ? 'p.okOne' : 'p.ok', { n });
    return r;
  }
  let customT = 0;
  function applyCustom() {
    clearTimeout(customT); customT = 0;
    const value = $('#f-custom').value;
    if (customStatus(value).chords.length && value !== Th.transposeProgression(S.custom, tr())) {
      set('custom', Th.transposeProgression(value, -tr()));
    }
  }
  $('#f-custom').oninput = () => {
    if (P.playing || P.starting) stop();
    clearTimeout(customT);
    customT = setTimeout(applyCustom, 450);
  };
  $('#f-custom').onchange = applyCustom;
  const instrumentDialog = $('#dlg-instrument');
  let previousSolo = null;
  function openInstrumentDialog() {
    toggleSoloPanel(false);
    soloToggle.focus();
    instrumentDialog.showModal();
  }
  $('#f-articulation').onchange = e => set('articulation', e.target.value);
  $('#f-solo').onchange = e => {
    if (!canSolo() || S.solo === 'off') return;
    const voice = e.target.value;
    if (voice === 'local') previousSolo = S.solo;
    set('solo', voice);
    if (voice === 'local') openInstrumentDialog();
  };
  $('#solo-edit').onclick = openInstrumentDialog;
  instrumentDialog.addEventListener('close', () => {
    // Si es cancel·la la primera càrrega, la roda encara ha de poder sonar.
    if (reading) cancelSoloLoad();
    if (previousSolo && !Samples.get('local') && S.solo === 'local') set('solo', previousSolo);
    previousSolo = null;
  });
  $('#solo-browse').onclick = () => $('#solo-file').click();
  function selectLocal(sound, index, instrument) {
    stop();
    try { Samples.select(sound, index, instrument); }
    catch { soloStatus('solo.badPreset'); }
    renderSolo();
  }
  $('#solo-file').onchange = async e => {
    const file = e.target.files[0];
    if (!file || !canSolo() || S.solo !== 'local') return;
    e.target.value = '';
    stop();
    const attempt = reading = {};
    soloStatus('solo.loading');
    try {
      const sound = await Samples.readLocal(await A.ensure(), file);
      if (reading === attempt) selectLocal(sound, sound.index);
    } catch {
      if (reading === attempt) { reading = null; soloStatus('solo.badFile'); }
    }
  };
  $('#solo-preset').onchange = e => selectLocal(Samples.current(), +e.target.value);
  $('#solo-root').onchange = e => selectLocal(Samples.current(), +e.target.value, Samples.base('local'));
  $('#solo-range').onchange = e => {
    const sound = Samples.current();
    selectLocal(sound, sound.index, e.target.value);
  };
  $('#solo-enabled').addEventListener('change', e => set('solo', e.target.checked ? S.soloVoice : 'off'));
  $('#perm-enabled').addEventListener('change', e => set('permVoice', e.target.checked));
  $('#f-degs').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    const d = +b.dataset.d, has = S.permDegs.includes(d);
    if (has && S.permDegs.length <= 2) { toast(t('p.min2d')); return; }
    set('permDegs', has ? S.permDegs.filter(x => x !== d) : DEGREES.filter(x => x === d || S.permDegs.includes(x)));
  };
  $('#f-qual').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    const q = b.dataset.q, has = S.quals.includes(q);
    if (has && S.quals.length === 1) { toast(t('p.min1')); return; }
    set('quals', has ? S.quals.filter(x => x !== q) : SESSION_QUALS.filter(x => x === q || S.quals.includes(x)));
  };
  function bindPitchButtons(grid, setting) {
    grid.onclick = e => {
      const button = e.target.closest('button'); if (!button) return;
      const pc = +button.dataset.r, selected = S[setting];
      const focused = document.activeElement === button;
      const next = selected.includes(pc) ? selected.filter(i => i !== pc) : selected.concat(pc).sort((a, b) => a - b);
      set(setting, next);
      if (focused && !button.isConnected) grid.querySelector(`[data-r="${pc}"]`)?.focus({ preventScroll: true });
    };
  }
  bindPitchButtons($('#f-roots'), 'roots');
  bindPitchButtons($('#f-keys'), 'progKeys');
  $('#roots-quick').onclick = e => {
    const b = e.target.closest('[data-roots]'); if (!b || S.source !== 'srs') return;
    set('roots', b.dataset.roots === 'all' ? ALL_KEYS.slice() : []);
  };
  $('#g-mode').onchange = e => {
    P.gmode = e.target.value;
    P.sel = null;
    renderProgress();
  };
  function showChordDetail(button) {
    if (!button) return;
    P.sel = { q: button.dataset.q, pc: +button.dataset.pc };
    renderProgress();
    const detail = $('#detail'), view = $('#v-progreso');
    detail.focus({ preventScroll: true });
    const { top, bottom } = detail.getBoundingClientRect();
    const headerEnd = $('#v-progreso .folio-head').getBoundingClientRect().bottom;
    if (top < headerEnd || bottom > view.getBoundingClientRect().bottom) {
      // Desplacem només la vista perquè el menú i el transport es mantinguin al seu lloc.
      view.scrollTop += top - headerEnd - 4;
    }
  }
  $('#map').addEventListener('click', e => showChordDetail(e.target.closest('.cell')));
  $('#studied').addEventListener('click', e => showChordDetail(e.target.closest('.study-row')));
  // Configuració
  $('#s-dev').onchange = e => { S.dev = e.target.value; saveS(); if (Pi.on) { Pi.stop(); micToggle(); } };
  for (const [id, [k]] of Object.entries(ranges)) {
    $(id).addEventListener('input', e => {
      S[k] = +e.target.value; renderRange(id); saveS();
      if (k === 'sens') Pi.sens = S.sens; if (k === 'hold') Pi.holdMs = S.hold;
    });
    $(id).addEventListener('change', () => onSetting(k));
  }
  for (const [id, k] of [['#s-aec', 'aec'], ['#s-outfail', 'outFail'], ['#s-recall', 'recordAll'], ['#s-ramp', 'ramp']]) {
    $(id).onchange = e => { set(k, e.target.checked); if (k === 'aec' && Pi.on) { Pi.stop(); micToggle(); } };
  }
  $('#quick-mixer').addEventListener('input', adjustVolume);
  $('#b-calib').onclick = () => calibrate(false);
  $('#b-calib2').onclick = () => calibrate(true);
  $('#b-midi').onclick = $('#w-midi').onclick = $('#tip-midi').onclick = async e => {
    const fromTip = e?.currentTarget === $('#tip-midi');
    if (fromTip) dismissTip();
    const ok = await Pi.midi();
    if (ok && midiReady()) $('#w-error').hidden = true;
    inputChanged();
    if (fromTip) toast($('#midi-res').textContent, 4000);
  };
  Pi.onMidi = inputChanged;
  $('#b-export').onclick = () => {
    const blob = new Blob([SRS.exportAll()], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = 'randomchord-' + SRS.localDay(Date.now()) + '.json'; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  };
  $('#f-import').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { SRS.importAll(await f.text()); toast(t('s.imported')); newSession(); renderStreak(); } catch (err) { toast(t('s.importbad')); }
    e.target.value = '';
  };
  $('#b-reset').onclick = async () => {
    if (await confirmBox(t('c.title'), t('c.body'))) { SRS.resetAll(); toast(t('s.wiped')); newSession(); renderStreak(); }
  };
  // Dreceres de teclat
  document.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || $('dialog[open]')) return;
    const k = e.key;
    if (!inputTip.hidden && k === 'Escape') {
      e.preventDefault(); dismissTip(); return;
    }
    if (!soloPanel.hidden && k === 'Escape') {
      toggleSoloPanel(false); soloToggle.focus(); return;
    }
    if (!mixPanel.hidden && k === 'Escape') { closeMixer(); return; }
    if (k === 'Escape' && !$('#tempo-adjust').hidden) {
      toggleTempo(false); tempo.focus(); return;
    }
    if (k === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
      toggleMenu(false); menu.focus(); return;
    }
    if (e.target === $('#bpm-slider')) {
      // Les fletxes horitzontals mouen el lliscador sense saltar cap acord.
      if (k === 'ArrowLeft' || k === 'ArrowRight') return;
    } else if (e.target.closest('input, textarea, select')) return;
    if (k === ' ' && e.target.closest?.('.defaults, #v-ajustes button, #v-ajustes summary, #v-progreso button, #v-progreso summary, #b-about, #nav-toggle, #b-tempo, #b-session, #stage-source, .mix-toggle, #mix-panel, .chart-chord, #solo-wrap, #input-tip')) return;
    if (k === ' ') { e.preventDefault(); if (e.target.blur) e.target.blur(); togglePlay(); }
    else if (k === 'ArrowRight' || k === 'n' || k === 'N') skip();
    else if ((k === 'h' || k === 'H') && !e.repeat) toggleHint();
    else if ((k === 'm' || k === 'M') && !e.repeat) return micToggle();
    else if (k === 'l' || k === 'L') return listen();
    else if (k === 'ArrowUp') { e.preventDefault(); setBpm(S.bpm + (e.shiftKey ? 5 : 1)); }
    else if (k === 'ArrowDown') { e.preventDefault(); setBpm(S.bpm - (e.shiftKey ? 5 : 1)); }
    else if (k === 'Escape') stop();
  });
  window.addEventListener('hashchange', route);
  window.addEventListener('pagehide', stop);
  // En segon pla el navegador pot suspendre la interfície però mantenir l’àudio.
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

  // La guia permet provar l'afinació sense haver d'iniciar la pràctica.
  $('#b-welcome').onclick = () => {
    $('#dlg-about').close();
    const d = $('#dlg-welcome');
    const options = Object.keys(INSTR).map(k => [k, instrumentKey(k), t('instr.' + k)]);
    const example = () => symText({ pc: writtenPc(0), q: 'maj7' }, false);
    $('#w-concert').textContent = symText({ pc: 0, q: 'maj7' }, false);
    $('#w-written').textContent = example();
    const instruments = $('#w-instr');
    seg(instruments, options, S.instr, v => {
      set('instr', v);
      // Conserva el focus del teclat actualitzant només la tria i l’acord escrit.
      for (const button of instruments.children) button.setAttribute('aria-pressed', String(button.dataset.v === v));
      $('#w-written').textContent = example();
    }, true);
    $('#w-error').hidden = true;
    renderMic();
    d.showModal();
  };

  // ---------------- Inicialització ----------------
  A.applyVolumes(S.vol);
  applyI18n();
  renderControls();
  renderSettings();
  newSession();
  renderStreak();
  route();
  requestAnimationFrame(frame);
  window.RC = { S, P, onNote, play, stop, skip, set };
}

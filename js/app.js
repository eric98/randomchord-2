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
  const SOLOISTS = ['off', ...window.Solo.instruments];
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
  const STYLE_BPM = { swing: 140, bossa: 120, reggae: 80, ballad: 70, simple: 80, pad: 80 };
  const STYLES = Object.keys(STYLE_BPM);
  const LEADS = ['off', '1', '2', 'always'];
  const SESSION_QUALS = Th.QUALITY_ORDER.filter(q => !['7sus4', '6', 'm6'].includes(q));
  const DEGREES = [1, 3, 5, 7, 9, 11, 13];
  const DEF = {
    lang: 'ca', instr: 'C', clef: 'treble', notation: 'jazz',
    mode: 'arp', permDegs: [1, 3, 5, 7], source: 'srs', prog: 'ii-V-I', progKey: 0, keyMode: 'cycle',
    custom: 'Dm7 G7 | Cmaj7 | Cm7 F7 | Bbmaj7 | Bbm7 Eb7 | Abmaj7 | Dm7b5 G7 | Cmaj7',
    quals: ['maj7', '7', 'm7', 'm7b5'], roots: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    bpm: 80, beats: 4, groupings: {}, anticipation: '2', style: 'swing', advance: 'tempo', hints: 'never',
    permVoice: true, solo: 'off',
    vol: { master: 1, solo: 0.75, click: 0.6, bass: 0.8, keys: 0.6, drums: 0.55, perm: 0.65 },
    click: 'always', countIn: true,
    thr: 1, soft: false, newPer: 8, outFail: false, recordAll: true,
    ramp: false, rampN: 8, rampS: 4,
    sens: 0.5, hold: 70, aec: false, floor: 0.004, dev: '', welcomed: false
  };
  const SETTINGS = {
    instr: ['instr', 'clef', 'notation', 'lang'],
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
  if ((S.v || 0) < 5) {
    // Conserva els graus personalitzats i substitueix el valor inicial de la versió anterior.
    if (S.permDegs.join() === '1,3,5,7,9') S.permDegs = DEF.permDegs;
  }
  if ((S.v || 0) < 6) S.aec = DEF.aec;
  if ((S.v || 0) < 7) {
    S.quals = S.quals.filter(q => SESSION_QUALS.includes(q));
    if (!S.quals.length) S.quals = DEF.quals.slice();
    S.v = 7; saveS();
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
    S.v = 10; saveS();
  }

  if (!BEATS.includes(S.beats)) S.beats = DEF.beats;
  // El clic i el compàs d’entrada són fixos. Respectem el volum del clic desat al mesclador.
  if (S.click !== DEF.click || S.countIn !== DEF.countIn) {
    S.click = DEF.click; S.countIn = DEF.countIn; saveS();
  }
  // Si l’estil desat ja no existeix, preservem el tempo.
  if (!STYLES.includes(S.style)) { S.style = DEF.style; saveS(); }
  if (!SOLOISTS.includes(S.solo)) S.solo = DEF.solo;
  if (!LEADS.includes(S.anticipation)) S.anticipation = DEF.anticipation;
  if (S.prog !== 'custom' && !Th.PROG_ORDER.includes(S.prog)) { S.prog = DEF.prog; saveS(); }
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
  // L’afinador consulta les notes a cada fotograma. Reutilitzem l’escala
  // escollida per a l’acord, també quan encara només s’està anticipant.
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
  const needsRoot = () => S.source !== 'prog' && !S.roots.length;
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
    firstBar: null, scheduledTurn: null, turn: null,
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
  function startRound(key = +S.progKey, index = 0, nextKey) {
    P.progIdx = index;
    P.key = S.source === 'prog' && S.prog !== 'custom' ? key : null;
    P.nextKey = nextKey ?? P.key;
    if (P.key == null || nextKey != null) return;
    if (S.keyMode === 'cycle') P.nextKey = mod(key + 5, 12);
    else if (S.keyMode === 'random') P.nextKey = Math.floor(Math.random() * 12);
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
      const allowed = roots();
      let pc = lastPulled ? mod(lastPulled.pc + 5, 12) : pickA(allowed);
      while (!allowed.includes(pc)) pc = mod(pc + 5, 12);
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

  function newJudge(ch, solo = false) {
    const targets = chordTargets(ch);
    const hintVisible = S.hints === 'always';
    const hintAt = hintVisible || ch.previewHint ? 0 : null;
    return { ch, solo, mode: S.mode, source: S.source, targets, hit: new Set(), order: 0, outs: 0, lastNote: null, hintVisible, hintAt, doneAt: null, done: false, skipped: false, tStart: A.now(), events: null, final: false };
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
    P.scheduledTurn = P.turn = null;
    startRound(); lastPulled = null;
    P.skipReq = false; P.countIn = 0; P.beat = 0; P.cue = null;
    P.st.voicing = null; P.st.bassPrev = null;
    if (S.source === 'srs') buildQueue(); else { P.queue = []; P.qTotal = 0; P.qDone = 0; P.reinforce = false; }
    P.line = []; P.pagePast = []; P.sequence = progSeq(); P.si = 0; P.sBeat = 0; fill();
    P.judge = newJudge(P.line[0]); P.pending = null; P.passStreak = 0;
    renderPractice();
  }
  // Si canvia la configuració durant la sessió, refem la cua sense alterar l’acord que sona.
  function refreshUpcoming() {
    const cur = P.line[0];
    P.pagePast = [];
    if (S.source === 'srs') {
      P.queue = SRS.buildQueue(S.mode, quals(), roots(), +S.newPer).filter(x => !(x.q === cur.q && x.pc === cur.pc));
      P.qTotal = P.qDone + Number(!!cur.fromQueue) + P.queue.length; P.reinforce = !P.queue.length;
    } else { P.queue = []; }
    if (S.source === 'prog') startRound();
    const keep = Math.max(1, P.si + Number(P.sBeat > 0));
    P.line.length = Math.min(P.line.length, keep);
    // Els acords ja programats no formen part de la nova volta.
    P.sequence = progSeq();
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
    if (src === 'mic' && A.now() < A.previewUntil) return;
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
    if (src !== 'mic' && !Pi.on) {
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
  function metronome(t0, beat, pos) {
    A.click(t0, pos === 0, beat === 0 ? 1 : pos === 0 ? 0.78 : 0.85);
  }
  // El rellotge del solista compta compassos reals, independentment dels
  // canvis d’acord, les lligadures i la llargada de la roda.
  function scheduleTurn(beat) {
    const prev = P.scheduledTurn;
    if (beat && P.firstBar == null) return prev;
    const index = P.firstBar ?? (prev ? (prev.index + 1) % 8 : 0);
    P.firstBar = null;
    if (!canSolo() || S.solo === 'off') return null;
    const phrase = index < 4 ? prev?.phrase ?? window.Solo.phrase() : null;
    return { index, phrase, instrument: S.solo };
  }
  function turnBeats(ch, bar, b = 0) {
    if (bar == null) return ch.beats - b;
    const beat = (ch.barOffset + b) % ch.barBeats;
    return Math.min(ch.beats - b, (4 - bar % 4) * ch.barBeats - beat);
  }
  // El solista segueix la mateixa escala que ja s’ha anunciat a l’ajuda.
  function playSolo(turn, ch, b, beat, t0, spb) {
    const length = Math.min(ch.beats - b, ch.barBeats - beat);
    const notes = window.Solo.segment(turn.phrase, {
      instrument: turn.instrument, info: ch.info, transpose: 0, key: ch.key,
      remaining: turnBeats(ch, turn.index, b),
      next: b + length === ch.beats ? P.line[P.si + 1]?.info : null,
      bar: turn.index, beat, length, beats: ch.barBeats, groups: ch.groups,
      style: P.st.style, bpm: 60 / spb
    });
    if (notes.length) A.scheduleSolo(turn.instrument, notes, t0, spb);
  }
  function onBeat(t0, spb) {
    if (P.countIn > 0) {
      const k = P.countTotal - P.countIn + 1;
      metronome(t0, k - 1, pulse(P.countMeter, k - 1).pos);
      A.at(t0, () => showCount(k));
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
    const turn = scheduleTurn(beat), solo = !!turn?.phrase;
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
    A.scheduleDrums(P.st.style, t0, spb, pos, length, beat === 0, P.st.alternate);
    metronome(t0, beat, pos);
    A.at(t0, () => uiBeat(ch, b, turn));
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
    P.firstBar = P.turn?.index ?? 0;
    P.scheduledTurn = null;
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
  async function play() {
    if (needsRoot() || P.starting || $('#b-calib').disabled) return;
    if (customT && S.source === 'prog' && S.prog === 'custom') applyCustom();
    // Aturar o canviar la progressió també anul·la una arrencada pendent del navegador.
    const attempt = P.starting = {};
    try { await A.ensure(); } catch {
      if (P.starting === attempt) { P.starting = null; toast(t('audio.failed')); }
      return;
    }
    if (P.starting !== attempt) return;
    P.starting = null;
    if (needsRoot()) return;
    A.applyVolumes(S.vol);
    if (!P.playing) { if (!P.sess || P.sess.n) newSession(); P.sess.start = Date.now(); P.sess.active = 0; }
    P.playing = true; P.paused = false; P.activeFrom = Date.now();
    if (timed()) startTempo(); else startComplete();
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
    P.starting = null;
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
    if (needsRoot() || !P.judge) return;
    if (P.judge.skipped) return;
    if (P.judge.ch.fromQueue) P.qTotal--;
    if (!P.playing || P.paused || (P.judge.tStart === Infinity && !P.sBeat && !P.si)) {
      const waiting = P.judge.tStart === Infinity;
      advanceLine(); fill(); P.judge = newJudge(P.line[0]);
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
    if (needsRoot() || !P.judge) return;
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
  let openingMic = false, micWanted = false, micBeforeScale = false;
  function micError(key) {
    const message = t(key);
    if ($('#dlg-welcome').open) {
      $('#w-error').hidden = false; $('#w-error').textContent = message;
    } else toast(message, 5000);
  }
  Pi.onSignalChange = () => {
    renderMic();
    if (Pi.noSignal) micError('mic.noSignal');
    else if ($('#w-error').textContent === t('mic.noSignal')) $('#w-error').hidden = true;
  };
  Pi.onEnded = () => { renderMic(); micError('mic.failed'); };
  async function micToggle() {
    if (openingMic) return;
    const wasOn = Pi.on;
    await setMic(!wasOn);
    if (S.mode === 'scale' && Pi.on !== wasOn) toast(t(Pi.on ? 'mic.statOn' : 'mic.statOff'));
  }
  async function setMic(enabled) {
    micWanted = enabled;
    $('#w-error').hidden = true;
    if (!enabled) { Pi.stop(); renderMic(); return; }
    if (Pi.on || openingMic) return;
    openingMic = true;
    renderMic();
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
    } catch { Pi.stop(); if (micWanted) micError('audio.failed'); }
    finally {
      openingMic = false;
      $('#b-mic').classList.remove('wait');
      renderMic(); fillDevices();
    }
  }
  async function fillDevices() {
    const sel = $('#s-dev'); const devs = await Pi.devices();
    sel.innerHTML = `<option value="">${esc(t('s.devdef'))}</option>` + devs.map(d => `<option value="${esc(d.deviceId)}">${esc(d.label || t('s.device'))}</option>`).join('');
    sel.value = devs.some(d => d.deviceId === S.dev) ? S.dev : '';
  }
  async function calibrate(withBand) {
    if (!Pi.on) { await micToggle(); if (!Pi.on) return; }
    if (P.playing && !P.paused) pause();
    const out = $('#calib-res');
    $('#defaults-all').disabled = $('#defaults-mic').disabled = true;
    $('#b-calib').disabled = $('#b-calib2').disabled = true;
    out.textContent = t(withBand ? 's.calibband' : 's.calibquiet');
    if (withBand) {
      const ctx = A.ctx();
      const style = timed() ? S.style : 'pad';
      const st = { style, voicing: null, bassPrev: null };
      const ch = P.line[0], spb = 60 / S.bpm, t0 = ctx.currentTime + 0.1;
      const beats = Math.ceil(2 / spb);
      for (let start = 0; start < beats; start += ch.barBeats) {
        A.scheduleChord(st, ch.info, ch.pc, null, ch.barBeats, t0 + start * spb, spb, ch.groups);
      }
      for (let b = 0; b < beats; b++) {
        const beat = b % ch.barBeats, { pos, length } = pulse(ch, beat);
        A.scheduleDrums(style, t0 + b * spb, spb, pos, length, beat === 0);
        if (timed()) metronome(t0 + b * spb, beat, pos);
      }
      playPermutation(ch, t0, spb, beats);
      A.previewUntil = t0 + 2;
    }
    const f = await Pi.calibrate(2000);
    $('#defaults-all').disabled = $('#defaults-mic').disabled = false;
    $('#b-calib').disabled = $('#b-calib2').disabled = false;
    if (withBand && (!P.playing || P.paused)) A.cut();
    if (f == null) out.textContent = t('s.calibhelp');
    if (f != null) { S.floor = f; saveS(); out.textContent = t('s.calibok', { v: (Pi.gate() * 1000).toFixed(1) }); }
  }

  // ---------------- Vista de pràctica ----------------
  function renderPractice() { renderStageChord(); renderTransport(); renderMic(); }
  function renderStageChord() {
    const empty = needsRoot();
    $('#v-practicar').dataset.solo = String(P.playing && !P.paused && P.judge.solo);
    $('#stage').dataset.mode = S.mode;
    $('#listening').hidden = S.mode === 'scale';
    $('#no-roots').hidden = !empty;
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
          ? `<span role="img" aria-label="${esc(t('p.repeat', { c: text }))}" title="${esc(text)}">%</span>`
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
    if (P.starting || (P.playing && !P.paused) || needsRoot()) return;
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
    P.turn = P.scheduledTurn = null;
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
    const key = ch.key != null && S.prog !== 'custom' ? t('card.key', { k: keyName(ch.key) }) : '';
    // L’anticipació canvia l’acord de lectura, però el torn segueix el so.
    const turn = P.turn;
    const name = turn ? t('solo.' + (turn.phrase ? turn.instrument : 'user')) : '';
    const cue = turn ? name + ' ' + (1 + turn.index % 4) + '/4' : '';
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
    $('#b-play').innerHTML = `<svg><use href="#i-${playing ? 'pause' : 'play'}"/></svg>`;
    $('#b-play').setAttribute('aria-label', t(playing ? 'tr.pause' : 'tr.play'));
    $('#b-stop').disabled = !P.playing;
    renderTempo();
    document.body.classList.toggle('playing', playing);
  }
  function renderMic() {
    const b = $('#b-mic');
    b.classList.toggle('on', Pi.on);
    b.setAttribute('aria-label', t('s.device'));
    b.setAttribute('aria-pressed', String(Pi.on));
    if (Pi.on) P.midiPc = null;
    else {
      $('#heard').textContent = P.midiPc == null ? '—' : spellIn(writtenInfo(P.judge?.ch), writtenPc(P.midiPc));
      lastHeard = '';
      $('#heard-c').textContent = ''; $('#needle').className = 'idle';
    }
    if (!Pi.on) $('#lvl').style.width = '0%';
    b.title = t(Pi.on ? 'mic.off' : 'mic.on');
    const welcomeMic = $('#w-mic');
    welcomeMic.textContent = b.title;
    welcomeMic.disabled = openingMic;
    welcomeMic.setAttribute('aria-pressed', String(Pi.on));
    const hasMidi = typeof navigator.requestMIDIAccess === 'function';
    $('#w-midi').disabled = $('#b-midi').disabled = !hasMidi;
    const midi = !hasMidi ? t('s.midino') : Pi.midiOn ? Pi.midiNames.join(', ') || t('s.midinone')
      : Pi.midiError === 'denied' ? t('s.mididenied') : '';
    $('#midi-res').textContent = midi;
    $('#w-midi-res').textContent = midi;
    $('#w-midi-res').hidden = !midi;
    $('#micnote').hidden = S.mode === 'scale' || Pi.on || (openingMic && micWanted) || Pi.midiNames.length > 0;
    $('#ear').classList.toggle('off', !Pi.on);
    const notice = $('#mic-signal');
    notice.hidden = !Pi.noSignal && !Pi.fallback;
    notice.textContent = Pi.noSignal ? t('mic.noSignal') : Pi.fallback ? t('mic.fallback') : '';
    const ms = $('#micstat');
    if (ms) ms.innerHTML = `<span class="dot ${Pi.on ? 'on' : ''}"></span>${esc(Pi.on ? t('mic.statOn') : t('mic.statOff'))}` + (Pi.midiOn ? ` · MIDI: ${esc(midi)}` : '');
  }
  function showCount(k) { const el = $('#count'); el.textContent = k; el.classList.add('show'); }
  function hideCount() { $('#count').classList.remove('show'); }
  let toastT = 0;
  function toast(msg, ms) { const el = $('#toast'); el.textContent = msg; el.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), ms || 2800); }
  function renderStreak() { $('#streak-n').textContent = SRS.streak(); }

  // El nivell del micròfon i l’afinador s’actualitzen a cada fotograma.
  let lastHeard = '';
  function frame() {
    A.pump();
    if (P.playing && !P.paused && P.judge?.mode === 'perm') renderCursor();
    if (Pi.on) {
      $('#lvl').style.width = Math.min(100, Pi.level / 0.12 * 100) + '%';
      const p = P.pitch;
      const name = p ? spellIn(writtenInfo(P.judge?.ch), writtenPc(p.midi)) : '—';
      if (name !== lastHeard) { $('#heard').textContent = name; lastHeard = name; }
      $('#heard-c').textContent = p ? (p.cents > 0 ? '+' : '') + p.cents + '¢' : '';
      const nd = $('#needle');
      nd.style.left = p ? (50 + p.cents) + '%' : '50%';
      nd.className = p ? (Math.abs(p.cents) <= 15 ? 'in' : 'off') : 'idle';
    }
    requestAnimationFrame(frame);
  }

  // ---------------- Controls de la sessió ----------------
  function seg(el, opts, cur, onPick, rich) {
    el.innerHTML = opts.map(([v, l, d, disabled]) => `<button type="button" data-v="${esc(v)}" aria-pressed="${String(v) === String(cur)}"${disabled ? ' disabled' : ''}>${rich ? `<b>${esc(l)}</b><small>${esc(d)}</small>` : esc(l)}</button>`).join('');
    el.onclick = e => { const b = e.target.closest('button'); if (b && !b.disabled) onPick(b.dataset.v); };
  }
  function set(k, v) {
    if (k === 'click' || k === 'countIn') return;
    if (k === 'mode' && !MODES.includes(v)) return;
    if (k === 'source' && !SOURCES.includes(v)) return;
    if (k === 'solo' && (!canSolo() || !SOLOISTS.includes(v))) return;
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
    if (S[k] === v) return;
    if (S.mode === 'scale' && (k === 'advance' || (k === 'source' && v === 'srs'))) return;
    // Tanquem l’intent amb la configuració anterior abans de preparar la nova roda.
    if (['source', 'prog', 'progKey', 'keyMode', 'custom'].includes(k)) {
      stop({ reset: false });
      S[k] = v; saveS(); newSession(); renderControls();
      return;
    }
    if (k === 'solo') stop();
    if (k === 'instr' && customT) applyCustom();
    if (k === 'mode' && (v === 'scale' || S.mode === 'scale')) {
      // Mantén les preferències dels exercicis puntuats separades de la improvisació.
      const { playing, paused } = P;
      if (playing) stop({ reset: false });
      if (v === 'scale') {
        micBeforeScale = Pi.on || (openingMic && micWanted);
        enterScale();
      } else {
        S.source = S.scoredSource || S.source;
        S.advance = S.scoredAdvance;
        delete S.scoredSource;
        delete S.scoredAdvance;
      }
      S.mode = v; saveS(); newSession(); renderControls();
      if (playing) {
        P.playing = true; P.paused = paused || needsRoot();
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
    } else if (k === 'solo') {
      renderControls();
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
      if (needsRoot()) {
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
  function renderControls() {
    const hideSolo = !canSolo();
    if ($('#solo-wrap').hidden !== hideSolo && !$('#mix-panel').hidden) renderMixer();
    $('#solo-wrap').hidden = hideSolo;
    $('#f-solo').disabled = hideSolo;
    $('#f-solo').innerHTML = SOLOISTS.map(id => `<option value="${id}">${esc(t('solo.' + id))}</option>`).join('');
    $('#f-solo').value = S.solo;
    $('#solo-help').textContent = t('solo.help');
    $('#perm-voice').hidden = S.mode !== 'perm';
    $('#perm-enabled').checked = S.permVoice;
    $('#mode-name').textContent = t('mode.' + S.mode);
    $('#quick-mode').innerHTML = MODES.map(m => `<option value="${m}">${esc(t('mode.' + m))}</option>`).join('');
    $('#quick-mode').value = S.mode;
    $('#f-degs').innerHTML = DEGREES.map(d => `<button type="button" data-d="${d}" aria-pressed="${S.permDegs.includes(d)}">${d}</button>`).join('');
    seg($('#f-source'), SOURCES.map(s => [s, t('src.' + s), null, S.mode === 'scale' && s === 'srs']), S.source, v => set('source', v));
    $('#source-help').textContent = t('srch.' + S.source);
    const progression = S.source === 'prog';
    $('#prog-wrap').hidden = !progression;
    for (const id of ['qual-wrap', 'roots-wrap', 'advance-wrap']) $('#' + id).hidden = progression;
    $('#f-prog').innerHTML = Th.PROG_ORDER.concat(['custom']).map(id => `<option value="${id}">${esc(progName(id))}</option>`).join('');
    $('#f-prog').value = S.prog;
    const keys = Array.from({ length: 12 }, (_, i) => concertPc(i));
    $('#f-key').innerHTML = keys.map(i => `<option value="${i}">${esc(keyName(i))}</option>`).join('');
    $('#f-key').value = S.progKey;
    $('#f-keymode').innerHTML = ['fixed', 'cycle', 'random'].map(m => `<option value="${m}">${esc(t('km.' + m))}</option>`).join('');
    $('#f-keymode').value = S.keyMode;
    $('#custom-wrap').hidden = S.prog !== 'custom';
    $('#f-key').disabled = $('#f-keymode').disabled = S.prog === 'custom';
    const editor = $('#f-custom');
    editor.placeholder = Th.transposeProgression(DEF.custom, tr());
    if (document.activeElement !== editor) {
      editor.value = Th.transposeProgression(S.custom, tr());
      if (S.prog === 'custom') customStatus(editor.value);
    }
    $('#f-qual').innerHTML = SESSION_QUALS.map(q => `<button type="button" data-q="${q}" aria-pressed="${S.quals.includes(q)}" title="${esc(t('q.' + q))}">${esc(Th.symbol(0, q, S.notation, hasNinth()).suf)}</button>`).join('');
    $('#f-roots').innerHTML = keys.map(i => `<button type="button" data-r="${i}" aria-pressed="${S.roots.includes(i)}">${esc(keyName(i))}</button>`).join('');
    $('#degs-wrap').hidden = S.mode === 'scale';
    $('#advance-help').classList.toggle('tempo-only', S.mode === 'scale');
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
    const keys = section === 'all' ? [...Object.values(SETTINGS).flat(), 'style', 'vol'] : SETTINGS[section];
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
      $('#calib-res').textContent = t('s.calibhelp');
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
    $('#quick-mixer').innerHTML = channels.filter(k => k !== 'solo' || canSolo()).map(k => {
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
  function renderSettings() {
    renderVolumeIcon();
    for (const section of Object.keys(SETTINGS)) {
      const label = t('s.defaultsLabel', { section: t('s.' + section) });
      const button = $('#defaults-' + section);
      button.title = label;
      button.setAttribute('aria-label', label);
    }
    $('#s-instr').innerHTML = Object.keys(INSTR).map(k => `<option value="${k}">${esc(t('instr.' + k))}</option>`).join('');
    $('#s-instr').value = S.instr;
    seg($('#s-clef'), [['treble', t('clef.treble')], ['bass', t('clef.bass')]], S.clef, v => set('clef', v));
    seg($('#s-notation'), [['jazz', 'C-7 · CΔ7 · Cø7'], ['letters', 'Cm7 · Cmaj7 · Cm7♭5']], S.notation, v => set('notation', v));
    seg($('#s-lang'), [['ca', 'Català'], ['es', 'Español'], ['en', 'English']], S.lang, v => set('lang', v));
    $('#s-anticipation').innerHTML = LEADS.map(v => `<option value="${v}">${esc(t('lead.' + v))}</option>`).join('');
    $('#s-anticipation').value = S.anticipation;
    seg($('#s-thr'), [['1', t('thr.all')], ['0.75', t('thr.75')]], String(S.thr), v => set('thr', +v));
    seg($('#s-fail'), [['false', t('fail.hard')], ['true', t('fail.soft')]], String(S.soft), v => set('soft', v === 'true'));
    const rng = [['#s-sens', 'sens', v => Math.round(v * 100) + ' %'], ['#s-hold', 'hold', v => v + ' ms'], ['#s-new', 'newPer', v => v], ['#s-rampn', 'rampN', v => v], ['#s-ramps', 'rampS', v => '+' + v + ' bpm']];
    for (const [id, k, f] of rng) { $(id).value = S[k]; $(id.replace('#s-', '#o-')).textContent = f(S[k]); }
    for (const [id, k] of [['#s-aec', 'aec'], ['#s-outfail', 'outFail'], ['#s-recall', 'recordAll'], ['#s-ramp', 'ramp']]) $(id).checked = !!S[k];
    renderMic();
  }

  // ---------------- Progrés ----------------
  function renderProgress() {
    const gm = P.gmode || (S.mode === 'scale' ? 'arp' : S.mode);
    renderReview(gm);
    seg($('#g-mode'), SCORED.map(m => [m, t('mode.' + m)]), gm, v => { P.gmode = v; P.sel = null; renderProgress(); });
    const all = Array.from({ length: 12 }, (_, i) => i);
    const c = SRS.counts(gm, quals(), all);
    const H = SRS.history;
    const weekAgo = Date.now() - 7 * 864e5;
    const wk = H.sessions.filter(s => s.start >= weekAgo);
    const wn = wk.reduce((a, s) => a + s.n, 0), wp = wk.reduce((a, s) => a + s.pass + s.assisted, 0);
    const mastered = c.boxes[4] + c.boxes[5];
    const kp = [
      [SRS.streak(), t('k.streak')], [Math.ceil(SRS.minutesToday()), t('k.today')],
      [`${mastered}<small>/${c.total}</small>`, t('k.mastered')], [c.due, t('k.due')], [wn ? Math.round(wp / wn * 100) + '<small>%</small>' : '—', t('k.acc7')]
    ];
    $('#kpis').innerHTML = kp.map(([v, l]) => `<div class="kpi"><b>${v}</b><span>${esc(l)}</span></div>`).join('');
    const ivl = ['', t('ivl.1'), t('ivl.2'), t('ivl.3'), t('ivl.4'), t('ivl.5')];
    const mx = Math.max(1, c.unseen, ...c.boxes.slice(1));
    $('#leitner').innerHTML = `<div class="lb u"><i style="height:${c.unseen / mx * 100}%"></i><b>${c.unseen}</b><span>${esc(t('g.unseen'))}</span></div>` +
      [1, 2, 3, 4, 5].map(b => `<div class="lb b${b}"><i style="height:${c.boxes[b] / mx * 100}%"></i><b>${c.boxes[b]}</b><span>${esc(t('card.box', { b }))}<br><small>${esc(ivl[b])}</small></span></div>`).join('');
    // Ordenem els graus pel percentatge d’encerts, de menor a major.
    const ds = Object.entries(SRS.degreeStats(gm)).map(([d, [h, n]]) => ({ d, r: n ? h / n : 0, n })).filter(x => x.n >= 1).sort((a, b) => a.r - b.r);
    $('#degs').innerHTML = ds.length ? ds.map(x => `<div class="dg"><b>${esc(x.d)}</b><div class="bar"><i style="width:${Math.round(x.r * 100)}%"></i></div><span>${Math.round(x.r * 100)} %</span></div>`).join('') : `<p class="help">${esc(t('g.nodata'))}</p>`;
    $('#deg-insight').textContent = ds.length && ds[0].r < 0.95 ? t('g.weak', { d: ds[0].d, p: Math.round(ds[0].r * 100) }) : ds.length ? t('g.strong') : '';
    // Mapa d’acords per tipus i fonamental.
    const now = Date.now();
    const columns = Th.FOURTHS.map(concertPc);
    let m = `<div class="mr hd"><span></span>${columns.map(pc => `<span>${esc(keyName(pc))}</span>`).join('')}</div>`;
    for (const q of Th.QUALITY_ORDER) {
      m += `<div class="mr${S.quals.includes(q) ? '' : ' off'}"><span class="qn">${esc(Th.symbol(0, q, S.notation, hasNinth()).suf)}</span>`;
      for (const pc of columns) {
        const k = SRS.get(gm, q, pc);
        const cls = k && k.n ? 'b' + k.box : 'u';
        const due = k && k.n && k.due <= now ? ' due' : '';
        const sel = P.sel && P.sel.q === q && P.sel.pc === pc ? ' sel' : '';
        m += `<button type="button" class="cell ${cls}${due}${sel}" data-q="${q}" data-pc="${pc}" aria-label="${esc(symText({ pc: writtenPc(pc), q }))}"></button>`;
      }
      m += '</div>';
    }
    $('#map').innerHTML = m;
    renderDetail(gm);
    // Historial de sessions.
    const ss = H.sessions.slice(-12).reverse();
    $('#sessions').innerHTML = ss.length ? ss.map(s => {
      // Les sessions anteriors només conserven el nombre d’acords superats.
      const p = s.notesTotal ? Math.round(100 * s.notesHit / s.notesTotal)
        : s.n ? Math.round(100 * (s.pass + s.assisted) / s.n) : 0;
      const metric = t(s.notesTotal ? 'sum.notes' : 'sum.acc');
      const d = new Date(s.start);
      return `<div class="ses"><span class="sd">${esc(d.toLocaleDateString(S.lang, { day: 'numeric', month: 'short' }))} <small>${esc(d.toLocaleTimeString(S.lang, { hour: '2-digit', minute: '2-digit' }))}</small></span><span class="sm">${esc(t('mode.' + s.mode))}</span><span class="sn">${esc(t('g.chords', { n: s.n }))} · ${Math.max(1, Math.round(s.secs / 60))} min</span><div class="bar"><i style="width:${p}%"></i></div><span class="sp">${p} %<small>${esc(metric)}</small></span><span class="su">↑${s.up} ↓${s.down}</span></div>`;
    }).join('') : `<p class="help">${esc(t('g.nosess'))}</p>`;
  }
  function renderDetail(gm) {
    const el = $('#detail');
    if (!P.sel) { el.innerHTML = ''; return; }
    const { q, pc } = P.sel, k = SRS.get(gm, q, pc);
    const info = Th.chordInfo(writtenPc(pc), q);
    const notes = hasNinth() || q.endsWith('b9') ? info.tones.concat(degTone(info, 9)) : info.tones;
    let h = `<div class="dt-h"><b class="dsym">${symHTML(info)}</b><span>${notes.map(x => esc(x.name)).join(' · ')}</span></div>`;
    if (!k || !k.n) h += `<p class="help">${esc(t('d.unseen'))}</p>`;
    else {
      const acc = Math.round(k.scores.reduce((a, b) => a + b, 0) / k.scores.length);
      h += `<div class="dt-k"><span>${boxPips(k.box)} ${esc(t('card.box', { b: k.box }))}</span><span>${esc(t('d.att', { n: k.n, p: acc }))}</span><span>${esc(t('d.last', { w: ago(Date.now() - k.last) }))}</span><span>${esc(k.due <= Date.now() ? t('d.duenow') : t('d.due', { w: rel(k.due - Date.now()) }))}</span></div>`;
      h += `<div class="dt-deg">${Object.entries(k.deg).map(([d, [hh, n]]) => `<div class="dg"><b>${esc(d)}</b><div class="bar"><i style="width:${Math.round(hh / n * 100)}%"></i></div><span>${hh}/${n}</span></div>`).join('')}</div>`;
      h += `<div class="spark">${k.scores.map(s => `<i style="height:${Math.max(6, s)}%" class="${s >= 100 ? 'ok' : ''}"></i>`).join('')}</div>`;
    }
    h += `<button class="btn primary" id="d-practice">${esc(t('d.practice'))}</button>`;
    el.innerHTML = h;
    $('#d-practice').onclick = () => {
      if (S.mode !== gm) set('mode', gm);
      const c = mkChord(pc, q, S.beats);
      if (P.playing) P.line.splice(Math.max(1, P.si + 1), 0, c);
      else { P.line.unshift(c); P.judge = newJudge(c); }
      location.hash = '#practicar'; renderStageChord(); toast(t('d.added', { c: symText(info) }));
    };
  }

  // En navegadors sense <dialog> natiu mantenim la benvinguda, els formularis i la sessió.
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
    if (name !== 'practicar' && panel.open) panel.close();
    for (const s of $$('.view')) s.hidden = s.id !== 'v-' + name;
    for (const a of $$('.tabs a')) a.setAttribute('aria-current', a.dataset.v === name ? 'page' : 'false');
    document.body.dataset.view = name;
    if (name === 'progreso') renderProgress();
    if (name === 'ajustes') { renderSettings(); fillDevices(); }
  }

  // ---------------- Esdeveniments ----------------
  $('#b-about').onclick = () => {
    if (P.playing && !P.paused) pause();
    $('#dlg-about').showModal();
  };
  for (const section of [...Object.keys(SETTINGS), 'all']) {
    $('#defaults-' + section).onclick = () => restoreSettings(section);
  }
  const panel = $('#panel');
  $('#b-session').onclick = () => {
    panel.showModal();
    panel.scrollTop = 0;
  };
  $('#stage-source').onclick = () => {
    panel.showModal();
    $('#f-source').scrollIntoView({ block: 'center' });
    $('#f-source').querySelector('[aria-pressed=true]').focus({ preventScroll: true });
  };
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
      if (!e.target.closest('.top')) toggleMenu(false);
      if (!e.target.closest('.tempo')) toggleTempo(false);
      if (!mixPanel.hidden && !e.target.closest('.mix-toggle, #mix-panel')) toggleMixer(false);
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
  $('#micnote-on').onclick = micToggle;
  $('#b-reveal').onclick = toggleHint;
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
  $('#f-key').onchange = e => set('progKey', +e.target.value);
  $('#f-keymode').onchange = e => set('keyMode', e.target.value);
  function customStatus(text) {
    const r = Th.parseProgression(text, S.beats);
    const status = $('#custom-status');
    status.hidden = !text.trim();
    status.textContent = r.bad.includes('%') ? t('p.noPrevious')
      : r.bad.length ? t('p.bad', { x: r.bad.join(', ') })
      : r.overflow ? t('p.overflow', { b: S.beats })
      : t('p.ok', { n: r.chords.filter(ch => !ch.repeat).length });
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
  $('#f-solo').onchange = e => set('solo', e.target.value);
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
  $('#f-roots').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    const r = +b.dataset.r, has = S.roots.includes(r);
    set('roots', has ? S.roots.filter(x => x !== r) : S.roots.concat(r).sort((a, b2) => a - b2));
  };
  $('#roots-wrap .quick').onclick = e => {
    const b = e.target.closest('[data-roots]'); if (!b) return;
    set('roots', b.dataset.roots === 'all' ? DEF.roots.slice() : []);
  };
  $('#map').addEventListener('click', e => {
    const c = e.target.closest('.cell'); if (!c) return;
    P.sel = { q: c.dataset.q, pc: +c.dataset.pc }; renderProgress();
  });
  // Configuració
  $('#s-instr').onchange = e => set('instr', e.target.value);
  $('#s-dev').onchange = e => { S.dev = e.target.value; saveS(); if (Pi.on) { Pi.stop(); micToggle(); } };
  const ranges = { '#s-sens': ['sens', v => Math.round(v * 100) + ' %'], '#s-hold': ['hold', v => v + ' ms'], '#s-new': ['newPer', v => v], '#s-rampn': ['rampN', v => v], '#s-ramps': ['rampS', v => '+' + v + ' bpm'] };
  for (const [id, [k, f]] of Object.entries(ranges)) {
    $(id).addEventListener('input', e => {
      S[k] = +e.target.value; $(id.replace('#s-', '#o-')).textContent = f(S[k]); saveS();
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
  $('#b-midi').onclick = $('#w-midi').onclick = async () => {
    const ok = await Pi.midi();
    if (ok && Pi.midiNames.length) $('#w-error').hidden = true;
    renderMic();
  };
  Pi.onMidi = renderMic;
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
    if (k === ' ' && e.target.closest?.('.defaults, #b-about, #nav-toggle, #b-tempo, #b-session, #stage-source, .mix-toggle, #mix-panel, .chart-chord')) return;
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

  // Benvinguda
  $('#b-welcome').onclick = () => { $('#dlg-about').close(); welcome(); };
  function welcome() {
    const d = $('#dlg-welcome');
    const options = Object.keys(INSTR).map(k => [k, ...t('instr.' + k).split(' · ')]);
    const paint = () => seg($('#w-instr'), options, S.instr, v => { set('instr', v); paint(); }, true);
    paint();
    $('#w-error').hidden = true;
    renderMic();
    d.returnValue = '';
    d.addEventListener('close', () => {
      S.welcomed = true;
      saveS();
      if (d.returnValue === 'ok' && $('#v-practicar').hidden) location.hash = '#practicar';
    }, { once: true });
    d.showModal();
  }

  // ---------------- Inicialització ----------------
  A.applyVolumes(S.vol);
  applyI18n();
  renderControls();
  renderSettings();
  newSession();
  renderStreak();
  route();
  requestAnimationFrame(frame);
  if (!S.welcomed) welcome();
  window.RC = { S, P, onNote, play, stop, skip, set };
}

/**
 * ============================================================================
 * PARTITURA: MAESTRO QUEST - PRO CORE ENGINE & GAMIFICATION
 * ============================================================================
 *
 * Remaster — regras de notação implementadas (conferidas com Gardner Read,
 * "Music Notation", e Elaine Gould, "Behind Bars"):
 *
 *  • Posição vertical vem do índice diatônico, nunca de tabela à mão:
 *        d = oitava·7 + grau (C=0 … B=6)
 *        Clave de Sol: E4 (d=30) na 1ª linha  → y = 150 − (d − 30)·10
 *        Clave de Fá:  G2 (d=18) na 1ª linha  → y = 150 − (d − 18)·10
 *    (linhas em y = 70, 90, 110, 130, 150; meio espaço = 10 unidades)
 *  • Linhas suplementares: todas as linhas entre a pauta e a nota, inclusive
 *    a da própria nota quando ela está numa linha.
 *  • Haste: nota abaixo da 3ª linha → haste para cima, à direita da cabeça;
 *    na 3ª linha ou acima → para baixo, à esquerda. Comprimento 3,5 espaços,
 *    esticada até a linha do meio quando a nota está muito longe dela.
 *  • Acidentes à esquerda da cabeça; armadura de clave (Sol maior: F♯ na 5ª
 *    linha; Fá maior: B♭ na 2ª linha da clave de Fá) dispensa o acidente.
 *  • Clave de Sol enrola na 2ª linha (G4); clave de Fá começa na 4ª linha (F3)
 *    com os dois pontos nos espaços acima e abaixo dela.
 *  • Claves, acidentes e cabeças usam os contornos da Bravura, a fonte de
 *    gravura de referência do padrão SMuFL (Steinberg, licença SIL OFL 1.1).
 *
 * Áudio: AudioContext único criado no primeiro gesto (latencyHint
 * 'interactive'), master → compressor/limiter, envio de reverb por
 * convolução, envelopes sem clique (ataque em rampa, release por
 * setTargetAtTime), polifonia limitada com roubo da voz mais antiga,
 * violão por Karplus–Strong. Eventos sonoros agendados no relógio do áudio.
 *
 * Progressão (inspirada nos melhores apps de leitura): o repertório de notas
 * cresce com o nível — primeiro só notas dentro da pauta, depois linhas
 * suplementares.
 */

// --- 1. TEORIA MUSICAL ---------------------------------------------------
const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const LETTER_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const LATIN = { C: 'Dó', D: 'Ré', E: 'Mi', F: 'Fá', G: 'Sol', A: 'Lá', B: 'Si' };

function parsePitch(pitch) {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(pitch);
  if (!m) return null;
  const letter = m[1];
  const acc = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  const octave = Number(m[3]);
  return {
    letter,
    acc,
    octave,
    diatonic: octave * 7 + LETTERS.indexOf(letter),
    midi: (octave + 1) * 12 + LETTER_PC[letter] + acc
  };
}

const midiToFreq = (m) => 440 * Math.pow(2, (m - 69) / 12);
const pitchFreq = (p) => { const x = parsePitch(p); return x ? midiToFreq(x.midi) : 440; };

const STAFF = { top: 70, bottom: 150, middle: 110, half: 10 };
const CLEF_REF = { treble: 30, bass: 18 }; // d da 1ª linha (E4 / G2)

function staffY(pitch, clef) {
  const p = parsePitch(pitch);
  if (!p) return STAFF.middle;
  return STAFF.bottom - (p.diatonic - CLEF_REF[clef]) * STAFF.half;
}

function ledgerLines(y) {
  const lines = [];
  for (let ly = STAFF.top - 20; ly >= y; ly -= 20) lines.push(ly);
  for (let ly = STAFF.bottom + 20; ly <= y; ly += 20) lines.push(ly);
  return lines;
}

function positionName(pitch, clef) {
  const y = staffY(pitch, clef);
  const step = (STAFF.bottom - y) / STAFF.half; // 0 = 1ª linha
  if (step >= 0 && step <= 8) {
    return step % 2 === 0 ? `${step / 2 + 1}ª linha` : `${(step + 1) / 2}º espaço`;
  }
  const n = ledgerLines(y).length;
  const where = y < STAFF.top ? 'acima' : 'abaixo';
  if (n === 0) return `logo ${where} da pauta`;
  const onLine = (y - STAFF.top) % 20 === 0;
  return onLine ? `${n}ª linha suplementar ${where}` : `${where} da ${n}ª linha suplementar`;
}

// Repertório da leitura por nível: dentro da pauta → linhas suplementares.
const READING_POOL = {
  treble: [
    ['E4', 'F4', 'G4', 'A4', 'B4', 'C5', 'D5', 'E5', 'F5'],
    ['D4', 'G5', 'C4', 'A5'],
    ['B3', 'B5', 'A3', 'C6']
  ],
  bass: [
    ['G2', 'A2', 'B2', 'C3', 'D3', 'E3', 'F3', 'G3', 'A3'],
    ['F2', 'B3', 'E2', 'C4'],
    ['D2', 'D4', 'C2', 'E4']
  ]
};

function poolFor(clef, level) {
  const tiers = READING_POOL[clef];
  const unlocked = level >= 5 ? 3 : level >= 3 ? 2 : 1;
  return tiers.slice(0, unlocked).flat();
}

const SCALES = {
  'C-major': {
    name: 'Dó maior',
    notes: ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5'],
    clef: 'treble',
    keySig: [],
    theory: '<strong>Dó maior:</strong> Tom–Tom–Semitom–Tom–Tom–Tom–Semitom. Só teclas brancas: a porta de entrada da leitura.'
  },
  'G-major': {
    name: 'Sol maior',
    notes: ['G4', 'A4', 'B4', 'C5', 'D5', 'E5', 'F#5', 'G5'],
    clef: 'treble',
    keySig: ['F#5'],
    theory: '<strong>Sol maior:</strong> mesma fórmula de Dó maior a partir de Sol — por isso o Fá vira Fá♯. Ele já aparece na armadura, logo após a clave.'
  },
  'F-major': {
    name: 'Fá maior',
    notes: ['F2', 'G2', 'A2', 'Bb2', 'C3', 'D3', 'E3', 'F3'],
    clef: 'bass',
    keySig: ['Bb2'],
    theory: '<strong>Fá maior (clave de Fá):</strong> o Si precisa baixar meio tom (Si♭) para manter Tom–Tom–Semitom. O ♭ da armadura fica na 2ª linha.'
  },
  'A-minor': {
    name: 'Lá menor natural',
    notes: ['A4', 'B4', 'C5', 'D5', 'E5', 'F5', 'G5', 'A5'],
    clef: 'treble',
    keySig: [],
    theory: '<strong>Lá menor natural:</strong> relativa de Dó maior — as mesmas notas, começando em Lá: Tom–Semitom–Tom–Tom–Semitom–Tom–Tom.'
  },
  'C-penta': {
    name: 'Dó pentatônica maior',
    notes: ['C4', 'D4', 'E4', 'G4', 'A4', 'C5'],
    clef: 'treble',
    keySig: [],
    theory: '<strong>Pentatônica:</strong> tira a 4ª e a 7ª da escala maior (os semitons). Sobram 5 notas que combinam em qualquer improviso.'
  },
  'C-blues': {
    name: 'Dó blues',
    notes: ['C4', 'Eb4', 'F4', 'Gb4', 'G4', 'Bb4', 'C5'],
    clef: 'treble',
    keySig: [],
    theory: '<strong>Blues:</strong> pentatônica menor (Dó, Mi♭, Fá, Sol, Si♭) + a <em>blue note</em> Sol♭ entre Fá e Sol.'
  }
};

const BADGES_DEFINITIONS = {
  first_step: { id: 'first_step', icon: '🎵', title: 'Primeira nota', desc: 'Acertou sua primeira nota.' },
  combo_master: { id: 'combo_master', icon: '🔥', title: 'Mestre do combo', desc: '10 acertos seguidos.' },
  scale_explorer: { id: 'scale_explorer', icon: '🎹', title: 'Explorador de escalas', desc: 'Ouviu as 6 escalas.' },
  ear_golden: { id: 'ear_golden', icon: '👂', title: 'Ouvido de ouro', desc: '5 acertos seguidos no treino de ouvido.' },
  speed_demon: { id: 'speed_demon', icon: '⚡', title: 'Virtuoso dos 60s', desc: 'Mais de 150 pontos no desafio de 60 segundos.' },
  maestro_supremo: { id: 'maestro_supremo', icon: '👑', title: 'Maestro supremo', desc: 'Chegou ao nível 5.' }
};

// --- 2. MOTOR SONORO ------------------------------------------------------
class WebAudioSynth {
  constructor() {
    this.ctx = null;
    this.instrument = 'piano';
    this.voices = [];
    this.maxVoices = window.matchMedia('(pointer: coarse)').matches ? 16 : 28;
    this.waves = new Map();
    this.ksCache = new Map();
    this.unsupported = false;
    this.everRan = false;
    this.onState = () => {};
  }

  ensure() {
    if (this.ctx || this.unsupported) return this.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { this.unsupported = true; this.onState(); return null; }
    try { this.ctx = new AC({ latencyHint: 'interactive' }); } catch (e) {
      try { this.ctx = new AC(); } catch (e2) { this.unsupported = true; this.onState(); return null; }
    }
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* opcional */ }
    const ctx = this.ctx;

    this.bus = ctx.createGain();
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    const dry = ctx.createGain();
    dry.gain.value = 0.9;
    const send = ctx.createGain();
    send.gain.value = 0.22;
    const conv = ctx.createConvolver();
    try { conv.buffer = this.impulse(1.8); } catch (e) { /* sem reverb */ }
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12;
    comp.knee.value = 8;
    comp.ratio.value = 6;
    comp.attack.value = 0.003;
    comp.release.value = 0.2;

    this.bus.connect(dry);
    dry.connect(this.master);
    this.bus.connect(send);
    send.connect(conv);
    conv.connect(this.master);
    this.master.connect(comp);
    comp.connect(ctx.destination);

    ctx.onstatechange = () => {
      if (ctx.state === 'running') this.everRan = true;
      this.onState();
    };
    return ctx;
  }

  impulse(seconds) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        lp += ((Math.random() * 2 - 1) - lp) * (0.85 - t * 0.6);
        d[i] = lp * Math.pow(1 - t, 2.6);
      }
    }
    return buf;
  }

  unlock() {
    const ctx = this.ensure();
    if (!ctx) return;
    if (ctx.state !== 'running') {
      try {
        const s = ctx.createBufferSource();
        s.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
        s.connect(ctx.destination);
        s.start(0);
      } catch (e) { /* noop */ }
      const p = ctx.resume();
      if (p && p.then) p.then(() => this.onState(), () => this.onState());
    }
  }

  state() {
    if (this.unsupported) return 'unsupported';
    if (!this.ctx) return 'idle';
    if (this.ctx.state === 'running') return 'running';
    return this.everRan ? 'paused' : 'idle';
  }

  now() { return this.ctx ? this.ctx.currentTime : 0; }

  setInstrument(type) { this.instrument = type; }

  pianoWave(midi) {
    const bucket = Math.floor(midi / 6);
    let w = this.waves.get(bucket);
    if (w) return w;
    const fTop = midiToFreq(bucket * 6 + 5);
    const count = Math.max(2, Math.min(28, Math.floor(Math.min(this.ctx.sampleRate * 0.45, 13000) / fTop)));
    const real = new Float32Array(count + 1);
    const imag = new Float32Array(count + 1);
    const p = Math.min(1.6, Math.max(1.05, 1.05 + Math.log2(fTop / 65.4) * 0.14));
    for (let n = 1; n <= count; n++) imag[n] = Math.abs(Math.sin(n * Math.PI / 8.3)) / Math.pow(n, p);
    w = this.ctx.createPeriodicWave(real, imag);
    this.waves.set(bucket, w);
    return w;
  }

  // Karplus–Strong: ruído num delay de N = fs/f amostras, realimentado pela
  // média de duas amostras (passa-baixas) × fator de perda ρ. Gera a corda
  // dedilhada com brilho que morre naturalmente.
  pluckBuffer(midi) {
    const cached = this.ksCache.get(midi);
    if (cached) return cached;
    const sr = this.ctx.sampleRate;
    const f = midiToFreq(midi);
    const len = Math.floor(sr * 1.8);
    const buf = this.ctx.createBuffer(1, len, sr);
    const out = buf.getChannelData(0);
    const N = Math.max(2, Math.round(sr / f));
    const line = new Float32Array(N);
    let prev = 0;
    for (let i = 0; i < N; i++) {
      // Ruído levemente filtrado = palheta mais macia
      prev = prev * 0.5 + (Math.random() * 2 - 1) * 0.5;
      line[i] = prev;
    }
    const rho = 0.996 - Math.min(0.01, f / 120000);
    let idx = 0;
    for (let i = 0; i < len; i++) {
      const a = line[idx];
      const b = line[(idx + 1) % N];
      const v = rho * 0.5 * (a + b);
      line[idx] = v;
      out[i] = a;
      idx = (idx + 1) % N;
    }
    this.ksCache.set(midi, buf);
    if (this.ksCache.size > 40) this.ksCache.delete(this.ksCache.keys().next().value);
    return buf;
  }

  trackVoice(v) {
    this.voices.push(v);
    while (this.voices.length > this.maxVoices) {
      const old = this.voices.shift();
      this.fadeOut(old, 0.01);
    }
  }

  fadeOut(v, tau) {
    if (!v || v.done) return;
    v.done = true;
    const t = this.ctx.currentTime;
    try {
      // Notas futuras ainda não soaram. Cancelar a fonte antes do início,
      // sem atacar por alguns milissegundos durante o fade das outras vozes.
      if (v.start >= t) {
        v.gain.gain.cancelScheduledValues(t);
        v.gain.gain.setValueAtTime(0, t);
        // Uma fonte parada antes do início pode ficar sem evento ended.
        v.disconnect();
        v.sources.forEach(s => s.stop(t));
        return;
      }
      v.gain.gain.cancelScheduledValues(t);
      v.gain.gain.setValueAtTime(Math.max(0, v.gain.gain.value), t);
      v.gain.gain.setTargetAtTime(0, t, tau);
      v.sources.forEach((s) => s.stop(t + tau * 8));
    } catch (e) { /* já terminou */ }
  }

  /**
   * Toca uma altura. opts: { dur (s), when (s, relógio do áudio), vel (0–1),
   * instrument }. Nunca lança: se o áudio não estiver pronto, só não soa.
   */
  playNote(pitch, opts = {}) {
    if (opts.signal?.aborted) return;
    const ctx = this.ensure();
    if (!ctx) return;
    if (ctx.state !== 'running') {
      // Primeiro toque no iOS: o contexto ainda está acordando. Reagenda a
      // nota (mantendo o deslocamento relativo) assim que ele rodar.
      if (opts._retry) return;
      const rel = Math.max(0, (opts.when || ctx.currentTime) - ctx.currentTime);
      const p0 = ctx.resume();
      if (p0 && p0.then) {
        p0.then(() => {
          if (ctx.state === 'running') this.playNote(pitch, { ...opts, when: ctx.currentTime + rel, _retry: true });
        }, () => {});
      }
      return;
    }
    return this.scheduleNote(pitch, opts);
  }

  scheduleNote(pitch, opts) {
    const ctx = this.ctx;
    const p = parsePitch(pitch);
    if (!p) return;
    const inst = opts.instrument || this.instrument;
    const dur = opts.dur || 0.9;
    const vel = Math.max(0.05, Math.min(1, opts.vel == null ? 0.75 : opts.vel));
    const t = Math.max(ctx.currentTime, opts.when || ctx.currentTime);
    const f = midiToFreq(p.midi);
    const gain = ctx.createGain();
    const sources = [];
    const v = { gain, sources, done: false, signal: opts.signal, start: t };
    let tail = 0.6;

    gain.gain.setValueAtTime(0, t);

    if (inst === 'guitar') {
      const src = ctx.createBufferSource();
      src.buffer = this.pluckBuffer(p.midi);
      const body = ctx.createBiquadFilter();
      body.type = 'peaking';
      body.frequency.value = 220;
      body.Q.value = 1.2;
      body.gain.value = 4;
      src.connect(body);
      body.connect(gain);
      const peak = 0.55 * vel;
      gain.gain.linearRampToValueAtTime(peak, t + 0.002);
      gain.gain.setTargetAtTime(0, t + dur, 0.12);
      src.start(t);
      src.stop(t + Math.min(1.8, dur + 1));
      sources.push(src);
      tail = 1;
    } else if (inst === 'celesta') {
      // Barra metálica: parciais inarmônicos 1 / 2,76 / 5,4 decaindo rápido.
      [[1, 1, 0.9], [2.76, 0.35, 0.35], [5.4, 0.12, 0.18]].forEach(([mult, amp, tau]) => {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = f * mult;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(amp, t + 0.002);
        g.gain.setTargetAtTime(0, t + 0.002, tau);
        o.connect(g);
        g.connect(gain);
        o.start(t);
        o.stop(t + dur + 1.4);
        sources.push(o);
      });
      gain.gain.linearRampToValueAtTime(0.28 * vel, t + 0.002);
      gain.gain.setTargetAtTime(0, t + dur + 0.4, 0.25);
      tail = 1.4;
    } else if (inst === 'synth') {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = 2;
      filter.frequency.setValueAtTime(f * 2, t);
      filter.frequency.linearRampToValueAtTime(Math.min(9000, f * 10), t + 0.03);
      filter.frequency.setTargetAtTime(f * 3, t + 0.03, 0.25);
      ['sawtooth', 'square'].forEach((type, i) => {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.value = f;
        o.detune.value = i ? 7 : -7;
        const g = ctx.createGain();
        g.gain.value = i ? 0.35 : 0.6;
        o.connect(g);
        g.connect(filter);
        o.start(t);
        o.stop(t + dur + 0.6);
        sources.push(o);
      });
      filter.connect(gain);
      const peak = 0.16 * vel;
      gain.gain.linearRampToValueAtTime(peak, t + 0.012);
      gain.gain.setTargetAtTime(peak * 0.65, t + 0.012, 0.15);
      gain.gain.setTargetAtTime(0, t + dur, 0.09);
    } else {
      // Piano: corpo harmônico do martelo + coro de 2 cordas + brilho que fecha.
      const wave = this.pianoWave(p.midi);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = 0.6;
      filter.frequency.setValueAtTime(Math.min(15000, f * (4 + 18 * vel)), t);
      filter.frequency.setTargetAtTime(Math.min(9000, f * (2.5 + 3 * vel)), t + 0.01, 0.35);
      [-0.7, 0.7].forEach((det) => {
        const o = ctx.createOscillator();
        o.setPeriodicWave(wave);
        o.frequency.value = f;
        o.detune.value = det;
        o.connect(filter);
        o.start(t);
        o.stop(t + dur + 1.2);
        sources.push(o);
      });
      filter.connect(gain);
      const peak = 0.36 * (0.15 + 0.85 * vel * vel);
      const tau1 = Math.min(0.6, Math.max(0.08, 0.3 * Math.sqrt(261.6 / f)));
      gain.gain.linearRampToValueAtTime(peak, t + 0.003);
      gain.gain.setTargetAtTime(peak * 0.3, t + 0.003, tau1);
      gain.gain.setTargetAtTime(0, t + dur, 0.12);
      tail = 1.2;
    }

    let out = gain;
    if (ctx.createStereoPanner) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = Math.max(-0.5, Math.min(0.5, (p.midi - 60) / 40));
      gain.connect(pan);
      out = pan;
    }
    out.connect(this.bus);
    v.disconnect = () => {
      sources[0].onended = null;
      v.done = true;
      const i = this.voices.indexOf(v);
      if (i !== -1) this.voices.splice(i, 1);
      try { out.disconnect(); } catch (e) { /* noop */ }
    };
    sources[0].onended = v.disconnect;
    this.trackVoice(v);
    return t + dur + tail;
  }

  // Efeitos curtos e musicais (nada de serra estridente no erro).
  playSFX(type) {
    const ctx = this.ensure();
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.02;
    if (type === 'correct' || type === 'coin') {
      this.playNote('E6', { when: t + 0.05, dur: 0.15, vel: 0.3, instrument: 'celesta' });
      this.playNote('B6', { when: t + 0.13, dur: 0.25, vel: 0.25, instrument: 'celesta' });
    } else if (type === 'error') {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const lp = ctx.createBiquadFilter();
      o.type = 'triangle';
      o.frequency.setValueAtTime(180, t);
      o.frequency.exponentialRampToValueAtTime(110, t + 0.22);
      lp.type = 'lowpass';
      lp.frequency.value = 900;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.18, t + 0.01);
      g.gain.setTargetAtTime(0, t + 0.04, 0.07);
      o.connect(lp);
      lp.connect(g);
      g.connect(this.bus);
      o.start(t);
      o.stop(t + 0.5);
    } else if (type === 'levelup' || type === 'badge') {
      ['C5', 'E5', 'G5', 'C6', 'E6', 'G6'].forEach((n, i) => {
        this.playNote(n, { when: t + i * 0.075, dur: 0.4, vel: 0.45, instrument: 'celesta' });
      });
    }
  }

  suspend() {
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().then(() => this.onState(), () => {});
  }
}

// --- 3. ESTADO E GAMIFICAÇÃO (LOCALSTORAGE) -------------------------------
class MaestroGameManager {
  constructor() {
    this.storageKey = 'maestro_quest_data';
    this.defaultState = {
      xp: 0,
      level: 1,
      coins: 0,
      combo: 0,
      maxCombo: 0,
      streakDays: 1,
      totalCorrect: 0,
      totalAttempts: 0,
      maxArcadeScore: 0,
      scalesExplored: [],
      earCorrectStreak: 0,
      unlockedBadges: [],
      lastLoginDate: new Date().toDateString(),
      prefs: {}
    };
    this.state = this.loadState();
    this.checkStreak();
  }

  loadState() {
    try {
      const saved = localStorage.getItem(this.storageKey);
      if (saved) {
        const data = JSON.parse(saved);
        const merged = { ...this.defaultState, ...data };
        if (!Array.isArray(merged.scalesExplored)) merged.scalesExplored = [];
        if (!Array.isArray(merged.unlockedBadges)) merged.unlockedBadges = [];
        if (!merged.prefs || typeof merged.prefs !== 'object') merged.prefs = {};
        return merged;
      }
    } catch (e) { /* armazenamento indisponível ou corrompido */ }
    return { ...this.defaultState, scalesExplored: [], unlockedBadges: [], prefs: {} };
  }

  saveState() {
    try { localStorage.setItem(this.storageKey, JSON.stringify(this.state)); } catch (e) { /* modo privado */ }
    this.updateDashboardUI();
  }

  checkStreak() {
    const today = new Date().toDateString();
    if (this.state.lastLoginDate === today) return;
    const last = new Date(this.state.lastLoginDate);
    const diffDays = Math.round((new Date(today) - new Date(last.toDateString())) / 86400000);
    if (diffDays === 1) {
      this.state.streakDays += 1;
      setTimeout(() => this.showToast('🔥 Sequência!', `${this.state.streakDays} dias seguidos lendo partitura.`), 600);
    } else if (diffDays > 1) {
      this.state.streakDays = 1;
    }
    this.state.lastLoginDate = today;
    this.saveState();
  }

  multiplier() {
    const c = this.state.combo;
    return c >= 10 ? 3 : c >= 5 ? 2 : c >= 3 ? 1.5 : 1;
  }

  addXP(amount, x, y) {
    const mult = this.multiplier();
    const gained = Math.round(amount * mult);
    this.state.xp += gained;
    this.state.coins += Math.round(5 * mult);

    if (x !== undefined && y !== undefined && !reduceMotion.matches) {
      const floatEl = document.createElement('div');
      floatEl.className = 'floating-xp';
      floatEl.textContent = `+${gained} XP${mult > 1 ? ` ×${mult}` : ''}`;
      floatEl.style.left = `${Math.min(window.innerWidth - 110, Math.max(12, x - 40))}px`;
      floatEl.style.top = `${Math.max(12, y - 30)}px`;
      document.body.appendChild(floatEl);
      setTimeout(() => floatEl.remove(), 1100);
    }

    // XP acumulado; cada nível pede 100·n XP a partir do anterior.
    while (this.state.xp >= this.levelTarget(this.state.level)) {
      this.state.level += 1;
      synth.playSFX('levelup');
      this.showToast('🎉 Subiu de nível!', `Maestro nível ${this.state.level}${this.state.level === 3 || this.state.level === 5 ? ' — novas notas com linhas suplementares liberadas!' : ''}`);
      if (this.state.level >= 5) this.unlockBadge('maestro_supremo');
    }
    this.saveState();
  }

  levelTarget(level) { return 50 * level * (level + 1); } // 100, 300, 600, 1000…

  registerHit(isCorrect, isEarMode = false) {
    this.state.totalAttempts += 1;
    if (isCorrect) {
      this.state.totalCorrect += 1;
      this.state.combo += 1;
      if (this.state.combo > this.state.maxCombo) this.state.maxCombo = this.state.combo;
      if (isEarMode) {
        this.state.earCorrectStreak += 1;
        if (this.state.earCorrectStreak >= 5) this.unlockBadge('ear_golden');
      }
      this.unlockBadge('first_step');
      if (this.state.combo >= 10) this.unlockBadge('combo_master');
    } else {
      this.state.combo = 0;
      if (isEarMode) this.state.earCorrectStreak = 0;
    }
    this.saveState();
  }

  registerScaleExplored(scaleId) {
    if (this.state.scalesExplored.includes(scaleId)) return;
    this.state.scalesExplored.push(scaleId);
    this.saveState();
    if (this.state.scalesExplored.length >= Object.keys(SCALES).length) this.unlockBadge('scale_explorer');
  }

  unlockBadge(badgeId) {
    if (this.state.unlockedBadges.includes(badgeId)) return;
    this.state.unlockedBadges.push(badgeId);
    const b = BADGES_DEFINITIONS[badgeId];
    synth.playSFX('badge');
    this.showToast(`🏆 ${b.title}`, b.desc);
    this.saveState();
  }

  showToast(title, desc) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = 'toast-msg';
    const strong = document.createElement('strong');
    strong.textContent = title;
    const small = document.createElement('span');
    small.textContent = desc;
    toast.append(strong, small);
    container.appendChild(toast);
    while (container.children.length > 3) container.firstElementChild.remove();
    setTimeout(() => {
      toast.classList.add('leaving');
      setTimeout(() => toast.remove(), 400);
    }, 4000);
  }

  updateDashboardUI() {
    const s = this.state;
    const titles = ['Aprendiz da Clave', 'Leitor de Linhas', 'Mestre das Oitavas', 'Virtuoso das Escalas', 'Maestro Supremo', 'Lenda da Partitura'];
    const rankName = titles[Math.min(s.level - 1, titles.length - 1)];
    const base = this.levelTarget(s.level - 1);
    const target = this.levelTarget(s.level);
    const pct = Math.max(0, Math.min(100, ((s.xp - base) / (target - base)) * 100));
    setText('maestro-level-title', `Nível ${s.level}: ${rankName}`);
    setText('maestro-level-badge', String(s.level));
    setText('xp-text', `${s.xp} / ${target} XP`);
    setText('combo-count', `x${s.combo}`);
    setText('streak-days', String(s.streakDays));
    setText('coin-count', String(s.coins));
    setText('stat-days', String(s.streakDays));
    setText('stat-coins', String(s.coins));
    const bar = document.getElementById('xp-bar');
    if (bar) bar.style.width = `${pct}%`;
    const prog = document.getElementById('xp-progress');
    if (prog) prog.setAttribute('aria-valuenow', String(Math.round(pct)));
    document.getElementById('combo-box')?.classList.toggle('active', s.combo >= 3);

    setText('stat-total-correct', String(s.totalCorrect));
    setText('stat-max-combo', `x${s.maxCombo}`);
    setText('stat-max-arcade', String(s.maxArcadeScore));
    setText('arcade-highscore', String(s.maxArcadeScore));
    const acc = s.totalAttempts === 0 ? 100 : Math.round((s.totalCorrect / s.totalAttempts) * 100);
    setText('stat-accuracy', `${acc}%`);
  }

  resetProgress() {
    const btn = document.getElementById('btn-reset-data');
    if (btn && !btn.dataset.confirming) {
      btn.dataset.confirming = 'true';
      btn.textContent = 'Toque de novo para confirmar';
      this._resetConfirmTimer = setTimeout(() => {
        delete btn.dataset.confirming;
        btn.textContent = 'Zerar progresso';
      }, 3000);
      return;
    }
    if (btn) {
      clearTimeout(this._resetConfirmTimer);
      delete btn.dataset.confirming;
      btn.textContent = 'Zerar progresso';
    }
    const prefs = this.state.prefs;
    try { localStorage.removeItem(this.storageKey); } catch (e) { /* noop */ }
    this.state = this.loadState();
    this.state.prefs = prefs;
    this.saveState();
    renderBadgesModal();
    this.showToast('Progresso zerado', 'Um novo começo musical.');
  }
}

function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text;
}

// --- 4. RENDERIZAÇÃO DA PAUTA (SVG) ---------------------------------------
const SVG_NS = 'http://www.w3.org/2000/svg';
const INK = '#1c1b22';
const PAPER_LINE = '#2a2833';

// Contornos em unidades da pauta (1 espaço = 20). A origem de cada símbolo é a
// borda esquerda na altura da nota: Sol na clave de Sol, Fá na clave de Fá.
const GLYPHS = {
  treble: 'M30.1 -33.2C29.9 -34.2 30.1 -34.2 30.6 -34.7C31.8 -35.9 33.5 -37.6 35 -39.3C41.8 -46.6 45.8 -56.2 45.8 -65.2C45.8 -72.2 43.8 -79 40.6 -83.8C39.4 -85.6 37.3 -87.8 36.4 -87.8C35.3 -87.8 32.8 -85.8 31.2 -84C25.3 -77.4 23.4 -67.4 23.4 -59.1C23.4 -54.5 23.9 -49.3 24.5 -46C24.6 -45 24.7 -44.9 23.8 -44.1C18.6 -39.8 13.1 -35 9 -29.8C3.4 -23 0 -15.5 0 -7C0 7 9.5 20.2 29.1 20.2C31 20.2 33 20 34.6 19.7C35.5 19.5 35.7 19.4 35.8 20.4C36.8 25.8 38 32.7 38 36.5C38 48.3 30 49.8 25.3 49.8C21 49.8 18.9 48.5 18.9 47.4C18.9 46.9 19.6 46.6 21.4 46.1C23.9 45.4 26.8 43.2 26.8 38.6C26.8 34.2 24 30.4 19.1 30.4C13.8 30.4 10.6 34.6 10.6 39.6C10.6 44.8 13.7 52.6 25.8 52.6C31.1 52.6 41.5 50.2 41.5 36.6C41.5 32.1 40.1 24.5 39.2 19.5C39 18.6 39.1 18.6 40.2 18.2C48.3 15 53.7 8.2 53.7 -.9C53.7 -11.1 46.2 -20.2 34.4 -20.2C32.3 -20.2 32.3 -20.2 32.1 -21.6ZM37.6 -75.4C40.2 -75.4 42.4 -73.3 42.4 -68.9C42.4 -63.4 39.8 -58.2 33.5 -52C32.2 -50.7 30.3 -48.9 28.5 -47.3C27.9 -46.8 27.6 -46.9 27.4 -47.9C27.1 -50 27 -52.7 27 -55.3C27 -67.8 32.7 -75.4 37.6 -75.4ZM28.9 -21C29.1 -19.4 29.1 -19.5 27.7 -19C20.6 -16.6 16.1 -10.3 16.1 -3.5C16.1 3.7 19.8 8.8 25.3 10.6C25.9 10.9 26.9 11.1 27.4 11.1C28.1 11.1 28.4 10.7 28.4 10.2C28.4 9.7 27.8 9.4 27.2 9.2C23.8 7.8 21.4 4.3 21.4 .6C21.4 -3.9 24.6 -7.4 29.4 -8.7C30.7 -9 30.9 -9 31 -8.1L35 15.8C35.2 16.6 35.1 16.6 33.9 16.9C32.6 17.1 31 17.3 29.4 17.3C15.4 17.3 6.4 9.5 6.4 -1.6C6.4 -6.3 7.2 -12.6 13.8 -20.2C18.6 -25.5 22.3 -28.5 26.1 -31.5C26.9 -32.2 27 -32.1 27.2 -31.2ZM34.4 -8.2C34.2 -9.2 34.3 -9.4 35.3 -9.4C41.8 -8.8 47.1 -3.4 47.1 3.7C47.1 8.7 44.1 12.8 39.6 15C38.6 15.5 38.5 15.5 38.3 14.6Z',
  bass: 'M20.2 -21C6.2 -21 0 -10.8 0 -3.1C0 3.3 3.4 8.8 9.8 8.8C14.9 8.8 18.3 5.3 18.3 .3C18.3 -4.8 14.6 -8 10.6 -8C8.5 -8 7.7 -7.4 6.6 -7.4C5.6 -7.4 5.4 -8.1 5.4 -8.9C5.4 -12.1 10.2 -17.9 18.3 -17.9C26.8 -17.9 30.5 -9.6 30.5 3C30.5 11.2 28.7 20.8 23.8 28.5C19 35.9 10.7 42.7 .8 48.4C.1 48.8 -.4 49.2 -.4 49.8C-.4 50.3 -.1 50.8 .6 50.8C1 50.8 1.5 50.6 2 50.4C12.6 45.2 22.9 39.1 31.4 30C38.3 22.5 42.5 12.7 42.5 2.2C42.5 -11.7 34 -21 20.2 -21ZM50.3 -14.4C47.8 -14.4 45.9 -12.5 45.9 -10C45.9 -7.5 47.8 -5.6 50.3 -5.6C52.8 -5.6 54.7 -7.5 54.7 -10C54.7 -12.5 52.8 -14.4 50.3 -14.4ZM50.4 5.7C47.9 5.7 46.1 7.5 46.1 10C46.1 12.5 47.9 14.3 50.4 14.3C52.9 14.3 54.7 12.5 54.7 10C54.7 7.5 52.9 5.7 50.4 5.7Z',
  sharp: 'M19 -9.4C19.5 -9.7 19.9 -10.3 19.9 -10.8V-16.5C19.9 -16.9 19.7 -17.1 19.4 -17.1C19.2 -17.1 19.1 -17.1 19 -17C19 -17 17.4 -16.4 17 -16.3C16.4 -16.3 15.8 -16.7 15.8 -17.4V-27.1C15.8 -27.6 15.4 -28 14.7 -28C13.9 -28 13.4 -27.6 13.4 -27.1V-16.7C13.4 -15.9 13.1 -14.9 12.4 -14.4C11.4 -13.8 8.7 -12.7 7.4 -12.4C6.6 -12.4 6.4 -13.4 6.4 -14V-23.6C6.4 -24.1 5.8 -24.5 5.3 -24.5C4.5 -24.5 4 -24.1 4 -23.6V-12.8C4 -11.7 3.5 -10.9 3 -10.6C2.6 -10.4 1 -9.8 1 -9.8C.4 -9.6 0 -9 0 -8.5V-2.8C0 -2.3 .2 -2.1 .6 -2.1C.7 -2.1 .9 -2.2 1 -2.2C1 -2.2 2.2 -2.6 2.7 -3C2.8 -3 2.9 -3 3 -3C3.5 -3 4 -2.2 4 -1.6V6.3C4 7.2 3.6 7.9 3.1 8.2C2.6 8.3 1 9 1 9C.4 9.2 0 9.8 0 10.3V16C0 16.5 .2 16.7 .6 16.7C.7 16.7 .9 16.6 1 16.6C1 16.6 2.1 16.2 2.8 15.9C2.9 15.8 3 15.8 3 15.8C3.6 15.8 4 16.7 4 17.1V27C4 27.4 4.5 27.8 5 27.8C5.8 27.8 6.4 27.4 6.4 27V15.8C6.4 14.8 6.8 14.2 7.2 14.1L12.1 12.1C12.2 12.1 12.3 12 12.4 12C13 12 13.4 13 13.4 13.4V23.4C13.4 23.9 13.9 24.3 14.5 24.3C15.4 24.3 15.8 23.9 15.8 23.4V12.1C15.8 11.4 16.2 10.5 16.7 10.2C17.3 10 19 9.4 19 9.4C19.5 9.1 19.9 8.5 19.9 8V2.3C19.9 1.9 19.7 1.7 19.4 1.7C19.2 1.7 19.1 1.7 19 1.8L16.9 2.6C16.4 2.6 15.8 2.1 15.8 1.1V-6.3C15.8 -6.9 16.2 -8.4 16.9 -8.6ZM13.4 3.6C13 5.2 9.2 6.8 7.4 6.8C6.9 6.8 6.5 6.6 6.4 6.4C6.2 6.1 6.2 4.3 6.2 2.4C6.2 -.1 6.2 -2.9 6.4 -3.5C6.6 -4.9 10.2 -6.6 12.2 -6.6C12.8 -6.6 13.3 -6.4 13.4 -6.1C13.6 -5.7 13.8 -3.7 13.8 -1.5C13.8 .6 13.6 2.9 13.4 3.6Z',
  flat: 'M1 13.6C1.2 13.9 1.4 14 1.7 14C1.9 14 2.2 13.8 2.2 13.8C4.6 12.5 6.5 10.3 8.5 9C15.6 4 18.1 -.9 18.1 -4.6C18.1 -9.1 14.6 -12 10.9 -12.2C10.3 -12.2 9.8 -12.2 9.2 -12C8.3 -11.8 7.4 -11.4 6.5 -10.9C6 -10.5 5.1 -9.8 4.7 -9.8C4.6 -9.8 4.5 -9.8 4.3 -9.8C3.8 -10.1 3.4 -10.6 3.4 -11.2C3.5 -13 4 -32.2 4 -33.8C4 -34.6 3.3 -35.1 2.5 -35.1C1.4 -35.1 .1 -34.3 0 -32.9C0 -32.9 .3 12.8 1 13.6ZM3.8 6.5C3.8 6.5 3.5 1.7 3.5 -1.5C3.5 -2.8 3.6 -3.8 3.7 -4.1C4 -5 6.1 -6.8 7.2 -7.4C7.9 -7.8 8.6 -8 9.3 -8C10.1 -8 10.8 -7.7 11.3 -7.1C12.1 -6.2 12.6 -4.9 12.6 -3.4C12.6 -1.9 12.2 -.2 11.2 1.4C10.2 3.4 7.8 5.9 5.4 7.4C5.1 7.6 4.9 7.7 4.6 7.7C3.9 7.7 3.8 6.9 3.8 6.5Z',
  head: 'M7.8 10C14.9 10 23.6 3.4 23.6 -3.4C23.6 -7.4 20.4 -10 15.8 -10C7 -10 0 -3.5 0 3.4C0 7.5 3.4 10 7.8 10Z'
};
const HEAD_HALF = 11.8;
const ACC_WIDTH = { sharp: 19.9, flat: 18.1 };
const CLEF_X = 25;

function svgEl(tag, attrs, parent) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const k in attrs) el.setAttribute(k, String(attrs[k]));
  if (parent) parent.appendChild(el);
  return el;
}

class StaffSVGRenderer {
  constructor(svgId) {
    this.svg = document.getElementById(svgId);
    this.clef = 'treble';
    this.guideMode = false;
    this.width = 700;
    this.keySig = [];
  }

  // O viewBox acompanha a proporção do papel: a pauta sempre ocupa a folha toda.
  // Oito notas de uma escala pedem mais largura do que uma nota sozinha.
  fitWidth() {
    const { clientWidth: w, clientHeight: h } = this.svg;
    const min = currentMode === 'scales' ? 460 : 380;
    this.width = w && h ? Math.max(min, Math.round(240 * w / h)) : 700;
    this.svg.setAttribute('viewBox', `0 0 ${this.width} 240`);
  }

  // Refaz a última cena quando o papel muda de tamanho.
  redraw() {
    const scene = this.scene;
    this.renderStaff(this.clef, this.keySig);
    if (scene) scene();
  }

  clear() {
    if (this.svg) this.svg.textContent = '';
  }

  get accent() { return this.clef === 'bass' ? '#7c3aed' : '#0e7490'; }

  renderStaff(clefType = 'treble', keySig = []) {
    this.clear();
    this.fitWidth();
    this.scene = null;
    this.clef = clefType;
    this.keySig = keySig;
    const W = this.width;

    const card = document.getElementById('staff-card-wrapper');
    if (card) {
      card.classList.toggle('mode-bass-clef', clefType === 'bass');
      card.classList.toggle('mode-treble-clef', clefType !== 'bass');
    }
    const indicator = document.getElementById('clef-active-indicator');
    if (indicator) indicator.textContent = clefType === 'bass' ? 'Clave de Fá' : 'Clave de Sol';

    const g = svgEl('g', { class: 'staff-lines' }, this.svg);
    for (let i = 0; i < 5; i++) {
      const y = STAFF.top + i * 20;
      svgEl('line', { x1: 16, y1: y, x2: W - 16, y2: y, stroke: PAPER_LINE, 'stroke-width': 1.8 }, g);
    }
    svgEl('line', { x1: 16, y1: STAFF.top, x2: 16, y2: STAFF.bottom, stroke: PAPER_LINE, 'stroke-width': 2 }, g);
    // Barra final dupla (fina + grossa)
    svgEl('line', { x1: W - 24, y1: STAFF.top, x2: W - 24, y2: STAFF.bottom, stroke: PAPER_LINE, 'stroke-width': 1.6 }, g);
    svgEl('line', { x1: W - 18, y1: STAFF.top, x2: W - 18, y2: STAFF.bottom, stroke: PAPER_LINE, 'stroke-width': 5 }, g);

    this.drawGlyph(clefType, CLEF_X, clefType === 'bass' ? 90 : 130, INK, this.svg, 'clef-mark');

    // Armadura de clave
    keySig.forEach((pitch, i) => {
      this.drawGlyph(pitch.includes('#') ? 'sharp' : 'flat', 93 + i * 22, staffY(pitch, clefType), INK);
    });
  }

  drawGlyph(name, x, y, color, parent = this.svg, className = 'glyph') {
    return svgEl('path', { d: GLYPHS[name], class: className, transform: `translate(${x} ${y})`, fill: color }, parent);
  }

  /** Desenha uma nota completa (linhas suplementares, acidente, cabeça, haste). */
  drawNote(pitch, x, opts = {}) {
    const p = parsePitch(pitch);
    if (!p) return null;
    const color = opts.color || INK;
    const y = staffY(pitch, this.clef);
    const g = svgEl('g', { class: `staff-note ${opts.className || ''}`.trim() }, this.svg);
    if (opts.id) g.setAttribute('id', opts.id);

    ledgerLines(y).forEach((ly) => {
      svgEl('line', { x1: x - 19, y1: ly, x2: x + 19, y2: ly, stroke: PAPER_LINE, 'stroke-width': 2.4 }, g);
    });

    const inKey = this.keySig.some((k) => k[0] === p.letter && parsePitch(k).acc === p.acc);
    if (p.acc && !inKey) {
      const name = p.acc > 0 ? 'sharp' : 'flat';
      this.drawGlyph(name, x - HEAD_HALF - 5 - ACC_WIDTH[name], y, color, g);
    }

    this.drawGlyph('head', x - HEAD_HALF, y, color, g);

    // Haste: 3,5 espaços (70u), alongada até a linha do meio se preciso.
    const up = y > STAFF.middle;
    const len = Math.max(70, Math.abs(y - STAFF.middle));
    const sx = up ? x + HEAD_HALF - 1.2 : x - HEAD_HALF + 1.2;
    svgEl('line', { x1: sx, y1: up ? y - 3.4 : y + 3.4, x2: sx, y2: up ? y - len : y + len, stroke: color, 'stroke-width': 2.4 }, g);

    if (opts.label) {
      svgEl('text', { x, y: 230, 'text-anchor': 'middle', class: 'note-guide', fill: opts.labelColor || '#4b4a57' }, g).textContent = opts.label;
    }
    return g;
  }

  noteLabel(pitch) {
    const p = parsePitch(pitch);
    if (!p) return pitch;
    const accTxt = p.acc > 0 ? '♯' : p.acc < 0 ? '♭' : '';
    return useLatinNotation ? `${LATIN[p.letter]}${accTxt}` : `${p.letter}${accTxt}`;
  }

  drawNotes(pitches, highlightIndex = 0) {
    this.scene = () => this.drawNotes(pitches, highlightIndex);
    const n = pitches.length;
    const startX = this.keySig.length ? 140 : 128;
    const endX = this.width - 50;
    const span = endX - startX;
    const step = n > 1 ? Math.min(96, span / (n - 1)) : 0;
    const offset = n === 1 ? (startX + endX) / 2 - startX : (span - step * (n - 1)) / 2;
    pitches.forEach((pitch, idx) => {
      const isTarget = idx === highlightIndex;
      const x = startX + offset + idx * step;
      if (isTarget) {
        const band = Math.min(48, (step || 64) - 4);
        const marker = svgEl('rect', {
          x: x - band / 2, y: 19, width: band, height: 217, rx: 8,
          fill: this.accent, opacity: 0.105
        }, this.svg);
        this.svg.prepend(marker);
        svgEl('path', { d: 'M' + x + ' 32l-5 -6h10Z', fill: this.accent }, this.svg);
      }
      const showLabel = this.guideMode || n > 1;
      this.drawNote(pitch, x, {
        id: `svg-note-${idx}`,
        color: isTarget ? this.accent : practice && idx < practice.index ? '#047857' : INK,
        className: isTarget ? 'note-glow' : '',
        label: showLabel ? this.noteLabel(pitch) : '',
        labelColor: isTarget ? this.accent : '#5b5a66'
      });
    });
  }

  drawMystery() {
    this.scene = () => this.drawMystery();
    const x = this.width / 2;
    const t = svgEl('text', { x, y: 128, 'text-anchor': 'middle', class: 'mystery-mark', fill: this.accent }, this.svg);
    t.textContent = '?';
  }

  // Comparador educativo: a nota certa (verde) ao lado da tocada (vermelho).
  drawErrorComparison(targetPitch, playedPitch) {
    this.renderStaff(this.clef, this.keySig);
    this.scene = () => this.drawErrorComparison(targetPitch, playedPitch);
    // Tecla tocada muito longe (ex.: C2 na clave de Sol): mostra na oitava
    // mais próxima do alvo para caber na pauta.
    if (playedPitch) {
      const pp = parsePitch(playedPitch);
      const tp = parsePitch(targetPitch);
      let oct = pp.octave;
      while (Math.abs((oct * 7 + LETTERS.indexOf(pp.letter)) - tp.diatonic) > 4 && oct !== tp.octave) oct += oct < tp.octave ? 1 : -1;
      playedPitch = `${pp.letter}${pp.acc > 0 ? '#' : pp.acc < 0 ? 'b' : ''}${oct}`;
    }
    const x1 = this.width * 0.4;
    const x2 = this.width * 0.64;
    this.drawNote(targetPitch, x1, { color: '#047857', label: `${this.noteLabel(targetPitch)} ✓`, labelColor: '#047857' });
    if (playedPitch) {
      this.drawNote(playedPitch, x2, { color: '#be123c', label: `${this.noteLabel(playedPitch)} ✗`, labelColor: '#be123c', className: 'note-wrong' });
    }
  }

  animateSuccess() {
    document.getElementById('svg-note-0')?.classList.add('note-hit-anim');
  }

  animateError() {
    if (reduceMotion.matches) return;
    const wrapper = document.querySelector('.staff-display-card');
    if (!wrapper) return;
    wrapper.classList.remove('staff-shake');
    void wrapper.offsetWidth;
    wrapper.classList.add('staff-shake');
    setTimeout(() => wrapper.classList.remove('staff-shake'), 450);
  }
}

// --- 5. INSTÂNCIAS E ESTADO DE JOGO --------------------------------------
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const synth = new WebAudioSynth();
const gameManager = new MaestroGameManager();
const renderer = new StaffSVGRenderer('staff-canvas');

let currentMode = 'quiz';
let currentClefSetting = 'treble';
let questionClef = 'treble';
let currentTargetPitch = 'G4';
let useLatinNotation = gameManager.state.prefs.latin !== false;
let nextNoteTimer = null;
let questionHadError = false;
let answerLocked = false;

const arcade = { running: false, paused: false, endsAt: 0, remaining: 60000, score: 0, timer: null };
const scalePlayback = { timers: [], playing: false };

// --- 6. TECLADO VIRTUAL C2–C6 ----------------------------------------------
const KB_FIRST = 36;
const KB_LAST = 84;
const BLACK_PCS = new Set([1, 3, 6, 8, 10]);
const PC_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const midiToPitch = (m) => `${PC_NAMES[m % 12]}${Math.floor(m / 12) - 1}`;

function setupVirtualKeyboard() {
  const kb = document.getElementById('piano-keyboard');
  if (!kb) return;
  kb.textContent = '';
  let white = 0;
  for (let m = KB_FIRST; m <= KB_LAST; m++) {
    const pc = m % 12;
    const pitch = midiToPitch(m);
    const key = document.createElement('div');
    key.dataset.pitch = pitch;
    key.dataset.midi = String(m);
    if (BLACK_PCS.has(pc)) {
      key.className = 'black-key';
      key.style.setProperty('--i', String(white));
    } else {
      key.className = 'white-key';
      if (pc === 0) key.classList.add('is-c');
      if (m === 60) key.classList.add('is-middle-c');
      const label = document.createElement('span');
      label.className = 'wk-label';
      key.appendChild(label);
      white++;
    }
    kb.appendChild(key);
  }
  kb.style.setProperty('--whites', String(white));
  refreshKeyboardLabels();

  // Multitoque: cada ponteiro toca a tecla em que caiu.
  kb.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const key = e.target.closest('[data-pitch]');
    if (!key) return;
    e.preventDefault();
    handleNoteInput(key.dataset.pitch, e);
  });
  kb.addEventListener('contextmenu', (e) => e.preventDefault());
}

function refreshKeyboardLabels() {
  document.querySelectorAll('#piano-keyboard .white-key').forEach((key) => {
    const p = parsePitch(key.dataset.pitch);
    const label = key.querySelector('.wk-label');
    if (!label || !p) return;
    const name = useLatinNotation ? LATIN[p.letter] : p.letter;
    label.textContent = p.letter === 'C' ? `${name}${p.octave}` : name;
  });
}

function flashKey(pitch) {
  const p = parsePitch(pitch);
  if (!p) return;
  const key = document.querySelector(`#piano-keyboard [data-midi="${p.midi}"]`);
  if (!key) return;
  key.classList.remove('active-key');
  void key.offsetWidth;
  key.classList.add('active-key');
  setTimeout(() => key.classList.remove('active-key'), 380);
}

// Mantém a região da clave visível no teclado rolável do celular.
function scrollKeyboardTo(pitch) {
  const wrap = document.getElementById('piano-scroll');
  const p = parsePitch(pitch);
  if (!wrap || !p || wrap.scrollWidth <= wrap.clientWidth + 2) return;
  const key = document.querySelector(`#piano-keyboard [data-midi="${p.midi - (p.midi % 12)}"]`);
  if (!key) return;
  const target = key.offsetLeft - wrap.clientWidth / 2 + key.offsetWidth * 3.5;
  wrap.scrollTo({ left: Math.max(0, target), behavior: reduceMotion.matches ? 'auto' : 'smooth' });
}

function updateKeyboardZones() {
  const left = document.getElementById('zone-left');
  const right = document.getElementById('zone-right');
  if (!left || !right) return;
  const clef = currentMode === 'scales' ? renderer.clef : currentClefSetting;
  left.classList.toggle('active-zone', clef !== 'treble');
  right.classList.toggle('active-zone', clef !== 'bass');
}

function updateNotationButtons() {
  document.querySelectorAll('.trigger-pad').forEach((b) => {
    const note = b.dataset.note;
    const nameEl = b.querySelector('.note-name');
    const cifraEl = b.querySelector('.note-cifra');
    if (nameEl) nameEl.textContent = useLatinNotation ? LATIN[note] : note;
    if (cifraEl) cifraEl.textContent = useLatinNotation ? note : LATIN[note];
  });
  refreshKeyboardLabels();
  setText('notation-mode-display', useLatinNotation ? 'Dó Ré Mi' : 'C D E');
}

// --- 7. FLUXO DE PERGUNTAS ------------------------------------------------
function updateFeedback(msg, type = 'normal') {
  const banner = document.getElementById('feedback-display');
  const icon = document.getElementById('feedback-icon');
  const text = document.getElementById('feedback-text');
  if (!banner || !text) return;
  banner.classList.remove('success', 'error', 'feedback-pop');
  if (type === 'success' || type === 'error') {
    banner.classList.add(type);
    if (!reduceMotion.matches) {
      void banner.offsetWidth;
      banner.classList.add('feedback-pop');
    }
  }
  if (icon) icon.textContent = type === 'success' ? '✅' : type === 'error' ? '↺' : '💡';
  text.innerHTML = msg;
}

function nameOf(letter) {
  return useLatinNotation ? LATIN[letter] : letter;
}

function pickTarget() {
  let clef = currentClefSetting;
  if (clef === 'both') clef = Math.random() < 0.5 ? 'treble' : 'bass';
  const pool = poolFor(clef, gameManager.state.level);
  let next = currentTargetPitch;
  let guard = 0;
  while ((next === currentTargetPitch || !pool.includes(next)) && guard++ < 20) {
    next = pool[Math.floor(Math.random() * pool.length)];
  }
  questionClef = clef;
  currentTargetPitch = next;
}

function setTargetClefAndPitch() {
  clearTimeout(retrySound);
  clearTimeout(nextNoteTimer);
  nextNoteTimer = null;
  answerLocked = false;
  questionHadError = false;
  currentClefSetting = document.getElementById('clef-select')?.value || 'treble';
  pickTarget();
  updateKeyboardZones();
  renderer.renderStaff(questionClef);

  if (currentMode === 'ear') {
    renderer.drawMystery();
    playTargetSound(0.25);
  } else {
    renderer.drawNotes([currentTargetPitch], 0);
  }
  scrollKeyboardTo(currentTargetPitch);
}

function playTargetSound(delay = 0) {
  synth.unlock();
  const t = synth.now() + delay;
  synth.playNote(currentTargetPitch, { when: t, dur: 1.2, vel: 0.8 });
}

// Botão de letra (sem oitava) soa na oitava mais próxima do alvo.
function resolvePadPitch(letter) {
  const target = parsePitch(currentTargetPitch);
  const baseOct = target ? target.octave : (renderer.clef === 'bass' ? 3 : 4);
  let best = `${letter}${baseOct}`;
  let bestDist = Infinity;
  for (let o = baseOct - 1; o <= baseOct + 1; o++) {
    const c = parsePitch(`${letter}${o}`);
    const d = target ? Math.abs(c.midi - target.midi) : 0;
    if (d < bestDist) { bestDist = d; best = `${letter}${o}`; }
  }
  return best;
}

function eventPoint(event) {
  if (event && Number.isFinite(event.clientX) && event.clientX > 0) return { x: event.clientX, y: event.clientY };
  const banner = document.getElementById('feedback-display');
  if (banner) {
    const r = banner.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top };
  }
  return { x: window.innerWidth / 2, y: window.innerHeight / 3 };
}

// Exercício sem relógio. Os pads recebem a grafia da escala. A entrada
// cromática aceita o mesmo som em outro registro ou enarmonia (Ré♯ = Mi♭).
let practice = null;
let retrySound;
function scalePad(letter) {
  const scale = SCALES[document.getElementById('scale-select').value];
  const expected = practice?.notes[practice.index];
  if (expected && expected[0] === letter) return expected;
  const pitches = scale.notes.filter(n => n[0] === letter);
  return pitches.find(n => n.length === 2) || pitches[0] || letter + scale.notes[0].slice(-1);
}

function paintScalePads() {
  const pads = document.querySelectorAll('.trigger-pad');
  for (const pad of pads) {
    const pitch = scalePad(pad.dataset.note);
    const text = renderer.noteLabel(pitch);
    pad.querySelector('.note-name').textContent = text;
    pad.querySelector('.note-cifra').textContent = useLatinNotation ? pitch.slice(0, -1) : LATIN[pitch[0]];
    pad.classList.toggle('is-target', !!practice && pitch === practice.notes[practice.index]);
  }
}

function showPractice() {
  const { index, notes, id } = practice;
  const pitch = notes[index];
  showScale(id, index);
  scrollKeyboardTo(pitch);
  setText('mode-instruction-text', 'Sua vez · ' + (index + 1) + ' de ' + notes.length);
  updateFeedback('Toque <strong>' + renderer.noteLabel(pitch) + '</strong> no painel ou no teclado.');
}

function endPractice() {
  if (!practice) return;
  practice = null;
  document.getElementById('btn-practice').ariaPressed = 'false';
  setText('mode-instruction-text', MODE_COPY.scales.instr);
  paintScalePads();
}

function practiceScale() {
  if (practice) { stopScale(false); return; }
  stopScale(true);
  synth.unlock();
  const id = document.getElementById('scale-select').value;
  practice = { id, notes: SCALES[id].notes, index: 0, misses: 0 };
  document.getElementById('btn-practice').ariaPressed = 'true';
  document.getElementById('btn-stop-scale').disabled = false;
  showPractice();
}

function checkPractice(played) {
  const { notes, index, misses, id } = practice;
  const pitch = notes[index];
  if ((played.midi - parsePitch(pitch).midi) % 12 !== 0) {
    practice.misses++;
    renderer.animateError();
    updateFeedback('Tente outra vez. Procure <strong>' + renderer.noteLabel(pitch) + '</strong> em destaque.', 'error');
    return;
  }
  if (++practice.index < notes.length) { showPractice(); return; }
  const count = notes.length;
  stopScale(true);
  showScale(id);
  const accuracy = Math.round(100 * count / (count + misses));
  updateFeedback('<strong>' + SCALES[id].name + ' completa!</strong> ' + count + ' notas · ' + accuracy + '% de precisão. Toque Praticar para repetir.', 'success');
}

function handleNoteInput(pitchOrLetter, event) {
  synth.unlock();
  const fromPad = pitchOrLetter.length === 1;
  const soundPitch = !fromPad ? pitchOrLetter : currentMode === 'scales'
    ? scalePad(pitchOrLetter) : resolvePadPitch(pitchOrLetter);
  const played = parsePitch(soundPitch);
  if (!played) return;

  synth.playNote(soundPitch, { dur: 0.9, vel: 0.78 });
  flashKey(soundPitch);

  if (currentMode === 'scales') {
    if (practice) checkPractice(played);
    else if (!scalePlayback.playing) updateFeedback(`Você tocou <strong>${renderer.noteLabel(soundPitch)}${played.octave}</strong>.`);
    return;
  }

  const answering = currentMode === 'quiz' || currentMode === 'ear' || (currentMode === 'arcade' && arcade.running && !arcade.paused);
  if (!answering || answerLocked) return;

  const target = parsePitch(currentTargetPitch);
  // Leitura pelo nome: a letra precisa bater e não pode haver acidente.
  const isCorrect = played.letter === target.letter && played.acc === target.acc;
  const exactOctave = played.midi === target.midi;
  const pt = eventPoint(event);
  const where = positionName(currentTargetPitch, questionClef);
  const correctName = nameOf(target.letter);

  if (isCorrect) {
    clearTimeout(retrySound);
    answerLocked = true;
    synth.playSFX('correct');
    renderer.animateSuccess();
    if (currentMode === 'ear') {
      // Revela a nota que soou, para ligar som e escrita.
      renderer.renderStaff(questionClef);
      renderer.drawNotes([currentTargetPitch], 0);
      document.getElementById('svg-note-0')?.classList.add('note-hit-anim');
    }
    // O erro desta pergunta já foi contado; a correção só rende XP reduzido.
    if (!questionHadError) gameManager.registerHit(true, currentMode === 'ear');
    gameManager.addXP(questionHadError ? 4 : 10, pt.x, pt.y);
    if (currentMode === 'arcade') {
      arcade.score += 10 + Math.min(10, gameManager.state.combo);
      setText('arcade-score', String(arcade.score));
    }
    const octaveNote = !fromPad && !exactOctave ? ' Você tocou em outra oitava, que também vale.' : '';
    updateFeedback(`<strong>${correctName}${target.octave}</strong>, ${where}.${octaveNote}`, 'success');
    nextNoteTimer = setTimeout(setTargetClefAndPitch, currentMode === 'arcade' ? 420 : 900);
  } else {
    questionHadError = true;
    synth.playSFX('error');
    gameManager.registerHit(false, currentMode === 'ear');
    const playedName = `${nameOf(played.letter)}${played.acc > 0 ? '♯' : played.acc < 0 ? '♭' : ''}`;
    if (currentMode === 'ear') {
      updateFeedback(`Não é <strong>${playedName}</strong>. Ouça de novo e compare.`, 'error');
      clearTimeout(retrySound);
      retrySound = setTimeout(() => playTargetSound(0), 500);
    } else if (currentMode === 'arcade') {
      updateFeedback(`Era <strong>${correctName}</strong> (${where}).`, 'error');
      renderer.animateError();
      answerLocked = true;
      nextNoteTimer = setTimeout(setTargetClefAndPitch, 650);
    } else {
      updateFeedback(`Você tocou ${playedName}. A nota é <strong>${correctName}</strong>, ${where}. Toque ${correctName} para seguir.`, 'error');
      renderer.drawErrorComparison(currentTargetPitch, soundPitch);
      renderer.animateError();
    }
  }
}

// --- 8. ESCALAS (agendadas no relógio do áudio) ---------------------------
function stopScale(silent) {
  endPractice();
  scalePlayback.highlight = -1;
  // O relógio de áudio agenda a escala inteira. Parar só os temporizadores
  // da interface deixa notas tocando após mudar de escala, aba ou andamento.
  const batch = scalePlayback.batch;
  if (batch) {
    batch.abort();
    for (const voice of [...synth.voices]) {
      if (voice.signal === batch.signal) synth.fadeOut(voice, .012);
    }
    scalePlayback.batch = null;
  }
  scalePlayback.timers.forEach(clearTimeout);
  scalePlayback.timers = [];
  scalePlayback.playing = false;
  const stopBtn = document.getElementById('btn-stop-scale');
  if (stopBtn) stopBtn.disabled = true;
  if (!silent) {
    showScale(document.getElementById('scale-select').value);
    updateFeedback('Escala interrompida.');
  }
}

function showScale(scaleId, highlight = -1, dir = 'asc') {
  const scale = SCALES[scaleId];
  if (!scale) return;
  const notes = dir === 'asc' ? scale.notes : [...scale.notes].reverse();
  renderer.renderStaff(scale.clef, scale.keySig);
  renderer.drawNotes(notes, highlight);
  updateKeyboardZones();
  scalePlayback.highlight = highlight;
  paintScalePads();
  const theory = document.getElementById('scale-theory-desc');
  if (theory) theory.innerHTML = scale.theory;
}

function playSelectedScale(direction = 'asc') {
  stopScale(true);
  synth.unlock();
  const scaleId = document.getElementById('scale-select')?.value || 'C-major';
  const scale = SCALES[scaleId];
  if (!scale) return;
  const notes = direction === 'asc' ? scale.notes : [...scale.notes].reverse();
  // Uma semínima por grau. Som e realce usam o mesmo intervalo em segundos.
  const gap = 60 / Number(document.getElementById('scale-tempo').value);
  scalePlayback.direction = direction;
  scalePlayback.playing = true;
  scalePlayback.batch = new AbortController();
  const stopBtn = document.getElementById('btn-stop-scale');
  if (stopBtn) stopBtn.disabled = false;
  updateFeedback(`🎶 ${scale.name} ${direction === 'asc' ? 'subindo' : 'descendo'}…`);
  showScale(scaleId, -1, direction);
  gameManager.registerScaleExplored(scaleId);

  const start = synth.now() + 0.08;
  notes.forEach((pitch, i) => {
    synth.playNote(pitch, { signal: scalePlayback.batch.signal, when: start + i * gap, dur: i === notes.length - 1 ? 1.1 : gap * 1.1, vel: 0.72 });
    scalePlayback.timers.push(setTimeout(() => {
      showScale(scaleId, i, direction);
      flashKey(pitch);
    }, 80 + i * gap * 1000));
  });
  scalePlayback.timers.push(setTimeout(() => {
    scalePlayback.playing = false;
    if (stopBtn) stopBtn.disabled = true;
    updateFeedback(`✅ ${scale.name}: ${notes.map((n) => renderer.noteLabel(n)).join(' · ')}`, 'success');
  }, 80 + notes.length * gap * 1000 + 400));
}

// --- 9. DESAFIO 60s ---------------------------------------------------------
function renderArcadeButton() {
  const btn = document.getElementById('btn-start-arcade');
  if (!btn) return;
  if (arcade.running && arcade.paused) {
    btn.textContent = '▶ Continuar';
    btn.disabled = false;
    btn.classList.add('pulse-btn');
  } else if (arcade.running) {
    btn.textContent = '⏸ Pausar';
    btn.disabled = false;
    btn.classList.remove('pulse-btn');
  } else {
    btn.textContent = arcade.score > 0 ? '⚡ Jogar de novo' : '⚡ Iniciar';
    btn.disabled = false;
    btn.classList.add('pulse-btn');
  }
}

function tickArcade() {
  if (!arcade.running || arcade.paused) return;
  const left = Math.max(0, arcade.endsAt - performance.now());
  setText('timer-display', `${Math.ceil(left / 1000)}s`);
  document.getElementById('timer-display')?.classList.toggle('hurry', left < 10000);
  if (left <= 0) finishArcade();
}

function startArcadeMode() {
  synth.unlock();
  if (arcade.running) {
    if (arcade.paused) resumeArcade();
    else pauseArcade('Pausado.');
    return;
  }
  arcade.running = true;
  arcade.paused = false;
  arcade.score = 0;
  arcade.endsAt = performance.now() + 60000;
  setText('arcade-score', '0');
  updateFeedback('⚡ Valendo! Acerte o máximo de notas em 60 segundos.');
  setTargetClefAndPitch();
  clearInterval(arcade.timer);
  arcade.timer = setInterval(tickArcade, 200);
  tickArcade();
  renderArcadeButton();
}

function pauseArcade(msg) {
  if (!arcade.running || arcade.paused) return;
  arcade.paused = true;
  arcade.remaining = Math.max(0, arcade.endsAt - performance.now());
  clearInterval(arcade.timer);
  clearTimeout(retrySound);
  clearTimeout(nextNoteTimer);
  nextNoteTimer = null;
  updateFeedback(`${msg} Toque <strong>Continuar</strong> quando quiser.`);
  renderArcadeButton();
}

function resumeArcade() {
  if (!arcade.running || !arcade.paused) return;
  arcade.paused = false;
  arcade.endsAt = performance.now() + arcade.remaining;
  arcade.timer = setInterval(tickArcade, 200);
  setTargetClefAndPitch();
  updateFeedback('Valendo de novo!');
  renderArcadeButton();
}

function stopArcade() {
  clearInterval(arcade.timer);
  arcade.timer = null;
  arcade.running = false;
  arcade.paused = false;
  setText('timer-display', '60s');
  document.getElementById('timer-display')?.classList.remove('hurry');
  renderArcadeButton();
}

function finishArcade() {
  const score = arcade.score;
  stopArcade();
  clearTimeout(retrySound);
  clearTimeout(nextNoteTimer);
  nextNoteTimer = null;
  answerLocked = true;
  setText('timer-display', '0s');
  if (score > gameManager.state.maxArcadeScore) {
    gameManager.state.maxArcadeScore = score;
    gameManager.saveState();
    updateFeedback(`🏆 Novo recorde: <strong>${score}</strong> pontos!`, 'success');
    synth.playSFX('levelup');
  } else {
    updateFeedback(`⏰ Tempo! <strong>${score}</strong> pontos. Recorde: ${gameManager.state.maxArcadeScore}.`);
  }
  if (score >= 150) gameManager.unlockBadge('speed_demon');
}

// --- 10. MODAL DE TROFÉUS ---------------------------------------------------
function renderBadgesModal() {
  const container = document.getElementById('badges-grid-container');
  if (!container) return;
  container.textContent = '';
  Object.values(BADGES_DEFINITIONS).forEach((b) => {
    const unlocked = gameManager.state.unlockedBadges.includes(b.id);
    const card = document.createElement('div');
    card.className = `badge-card ${unlocked ? 'unlocked' : 'locked'}`;
    const icon = document.createElement('div');
    icon.className = 'badge-icon';
    icon.textContent = unlocked ? b.icon : '🔒';
    const info = document.createElement('div');
    info.className = 'badge-info';
    const h3 = document.createElement('h3');
    h3.textContent = b.title;
    const p = document.createElement('p');
    p.textContent = b.desc;
    info.append(h3, p);
    card.append(icon, info);
    container.appendChild(card);
  });
}

function setupModalListeners() {
  const modal = document.getElementById('modal-badges');
  const openButton = document.getElementById('btn-open-badges');
  const closeButton = document.getElementById('btn-close-badges');
  const resetButton = document.getElementById('btn-reset-data');
  const toasts = document.getElementById('toast-container');
  const toastsHome = toasts.parentElement;
  openButton.addEventListener('click', () => {
    gameManager.updateDashboardUI();
    renderBadgesModal();
    modal.append(toasts); // fora do dialog, os avisos ficariam atrás do fundo desfocado
    modal.showModal();
    if (arcade.running) pauseArcade('Pausado.');
  });
  closeButton.addEventListener('click', () => modal.close());
  resetButton.addEventListener('click', () => gameManager.resetProgress());
  modal.addEventListener('click', (e) => {
    if (e.target === modal) modal.close();
  });
  modal.addEventListener('close', () => {
    toastsHome.append(toasts);
    openButton.focus();
  });
  modal.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const boundary = e.shiftKey ? closeButton : resetButton;
    if (document.activeElement !== boundary) return;
    e.preventDefault();
    (e.shiftKey ? resetButton : closeButton).focus();
  });
}

// --- 11. ABAS E CONTROLES ---------------------------------------------------
const MODE_COPY = {
  quiz: { instr: 'Qual é esta nota?', feedback: 'Leia a nota em destaque e toque o nome dela.' },
  ear: { instr: 'Que nota soou?', feedback: 'Ouça e toque a nota. <span class="fine-only"><kbd>R</kbd> ou </span>🔁 repete o som.' },
  arcade: { instr: 'Quantas em 60 s?', feedback: 'Toque <strong>Iniciar</strong> para disparar o cronômetro.' },
  scales: { instr: 'Ouça e veja a escala', feedback: 'Escolha uma escala e toque ▲ ou ▼.' }
};

function switchMode(mode) {
  if (!MODE_COPY[mode]) return;
  stopScale(true);
  clearTimeout(retrySound);
  clearTimeout(nextNoteTimer);
  nextNoteTimer = null;
  if (arcade.running) stopArcade();
  arcade.score = 0;
  setText('arcade-score', '0');
  renderArcadeButton();

  currentMode = mode;
  updateNotationButtons();
  document.getElementById('clef-select').disabled = mode === 'scales';
  document.getElementById('toggle-hint-btn').disabled = mode === 'scales' || mode === 'ear';
  document.querySelectorAll('.tab-btn').forEach((t) => {
    const on = t.dataset.mode === mode;
    t.classList.toggle('active', on);
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
  });
  document.getElementById('toolbar-scales')?.classList.toggle('hidden', mode !== 'scales');
  document.getElementById('toolbar-arcade')?.classList.toggle('hidden', mode !== 'arcade');
  updateKeyboardZones();
  const replay = document.getElementById('btn-replay');
  if (replay) replay.hidden = mode !== 'ear';
  document.body.dataset.mode = mode;
  setText('mode-instruction-text', MODE_COPY[mode].instr);
  updateFeedback(MODE_COPY[mode].feedback);

  if (mode === 'scales') {
    showScale(document.getElementById('scale-select')?.value || 'C-major');
  } else if (mode === 'arcade') {
    answerLocked = true;
    renderer.renderStaff(currentClefSetting === 'bass' ? 'bass' : 'treble');
    renderer.drawMystery();
  } else {
    setTargetClefAndPitch();
  }
  savePrefs();
}

function savePrefs() {
  gameManager.state.prefs = {
    latin: useLatinNotation,
    guide: renderer.guideMode,
    clef: document.getElementById('clef-select')?.value,
    instrument: synth.instrument,
    mode: currentMode
  };
  gameManager.saveState();
}

function setupTabs() {
  const tabs = Array.from(document.querySelectorAll('.tab-btn'));
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => {
      if (currentMode !== tab.dataset.mode) switchMode(tab.dataset.mode);
    });
    // Setas navegam entre abas (padrão WAI-ARIA de tablist).
    tab.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      e.preventDefault();
      const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
      next.focus();
      next.click();
    });
  });
}

const PHYS_KEYS = { KeyA: 0, KeyW: 1, KeyS: 2, KeyE: 3, KeyD: 4, KeyF: 5, KeyT: 6, KeyG: 7, KeyY: 8, KeyH: 9, KeyU: 10, KeyJ: 11, KeyK: 12 };

// No celular e no tablet os ajustes ficam num painel sob o botão ao lado das abas.
function setupSettingsPanel() {
  const button = document.getElementById('btn-settings');
  const deck = document.querySelector('.control-deck');
  const isOpen = () => button.getAttribute('aria-expanded') === 'true';
  const setOpen = (open) => {
    deck.classList.toggle('settings-open', open);
    button.setAttribute('aria-expanded', String(open));
  };
  button.addEventListener('click', () => setOpen(!isOpen()));
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#deck-controls, #btn-settings')) setOpen(false);
  });
  deck.addEventListener('keydown', (e) => {
    if (e.code !== 'Escape' || !isOpen()) return;
    e.stopPropagation();
    setOpen(false);
    button.focus();
  });
}

function setupControlBars() {
  const prefs = gameManager.state.prefs || {};
  const instrumentSelect = document.getElementById('instrument-select');
  if (instrumentSelect) {
    if (prefs.instrument && instrumentSelect.querySelector(`option[value="${prefs.instrument}"]`)) instrumentSelect.value = prefs.instrument;
    synth.setInstrument(instrumentSelect.value);
    instrumentSelect.addEventListener('change', () => {
      synth.setInstrument(instrumentSelect.value);
      synth.unlock();
      synth.playNote(currentMode === 'scales' ? 'C4' : currentTargetPitch, { dur: 0.8 });
      savePrefs();
    });
  }

  const clefSelect = document.getElementById('clef-select');
  if (clefSelect) {
    if (prefs.clef && clefSelect.querySelector(`option[value="${prefs.clef}"]`)) clefSelect.value = prefs.clef;
    currentClefSetting = clefSelect.value;
    clefSelect.addEventListener('change', () => {
      currentClefSetting = clefSelect.value;
      updateKeyboardZones();
      if (currentMode === 'quiz' || currentMode === 'ear') setTargetClefAndPitch();
      else if (currentMode === 'arcade' && arcade.running && !arcade.paused) setTargetClefAndPitch();
      savePrefs();
    });
  }

  document.getElementById('toggle-notation-btn')?.addEventListener('click', () => {
    useLatinNotation = !useLatinNotation;
    updateNotationButtons();
    if (practice) showPractice();
    else if (currentMode === 'scales') showScale(document.getElementById('scale-select').value,
      scalePlayback.highlight, scalePlayback.playing ? scalePlayback.direction : 'asc');
    else if (currentMode !== 'ear' && !answerLocked) { renderer.renderStaff(questionClef); renderer.drawNotes([currentTargetPitch], 0); }
    savePrefs();
  });

  const btnHint = document.getElementById('toggle-hint-btn');
  const applyGuide = () => {
    setText('hint-status', renderer.guideMode ? 'on' : 'off');
    btnHint?.classList.toggle('active', renderer.guideMode);
    btnHint?.setAttribute('aria-pressed', String(renderer.guideMode));
  };
  renderer.guideMode = !!prefs.guide;
  applyGuide();
  btnHint?.addEventListener('click', () => {
    renderer.guideMode = !renderer.guideMode;
    applyGuide();
    if ((currentMode === 'quiz' || currentMode === 'arcade') && !answerLocked) {
      renderer.renderStaff(questionClef);
      renderer.drawNotes([currentTargetPitch], 0);
    }
    savePrefs();
  });

  document.getElementById('scale-tempo').addEventListener('change', () => {
    if (scalePlayback.playing) playSelectedScale(scalePlayback.direction);
  });
  document.getElementById('btn-practice').addEventListener('click', practiceScale);
  document.getElementById('btn-play-scale')?.addEventListener('click', () => playSelectedScale('asc'));
  document.getElementById('btn-play-scale-desc')?.addEventListener('click', () => playSelectedScale('desc'));
  document.getElementById('btn-stop-scale')?.addEventListener('click', () => stopScale(false));
  document.getElementById('scale-select')?.addEventListener('change', (e) => {
    stopScale(true);
    showScale(e.target.value);
    updateFeedback(`Escala: <strong>${SCALES[e.target.value].name}</strong>. Toque ▲ ou ▼ para ouvir.`);
  });

  document.getElementById('btn-start-arcade')?.addEventListener('click', startArcadeMode);
  document.getElementById('btn-replay')?.addEventListener('click', () => playTargetSound(0));

  document.querySelectorAll('.trigger-pad').forEach((btn) => {
    btn.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault(); // resposta no toque, sem esperar o "click" (~0 ms de latência)
      btn.classList.remove('active-hit');
      void btn.offsetWidth;
      btn.classList.add('active-hit');
      setTimeout(() => btn.classList.remove('active-hit'), 300);
      handleNoteInput(btn.dataset.note, e);
    });
    btn.addEventListener('click', (e) => {
      if (e.detail === 0) handleNoteInput(btn.dataset.note); // teclado (Enter/Espaço)
    });
  });

  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    const t = e.target;
    if (t instanceof HTMLElement && /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName)) return;
    if (document.getElementById('modal-badges').open) return;
    if (e.key === 'Escape') {
      if (practice || scalePlayback.playing) stopScale(false);
      return;
    }

    if (/^Digit[1-7]$/.test(e.code)) {
      e.preventDefault();
      const letter = LETTERS[Number(e.code.slice(5)) - 1];
      document.querySelector(`.trigger-pad[data-note="${letter}"]`)?.classList.add('active-hit');
      setTimeout(() => document.querySelector(`.trigger-pad[data-note="${letter}"]`)?.classList.remove('active-hit'), 250);
      handleNoteInput(letter);
      return;
    }
    if (e.code === 'KeyR') {
      e.preventDefault();
      if (currentMode === 'scales') playSelectedScale('asc');
      else playTargetSound(0);
      return;
    }
    const semi = PHYS_KEYS[e.code];
    if (semi !== undefined) {
      e.preventDefault();
      const target = parsePitch(currentTargetPitch);
      const baseOct = currentMode === 'scales' ? 4 : target ? target.octave : 4;
      handleNoteInput(midiToPitch((baseOct + 1) * 12 + semi));
    }
  });
}

// --- 12. STATUS DO ÁUDIO E CICLO DE VIDA -----------------------------------
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let audioHintTimer = 0;
let lastAudioState = 'idle';
let silentHintShown = false;

function renderAudioStatus() {
  const el = document.getElementById('audio-status');
  if (!el) return;
  const st = synth.state();
  el.dataset.state = st;
  const text = el.querySelector('.audio-status-text');
  clearTimeout(audioHintTimer);
  if (st === 'running') {
    el.hidden = lastAudioState === 'running';
    text.textContent = 'Som ativo';
    if (!el.hidden) audioHintTimer = setTimeout(() => { el.hidden = true; }, 1300);
    // Sem a Audio Session API, a chave de silêncio do iPhone corta o Web Audio.
    if (isIOS && !navigator.audioSession && !silentHintShown) {
      silentHintShown = true;
      gameManager.showToast('Não ouviu nada?', 'Suba o volume e desligue o modo silencioso do iPhone.');
    }
  } else if (st === 'unsupported') {
    el.hidden = false;
    text.textContent = 'Sem áudio';
    el.title = 'Este navegador não tem Web Audio. Dá para ler, mas não para ouvir.';
  } else {
    el.hidden = false;
    text.textContent = st === 'paused' ? 'Retomar som' : 'Ligar som';
  }
  lastAudioState = st;
}

function setupLifecycle() {
  synth.onState = renderAudioStatus;
  document.getElementById('audio-status')?.addEventListener('click', () => {
    synth.unlock();
    setTimeout(renderAudioStatus, 120);
  });
  let suspendTimer = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearTimeout(retrySound);
      if (arcade.running) pauseArcade('Pausado porque você saiu da aba.');
      if (scalePlayback.playing) stopScale(false);
      suspendTimer = setTimeout(() => synth.suspend(), 1200);
    } else {
      clearTimeout(suspendTimer);
      if (synth.state() === 'paused') synth.unlock();
      renderAudioStatus();
    }
  });
  window.addEventListener('blur', () => {
    if (arcade.running) pauseArcade('Pausado.');
  });
  const wake = () => { if (synth.state() === 'paused') synth.unlock(); };
  window.addEventListener('pointerdown', wake, true);
  window.addEventListener('keydown', wake, true);
}

// --- 13. INICIALIZAÇÃO ------------------------------------------------------
function init() {
  setupVirtualKeyboard();
  updateNotationButtons();
  setupTabs();
  setupControlBars();
  setupSettingsPanel();
  setupModalListeners();
  setupLifecycle();
  gameManager.updateDashboardUI();
  renderAudioStatus();

  const startMode = ['quiz', 'ear', 'scales'].includes(gameManager.state.prefs.mode) ? gameManager.state.prefs.mode : 'quiz';
  switchMode(startMode);

  // Girar o aparelho, abrir uma barra ou quebrar o texto muda a altura do papel.
  let paperSize = '';
  new ResizeObserver(([{ contentRect: r }]) => {
    const size = `${Math.round(r.width)}x${Math.round(r.height)}`;
    if (size === paperSize) return;
    if (paperSize) renderer.redraw();
    paperSize = size;
  }).observe(document.querySelector('.staff-paper'));
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();

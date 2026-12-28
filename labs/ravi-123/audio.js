/* ==========================================================================
   Ravi 1·2·3 — Som suave + trilha leve + fala sincronizada
   --------------------------------------------------------------------------
   Timbre pensado para criança pequena e para não cansar o adulto do lado:
   - Nada de onda quadrada/serra crua. Os efeitos usam "pluck" de marimba
     (senoide + parcial 4× que morre rápido) com ataque macio e decaimento
     exponencial.
   - Cadeia de saída: master → passa-baixa (corta o chiado agudo) →
     compressor suave → saída. Picos nunca estouram.
   - Trilha agendada no relógio do AudioContext (300 ms à frente), sem jitter
     de setInterval. Cada nota tem sua duração, em tempos. Alterna uma volta
     com melodia e uma só com o acompanhamento, para a música respirar.
   - Ducking: a trilha abaixa sozinha enquanto a voz fala.

   Fala:
   - Cada frase de falas.js é um MP3 gravado em voz/, tocado pelo próprio
     AudioContext. A voz é a mesma em todo aparelho e entra no quadro certo.
   - Frases entram numa fila. Números da contagem usam speakNow(): cortam o
     que estiver tocando e falam na hora, para a voz bater com o número que
     aparece na tela.
   - prepare() baixa as falas da cena antes de ela começar. Se um arquivo
     demorar mais de 1,5 s, a fila segue e a legenda dá conta do recado.
   - busy() permite ao jogo esperar a voz terminar antes de seguir.
   ========================================================================== */

import { NUM, slug } from './falas.js';

const NOTES = [
  261.63, // C4
  293.66, // D4
  329.63, // E4
  349.23, // F4
  392.0, // G4
  440.0, // A4
  493.88, // B4
  523.25, // C5
  587.33, // D5
  659.25, // E5
  466.16 // Si bemol, só para o Parabéns
];

const MASTER_VOL = 0.8;
const BGM_VOL = 0.16;
const VOICE_VOL = 1;
const BGM_DUCK = 0.35; // fração do volume da trilha enquanto a voz fala

let ctx = null;
let master = null;
let bgmGain = null;
let voiceGain = null;
let noiseBuf = null;
let muted = false;
let lastSpoken = '';

function ensure() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    // Som é enfeite: se o navegador recusar o contexto, o jogo segue mudo.
    try { ctx = new AC(); } catch (_) { ctx = null; return null; }

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 4200;
    lowpass.Q.value = 0.5;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20;
    comp.knee.value = 18;
    comp.ratio.value = 3;
    comp.attack.value = 0.01;
    comp.release.value = 0.2;

    master = ctx.createGain();
    master.gain.value = muted ? 0 : MASTER_VOL;
    master.connect(lowpass);
    lowpass.connect(comp);
    comp.connect(ctx.destination);

    // A voz não passa pelo filtro que amacia os efeitos: fica clara.
    voiceGain = ctx.createGain();
    voiceGain.gain.value = muted ? 0 : VOICE_VOL;
    voiceGain.connect(comp);

    bgmGain = ctx.createGain();
    bgmGain.gain.value = BGM_VOL;
    bgmGain.connect(master);

    // Um único buffer de ruído reaproveitado por todos os efeitos.
    const frames = ctx.sampleRate;
    noiseBuf = ctx.createBuffer(1, frames, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < frames; i++) data[i] = Math.random() * 2 - 1;
  }
  if (ctx.state !== 'running' && !held) ctx.resume()?.catch?.(() => {});
  return ctx;
}

/* --------------------------------------------------------------------------
   Instrumentos
   -------------------------------------------------------------------------- */

/** Envelope macio: ataque curto, decaimento exponencial até `dur`. */
function env(gain, t, vol, dur, attack = 0.008) {
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
}

/** Oscilador simples com envelope e glide opcional de frequência. */
function osc(freq, dur, vol, when = 0, type = 'sine', target = null, glideTo = 0, attack = 0.008) {
  const a = ensure();
  // Relógio parado: nada de empilhar notas que tocariam todas juntas na volta.
  if (!a || muted || !freq || a.state !== 'running') return;
  const t = a.currentTime + when;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + dur * 0.8);
  env(g, t, vol, dur, attack);
  o.connect(g);
  g.connect(target || master);
  o.start(t);
  o.stop(t + dur + 0.03);
}

/** Marimba/caixinha de música: fundamental + parcial 4× que morre rápido. */
function pluck(freq, dur = 0.5, vol = 0.1, when = 0, target = null) {
  osc(freq, dur, vol, when, 'sine', target);
  osc(freq * 4, dur * 0.18, vol * 0.22, when, 'sine', target);
  osc(freq * 2, dur * 0.4, vol * 0.18, when, 'triangle', target);
}

/** Sino (registradora, foto): parciais inarmônicos com cauda longa. */
function bell(freq, vol = 0.08, when = 0) {
  osc(freq, 0.9, vol, when, 'sine');
  osc(freq * 2.76, 0.45, vol * 0.35, when, 'sine');
  osc(freq * 5.4, 0.2, vol * 0.15, when, 'sine');
}

/** Ruído filtrado (sopro, carimbo, obturador), sem estalo. */
function hush(dur = 0.12, vol = 0.06, when = 0, cutoff = 1200, type = 'lowpass') {
  const a = ensure();
  if (!a || muted || a.state !== 'running') return;
  const t = a.currentTime + when;
  const src = a.createBufferSource();
  src.buffer = noiseBuf;
  const f = a.createBiquadFilter();
  f.type = type;
  f.frequency.value = cutoff;
  const g = a.createGain();
  env(g, t, vol, dur, 0.01);
  src.connect(f);
  f.connect(g);
  g.connect(master);
  const offset = Math.random() * 0.5;
  src.start(t, offset, dur + 0.05);
}

/* --------------------------------------------------------------------------
   Trilha por cenário (agendada no relógio de áudio)
   -------------------------------------------------------------------------- */

/* Melodia: pares [grau, tempos]; -1 é pausa. Baixo: um grau por compasso. */
const line = (s) => s.trim().split(/\s+/).map((x) => x.split(':').map(Number));
const SONGS = {
  // Canção de ninar (sala e sonho)
  lullaby: { bpm: 76, bar: 3, bass: [0, 3, 4, 0], melody: line('4:2 2:1 4:2 2:1 5:1 7:1 5:1 4:3 3:1 5:1 3:1 2:2 4:1 1:1 3:1 1:1 0:3') },
  // Passeio pela vila
  town: { bpm: 118, bar: 4, bass: [0, 3, 4, 0], melody: line('0:1 2:.5 4:.5 7:1 4:1 5:1 4:.5 3:.5 2:2 1:1 3:.5 5:.5 6:1 5:1 4:1 6:1 7:2') },
  // Oficina saltitante
  factory: { bpm: 126, bar: 4, bass: [0, 0, 3, 4], melody: line('0:.5 -1:.5 4:.5 -1:.5 2:.5 4:.5 0:1 2:.5 -1:.5 5:.5 -1:.5 4:.5 5:.5 2:1 3:.5 5:.5 7:.5 5:.5 3:1 -1:1 4:.5 3:.5 2:.5 1:.5 0:1 -1:1') },
  // Mercado
  market: { bpm: 112, bar: 4, bass: [0, 4, 3, 0], melody: line('4:.75 5:.25 4:.5 2:.5 0:1 2:1 1:.75 2:.25 1:.5 6:.5 4:2 3:.75 4:.25 5:.5 7:.5 5:1 3:1 4:.5 2:.5 1:.5 2:.5 0:2') },
  // Parabéns
  party: {
    bpm: 132, bar: 3, bass: [0, 4, 4, 0, 0, 3, 4, 0],
    melody: line('0:.75 0:.25 1:1 0:1 3:1 2:2 0:.75 0:.25 1:1 0:1 4:1 3:2 0:.75 0:.25 7:1 5:1 3:1 2:1 1:1 10:.75 10:.25 5:1 3:1 4:1 3:3')
  }
};

let currentTheme = 'lullaby';
let bgmTimer = 0;
const LOOKAHEAD = 0.3;
const score = {};

/** Partitura pronta: [segundo, frequência, duração, é melodia]. */
function sheet(name) {
  if (score[name]) return score[name];
  const { bpm, bar, bass, melody } = SONGS[name];
  const beat = 60 / bpm, notes = [];
  let t = 0;
  for (const [n, len] of melody) {
    if (n >= 0) notes.push([t * beat, NOTES[n], len * beat, true]);
    t += len;
  }
  const total = t * beat;
  for (let b = 0; b * bar < t; b++) {
    const root = NOTES[bass[b % bass.length]] / 2;
    notes.push([b * bar * beat, root, beat * 1.4, false]);
    for (let k = 1; k < bar; k++) if (bar === 3 || k === 2) notes.push([(b * bar + k) * beat, root * 1.5, beat * 0.8, false]);
  }
  return (score[name] = { notes: notes.sort((a, b) => a[0] - b[0]), total });
}

let songStart = 0;
let songNote = 0;
let songLap = 0;

function rewind(delay) {
  songNote = songLap = 0;
  if (ctx) songStart = ctx.currentTime + delay;
}

function scheduleBgm() {
  if (!ctx || ctx.state !== 'running') return;
  const { notes, total } = sheet(currentTheme);
  if (songStart + (notes[songNote]?.[0] ?? total) < ctx.currentTime - 1) rewind(0.05);
  for (;;) {
    if (songNote === notes.length) {
      songNote = 0;
      songLap++;
      songStart += total;
    }
    const [at, freq, dur, lead] = notes[songNote];
    const when = songStart + at - ctx.currentTime;
    if (when > LOOKAHEAD) return;
    songNote++;
    if (muted || when < -0.05) continue;
    if (!lead) osc(freq, dur, 0.13, Math.max(0, when), 'triangle', bgmGain, 0, 0.02);
    else if (songLap % 2 === 0) pluck(freq, Math.max(0.4, dur * 1.5), 0.16, Math.max(0, when), bgmGain);
  }
}

function startBgmLoop() {
  if (bgmTimer) return;
  bgmTimer = setInterval(scheduleBgm, 150);
}

function duck(on) {
  if (!ctx || !bgmGain) return;
  bgmGain.gain.setTargetAtTime(on ? BGM_VOL * BGM_DUCK : BGM_VOL, ctx.currentTime, 0.12);
}

/* --------------------------------------------------------------------------
   Fala — fila + fala imediata para contagem
   -------------------------------------------------------------------------- */

const LATE = 1500;
const KEEP = 48;
const files = new Map(); // frase → promessa do arquivo baixado
const clips = new Map(); // frase → som decodificado, os últimos KEEP
const queue = [];
let speaking = false;
let source = null;
let generation = 0;
let held = false; // pausa pedida pelo jogo: nada de fala atrasada na volta

function download(text) {
  let p = files.get(text);
  if (!p) {
    p = fetch(new URL(`voz/${slug(text)}.mp3`, import.meta.url)).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
    files.set(text, p);
    // Falhou (sem rede)? Tenta de novo na próxima vez.
    p.then((data) => { if (!data) files.delete(text); });
  }
  return p;
}

async function clip(text) {
  let buffer = clips.get(text);
  if (buffer) clips.delete(text);
  else {
    const data = await download(text);
    if (!data || !ctx) return null;
    // decodeAudioData esvazia o que recebe; o arquivo guardado fica inteiro.
    buffer = await new Promise((ok) => ctx.decodeAudioData(data.slice(0), ok, () => ok(null)));
    if (!buffer) return null;
  }
  clips.set(text, buffer);
  if (clips.size > KEEP) clips.delete(clips.keys().next().value);
  return buffer;
}

function next(gen) {
  if (gen !== generation) return;
  speaking = false;
  source = null;
  if (queue.length) pump();
  else duck(false);
}

async function utter(text) {
  const gen = ++generation;
  speaking = true;
  duck(true);
  const late = new Promise((ok) => setTimeout(ok, LATE, null));
  const buffer = await Promise.race([clip(text), late]);
  if (gen !== generation) return;
  if (!buffer || !ctx || held) { next(gen); return; }
  source = ctx.createBufferSource();
  source.buffer = buffer;
  source.connect(voiceGain);
  source.onended = () => next(gen);
  source.start();
  // iPhone: uma ligação ou a Siri param o relógio de áudio e o fim não chega.
  setTimeout(next, buffer.duration * 1000 + 400, gen);
}

function pump() {
  if (speaking || !queue.length || muted) return;
  utter(queue.shift());
}

function cut() {
  generation++;
  speaking = false;
  if (source) {
    source.onended = null;
    try { source.stop(); } catch (_) { /* ainda não tinha começado */ }
    source = null;
  }
}

/* --------------------------------------------------------------------------
   API
   -------------------------------------------------------------------------- */

export const Audio = {
  init() {
    held = false;
    ensure();
    startBgmLoop();
  },

  get muted() {
    return muted;
  },

  setTheme(theme) {
    if (theme && SONGS[theme] && theme !== currentTheme) {
      currentTheme = theme;
      rewind(0.35);
    }
  },

  toggleMute() {
    muted = !muted;
    if (ctx) {
      master.gain.setTargetAtTime(muted ? 0 : MASTER_VOL, ctx.currentTime, 0.05);
      voiceGain.gain.setTargetAtTime(muted ? 0 : VOICE_VOL, ctx.currentTime, 0.02);
    }
    if (muted) this.stopSpeech();
    return muted;
  },

  /** Baixa as falas da próxima cena, sem pressa e sem tocar. */
  prepare(lines) {
    lines.forEach(download);
  },

  /** Frase de narração (entra na fila). */
  speak(str) {
    if (!str) return;
    lastSpoken = str;
    if (!ctx || muted) return;
    if (queue.length > 1) queue.splice(0, queue.length - 1);
    queue.push(str);
    pump();
  },

  /** Fala já, cortando o que estiver tocando (contagem sincronizada). */
  speakNow(str) {
    if (!str || !ctx || muted) return;
    queue.length = 0;
    cut();
    utter(str);
  },

  /** true enquanto há narração tocando ou na fila. */
  busy() {
    return ctx?.state === 'running' && !muted && (speaking || queue.length > 0);
  },

  repeatLast() {
    this.click();
    if (!lastSpoken) return;
    this.stopSpeech();
    this.speak(lastSpoken);
  },

  stopSpeech() {
    queue.length = 0;
    cut();
    duck(false);
  },

  countStep(n) {
    const k = Math.max(0, Math.min(9, n));
    this.note(k === 0 ? 0 : k - 1);
    this.speakNow(NUM[k]);
  },

  note(i) {
    pluck(NOTES[Math.min(Math.max(i, 0), 9)], 0.6, 0.12);
  },

  /** Barra do xilofone da festa (1..9), um pouco mais brilhante que note(). */
  chime(n) {
    const f = NOTES[Math.min(Math.max(n - 1, 0), 9)] * 2;
    pluck(f, 0.9, 0.11);
    osc(f * 3, 0.25, 0.02, 0, 'sine');
  },

  pop() {
    osc(420, 0.09, 0.07, 0, 'sine', null, 880);
  },

  click() {
    osc(1300, 0.04, 0.035, 0, 'sine');
  },

  /** Bipe do leitor do caixa. */
  beep() {
    osc(1568, 0.07, 0.045, 0, 'sine');
  },

  cashRegister() {
    hush(0.08, 0.04, 0, 2500, 'bandpass');
    bell(1318.5, 0.07, 0.06);
  },

  blowAir() {
    hush(0.5, 0.06, 0, 700);
  },

  magic() {
    [0, 2, 4, 7, 9].forEach((n, i) => pluck(NOTES[n] * 2, 0.45, 0.05, i * 0.07));
  },

  success() {
    [0, 2, 4, 7].forEach((n, i) => pluck(NOTES[n], 0.5, 0.08, i * 0.1));
  },

  /** Faísca do toque: sobe uma escala que nunca desafina. */
  twinkle(i) {
    pluck(NOTES[[0, 2, 4, 7, 9][i % 5]] * 2, 0.35, 0.05);
  },

  /** Latidinho da Nina: "au-au" agudo e curto. */
  bark() {
    for (const t of [0, 0.19]) {
      osc(620, 0.11, 0.075, t, 'triangle', null, 1050, 0.012);
      osc(980, 0.1, 0.05, t + 0.05, 'triangle', null, 430, 0.01);
      hush(0.07, 0.03, t + 0.01, 1500, 'bandpass');
    }
  },

  sheep() {
    osc(520, 0.22, 0.03, 0, 'triangle', null, 470, 0.03);
    osc(1040, 0.16, 0.008, 0.02, 'sine');
  },

  engine() {
    for (let i = 0; i < 4; i++) osc(70 + i * 4, 0.09, 0.07, i * 0.09, 'triangle');
    hush(0.32, 0.025, 0, 500);
  },

  stamp() {
    osc(140, 0.16, 0.1, 0, 'sine', null, 70);
    hush(0.07, 0.04, 0, 900);
  },

  poof() {
    hush(0.32, 0.07, 0, 900);
    osc(180, 0.2, 0.05, 0, 'sine', null, 520);
  },

  boing() {
    osc(220, 0.26, 0.07, 0, 'sine', null, 560);
  },

  swish() {
    hush(0.18, 0.035, 0, 1800, 'bandpass');
  },

  clank() {
    osc(196, 0.12, 0.09, 0, 'sine', null, 120);
    osc(740, 0.08, 0.02, 0, 'triangle');
  },

  horn() {
    osc(392, 0.14, 0.05, 0, 'triangle', null, 0, 0.02);
    osc(392, 0.24, 0.05, 0.2, 'triangle', null, 0, 0.02);
  },

  munch() {
    hush(0.07, 0.05, 0, 1600, 'bandpass');
  },

  yawn() {
    osc(330, 0.9, 0.035, 0, 'sine', null, 170, 0.2);
  },

  /** Voz curta e própria de cada máquina da fábrica. */
  tool(n) {
    [
      null,
      () => { this.clank(); osc(1046, 0.1, 0.03, 0.12); },
      () => { hush(0.05, 0.06, 0, 2600, 'bandpass'); osc(160, 0.12, 0.08, 0.02); },
      () => this.boing(),
      () => { osc(98, 0.26, 0.14, 0, 'sine', null, 55); hush(0.1, 0.05, 0, 500); },
      () => { osc(150, 0.1, 0.08); osc(150, 0.1, 0.08, 0.06); },
      () => hush(0.36, 0.05, 0, 3200, 'highpass'),
      () => hush(0.4, 0.08, 0, 620),
      () => hush(0.2, 0.04, 0, 2400, 'bandpass'),
      () => hush(0.26, 0.05, 0, 3600, 'bandpass')
    ][n]?.();
  },

  /** Obturador da câmera da foto da festa. */
  shutter() {
    hush(0.05, 0.06, 0, 3000, 'highpass');
    hush(0.06, 0.05, 0.08, 2500, 'highpass');
    bell(2093, 0.025, 0.12);
  },

  fanfare() {
    [0, 4, 7, 9, 7, 9].forEach((n, i) => {
      pluck(NOTES[n] * 2, 0.4, 0.06, i * 0.13);
      osc(NOTES[n], 0.3, 0.04, i * 0.13, 'triangle', null, 0, 0.02);
    });
  },

  suspend() {
    held = true;
    if (ctx && ctx.state === 'running') ctx.suspend()?.catch?.(() => {});
    this.stopSpeech();
  },

  resume() {
    held = false;
    if (ctx && ctx.state !== 'running') ctx.resume()?.catch?.(() => {});
    rewind(0.2);
  }
};

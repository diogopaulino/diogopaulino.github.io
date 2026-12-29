/** Som sintetizado com Web Audio: ambiente, passos, vocalizações e efeitos. Nada é gravação. */
let ctx, saida, amb, eco, ruidoBuf;
export const som = { ligado: false };

function inicia() {
    if (ctx) return ctx;
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    saida = ctx.createDynamicsCompressor(); const v = ctx.createGain(); v.gain.value = .8; saida.connect(v).connect(ctx.destination);
    const n = ctx.sampleRate * 3; ruidoBuf = ctx.createBuffer(1, n, ctx.sampleRate); const d = ruidoBuf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const r = ctx.createBuffer(2, ctx.sampleRate * 2.6, ctx.sampleRate); for (let c = 0; c < 2; c++) { const e = r.getChannelData(c); for (let i = 0; i < e.length; i++) e[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / e.length, 3.2); }
    eco = ctx.createConvolver(); eco.buffer = r; const g = ctx.createGain(); g.gain.value = .35; eco.connect(g).connect(saida);
    return ctx;
}
const ganho = (v = 0) => { const g = ctx.createGain(); g.gain.value = v; return g; };
const filtro = (t, f, q = 1) => { const b = ctx.createBiquadFilter(); b.type = t; b.frequency.value = f; b.Q.value = q; return b; };
const ruido = () => { const s = ctx.createBufferSource(); s.buffer = ruidoBuf; s.loop = true; s.start(0, Math.random() * 2); return s; };
const vale = () => som.ligado && ctx && ctx.state === 'running';

som.liga = async (sim) => { som.ligado = sim; if (sim) { inicia(); await ctx.resume(); if (som.cena) som.ambiente(som.cena); } else if (ctx) { cala(); await ctx.suspend(); } };
function cala() { if (!amb) return; const a = amb; amb = null; clearInterval(a.i); a.g.gain.setTargetAtTime(0, ctx.currentTime, .4); setTimeout(() => a.f.forEach((s) => { try { s.stop(); } catch { /* já parou */ } }), 1800); }

const AMB = { mata: [[420, .05], [2600, .018]], vento: [[260, .10], [700, .03]], mar: [[120, .30], [340, .05]], voo: [[300, .16], [1100, .05]], sala: [[90, .05]], espaco: [[55, .22]] };
som.ambiente = (tipo) => {
    som.cena = tipo; if (!vale()) return; cala();
    const g = ganho(0); g.connect(saida); g.gain.setTargetAtTime(1, ctx.currentTime, 1.2); const f = [];
    for (const [fr, v] of AMB[tipo] || AMB.sala) { const s = ruido(), b = filtro(fr > 1500 ? 'bandpass' : 'lowpass', fr, .6), a = ganho(v), l = ctx.createOscillator(), lg = ganho(v * .45); l.frequency.value = .07 + Math.random() * .12; l.connect(lg).connect(a.gain); l.start(); s.connect(b).connect(a).connect(g); f.push(s, l); }
    const i = setInterval(() => { if (!vale() || document.hidden) return; if (tipo === 'mata' && Math.random() < .5) grilo(g); if (tipo === 'mar' && Math.random() < .4) bolhas(g); }, 1700);
    amb = { g, f, i };
};
function grilo(d) { const t = ctx.currentTime, f0 = 1500 + Math.random() * 2200, o = ctx.createOscillator(), g = ganho(0), p = ctx.createStereoPanner(); p.pan.value = Math.random() * 1.6 - .8; const n = 2 + (Math.random() * 5 | 0); for (let i = 0; i < n; i++) { const a = t + i * .13; o.frequency.setValueAtTime(f0 * (1 + Math.random() * .2), a); o.frequency.exponentialRampToValueAtTime(f0 * .8, a + .09); g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(.018, a + .02); g.gain.linearRampToValueAtTime(0, a + .1); } o.connect(g).connect(p); p.connect(d); g.connect(eco); o.start(t); o.stop(t + n * .13 + .1); }
function bolhas(d) { const t = ctx.currentTime; for (let i = 0; i < 7; i++) { const a = t + i * .07 + Math.random() * .05, o = ctx.createOscillator(), g = ganho(0); o.frequency.setValueAtTime(280 + Math.random() * 500, a); o.frequency.exponentialRampToValueAtTime(900 + Math.random() * 700, a + .07); g.gain.setValueAtTime(.03, a); g.gain.exponentialRampToValueAtTime(.0005, a + .08); o.connect(g).connect(d); o.start(a); o.stop(a + .1); } }

/** @param m massa em quilos: animais maiores pisam mais grave e mais forte. */
som.passo = (m) => {
    if (!vale() || m < 60) return; const t = ctx.currentTime, k = Math.min(Math.log10(m) / 4.6, 1), o = ctx.createOscillator(), g = ganho(.75 * k * k), n = ruido(), b = filtro('lowpass', 260), h = ganho(.22 * k);
    o.frequency.setValueAtTime(75 - 28 * k, t); o.frequency.exponentialRampToValueAtTime(24, t + .28); g.gain.exponentialRampToValueAtTime(.001, t + .38); h.gain.exponentialRampToValueAtTime(.001, t + .16); o.connect(g).connect(saida); n.connect(b).connect(h).connect(saida); g.connect(eco); o.start(t); o.stop(t + .4); n.stop(t + .2);
};

/**
 * Vocalização. 'real': som de boca fechada, grave e ressonante, como crocodilos e avestruzes (hipótese de Riede e colegas, 2016).
 * 'cinema': rugido aberto, com distorção e várias vozes, no estilo das telas.
 */
som.voz = (massa, modo = 'cinema', agudo = 0) => {
    if (!vale()) return; const t = ctx.currentTime, f0 = Math.max(26, 520 * Math.pow(massa, -.29)) * (1 + agudo), real = modo === 'real', dur = real ? 2.6 : 2.3, sai = ganho(0); sai.connect(saida); sai.connect(eco);
    sai.gain.setValueAtTime(0, t); sai.gain.linearRampToValueAtTime(real ? .8 : .5, t + (real ? .5 : .22)); sai.gain.setValueAtTime(real ? .8 : .5, t + dur * .55); sai.gain.exponentialRampToValueAtTime(.001, t + dur);
    if (real) { for (const [h, v] of [[1, .7], [2, .35], [3, .1]]) { const o = ctx.createOscillator(), g = ganho(v), l = ctx.createOscillator(), lg = ganho(.45 * v); o.type = 'sine'; o.frequency.setValueAtTime(f0 * h, t); o.frequency.linearRampToValueAtTime(f0 * h * .82, t + dur); l.frequency.value = 11; l.connect(lg).connect(g.gain); o.connect(g).connect(sai); o.start(t); l.start(t); o.stop(t + dur); l.stop(t + dur); } return; }
    const w = ctx.createWaveShaper(), c = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; c[i] = Math.tanh(x * 5) * .8; } w.curve = c; const f1 = filtro('bandpass', f0 * 6, 1.6), f2 = filtro('bandpass', f0 * 15, 2.2), f3 = filtro('lowpass', 3800); for (const [f, a] of [[f1, 6], [f2, 15]]) { f.frequency.setValueAtTime(f0 * a * .7, t); f.frequency.linearRampToValueAtTime(f0 * a * 1.35, t + .5); f.frequency.linearRampToValueAtTime(f0 * a * .6, t + dur); w.connect(f).connect(f3); } f3.connect(sai);
    for (const [h, v] of [[1, .5], [1.007, .4], [2.02, .28], [3.51, .18], [5.4, .1]]) { const o = ctx.createOscillator(), g = ganho(v), m = ctx.createOscillator(), mg = ganho(f0 * h * .2); o.type = 'sawtooth'; o.frequency.setValueAtTime(f0 * h * 1.5, t); o.frequency.linearRampToValueAtTime(f0 * h * 2.1, t + .35); o.frequency.exponentialRampToValueAtTime(f0 * h * .9, t + dur); m.frequency.value = 23 + h * 9; m.connect(mg).connect(o.frequency); o.connect(g).connect(w); o.start(t); m.start(t); o.stop(t + dur); m.stop(t + dur); }
    const n = ruido(), ng = ganho(.35), nb = filtro('bandpass', 900, .7); nb.frequency.linearRampToValueAtTime(1700, t + .4); nb.frequency.linearRampToValueAtTime(500, t + dur); n.connect(nb).connect(ng).connect(f3); n.stop(t + dur);
};
som.toque = (f = 620, v = .05) => { if (!vale()) return; const t = ctx.currentTime, o = ctx.createOscillator(), g = ganho(v); o.type = 'triangle'; o.frequency.value = f; g.gain.exponentialRampToValueAtTime(.0005, t + .12); o.connect(g).connect(saida); o.start(t); o.stop(t + .13); };
som.obturador = () => { if (!vale()) return; for (const d of [0, .09]) { const t = ctx.currentTime + d, n = ruido(), b = filtro('highpass', 2200), g = ganho(0); g.gain.setValueAtTime(.35, t); g.gain.exponentialRampToValueAtTime(.001, t + .045); n.connect(b).connect(g).connect(saida); n.stop(t + .06); } };
som.quebra = (k = 1) => { if (!vale()) return; for (let i = 0; i < 6; i++) { const t = ctx.currentTime + Math.random() * .18, n = ruido(), b = filtro('bandpass', 1600 + Math.random() * 3600, 4), g = ganho(0); g.gain.setValueAtTime(.4 * k, t); g.gain.exponentialRampToValueAtTime(.001, t + .05); n.connect(b).connect(g).connect(saida); n.stop(t + .07); } };
som.explosao = () => { if (!vale()) return; const t = ctx.currentTime, n = ruido(), b = filtro('lowpass', 900), g = ganho(0); g.gain.linearRampToValueAtTime(.9, t + .05); g.gain.exponentialRampToValueAtTime(.001, t + 5); b.frequency.exponentialRampToValueAtTime(40, t + 4.5); n.connect(b).connect(g).connect(saida); g.connect(eco); n.stop(t + 5.1); };
let heli; som.helicoptero = (sim) => { if (heli) { const h = heli; heli = null; h.g.gain.setTargetAtTime(0, ctx.currentTime, .5); setTimeout(() => { h.n.stop(); h.l.stop(); }, 2500); } if (!sim || !vale()) return; const n = ruido(), b = filtro('lowpass', 420), a = ganho(.4), l = ctx.createOscillator(), lg = ganho(.4), g = ganho(0); l.type = 'sawtooth'; l.frequency.value = 11; l.connect(lg).connect(a.gain); n.connect(b).connect(a).connect(g).connect(saida); g.gain.setTargetAtTime(.5, ctx.currentTime, .8); l.start(); heli = { n, l, g }; };

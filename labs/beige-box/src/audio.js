// Todo o som do quarto é sintetizado: objetos, ambiente, modem e as cinco faixas do MIX 2004.
import { TRACKS } from './catalog.js?v=1';

const hz = m => 440 * 2 ** ((m - 69) / 12);
const N = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const nota = s => { const m = /^([a-g])([#b]?)(\d)$/.exec(s); return 12 * (+m[3] + 1) + N[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); };
const linha = s => s.trim().split(/\s+/).map(x => x === '.' ? null : x === '-' ? '-' : nota(x));
const acorde = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], M7: [0, 4, 7, 11], m7: [0, 3, 7, 10], sus: [0, 5, 7], 5: [0, 7, 12] };
const acordes = s => s.trim().split(/\s+/).map(x => { const m = /^([a-g][#b]?)(.*)$/.exec(x); return { r: nota(m[1] + '2'), i: acorde[m[2]] }; });

// Cada compasso tem 16 passos. `forma` diz quais camadas entram em cada bloco de 4 compassos.
const MUSICAS = {
    verao: {
        bpm: 118, swing: .12, som: 'verao', ac: acordes('g em c d g em c d'), ac2: acordes('c d g em c d g g'),
        a: linha('b4 - . d5 - . b4 . a4 - g4 - . . . . g4 - . b4 - . a4 . g4 - e4 - . . . . e4 . g4 . a4 - . b4 - . a4 - g4 - . . a4 - - . b4 - . a4 - . . . . . . .'),
        b: linha('e5 - . e5 - d5 . c5 - - . . e5 . d5 . f#5 - . e5 - d5 . a4 - - . . . . . . d5 - . d5 - b4 . g4 - - . . a4 . b4 . b4 - a4 - g4 - - - . . . . . . . .'),
        forma: ['bg', 'bgdA', 'bgdA', 'bgdB', 'bgdA', 'bgdB', 'bgdB', 'gA'], bat: { k: 'x.......x.x.....', s: '....x.......x...', h: 'x.xxx.xxx.xxx.xx' }
    },
    pulso: {
        bpm: 136, som: 'pulso', ac: acordes('am f c g am f c g'), ac2: acordes('f g am am f g c e'),
        a: linha('a4 . a4 c5 . a4 . e5 . e5 . d5 c5 . d5 . a4 . a4 c5 . a4 . f5 . f5 . e5 d5 . c5 . g4 . g4 c5 . g4 . e5 . e5 . d5 c5 . d5 . b4 . b4 d5 . b4 . g5 . g5 . f5 d5 . b4 .'),
        b: linha('a5 - - - - - g5 - f5 - - - g5 - - - e5 - - - - - d5 - c5 - - - d5 - - - f5 - - - - - e5 - d5 - - - e5 - - - c5 - - - b4 - - - g#4 - - - b4 - - -'),
        forma: ['r', 'rb', 'rbdA', 'rbdA', 'rB', 'rbdB', 'rbdAB', 'rbdA'], bat: { k: 'x...x...x...x...', s: '....x.......x...', h: '..x...x...x...x.' }
    },
    garagem: {
        bpm: 162, som: 'garagem', ac: acordes('e5 g5 a5 c5 e5 g5 a5 b5'), ac2: acordes('c5 d5 e5 e5 c5 d5 g5 b5'),
        a: linha('e4 . e4 . g4 . e4 . d4 - e4 - . . . . g4 . g4 . b4 . g4 . a4 - g4 - . . . . a4 . a4 . c5 . a4 . g4 - a4 - . . . . c5 - b4 - g4 - f#4 - e4 - - - . . . .'),
        b: linha('g4 - - - e4 - g4 - a4 - - - f#4 - a4 - b4 - - - - - - - g4 - a4 - b4 - - - c5 - - - b4 - a4 - a4 - - - f#4 - a4 - b4 - - - d5 - - - b4 - - - - - - -'),
        forma: ['g', 'gbd', 'gbdA', 'gbdB', 'gbdA', 'gbdB', 'bd', 'gbdB', 'gbdB'], bat: { k: 'x..x..x.x..x....', s: '....x.......x..x', h: 'x.x.x.x.x.x.x.x.' }
    },
    chuva: {
        bpm: 84, som: 'chuva', ac: acordes('dm7 bbM7 f csus dm7 bbM7 f c'), ac2: acordes('bbM7 c am7 dm7 bbM7 c f f'),
        a: linha('a4 - - - f4 - g4 - a4 - - - . . . . d5 - - - c5 - a4 - f4 - - - . . . . a4 - - - g4 - f4 - c5 - - - . . . . g4 - - - f4 - e4 - g4 - - - . . . .'),
        b: linha('d5 - - - f5 - - - e5 - d5 - c5 - - - e5 - - - g5 - - - f5 - e5 - d5 - - - c5 - - - e5 - - - d5 - c5 - a4 - - - f4 - - - g4 - - - a4 - - - - - - -'),
        forma: ['p', 'pg', 'pgbA', 'pgbdA', 'pgbdB', 'pgA', 'pgbdB'], bat: { k: 'x.........x.....', s: '........x.......', h: 'x.x.x.x.x.x.x.xx' }
    },
    fliper: {
        bpm: 150, som: 'fliper', ac: acordes('c g am f c g f g'), ac2: acordes('am f c g am f g g'),
        a: linha('c5 e5 g5 e5 c6 . g5 . e5 g5 e5 c5 d5 . . . b4 d5 g5 d5 b5 . g5 . d5 g5 d5 b4 c5 . . . a4 c5 e5 c5 a5 . e5 . c5 e5 c5 a4 b4 . . . f5 . a5 . c6 . a5 . g5 . f5 . d5 . . .'),
        b: linha('a5 - - e5 - - a5 - g5 - - e5 - - c5 - f5 - - c5 - - f5 - e5 - - d5 - - c5 - e5 - - g5 - - c6 - b5 - - g5 - - e5 - d5 - - g5 - - b5 - d6 - - - . . . .'),
        forma: ['bA', 'bdA', 'bdA', 'bdB', 'bdA', 'bdB', 'dA', 'bdB', 'bdA'], bat: { k: 'x...x...x..xx...', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' }
    }
};
for (const t of TRACKS) { const m = MUSICAS[t.id]; m.passo = 60 / m.bpm / 4; m.total = t.secs; }

export class Audio {
    constructor() {
        this.ctx = null;
        this.mudo = false;
        this.volume = .8;
        this.musica = { id: null, playing: false, pos: 0, onde: 'pc' };
        this.fita = null;
        this.loops = {};
    }

    // só depois de um gesto do usuário
    acorda() {
        if (!this.ctx) this.monta();
        if (this.ctx && this.ctx.state !== 'running') this.ctx.resume?.();
    }

    monta() {
        const C = window.AudioContext || window.webkitAudioContext;
        if (!C) return;
        const c = this.ctx = new C({ latencyHint: 'interactive' });
        const comp = c.createDynamicsCompressor();
        comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = .004; comp.release.value = .18;
        this.master = c.createGain();
        this.master.gain.value = this.mudo ? 0 : .9;
        comp.connect(this.master).connect(c.destination);
        this.saida = comp;
        const n = c.sampleRate, ir = c.createBuffer(2, n * .5, n);
        for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); let l = 0; for (let i = 0; i < d.length; i++) { l += ((Math.random() * 2 - 1) - l) * .55; d[i] = l * Math.exp(-i / n * 11) * (i < n * .004 ? 0 : 1); } }
        const rev = c.createConvolver(); rev.buffer = ir;
        this.sala = c.createGain(); this.sala.gain.value = .32;
        this.sala.connect(rev).connect(comp);
        const r = this.ruido = c.createBuffer(1, n * 2, n), d = r.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        this.barramentoMusica();
        this.ambiente(this.noite);
    }

    get t() { return this.ctx.currentTime; }
    setMudo(m) { this.mudo = m; if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : .9, this.t, .03); }

    // saída localizada: pan -1..1, distância abafa e manda mais para a sala
    lugar(pan = 0, longe = .2) {
        const c = this.ctx, g = c.createGain(), f = c.createBiquadFilter(), s = c.createGain();
        f.type = 'lowpass'; f.frequency.value = 15000 * (1 - longe * .7);
        s.gain.value = longe;
        let o = f;
        if (c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; f.connect(p); o = p; }
        g.connect(f); o.connect(this.saida); o.connect(s); s.connect(this.sala);
        return g;
    }

    tom(out, f, t, d, { tipo = 'sine', g = .2, a = .003, para, ate = d * .9, q } = {}) {
        const c = this.ctx, o = c.createOscillator(), e = c.createGain();
        o.type = tipo; o.frequency.setValueAtTime(f, t);
        if (para) o.frequency.exponentialRampToValueAtTime(Math.max(12, para), t + ate);
        e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + a); e.gain.exponentialRampToValueAtTime(.0004, t + d);
        let n = o;
        if (q) { const l = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = q; o.connect(l); n = l; }
        n.connect(e).connect(out);
        o.start(t); o.stop(t + d + .02);
        return o;
    }

    sopro(out, t, d, { f = 2000, q = 1, g = .2, tipo = 'bandpass', a = .002, para } = {}) {
        const c = this.ctx, s = c.createBufferSource(), l = c.createBiquadFilter(), e = c.createGain();
        s.buffer = this.ruido; s.loop = true;
        l.type = tipo; l.Q.value = q; l.frequency.setValueAtTime(f, t);
        if (para) l.frequency.exponentialRampToValueAtTime(para, t + d);
        e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + a); e.gain.exponentialRampToValueAtTime(.0004, t + d);
        s.connect(l).connect(e).connect(out);
        s.start(t, Math.random() * 1.6); s.stop(t + d + .02);
    }

    // corda dedilhada (Karplus-Strong), guardada por nota
    corda(out, m, t, g = .3, d = 1.6, brilho = .5) {
        const c = this.ctx, k = `${Math.round(m)}|${brilho}`;
        this.cordas ||= new Map();
        let b = this.cordas.get(k);
        if (!b) {
            const sr = c.sampleRate, p = Math.max(2, Math.round(sr / hz(m))), len = sr * 1.8 | 0;
            b = c.createBuffer(1, len, sr);
            const o = b.getChannelData(0), anel = new Float32Array(p);
            let l = 0; for (let i = 0; i < p; i++) { l += ((Math.random() * 2 - 1) - l) * (.3 + brilho * .6); anel[i] = l; }
            for (let i = 0, j = 0; i < len; i++) { const q = (j + 1) % p; o[i] = anel[j]; anel[j] = (anel[j] * (.5 + brilho * .12) + anel[q] * (.5 - brilho * .12)) * .9965; j = q; }
            this.cordas.set(k, b);
        }
        const s = c.createBufferSource(), e = c.createGain();
        s.buffer = b; e.gain.setValueAtTime(g, t); e.gain.setValueAtTime(g, t + d * .7); e.gain.linearRampToValueAtTime(0, t + d);
        s.connect(e).connect(out); s.start(t); s.stop(t + d + .02);
    }

    // ---------------------------------------------------------------- efeitos
    som(nome, op = {}) {
        if (!this.ctx || document.hidden || (this.mudo && nome !== 'static' && nome !== 'engine')) return;
        const f = EFEITOS[nome];
        if (f) f(this, this.t + .004, op);
    }

    // ruídos contínuos: nível 0..1
    loop(nome, nivel, op) {
        if (!this.ctx) return;
        let l = this.loops[nome];
        if (!l) { if (!nivel) return; l = this.loops[nome] = LOOPS[nome](this); }
        l.g.gain.setTargetAtTime(nivel * l.max, this.t, op?.tau ?? .12);
        l.set?.(op || {}, this.t);
    }

    ambiente(noite) {
        this.noite = noite;
        if (!this.ctx) return;
        this.loop('rua', noite ? .35 : 1, { tau: 1 });
        this.loop('grilo', noite ? 1 : 0, { tau: 1 });
        clearTimeout(this.pio);
        const canta = () => {
            this.pio = setTimeout(canta, 2500 + Math.random() * 9000);
            if (document.hidden || this.mudo) return;
            const t = this.t + .05, o = this.lugar(-.7, .85);
            if (this.noite) { if (Math.random() < .3) for (let i = 0; i < 2 + Math.random() * 3; i++) { this.tom(o, 420, t + i * .32, .13, { tipo: 'sawtooth', g: .012, para: 260, q: 900 }); } return; }
            const f = 2600 + Math.random() * 1600, n = 2 + Math.random() * 5 | 0;
            for (let i = 0; i < n; i++) this.tom(o, f * (1 + .1 * Math.sin(i * 2.1)), t + i * .13, .09, { g: .014, para: f * (Math.random() < .5 ? 1.25 : .82) });
        };
        this.pio = setTimeout(canta, 1500);
    }

    notas(seq) {
        if (!this.ctx) return;
        if (this.bip) { this.bip.gain.cancelScheduledValues(0); this.bip.gain.setTargetAtTime(0, this.t, .01); this.bip = null; }
        if (!seq.length || this.mudo) return;
        const o = this.lugar(.4, .15); this.bip = o; o.gain.value = .5;
        let t = this.t + .02;
        for (const [f, ms] of seq) { if (f > 0) { this.tom(o, f, t, ms / 1000, { tipo: 'square', g: .07, q: 5200 }); this.tom(o, f * 2, t, ms / 1000, { g: .02 }); } t += ms / 1000; }
    }

    // ----------------------------------------------------------------- música
    barramentoMusica() {
        const c = this.ctx;
        this.mus = c.createGain(); this.mus.gain.value = 0;
        this.eqA = c.createBiquadFilter(); this.eqA.type = 'highpass';
        this.eqB = c.createBiquadFilter(); this.eqB.type = 'lowpass';
        this.eqC = c.createBiquadFilter(); this.eqC.type = 'peaking';
        this.an = c.createAnalyser(); this.an.fftSize = 1024; this.an.smoothingTimeConstant = .72;
        this.esp = new Uint8Array(this.an.frequencyBinCount);
        this.mus.connect(this.an);
        this.mus.connect(this.eqA).connect(this.eqB).connect(this.eqC);
        this.pan = c.createStereoPanner ? c.createStereoPanner() : c.createGain();
        this.eqC.connect(this.pan).connect(this.saida);
        const s = c.createGain(); s.gain.value = .35; this.musSala = s;
        this.pan.connect(s).connect(this.sala);
        const dist = c.createWaveShaper(), cv = new Float32Array(1024);
        for (let i = 0; i < 1024; i++) { const x = i / 512 - 1; cv[i] = Math.tanh(x * 7) * .8; }
        dist.curve = cv; dist.oversample = '2x';
        const cab = c.createBiquadFilter(); cab.type = 'lowpass'; cab.frequency.value = 3400;
        const cab2 = c.createBiquadFilter(); cab2.type = 'peaking'; cab2.frequency.value = 900; cab2.gain.value = 5;
        dist.connect(cab).connect(cab2).connect(this.mus);
        this.drive = dist;
        const eco = c.createDelay(1), fb = c.createGain(), eg = c.createGain();
        eco.delayTime.value = .33; fb.gain.value = .34; eg.gain.value = .28;
        eco.connect(fb).connect(eco); eco.connect(eg).connect(this.mus);
        this.eco = eco;
        this.onde('pc');
    }

    // timbre de quem toca: caixinhas do PC, boombox, fone do MP3 ou alto-falante da TV
    onde(l) {
        this.musica.onde = l;
        if (!this.ctx) return;
        const [hp, lp, f, g, pan, sala] = { pc: [70, 15000, 2600, 2, 0, .25], som: [95, 9000, 160, 7, .55, .75], mp3: [320, 9000, 3200, 8, .25, .05], tv: [170, 6500, 1400, 4, .6, .5] }[l];
        this.eqA.frequency.value = hp; this.eqB.frequency.value = lp; this.eqC.frequency.value = f; this.eqC.gain.value = g; this.musSala.gain.value = sala;
        if (this.pan.pan) this.pan.pan.value = pan;
    }

    toca(id, pos = 0, onde) {
        const m = this.musica;
        if (onde) this.onde(onde);
        this.corta();
        m.id = id; m.pos = pos; m.playing = true;
        const M = MUSICAS[id];
        if (!this.ctx) { m.t0 = performance.now() / 1000 - pos; return; }
        this.mus.gain.cancelScheduledValues(0);
        this.mus.gain.setTargetAtTime(this.ganhoMusica(), this.t, .02);
        this.eco.delayTime.value = Math.min(.9, M.passo * 3);
        this.fita = { M, prox: Math.ceil(pos / M.passo), t0: this.t + .08 - pos };
        clearInterval(this.tique);
        this.tique = setInterval(() => this.agenda(), 60);
        this.agenda();
    }

    ganhoMusica() { return .62 * this.volume ** 1.4 * ({ mp3: .35, tv: .55 }[this.musica.onde] || 1); }
    setVolume(v) { this.volume = v; if (this.ctx && this.musica.playing) this.mus.gain.setTargetAtTime(this.ganhoMusica(), this.t, .05); }

    corta() {
        clearInterval(this.tique);
        this.fita = null;
        if (this.ctx) { this.mus.gain.cancelScheduledValues(0); this.mus.gain.setTargetAtTime(0, this.t, .03); }
        this.musica.playing = false;
    }

    pausa() { this.musica.pos = this.posicao(); this.corta(); }
    para() { this.corta(); this.musica.pos = 0; }
    posicao() {
        const m = this.musica;
        if (!m.playing || !this.ctx) return m.pos;
        return Math.min(MUSICAS[m.id].total, Math.max(0, this.t - this.fita.t0));
    }

    agenda() {
        const f = this.fita;
        if (!f) return;
        const { M } = f, fim = Math.floor(M.total / M.passo);
        if (this.t - f.t0 > (f.prox + 3) * M.passo) f.prox = Math.ceil((this.t - f.t0) / M.passo) + 1; // aba voltou do fundo
        while (f.prox < fim && f.t0 + f.prox * M.passo < this.t + .22) {
            const i = f.prox++;
            this.passo(M, i, f.t0 + i * M.passo + (i % 2 ? (M.swing || 0) * M.passo : 0), fim);
        }
    }

    passo(M, i, t, fim) {
        const comp = i >> 4, s = i % 16, bloco = Math.min(M.forma.length - 1, comp >> 2), F = M.forma[bloco], out = this.mus, P = M.passo;
        const B = F.includes('B'), ac = (B ? M.ac2 : M.ac)[comp % 8], pos64 = i % 64, som = M.som;
        const dura = L => { let n = 1; while (n < 16 && L[(pos64 + n) % 64] === '-' && pos64 + n < 64) n++; return n * P; };
        if (i > fim - 16) { if (i === fim - 15) this.corda(out, ac.r + 12, t, .4, 1.7, .4); return; }
        if (F.includes('d')) {
            const b = M.bat, vira = comp % 4 === 3 && s >= 12, forte = som === 'garagem' ? 1.15 : som === 'chuva' ? .6 : 1;
            if (b.k[s] === 'x') { this.tom(out, som === 'fliper' ? 170 : 125, t, .2, { g: .62 * forte, para: 42, ate: .1 }); this.sopro(out, t, .012, { f: 2400, g: .12 }); }
            if (b.s[s] === 'x' || vira) { this.sopro(out, t, som === 'fliper' ? .09 : .17, { f: 1900, q: .5, g: .32 * forte, tipo: som === 'pulso' ? 'highpass' : 'bandpass' }); this.tom(out, vira ? 240 - (s - 12) * 34 : 195, t, .11, { tipo: 'triangle', g: .26 * forte, para: 120 }); }
            if (b.h[s] === 'x') this.sopro(out, t, s % 4 === 2 ? .09 : .035, { f: 8800, q: .8, g: (s % 4 ? .07 : .11) * forte, tipo: 'highpass' });
            if (comp % 8 === 0 && s === 0) this.sopro(out, t, 1.1, { f: 6200, q: .4, g: .15 * forte, tipo: 'highpass' });
        }
        if (F.includes('b')) {
            const pad = { verao: 'x..x..x.x..x..x.', pulso: '..x...x...x...x.', garagem: 'x.x.x.x.x.x.x.x.', chuva: 'x.....x.x.......', fliper: 'x.x.x.x.x.x.x.x.' }[som];
            if (pad[s] === 'x') { const alt = som === 'fliper' ? (s % 4 === 2 ? 12 : 0) : som === 'verao' && s === 6 ? 7 : 0; this.tom(out, hz(ac.r + alt), t, P * (som === 'chuva' ? 5 : 1.9), { tipo: som === 'fliper' ? 'triangle' : 'sawtooth', g: som === 'fliper' ? .3 : .27, q: som === 'garagem' ? 900 : 620 }); }
        }
        if (F.includes('g')) {
            if (som === 'verao' && 'x..x..x..x.xx.x.'[s] === 'x') ac.i.forEach((n, k) => this.corda(out, ac.r + 24 + n, t + (s % 4 ? k : 2 - k) * .009, .15, .5, .7));
            if (som === 'garagem' && s % 2 === 0) { const ab = s % 8 === 0 ? 2.2 : .8; ac.i.forEach(n => this.tom(this.drive, hz(ac.r + n), t, P * 1.9 * ab, { tipo: 'sawtooth', g: s % 8 === 0 ? .20 : .12, a: .002 })); }
            if (som === 'chuva' && s % 2 === 0) { const l = [...ac.i, 12, 16, 12, ac.i[2], ac.i[1]], n = l[(s / 2) % l.length]; this.corda(out, ac.r + 24 + n, t, .17, 1.7, .35); this.corda(this.eco, ac.r + 24 + n, t, .08, 1.2, .3); }
        }
        if (F.includes('p') && s === 0) ac.i.forEach((n, k) => { for (const d of [-.06, .06]) this.tom(out, hz(ac.r + 12 + n + d), t, P * 17, { tipo: 'sawtooth', g: .028, a: P * 5, q: 900 + 160 * k }); });
        if (F.includes('r')) { const l = [0, 7, 12, ac.i[1] + 12, 7, 12, 19, ac.i[1] + 12], n = l[s % 8], ab = 700 + 2600 * (.5 - .5 * Math.cos(i / 128 * Math.PI)); this.tom(out, hz(ac.r + 24 + n), t, P * 1.3, { tipo: 'sawtooth', g: .10, q: ab }); if (s % 4 === 2) for (const n2 of ac.i) this.tom(out, hz(ac.r + 24 + n2), t, P * 1.6, { tipo: 'sawtooth', g: .055, q: 2600 }); }
        const L = B ? M.b : F.includes('A') ? M.a : null;
        if (L && typeof L[pos64] === 'number') {
            const m = L[pos64], d = dura(L), f = hz(m);
            if (som === 'fliper') { this.tom(out, f, t, d * .95, { tipo: 'square', g: .10 }); this.tom(this.eco, f, t, d * .8, { tipo: 'square', g: .05 }); if (s % 2 === 0) this.tom(out, hz(ac.r + 24 + ac.i[(s / 2) % ac.i.length]), t, P, { tipo: 'square', g: .035 }); }
            else if (som === 'pulso') { for (const k of [-.09, 0, .09]) this.tom(out, hz(m + k), t, d * 1.05, { tipo: 'sawtooth', g: .058, q: 3800 }); this.tom(this.eco, f, t, d, { tipo: 'sawtooth', g: .06, q: 2600 }); }
            else if (som === 'garagem') this.tom(this.drive, f, t, d, { tipo: 'square', g: .13, a: .004 });
            else if (som === 'verao') { this.corda(out, m + 12, t, .34, Math.min(1.7, d + .5), .85); this.tom(out, f, t, d, { tipo: 'triangle', g: .15, a: .012 }); }
            else { const o = this.tom(out, f, t, d * 1.1, { tipo: 'triangle', g: .19, a: .04 }); o.detune.setValueAtTime(-30, t); o.detune.linearRampToValueAtTime(0, t + .09); this.tom(this.eco, f, t, d, { g: .10, a: .03 }); }
        }
    }

    espectro() {
        if (!this.ctx || !this.musica.playing) return null;
        this.an.getByteFrequencyData(this.esp);
        return this.esp;
    }

    // pulso 0..1 da batida, para a TV
    batida() {
        const m = this.musica;
        if (!m.playing) return null;
        const p = this.posicao() * MUSICAS[m.id].bpm / 60;
        return p - Math.floor(p);
    }
}

const ding = (A, o, t, seq, g = .12, tipo = 'sine') => seq.forEach(([m, d, l]) => { A.tom(o, hz(m), t + d, l, { g, tipo }); A.tom(o, hz(m) * 2, t + d, l * .6, { g: g * .3 }); });
const clac = (A, o, t, f = 2600, g = .16) => { A.sopro(o, t, .018, { f, q: 1.2, g }); A.tom(o, f * .11, t, .03, { g: g * .6, para: f * .05 }); };

const EFEITOS = {
    // Nexus XP
    startup: (A, t) => { const o = A.lugar(0, .35); [[51, 0], [58, .02], [63, .22], [67, .42], [70, .62], [75, .86], [79, 1.12]].forEach(([m, d]) => { for (const k of [-.05, .05]) A.tom(o, hz(m + k), t + d, 3.2 - d, { tipo: 'triangle', g: .055, a: .05 }); }); A.tom(o, hz(87), t + 1.3, 2, { g: .035, a: .1 }); },
    shutdown: (A, t) => { const o = A.lugar(0, .35); [[79, 0], [75, .2], [70, .42], [63, .7]].forEach(([m, d]) => A.tom(o, hz(m), t + d, 1.9 - d * .6, { tipo: 'triangle', g: .09, a: .03 })); },
    click: (A, t) => clac(A, A.lugar(.1, .05), t, 3800, .05),
    error: (A, t) => ding(A, A.lugar(0, .2), t, [[56, 0, .35], [52, .1, .5]], .16, 'triangle'),
    ding: (A, t) => ding(A, A.lugar(0, .2), t, [[76, 0, .5], [83, .06, .6]], .1),
    notify: (A, t) => ding(A, A.lugar(0, .2), t, [[79, 0, .2], [84, .11, .4]], .1),
    msgIn: (A, t) => ding(A, A.lugar(0, .2), t, [[74, 0, .16], [81, .09, .3]], .13),
    msgOut: (A, t) => ding(A, A.lugar(0, .2), t, [[81, 0, .1], [76, .06, .14]], .06),
    nudge: (A, t) => { const o = A.lugar(0, .2); for (let i = 0; i < 9; i++) A.tom(o, 210 + (i % 2) * 70, t + i * .055, .06, { tipo: 'square', g: .09, q: 1400 }); ding(A, o, t, [[69, 0, .3], [73, .12, .3], [76, .24, .4]], .06); },
    signIn: (A, t) => ding(A, A.lugar(0, .25), t, [[67, 0, .2], [72, .12, .2], [79, .24, .5]], .1),
    mailIn: (A, t) => ding(A, A.lugar(0, .25), t, [[72, 0, .25], [76, .14, .25], [79, .28, .3], [84, .42, .7]], .1),
    trash: (A, t) => { const o = A.lugar(0, .15); for (let i = 0; i < 9; i++) A.sopro(o, t + i * .028 + Math.random() * .02, .05, { f: 2500 + Math.random() * 3500, g: .11 }); },
    minimize: (A, t) => A.sopro(A.lugar(0, .1), t, .13, { f: 3200, para: 700, g: .05 }),
    uhoh: (A, t) => { const o = A.lugar(0, .2); A.tom(o, 392, t, .16, { tipo: 'triangle', g: .22, para: 420 }); A.tom(o, 330, t + .2, .26, { tipo: 'triangle', g: .22, para: 262 }); },
    bsod: (A, t) => { const o = A.lugar(0, .1); for (let i = 0; i < 12; i++) A.tom(o, 233, t + i * .09, .06, { tipo: 'square', g: .10 }); },
    bomb: (A, t) => { const o = A.lugar(0, .3); A.sopro(o, t, .9, { f: 700, para: 60, g: .5, tipo: 'lowpass' }); A.tom(o, 110, t, .5, { g: .4, para: 30 }); },
    win: (A, t) => ding(A, A.lugar(0, .25), t, [[72, 0, .14], [76, .11, .14], [79, .22, .14], [84, .33, .6]], .12, 'square'),
    shoot: (A, t) => { const o = A.lugar(0, .15); A.sopro(o, t, .16, { f: 1500, para: 260, g: .4, q: .6 }); A.tom(o, 220, t, .1, { tipo: 'square', g: .16, para: 60 }); },
    hurt: (A, t) => A.tom(A.lugar(0, .15), 200, t, .22, { tipo: 'sawtooth', g: .18, para: 80, q: 1200 }),
    pickup: (A, t) => ding(A, A.lugar(0, .15), t, [[79, 0, .08], [86, .07, .16]], .1, 'square'),
    step: (A, t) => A.sopro(A.lugar(0, .1), t, .07, { f: 260, g: .16, tipo: 'lowpass' }),
    door: (A, t) => { const o = A.lugar(0, .25); A.sopro(o, t, .4, { f: 300, para: 900, g: .16, q: 3 }); A.tom(o, 70, t + .36, .16, { g: .25, para: 45 }); },
    dialTones: (A, t) => {
        const o = A.lugar(.35, .1); A.tom(o, 425, t, .7, { g: .07 });
        [...'40028922'].forEach((k, i) => { const r = [697, 770, 852, 941][k === '0' ? 3 : (k - 1) / 3 | 0], c = [1209, 1336, 1477][k === '0' ? 1 : (k - 1) % 3]; A.tom(o, r, t + .8 + i * .13, .09, { g: .08 }); A.tom(o, c, t + .8 + i * .13, .09, { g: .08 }); });
    },
    modemHandshake: (A, t) => {
        const o = A.lugar(.35, .1); o.gain.value = .8; A.hs = o;
        A.tom(o, 425, t, .8, { g: .06 }); A.tom(o, 2100, t + 1.1, 1.0, { g: .09 }); A.tom(o, 2225, t + 2.2, .5, { g: .08 });
        for (let i = 0; i < 5; i++) A.tom(o, i % 2 ? 1300 : 2100, t + 2.8 + i * .11, .1, { g: .07 });
        for (const f of [1200, 2400]) A.tom(o, f, t + 3.4, .9, { tipo: 'square', g: .045 });
        A.sopro(o, t + 3.5, .9, { f: 1800, q: .8, g: .16 }); A.tom(o, 150, t + 4.4, .13, { g: .16 }); A.tom(o, 440, t + 4.55, .13, { tipo: 'square', g: .06 });
        A.sopro(o, t + 4.8, 1.5, { f: 1600, q: .35, g: .22, a: .05 }); A.sopro(o, t + 6.0, 2.2, { f: 2000, q: .25, g: .26, a: .1 });
    },
    modemHang: (A, t) => { if (A.hs) A.hs.gain.setTargetAtTime(0, t, .02); const o = A.lugar(.35, .1); clac(A, o, t, 1900, .2); },
    // quarto
    print: (A, t, { secs = 5 } = {}) => {
        const o = A.lugar(.75, .3);
        A.sopro(o, t, .5, { f: 900, para: 500, g: .16, q: 2 }); clac(A, o, t + .45, 900, .3);
        for (let i = 0; i < secs / .42; i++) { A.sopro(o, t + .7 + i * .42, .34, { f: i % 2 ? 2100 : 1500, para: i % 2 ? 1500 : 2100, g: .10, q: 5, a: .05 }); A.tom(o, 130 + (i % 2) * 40, t + .7 + i * .42, .34, { tipo: 'sawtooth', g: .035, q: 700, a: .04 }); clac(A, o, t + 1.05 + i * .42, 1100, .06); }
    },
    camera: (A, t) => { const o = A.lugar(.5, .08); clac(A, o, t, 4200, .3); clac(A, o, t + .07, 2600, .22); A.tom(o, 5200, t + .2, 1.5, { g: .012, para: 9500, a: .3 }); },
    hd: (A, t) => { const o = A.lugar(-.45, .1); for (let i = 0; i < 2 + Math.random() * 4; i++) clac(A, o, t + i * (.02 + Math.random() * .03), 1900 + Math.random() * 500, .035); },
    botao: (A, t, { pan = -.4 } = {}) => { const o = A.lugar(pan, .12); clac(A, o, t, 1700, .32); clac(A, o, t + .07, 2300, .14); },
    tecla: (A, t, { f = 1 } = {}) => { const o = A.lugar(-.05, .08), r = .9 + Math.random() * .25; A.sopro(o, t, .02, { f: 2900 * r * f, q: 1.4, g: .16 }); A.tom(o, 190 * r * f, t, .035, { g: .12, para: 90 }); },
    rato: (A, t) => clac(A, A.lugar(.25, .05), t, 4300, .14),
    gaveta: (A, t, { pan = -.4, abre = true } = {}) => { const o = A.lugar(pan, .12); A.sopro(o, t, .75, { f: abre ? 420 : 520, para: abre ? 620 : 380, q: 5, g: .15, a: .05 }); A.tom(o, abre ? 148 : 172, t, .75, { tipo: 'sawtooth', g: .035, para: abre ? 182 : 132, q: 900, a: .05 }); clac(A, o, t + .74, 1100, .24); },
    disquete: (A, t, { sai } = {}) => { const o = A.lugar(-.45, .1); A.sopro(o, t, .16, { f: 1500, para: 900, g: .13 }); clac(A, o, t + (sai ? 0 : .17), 1300, .42); if (!sai) { A.tom(o, 96, t + .35, .5, { tipo: 'square', g: .05, q: 500 }); for (let i = 0; i < 6; i++) A.tom(o, 180 + i * 18, t + .9 + i * .1, .05, { tipo: 'square', g: .05, q: 900 }); } },
    disco: (A, t) => { const o = A.lugar(-.3, .1); A.sopro(o, t, .09, { f: 5200, g: .10, q: 2 }); A.tom(o, 2400, t + .02, .12, { g: .02 }); },
    encaixe: (A, t, { pan = -.4 } = {}) => clac(A, A.lugar(pan, .1), t, 1500, .3),
    interruptor: (A, t, { pan = .4 } = {}) => { const o = A.lugar(pan, .25); clac(A, o, t, 1900, .4); clac(A, o, t + .025, 1200, .2); },
    persiana: (A, t, { d = .9 } = {}) => { const o = A.lugar(-.8, .3), n = d * 26 | 0; for (let i = 0; i < n; i++) A.sopro(o, t + i / 26 + Math.random() * .012, .045, { f: 1900 + Math.random() * 1500, q: 2, g: .10 }); },
    tvOn: (A, t) => { const o = A.lugar(.65, .25); clac(A, o, t, 1100, .5); A.tom(o, 60, t + .03, .5, { g: .25, para: 45 }); A.sopro(o, t + .05, .8, { f: 7000, g: .07, tipo: 'highpass', a: .1 }); A.tom(o, 15200, t + .2, 1.2, { g: .008, a: .3 }); },
    tvOff: (A, t) => { const o = A.lugar(.65, .25); clac(A, o, t, 1100, .5); A.sopro(o, t, .35, { f: 6000, para: 1500, g: .09 }); A.tom(o, 900, t, .3, { g: .04, para: 60 }); },
    zap: (A, t) => { const o = A.lugar(.65, .2); clac(A, o, t, 1500, .24); A.sopro(o, t + .01, .26, { f: 3500, q: .3, g: .14 }); },
    static: (A, t, { on }) => A.loop('chuvisco', on ? 1 : 0),
    consoleBoot: (A, t) => { const o = A.lugar(.65, .5); [[38, 0], [50, .1], [57, .6], [62, 1.1], [69, 1.7], [74, 2.3]].forEach(([m, d]) => { for (const k of [-.07, .07]) A.tom(o, hz(m + k), t + d, 4.5 - d, { tipo: 'sawtooth', g: .05, a: .5, q: 1300 }); }); A.tom(o, hz(86), t + 2.4, 2.5, { g: .05, a: .02 }); },
    uiMove: (A, t) => A.tom(A.lugar(.65, .15), 880, t, .05, { g: .07 }),
    uiOk: (A, t) => ding(A, A.lugar(.65, .2), t, [[76, 0, .08], [83, .05, .2]], .08),
    engine: (A, t, { rpm = 0, on }) => A.loop('motor', on ? 1 : 0, { rpm }),
    skid: (A, t) => { const o = A.lugar(.6, .15); A.sopro(o, t, .26, { f: 1250, q: 7, g: .22, a: .03 }); A.tom(o, 960 + Math.random() * 160, t, .24, { tipo: 'sawtooth', g: .018, q: 2200 }); },
    crash: (A, t, { gain = 1 }) => { const o = A.lugar(.6, .25); A.sopro(o, t, .4, { f: 900, para: 180, g: .5 * gain, q: .5 }); for (let i = 0; i < 5; i++) A.tom(o, 500 + Math.random() * 2200, t + Math.random() * .12, .2, { tipo: 'square', g: .03 * gain }); A.tom(o, 90, t, .25, { g: .4 * gain, para: 35 }); },
    boost: (A, t) => { const o = A.lugar(.6, .2); A.sopro(o, t, 1.1, { f: 500, para: 3600, g: .22, q: .9, a: .06 }); },
    checkpoint: (A, t) => ding(A, A.lugar(.6, .2), t, [[79, 0, .12], [84, .1, .12], [91, .2, .4]], .1, 'square'),
    laser: (A, t, { big }) => A.tom(A.lugar(.6, .1), big ? 480 : 1500, t, big ? .5 : .09, { tipo: big ? 'sawtooth' : 'square', g: big ? .12 : .035, para: big ? 90 : 380, q: 4000 }),
    explosion: (A, t, { gain = 1, big }) => { const o = A.lugar(.6, .3); A.sopro(o, t, big ? 1.4 : .45, { f: big ? 1400 : 900, para: 70, g: .5 * gain, tipo: 'lowpass' }); A.tom(o, 120, t, big ? .8 : .3, { g: .35 * gain, para: 28 }); },
    powerup: (A, t) => ding(A, A.lugar(.6, .2), t, [[72, 0, .07], [76, .05, .07], [79, .1, .07], [84, .15, .25]], .09, 'square'),
    gameOver: (A, t) => ding(A, A.lugar(.6, .35), t, [[67, 0, .3], [63, .25, .3], [60, .5, .3], [55, .8, 1.2]], .13, 'triangle'),
    count: (A, t) => A.tom(A.lugar(.6, .2), 440, t, .28, { tipo: 'square', g: .12, q: 3000 }),
    go: (A, t) => A.tom(A.lugar(.6, .2), 880, t, .7, { tipo: 'square', g: .12, q: 3000 }),
    cel: (A, t, { k }) => { const o = A.lugar(.35, .05), r = '123456789*0#'.indexOf(k); if (r < 0) return clac(A, o, t, 3000, .1); A.tom(o, [697, 770, 852, 941][r / 3 | 0], t, .11, { g: .05 }); A.tom(o, [1209, 1336, 1477][r % 3], t, .11, { g: .05 }); clac(A, o, t, 3000, .06); },
    vibra: (A, t, { ms = 300 }) => { const o = A.lugar(.35, .1); A.tom(o, 158, t, ms / 1000 + .05, { tipo: 'square', g: .06, q: 420 }); A.sopro(o, t, ms / 1000, { f: 340, q: 4, g: .08 }); },
    pato: (A, t) => { const o = A.lugar(-.45, .15); A.tom(o, 900, t, .13, { tipo: 'sawtooth', g: .09, para: 1500, q: 3200, a: .01 }); A.tom(o, 1450, t + .15, .16, { tipo: 'sawtooth', g: .07, para: 760, q: 2800, a: .01 }); },
    lata: (A, t, { vazia }) => { const o = A.lugar(-.25, .12); A.tom(o, vazia ? 1900 : 1200, t, .16, { g: .09, para: vazia ? 1700 : 1000 }); A.tom(o, vazia ? 3300 : 2300, t, .1, { g: .05 }); clac(A, o, t, 2600, .15); },
    abre: (A, t) => { const o = A.lugar(-.25, .12); clac(A, o, t, 2400, .4); A.sopro(o, t + .03, .8, { f: 6500, para: 4200, g: .22, q: .5 }); },
    gole: (A, t) => { const o = A.lugar(-.1, .08); for (let i = 0; i < 3; i++) A.tom(o, 210, t + i * .24, .13, { g: .2, para: 420, a: .02 }); },
    plastico: (A, t) => { const o = A.lugar(.4, .08); clac(A, o, t, 1500 + Math.random() * 500, .16); A.sopro(o, t + .02, .16, { f: 1700, q: 3, g: .07 }); },
    papel: (A, t, { g = .16 } = {}) => { const o = A.lugar(.2, .1); for (let i = 0; i < 7; i++) A.sopro(o, t + i * .03 * Math.random() * 2, .06, { f: 3000 + Math.random() * 3500, q: .9, g }); },
    lixo: (A, t) => { const o = A.lugar(.6, .2); A.tom(o, 620, t, .22, { g: .06 }); A.tom(o, 1490, t, .16, { g: .04 }); A.sopro(o, t, .08, { f: 2600, g: .14 }); },
    bola: (A, t, { v = 1, pan = .5 }) => { const o = A.lugar(pan, .35); A.tom(o, 130, t, .2, { g: Math.min(.6, .5 * v), para: 62 }); A.sopro(o, t, .04, { f: 700, g: .16 * v }); },
    baque: (A, t, { v = 1, pan = 0, f = 1 }) => { const o = A.lugar(pan, .25); A.tom(o, 180 * f, t, .1, { g: .28 * v, para: 80 * f }); A.sopro(o, t, .05, { f: 900 * f, g: .12 * v }); },
    fofo: (A, t) => { const o = A.lugar(-.6, .3); A.sopro(o, t, .28, { f: 420, para: 200, g: .3, tipo: 'lowpass', a: .02 }); },
    cadeira: (A, t) => { const o = A.lugar(-.5, .2); A.tom(o, 330, t, .5, { tipo: 'sawtooth', g: .018, para: 470, q: 1700, a: .1 }); A.sopro(o, t, .8, { f: 320, q: 2, g: .07, a: .1 }); },
    batida: (A, t) => { const o = A.lugar(.1, .6); for (const d of [0, .17, .34]) { A.tom(o, 128, t + d, .1, { g: .5, para: 82 }); A.sopro(o, t + d, .03, { f: 700, g: .2 }); } },
    uke: (A, t, { ac = 0 }) => { const o = A.lugar(-.4, .25); [[67, 60, 64, 72], [67, 62, 67, 71], [69, 60, 64, 69], [69, 60, 65, 69]][ac % 4].forEach((m, i) => A.corda(o, m, t + i * .028, .36, 1.7, .55)); },
    cubo: (A, t) => { const o = A.lugar(.45, .06); A.sopro(o, t, .16, { f: 2300, q: 3, g: .10, a: .03 }); clac(A, o, t + .17, 1900, .22); },
    esfera: (A, t, { v = 1 }) => { const o = A.lugar(.75, .2); A.tom(o, 4300, t, .07, { g: .09 * v }); A.tom(o, 7100, t, .05, { g: .05 * v }); },
    alarme: (A, t) => { const o = A.lugar(-.05, .2); for (let i = 0; i < 26; i++) { A.tom(o, 2350, t + i * .045, .04, { tipo: 'square', g: .035 }); A.tom(o, 3120, t + i * .045 + .02, .04, { g: .05 }); } },
    ventilador: (A, t) => { const o = A.lugar(0, .4); for (let i = 0; i < 6; i++) clac(A, o, t + i * .03, 1900, .06); clac(A, o, t + .2, 1500, .3); },
    gancho: (A, t) => { const o = A.lugar(-.5, .15); clac(A, o, t, 1000, .4); clac(A, o, t + .05, 1700, .2); },
    linha: (A, t, { on }) => A.loop('linha', on ? 1 : 0),
    trim: (A, t) => { const o = A.lugar(-.5, .45); for (let k = 0; k < 2; k++) for (let i = 0; i < 22; i++) { A.tom(o, 1150, t + k * 1.6 + i * .045, .05, { g: .10 }); A.tom(o, 1480, t + k * 1.6 + i * .045 + .02, .05, { g: .09 }); } },
    voz: (A, t, { s = 'olá', f = 210, pan = .1, longe = .7 }) => {
        const o = A.lugar(pan, longe), c = A.ctx, V = { a: [800, 1250], e: [480, 1950], i: [310, 2300], o: [480, 900], u: [330, 760] };
        let k = t; const vs = s.toLowerCase().normalize('NFD').replace(/[^a-z ,!?]/g, '');
        for (const ch of vs) {
            if (V[ch]) { const p = f * (1 + .16 * Math.sin(k * 5.1) + (Math.random() - .5) * .08), os = c.createOscillator(), e = c.createGain(); os.type = 'sawtooth'; os.frequency.setValueAtTime(p * 1.04, k); os.frequency.linearRampToValueAtTime(p * .94, k + .1); e.gain.setValueAtTime(0, k); e.gain.linearRampToValueAtTime(.16, k + .02); e.gain.linearRampToValueAtTime(0, k + .12); V[ch].forEach((q, i) => { const b = c.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = q; b.Q.value = 8; const g = c.createGain(); g.gain.value = i ? .7 : 1.4; os.connect(b).connect(g).connect(e); }); e.connect(o); os.start(k); os.stop(k + .14); k += .105; }
            else if (ch === ' ') k += .05; else if (/[,!?]/.test(ch)) k += .18; else { if (/[stfxcz]/.test(ch)) A.sopro(o, k, .05, { f: 5200, g: .03 }); k += .028; }
        }
    }
};

const LOOPS = {
    rua: A => fonte(A, { f: 260, tipo: 'lowpass', q: .3, pan: -.6, max: .055 }),
    grilo: A => { const c = A.ctx, g = c.createGain(), o = c.createOscillator(), m = c.createOscillator(), mg = c.createGain(), m2 = c.createOscillator(), m2g = c.createGain(), a = c.createGain(); g.gain.value = 0; o.frequency.value = 4350; m.frequency.value = 27; m.type = 'square'; mg.gain.value = .5; m2.frequency.value = 1.35; m2.type = 'square'; m2g.gain.value = .5; a.gain.value = 0; const v = c.createGain(); v.gain.value = 0; m.connect(mg).connect(a.gain); m2.connect(m2g).connect(v.gain); o.connect(a).connect(v).connect(g).connect(A.lugar(-.7, .8)); [o, m, m2].forEach(x => x.start()); return { g, max: .012 }; },
    cooler: A => { const l = fonte(A, { f: 420, tipo: 'bandpass', q: .7, pan: -.45, max: .075 }); const o = A.ctx.createOscillator(), h = A.ctx.createGain(); o.frequency.value = 118; o.type = 'triangle'; h.gain.value = .22; o.connect(h).connect(l.g); o.start(); return l; },
    cd: A => { const c = A.ctx, l = fonte(A, { f: 1500, tipo: 'bandpass', q: 1.6, pan: -.45, max: .085 }), o = c.createOscillator(), h = c.createGain(); o.type = 'sawtooth'; o.frequency.value = 60; h.gain.value = .10; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700; o.connect(f).connect(h).connect(l.g); o.start(); l.set = (p, t) => p.giro !== undefined && o.frequency.setTargetAtTime(40 + p.giro * 190, t, .6); return l; },
    ventila: A => { const c = A.ctx, l = fonte(A, { f: 380, tipo: 'lowpass', q: .5, pan: 0, max: .11 }), m = c.createOscillator(), mg = c.createGain(); m.frequency.value = 4; mg.gain.value = .02; m.connect(mg).connect(l.g.gain); m.start(); l.set = (p, t) => p.giro !== undefined && (m.frequency.setTargetAtTime(1 + p.giro * 9, t, .4), mg.gain.setTargetAtTime(p.giro * .02, t, .3)); return l; },
    chuvisco: A => fonte(A, { f: 3200, tipo: 'bandpass', q: .25, pan: .6, max: .07 }),
    linha: A => { const c = A.ctx, g = c.createGain(), o = c.createOscillator(); g.gain.value = 0; o.frequency.value = 425; o.connect(g).connect(A.lugar(-.5, .1)); o.start(); return { g, max: .05 }; },
    motor: A => { const c = A.ctx, g = c.createGain(), f = c.createBiquadFilter(); g.gain.value = 0; f.type = 'lowpass'; f.frequency.value = 900; const os = [1, .5, 2.01].map((k, i) => { const o = c.createOscillator(), e = c.createGain(); o.type = i === 1 ? 'square' : 'sawtooth'; e.gain.value = [.5, .4, .18][i]; o.frequency.value = 60 * k; o.connect(e).connect(f); o.start(); return [o, k]; }); f.connect(g).connect(A.lugar(.6, .1)); return { g, max: .10, set(p, t) { if (p.rpm === undefined) return; const h = 48 + p.rpm * 190; os.forEach(([o, k]) => o.frequency.setTargetAtTime(h * k, t, .04)); f.frequency.setTargetAtTime(500 + p.rpm * 2600, t, .05); } }; }
};
function fonte(A, { f, tipo, q, pan, max }) {
    const c = A.ctx, s = c.createBufferSource(), l = c.createBiquadFilter(), g = c.createGain();
    s.buffer = A.ruido; s.loop = true; l.type = tipo; l.frequency.value = f; l.Q.value = q; g.gain.value = 0;
    s.connect(l).connect(g).connect(A.lugar(pan, .3)); s.start();
    return { g, max };
}

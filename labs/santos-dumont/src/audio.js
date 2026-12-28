/**
 * audio — tudo sintetizado, menos a narração (assets/voz, Kokoro-82M).
 * Motor: laço de explosões com cilindros levemente diferentes; o giro muda a velocidade do laço.
 * Menu e hangar: abertura da Gymnopédie nº 1, de Erik Satie (1888, domínio público), em piano sintetizado.
 */
import { FALAS } from './historia.js';

export function criaAudio() {
    const s = { ctx: null, volume: 0.75, mudo: false, vozes: new Map(), fala: null, fila: [], musica: false, prox: 0, passo: 0, aoFalar: null };
    let n = null, vez = 0;

    function ruido(a, seg, cor = 0) {
        const b = a.createBuffer(1, a.sampleRate * seg, a.sampleRate), d = b.getChannelData(0);
        let y = 0;
        for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; y += (w - y) * (cor ? 0.06 : 1); d[i] = cor ? y * 4 : y; }
        const m = Math.floor(a.sampleRate * 0.05); // emenda do laço
        for (let i = 0; i < m; i++) d[i] = d[i] * (i / m) + d[d.length - m + i] * (1 - i / m);
        return b;
    }

    /** Um laço de 16 tempos de explosão; `cil` cilindros com ganho e atraso próprios. */
    function motor(a, cil, hz, corpo) {
        const sr = a.sampleRate, tempos = 32, passo = sr / hz, b = a.createBuffer(1, Math.floor(passo * tempos), sr), d = b.getChannelData(0);
        const jeito = Array.from({ length: cil }, (_, i) => ({ g: 0.75 + 0.25 * Math.sin(i * 2.4 + 1), at: Math.sin(i * 5.1) * passo * 0.03, f: corpo * (1 + 0.08 * Math.sin(i * 3.3)) }));
        for (let k = 0; k < tempos; k++) {
            const j = jeito[k % cil], o = Math.floor(k * passo + j.at + passo * 0.05), g = j.g * (0.86 + Math.random() * 0.28);
            for (let i = 0; i < sr * 0.075; i++) {
                const t = i / sr, e = Math.exp(-t * 62), p = (o + i) % d.length;
                d[p] += g * (Math.sin(6.283 * j.f * t * (1 - t * 2)) * e * 0.8 + (Math.random() * 2 - 1) * Math.exp(-t * 170) * 0.55 + Math.sin(6.283 * j.f * 2.7 * t) * Math.exp(-t * 110) * 0.35);
            }
        }
        const f = a.createBufferSource();
        f.buffer = b; f.loop = true; f.start();
        return f;
    }

    function liga() {
        if (s.ctx) { if (s.ctx.state === 'suspended') s.ctx.resume(); return; }
        const C = window.AudioContext || window.webkitAudioContext;
        if (!C) return;
        const a = s.ctx = new C();
        const G = (v, dest) => { const g = a.createGain(); g.gain.value = v; g.connect(dest); return g; };
        const geral = G(s.mudo ? 0 : s.volume, a.destination);
        const comp = a.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(geral);
        const amb = G(1, comp), voz = G(1.15, comp), mus = G(0, comp);
        const sala = a.createConvolver();
        { const b = a.createBuffer(2, a.sampleRate * 2.2, a.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3.2; } sala.buffer = b; sala.connect(G(0.28, mus)); }
        const filtro = (tipo, f, q, dest) => { const x = a.createBiquadFilter(); x.type = tipo; x.frequency.value = f; x.Q.value = q; x.connect(dest); return x; };
        const laco = (b, dest) => { const x = a.createBufferSource(); x.buffer = b; x.loop = true; x.start(0, Math.random() * b.duration); x.connect(dest); return x; };
        const rosa = ruido(a, 5, 1), claro = ruido(a, 4);
        // vento no cordame
        const gv = G(0, amb), fv = filtro('bandpass', 420, 0.7, gv), ga = G(0, amb), fa = filtro('bandpass', 1900, 5, ga);
        laco(rosa, fv); laco(claro, fa);
        // motores
        const gm = G(0, amb), fm = filtro('lowpass', 1500, 0.5, gm), m6 = motor(a, 4, 34, 92); m6.connect(fm);
        const g14 = G(0, amb), f14 = filtro('lowpass', 2300, 0.5, g14), m14 = motor(a, 8, 74, 128); m14.connect(f14);
        // multidão: murmúrio por formantes e grito que cresce
        const gp = G(0, amb);
        for (const [f, q, g] of [[430, 1.6, 1], [880, 2.4, 0.5], [2100, 2.5, 0.16]]) { const mod = G(g, gp), x = filtro('bandpass', f, q, mod); laco(rosa, x); const o = a.createOscillator(), og = G(g * 0.4, mod.gain); o.frequency.value = 0.8 + f / 700; o.connect(og); o.start(); }
        const gg = G(0, amb);
        for (const [f, q, g] of [[760, 3, 0.8], [1250, 4, 0.7], [2700, 3, 0.3]]) laco(claro, filtro('bandpass', f, q, G(g, gg)));
        n = { a, G, geral, amb, voz, mus, sala, filtro, rosa, claro, gv, fv, ga, gm, m6, g14, m14, gp, gg, fm };
        s.fila.splice(0).forEach((f) => fala(f));
    }

    const vai = (p, v, tau = 0.15) => p.setTargetAtTime(v, n.a.currentTime, tau);

    async function traz(id) {
        if (!s.vozes.has(id)) s.vozes.set(id, fetch(new URL(`../assets/voz/${id}.mp3`, import.meta.url)).then((r) => r.arrayBuffer()).then((b) => n.a.decodeAudioData(b)).catch(() => null));
        return s.vozes.get(id);
    }

    /** Fala e devolve a duração em segundos; a legenda aparece mesmo sem som. */
    async function fala(id) {
        const f = FALAS[id];
        if (!f) return 0;
        const estima = f.texto.length / 15 + 0.6;
        if (!n || s.mudo) { s.aoFalar?.(id, estima); return estima; }
        const minha = ++vez, b = await traz(id);
        if (minha !== vez) return 0; // calada ou trocada enquanto o arquivo chegava
        if (!b) { s.aoFalar?.(id, estima); return estima; }
        if (s.fala) { try { s.fala.stop(); } catch { /* já parou */ } }
        const src = n.a.createBufferSource();
        src.buffer = b; src.connect(n.voz); src.start();
        s.fala = src;
        s.aoFalar?.(id, b.duration);
        vai(n.amb.gain, 0.42, 0.12);
        src.onended = () => { if (s.fala === src) { s.fala = null; vai(n.amb.gain, 1, 0.5); } };
        return b.duration;
    }

    function nota(midi, t, dur, g) {
        const a = n.a, f = 440 * 2 ** ((midi - 69) / 12), e = a.createGain();
        e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + 0.012); e.gain.exponentialRampToValueAtTime(g * 0.35, t + 0.5); e.gain.exponentialRampToValueAtTime(0.0004, t + dur);
        e.connect(n.mus); e.connect(n.sala);
        for (const [h, v] of [[1, 1], [2.001, 0.34], [3.004, 0.12], [4.01, 0.05]]) { const o = a.createOscillator(), og = a.createGain(); o.frequency.value = f * h; og.gain.value = v; o.connect(og); og.connect(e); o.start(t); o.stop(t + dur + 0.05); }
    }
    // compassos: baixo, acorde e melodia [tempo, nota, duração em tempos]
    const MEL = { 4: [[1, 78, 1], [2, 81, 1]], 5: [[0, 79, 1], [1, 78, 1], [2, 73, 1]], 6: [[0, 71, 1], [1, 73, 1], [2, 74, 1]], 7: [[0, 69, 3]], 8: [[0, 66, 11]] };
    function toca() {
        if (!n || !s.musica) return;
        const T = 0.86;
        while (s.prox < n.a.currentTime + 1.2) {
            const c = s.passo % 12, t = Math.max(s.prox, n.a.currentTime + 0.05), par = c % 2 === 0;
            nota(par ? 43 : 38, t, 3.4, 0.10);
            for (const m of par ? [59, 62, 66] : [57, 61, 66]) nota(m, t + T, 2.6, 0.045);
            for (const [q, m, d] of MEL[c] ?? []) nota(m, t + q * T, d * T + 1.6, 0.13);
            s.prox = t + 3 * T; s.passo++;
        }
    }

    function estalo(f, q, g, dur, tipo = 'bandpass', atraso = 0, base = null) {
        if (!n) return;
        const t = n.a.currentTime + atraso, e = n.G(0, n.amb), x = n.a.createBufferSource();
        x.buffer = base ?? n.claro; x.connect(n.filtro(tipo, f, q, e));
        e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(0.0005, t + dur);
        x.start(t, Math.random() * 2, dur + 0.05);
    }
    function tom(f, g, dur, atraso = 0, tipo = 'sine') {
        if (!n) return;
        const t = n.a.currentTime + atraso, e = n.G(0, n.comp ?? n.amb), o = n.a.createOscillator();
        o.type = tipo; o.frequency.value = f; o.connect(e);
        e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(g, t + 0.006); e.gain.exponentialRampToValueAtTime(0.0005, t + dur);
        o.start(t); o.stop(t + dur + 0.05);
    }

    return {
        s, liga, fala, nota: tom,
        cala() { vez++; if (s.fala) { try { s.fala.stop(); } catch { /* já parou */ } } },
        prepara(ids) { if (n) ids.forEach(traz); },
        volume(v) { s.volume = v; if (n) vai(n.geral.gain, s.mudo ? 0 : v, 0.03); },
        mudo(m) { s.mudo = m; if (n) vai(n.geral.gain, m ? 0 : s.volume, 0.03); },
        musica(v) { s.musica = v; if (n) { vai(n.mus.gain, v ? 0.5 : 0, v ? 0.6 : 0.9); if (v && s.prox < n.a.currentTime) { s.prox = n.a.currentTime + 0.3; s.passo = 0; } } },
        pausa(p) { if (s.ctx) p ? s.ctx.suspend() : s.ctx.resume(); },
        /** m6/m14 = rotação 0..1 de cada motor, dist em metros, vento em m/s, povo 0..1 */
        quadro({ m6 = 0, m14 = 0, falha = false, dist = 40, vento = 0, povo = 0 }) {
            if (!n) return;
            const perto = 1 / (1 + (dist / 34) ** 1.5);
            const tosse = falha ? (Math.random() < 0.3 ? 0.15 : 0.9) : 1;
            vai(n.gm.gain, m6 > 0.03 ? (0.10 + 0.55 * perto) * Math.min(1, m6 * 2.4) * tosse : 0, falha ? 0.03 : 0.12);
            vai(n.m6.playbackRate, 0.45 + 0.75 * m6 + (falha ? (Math.random() - 0.5) * 0.22 : 0), 0.08);
            vai(n.fm.frequency, 420 + 1700 * perto, 0.2);
            vai(n.g14.gain, m14 > 0.03 ? (0.06 + 0.6 * perto) * Math.min(1, m14 * 2) : 0, 0.1);
            vai(n.m14.playbackRate, 0.35 + 0.75 * m14, 0.1);
            vai(n.gv.gain, Math.min(0.32, vento * 0.02), 0.4);
            vai(n.fv.frequency, 260 + vento * 30, 0.5);
            vai(n.ga.gain, Math.min(0.05, vento * 0.0028), 0.6);
            vai(n.gp.gain, povo * 0.5, 0.4);
            if (Math.random() < 0.004 * Math.min(1, vento / 5) && dist < 60) estalo(300 + Math.random() * 500, 18, 0.12, 0.22, 'bandpass', 0, n.rosa);
            toca();
        },
        viva(g = 1, seg = 3.5) {
            if (!n) return;
            const t = n.a.currentTime, p = n.gg.gain;
            p.cancelScheduledValues(t); p.setTargetAtTime(0.34 * g, t, 0.28); p.setTargetAtTime(0, t + seg * 0.55, seg * 0.3);
            for (let i = 0; i < 26 * g; i++) estalo(1400 + Math.random() * 1500, 2.5, 0.05 + Math.random() * 0.07, 0.035, 'bandpass', 0.2 + Math.random() * seg);
        },
        lastro() { estalo(900, 0.8, 0.3, 0.7); estalo(2600, 0.7, 0.16, 0.9); },
        gas() { estalo(5200, 1.2, 0.28, 0.8); },
        clique() { tom(1500, 0.05, 0.05); estalo(3200, 4, 0.1, 0.03); },
        acerto(k = 0) { tom(660 + k * 220, 0.12, 0.5); tom(990 + k * 330, 0.06, 0.6, 0.05); },
        erro() { tom(150, 0.2, 0.22, 0, 'square'); estalo(700, 1, 0.3, 0.12); },
        prato() { for (const f of [1870, 2640, 3910]) tom(f, 0.05, 0.4); estalo(4000, 3, 0.15, 0.06); },
        rasga() { estalo(900, 0.5, 1.1, 0.5); estalo(180, 0.7, 1.4, 0.9, 'lowpass', 0.02, n?.rosa); estalo(3000, 0.6, 0.5, 1.6, 'highpass', 0.05); },
        baque(g = 1) { estalo(140, 0.8, 1.1 * g, 0.4, 'lowpass', 0, n?.rosa); estalo(900, 1, 0.4 * g, 0.16); },
        postal() { [79, 83, 86, 91].forEach((m, i) => tom(440 * 2 ** ((m - 69) / 12), 0.09, 0.9, i * 0.08)); },
        buzina() { tom(294, 0.09, 0.35, 0, 'sawtooth'); tom(294, 0.09, 0.4, 0.45, 'sawtooth'); }
    };
}

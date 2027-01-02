/**
 * Gladiador · som, todo sintetizado na hora.
 *
 * VENTO     ruído rosa em duas bandas; a rajada abre o filtro.
 * CIGARRAS  trem de pulsos a ~190 Hz modulando uma banda de 4,8 kHz, só de dia.
 * PÁSSAROS  trinados curtos posicionados em torno da câmera.
 * ESPAÇO    passagem de arena aberta a galeria de alvenaria com reflexões antecipadas.
 * RIBEIRÃO  ruído com ressonâncias móveis, pela distância à água.
 * PLATEIA   ruído rosa em três formantes de vogal aberta; o clamor abre a banda e sobe o ganho.
 * MÃO       roçar seco de hastes enquanto a palma corre pelas plantas.
 * MÚSICA    peça original: lira dedilhada (Karplus-Strong) em ré dórico, com nota longa
 *           de aulo por cima. Frases sorteadas a partir de um passeio aleatório na escala.
 */
import { playFootfall } from '../../shared/footsteps.js';
import { clamp, smoothstep } from '../../shared/gfx/core.js';

export function criaSom() {
    let ctx = null;
    let mestre;
    let nos;
    let ligado = false;
    let relogio = 0;
    let proxima = 0;
    let passaro = 2;
    let grau = 4;
    let compasso = 0;
    let atualizaEm = 0;
    let ruidoPassos;
    const cordas = new Map();

    function ruido(seg, rosa) {
        const b = ctx.createBuffer(1, ctx.sampleRate * seg, ctx.sampleRate);
        const d = b.getChannelData(0);
        let a = 0;
        let c = 0;
        for (let i = 0; i < d.length; i++) {
            const w = Math.random() * 2 - 1;
            if (rosa) { a = 0.985 * a + 0.05 * w; c = 0.9 * c + 0.1 * w; d[i] = (a + c * 0.6 + w * 0.06) * 0.9; } else d[i] = w;
        }
        // emenda o fim no começo
        const m = Math.floor(ctx.sampleRate * 0.05);
        for (let i = 0; i < m; i++) d[d.length - m + i] = d[d.length - m + i] * (1 - i / m) + d[i] * (i / m);
        return b;
    }

    function laco(buffer, tipo, hz, q, ganho, espacial = false) {
        const s = ctx.createBufferSource();
        s.buffer = buffer;
        s.loop = true;
        const f = ctx.createBiquadFilter();
        f.type = tipo;
        f.frequency.value = hz;
        f.Q.value = q;
        const g = ctx.createGain();
        g.gain.value = ganho;
        const pan = espacial && ctx.createStereoPanner?.();
        s.connect(f).connect(g);
        if (pan) g.connect(pan).connect(mestre);
        else g.connect(mestre);
        s.start();
        return { f, g, pan };
    }

    function monta() {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        ctx = new AC();
        mestre = ctx.createGain();
        mestre.gain.value = 0;
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        mestre.connect(comp).connect(ctx.destination);
        const rosa = ruido(4, true);
        const branco = ruido(2, false);
        ruidoPassos = branco;
        const cig = laco(branco, 'bandpass', 4800, 5, 0);
        const am = ctx.createGain();
        am.gain.value = 0;
        const lfo = ctx.createOscillator();
        lfo.type = 'square';
        lfo.frequency.value = 38;
        lfo.connect(am).connect(cig.g.gain);
        lfo.start();
        // sala aberta: eco curto e difuso para a lira
        const eco = ctx.createConvolver();
        const ir = ctx.createBuffer(2, ctx.sampleRate * 2.6, ctx.sampleRate);
        for (let c = 0; c < 2; c++) {
            const d = ir.getChannelData(c);
            for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / ctx.sampleRate * 2.6) * 0.5;
        }
        eco.buffer = ir;
        const mus = ctx.createGain();
        mus.gain.value = 0.55;
        const molhado = ctx.createGain();
        molhado.gain.value = 0.22;
        mus.connect(mestre);
        mus.connect(eco).connect(molhado).connect(mestre);
        const parede = ctx.createConvolver();
        const resposta = ctx.createBuffer(2, Math.ceil(ctx.sampleRate * 1.35), ctx.sampleRate);
        for (let canal = 0; canal < 2; canal++) {
            const d = resposta.getChannelData(canal);
            const inicio = Math.floor(ctx.sampleRate * 0.014);
            let difuso = 0;
            for (let i = inicio; i < d.length; i++) {
                difuso = difuso * 0.64 + (Math.random() * 2 - 1) * 0.36;
                d[i] = difuso * Math.exp(-i / ctx.sampleRate * 6.1) * 0.21;
            }
            for (const [seg, volume] of [[0.021, 0.91], [0.039, 0.66], [0.068, 0.36], [0.104, 0.19]]) {
                d[Math.floor((seg + (canal === 0 ? 0 : 0.004)) * ctx.sampleRate)] += volume;
            }
        }
        parede.buffer = resposta;
        const reflexo = ctx.createGain();
        reflexo.gain.value = 0.03;
        parede.connect(reflexo).connect(mestre);
        nos = {
            vento: laco(rosa, 'lowpass', 320, 0.4, 0.2),
            folhas: laco(branco, 'bandpass', 3200, 0.5, 0),
            agua: laco(rosa, 'bandpass', 900, 0.7, 0, true),
            espuma: laco(branco, 'bandpass', 2400, 1.2, 0, true),
            povo: laco(rosa, 'bandpass', 520, 0.9, 0, true),
            povo2: laco(rosa, 'bandpass', 1150, 1.6, 0, true),
            povo3: laco(branco, 'bandpass', 2700, 1.1, 0),
            rocar: laco(branco, 'bandpass', 5200, 0.8, 0, true),
            cig, am, mus, parede, reflexo
        };
        return true;
    }

    const ESCALA = [0, 2, 3, 5, 7, 9, 10];
    const hz = g => 146.83 * 2 ** ((ESCALA[((g % 7) + 7) % 7] + 12 * Math.floor(g / 7)) / 12);

    /** Corda dedilhada: ruído de um período realimentado por média de vizinhos. */
    function corda(f) {
        const k = Math.round(f);
        if (!cordas.has(k)) {
            const sr = ctx.sampleRate;
            const b = ctx.createBuffer(1, sr * 2.4, sr);
            const d = b.getChannelData(0);
            const N = Math.round(sr / f);
            const w = new Float32Array(N);
            let y = 0;
            for (let i = 0; i < N; i++) { y = 0.55 * y + 0.45 * (Math.random() * 2 - 1); w[i] = y; }
            for (let i = 0; i < d.length; i++) {
                const j = i % N;
                d[i] = w[j];
                w[j] = 0.4985 * (w[j] + w[(j + 1) % N]);
            }
            cordas.set(k, b);
        }
        return cordas.get(k);
    }

    function dedilha(g, t, v) {
        const s = ctx.createBufferSource();
        s.buffer = corda(hz(g));
        const e = ctx.createGain();
        e.gain.setValueAtTime(v, t);
        e.gain.exponentialRampToValueAtTime(0.0008, t + 2.3);
        s.connect(e).connect(nos.mus);
        s.start(t);
        s.stop(t + 2.4);
    }

    function sopro(g, t, dur) {
        const e = ctx.createGain();
        e.gain.setValueAtTime(0, t);
        e.gain.linearRampToValueAtTime(0.030, t + 0.5);
        e.gain.setValueAtTime(0.030, t + dur - 0.7);
        e.gain.linearRampToValueAtTime(0, t + dur);
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = 1500;
        const vib = ctx.createOscillator();
        const prof = ctx.createGain();
        vib.frequency.value = 4.7;
        prof.gain.setValueAtTime(0, t);
        prof.gain.linearRampToValueAtTime(5, t + 1.3);
        vib.connect(prof);
        for (const d of [-3, 4]) {
            const o = ctx.createOscillator();
            o.type = 'sawtooth';
            o.frequency.value = hz(g);
            o.detune.value = d;
            prof.connect(o.detune);
            o.connect(f);
            o.start(t);
            o.stop(t + dur);
        }
        f.connect(e).connect(nos.mus);
        vib.start(t);
        vib.stop(t + dur);
    }

    /** Um compasso de 6 tempos: baixo no 1 e no 4, melodia andando por graus vizinhos. */
    function frase(t) {
        const T = 0.46;
        const baixo = [0, 0, -2, -4, -3, 0, -2, -1][compasso % 8];
        dedilha(baixo, t, 0.34);
        dedilha(baixo + 4, t + 3 * T, 0.22);
        dedilha(baixo + 2, t + 4 * T, 0.14);
        if (compasso % 4 !== 3) {
            for (const q of [0, 1, 2, 3, 4, 5]) {
                if (Math.random() > (q === 0 ? 0.92 : 0.52)) continue;
                grau = clamp(grau + [-2, -1, -1, 1, 1, 2][Math.floor(Math.random() * 6)], 4, 13);
                dedilha(grau, t + q * T + Math.random() * 0.018, 0.20 + (q === 0 ? 0.08 : 0));
            }
        }
        if (compasso % 8 === 4) sopro(baixo + 11, t, T * 11);
        if (compasso % 8 === 6) sopro(baixo + 9, t, T * 11);
        compasso++;
        return T * 6;
    }

    function trina() {
        const t = ctx.currentTime;
        const p = ctx.createStereoPanner?.();
        const e = ctx.createGain();
        e.gain.value = 0;
        if (p) { p.pan.value = Math.random() * 1.6 - 0.8; e.connect(p).connect(mestre); } else e.connect(mestre);
        const o = ctx.createOscillator();
        const b = 2500 + Math.random() * 1700;
        const n = 2 + Math.floor(Math.random() * 6);
        for (let i = 0; i < n; i++) {
            const q = t + i * 0.115;
            o.frequency.setValueAtTime(b * (1.12 + 0.1 * (i % 2)), q);
            o.frequency.exponentialRampToValueAtTime(b * 0.86, q + 0.07);
            e.gain.setValueAtTime(0.0001, q);
            e.gain.linearRampToValueAtTime(0.020, q + 0.014);
            e.gain.linearRampToValueAtTime(0.0001, q + 0.085);
        }
        o.connect(e);
        o.start(t);
        o.stop(t + n * 0.115 + 0.1);
    }

    function pontoSonoro(pan = 0) {
        const p = ctx.createStereoPanner?.() ?? ctx.createGain();
        if (p.pan) p.pan.value = clamp(pan, -1, 1);
        p.connect(mestre);
        p.connect(nos.parede);
        return p;
    }

    function raspado(forca, saida, { frequencia, duracao, volume }) {
        const t = ctx.currentTime;
        const s = ctx.createBufferSource();
        s.buffer = ruidoPassos;
        const f = ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.value = frequencia * (0.88 + Math.random() * 0.24);
        f.Q.value = 0.72;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(volume * forca, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0001, t + duracao);
        s.connect(f).connect(g).connect(saida);
        s.start(t, Math.random() * 1.4, duracao);
    }

    const areia = { frequencia: 1280, duracao: 0.17, volume: 0.125 };
    const couro = { frequencia: 2740, duracao: 0.095, volume: 0.026 };

    /** Aplauso ou batida de asas: rajada de estalos curtos de ruído. */
    function estalos(n, dur, hz, vol, pan = 0) {
        if (!ligado || !ctx) return;
        const t = ctx.currentTime;
        const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
        const d = b.getChannelData(0);
        for (let k = 0; k < n; k++) {
            const i0 = Math.floor(Math.random() ** 1.3 * (d.length - 800));
            for (let i = 0; i < 700; i++) d[i0 + i] += (Math.random() * 2 - 1) * Math.exp(-i / 110);
        }
        const s = ctx.createBufferSource();
        s.buffer = b;
        const f = ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.value = hz;
        f.Q.value = 0.8;
        const g = ctx.createGain();
        g.gain.value = vol;
        s.connect(f).connect(g).connect(pontoSonoro(pan));
        s.start(t);
    }

    return {
        /** Planta colhida: duas notas da lira subindo, mais agudas a cada item. */
        colhe(i) { if (!ligado || !ctx) return; const t = ctx.currentTime; dedilha(7 + i % 5, t, 0.30); dedilha(11 + i % 5, t + 0.09, 0.26); },
        /** Acorde aberto para os momentos de conquista. */
        festa() { if (!ligado || !ctx) return; const t = ctx.currentTime; [0, 4, 7, 9, 11, 14].forEach((g, i) => dedilha(g, t + i * 0.09, 0.34)); sopro(11, t + 0.2, 3.4); sopro(7, t + 0.2, 3.4); },
        palmas(v, pan) { estalos(Math.round(210 * v), 2.2, 1500, 0.10 * v, pan); },
        /** Ferro no escudo: parciais inarmônicos curtos e um baque de madeira. */
        choque(v) {
            if (!ligado || !ctx) return;
            const t = ctx.currentTime;
            const base = 880 + Math.random() * 520;
            const saida = pontoSonoro();
            for (const [k, dur, vol] of [[1, 0.34, 0.05], [2.76, 0.22, 0.035], [5.4, 0.12, 0.022], [0.16, 0.09, 0.22]]) {
                const o = ctx.createOscillator();
                const g = ctx.createGain();
                o.frequency.value = base * k;
                g.gain.setValueAtTime(vol * v, t);
                g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
                o.connect(g).connect(saida);
                o.start(t);
                o.stop(t + dur);
            }
        },
        /** Lâmina cortando o ar; o golpe forte soa mais grave e longo. */
        corte(forte = false, pan = 0) {
            if (!ligado || !ctx) return;
            raspado(1, pontoSonoro(pan), forte ? { frequencia: 620, duracao: 0.34, volume: 0.34 } : { frequencia: 1500, duracao: 0.17, volume: 0.22 });
        },
        /** Pancada no corpo: baque grave e couro. */
        baque(v = 1, pan = 0) {
            if (!ligado || !ctx) return;
            const t = ctx.currentTime;
            const saida = pontoSonoro(pan);
            const o = ctx.createOscillator();
            const g = ctx.createGain();
            o.frequency.setValueAtTime(150, t);
            o.frequency.exponentialRampToValueAtTime(48, t + 0.14);
            g.gain.setValueAtTime(0.42 * v, t);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
            o.connect(g).connect(saida);
            o.start(t);
            o.stop(t + 0.22);
            raspado(v, saida, { frequencia: 760, duracao: 0.11, volume: 0.3 });
        },
        /** Aparo: lâmina que escorrega no umbo, mais limpa que o choque comum. */
        tinido() {
            if (!ligado || !ctx) return;
            const t = ctx.currentTime;
            const saida = pontoSonoro();
            for (const [f, dur, vol] of [[1870, 0.9, 0.09], [2790, 0.7, 0.06], [4630, 0.45, 0.04], [7010, 0.2, 0.025]]) {
                const o = ctx.createOscillator();
                const g = ctx.createGain();
                o.frequency.value = f;
                g.gain.setValueAtTime(vol, t);
                g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
                o.connect(g).connect(saida);
                o.start(t);
                o.stop(t + dur);
            }
        },
        /** Trompa da abertura dos jogos: quintas abertas em metal. */
        trompa(notas = [0, 4, 7]) {
            if (!ligado || !ctx) return;
            const t = ctx.currentTime;
            notas.forEach((n, i) => {
                const q = t + i * 0.34;
                const dur = i === notas.length - 1 ? 1.5 : 0.3;
                const g = ctx.createGain();
                const f = ctx.createBiquadFilter();
                f.type = 'lowpass';
                f.frequency.setValueAtTime(500, q);
                f.frequency.linearRampToValueAtTime(1900, q + 0.08);
                f.frequency.linearRampToValueAtTime(900, q + dur);
                g.gain.setValueAtTime(0, q);
                g.gain.linearRampToValueAtTime(0.085, q + 0.05);
                g.gain.setValueAtTime(0.075, q + dur * 0.7);
                g.gain.linearRampToValueAtTime(0, q + dur);
                for (const k of [1, 1.004, 0.5]) {
                    const o = ctx.createOscillator();
                    o.type = 'sawtooth';
                    o.frequency.value = hz(n + 7) * k;
                    o.connect(f);
                    o.start(q);
                    o.stop(q + dur + 0.02);
                }
                f.connect(g).connect(pontoSonoro());
            });
        },
        revoada(pan) { estalos(46, 0.9, 900, 0.16, pan); },
        portao() {
            if (!ligado || !ctx) return;
            const t = ctx.currentTime;
            const o = ctx.createOscillator();
            const f = ctx.createBiquadFilter();
            const g = ctx.createGain();
            o.type = 'sawtooth';
            o.frequency.setValueAtTime(46, t);
            o.frequency.linearRampToValueAtTime(71, t + 1.2);
            o.frequency.linearRampToValueAtTime(52, t + 3);
            f.type = 'bandpass';
            f.frequency.value = 430;
            f.Q.value = 4;
            g.gain.setValueAtTime(0, t);
            g.gain.linearRampToValueAtTime(0.16, t + 0.3);
            g.gain.linearRampToValueAtTime(0, t + 3.1);
            o.connect(f).connect(g).connect(pontoSonoro());
            o.start(t);
            o.stop(t + 3.2);
        },
        get ligado() { return ligado; },
        alterna(v = !ligado) {
            if (v && !ctx && !monta()) return false;
            ligado = v;
            if (!ctx) return ligado;
            if (v) ctx.resume().catch(() => {});
            mestre.gain.cancelScheduledValues(ctx.currentTime);
            mestre.gain.setTargetAtTime(v ? 0.85 : 0, ctx.currentTime, 0.35);
            if (v) proxima = Math.max(proxima, ctx.currentTime + 1.5);
            return ligado;
        },
        pausa(oculta) {
            if (!ctx) return;
            if (oculta) ctx.suspend().catch(() => {});
            else if (ligado) ctx.resume().catch(() => {});
        },
        retoma() {
            if (ligado && ctx && ctx.state !== 'running') ctx.resume().catch(() => {});
        },
        pisa(piso, forca, pan) {
            if (!ligado || ctx?.state !== 'running') return;
            const saida = pontoSonoro(pan);
            if (piso === 'sand') {
                playFootfall(ctx, saida, 'grass', forca * 0.58);
                raspado(forca, saida, areia);
            } else playFootfall(ctx, saida, piso, forca);
            if (Math.random() < 0.48) raspado(forca, saida, couro);
        },
        atualiza(dt, { rajada, agua, hora, planta, plateia = 0, mao = 0, recinto = 0, panAgua = 0, panPovo = 0, panMao = 0 }) {
            if (!ligado || ctx?.state !== 'running') return;
            relogio += dt;
            passaro -= dt;
            atualizaEm -= dt;
            if (atualizaEm > 0) return;
            atualizaEm = 0.05;
            const t = ctx.currentTime;
            const alvo = (p, v, k = 0.25) => p.setTargetAtTime(v, t, k);
            alvo(nos.reflexo.gain, 0.025 + 0.16 * Math.min(1, plateia + recinto * 1.8), 0.35);
            if (nos.agua.pan) {
                alvo(nos.agua.pan.pan, panAgua);
                alvo(nos.espuma.pan.pan, panAgua);
                alvo(nos.povo.pan.pan, panPovo * 0.32);
                alvo(nos.povo2.pan.pan, panPovo * 0.56);
                alvo(nos.rocar.pan.pan, panMao * 0.75, 0.08);
            }
            const urro = plateia * (0.86 + 0.14 * Math.sin(relogio * 1.7) * Math.sin(relogio * 0.63));
            alvo(nos.povo.g.gain, urro * 0.95 * (1 - recinto * 0.27), 0.4);
            alvo(nos.povo2.g.gain, urro * urro * 0.60, 0.3);
            alvo(nos.povo3.g.gain, urro * urro * 0.05, 0.3);
            alvo(nos.povo.f.frequency, 430 + 330 * plateia - recinto * 215, 0.5);
            alvo(nos.rocar.g.gain, mao * (0.020 + 0.012 * Math.sin(relogio * 9) * Math.sin(relogio * 5.3)), 0.06);
            alvo(nos.vento.g.gain, (0.13 + rajada * 0.30) * (1 - recinto * 0.72));
            alvo(nos.vento.f.frequency, 220 + rajada * 520);
            alvo(nos.folhas.g.gain, 0.004 + rajada * 0.022 * planta);
            const perto = 1 - smoothstep(6, 75, agua);
            alvo(nos.agua.g.gain, perto * perto * 0.34);
            alvo(nos.espuma.g.gain, perto * perto * 0.028);
            alvo(nos.agua.f.frequency, 800 + 260 * Math.sin(relogio * 3.1) * Math.sin(relogio * 1.7), 0.1);
            const dia = (plateia > 0 ? 0 : 1) * smoothstep(7.5, 10, hora) * (1 - smoothstep(18.2, 19, hora));
            const canto = dia * (0.55 + 0.45 * Math.sin(relogio * 0.21)) * (1 - 0.7 * perto);
            alvo(nos.cig.g.gain, 0.011 * canto);
            alvo(nos.am.gain, 0.011 * canto);
            if (passaro < 0 && dia > 0.1) { trina(); passaro = 1.5 + Math.random() * 7; }
            if (proxima < t - 1) proxima = t + 0.15;
            while (proxima < t + 0.6) proxima += frase(Math.max(proxima, t + 0.05));
        }
    };
}

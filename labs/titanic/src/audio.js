/**
 * audio — mar, casco, gelo, vapor, gente e música.
 * Laços e efeitos vêm de assets/audio/ (gerados por tools/sound.py e tools/score.py, créditos em fontes.md), baixados só depois de start().
 * Vento, esteira, vapor, raspada, água profunda, telégrafo e sonar são sintetizados aqui, e também a reserva de cada arquivo que falhar.
 *
 * Caminho do sinal: navio → [ar: filtro e ganho por distância] → geral → limitador → saída. Mar, vento e trilha não passam pelo ar.
 */
const BASE = new URL('../assets/audio/', import.meta.url).href;
const mtof = (m) => 440 * 2 ** ((m - 69) / 12);

/** Todo laço tem .25 s repetidos em cada ponta: a volta cai sempre em conteúdo contínuo, qualquer que seja o atraso do decodificador. */
const PAD = .25;
/** [duração exata do laço em s, ganho em nível 1, passa pelo ar?] */
const LOOPS = {
    sea: [24, 2.2, false], oars: [14, 1.7, false], port: [24, 1.3, false], fire: [9, 1.3, false], engine: [8, 1.6, true],
    crowd: [20, 1.2, true], panic: [24, 1.25, true], flood: [12, 1.2, true], creak: [20, 1.4, true]
};
const SYNTH = { wash: [.62, false], wind: [.9, false], steam: [.5, true], grind: [.22, true], deep: [1, false], room: [.55, false] };
/** [duração do laço, é a orquestra do navio?]: a orquestra soa de dentro da cena, a trilha não. */
const SONGS = {
    theme: [75.78947, false], voyage: [48, false], dusk: [72.72727, false], dread: [58.18182, false], impact: [48.69565, false], elegy: [61.2, false], depths: [62.4, false],
    waltz: [66.97674, true], hymn: [67.92, true], ceili: [95.2381, true], galop: [58.18182, true]
};
/** Folha de sons curtos: posição em s, duração em s. */
const KIT = { step: [[0, .5], [1.5, .5], [3, .5], [4.5, .5], [6, .5], [7.5, .5]], door: [[9, 1.45]], snap: [[10.5, 1], [12, 1]], spark: [[13.5, 1.3], [15, 1.3]], whistle: [[16.5, 1.48]] };
const MORSE = { A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---', K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..' };

/** Reserva das músicas: melodia [nota MIDI, tempos] e baixo por compasso. */
const A = [[71, 3], [69, 2], [67, 1], [67, 2], [64, 1], [64, 3]];
const THEME = [[78, 2], [76, 1], [74, 1.5], [71, 1.5], [79, 2], [78, .5], [76, .5], [76, 3], [78, 1], [83, 2], [81, 1.5], [78, 1.5], [79, 1], [78, 1], [74, 1], [76, 3]];
const BACKUP = {
    hymn: { beat: .68, bar: 6, mel: [...A, [62, 3], [67, 2], [71, 1], [69, 4], [0, 2], ...A, [62, 2], [67, 1], [66, 2], [69, 1], [67, 5], [0, 1]], low: [43, 48, 43, 50, 43, 48, 50, 43] },
    waltz: { beat: .35, bar: 3, mel: [[62, 1], [66, 1], [69, 1], [69, 2], [81, 1], [81, 2], [78, 1], [78, 2], [62, 1], [62, 1], [66, 1], [69, 1], [69, 2], [81, 1], [81, 2], [79, 1], [79, 2], [61, 1], [61, 1], [64, 1], [71, 1], [71, 2], [83, 1], [83, 2], [79, 1], [79, 2], [61, 1]], low: [50, 50, 50, 50, 50, 50, 45, 45, 45, 45] },
    theme: { beat: .79, bar: 3, mel: THEME, low: [47, 43, 40, 45, 47, 42, 43, 45] },
    voyage: { beat: .5, bar: 3, mel: THEME.map(([m, b]) => [m - 7, b]), low: [40, 48, 45, 38, 40, 47, 48, 50] },
    elegy: { beat: 1.2, bar: 3, mel: THEME.map(([m, b]) => [m - 12, b]), low: [47, 43, 40, 45, 47, 42, 43, 45] },
    dread: { beat: .9, bar: 4, mel: [[36, 4], [37, 4], [36, 4], [39, 2], [37, 2]], low: [24, 24, 24, 24] }
};

export function createAudio() {
    let ctx = null;
    let master;
    let air = {};
    let blast = {};
    let wet;
    let noise;
    let volume = .7;
    let muted = false;
    let meters = 0;
    let indoor = 0;
    let song = null;
    const beds = {};
    const bytes = new Map();
    const pcm = new Map();
    const last = {};

    // ---------------------------------------------------------------- base
    function buffer(sec, fill, channels = 1, rate = ctx.sampleRate) {
        const b = ctx.createBuffer(channels, Math.round(sec * rate), rate);
        for (let c = 0; c < channels; c++) fill(b.getChannelData(c), rate);
        return b;
    }
    /** Fecha o laço de um ruído por fusão de igual potência. */
    function seam(d) {
        const n = 4096;
        for (let i = 0; i < n; i++) { const a = i / n; d[i] = d[i] * Math.sqrt(a) + d[d.length - n + i] * Math.sqrt(1 - a); }
    }
    function makeNoise() {
        const white = buffer(6, (d) => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; seam(d); }, 2);
        const brown = buffer(9, (d) => { let l = 0; for (let i = 0; i < d.length; i++) { l = (l + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = l * 3.4; } seam(d); }, 2);
        // rajada: curva aleatória lisa entre -1 e 1, uma mudança por segundo, usada como modulador
        const gust = buffer(32, (d, rate) => { const p = Array.from({ length: 32 }, () => Math.random() * 2 - 1); for (let i = 0; i < d.length; i++) { const x = i / rate; const k = Math.floor(x); const s = x - k; d[i] = p[k % 32] + (p[(k + 1) % 32] - p[k % 32]) * s * s * (3 - 2 * s); } }, 1, 8000);
        return { white, brown, gust };
    }
    const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    function filter(type, f, q = .7) {
        const b = ctx.createBiquadFilter();
        b.type = type;
        b.frequency.value = f;
        b.Q.value = q;
        return b;
    }
    function loop(buf, from = 0, len = buf.duration - 4096 / buf.sampleRate, rate = 1) {
        const s = ctx.createBufferSource();
        s.buffer = buf;
        s.loop = true;
        s.loopStart = from;
        s.loopEnd = from + len;
        s.playbackRate.value = rate;
        return s;
    }
    const ease = (param, v, tau) => param.setTargetAtTime(v, ctx.currentTime, tau);

    function start() {
        if (ctx) { ctx.resume?.(); return; }
        const C = window.AudioContext || window.webkitAudioContext;
        if (!C) return;
        ctx = new C();
        noise = makeNoise();
        master = gain(muted ? 0 : volume);
        const limit = ctx.createDynamicsCompressor();
        limit.threshold.value = -9;
        limit.knee.value = 6;
        limit.ratio.value = 20;
        limit.attack.value = .003;
        limit.release.value = .18;
        // teto: reta até .7 e joelho até .97; o que passar do limitador dobra em vez de cortar
        const clip = ctx.createWaveShaper();
        clip.curve = Float32Array.from({ length: 2049 }, (_, i) => { const x = i / 512 - 2; const a = Math.abs(x); return Math.sign(x) * (a < .7 ? a : .7 + .27 * Math.tanh((a - .7) / .27)); });
        master.connect(gain(.8)).connect(limit).connect(gain(.5)).connect(clip).connect(ctx.destination);
        // o ar abafa a voz e a música do navio; os estrondos perdem agudos, mas pouco volume
        air = { f: filter('lowpass', 18000, .3), g: gain(1, master) };
        air.f.connect(air.g);
        blast = { f: filter('lowpass', 18000, .3), g: gain(1, master) };
        blast.f.connect(blast.g);
        const conv = ctx.createConvolver();
        conv.buffer = buffer(1.7, (d, r) => { let l = 0; for (let i = 0; i < d.length; i++) { l += ((Math.random() * 2 - 1) - l) * .45; d[i] = l * Math.exp(-i / r * 4.6) * Math.min(1, i / r / .012); } }, 2);
        wet = gain(1);
        wet.connect(conv).connect(master);
        distance(meters);
        for (const n of ['kit', 'sea']) load(n);
        setTimeout(prefetch, 6000);
    }
    /** Traz o resto um a um, sem disputar rede com a cena. */
    async function prefetch() {
        for (const n of ['horn', 'theme', 'bell', 'crash', 'groans', 'splash', 'creak', 'voyage', 'waltz', 'dread', 'impact', 'crowd', 'rocket', 'galop', 'hymn', 'shout', 'panic', 'oars', 'funnel', 'rupture', 'plunge', 'elegy']) {
            if (muted || navigator.connection?.saveData) return;
            await fetchBytes(n);
        }
    }
    function fetchBytes(name) {
        if (!bytes.has(name)) bytes.set(name, fetch(`${BASE}${name}.mp3`).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).catch(() => { setTimeout(() => bytes.delete(name), 20000); return null; }));
        return bytes.get(name);
    }
    /** Áudio decodificado, ou null. O PCM ocupa muita memória: fica só enquanto está em uso (`keep` s); os bytes ficam. */
    function load(name, keep = 45) {
        let e = pcm.get(name);
        if (!e) {
            e = { data: fetchBytes(name).then((b) => b && new Promise((ok) => { ctx.decodeAudioData(b.slice(0), ok, () => ok(null))?.catch?.(() => ok(null)); })) };
            pcm.set(name, e);
        }
        clearTimeout(e.timer);
        if (name !== 'kit' && name !== 'splash') e.timer = setTimeout(() => pcm.delete(name), keep * 1000);
        return e.data;
    }

    // ---------------------------------------------------------------- ambiente contínuo
    /** Vento e água: ruído em faixas, com a rajada mexendo em filtro e volume. */
    function synth(name, out) {
        const nodes = [];
        const band = (buf, type, f, q, g, sway = 0, breathe = 0, rate = 1, swing = 1) => {
            const s = loop(buf);
            const b = filter(type, f, q);
            const v = gain(g, out);
            s.connect(b).connect(v);
            s.start(0, Math.random() * 4);
            nodes.push(s);
            if (sway || breathe) {
                const m = loop(noise.gust, 0, 32, rate * swing);
                m.connect(gain(f * sway)).connect(b.frequency);
                m.connect(gain(g * breathe)).connect(v.gain);
                m.start(0, Math.random() * 30);
                nodes.push(m);
            }
        };
        const { white: w, brown: b } = noise;
        ({
            wash() { band(w, 'bandpass', 780, .45, .5, .3, .5, .5); band(w, 'highpass', 3200, .4, .07, 0, .8, .9); band(b, 'lowpass', 190, .6, .7, .1, .3, .4); },
            wind() { band(w, 'bandpass', 380, 1.7, .55, .45, .75, .33); band(w, 'bandpass', 1150, 5, .12, .3, .95, .5); band(b, 'lowpass', 240, .5, .6, .2, .6, .3); },
            steam() { band(w, 'highpass', 900, .5, .5, .1, .12, 5); band(w, 'bandpass', 430, .7, .7, .1, .2, 7); band(b, 'lowpass', 170, .8, .8, 0, .3, 9); },
            grind() { band(b, 'bandpass', 170, 1.6, 2.4, .4, .7, 8); band(w, 'bandpass', 1300, 2.2, .3, .4, .95, 11); },
            deep() { band(b, 'lowpass', 120, 1.1, 1, .3, .4, .25); band(b, 'bandpass', 330, 3, .3, .3, .9, .3); },
            room() { band(b, 'lowpass', 210, .5, 1, .1, .1, .4); band(w, 'bandpass', 1700, .4, .012); },
            // reservas dos arquivos
            sea() { band(b, 'lowpass', 620, .4, .55, .35, .5, .45); band(w, 'bandpass', 1500, .4, .05, .3, .9, .6); },
            engine() { band(b, 'lowpass', 92, 5, .28, 0, .3, 5); },
            fire() { band(b, 'bandpass', 260, .8, .5, .3, .3, 6); },
            flood() { band(w, 'bandpass', 420, .8, .16, .4, .4, 4); band(b, 'lowpass', 200, .7, .4); },
            creak() { band(b, 'bandpass', 240, 14, .5, .4, .95, .8); },
            oars() { band(w, 'bandpass', 900, .8, .07, .3, 1, 1.4); },
            crowd() { band(w, 'bandpass', 520, 1.6, .16, .35, .5, 4); band(w, 'bandpass', 1400, 2, .05, .3, .7, 6); },
            panic() { band(w, 'bandpass', 760, 2.4, .16, .4, .7, 5); band(w, 'bandpass', 1500, 5, .07, .3, .95, 3); },
            port() { band(w, 'bandpass', 520, 1.6, .1, .35, .5, 4); band(b, 'lowpass', 420, .5, .3, .3, .4, .4); }
        })[name]();
        return nodes;
    }
    function bed(name) {
        const file = LOOPS[name];
        const out = gain(0, (file ?? SYNTH[name]).at(-1) ? air.f : master);
        const b = beds[name] = { out, nodes: [], idle: 0, trim: file ? file[1] : SYNTH[name][0] };
        if (!file) { b.nodes = synth(name, out); return b; }
        load(name).then((buf) => {
            if (beds[name] !== b) return;
            if (!buf) { b.nodes = synth(name, out); return; }
            const s = loop(buf, PAD * .6, file[0]);
            s.connect(out);
            s.start(0, PAD + Math.random() * file[0] * .9);
            b.nodes = [s];
        });
        return b;
    }
    /** Níveis contínuos de 0 a 1; chave ausente = 0. Laço calado há 12 s é desmontado. */
    function set(levels) {
        if (!ctx) return;
        const now = ctx.currentTime;
        indoor = levels.room > .05 ? 1 : 0;
        for (const name in { ...LOOPS, ...SYNTH }) {
            const v = muted ? 0 : Math.min(1, Math.max(0, levels[name] ?? 0));
            const b = beds[name] ?? (v ? bed(name) : null);
            if (!b) continue;
            if (b.v !== v) { b.v = v; ease(b.out.gain, v * b.trim, .5); b.idle = now; }
            if (!v && now - b.idle > 12) { for (const n of b.nodes) n.stop(); b.out.disconnect(); delete beds[name]; }
        }
    }
    /** Metros entre a câmera e o navio. */
    function distance(m) {
        meters = Math.max(0, m || 0);
        if (!ctx) return;
        const cut = Math.min(18000, Math.max(750, 17000 / (1 + meters / 95)));
        ease(air.f.frequency, cut, .25);
        ease(air.g.gain, 1 / (1 + meters / 190), .25);
        ease(blast.f.frequency, Math.min(20000, Math.max(1500, cut * 1.5)), .25);
        ease(blast.g.gain, 1 / Math.sqrt(1 + meters / 420), .25);
    }

    // ---------------------------------------------------------------- efeitos
    function burst({ freq = 400, to = freq, dur = 1, g: v = .5, type = 'lowpass', q = 1, attack = .005, at = 0, dest = blast.f }) {
        const t = ctx.currentTime + at;
        const s = loop(noise.white);
        const f = filter(type, freq, q);
        f.frequency.setValueAtTime(freq, t);
        f.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
        const g = gain(0, dest);
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(v, t + attack);
        g.gain.exponentialRampToValueAtTime(.0004, t + dur);
        s.connect(f).connect(g);
        s.start(t, Math.random() * 4);
        s.stop(t + dur + .1);
    }
    function tone(freq, dur, v, { type = 'sine', at = 0, attack = .005, to = freq, dest = master } = {}) {
        const t = ctx.currentTime + at;
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.setValueAtTime(freq, t);
        if (to !== freq) o.frequency.exponentialRampToValueAtTime(to, t + dur);
        const g = gain(0, dest);
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(v, t + attack);
        g.gain.exponentialRampToValueAtTime(.0003, t + dur);
        o.connect(g);
        o.start(t);
        o.stop(t + dur + .05);
    }
    const thud = (at, k = 1) => { burst({ freq: 900, to: 50, dur: 2.2, g: .6 * k, at }); tone(64, 1.4, .4 * k, { to: 30, at, dest: blast.f }); };
    const moan = (at = 0) => { const f = 48 + Math.random() * 46; for (const m of [1, 1.51, 2.24]) tone(f * m, 3.4, .07 / m, { type: 'sawtooth', attack: .7, at, to: f * m * (.7 + Math.random() * .5), dest: wet }); };
    const reserve = {
        bell() { for (let i = 0; i < 3; i++) for (const [r, a, d] of [[1, .12, 1.8], [2.01, .07, 1.4], [2.76, .06, 1], [5.4, .03, .5]]) tone(1240 * r, d, a, { at: i * .52, dest: wet }); },
        horn() { for (const f of [104, 131, 156]) for (const [m, a] of [[1, .1], [2, .06], [3, .03]]) tone(f * m, 5, a, { type: 'triangle', attack: .25, dest: blast.f }); burst({ freq: 1200, dur: 5, g: .04, type: 'bandpass', attack: .2 }); },
        rocket() { burst({ freq: 700, to: 2600, dur: 3.2, g: .14, type: 'bandpass', q: 2, attack: .1 }); thud(5.9); },
        crash() { burst({ freq: 420, to: 90, dur: 8, g: .5, attack: .1 }); burst({ freq: 1500, to: 500, dur: 7, g: .14, type: 'bandpass', q: 3, attack: .3 }); thud(0, .6); moan(1); },
        groans: () => moan(),
        rupture() { [0, .7, 1.9, 3.1, 4.4].forEach((t) => thud(t, .8)); moan(1); moan(3); thud(8, 1); burst({ freq: 1400, to: 300, dur: 6, g: .2, attack: 2 }); },
        splash() { burst({ freq: 1600, to: 260, dur: 3, g: .3, attack: .05 }); },
        dive() { burst({ freq: 2100, to: 420, dur: .9, g: .14, attack: .02 }); },
        plunge() { burst({ freq: 300, to: 900, dur: 13, g: .35, attack: 5 }); moan(1); },
        funnel() { thud(0, .3); moan(.4); thud(4.3, .8); burst({ freq: 1600, to: 260, dur: 4, g: .35, at: 4.3 }); },
        shout() { burst({ freq: 700, to: 420, dur: .5, g: .05, type: 'bandpass', q: 6, attack: .06, dest: air.f }); },
        step() { burst({ freq: 230, to: 70, dur: .12, g: .12, dest: master }); },
        door() { burst({ freq: 420, to: 90, dur: .28, g: .2, dest: master }); tone(120, .2, .14, { to: 66 }); },
        snap() { tone(5200, .3, .12, { to: 150, dest: blast.f }); burst({ freq: 3000, dur: .06, g: .3 }); },
        spark() { for (let i = 0; i < 9; i++) burst({ freq: 3400, dur: .03, g: .16, type: 'highpass', at: Math.random() * .7 }); },
        whistle() { tone(2700, .35, .06, { type: 'triangle', dest: air.f }); tone(2700, .75, .06, { type: 'triangle', at: .5, dest: air.f }); }
    };
    /** Toca um trecho de arquivo. gap = intervalo mínimo entre repetições, em s: em 5× os toques não se empilham. */
    async function shot(file, { g = 1, dest = blast.f, rate = 1, from = 0, dur = 0, gap = .08, send = 0, name = file, late = 1.5 } = {}) {
        if (!ctx || muted) return;
        const t = ctx.currentTime;
        if (t - (last[name] ?? -99) < gap) return;
        last[name] = t;
        const buf = await load(file);
        if (ctx.currentTime - t > late) return;
        if (!buf) { reserve[name](); return; }
        const s = ctx.createBufferSource();
        s.buffer = buf;
        s.playbackRate.value = rate;
        const v = gain(g, dest);
        s.connect(v);
        if (send) v.connect(gain(send, wet));
        if (dur) s.start(0, from, dur); else s.start();
    }
    const cycle = {};
    const kit = (name, o) => { const list = KIT[name]; const i = cycle[name] = ((cycle[name] ?? -1) + 1) % list.length; return shot('kit', { name, from: list[i][0], dur: list[i][1], ...o }); };
    const vary = (d) => 1 + (Math.random() * 2 - 1) * d;
    /** Um dos n trechos de `span` s de um arquivo, sem repetir em seguida. */
    const pick = (file, n, span, o) => { const i = cycle[file] = ((cycle[file] ?? Math.floor(Math.random() * n)) + 1) % n; return shot(file, { from: i * span, dur: span - .05, ...o }); };

    const fx = {
        /** Sino da gávea: três batidas, objeto à frente. */
        bell: () => shot('bell', { g: .5, dest: air.f, gap: 2, send: .1 }),
        /** Apito triplo do navio, 6 s. */
        horn: () => shot('horn', { g: .75, gap: 5 }),
        /** Foguete de socorro: sobe com chiado e estoura 5,9 s depois. */
        rocket: () => shot('rocket', { g: 1.1, gap: 2, rate: vary(.03) }),
        /** Raspada do iceberg: 10 s, com gelo caindo no poço de proa. */
        crash: () => shot('crash', { g: .95, gap: 5 }),
        /** Gemido do aço: três variantes. */
        groan: () => pick('groans', 3, 6, { g: .85, gap: 1.2, rate: vary(.12) }),
        /** Ruptura do casco: 15 s; a popa cai de volta no mar aos 8,3 s. */
        break_: () => shot('rupture', { g: 1.05, gap: 8 }),
        /** Chaminé: estais em 0 a 1,9 s, tombo e impacto na água aos 4,3 s. */
        funnel: () => shot('funnel', { g: .9, gap: 3 }),
        /** Popa mergulhando: 14 s, auge aos 7 s. */
        plunge: () => shot('plunge', { g: .9, gap: 6 }),
        splash: () => shot('splash', { g: .55, gap: .5, rate: vary(.12) }),
        /** Corpo batendo no convés ou na parede, k de 0 a 1. */
        body(k = 1) {
            if (!ctx || muted || ctx.currentTime - (last.body ?? -9) < .16) return;
            last.body = ctx.currentTime;
            burst({ freq: 340 * vary(.3), to: 60, dur: .26, g: .3 * k, attack: .004, dest: blast.f }); tone(92 * vary(.2), .2, .22 * k, { to: 44, dest: blast.f });
        },
        /** Mergulho de uma pessoa: trecho curto do respingo, mais agudo. */
        dive: (k = 1) => shot('splash', { name: 'dive', g: .16 + .24 * k, gap: .22, rate: 1.35 * vary(.2), dur: 1.4 }),
        /** Chamado de oficial ao longe, sem palavra inteligível: quatro variantes. */
        shout: () => pick('shout', 4, 2.5, { g: .6, dest: air.f, gap: .9, rate: vary(.05) }),
        whistle: () => kit('whistle', { g: .22, dest: air.f, gap: 1.2 }),
        snap: () => kit('snap', { g: .6, gap: .1, rate: vary(.2) }),
        spark: () => kit('spark', { g: .4, gap: .2, rate: vary(.15) }),
        step: () => kit('step', { g: .5 * vary(.2), dest: master, rate: vary(.07), send: indoor ? .3 : .03 }),
        door: () => kit('door', { g: .5, dest: master, gap: .3, send: indoor ? .35 : .08 }),
        /** Piano: cada nota soma parciais levemente desafinados que morrem mais rápido no agudo. notes: [semitons a partir do dó 4, tempos]. */
        piano(notes) {
            if (!ctx || muted) return;
            let t = 0;
            for (const [n, beats] of notes) {
                const chord = [[n, .17], [n - 12, .06]];
                for (const [k, v] of chord) {
                    const f = 261.63 * 2 ** (k / 12);
                    for (let h = 1; h < 7; h++) tone(f * h * Math.sqrt(1 + .0004 * h * h), (2.6 + beats * .4) / h ** .7, v / h ** 1.5, { at: t, attack: .004, dest: h < 3 ? master : wet });
                }
                burst({ freq: 900, to: 200, dur: .05, g: .03, at: t, dest: master });
                t += beats * .42;
            }
        },
        /** Gongo do telégrafo de máquinas, n batidas. */
        gong(n) { if (!ctx || muted) return; for (let i = 0; i < n; i++) for (const [r, v, d] of [[1, .16, 1.1], [2.4, .09, .8], [3.9, .05, .5], [6.1, .02, .3]]) tone(910 * r, d, v, { at: i * .34, dest: wet }); },
        /** Grade pantográfica correndo no trilho. */
        gate() { if (!ctx || muted) return; for (let i = 0; i < 16; i++) { const at = i * .062 + Math.random() * .02; tone(1500 + Math.random() * 1900, .09, .022, { type: 'triangle', at, dest: master }); burst({ freq: 3200, to: 1200, dur: .05, g: .05, type: 'bandpass', q: 2, at, dest: master }); } burst({ freq: 700, to: 120, dur: .2, g: .22, at: 1.04, dest: master }); },
        /** Motor elétrico e cabos do elevador, por s segundos. */
        lift(s) { if (!ctx || muted) return; for (const [f, v] of [[47, .1], [94, .06], [188, .02], [282, .012]]) tone(f, s, v, { type: 'triangle', attack: .6, dest: master }); burst({ freq: 240, to: 200, dur: s, g: .09, type: 'bandpass', q: 1.2, attack: .6, dest: master }); },
        /** Cabos e madeira do timão. */
        creak() { if (!ctx || muted) return; for (let i = 0; i < 7; i++) burst({ freq: 300 + Math.random() * 500, to: 180, dur: .09, g: .12, type: 'bandpass', q: 9, at: i * .11 + Math.random() * .04, dest: master }); tone(74, .8, .05, { type: 'triangle', to: 62 }); },
        /** Volante girando e o vapor passando pela válvula. */
        steam() { if (!ctx || muted) return; fx.creak(); burst({ freq: 2600, to: 900, dur: 2.2, g: .16, type: 'bandpass', q: .7, attack: .5, at: .5, dest: master }); burst({ freq: 180, to: 90, dur: 1.9, g: .18, attack: .4, at: .7, dest: master }); },
        /** Tecido do estofado cedendo. */
        cloth() { if (!ctx || muted) return; burst({ freq: 1400, to: 300, dur: .34, g: .1, attack: .08, dest: master }); burst({ freq: 260, to: 90, dur: .22, g: .14, at: .12, dest: master }); },
        page() { if (!ctx || muted) return; burst({ freq: 5200, to: 1800, dur: .26, g: .09, type: 'highpass', attack: .06, dest: master }); burst({ freq: 3600, to: 1400, dur: .16, g: .06, type: 'bandpass', q: 1, at: .17, dest: master }); },
        click() { if (!ctx || muted) return; burst({ freq: 2600, dur: .03, g: .22, type: 'bandpass', q: 3, dest: master }); burst({ freq: 900, dur: .04, g: .16, at: .035, dest: master }); },
        /** Pá raspando no carvão, arremesso e o fogo pegando. */
        coal() { if (!ctx || muted) return; burst({ freq: 2400, to: 900, dur: .4, g: .2, type: 'bandpass', q: 1.4, attack: .05, dest: master }); for (let i = 0; i < 6; i++) burst({ freq: 700 + Math.random() * 900, to: 200, dur: .07, g: .16, at: .55 + Math.random() * .25, dest: master }); burst({ freq: 240, to: 700, dur: 2.4, g: .3, at: .7, attack: .5, dest: wet }); },
        /** Centelha rotativa do Marconi, ~500 Hz, ouvida no fone. Ponto = 1 unidade, traço = 3, entre letras 3, entre palavras 7. */
        morse(text) {
            if (!ctx || muted) return;
            const u = .075;
            let t = ctx.currentTime + .05;
            const key = gain(0, master);
            const band = filter('bandpass', 1100, .6);
            const o = ctx.createOscillator();
            o.type = 'sawtooth';
            o.frequency.value = 504;
            const n = loop(noise.white);
            o.connect(gain(.5)).connect(band);
            n.connect(gain(.16)).connect(band);
            band.connect(key);
            o.start();
            n.start();
            for (const c of text.toUpperCase()) {
                if (c === ' ') { t += u * 4; continue; }
                for (const s of MORSE[c] ?? '') {
                    const d = s === '.' ? u : u * 3;
                    key.gain.setTargetAtTime(.13, t, .002);
                    key.gain.setTargetAtTime(0, t + d, .003);
                    t += d + u;
                }
                t += u * 2;
            }
            o.stop(t + .1);
            n.stop(t + .1);
        },
        /** Vidro que estoura e cai em cacos, k de 0 a 1. */
        glass(k = 1) {
            if (!ctx || muted) return;
            burst({ freq: 5200, to: 1500, dur: .5, g: .34 * k, type: 'highpass', attack: .002, dest: master });
            burst({ freq: 900, to: 160, dur: .4, g: .4 * k, dest: blast.f });
            for (let i = 0; i < 26; i++) { const at = .04 + Math.random() ** 1.6 * 1.7; tone(2300 + Math.random() * 5200, .12 + Math.random() * .2, .035 * k * (1 - at * .4), { type: 'triangle', at, attack: .001, dest: i % 3 ? master : wet }); }
        },
        /** Louça quebrando no piso. */
        china(k = 1) {
            if (!ctx || muted || ctx.currentTime - (last.china ?? -9) < .12) return;
            last.china = ctx.currentTime;
            burst({ freq: 3600, to: 1200, dur: .16, g: .2 * k, type: 'bandpass', q: 1.2, attack: .002, dest: master });
            for (let i = 0; i < 7; i++) tone(1500 + Math.random() * 2600, .1, .04 * k, { type: 'triangle', at: Math.random() * .28, attack: .001, dest: master });
        },
        /** Móvel batendo em móvel ou parede, k de 0 a 1. */
        knock(k = 1) {
            if (!ctx || muted || ctx.currentTime - (last.knock ?? -9) < .14) return;
            last.knock = ctx.currentTime;
            const f = 150 + Math.random() * 130;
            burst({ freq: 1100 * vary(.4), to: 180, dur: .14, g: .22 * k, attack: .002, dest: master });
            tone(f, .16, .16 * k, { to: f * .6, dest: master });
        },
        /** Porta arrombada pela água: madeira, ferragem e o jorro que vem atrás. */
        burst(k = 1) {
            if (!ctx || muted) return;
            thud(0, .5 * k);
            for (let i = 0; i < 6; i++) burst({ freq: 1400 + Math.random() * 1200, to: 300, dur: .08, g: .24 * k, type: 'bandpass', q: 2, at: i * .035 + Math.random() * .03, dest: master });
            burst({ freq: 2600, to: 480, dur: 3.6, g: .34 * k, attack: .12, at: .1, dest: master });
        },
        sonar() { if (!ctx || muted) return; tone(1180, 1.7, .05, { dest: wet }); tone(1180, .9, .016, { at: 1.15, dest: wet }); }
    };

    // ---------------------------------------------------------------- música
    function strings(m, dur, t, v, bright, out) {
        const g = gain(0, out);
        const f = filter('lowpass', bright);
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(v, t + Math.min(.16, dur * .3));
        g.gain.setValueAtTime(v * .85, t + dur * .8);
        g.gain.linearRampToValueAtTime(0, t + dur + .14);
        for (const d of [-5, 4]) {
            const o = ctx.createOscillator();
            o.type = 'sawtooth';
            o.frequency.value = mtof(m);
            o.detune.value = d;
            o.connect(f);
            o.start(t);
            o.stop(t + dur + .2);
        }
        f.connect(g);
    }
    /** Toca a reserva: cordas sintetizadas, agendadas 1,2 s à frente. */
    function perform(mine, { beat, bar, mel, low }) {
        let i = 0;
        let j = 0;
        let next = ctx.currentTime + .2;
        let bass = next;
        const tick = () => {
            const to = ctx.currentTime + 1.2;
            for (; next < to; i++) { const [m, b] = mel[i % mel.length]; if (m) strings(m, b * beat, next, .05, 2200, mine.out); next += b * beat; }
            for (; bass < to; j++) { const m = low[j % low.length]; strings(m, bar * beat * .97, bass, .05, 700, mine.out); strings(m + 12, bar * beat * .97, bass, .025, 900, mine.out); bass += bar * beat; }
        };
        tick();
        mine.timer = setInterval(tick, 400);
    }
    /** Música: nome de SONGS (trilha ou músicos do navio) ou null. Troca com fusão. */
    function music(name, v = 1) {
        if (!ctx) return;
        if (muted || !SONGS[name]) name = null;
        if (song?.name === name) { if (song && song.v !== v) { song.v = v; ease(song.out.gain, v, .6); } return; }
        if (song) {
            const old = song;
            clearInterval(old.timer);
            ease(old.out.gain, 0, 1.1);
            setTimeout(() => { old.source?.stop(); old.out.disconnect(); }, 7000);
        }
        song = null;
        if (!name) return;
        const [len, ship] = SONGS[name];
        const mine = song = { name, v, out: gain(0, ship ? air.f : master) };
        if (ship) mine.out.connect(gain(.12, wet));
        load(name, 20).then((buf) => {
            if (song !== mine) return;
            ease(mine.out.gain, mine.v, .7);
            if (!buf) { perform(mine, BACKUP[name] ?? (ship ? BACKUP.waltz : BACKUP.theme)); return; }
            mine.source = loop(buf, PAD * .6, len);
            mine.source.connect(mine.out);
            mine.source.start(0, PAD);
        });
    }

    return {
        start, set, fx, music, distance,
        volume(v) { volume = v; if (ctx) ease(master.gain, muted ? 0 : v, .05); },
        mute(m) { muted = m; if (ctx) ease(master.gain, m ? 0 : volume, .05); },
        suspend() { ctx?.suspend?.(); },
        resume() { ctx?.resume?.(); },
        get ready() { return !!ctx; }
    };
}

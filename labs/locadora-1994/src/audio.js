/**
 * Som da loja: vozes gravadas (assets/voz), baixadas quando a pessoa entra, e o resto sintetizado
 * com Web Audio. O ambiente é reator de lâmpada fluorescente e rua à noite.
 */

const MUTE_KEY = 'locadora:mudo';
let ctx = null;
let out = null;
let noise = null;
let loja = null;
let muted = read();

function read() {
    try {
        return localStorage.getItem(MUTE_KEY) === '1';
    } catch (err) {
        return false;
    }
}

export const mudo = () => muted;

export function silencia(value) {
    muted = value;
    try {
        localStorage.setItem(MUTE_KEY, value ? '1' : '0');
    } catch (err) {
        /* Storage pode falhar em modo privado. */
    }
    if (out) out.gain.setTargetAtTime(value ? 0 : 1, ctx.currentTime, .04);
}

/** Precisa sair de um toque ou clique, por exigência dos navegadores. */
export function acorda() {
    try {
        if (!ctx) {
            ctx = new (window.AudioContext || window.webkitAudioContext)();
            out = ctx.createGain();
            out.gain.value = muted ? 0 : 1;
            out.connect(ctx.destination);
            noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
            const data = noise.getChannelData(0);
            for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
            ambiente();
        }
        if (ctx.state !== 'running') ctx.resume()?.catch?.(() => {});
    } catch (err) {
        ctx = null;
    }
}

document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend?.();
    else ctx.resume?.();
});

const buffers = {};
let mapa = null;

/** Baixa a voz de uma pessoa. Chamar antes de ela chegar ao balcão. */
export async function chama(quem) {
    if (!ctx || buffers[quem]) return;
    try {
        mapa ||= await (await fetch('assets/voz/falas.json')).json();
        buffers[quem] ||= await ctx.decodeAudioData(await (await fetch(`assets/voz/${quem}.mp3`)).arrayBuffer());
    } catch (err) {
        /* Sem voz, fica o balão. */
    }
}

/** Toca a fala e devolve quanto ela dura, em ms. Sem áudio, estima pelo tamanho do texto. */
export function diz(quem, grupo, i, texto, { telefone = false } = {}) {
    const estimado = 500 + texto.length * 55;
    if (!ctx || !buffers[quem] || ctx.state !== 'running') return estimado;
    const [inicio, dura] = mapa[quem][grupo][i];
    const source = ctx.createBufferSource();
    source.buffer = buffers[quem];
    let node = source;
    if (telefone) {
        for (const [type, freq] of [['highpass', 420], ['lowpass', 2900]]) {
            const f = ctx.createBiquadFilter();
            f.type = type;
            f.frequency.value = freq;
            node = node.connect(f);
        }
    }
    node.connect(out);
    source.start(0, inicio, dura);
    return dura * 1000;
}

function hiss(freq, dur, gain, { delay = 0, q = 1, to = freq, type = 'bandpass' } = {}) {
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + delay;
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const g = ctx.createGain();
    source.buffer = noise;
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freq, t);
    filter.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + .004);
    g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    source.connect(filter).connect(g).connect(out);
    source.start(t, Math.random(), dur + .02);
}

function tone(freq, dur, gain, { delay = 0, type = 'sine', to = freq } = {}) {
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + .003);
    g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + dur + .02);
}

export const sfx = {
    /** Sininho preso na porta. */
    porta() {
        for (const [f, d] of [[2350, 0], [2790, .09], [2350, .2]]) for (const [m, k] of [[1, 1], [2.76, .4], [5.4, .18]]) tone(f * m, .9 * k + .15, .03 * k, { delay: d });
        tone(90, .16, .12, { delay: .5, to: 60 });
    },
    fita() {
        hiss(1500, .05, .2, { to: 600 });
        tone(190, .06, .12, { to: 110, type: 'triangle' });
        hiss(2600, .03, .09, { delay: .05 });
    },
    caixa() {
        hiss(3000, .05, .09, { to: 1200 });
        tone(2093, .7, .05, { delay: .06 });
        tone(4186, .4, .02, { delay: .06 });
        hiss(500, .16, .16, { delay: .1, to: 180 });
    },
    capa: () => hiss(1200, .12, .08, { to: 2600 }),
    clique: () => tone(700, .03, .05, { type: 'triangle', to: 420 }),
    toca(vezes = 2) {
        for (let v = 0; v < vezes; v++) for (let i = 0; i < 18; i++) tone(i % 2 ? 1180 : 1480, .06, .035, { delay: v * 1.7 + i * .05, type: 'triangle' });
    },
    bom: () => [523, 659, 784].forEach((f, i) => tone(f, .3, .045, { delay: i * .09, type: 'triangle' })),
    ruim: () => [330, 262].forEach((f, i) => tone(f, .34, .04, { delay: i * .13, type: 'triangle' }))
};

/** Motor da rebobinadora: sobe de tom até o fim da fita. Devolve a função que para. */
export function motor(segundos) {
    if (!ctx || ctx.state !== 'running') return () => {};
    const t = ctx.currentTime;
    const g = ctx.createGain();
    const o = ctx.createOscillator();
    const f = ctx.createBiquadFilter();
    const n = ctx.createBufferSource();
    const ng = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(74, t);
    o.frequency.linearRampToValueAtTime(168, t + segundos);
    f.type = 'lowpass';
    f.frequency.value = 620;
    n.buffer = noise;
    n.loop = true;
    ng.gain.value = .16;
    g.gain.setValueAtTime(.0001, t);
    g.gain.exponentialRampToValueAtTime(.045, t + .3);
    o.connect(f);
    n.connect(ng).connect(f);
    f.connect(g).connect(out);
    o.start(t);
    n.start(t);
    return () => {
        const fim = ctx.currentTime;
        g.gain.setTargetAtTime(.0001, fim, .05);
        o.stop(fim + .4);
        n.stop(fim + .4);
        tone(120, .08, .3, { to: 60 });
        hiss(1800, .05, .3, { to: 500 });
    };
}

function ambiente() {
    loja = ctx.createGain();
    loja.connect(out);
    for (const [f, k, type] of [[120, .006, 'sawtooth'], [240, .003, 'sine']]) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        const filtro = ctx.createBiquadFilter();
        o.type = type;
        o.frequency.value = f;
        filtro.type = 'lowpass';
        filtro.frequency.value = 900;
        g.gain.value = k;
        o.connect(filtro).connect(g).connect(loja);
        o.start();
    }
    const rua = ctx.createBufferSource();
    const filtro = ctx.createBiquadFilter();
    const g = ctx.createGain();
    const lfo = ctx.createOscillator();
    const fundo = ctx.createGain();
    rua.buffer = noise;
    rua.loop = true;
    filtro.type = 'lowpass';
    filtro.frequency.value = 260;
    g.gain.value = .03;
    lfo.frequency.value = .07;
    fundo.gain.value = .02;
    lfo.connect(fundo).connect(g.gain);
    rua.connect(filtro).connect(g).connect(loja);
    rua.start();
    lfo.start();
}

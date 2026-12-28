/**
 * Som da mesa: vozes gravadas (assets/voz) e o resto sintetizado com Web Audio, sem mais arquivos.
 * O ambiente é murmúrio de bar, compressor de geladeira e um tilintar de vez em quando.
 */

const MUTE_KEY = 'truco:mudo';
let ctx = null;
let out = null;
let noise = null;
let voices = null;
let bar = null;
let muted = read();

function read() {
    try {
        return localStorage.getItem(MUTE_KEY) === '1';
    } catch (err) {
        return false;
    }
}

export const isMuted = () => muted;

export function setMuted(value) {
    muted = value;
    try {
        localStorage.setItem(MUTE_KEY, value ? '1' : '0');
    } catch (err) {
        /* Storage pode falhar em modo privado. */
    }
    if (out) out.gain.setTargetAtTime(value ? 0 : 1, ctx.currentTime, .04);
}

/** Precisa sair de um toque ou clique, por exigência dos navegadores. */
export function wake() {
    try {
        if (!ctx) {
            ctx = new (window.AudioContext || window.webkitAudioContext)();
            out = ctx.createGain();
            out.gain.value = muted ? 0 : 1;
            out.connect(ctx.destination);
            noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
            const data = noise.getChannelData(0);
            for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
            loadVoices();
            startBar();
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

async function loadVoices() {
    try {
        const map = await (await fetch('assets/voz/falas.json')).json();
        const buffers = {};
        await Promise.all(Object.keys(map).map(async (who) => {
            buffers[who] = await ctx.decodeAudioData(await (await fetch(`assets/voz/${who}.mp3`)).arrayBuffer());
        }));
        voices = { map, buffers };
    } catch (err) {
        voices = null;
    }
}

/** Toca a fala e devolve quanto ela dura, em ms. Sem áudio, estima pelo tamanho do texto. */
export function say(who, group, i, text, pan = 0) {
    const guess = 500 + text.length * 55;
    if (!ctx || !voices || ctx.state !== 'running') return guess;
    const [start, length] = voices.map[who][group][i];
    const source = ctx.createBufferSource();
    source.buffer = voices.buffers[who];
    let node = source;
    if (ctx.createStereoPanner) {
        node = source.connect(ctx.createStereoPanner());
        node.pan.value = pan;
    }
    const gain = ctx.createGain();
    gain.gain.value = .95;
    node.connect(gain).connect(out);
    source.start(0, start, length);
    bar?.gain.setTargetAtTime(.35, ctx.currentTime, .08);
    bar?.gain.setTargetAtTime(1, ctx.currentTime + length, .5);
    return length * 1000;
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
    deal: () => hiss(2600, .09, .09, { to: 1500 }),
    card() {
        hiss(1900, .07, .16, { to: 700 });
        tone(150, .07, .1, { to: 80 });
    },
    /** Carta batida na mesa com vontade. */
    slam() {
        hiss(900, .12, .5, { to: 240 });
        tone(110, .2, .5, { to: 48 });
        tone(2400, .16, .018, { delay: .03 });
        tone(3100, .22, .012, { delay: .05 });
    },
    bean() {
        tone(1150, .035, .06, { to: 760, type: 'triangle' });
        hiss(3000, .03, .05);
    },
    clink(gain = .02) {
        for (const [f, k] of [[2480, 1], [3920, .6], [6100, .35]]) tone(f * (1 + Math.random() * .04), .35 * k + .1, gain * k);
    },
    good: () => [523, 659, 784].forEach((f, i) => tone(f, .3, .05, { delay: i * .09, type: 'triangle' })),
    bad: () => [392, 311].forEach((f, i) => tone(f, .34, .045, { delay: i * .13, type: 'triangle' }))
};

function startBar() {
    bar = ctx.createGain();
    bar.connect(out);
    // Murmúrio: ruído em faixas de voz, cada uma com o próprio balanço lento.
    for (const [freq, rate, gain] of [[320, .31, .02], [540, .47, .014], [980, .73, .006]]) {
        const source = ctx.createBufferSource();
        const filter = ctx.createBiquadFilter();
        const g = ctx.createGain();
        const lfo = ctx.createOscillator();
        const depth = ctx.createGain();
        source.buffer = noise;
        source.loop = true;
        source.playbackRate.value = .7 + rate * .3;
        filter.type = 'bandpass';
        filter.frequency.value = freq;
        filter.Q.value = 2.2;
        g.gain.value = gain;
        lfo.frequency.value = rate;
        depth.gain.value = gain * .6;
        lfo.connect(depth).connect(g.gain);
        source.connect(filter).connect(g).connect(bar);
        source.start();
        lfo.start();
    }
    const hum = ctx.createOscillator();
    const g = ctx.createGain();
    hum.frequency.value = 60;
    g.gain.value = .012;
    hum.connect(g).connect(bar);
    hum.start();
    const tilt = () => {
        if (!document.hidden && Math.random() < .7) sfx.clink(.006 + Math.random() * .006);
        setTimeout(tilt, 6000 + Math.random() * 14000);
    };
    setTimeout(tilt, 5000);
}

/**
 * Sons de mesa sintetizados com Web Audio, sem arquivos: estalo de cerâmica
 * das fichas, atrito da carta no feltro e o toque de "mesa".
 */

const MUTE_KEY = 'poker:muted';

let ctx = null;
let noise = null;
let muted = readMuted();

function readMuted() {
    try {
        return localStorage.getItem(MUTE_KEY) === '1';
    } catch (err) {
        return false;
    }
}

function persistMuted(value) {
    try {
        localStorage.setItem(MUTE_KEY, value ? '1' : '0');
    } catch (err) {
        /* Storage pode falhar em modo privado. */
    }
}

function ac() {
    // Sem áudio o jogo segue mudo: exceção aqui travaria a distribuição.
    try {
        if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch (err) {
        return null;
    }
    if (ctx.state === 'suspended') ctx.resume()?.catch?.(() => {});
    return ctx;
}

export function setMuted(v) {
    muted = !!v;
    persistMuted(muted);
}

export function isMuted() {
    return muted;
}

/** Envelope percussivo: ataque de 1 ms e queda exponencial. */
function strike(c, source, t0, dur, gain) {
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.001);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    source.connect(g).connect(c.destination);
}

function tone(freq, dur, type = 'sine', gain = 0.04, delay = 0) {
    const c = !muted && !document.hidden && ac();
    if (!c) return;
    const t0 = c.currentTime + delay;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    strike(c, o, t0, dur, gain);
    o.start(t0);
    o.stop(t0 + dur + 0.02);
}

/** Ruído filtrado que desliza de uma frequência a outra. */
function hiss(from, to, dur, gain, delay = 0, q = 1.2) {
    const c = !muted && !document.hidden && ac();
    if (!c) return;
    if (!noise) {
        noise = c.createBuffer(1, c.sampleRate / 2, c.sampleRate);
        const data = noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    const t0 = c.currentTime + delay;
    const source = c.createBufferSource();
    const filter = c.createBiquadFilter();
    source.buffer = noise;
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, t0);
    filter.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    source.connect(filter);
    strike(c, filter, t0, dur, gain);
    source.start(t0, Math.random() * 0.2, dur + 0.02);
}

export function sfxDeal() {
    hiss(2600, 900, 0.11, 0.16);
    hiss(5200, 3800, 0.025, 0.07, 0.085, 2);
}

/** Cada ficha bate com afinação um pouco diferente. */
export function sfxChip(count = 3) {
    for (let i = 0; i < Math.min(6, count); i++) {
        const delay = i * 0.042 + Math.random() * 0.012;
        const pitch = 2900 + Math.random() * 900;
        tone(pitch, 0.045, 'sine', 0.05, delay);
        tone(pitch * 1.83, 0.028, 'sine', 0.028, delay);
        hiss(5200, 3000, 0.022, 0.12, delay, 1.6);
    }
}

/** Dois toques com os dedos na mesa: "passo". */
export function sfxCheck() {
    for (const delay of [0, 0.13]) {
        tone(128, 0.09, 'sine', 0.16, delay);
        hiss(700, 260, 0.04, 0.14, delay);
    }
}

export function sfxFold() {
    hiss(1900, 500, 0.2, 0.12);
}

export function sfxWin() {
    sfxChip(6);
    tone(523, 0.5, 'sine', 0.035, 0.12);
    tone(659, 0.55, 'sine', 0.03, 0.22);
    tone(784, 0.7, 'sine', 0.03, 0.32);
}

export function sfxClick() {
    hiss(3400, 2400, 0.02, 0.07);
}

// Afinador: método de McLeod (NSDF), preciso já no Mi grave do baixo.

const SIZE = 4096;
const ring = new Float32Array(SIZE);

export function detect(chunk, fs) {
    ring.copyWithin(0, chunk.length); ring.set(chunk, SIZE - chunk.length);
    let power = 0;
    for (const v of ring) power += v * v;
    if (power / SIZE < 2e-6) return null;
    const max = Math.min(SIZE / 2, Math.floor(fs / 26)), min = Math.floor(fs / 1100), n = new Float32Array(max + 1), W = SIZE - max;
    for (let t = min; t <= max; t++) { let a = 0, m = 0; for (let i = 0; i < W; i++) { const x = ring[i], y = ring[i + t]; a += x * y; m += x * x + y * y; } n[t] = 2 * a / (m || 1); }
    // Primeiro pico alto o bastante, depois de a curva cruzar o zero.
    let best = 0; const peaks = [];
    let t = min; while (t < max && n[t] > 0) t++;
    while (t < max) {
        while (t < max && n[t] <= 0) t++;
        let p = t; while (t < max && n[t] > 0) { if (n[t] > n[p]) p = t; t++; }
        if (n[p] > 0) { peaks.push(p); best = Math.max(best, n[p]); }
    }
    const p = peaks.find(q => n[q] > best * .9);
    if (!p || best < .75 || p >= max) return null;
    const [a, b, c] = [n[p - 1], n[p], n[p + 1]], at = p + .5 * (a - c) / (a - 2 * b + c), hz = fs / at, midi = 69 + 12 * Math.log2(hz / 440), near = Math.round(midi);
    return { hz, midi: near, cents: (midi - near) * 100 };
}

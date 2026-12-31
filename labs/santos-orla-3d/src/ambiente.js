/**
 * Sons soltos da orla, por cima dos ambientes contínuos de `audio.js`. Tudo sintetizado.
 *
 *   arrebentação  a cada 5 a 9 s, do lado do mar; cai com 1 / (1 + d / 30)
 *   vozes         murmúrio proporcional à raiz de quanta gente há a até 28 m
 *   pombos        batida de asas quando um bando levanta (`life.takeFlutter`)
 *   gaivota       de dia, perto da água, a cada 14 a 40 s
 *   navio         apito grave do canal do porto, a cada 2 a 5 min, mais forte na Ponta da Praia
 */
const unit = (v) => Math.min(1, Math.max(0, v));
const between = (a, b) => a + Math.random() * (b - a);

export class Ambiente {
    constructor(audio) {
        this.audio = audio;
        this.next = { onda: 2, gaivota: 9, navio: 50, gente: 0 };
        this.people = 0;
    }

    /** Ruído filtrado que nasce, corre de `from` a `to` Hz e some. */
    wash(t, { from, to, up, down, amp, pan, q = 0.5 }) {
        const { ctx, noise, master } = this.audio, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner();
        src.buffer = noise;
        src.loop = true;
        f.type = 'lowpass';
        f.Q.value = q;
        f.frequency.setValueAtTime(from, t);
        f.frequency.exponentialRampToValueAtTime(to, t + up + down);
        p.pan.value = pan;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(amp, t + up);
        g.gain.exponentialRampToValueAtTime(0.0001, t + up + down);
        src.connect(f).connect(g).connect(p).connect(master);
        src.start(t, Math.random() * 2);
        src.stop(t + up + down + 0.05);
    }

    /** Nota com altura desenhada: pontos [s, Hz]. */
    cry(t, type, points, amp, pan) {
        const { ctx, master } = this.audio, o = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter(), p = ctx.createStereoPanner(), end = points.at(-1)[0];
        o.type = type;
        points.forEach(([s, hz], i) => (i ? o.frequency.exponentialRampToValueAtTime(hz, t + s) : o.frequency.setValueAtTime(hz, t)));
        f.type = 'lowpass';
        f.frequency.value = Math.max(...points.map((q) => q[1])) * 3.2;
        p.pan.value = pan;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(amp, t + end * 0.18);
        g.gain.setValueAtTime(amp, t + end * 0.6);
        g.gain.exponentialRampToValueAtTime(0.0001, t + end);
        o.connect(f).connect(g).connect(p).connect(master);
        o.start(t);
        o.stop(t + end + 0.02);
    }

    /** `sea` distância até a água (m); devolve o quanto de vozes o murmúrio deve ter, 0 a 1. */
    update(t, dt, { sea, seaPan, height, night, rain, x, life, eye, pan }) {
        const { next } = this, near = (1 / (1 + Math.max(0, sea) / 30)) * height;
        for (const k in next) next[k] -= dt;
        if (next.onda <= 0) {
            next.onda = between(5, 9);
            const amp = 0.34 * near * between(0.6, 1);
            if (amp > 0.01) {
                this.wash(t, { from: 380, to: 1500, up: 1.1, down: 1.7, amp, pan: seaPan * 0.6 + between(-0.25, 0.25) });
                this.wash(t + 1.25, { from: 5200, to: 1400, up: 0.5, down: 3.2, amp: amp * 0.42, pan: seaPan * 0.4 });
            }
        }
        if (next.gaivota <= 0) {
            next.gaivota = between(14, 40);
            const amp = 0.05 * near * (1 - night) * (1 - rain), side = between(-0.8, 0.8);
            if (amp > 0.008) for (let i = 0, n = 2 + Math.floor(Math.random() * 4); i < n; i++) {
                const k = between(0.92, 1.08) * (1 - i * 0.02);
                this.cry(t + i * 0.34, 'sawtooth', [[0, 900 * k], [0.06, 1500 * k], [0.2, 1080 * k], [0.27, 820 * k]], amp * (1 - i * 0.12), side);
            }
        }
        if (next.navio <= 0) {
            next.navio = between(120, 300);
            const amp = (0.035 + 0.12 * unit((x - 1200) / 2400)) * height, side = 0.5 * seaPan;
            for (const [hz, k] of [[92, 1], [138, 0.55], [184.5, 0.3]]) this.cry(t, 'sawtooth', [[0, hz * 0.97], [0.5, hz], [3.4, hz], [4.1, hz * 0.96]], amp * k, side);
        }
        const flock = life?.takeFlutter?.();
        if (flock) {
            const dx = flock.x - eye.x, dz = flock.z - eye.z, amp = 0.2 * unit(1 - Math.hypot(dx, dz) / 42) * height;
            if (amp > 0.01) for (let i = 0; i < 16; i++) this.audio._step(between(700, 1500), 0.05, amp * (1 - i / 20), pan(dx, dz) * 4, i * 0.055 + Math.random() * 0.03);
        }
        if (next.gente <= 0) {
            next.gente = 0.5;
            let n = 0;
            life?.forEachTarget?.((p, type) => {
                const { position: q } = p.h.object;
                if (type === 'person' && Math.hypot(q.x - eye.x, q.z - eye.z) < 28) n++;
            });
            this.people = unit(Math.sqrt(n / 40));
        }
        return this.people * height;
    }
}

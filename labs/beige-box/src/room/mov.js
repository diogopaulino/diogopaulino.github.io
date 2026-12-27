// Movimentos com tempo, encadeados com await.
export const ease = {
    io: t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2,
    o: t => 1 - (1 - t) ** 3,
    i: t => t * t * t,
    l: t => t
};

export class Mov {
    constructor() { this.l = []; }
    // peca: o movimento mexe na imagem parada e reduz a soma de quadros
    t(dur, fn, e = ease.io, peca = true) {
        return new Promise(fim => { this.l.push({ t: 0, dur, fn, e, peca, fim }); });
    }
    espera(s) { return this.t(s, () => {}, ease.l, false); }
    update(dt) {
        let peca = false;
        const l = this.l;
        this.l = [];
        for (const m of l) {
            m.t = Math.min(m.dur, m.t + dt);
            m.fn(m.e(m.dur ? m.t / m.dur : 1));
            peca ||= m.peca;
            if (m.t >= m.dur) m.fim(); else this.l.push(m);
        }
        return peca;
    }
}

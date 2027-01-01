/**
 * Quem leva a própria canga: sozinho, em casal, em família ou em turma, com ou sem guarda-sol.
 * Aqui ficam o sorteio de cada grupo (lugar das cangas, das pessoas e das tralhas) e as peças.
 *
 *   sozinho 34%   uma canga, deitado, de bruços ou sentado
 *   casal   30%   uma canga grande ou duas coladas
 *   família 16%   dois adultos, uma criança e um pequeno brincando com balde
 *   turma   20%   3 a 6 pessoas em roda em volta da caixa térmica e do som
 * Medidas em metros reais: [dx, dz] do centro do grupo, +z para o mar.
 */
import { P } from './props.js';
import { cloth, surf } from './batch.js';

const LYING = ['lie', 'bruco', 'lado', 'lie', 'bruco'];
const SITTING = ['apoio', 'encosta', 'chao', 'apoio'];

/** @param {() => number} rnd  @returns {{ radius, towels, seats, stuff, shade }} */
export function makeGroup(rnd) {
    const pick = (list) => list[Math.floor(rnd() * list.length)];
    const towels = [], seats = [], stuff = [];
    const kind = rnd();
    const canga = (dx, dz, ry, style = Math.floor(rnd() * 4)) => towels.push({ dx, dz, ry, style, hue: rnd() });
    const on = (dx, dz, ry, mode, who = 'adulto') => seats.push({ dx, dz, ry, mode, who });
    let radius = 1.5;
    if (kind < 0.34) {
        const ry = (rnd() - 0.5) * 0.9;
        canga(0, 0, ry);
        rnd() < 0.62 ? on(0, 0, ry + Math.PI, pick(LYING)) : on(0, -0.3, ry, pick(SITTING));
        stuff.push(['bolsa', 0.72, -0.5], ['chinelo', -0.66, 0.5]);
    } else if (kind < 0.64) {
        const ry = (rnd() - 0.5) * 0.7, c = Math.cos(ry), s = Math.sin(ry), lie = rnd() < 0.5;
        for (const e of [-1, 1]) {
            const dx = e * 0.46 * c, dz = -e * 0.46 * s;
            canga(dx, dz, ry);
            if (lie) on(dx, dz, ry + Math.PI, pick(LYING));
            else on(dx * 0.75, dz * 0.75 - 0.25, ry - e * 0.22, rnd() < 0.7 ? 'apoio' : pick(SITTING));
        }
        stuff.push(['bolsa', 1.2, -0.4], ['chinelo', -1.15, 0.6], ['chinelo', -1.3, 0.2]);
        if (rnd() < 0.5) stuff.push(['caixa', -1.25, -0.6]);
        radius = 1.9;
    } else if (kind < 0.8) {
        canga(-0.55, 0, 0.1);
        canga(0.6, 0.1, -0.12);
        on(-0.55, -0.35, 0.3, 'apoio');
        on(0.6, 0.1, Math.PI - 0.12, pick(LYING));
        on(0.2, 1.75, Math.PI + 0.4, 'castelo', 'crianca');
        if (rnd() < 0.75) on(-0.75, 1.6, 2.4, 'balde', 'pequeno');
        stuff.push(['balde', 0.65, 1.7], ['pazinha', -0.3, 1.95], ['caixa', 1.45, -0.4], ['bolsa', -1.35, -0.5], ['chinelo', 1.4, 0.7]);
        radius = 2.4;
    } else {
        const n = 3 + Math.floor(rnd() * 4), r = 0.85 + n * 0.12;
        for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2 + rnd() * 0.3, dx = Math.sin(a) * r, dz = Math.cos(a) * r;
            if (i % 2 === 0 || rnd() < 0.5) canga(dx * 1.12, dz * 1.12, a + (rnd() - 0.5) * 0.3);
            on(dx, dz, a + Math.PI + (rnd() - 0.5) * 0.4, pick(['chao', 'encosta', 'chao', 'apoio']));
        }
        stuff.push(['caixa', 0.1, 0.1], ['som', -0.42, 0.16], ['chinelo', r + 0.7, 0.3], ['chinelo', -r - 0.6, -0.4], ['bolsa', r * 0.5, -r - 0.5]);
        if (rnd() < 0.4) stuff.push(['bola', r + 0.5, -0.8]);
        radius = r + 1;
    }
    return { radius, towels, seats, stuff, shade: rnd() < 0.46 };
}

export const CANGA_HUES = [0xc8352b, 0x1b6fa8, 0xe9a928, 0x137a6a, 0xd9527a, 0x5a3d8c, 0xf0ece0, 0xe0692a, 0x20242b, 0x6fb7c4];

/** O pano leva a cor da instância; a estampa vai por cima, sem tinta. Quatro cangas: calçadão da orla, mandala, listrada com franja e folhagem. */
export function groupParts() {
    const W = 1.05, L = 1.6, Y = 0.014;
    const base = () => cloth(P.box(W, 0.01, L, 0, Y, 0, 0xffffff));
    const mark = (g) => cloth(g);
    const light = 0xf3eee0, dark = 0x23262c;
    const fringe = () => Array.from({ length: 14 }, (_, k) => [-1, 1].map((s) => mark(P.box(0.018, 0.006, 0.07, -W / 2 + 0.05 + k * 0.073, Y - 0.003, s * (L / 2 + 0.03), light)))).flat();
    const wave = [];
    for (let r = 0; r < 5; r++) for (let k = 0; k < 9; k++) wave.push(mark(P.box(0.135, 0.004, 0.085, -0.46 + k * 0.115, Y + 0.006, -0.62 + r * 0.31 + 0.055 * Math.sin(k * 1.05), light, 0.5 * Math.cos(k * 1.05))));
    const mandala = [];
    for (const [r, n, w] of [[0.44, 20, 0.05], [0.29, 14, 0.055], [0.15, 9, 0.05]]) for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2;
        mandala.push(mark(P.box(w, 0.004, w * 1.9, Math.sin(a) * r, Y + 0.006, Math.cos(a) * r, k % 2 ? light : dark, a)));
    }
    for (const s of [-1, 1]) mandala.push(mark(P.box(W * 0.94, 0.004, 0.03, 0, Y + 0.006, s * 0.7, light)), mark(P.box(W * 0.94, 0.004, 0.016, 0, Y + 0.006, s * 0.64, dark)));
    const stripe = [...fringe()];
    for (let k = 0; k < 7; k++) stripe.push(mark(P.box(W, 0.004, k % 2 ? 0.03 : 0.075, 0, Y + 0.006, -0.66 + k * 0.22, k % 3 ? light : dark)));
    const leaves = [...fringe()];
    for (let k = 0; k < 16; k++) {
        const x = -0.4 + (k % 4) * 0.27 + (k % 3) * 0.03, z = -0.62 + Math.floor(k / 4) * 0.4, a = k * 1.9;
        for (const t of [-0.55, 0, 0.55]) leaves.push(mark(P.box(0.045, 0.004, 0.2, x + Math.sin(a + t) * 0.09, Y + 0.006, z + Math.cos(a + t) * 0.09, k % 2 ? light : 0x2f5a3a, a + t)));
    }
    const STRAW = 0xc9a86a, GREY = 0x2a2d31;
    return {
        base: [base()],
        canga: [wave, mandala, stripe, leaves],
        bolsa: [cloth(P.box(0.38, 0.27, 0.15, 0, 0.14, 0, STRAW, 0, -0.1)), P.box(0.39, 0.03, 0.16, 0, 0.27, -0.014, 0x8f6a35, 0, -0.1), cloth(P.box(0.24, 0.1, 0.1, 0.03, 0.29, -0.01, 0xe8e2d4, 0.2)),
            ...[-1, 1].map((s) => P.tube([[-0.1, 0.27, s * 0.07], [-0.07, 0.42, s * 0.085], [0.07, 0.42, s * 0.085], [0.1, 0.27, s * 0.07]], 0.009, 0x8f6a35))],
        chinelo: [-0.07, 0.07].flatMap((x) => [P.box(0.092, 0.017, 0.25, x, 0.012, x * 0.5, 0xffffff, x * 1.6), P.tube([[x - 0.035, 0.02, x * 0.5 + 0.0], [x, 0.045, x * 0.5 + 0.05], [x + 0.035, 0.02, x * 0.5]], 0.005, 0x2a2d31), P.box(0.008, 0.02, 0.05, x, 0.034, x * 0.5 + 0.07, 0x2a2d31)]),
        som: [surf(P.cyl(0.055, 0.055, 0.24, 0, 0.058, 0, 0x1f5fc0, 14, 0, Math.PI / 2), 0.6), ...[-1, 1].map((s) => P.cyl(0.05, 0.05, 0.012, s * 0.124, 0.058, 0, GREY, 14, 0, Math.PI / 2)), P.box(0.05, 0.014, 0.02, 0, 0.112, 0.01, 0xf1f1ee)],
        bola: [P.sphere(0.11, 0, 0.105, 0, 0xf4f3ee, 1, 1, 1, 16, 12), ...Array.from({ length: 9 }, (_, k) => { const y = 1 - (k + 0.5) * 2 / 9, a = k * 2.4, r = Math.sqrt(1 - y * y); return P.sphere(0.028, Math.cos(a) * r * 0.088, 0.105 + y * 0.088, Math.sin(a) * r * 0.088, 0x17191c, 1, 1, 1, 6, 5); })],
        balde: [surf(P.cyl(0.105, 0.075, 0.16, 0, 0.08, 0, 0xffffff, 12), 0.5), P.tube([[-0.1, 0.15, 0], [-0.07, 0.24, 0.02], [0.07, 0.24, 0.02], [0.1, 0.15, 0]], 0.005, 0xf4f1e8)],
        pazinha: [surf(P.box(0.075, 0.012, 0.1, 0, 0.02, 0.09, 0xffffff, 0.3), 0.5), P.box(0.018, 0.014, 0.14, 0, 0.022, -0.02, 0xffffff, 0.3)]
    };
}

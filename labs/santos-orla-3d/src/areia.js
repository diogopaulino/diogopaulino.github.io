/**
 * O comércio e as barracas da areia de Santos.
 *
 * DOCUMENTO
 *   - Decreto 10.051/2023: carrinho até 2,00 × 1,20 × 1,80 m; carrinho de pastel até
 *     1,50 × 1,00 × 1,00 m (sem contar o toldo); barraca de ambulante até 2,00 × 1,50 × 2,50 m.
 *     Até 40 guarda-sóis por carrinho de bebida, numerados, com cadeira de alumínio.
 *   - Atualização de dez. 2025: carrinho de pastel e porções com até 15 guarda-sóis, mesas e 60
 *     cadeiras. Só ele põe mesa; o de bebida trabalha com cadeira de praia.
 * FOTO (vista aérea da praia, Prefeitura de Santos, 2025/2026)
 *   - Tendas de clube junto ao jardim, compridas no sentido do mar, com lona lisa ou em gomos:
 *     azul e branca, tricolor, verde e branca, verde, azul e creme, rosa, laranja, azul.
 *   - Guarda-sóis em fileiras da mesma cor na frente de cada carrinho: amarelo, azul, azul-claro,
 *     laranja, verde, vermelho, rosa. Mesas brancas de plástico sob guarda-sol cinza.
 *   - Carrinho de toldo inclinado com o nome em cima (amarelo, verde, azul).
 *   - Carrinho de milho verde com espigas em fila, "Milho no prato" e rodas raiadas grandes.
 * ESTIMATIVA
 *   - Dono de cada cor, posição dos carrinhos sem nome no mapa e a arte da pintura.
 */
import * as THREE from 'three';
import { cartMenu } from './cardapio.js';
import { surf, steel, cloth, joint } from './batch.js';

/** Lonas na ordem da foto: [gomo, gomo, testeira]. */
export const CANVAS = [
    [0x1f55b5, 0xf4f3ee], [0x12733f, 0xf4f3ee], [0x0f6a3c, 0x0f6a3c], [0x2660b4, 0xf0dca6],
    [0xe23c76, 0xe23c76], [0xee7a22, 0xee7a22], [0x2456a6, 0xf4f3ee], [0x1e6fb8, 0x1e6fb8], [0xf4f3ee, 0xc9252d]
];
/** Cor do carrinho: guarda-sóis, cadeiras e toldo. */
export const HUES = [
    { shade: 0xf5c518, chair: 0xf0b90f, ink: '#1b1b1b' }, { shade: 0x1f4fb0, chair: 0x1f4fb0, ink: '#ffffff' },
    { shade: 0x4db7dd, chair: 0x2f97c4, ink: '#ffffff' }, { shade: 0xf07c22, chair: 0xd9651a, ink: '#ffffff' },
    { shade: 0x35b34a, chair: 0x1f8a3a, ink: '#ffffff' }, { shade: 0xd8262c, chair: 0xd8262c, ink: '#ffffff' },
    { shade: 0xec7fa9, chair: 0xd44f86, ink: '#ffffff' }
];
const hex = (c) => '#' + c.toString(16).padStart(6, '0');
const WHITE = 0xf5f5f1;

/** Mesa e cadeiras de plástico branco (monobloco). */
export function plasticSet(P, color = WHITE) {
    const table = [
        surf(P.box(0.72, 0.03, 0.72, 0, 0.71, 0, color), 0.42), surf(P.box(0.66, 0.05, 0.66, 0, 0.675, 0, 0xe3e3de), 0.5),
        ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => surf(P.box(0.05, 0.68, 0.05, a * 0.31, 0.34, b * 0.31, color), 0.45))
    ];
    const chair = [
        surf(P.box(0.44, 0.03, 0.42, 0, 0.42, 0.02, color), 0.42),
        ...[-0.15, -0.05, 0.05, 0.15].map((x) => surf(P.box(0.07, 0.36, 0.018, x, 0.64, -0.22, color, 0, -0.16), 0.42)),
        surf(P.box(0.46, 0.06, 0.03, 0, 0.83, -0.25, color, 0, -0.16), 0.42)
    ];
    for (const s of [-1, 1]) {
        chair.push(surf(P.box(0.04, 0.43, 0.045, s * 0.2, 0.21, 0.2, color, 0, 0, s * 0.07), 0.45), surf(P.box(0.04, 0.44, 0.045, s * 0.2, 0.21, -0.18, color, 0, 0.1, s * 0.07), 0.45),
            surf(P.box(0.045, 0.025, 0.4, s * 0.23, 0.63, -0.02, color), 0.42), surf(P.box(0.04, 0.22, 0.04, s * 0.23, 0.53, 0.17, color), 0.45));
    }
    return { table, chair };
}

/**
 * Tenda de clube: 5,6 m de frente (para o mar) por `len` de fundo, cumeeira no sentido do mar,
 * armação de tubo, saia recortada, fundo fechado e mesas de plástico embaixo.
 */
export function clubTent(P, quads, twoSided, k, len) {
    const [a, b] = CANVAS[k % CANVAS.length];
    const W = 2.8, H = 2.15, R = 3.05, L = len / 2;
    const n = Math.max(6, Math.round(len / 1.15));
    const list = [];
    const sag = (u) => -0.05 * Math.sin(u * Math.PI);
    for (let i = 0; i < n; i++) {
        const z0 = -L + (i * len) / n, z1 = z0 + len / n;
        const c = i % 2 ? b : a;
        for (const s of [-1, 1]) {
            const e0 = [s * W, H, z0], e1 = [s * W, H, z1];
            const m0 = [s * W * 0.5, (H + R) / 2 + sag(0.5), z0], m1 = [s * W * 0.5, (H + R) / 2 + sag(0.5), z1];
            const r0 = [0, R, z0], r1 = [0, R, z1];
            const order = (p, q, t, u) => (s > 0 ? [p, q, t, u] : [q, p, u, t]);
            list.push([order(e1, e0, m0, m1), c], [order(m1, m0, r0, r1), c]);
            // saia com bico no meio de cada gomo
            const low = [s * (W + 0.02), H - 0.38, (z0 + z1) / 2];
            list.push([order([s * (W + 0.02), H - 0.26, z1], [s * (W + 0.02), H - 0.26, z0], e0, e1), c]);
            list.push([order([s * (W + 0.02), H - 0.26, z1], low, low, [s * (W + 0.02), H - 0.26, z0]), c]);
        }
    }
    for (const s of [-1, 1]) {
        const z = s * L;
        const tri = [[-W, H, z], [W, H, z], [0, R, z], [0, R, z]];
        list.push([s > 0 ? tri : [tri[1], tri[0], tri[2], tri[3]], a]);
    }
    // fundo (lado do jardim) e um trecho das laterais fechados até o chão
    const parts = [...twoSided(cloth(quads(list)), 0.72)];
    const wall = (name, face) => parts.push(...joint(name, ...twoSided(cloth(quads([[face, a]])), .72)));
    wall('fundo', [[W, 0.05, -L], [-W, 0.05, -L], [-W, H, -L], [W, H, -L]]);
    for (const s of [-1, 1]) {
        const q = [[s * W, 0.05, -L + len * 0.32], [s * W, 0.05, -L], [s * W, H, -L], [s * W, H, -L + len * 0.32]];
        wall(s > 0 ? 'direita' : 'esquerda', s > 0 ? q : [q[1], q[0], q[3], q[2]]);
    }
    const bays = Math.max(2, Math.round(len / 3.2));
    for (let i = 0; i <= bays; i++) {
        const z = -L + (i * len) / bays;
        for (const s of [-1, 1]) {
            parts.push(...joint('pé' + (2 * i + (s > 0 ? 1 : 0)), steel(P.cyl(.028, .028, H + .22, s * W * .985, H / 2 - .11, z, 0xc9cdcf, 7), .42)));
            const l = Math.hypot(W, R - H);
            parts.push(steel(P.box(l, 0.035, 0.035, s * W / 2, (H + R) / 2 - 0.05, z, 0xc9cdcf, 0, 0, -s * Math.atan2(R - H, W)), 0.42));
        }
    }
    // Um tirante por vão para que a cumeeira possa dobrar entre os pórticos.
    for (let i = 0; i < bays; i++) for (const x of [-W * .985, 0, W * .985]) {
        const d = len / bays;
        parts.push(steel(P.cyl(.024, .024, d, x, x ? H - .03 : R - .05, (i + .5) * d - L, 0xc9cdcf, 6, Math.PI / 2), .42));
    }
    // As quatro chapas da caixa térmica dobram pelas juntas de baixo.
    parts.push(...joint('balcão', P.box(2.2, .9, .6, -1.2, .45, -L + .75, 0xe9e6dd),
        surf(P.box(2.3, .05, .7, -1.2, .92, -L + .75, 0xcfd3d4), .3, .4)));
    parts.push(...joint('freezer', surf(P.box(1.14, .06, .66, 1.35, .88, -L + .7, 0x2c5c9e), .3)));
    for (const s of [-1, 1]) {
        parts.push(...joint(s > 0 ? 'painel1' : 'painel2', surf(P.box(.04, .85, .62, 1.35 + s * .53, .43, -L + .7, WHITE), .35)));
        parts.push(...joint(s > 0 ? 'painel3' : 'painel4', surf(P.box(1.02, .85, .04, 1.35, .43, -L + .7 + s * .29, WHITE), .35)));
    }
    for (let i = 0; i < 5; i++) parts.push(...joint('carga', surf(P.cyl(.04, .045, .25, -2 + i * .2, 1.06, -L + .72,
        [0x2c6a3a, 0x7a4a1e, 0xdfe6e4, 0xc23a24, 0xe2a12c][i], 7), .15)));
    return parts;
}
/** Mesas sob a tenda, em duas fileiras: [x, z]. */
export const clubTables = (len) => {
    const out = [];
    for (let z = -len / 2 + 2.9; z < len / 2 - 0.8; z += 2.1) out.push([-1.3, z], [1.35, z + 0.25]);
    return out;
};
export function clubBanner(batch, name, k) {
    const [a] = CANVAS[k % CANVAS.length];
    const base = a === 0xf4f3ee ? 0xc9252d : a;
    return batch.sign(256, 30, 4.6, 0.52, (g, w, h) => {
        g.fillStyle = '#fbfaf5';
        g.fillRect(0, 0, w, h);
        g.fillStyle = hex(base);
        g.fillRect(0, 0, w, 3);
        g.fillRect(0, h - 3, w, 3);
        g.font = 'bold 19px Arial, sans-serif';
        g.fillText(name, w / 2, h / 2 + 1, w - 14);
    }, { key: 'clube:' + name });
}

/** Roda com aro, pneu e raios. */
function spoked(P, x, y, z, r, tyre, spokes = 7) {
    const parts = [P.geo(new THREE.TorusGeometry(r, tyre, 6, 20).rotateY(Math.PI / 2).translate(x, y, z), 0x17181a), steel(P.cyl(0.035, 0.035, 0.09, x, y, z, 0x9da2a5, 8, 0, Math.PI / 2), 0.4)];
    for (let k = 0; k < spokes; k++) parts.push(P.box(0.018, r * 1.9, 0.03, x, y, z, 0x2a2c2e, 0, (k * Math.PI) / spokes));
    return parts;
}
const pneu = (P, x, y, z, r = 0.27) => [P.cyl(r, r, 0.17, x, y, z, 0x1a1b1d, 16, Math.PI / 2), surf(P.cyl(r * 0.58, r * 0.58, 0.18, x, y, z, 0xd6d9da, 12, Math.PI / 2), 0.4)];

// Três partes da mesma garrafa. O recorte irregular no ombro e as duas
// metades do bojo só se separam no lado em que o balcão é atingido.
const GLASS = [0x265e38, 0xc6e3e6, 0x6a3018, 0x392319, 0xa26220, 0x69999f];
function bottle(quads, k) {
    const glass = GLASS[k % GLASS.length], label = k % 3 ? 0xf4e5be : 0xd44628;
    const cap = k % 2 ? 0xc7a958 : 0xa22b16;
    const x = -.9 + k * .105, h = .26 + (k % 3) * .017;
    const at = (i, r, y) => [x + r * Math.sin(i * Math.PI / 3), 1.123 + y, -.42 + r * Math.cos(i * Math.PI / 3)];
    const rim = i => at(i, .039, .161 + [.01, -.012, .006, -.004, .012, -.016][i % 6]);
    const pieces = [[], [], []];
    for (let i = 0; i < 6; i++) {
        const j = i + 1, base = pieces[i < 3 ? 0 : 1], top = pieces[2];
        base.push([[at(i,.039,0), at(0,0,0), at(j,.039,0)], glass],
            [[at(i,.039,0), at(j,.039,0), at(j,.039,.052), at(i,.039,.052)], glass],
            [[at(i,.039,.052), at(j,.039,.052), at(j,.039,.12), at(i,.039,.12)], i === 1 ? glass : label],
            [[at(i,.039,.12), at(j,.039,.12), rim(j), rim(i)], glass]);
        top.push([[rim(i), rim(j), at(j,.016,h-.057), at(i,.016,h-.057)], glass],
            [[at(i,.016,h-.057), at(j,.016,h-.057), at(j,.016,h), at(i,.016,h)], glass],
            [[at(i,.016,h), at(j,.016,h), at(0,0,h)], cap]);
    }
    return pieces.map((faces, i) => joint('vidro' + k + '/' + i, surf(quads(faces), .12))[0]);
}

/** Carrinho de bebida: reboque de fibra, balcão dos dois lados e toldo inclinado com o nome. */
export function drinkCart(P, batch, quads, twoSided, name, hue) {
    const c = hue.shade;
    const juice = cartMenu('bebida', name) === 'acai';
    const top = batch.sign(224, 96, 2.5, 1.07, (g, w, h) => {
        g.fillStyle = hex(c);
        g.fillRect(0, 0, w, h);
        g.fillStyle = hue.ink;
        let size = 40;
        do g.font = `bold ${size}px 'Arial Black', Arial, sans-serif`; while (g.measureText(name).width > w - 22 && --size > 13);
        g.fillText(name, w / 2, h * 0.44);
        g.font = 'bold 13px Arial, sans-serif';
        g.fillText(juice ? 'AÇAÍ · SUCOS · VITAMINAS' : 'BATIDAS · CAIPIRINHAS · CERVEJA', w / 2, h * 0.8, w - 16);
    }, { rough: 0.7, key: `bebida:${name}:${c}` });
    const side = batch.sign(224, 72, 1.94, 0.62, (g, w, h) => {
        g.fillStyle = hex(c);
        g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(255,255,255,.9)';
        g.fillRect(8, 34, w - 16, 30);
        g.fillStyle = hue.ink;
        g.font = 'bold 24px Arial, sans-serif';
        g.fillText(name, w / 2, 18, w - 16);
        g.fillStyle = '#1f2a30';
        g.font = 'bold 9.5px Arial, sans-serif';
        g.fillText(juice ? 'AÇAÍ · VITAMINAS' : 'CAIPIRINHA · BATIDA · CERVEJA', w / 2, 43, w - 24);
        g.fillText(juice ? 'LARANJA · ÁGUA' : 'ÁGUA · REFRIGERANTE · SUCO', w / 2, 56, w - 24);
    }, { key: `bebida-lado:${name}:${c}` });
    const parts = [
        surf(P.box(2.0, 0.72, 1.16, 0, 0.72, 0, c), 0.4), surf(P.box(2.04, 0.06, 1.2, 0, 0.34, 0, 0x2b2d30), 0.6),
        surf(P.box(2.1, 0.045, 1.3, 0, 1.1, 0, 0xe4e7e8), 0.25, 0.55),
        side.clone().translate(0, 0.72, 0.585), side.rotateY(Math.PI).translate(0, 0.72, -0.585),
        ...joint('roda1', ...pneu(P, -0.02, 0.27, 0.62)), ...joint('roda-1', ...pneu(P, -0.02, 0.27, -0.62)),
        steel(P.box(0.75, 0.05, 0.05, 1.35, 0.38, 0, 0x6f7578), 0.5), P.box(0.05, 0.36, 0.05, 1.55, 0.18, 0, 0x3b3f42)
    ];
    // Garrafas, frutas, liquidificador e isopor.
    if (juice) {
        // Copos de açaí com tampa e potes de fruta, cada um solto no balcão.
        for (let k = 0; k < 6; k++) {
            const x = -.86 + k * .175;
            parts.push(...joint('carga' + k, P.cyl(.071, .052, .16, x, 1.2, -.36, k % 3 ? 0x532451 : 0xf7ad31, 12),
                P.cyl(.076, .076, .016, x, 1.285, -.36, WHITE, 12)));
        }
    } else for (let k = 0; k < 11; k++) parts.push(...bottle(quads, k));
    const cargo = parts.length;
    for (let k = 0; k < 12; k++) parts.push(P.sphere(0.052, 0.34 + (k % 4) * 0.1, 1.16 + (k > 7 ? 0.07 : 0), 0.34 + Math.floor((k % 8) / 4) * 0.1, k % 3 ? 0x76a532 : 0xf0b02a, 1, 1, 1, 7, 5));
    parts.push(surf(P.cyl(0.075, 0.06, 0.24, -0.2, 1.3, 0.38, 0xdfe9ec, 10), 0.1), P.box(0.16, 0.12, 0.16, -0.2, 1.17, 0.38, 0x24272a),
        P.box(0.62, 0.4, 0.42, 0.6, 1.32, -0.3, WHITE), P.box(0.65, 0.07, 0.45, 0.6, 1.55, -0.3, 0xe6e6e0));
    for (let k = 0; k < 3; k++) parts.push(surf(P.cyl(0.045, 0.036, 0.15 + k * 0.05, -0.6 + k * 0.12, 1.2 + k * 0.025, 0.42, 0xf4f4f0, 9), 0.3));
    for (let i = cargo; i < parts.length; i++) {
        const k = 11 + i - cargo;
        // Copo do liquidificador e base compartilham a mesma junta.
        joint((k < 23 ? 'fruta' : 'carga') + (k === 24 ? 23 : k), parts[i]);
    }
    const canopy = parts.length;
    // toldo: lona inclinada para a frente, presa em quatro tubos
    const Y0 = 2.18, Y1 = 2.62, X = 1.32, Z = 0.98;
    for (const x of [-0.98, 0.98]) for (const [z, y] of [[0.6, Y0 + 0.08], [-0.6, Y1 - 0.09]]) parts.push(steel(P.cyl(0.018, 0.018, y - 1.05, x, (y + 1.05) / 2, z, 0xd8dcde, 6), 0.35));
    const roof = [[[[-X, Y0, Z], [X, Y0, Z], [X, Y1, -Z], [-X, Y1, -Z]], c]];
    roof.push([[[-X, Y0 - 0.2, Z + 0.02], [X, Y0 - 0.2, Z + 0.02], [X, Y0, Z], [-X, Y0, Z]], c], [[[X, Y1 - 0.2, -Z - 0.02], [-X, Y1 - 0.2, -Z - 0.02], [-X, Y1, -Z], [X, Y1, -Z]], c]);
    for (const s of [-1, 1]) {
        const q = [[s * X, Y0 - 0.2, Z], [s * X, Y1 - 0.2, -Z], [s * X, Y1, -Z], [s * X, Y0, Z]];
        roof.push([s > 0 ? q : [q[1], q[0], q[3], q[2]], c]);
    }
    parts.push(...twoSided(cloth(quads(roof)), 0.7));
    const tilt = Math.atan2(Y1 - Y0, 2 * Z);
    parts.push(top.rotateX(-Math.PI / 2 + tilt).translate(0, (Y0 + Y1) / 2 + 0.012, 0));
    joint('toldo', ...parts.slice(canopy));
    return parts;
}

/** Carrinho de comida: caixa baixa de inox pintada, tampo, vitrine ou tacho e guarda-sol próprio. */
export function foodCart(P, batch, quads, twoSided, kind) {
    const crepe = kind === 'crepe';
    if (crepe) kind = 'pastel';
    const LOOK = {
        milho: { body: 0x5fb23a, trim: 0x2f8a3a, wheel: 0.33, title: 'Milho', line: 'Milho no prato' },
        pastel: { body: 0xf3efe4, trim: 0xd2261f, wheel: 0.24, title: 'PASTEL', line: 'carne · queijo · camarão' },
        sorvete: { body: 0xf6f4ee, trim: 0xd13a7a, wheel: 0.24, title: 'SORVETE', line: 'picolé · massa · geladinho' },
        churros: { body: 0xe9a23a, trim: 0x7a3c16, wheel: 0.24, title: 'CHURROS', line: 'doce de leite · chocolate' }
    }[kind];
    if (crepe) Object.assign(LOOK, { title: 'CREPE DA BIA', line: 'crepe no palito · pastel de carne' });
    const L = kind === 'pastel' ? 1.5 : 1.4, D = 0.86, H0 = 0.42, H1 = kind === 'milho' ? 0.98 : 1.0;
    const art = batch.sign(200, 84, L, H1 - H0, (g, w, h) => {
        g.fillStyle = hex(LOOK.body);
        g.fillRect(0, 0, w, h);
        if (kind === 'milho') {
            const gr = g.createLinearGradient(0, 0, w, 0);
            gr.addColorStop(0, '#8fd14a');
            gr.addColorStop(1, '#e9d53a');
            g.fillStyle = gr;
            g.fillRect(0, 0, w, h);
            // espiga desenhada de cada lado
            for (const [x, r] of [[26, -0.25], [w - 26, 0.25]]) {
                g.save();
                g.translate(x, h / 2);
                g.rotate(r);
                g.fillStyle = '#f7c51e';
                g.beginPath();
                g.ellipse(0, -4, 10, 30, 0, 0, 6.3);
                g.fill();
                g.fillStyle = '#d99a10';
                for (let i = -5; i < 5; i++) for (let j = -1; j < 2; j++) g.fillRect(j * 6 - 1, i * 5 - 3, 2, 2);
                g.fillStyle = '#2f8a3a';
                g.beginPath();
                g.moveTo(-13, -6);
                g.quadraticCurveTo(-12, 26, 0, 32);
                g.quadraticCurveTo(12, 26, 13, -6);
                g.quadraticCurveTo(4, 14, 0, 14);
                g.quadraticCurveTo(-4, 14, -13, -6);
                g.fill();
                g.restore();
            }
        } else {
            g.fillStyle = hex(LOOK.trim);
            g.fillRect(0, 0, w, 7);
            g.fillRect(0, h - 7, w, 7);
        }
        g.fillStyle = kind === 'milho' ? '#1f7a30' : hex(LOOK.trim);
        g.font = kind === 'milho' ? "italic bold 46px Georgia, serif" : `bold ${LOOK.title.length > 8 ? 25 : 34}px 'Arial Black', Arial, sans-serif`;
        g.fillText(LOOK.title, w / 2, h * 0.43, w - (kind === 'milho' ? 90 : 14));
        g.font = 'bold 13px Arial, sans-serif';
        g.fillText(LOOK.line, w / 2, h * 0.78, w - (kind === 'milho' ? 84 : 14));
    }, { rough: 0.4, key: 'carrinho2:' + (crepe ? 'crepe' : kind) });
    const parts = [
        surf(P.box(L, H1 - H0, D, 0, (H0 + H1) / 2, 0, LOOK.body), 0.4), surf(P.box(L + 0.06, 0.04, D + 0.06, 0, H1 + 0.02, 0, 0xdadedf), 0.22, 0.7),
        surf(P.box(L + 0.02, 0.05, D + 0.02, 0, H0, 0, LOOK.trim), 0.45),
        art.clone().translate(0, (H0 + H1) / 2, D / 2 + 0.006), art.rotateY(Math.PI).translate(0, (H0 + H1) / 2, -D / 2 - 0.006),
        // varal de empurrar e pé de apoio
        steel(P.tube([[L / 2, H1 - 0.06, -0.3], [L / 2 + 0.32, H1 - 0.02, -0.3], [L / 2 + 0.32, H1 - 0.02, 0.3], [L / 2, H1 - 0.06, 0.3]], 0.017, 0xb9bec1), 0.35),
        P.box(0.045, H0, 0.045, L / 2 - 0.12, H0 / 2, 0.25, 0x33373a), P.box(0.045, H0, 0.045, L / 2 - 0.12, H0 / 2, -0.25, 0x33373a)
    ];
    const r = LOOK.wheel;
    for (const s of [-1, 1]) {
        const wheel = joint('roda' + s, ...spoked(P, 0, 0, 0, r, 0.032));
        for (const g of wheel) parts.push(g.rotateY(Math.PI / 2).translate(-L / 2 + 0.36, r + 0.03, s * (D / 2 + 0.06)));
    }
    const cargo = parts.length;
    const inox = (rad, h, x, z) => surf(P.cyl(rad, rad, h, x, H1 + 0.04 + h / 2, z, 0xcfd4d6, 14), 0.2, 0.8);
    if (kind === 'milho') {
        // fila de espigas com palha, em pé na borda, como na foto
        const band = batch.sign(160, 20, L * 0.92, 0.12, (g, w, h) => {
            g.fillStyle = '#dff0b0';
            g.fillRect(0, 0, w, h);
            g.fillStyle = '#1f7a30';
            g.font = 'italic bold 15px Georgia, serif';
            g.fillText('Milho no prato', w / 2, h / 2 + 1);
        }, { key: 'milho:prato' });
        parts.push(surf(P.box(L * 0.94, 0.13, 0.05, 0, H1 + 0.1, D / 2 - 0.02, 0x3f9a3c), 0.45), band.translate(0, H1 + 0.1, D / 2 + 0.007));
        for (let k = 0; k < 15; k++) {
            const x = -L * 0.43 + k * (L * 0.86 / 14);
            parts.push(P.cyl(0.016, 0.034, 0.17, x, H1 + 0.24, D / 2 - 0.07, k % 2 ? 0xb4cf55 : 0xa3c247, 6, 0.12 * ((k % 3) - 1)), P.sphere(0.026, x, H1 + 0.3, D / 2 - 0.07, 0xf3cf3e, 1, 1.9, 1, 6, 4));
        }
        parts.push(inox(0.23, 0.26, -0.32, -0.08), surf(P.cyl(0.24, 0.24, 0.02, -0.32, H1 + 0.31, -0.08, 0xe3e6e7, 14), 0.2, 0.8), inox(0.15, 0.12, 0.2, -0.05));
        for (let k = 0; k < 5; k++) parts.push(P.cyl(0.024, 0.026, 0.2, 0.13 + k * 0.035, H1 + 0.17, -0.05, 0xf4c62c, 7, 0, 1.35));
        // sacos de prato e palha pendurados no varal
        parts.push(cloth(P.box(0.22, 0.42, 0.16, L / 2 + 0.2, H1 - 0.26, 0.36, 0xf1f3f2)), cloth(P.box(0.2, 0.36, 0.16, L / 2 - 0.02, H1 - 0.24, 0.5, 0xe9854a)));
    } else if (kind === 'pastel') {
        // vitrine de vidro com pastéis, tacho e botijão
        parts.push(inox(0.24, 0.16, 0.42, -0.02), surf(P.cyl(0.215, 0.215, 0.01, 0.42, H1 + 0.17, -0.02, 0xb8791f, 16), 0.12));
        for (const [x, z] of [[-0.68, 0.36], [0.06, 0.36], [-0.68, -0.3], [0.06, -0.3]]) parts.push(steel(P.box(0.018, 0.36, 0.018, x, H1 + 0.22, z, 0xd8dcde), 0.35));
        parts.push(surf(P.box(0.78, 0.02, 0.7, -0.31, H1 + 0.41, 0.03, 0xe9eced), 0.25, 0.4), surf(P.box(0.74, 0.012, 0.66, -0.31, H1 + 0.22, 0.03, 0xe9eced), 0.25, 0.4));
        // Borda prensada e massa estufada. Uma peça por pastel para soltar da prateleira na batida.
        for (let k = 0; k < 14; k++) {
            const dough = new THREE.BoxGeometry(.15, .04, .093, 5, 1, 4);
            const p = dough.attributes.position;
            for (let j = 0; j < p.count; j++) {
                const x = p.getX(j), z = p.getZ(j);
                const fill = Math.max(0, (1 - (x / .075) ** 2) * (1 - (z / .0465) ** 2));
                p.setY(j, Math.sign(p.getY(j)) * (.003 + .017 * Math.sqrt(fill) + .0015 * Math.sin(180 * x + 92 * z + k)));
            }
            dough.computeVertexNormals();
            const n = k % 7;
            dough.rotateY(.13 * ((k % 4) - 1.5)).translate(-.56 + (n % 3) * .21, H1 + (k < 7 ? .062 : .254), -.17 + Math.floor(n / 3) * .19);
            parts.push(surf(P.geo(dough, [0xd58b31, 0xe3a747, 0xf4c562][k % 3]), .53));
        }
        parts.push(P.cyl(0.15, 0.15, 0.4, 0.5, 0.2, -0.62, 0x2b6aa8, 12), P.cyl(0.05, 0.05, 0.08, 0.5, 0.44, -0.62, 0x8b9093, 8));
        if (crepe) {
            // Crepeira de ferro com o cabo voltado para quem trabalha.
            parts.push(steel(P.box(.49, .055, .46, .42, 1.19, -.02, 0x383431), .35));
            for (let k = 0; k < 5; k++) {
                const x = .26 + k * .08;
                parts.push(P.cyl(.026, .026, .19, x, 1.24, -.04, k % 2 ? 0xe1a752 : 0xd9933e, 10, Math.PI / 2),
                    P.cyl(.004, .004, .12, x, 1.24, -.19, 0xd6ba8c, 6, Math.PI / 2));
            }
        }
        for (let k = 0; k < 3; k++) parts.push(surf(P.cyl(0.026, 0.03, 0.17, 0.12 + k * 0.08, H1 + 0.13, 0.36, [0xc9241c, 0xe8b81f, 0xf1efe6][k], 8), 0.35));
    } else if (kind === 'sorvete') {
        parts.push(surf(P.box(1.24, 0.13, 0.72, 0, H1 + 0.1, 0, 0xf6f6f2), 0.3));
        for (let k = 0; k < 2; k++) parts.push(surf(P.box(0.56, 0.03, 0.62, -0.31 + k * 0.62, H1 + 0.18, 0, 0xc3ccd0), 0.2, 0.6), steel(P.box(0.16, 0.02, 0.03, -0.31 + k * 0.62, H1 + 0.21, 0.2, 0x8a9195), 0.3));
        for (let k = 0; k < 4; k++) parts.push(P.cyl(0.055, 0.014, 0.16, 0.42 + k * 0.012, H1 + 0.3 + k * 0.05, -0.2, 0xd9a35c, 9, Math.PI));
        const picks = batch.sign(96, 60, 0.62, 0.38, (g, w, h) => {
            g.fillStyle = '#fff8e6';
            g.fillRect(0, 0, w, h);
            ['#e2453f', '#f0a92a', '#5b3420', '#7dbb3c', '#e98cb2'].forEach((c, i) => {
                g.fillStyle = c;
                g.fillRect(7 + i * 17, 8, 12, 28);
                g.fillStyle = '#d9b27a';
                g.fillRect(11 + i * 17, 36, 4, 10);
            });
            g.fillStyle = '#c02a62';
            g.font = 'bold 9px Arial, sans-serif';
            g.fillText('SABORES', w / 2, 54);
        }, { key: 'sorvete:sabores' });
        parts.push(P.box(0.66, 0.42, 0.02, -0.3, H1 + 0.42, -0.33, 0xf4f4ef), picks.translate(-0.3, H1 + 0.42, -0.318));
    } else if (kind === 'churros') {
        parts.push(inox(0.19, 0.2, -0.4, 0), surf(P.box(0.6, 0.24, 0.4, 0.25, H1 + 0.16, 0, 0xe6eaeb), 0.15, 0.3), P.cyl(0.05, 0.05, 0.34, -0.02, H1 + 0.2, 0.1, 0xb9bec1, 9));
        for (let k = 0; k < 8; k++) parts.push(P.cyl(0.02, 0.02, 0.26, 0.06 + k * 0.055, H1 + 0.31, 0.02, 0xc07a30, 6, Math.PI / 2));
    }
    for (let i = cargo; i < parts.length; i++) {
        const k = i - cargo;
        if (kind === 'churros' && k >= 3) joint('carga' + k, parts[i]);
        if (kind === 'milho' && k > 1 && k < 32) joint('carga' + (k >> 1), parts[i]);
        if (kind === 'milho' && k >= 32 && k < 40) joint('carga' + k, parts[i]);
        if (kind === 'sorvete' && k >= 5 && k < 9) joint('carga' + k, parts[i]);
        if (kind === 'sorvete' && k >= 9) joint('cartaz', parts[i]);
        if (kind === 'pastel' && k >= 8 && k < 22) joint('carga' + k, parts[i]);
        if (kind === 'pastel' && (k === 22 || k === 23)) joint('botijão', parts[i]);
        if (kind === 'pastel' && k >= 24) joint('carga' + k, parts[i]);
    }
    const canopy = parts.length;
    // guarda-sol de gomos sobre o carrinho
    const gore = { milho: [0xcf3a32, 0xe9e2cf], pastel: [0xd2261f, 0xf5f3ec], sorvete: [0xe88fb4, 0xf8f6ef], churros: [0xe9a23a, 0xf7f1e2] }[kind];
    const px = kind === 'milho' ? 0.05 : 0.0, pz = -0.18, top = 2.62, R = 1.2;
    parts.push(steel(P.cyl(0.018, 0.018, top - H1, px, (top + H1) / 2, pz, 0xb9c0c4, 7), 0.35), P.cyl(0.02, 0.03, 0.09, px, top + 0.03, pz, WHITE, 6));
    const list = [];
    const rim = (k, r2, y) => [px + r2 * Math.sin((k * Math.PI) / 4), y, pz + r2 * Math.cos((k * Math.PI) / 4)];
    for (let k = 0; k < 8; k++) {
        const c = gore[k % 2];
        list.push([[[px, top, pz], rim(k, 0.66, top - 0.17), rim(k + 1, 0.66, top - 0.17)], c], [[rim(k, 0.66, top - 0.17), rim(k, R, top - 0.47), rim(k + 1, R, top - 0.47), rim(k + 1, 0.66, top - 0.17)], c],
            [[rim(k, R, top - 0.47), rim(k, R + 0.01, top - 0.64), rim(k + 1, R + 0.01, top - 0.64), rim(k + 1, R, top - 0.47)], c]);
    }
    parts.push(...twoSided(cloth(quads(list)), 0.72));
    joint('toldo', ...parts.slice(canopy));
    return parts;
}

/** Cavalete com o cardápio, ao lado de quem vende. */
export function menuBoard(P, batch, title, lines, key) {
    const face = batch.sign(120, 168, 0.56, 0.8, (g, w, h) => {
        g.fillStyle = '#1d2a24';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#f7d154';
        g.font = 'bold 15px Arial, sans-serif';
        g.fillText(title, w / 2, 15, w - 10);
        g.font = '10.5px Arial, sans-serif';
        lines.slice(0, 9).forEach(([n, p], i) => {
            g.fillStyle = '#ffffff';
            g.textAlign = 'left';
            g.fillText(n, 7, 36 + i * 15, 78);
            g.fillStyle = '#ffe9a0';
            g.textAlign = 'right';
            g.fillText('R$ ' + p, w - 6, 36 + i * 15);
        });
        g.textAlign = 'center';
    }, { key: 'cardapio:' + key });
    return [
        P.box(0.62, 0.9, 0.025, 0, 0.55, 0.1, 0x5b3a20, 0, -0.16), P.box(0.62, 0.9, 0.025, 0, 0.55, -0.12, 0x5b3a20, 0, 0.16),
        face.rotateX(-0.16).translate(0, 0.555, 0.117)
    ];
}

/** Gazebo dobrável de família, de 3 m de lado. Lona tensionada entre os
 * quatro cantos com uma dobra nas bordas e respiradouro no cume. */
export function familyTent(P, quads, twoSided, hue) {
    const color = HUES[hue].shade;
    const panels = [], parts = [];
    for (let side = 0; side < 4; side++) {
        const c = Math.cos(side * Math.PI / 2), s = Math.sin(side * Math.PI / 2);
        const point = (x, y, z) => [x * c + z * s, y, z * c - x * s];
        const roof = (u, r) => point(1.5 * r * u, 3.04 - .79 * r - .11 * (1 - u * u) * Math.sin(Math.PI * r), r * 1.5);
        for (let j = 0; j < 4; j++) {
            const l = j * .5 - 1, h = l + .5;
            const tint = j === 0 || j === 3 ? color : hue % 3 === 0 ? 0xeee9da : color;
            panels.push([[roof(l, 1), roof(h, 1), roof(h, .54), roof(l, .54)], tint],
                [[roof(l, .54), roof(h, .54), roof(h, .17), roof(l, .17)], tint]);
            const hem = u => point(1.5 * u, 2.045 + .037 * u * u, 1.507);
            panels.push([[hem(l), hem(h), roof(h, 1), roof(l, 1)], color]);
        }
        panels.push([[roof(-1, .245), roof(1, .245), point(0, 3.11, 0)], 0xedece7]);
        const [x, , z] = point(-1.45, 0, 1.45);
        // A base enterrada acompanha até a areia mais inclinada sem
        // deixar o lastro suspenso no canto voltado ao mar.
        parts.push(...joint('pé' + ((z > 0 ? 2 : 0) + (x > 0 ? 1 : 0)),
            steel(P.cyl(.022, .024, 2.38, x, 1.06, z, 0xc1c4c9, 6), .35),
            cloth(P.cyl(.09, .14, .36, x, .035, z, 0xc3b49c, 6))));
        const [bx, , bz] = point(0, 0, 1.45);
        parts.push(steel(P.box(2.9, .028, .026, bx, 2.145, bz, 0x898c8e, side * Math.PI / 2)));
    }
    return [...twoSided(cloth(quads(panels)), .72), ...parts];
}

/** Caixa térmica soprada. Corpo afunilado e cantos chanfrados, tampa
 * com aba e alça de três segmentos que fica deitada sobre a tampa. */
export function coolerBox(P, quads) {
    const rim = (w, d, y, c) => [
        [-w+c, y, d], [w-c, y, d], [w, y, d-c], [w, y, c-d],
        [w-c, y, -d], [c-w, y, -d], [-w, y, c-d], [-w, y, d-c]
    ];
    const shell = (base, top, tint) => {
        const panels = [];
        for (let i = 0; i < base.length; i++) {
            const k = (i + 1) % base.length;
            panels.push([[base[i], base[k], top[k], top[i]], tint]);
            if (i > 0 && k !== 0) {
                panels.push([[base[0], base[k], base[i]], tint]);
                panels.push([[top[0], top[i], top[k]], tint]);
            }
        }
        return surf(quads(panels), .59);
    };
    const body = shell(rim(.23, .15, 0, .024), rim(.25, .17, .32, .03), 0xffffff);
    const lid = [
        shell(rim(.266, .186, .31, .033), rim(.257, .177, .38, .03), 0xf5f3e7),
        P.box(.36, .025, .033, 0, .398, 0, 0x495057),
        P.box(.096, .066, .014, 0, .307, .182, 0xdbdce1)
    ];
    for (const side of [-1, 1]) lid.push(P.box(.03, .032, .033, .168 * side, .39, 0, 0xf7f6ee));
    return { body, lid };
}

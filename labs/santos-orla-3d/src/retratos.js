/**
 * Retratos: prédios da orla identificados um a um em foto, com o desenho próprio de cada um.
 *
 * MEDIDA: posição e lote (OpenStreetMap, Overture e fotos com câmera projetada), número da avenida,
 * pavimentos contados na foto e cores amostradas nela.
 * ESTIMATIVA: largura de cada vão, laterais que a foto não mostra e o que `src` marca:
 *   'numero' — fachada vista na foto pública do próprio condomínio, com nome e endereço (páginas
 *              de edifício do QuintoAndar e da Lopes, 2026); o lote é o do número na avenida;
 *   'ordem'  — a fachada existe na sequência fotografada ou ao lado de um vizinho certo, mas o lote
 *              exato foi escolhido pela ordem;
 *   'texto'  — só nome, número e porte vêm de fonte escrita; o desenho é estimado.
 * `est` marca pavimentos que a foto não deixa contar (corte ou árvore). Sem `fl`, valem os
 * pavimentos do OpenStreetMap ou do satélite (city.js).
 * FOTOS (Wikimedia Commons): SantosTiltedBuildings, SantosLeaningHouses2, Canal 4 e Canal 5
 * (Panoramio), Santos felipepitta 2009, Av. Bartolomeu de Gusmão 2008, Edifício Parque Verde Mar,
 * Edifício Enseada, Início da av. Saldanha da Gama, Hotel Avenida Palace, Bonde Turístico, Av. Ana
 * Costa, Parque Balneário Hotel, panorâmicas de 2018 da Plataforma do Emissário.
 *
 * Campos: `i` é o índice do prédio em orla-real.js; `lote` = [s0, s1] cria um prédio novo, `recuo`
 * metros atrás do fundo da calçada e `fundo` de profundidade; `tira` apaga pegadas que ele
 * substitui. `fl` pavimentos, `h` altura. `st(b, r)` descreve a fachada nos termos de torres.js;
 * `partes` compõe o prédio de corpos com `st`, `fl` e `h` próprios: `dx` do eixo, `df` metros atrás
 * da frente, `y0` acima do chão. Sem `st`, `style` escolhe um tipo de torres.js com `tint` e `accent`.
 * `loja` descreve o comércio do térreo (shops.js; vazio = há loja registrada, sem cor na foto); `frente`, o muro e a portaria (portaria.js).
 */
import { MAT, PANE, FRAME } from './fachada.js';
import { wave, bend, pillar, strip, plate, profile, arched, grow, roof as telhado } from './varandas.js';

const { paint, tile, granite, concrete, metal, wood, grille, block } = MAT;
const CORT = PANE.curtain;
const BAND = PANE.curtain | PANE.transom;
const PERS = PANE.curtain | PANE.shutter;

const win = (w, o = {}) => ({ t: 'win', w, ...o });
const bath = (o = {}) => ({ t: 'win', w: 1.7, ww: 0.62, hh: 0.62, sill: 1.55, panes: 1, opt: 0, ...o });
const wall = (w, o = {}) => ({ t: 'wall', w, ...o });
const balc = (w, o = {}) => ({ t: 'balc', w, ...o });
const logg = (w, o = {}) => ({ t: 'logg', w, ...o });
const varanda = (w, path, o = {}) => ({ t: 'plan', w, path, ...o });
const corpo = (w, path, o = {}) => ({ t: 'volume', w, path, ...o });
const vezes = (n, f) => Array.from({ length: n }, (_, k) => f(k)).flat();
/** Lateral de quartos e serviço, da frente para o fundo. */
const lado = (o = {}, borda = 1) => (L) => [wall(borda), ...vezes(Math.max(1, Math.round((L - 2) / 6.4)), () => [win(3.2, { ww: 1.5, ac: 0.42, ...o }), bath(), wall(1.3)]), wall(0.8)];

/* ---------- plantas de varanda ---------- */
const reta = (d, m = 0) => (W) => [[m, 0], [m, d], [W - m, d], [W - m, 0]];
const curva = (d0, d1, m = 0) => (W) => [[m, 0], ...wave(m, W - m, (t) => d0 + (d1 - d0) * Math.sin(t * Math.PI), 12), [W - m, 0]];
const chanfro = (d, c, m = 0) => (W) => [[m, 0], [m + c, d], [W - m - c, d], [W - m, 0]];
const arredonda = (d, r, m = 0) => (W) => [[m, 0], ...bend(m + r, d - r, r, true, 5), ...bend(W - m - r, d - r, r, false, 5), [W - m, 0]];

/* ---------- topos ---------- */
/** Pórtico vazado: viga fina sobre montantes. */
function pergola(K, u0, u1, d, y, h, n, cor, prof = 0) {
    const { F } = K;
    F.box(u0 - 0.2, u1 + 0.2, y + h, y + h + 0.24, d - 0.34, d, cor);
    F.wall(-1, -1, 0, 0, 0, cor);
    for (let k = 0; k <= n; k++) {
        const u = u0 + ((u1 - u0) * k) / n;
        F.box(u - 0.09, u + 0.09, y, y + h, d - 0.3, d - 0.06, cor, paint, { bottom: false, top: false });
        costas(F, u - 0.09, u + 0.09, y, y + h, d - 0.3, cor);
        if (prof) F.box(u - 0.07, u + 0.07, y + h + 0.02, y + h + 0.22, d - prof, d - 0.3, cor);
    }
    costas(F, u0 - 0.2, u1 + 0.2, y + h, y + h + 0.24, d - 0.34, cor);
}
/** Face de trás de uma caixa solta. */
const costas = (F, u0, u1, v0, v1, d, cor, code = paint) => strip(F, [[u1, d], [u0, d]], v0, v1, cor, code);
/** Volume solto no teto, coordenadas [u, d] da fachada. */
function caixa(K, u0, u1, d0, d1, y, h, cor, code = paint) {
    K.F.box(u0, u1, y, y + h, d0, d1, cor, code, { bottom: false, drip: 1 });
    costas(K.F, u0, u1, y, y + h, d0, cor, code);
}
/** Faixa que contorna o topo do prédio. */
const testeira = (K, cor, h = 0.9, t = 0.14, code = paint) => {
    for (const f of K.faces) f.box(-t, f.L + t, K.top - h, K.top + 0.1, -0.2, t, cor, code, { drip: 0.6 });
};
const casaMaq = (K, cor, k = 0.36, h = 3.2, code = paint) => {
    const { w, d, roof } = K;
    caixa(K, w * (0.5 - k / 2), w * (0.5 + k / 2), -d * 0.62, -d * 0.62 + Math.min(9, d * 0.34), roof, h, cor, code);
};

/* ---------- térreos ---------- */
/** Pilar inclinado: base centrada em `a`, topo em `b`. */
function perna(F, a, b, w, d0, d1, v0, v1, cor) {
    const X = (u, d) => F.ox + F.tx * u + F.nx * d;
    const Z = (u, d) => F.oz + F.tz * u + F.nz * d;
    const P = (u, v, d) => [X(u, d), v, Z(u, d)];
    const m = [paint, F.seed, 0, 0];
    const c = [[0, v0, 3, 0], [w, v0, 3, 0], [w, v1, 0, 0], [0, v1, 0, 0]];
    const h = w / 2;
    F.shell.poly([P(a - h, v0, d1), P(a + h, v0, d1), P(b + h, v1, d1), P(b - h, v1, d1)], [F.nx, 0, F.nz], cor, m, c);
    F.shell.poly([P(a - h, v0, d0), P(a + h, v0, d0), P(b + h, v1, d0), P(b - h, v1, d0)], [-F.nx, 0, -F.nz], cor, m, c);
    for (const s of [-1, 1]) F.shell.poly([P(a + s * h, v0, d0), P(a + s * h, v0, d1), P(b + s * h, v1, d1), P(b + s * h, v1, d0)], [F.tx * s, 0, F.tz * s], cor, m, c);
}

/**
 * Pilotis abertos: o corpo do prédio fica sobre pilares e o hall recua `deep` metros. forma:
 * 'r' redondo, 'q' quadrado, 'v' par inclinado. `hall` = trecho envidraçado em fração da largura.
 */
function aberto(K, o = {}) {
    const { F, faces, G, w, d, st, ctx } = K;
    const deep = Math.min(o.deep ?? 5, d * 0.6);
    const top = G - (o.viga ?? 0.4);
    const vc = o.vigaCor ?? st.slab;
    const pc = o.pc ?? paint;
    const parede = o.parede ?? 0xe3ded2;
    F.wall(0, w, top, G, 0, vc, paint, 0.6);
    faces[1].wall(0, deep, top, G, 0, vc, paint, 0.6);
    faces[3].wall(d - deep, d, top, G, 0, vc, paint, 0.6);
    K.saia(1, deep, d);
    K.saia(3, 0, d - deep);
    K.saia(2, 0, w);
    F.flat(0, w, -deep, 0, top, -1, o.teto ?? 0xf1efe8);
    F.flat(0, w, -deep, 0, 0.02, 1, o.piso ?? 0xbdb6a8, granite);
    const [a, b] = (o.hall ?? [0.3, 0.7]).map((k) => k * w);
    const hv = Math.min(top - 0.1, o.vidro ?? 2.9);
    F.wall(0, a, 0, top, -deep, parede, pc);
    F.wall(b, w, 0, top, -deep, parede, pc);
    F.glass(a, b, 0.02, hv, -deep + 0.02, 0xffffff, ctx.rnd(), Math.max(3, Math.round((b - a) / 1.1)), o.frame ?? FRAME.alu, PANE.lobby | PANE.transom);
    F.wall(a, b, hv, top, -deep + (o.ripa ? 0.1 : 0), o.ripa ?? parede, o.ripa ? wood : pc);
    for (let u = 1.2; u < w - 0.6; u += 2.6) F.flat(u - 0.09, u + 0.09, -deep * 0.5 - 0.09, -deep * 0.5 + 0.09, top - 0.012, -1, 0xfff1d8, MAT.lamp);
    const n = o.n ?? Math.max(2, Math.round(w / (o.passo ?? 5.4)) + 1);
    const cor = o.pilar ?? 0xd9d6cd;
    const R = o.r ?? 0.28;
    for (let k = 0; k < n; k++) {
        const u = R + 0.15 + ((w - 2 * R - 0.3) * k) / (n - 1);
        for (const dd of deep > 4.5 ? [-R - 0.12, -deep * 0.62] : [-R - 0.12]) {
            if (dd < -1 && u > a - 0.6 && u < b + 0.6) continue;
            if (o.forma === 'v') for (const s of [-1, 1]) perna(F, u, u + s * (o.abre ?? 1.1), 0.42, dd - 0.24, dd + 0.24, 0, top, cor);
            else if (o.forma === 'q') {
                F.box(u - R, u + R, 0, top, dd - R, dd + R, cor, o.pilarCode ?? pc, { bottom: false, top: false });
                costas(F, u - R, u + R, 0, top, dd - R, cor, o.pilarCode ?? pc);
            } else pillar(F, u, dd, R, 0, top, cor, o.pilarCode ?? paint, 12);
        }
    }
    const c = (a + b) / 2;
    const garage = o.garagem ? o.garagem.map((k) => k * w) : null;
    return { u: o.porta !== undefined ? o.porta * w : c, half: Math.min((b - a) / 2 - 0.2, 3), deep, garage };
}

/** Embasamento cego com frestas de garagem do 1º ao `n`º pavimento, sobre térreo recuado. */
function garagem(K, n, cor, code, o = {}) {
    const { F, G, H, w } = K;
    for (let k = 0; k < n; k++) {
        const v = G + k * H;
        F.wall(0, w, v, v + H * 0.52, 0, cor, code, 0.6);
        F.wall(0, w, v + H * 0.52, v + H * 0.72, -0.25, 0x1c1c1a, paint);
        F.flat(0, w, -0.25, 0, v + H * 0.52, 1, cor, code);
        F.flat(0, w, -0.25, 0, v + H * 0.72, -1, cor, code);
        F.wall(0, w, v + H * 0.72, v + H, 0, cor, code, 0.6);
    }
    return aberto(K, o);
}

/** Moldura saliente [u0, u1] × [v0, v1] de espessura t. */
function moldura(F, u0, u1, v0, v1, t, d, cor, code = paint) {
    F.box(u0 - t, u1 + t, v1, v1 + t, 0, d, cor, code, { drip: 0.6 });
    F.box(u0 - t, u1 + t, v0 - t, v0, 0, d, cor, code, { drip: 0.6 });
    F.box(u0 - t, u0, v0, v1, 0, d, cor, code, { top: false, bottom: false });
    F.box(u1, u1 + t, v0, v1, 0, d, cor, code, { top: false, bottom: false });
}
const cada = (K, f) => { for (let k = 1; k < K.floors; k++) f(K.G + (k - 1) * K.H, k); };

/** Vão fundo de cantos arredondados (hotel do Parque Balneário): recuo `R`, raio `q`. */
function nicho(ctx, F, u0, u1, s) {
    const { G, H, floors, rnd } = ctx;
    const g = s.gap ?? 0.5;
    const [a, b] = [u0 + g, u1 - g];
    const R = s.recuo ?? 0.8;
    const q = s.raio ?? 0.4;
    const c = s.cor ?? ctx.wall;
    const code = s.code ?? ctx.code;
    F.wall(u0, a, ctx.base, ctx.top, 0, c, code, 0.5);
    F.wall(b, u1, ctx.base, ctx.top, 0, c, code, 0.5);
    let last = ctx.base;
    const P = (u, v, d) => [F.ox + F.tx * u + F.nx * d, v, F.oz + F.tz * u + F.nz * d];
    for (let f = 1; f < floors; f++) {
        const v0 = G + (f - 1) * H + 0.42;
        const v1 = G + f * H - 0.42;
        F.wall(a, b, last, v0, 0, c, code, 0.6);
        F.glass(a, b, v0, v1, -R, 0xffffff, rnd(), Math.max(3, Math.round((b - a) / 1.2)), s.frame ?? ctx.frame, BAND);
        F.reveal(a, b, v0, v1, -R, 0, c, code);
        for (const [u, su] of [[a, 1], [b, -1]]) for (const [v, sv] of [[v0, 1], [v1, -1]]) {
            let p = [u + su * q, v];
            for (let k = 1; k <= 3; k++) {
                const t = (k / 3) * Math.PI / 2;
                const n = [u + su * q * (1 - Math.sin(t)), v + sv * q * (1 - Math.cos(t))];
                F.shell.poly([P(u, v, 0), P(u, v, 0), P(p[0], p[1], 0), P(n[0], n[1], 0)], [F.nx, 0, F.nz], c, [code, F.seed, 0, 0], [[u, v, 1, 0], [u, v, 1, 0], [p[0], p[1], 1, 0], [n[0], n[1], 1, 0]]);
                F.shell.poly([P(p[0], p[1], 0), P(n[0], n[1], 0), P(n[0], n[1], -R), P(p[0], p[1], -R)], [F.tx * su * Math.cos(t - 0.26), sv * Math.sin(t + 0.26), F.tz * su * Math.cos(t - 0.26)], c, [code, F.seed, 0, 0], [[0, 0, 1, 0], [0.3, 0, 1, 0], [0.3, R, 1, 0], [0, R, 1, 0]]);
                p = n;
            }
        }
        last = v1;
    }
    F.wall(a, b, last, ctx.top, 0, c, code, 0.4);
}

/** Faixa ondulada pintada na lateral. */
function onda(F, v, h, amp, k, cor) {
    const n = Math.max(12, Math.round(F.L / 1.6));
    const P = (u, y) => [F.ox + F.tx * u + F.nx * 0.02, y, F.oz + F.tz * u + F.nz * 0.02];
    const y = (u) => v + Math.sin(u * k) * amp;
    for (let i = 0; i < n; i++) {
        const a = (F.L * i) / n;
        const b = (F.L * (i + 1)) / n;
        F.shell.poly([P(a, y(a)), P(b, y(b)), P(b, y(b) + h), P(a, y(a) + h)], [F.nx, 0, F.nz], cor, [paint, F.seed, 0, 0], [[a, 0, 1, 0], [b, 0, 1, 0], [b, h, 0, 0], [a, h, 0, 0]]);
    }
}

/** Frontão curvo de `w` metros no centro `c`: base em v, flecha `h`, com voluta nas pontas. */
const frontao = (F, c, w, v, h, d0, d1, cor, code = paint) => {
    const pts = [[c - w / 2, v + h * 0.22], ...wave(c - w * 0.36, c + w * 0.36, (t) => v + h * (0.42 + 0.58 * Math.sin(t * Math.PI)), 12), [c + w / 2, v + h * 0.22]];
    profile(F, pts, v, d0, d1, cor, code);
};
/** Vaso de cimento na platibanda. */
const vaso = (F, u, v, d, cor) => {
    pillar(F, u, d, 0.12, v, v + 0.22, cor, paint, 8);
    pillar(F, u, d, 0.26, v + 0.22, v + 0.62, cor, paint, 8);
    pillar(F, u, d, 0.16, v + 0.62, v + 0.86, cor, paint, 8);
};

const NAVY = 0x2c3148;
const VINHO = 0x5a2029;

/* ---------- José Menino e Pompeia ---------- */
const marajoara = () => ({
    wall: 0xe3e4e2, slab: 0xd5d7d6, accent: 0xc9cccb, frame: FRAME.alu, cap: 0xc9cccb,
    front: (L) => [corpo(L, (W) => [[0, -1.2], [-0.4, -1.2], ...bend(2, -1.2, 2.4, true, 6), ...vezes(6, (k) => [[2 + ((W - 2) * (k + 1)) / 6, 1.2]]), [W, 0]], { sill: 0.95, hh: 1.45, pane: 0.95, parapet: 0xe9eae8, band: { h: 0.14, color: 0xc9cccb, out: 0.05 }, solid: (k, n) => k === 1 || k === n })],
    side: lado(),
    coroa(K) {
        const { w, d, roof } = K;
        caixa(K, w * 0.1, w * 0.86, -d * 0.86, -1.6, roof, 2.9, 0xe9eae8);
        caixa(K, w * 0.24, w * 0.7, -d * 0.8, -3, roof + 2.9, 2.6, 0xe3e4e2);
        caixa(K, w * 0.36, w * 0.56, -d * 0.7, -4, roof + 5.5, 2, 0xf0f0ee);
    }
});

const oceanic = () => ({
    wall: 0xd9dcdd, slab: 0xeef0f0, accent: 0xeef0f0, frame: FRAME.blue, mirror: 0x3a73b8, cap: 0xeef0f0, front: () => [], side: () => [],
    pele({ faces, G, top }) {
        // retângulo branco fino na face leste
        const f = faces[1];
        moldura(f, f.L * 0.14, f.L * 0.86, G + 2, top - 3, 0.35, 0.12, 0xf4f5f5);
    },
    coroa(K) {
        // corte diagonal: o canto oeste da frente sobe 9 m e cai para leste
        const { F, w, d, top } = K;
        const m = [MAT.metal, F.seed, 0, 0];
        profile(F, [[0, top + 9], [w * 0.5, top + 4.6], [w, top + 0.2]], top - 0.1, -0.4, 0.03, 0x3a73b8, MAT.metal, 0xf4f5f5);
        profile(F, [[0, top + 5.4], [w * 0.5, top + 2.6], [w, top + 0.2]], top - 0.1, -d * 0.72, -d * 0.72 + 0.4, 0x3a73b8, MAT.metal, 0xf4f5f5);
        K.shell.poly([[-w / 2, top + 9, d / 2 - 0.4], [w / 2, top + 0.2, d / 2 - 0.4], [w / 2, top + 0.2, -d * 0.22], [-w / 2, top + 5.4, -d * 0.22]], [0.4, 1, -0.1], 0xd9dcdd, m, [[0, 0, 0, 0], [w, 0, 0, 0], [w, d, 0, 0], [0, d, 0, 0]]);
        K.shell.poly([[-w / 2, top - 0.1, d / 2], [-w / 2, top - 0.1, -d * 0.22], [-w / 2, top + 5.4, -d * 0.22], [-w / 2, top + 9, d / 2]], [-1, 0, 0], 0x3a73b8, m, [[0, 0, 0, 0], [d, 0, 0, 0], [d, 6, 0, 0], [0, 9, 0, 0]]);
    }
});

const universo = () => ({
    wall: 0xefeeea, slab: 0xe3e2dd, accent: 0xc0604e, frame: FRAME.alu, cap: 0xefeeea,
    front: (L) => {
        const n = Math.round((L - 7) / 3.1);
        return [wall(1.4, { wall: 0xc0604e, d: 0.18 }), win(2.4, { gap: 0, sill: 0.1, hh: 2.6, panes: 2, opt: PANE.dark, frame: FRAME.black }), wall(1.4, { wall: 0xc0604e, d: 0.18 }), ...vezes(n, () => win(3.1, { ww: 1.5, hh: 1.35, panes: 2, ac: 0.1 }))];
    },
    side: (L) => vezes(Math.round(L / 3.2), () => win(3.2, { ww: 1.5, hh: 1.35, panes: 2, ac: 0.1 })),
    coroa(K) {
        const { w, d, roof, F } = K;
        for (let k = 1; k < 12; k++) F.box((w * k) / 12 - 0.3, (w * k) / 12 + 0.3, K.top - 0.5, K.top + 0.02, 0, 0.05, 0xc0604e);
        profile(F, [[w * 0.36, roof + 0.2], [w * 0.4, roof + 6], [w * 0.6, roof + 6], [w * 0.64, roof + 0.2]], roof, -d * 0.5, -d * 0.3, 0xe6e5e0);
    }
});

const portoFino = () => ({
    wall: 0xecebe6, slab: 0xf6f5f1, accent: 0x7b6e63, frame: FRAME.bronze, cap: 0xf6f5f1,
    front: (L) => [wall(0.5), ...vezes(4, () => win((L - 1) / 4, { gap: 0, sill: 0.95, hh: 1.4, panes: 4, spandrel: 0xf6f5f1, pop: 0.14, opt: CORT })), wall(0.5)],
    side: (L) => vezes(Math.round(L / 6.6), (k) => (k % 2 ? [win(3.3, { gap: 0, sill: 0.95, hh: 1.4, panes: 4, spandrel: 0xf6f5f1, pop: 0.14, opt: CORT })] : [balc(6.4, { rail: 'wall', railTint: 0xf6f5f1, edge: 0xf6f5f1, closed: 0.45, depth: 1.0 }), wall(1)])),
    coroa(K) {
        const { w, d, roof } = K;
        for (const [k, h] of [[0.1, 3.6], [0.4, 4.6], [0.7, 3.2]]) caixa(K, w * k, w * (k + 0.24), -d * 0.3 - k * 9, -3 - k * 9, roof, h, 0xf6f5f1);
    }
});

/** Unlimited: 38 pavimentos, corpo oeste a 60 % da altura, base de pilares de 13 m. */
const UNL = { wall: 0x5a302c, slab: 0xf1efea, accent: 0x5a302c, frame: FRAME.alu, closedFrame: FRAME.alu };
const unlimitedBase = (K) => aberto(K, { deep: 5, forma: 'q', pilar: 0xb9b2aa, r: 0.55, passo: 5, parede: 0x6b4a45, vidro: 5.4, viga: 0.9, vigaCor: 0xcbc6c2, hall: [0.12, 0.88] });
const vidraca = (w, path, o) => varanda(w, path, { rail: 'glass', railTint: 0xa9cfcb, edge: 0xf1efea, thick: 0.26, closed: 0.55, closedFrame: FRAME.alu, door: 2.5, under: 0xe9e4da, ...o });
const unlimited = () => ({
    ...UNL, G: 13,
    front: () => [
        vidraca(5.4, (W) => [[-1.2, -2.6], ...bend(1.1, 0, 2.3, true, 6), [W, 2.3], [W, 0]]),
        wall(1.1, { wall: 0xcbc6c2, d: 0.5 }),
        corpo(7.6, curva(0.5, 1.7), { sill: 1.05, hh: 1.6, pane: 0.8, parapet: 0x5a302c, band: { h: 0.42, color: 0xf1efea, out: 0.06 } }),
        wall(1.1, { wall: 0xcbc6c2, d: 0.5 }), vidraca(4.2, reta(2))
    ],
    side: (L) => vezes(Math.max(1, Math.round(L / 8)), () => [win(3.6, { ww: 2.6, sill: 0.5, hh: 2, panes: 3, spandrel: 0x5a302c, frame: FRAME.alu, opt: CORT }), wall(1.4, { wall: 0xf1efea, d: 0.08 }), win(3, { ww: 1.4, sill: 0.9, hh: 1.5, panes: 2, opt: CORT })]),
    coroa(K) {
        const { F, w, d, roof } = K;
        caixa(K, w * 0.2, w * 0.84, -d * 0.7, -4, roof, 5.4, 0x5a302c);
        pergola(K, 0.6, w - 0.6, -0.6, roof, 5.2, 5, 0xf1efea);
        F.box(-0.8, w + 0.8, roof + 5.4, roof + 5.8, -d * 0.8, 1.4, 0xf1efea);
        costas(F, -0.8, w + 0.8, roof + 5.4, roof + 5.8, -d * 0.8, 0xf1efea);
        caixa(K, w * 0.36, w * 0.66, -d * 0.6, -d * 0.3, roof + 5.8, 3.4, 0xcbc6c2);
    }
});
const unlimitedOeste = () => ({
    ...UNL, G: 13,
    front: () => [vidraca(6.4, (W) => [[-1.2, -2.6], ...bend(1.1, 0, 2.3, true, 6), [W, 2.3], [W, 0]]), wall(1.2, { wall: 0xcbc6c2, d: 0.5 }), win(2.6, { ww: 2, sill: 0.6, hh: 1.9, panes: 2, spandrel: 0x5a302c, opt: CORT })],
    side: (L) => unlimited().side(L),
    coroa(K) {
        pergola(K, 0.5, K.w - 0.5, -0.5, K.roof, 3.4, 3, 0xf1efea);
        caixa(K, 2, K.w - 1, -K.d * 0.7, -4, K.roof, 3.4, 0xcbc6c2);
    }
});

const arlanza = () => ({
    wall: 0xf0efea, slab: 0xf0efea, accent: 0xa5282f, frame: FRAME.white, cap: 0xa5282f,
    front: () => [win(3.4, { ww: 2.3, ac: 0.3 }), win(3.2, { ww: 2.1, ac: 0.3 }), wall(1.3, { wall: 0xa5282f, d: 0.12 }), win(4.4, { gap: 0.2, sill: 0.45, hh: 2, panes: 5, opt: BAND })],
    side: lado()
});
const escorial = () => ({
    wall: 0xdcc8a8, slab: 0xe9ddc6, accent: 0x5fae92, frame: FRAME.white, cap: 0x5fae92,
    front: () => [balc(5, { rail: 'wall', railTint: 0x5fae92, edge: 0xe9ddc6, closed: 0.3, depth: 1.3, inset: 0.3 }), balc(5, { rail: 'wall', railTint: 0x5fae92, edge: 0xe9ddc6, closed: 0.3, depth: 1.3, inset: 0.3 })],
    east: lado(), west: (L) => [wall(L * 0.55), ...lado()(L * 0.45)],
    pele({ faces, G, top }) {
        // ondas pintadas de alto a baixo na lateral oeste
        for (let k = 0; k < 7; k++) onda(faces[3], G + 1.5 + ((top - G - 6) * k) / 6, 1.1 + (k % 3) * 0.5, 0.8, 0.22 + (k % 2) * 0.05, [0x5fae92, 0x8fc9b4, 0x4a8f86][k % 3]);
    }
});

/* ---------- Gonzaga ---------- */
const primePlaza = () => ({
    wall: 0xeef1f2, slab: 0xf6f7f7, accent: 0x7f8f8c, frame: FRAME.alu,
    front: () => [
        varanda(6, (W) => [[0, -4], [-1.3, -4], ...bend(1.4, -0.7, 2.7, true, 7), [W, 2], [W, 0]], { rail: 'glass', railTint: 0xa9cfc8, edge: 0xf6f7f7, closed: 0.2, door: 2.5 }),
        win(2.6, { ww: 1.2, hh: 1.4, panes: 2, opt: CORT }), win(2.6, { ww: 1.2, hh: 1.4, panes: 2, opt: CORT }),
        varanda(6, curva(1, 2.2), { rail: 'glass', railTint: 0xa9cfc8, edge: 0xf6f7f7, closed: 0.2, door: 2.5 }),
        win(2.6, { ww: 1.2, hh: 1.4, panes: 2, opt: CORT }), win(2.6, { ww: 1.2, hh: 1.4, panes: 2, opt: CORT }),
        varanda(6, (W) => [[0, 0], [0, 2], ...bend(W - 1.4, -0.7, 2.7, false, 7), [W + 1.3, -4], [W, -4]], { rail: 'glass', railTint: 0xa9cfc8, edge: 0xf6f7f7, closed: 0.2, door: 2.5 })
    ],
    side: (L) => [wall(4), ...vezes(Math.round((L - 4) / 7), () => [balc(4.4, { rail: 'glass', railTint: 0xa9cfc8, edge: 0xf6f7f7, closed: 0.2 }), win(2.6, { ww: 1.2, hh: 1.4, panes: 2 })])],
    coroa(K) {
        const { F, w, d, roof } = K;
        telhado(F, 2, w - 2, -d + 2, -2, roof + 3, 3.4, 0.5, 0x7f8f8c);
        caixa(K, 2, w - 2, -d + 2, -2, roof, 3, 0xeef1f2);
        F.wall(2.4, w - 2.4, roof + 0.1, roof + 2.6, -1.96, 0xffffff, 0, 0, [MAT.glass, 120, 12 + FRAME.alu * 16, CORT]);
    }
});
const perola = () => ({
    wall: 0xeceef0, slab: 0xc9cdd2, accent: 0xc9cdd2, frame: FRAME.black, cap: 0xc9cdd2, fins: false,
    front: () => [wall(1.6), win(5.4, { gap: 0, sill: 0.9, hh: 1.5, panes: 6, opt: CORT | PANE.dark }), wall(1.6)],
    side: (L) => [wall(1), ...vezes(4, () => win((L - 2) / 4, { ww: 3, sill: 0.9, hh: 1.5, panes: 3, opt: CORT | PANE.dark })), wall(1)],
    coroa(K) { K.F.box(-0.7, K.w + 0.7, K.top, K.top + 0.22, -K.d, 0.9, 0xeceef0); casaMaq(K, 0xeceef0); }
});
const esplendor = () => ({
    wall: 0xd9bdb0, slab: 0xe6d6cb, accent: 0xc07a70, frame: FRAME.white,
    front: () => [wall(0.5, { wall: 0xc07a70, d: 0.14 }), win(4.8, { ww: 2.6, ledge: 0xe6d6cb, panes: 4 }), wall(0.5, { wall: 0xc07a70, d: 0.14 }), win(4.8, { ww: 2.6, ledge: 0xe6d6cb, panes: 4 }), wall(0.5, { wall: 0xc07a70, d: 0.14 })],
    side: lado(),
    coroa(K) { telhado(K.F, 0, K.w, -K.d * 0.5, 0, K.top, 2.2, 0.5, 0xd9d3c6); }
});
const veleiro = () => ({
    wall: 0xeceff3, slab: 0xeceff3, accent: 0x2f3b5c, frame: FRAME.white, closedFrame: FRAME.white,
    front: (L) => vezes(3, (k) => [corpo((L - 1.2) / 3, chanfro(1.1, 1.0, 0.25), { sill: 0.95, hh: 1.45, pane: 1.1, band: { h: 0.2, color: 0x2f3b5c, out: 0.05 }, solid: (i) => i === 1 || i === 3 }), ...(k < 2 ? [wall(0.6)] : [])]),
    west: lado(), east: (L) => [win(3.2, { ww: 2, spandrel: 0x2f3b5c, pop: 0.03, panes: 3 }), ...vezes(Math.round((L - 3) / 4), () => win(4, { ww: 1.4, panes: 2 }))],
    coroa(K) {
        caixa(K, 2, K.w - 2, -K.d * 0.8, -3, K.roof, 2.8, 0xeceff3);
        pergola(K, 0.6, K.w - 0.6, -0.6, K.roof, 2.8, 7, 0xf4f6f8);
        K.F.box(0, K.w, K.roof + 2.95, K.roof + 3.25, -K.d * 0.8, 0.1, 0x2f3b5c);
    }
});

/** Hotel Avenida Palace: 9 vãos entre pilastras; os dois pisos de venezianas e o último de vidro largo. */
const PAL = { wall: 0xefc9b4, slab: 0xf3dccd, accent: 0xd9958a, frame: FRAME.wood };
const pilastras = ({ F, G, top, w }, n = 9) => { for (let k = 0; k <= n; k++) F.box(Math.max(0, (w * k) / n - 0.28), Math.min(w, (w * k) / n + 0.28), G, top, 0, 0.16, 0xd9958a, paint, { bottom: false, top: false }); };
const palace = () => ({
    ...PAL, G: 4.4, semTopo: true, platibanda: 0,
    front: () => vezes(9, (k) => win(3.4, { ww: 1.35, sill: 0.35, hh: 2.35, panes: 2, opt: BAND, shutters: 0xc9ae9b, ledge: k % 2 ? 0xf3dccd : undefined })),
    side: (L) => vezes(Math.round(L / 3.8), () => win(3.8, { ww: 1.3, sill: 0.7, hh: 1.9, panes: 2, shutters: 0xc9ae9b, opt: CORT })),
    pele(K) {
        pilastras(K);
        // sacadas curtas do 1º piso
        for (let k = 0; k < 9; k += 2) {
            const c = K.w * (k + 0.5) / 9;
            K.F.box(c - 1.2, c + 1.2, K.G + 0.1, K.G + 0.26, 0, 0.7, 0xf3dccd);
            K.rails.push({ face: K.F, u: c, v: K.G + 0.26, w: 2.3, d: 0.68, kind: 1, tint: 0x2b2a28 });
        }
        K.F.box(-0.2, K.w + 0.2, K.G - 0.5, K.G - 0.15, 0, 0.3, 0xf3dccd);
    }
});
const palaceTopo = () => ({
    ...PAL, G: 0, platibanda: 0.9, cap: 0xf3dccd, terreo: () => null,
    front: () => vezes(9, () => win(3.4, { gap: 0.42, sill: 0.7, hh: 2.1, panes: 4, opt: BAND | PANE.dark, frame: FRAME.wood })),
    side: (L) => vezes(Math.round(L / 3.8), () => win(3.8, { ww: 1.6, sill: 0.8, hh: 1.8, panes: 2, opt: CORT })),
    pele(K) { pilastras(K); for (const f of K.faces) f.box(-0.35, f.L + 0.35, K.b.h - 0.1, K.b.h + 0.25, 0, 0.55, 0xf3dccd); },
    coroa(K) {
        const { F, w, top } = K;
        for (let k = 0; k <= 9; k++) if (k < 3 || k > 6) vaso(F, Math.min(w - 0.3, Math.max(0.3, (w * k) / 9)), top + 0.06, -0.1, 0xf3dccd);
        frontao(F, w / 2, 10.4, top - 0.9, 5.2, -0.3, 0.12, 0xefc9b4);
        arched(F, w / 2, 2, top + 0.2, top + 2.7, 0.12, K.ctx.rnd, FRAME.wood, 0xd9958a);
    }
});
const numero7 = () => ({
    code: tile, wall: 0xe6e3df, slab: 0xd9d6d1, accent: 0xc98a7c, frame: FRAME.alu, cap: 0xc98a7c,
    front: () => [wall(0.45, { wall: 0xc98a7c, d: 0.16 }), win(3.3, { ww: 2.7, sill: 1, hh: 1.4, panes: 4, spandrel: 0xc98a7c, pop: 0.03 }), wall(0.45, { wall: 0xc98a7c, d: 0.16 }), win(3.3, { ww: 2.7, sill: 1.0, hh: 1.4, panes: 4, spandrel: 0xe6e3df }), wall(0.45, { wall: 0xc98a7c, d: 0.16 })],
    side: (L) => [wall(2), bath(), win(3, { ww: 1.6, ac: 0.6 }), wall(3), ...vezes(Math.round((L - 10) / 7), () => [bath(), win(3, { ww: 1.6, ac: 0.6 }), wall(2.4)])]
});
const bandeirantes = () => ({
    code: tile, wall: 0xe4e6e8, slab: 0xd5d8d8, accent: 0x8f4a45, frame: FRAME.white,
    front: () => [win(4.3, { ww: 2.9, panes: 4, sill: 1, hh: 1.4 }), wall(0.6, { d: 0.22 }), win(4.3, { ww: 2.9, panes: 4, sill: 1, hh: 1.4 }), wall(0.5, { wall: 0x8f4a45, d: 0.14 })],
    west: lado(), east: (L) => [wall(3), ...vezes(Math.round((L - 16) / 6), () => [win(3, { ww: 1.5, ac: 0.4 }), bath(), wall(1.3)]), logg(12, { parapet: 0xe4e6e8, parapetCode: tile, closed: 0 }), wall(1)]
});

/** Atlântico Hotel (1928): trios de janelas de veneziana azul, último piso em arcos e frontões curvos. */
const ATL = { wall: 0xf1efe6, slab: 0xffffff, accent: 0x1f4c9a, frame: FRAME.white };
const trio = (w) => vezes(3, () => win(w / 3, { ww: 0.62, sill: 0.55, hh: 1.85, panes: 1, opt: CORT, shutters: 0x1f4c9a }));
const atlantico = () => ({
    ...ATL, G: 4.4, semTopo: true, platibanda: 0,
    front: (L) => { const n = 4; return vezes(n, () => [wall(0.7, { d: 0.14, wall: 0xffffff }), ...trio((L - 0.7 * (n + 1)) / n)]).concat(wall(0.7, { d: 0.14, wall: 0xffffff })); },
    side: (L) => { const n = Math.round(L / 8); return vezes(n, () => [wall(0.7, { d: 0.14, wall: 0xffffff }), ...trio(L / n - 0.7)]); },
    pele(K) {
        for (const f of K.faces) f.box(-0.25, f.L + 0.25, K.G - 0.45, K.G - 0.05, 0, 0.35, 0xffffff);
        cada(K, (v) => { for (const k of [0, 1, 3]) K.faces[k].box(0, K.faces[k].L, v + 0.1, v + 0.28, 0, 0.1, 0xffffff); });
    }
});
const atlanticoTopo = () => ({
    ...ATL, G: 0, platibanda: 1.1, terreo: () => null, cap: 0xffffff,
    front: (L) => [wall(L)], side: (L) => [wall(L)],
    pele(K) {
        const { h } = K.b;
        for (const k of [0, 1, 3]) {
            const f = K.faces[k];
            const n = Math.round(f.L / 2.6);
            for (let i = 0; i < n; i++) arched(f, (f.L * (i + 0.5)) / n, 1.25, 0.7, h - 0.35, 0, K.ctx.rnd, FRAME.blue, 0xffffff, { panes: 2 });
            f.box(-0.4, f.L + 0.4, h - 0.05, h + 0.3, 0, 0.6, 0xffffff);
        }
    },
    coroa(K) {
        const { F, faces, w, top } = K;
        for (const c of [4.2, w - 4.2]) frontao(F, c, 7.4, top - 0.8, 3.1, -0.3, 0.1, 0xf6f4ec);
        frontao(faces[1], 4.2, 7.4, top - 0.8, 3.1, -0.3, 0.1, 0xf6f4ec);
        for (const c of [4.2, w - 4.2]) pillar(F, c, 0.1, 0.62, top + 0.35, top + 1.55, 0xffffff, paint, 14);
        telhado(F, 1.2, 9, -9, -1.2, K.roof + 0.6, 2.4, 0.3, 0xa5412f);
        telhado(F, w - 9, w - 1.2, -9, -1.2, K.roof + 0.6, 2.4, 0.3, 0xa5412f);
    }
});

const parqueHotel = () => ({
    code: tile, wall: 0xeef0ef, slab: 0xeef0ef, accent: 0xa63a34, frame: FRAME.alu, G: 12,
    front: (L) => [wall(0.6), ...vezes(5, (k) => [{ w: (L - 3.6) / 5, desenha: nicho, gap: 0.55 }, ...(k < 4 ? [wall(0.6, { d: 0.18 })] : [])]), wall(0.6)],
    side: (L) => [wall(1), ...vezes(Math.round((L - 2) / 6), () => ({ w: 6, desenha: nicho, gap: 0.7 })), wall(1)],
    coroa(K) {
        const { F, w, d, roof, top } = K;
        for (let k = 0; k < 5; k++) F.box((w * k) / 5 + 0.5, (w * (k + 1)) / 5 - 0.5, top - 0.8, top - 0.1, 0, 0.06, 0x8a7f70);
        caixa(K, 2.5, w - 2.5, -d * 0.7, -2.5, roof, 3.6, 0xf4f5f4);
        F.wall(3, w - 3, roof + 0.3, roof + 3, -2.46, 0xffffff, 0, 0, [MAT.glass, 90, 13 + FRAME.white * 16, BAND]);
        caixa(K, w * 0.36, w * 0.62, -d * 0.6, -d * 0.3, roof + 3.6, 3, 0xeef0ef);
    },
    terreo(K) {
        // três pisos de embasamento com faixas vinho e jardineiras corridas
        const { faces, w, G, ctx } = K;
        for (const f of faces) {
            for (let k = 0; k < 3; k++) {
                const v = k * (G / 3);
                f.wall(0, f.L, k ? v + 0.9 : -0.4, k ? v + 1.4 : 0.5, 0.25, 0xd9cfae, paint, 0.5);
                f.glass(0, f.L, k ? v + 1.4 : 0.5, v + G / 3 - 0.2, 0.02, 0xffffff, ctx.rnd(), 14, FRAME.bronze, PANE.dark | PANE.transom);
                f.box(-0.4, f.L + 0.4, v + G / 3 - 0.2, v + G / 3 + 0.9, 0, 0.9, 0xa63a34, paint, { drip: 1 });
            }
        }
        return { u: w / 2, half: 3, deep: 0, garage: null };
    }
});
const shoppingParque = () => ({
    wall: 0xd9cfae, slab: 0xd9cfae, accent: 0xa63a34, frame: FRAME.bronze, cap: 0xa63a34,
    front: (L) => vezes(Math.round(L / 6), () => win(6, { gap: 0, sill: 1.2, hh: 1.5, panes: 7, spandrel: 0xa63a34, pop: 0.3, opt: PANE.dark })),
    side: (L) => vezes(Math.round(L / 6), () => win(6, { gap: 0, sill: 1.2, hh: 1.5, panes: 7, spandrel: 0xa63a34, pop: 0.3, opt: PANE.dark })),
    coroa(K) { caixa(K, K.w * 0.2, K.w * 0.5, -K.d * 0.6, -K.d * 0.3, K.roof, 3, 0xd9cfae); }
});

/* ---------- Boqueirão: Artacho Jurado ---------- */
/** Astro: varandas em S sobre consolos amarelos e torre cilíndrica de vidro no eixo. */
const astro = () => {
    const CREME = 0xe6e2d2;
    const s = (sign) => (W) => [[0, 0], ...wave(0, W, (t) => 1.15 + 0.5 * Math.sin((sign > 0 ? t : 1 - t) * Math.PI * 2), 14), [W, 0]];
    const v = (sign) => varanda(5, s(sign), { rail: 'wall', ph: 0.86, edge: CREME, blocos: 0xe3cf86, closed: 0.94, closedFrame: FRAME.white, pane: 0.8 });
    return {
        wall: 0xd9d7cd, slab: CREME, accent: 0x6f7a5e, frame: FRAME.white,
        front: () => [
            { t: 'bay', w: 2.6, depth: 0.7, ph: 0.7 }, v(1),
            corpo(2.7, (W) => Array.from({ length: 13 }, (_, k) => { const a = Math.PI * (1.08 - (k / 12) * 1.16); return [W / 2 + Math.cos(a) * 1.35, 0.55 + Math.sin(a) * 1.35]; }), { sill: 0.42, hh: 2.35, pane: 0.3, frame: FRAME.green, opt: PANE.transom, parapet: 0x6f7a5e, cap: 1.2, band: { h: 0.12, color: 0x7d886b, out: 0.04 } }),
            v(-1), { t: 'bay', w: 2.6, depth: 0.7, ph: 0.7 }
        ],
        side: lado(),
        coroa(K) {
            const { F, w, top, d, roof } = K;
            const c = w / 2;
            pillar(F, c, 0.55, 1.75, top + 1.2, top + 1.5, 0x6f7a5e, paint, 18);
            plate(F, ring(c, 0.55, 1.75), ring(c, 0.55, 0.01), top + 1.5, 1, 0x6f7a5e);
            plate(F, ring(c, 0.55, 1.75), ring(c, 0.55, 0.01), top + 1.2, -1, 0x6f7a5e);
            pillar(F, c, 0.55, 1.05, top + 1.5, top + 3.6, 0xd8e2dc, block, 14);
            pillar(F, c, 0.55, 1.5, top + 3.6, top + 3.85, 0x6f7a5e, paint, 18);
            plate(F, ring(c, 0.55, 1.5), ring(c, 0.55, 0.01), top + 3.85, 1, 0x6f7a5e);
            // furos redondos da platibanda
            for (let u = 1.2; u < w - 1; u += 1.6) if (Math.abs(u - c) > 2) disco(F, u, top - 0.42, 0.22, 0.015, 0x3c3f3a);
            caixa(K, w * 0.3, w * 0.7, -d * 0.7, -d * 0.35, roof, 3.4, 0xd9d7cd);
        }
    };
};
const ring = (u, d, r, n = 18) => Array.from({ length: n + 1 }, (_, k) => { const a = Math.PI - (k / n) * Math.PI * 2; return [u + Math.cos(a) * r, d + Math.sin(a) * r]; });
/** Disco pintado ou furo escuro na parede. */
function disco(F, u, v, r, d, cor, n = 10) {
    const P = (a, b) => [F.ox + F.tx * a + F.nx * d, b, F.oz + F.tz * a + F.nz * d];
    for (let k = 0; k < n; k += 2) {
        const at = (i) => P(u + Math.cos((i / n) * Math.PI * 2) * r, v + Math.sin((i / n) * Math.PI * 2) * r);
        F.shell.poly([P(u, v), at(k), at(k + 1), at(k + 2)], [F.nx, 0, F.nz], cor, [paint, F.seed, 0, 0], [[0, 0, 1, 0], [0, 0, 1, 0], [0, 0, 1, 0], [0, 0, 1, 0]]);
    }
}

/** Parque Verde Mar (1957): frente côncava em fitas de vidro, peitoril oliva e laje escultórica. */
const verdeMar = () => {
    const OLIVA = 0x8f8a45;
    const arco = (t) => 0.7 + 3 * (2 * t - 1) ** 2;
    return {
        code: tile, wall: 0x6a2e35, slab: 0xe8e8e4, accent: OLIVA, frame: FRAME.white, G: 5, cap: 0xe8e8e4,
        front: (L) => [corpo(L, (W) => [[0, 0], [0, arco(0)], [1, arco(0) - 0.12], ...wave(1.6, W - 1.6, (t) => arco(0.03 + t * 0.94), 24), [W - 1, arco(1) - 0.12], [W, arco(1)], [W, 0]], {
            sill: 0.42, hh: 2.25, pane: 0.95, parapet: OLIVA, code: tile, opt: BAND, under: 0xd8a6a6,
            solid: (k, n) => k <= 3 || k >= n - 2, solidTint: 0x26304f, solidCode: tile, band: { h: 0.2, at: -0.12, color: 0x2a2526, out: 0.015 }
        })],
        east: lado({ frame: FRAME.white }), west: (L) => [wall(L * 0.38), wall(2, { wall: 0x17181a, d: 0.03, code: tile }), wall(L * 0.62 - 2)],
        pele(K) {
            // junta escura por pavimento na empena vinho e pinos brancos sob o peitoril da frente
            cada(K, (v) => K.faces[3].box(0, K.faces[3].L, v - 0.04, v + 0.04, 0, 0.02, 0x3d1a1f));
        },
        coroa(K) {
            const { F, w, d, roof } = K;
            caixa(K, w * 0.3, w * 0.72, -d * 0.86, -d * 0.35, roof, 3.2, 0xdedbd0);
            lajeOndulada(F, -3.4, w * 0.62, -d + 1, 1.6, (u) => roof + 3.1 + 1.25 * Math.sin((u + 3.4) * 0.27) + (u < 2 ? (2 - u) * 0.16 : 0), 0.34, 0xc9c6ba, [4.4, -5, 2]);
            for (const u of [0.8, w * 0.2, w * 0.4, w * 0.58]) pillar(F, u, -2.4, 0.16, roof, roof + 3.1 + 1.25 * Math.sin((u + 3.4) * 0.27), 0xe8e8e4, paint, 8);
        },
        terreo: (K) => aberto(K, { deep: 6, forma: 'r', pilar: 0xb04a50, r: 0.32, n: 9, parede: 0xf4f2ec, pc: block, teto: 0xd8a6a6, piso: 0xe3c9c4, viga: 0.5, vigaCor: 0x2a2526, hall: [0.4, 0.6], vidro: 3.2, frame: FRAME.white })
    };
};
/** Laje curva v(u) de `u0` a `u1`, entre d0 e d1, com um furo redondo [u, d, raio]. */
function lajeOndulada(F, u0, u1, d0, d1, v, t, cor, [hu, hd, hr]) {
    const P = (u, d, dv = 0) => [F.ox + F.tx * u + F.nx * d, v(u) + dv, F.oz + F.tz * u + F.nz * d];
    const m = [concrete, F.seed, 0, 0];
    const both = (pts) => {
        const cells = pts.map(([u, d]) => [u, d, 0, 0]);
        F.shell.poly(pts.map(([u, d]) => P(u, d, t)), [0, 1, 0], cor, m, cells);
        F.shell.poly(pts.map(([u, d]) => P(u, d)), [0, -1, 0], cor, m, cells);
    };
    const s = hr + 0.4;
    const [a, b, c, e] = [hu - s, hu + s, hd - s, hd + s];
    const cuts = [];
    for (let u = u0; u < u1 - 0.01; u += (u1 - u0) / 26) cuts.push(u);
    cuts.push(u1);
    const us = [...new Set([...cuts, a, b].map((x) => +x.toFixed(3)))].sort((p, q) => p - q);
    for (let k = 1; k < us.length; k++) {
        const [p, q] = [us[k - 1], us[k]];
        const mid = (p + q) / 2;
        if (mid > a && mid < b) {
            both([[p, d0], [q, d0], [q, c], [p, c]]);
            both([[p, e], [q, e], [q, d1], [p, d1]]);
        } else both([[p, d0], [q, d0], [q, d1], [p, d1]]);
        for (const [d, sg] of [[d0, -1], [d1, 1]]) F.shell.poly([P(p, d), P(q, d), P(q, d, t), P(p, d, t)], [F.nx * sg, 0, F.nz * sg], cor, m, [[p, 0, 1, 0], [q, 0, 1, 0], [q, t, 0, 0], [p, t, 0, 0]]);
    }
    const N = 24;
    const out = (k) => { const g = (k / N) * Math.PI * 2; const z = s / Math.max(Math.abs(Math.cos(g)), Math.abs(Math.sin(g))); return [hu + Math.cos(g) * z, hd + Math.sin(g) * z]; };
    const inn = (k) => { const g = (k / N) * Math.PI * 2; return [hu + Math.cos(g) * hr, hd + Math.sin(g) * hr]; };
    for (let k = 0; k < N; k++) {
        both([inn(k), inn(k + 1), out(k + 1), out(k)]);
        const [p, q] = [inn(k), inn(k + 1)];
        const n = [hu - p[0], hd - p[1]];
        F.shell.poly([P(...p), P(...q), P(...q, t), P(...p, t)], [F.tx * n[0] + F.nx * n[1], 0, F.tz * n[0] + F.nz * n[1]], cor, m, [[0, 0, 1, 0], [0.5, 0, 1, 0], [0.5, t, 0, 0], [0, t, 0, 0]]);
    }
}
const brasilia = () => ({
    wall: 0x8f9a90, slab: 0xb9c1b6, accent: 0xb9c1b6, frame: FRAME.alu, cap: 0xb9c1b6,
    front: () => [win(3, { ww: 2.1, ledge: 0xb9c1b6 }), balc(5, { edge: 0xb9c1b6, rail: 'wall', railTint: 0xa3ada3, closed: 0.5 }), win(3, { ww: 2.1, ledge: 0xb9c1b6 }), balc(5, { edge: 0xb9c1b6, rail: 'wall', railTint: 0xa3ada3, closed: 0.5 }), win(3, { ww: 2.1, ledge: 0xb9c1b6 })],
    side: (L) => vezes(Math.round(L / 3), () => bath({ w: 3, ac: 0.6 })),
    coroa(K) { pergola(K, 0.3, K.w - 0.3, 0, K.top, 2.6, 8, 0xb9c1b6, K.d * 0.6); casaMaq(K, 0x8f9a90); }
});

/* ---------- canal 4 ---------- */
const graussas = () => ({
    code: tile, wall: 0xf0f1f1, slab: 0xe2e4e4, accent: 0xe2e4e4, frame: FRAME.alu,
    front: () => [wall(1.6), { t: 'bay', w: 8.6, depth: 0.8, ph: 0.8, frame: FRAME.alu }, wall(1.6)],
    west: lado(), east: (L) => [wall(1.4), win(2.6, { ww: 1.4, ac: 0.95 }), ...vezes(Math.round((L - 4) / 6), () => [bath(), wall(1.2), bath(), win(2.6, { ww: 1.2, ac: 0.6 })])],
    coroa(K) { caixa(K, 2.4, K.w - 2.4, -K.d * 0.75, -3.4, K.roof, 3, 0xf0f1f1); }
});
/** Villa d'Este: varanda corrida marrom que passa 1,5 m da quina, com pórtico no topo. */
const villaDeste = () => ({
    code: tile, wall: 0x4a3436, slab: 0xe4e2dc, accent: 0x3d2a28, frame: FRAME.black, G: 4.2, cap: 0x4a3436,
    front: (L) => [varanda(L, (W) => [[0, -1.2], [-1.5, -1.2], [-1.5, 1.6], [W, 1.6], [W, 0]], { rail: 'iron', railTint: 0x2b2324, edge: 0xe4e2dc, thick: 0.24, closed: 0.08, door: 2.4, fundo: [{ w: 0.5, t: 'pano' }, { w: 5.6, t: 'vidro', panes: 5 }, { w: 0.5, t: 'pano' }, { w: 5.6, t: 'vidro', panes: 5 }, { w: 0.5, t: 'pano' }] })],
    west: lado({ frame: FRAME.black }),
    east: (L) => { const c = { wall: 0xcfcdc8, code: paint }; const f = wall(0.35, { wall: 0x5b403f, d: 0.06, code: paint }); return [wall(1.6, c), f, win(4, { ww: 1.5, ac: 0.4, ...c }), f, bath({ w: 2.4, ...c }), f, win(4, { ww: 1.5, ac: 0.4, ...c }), f, wall(L - 13.4, c)]; },
    coroa(K) {
        const { F, w, d, roof, top } = K;
        F.box(-0.1, 0.7, top, top + 3, -0.9, 0.05, 0x4a3436, tile);
        F.box(w - 0.7, w + 0.1, top, top + 3, -0.9, 0.05, 0x4a3436, tile);
        F.box(-0.1, w + 0.1, top + 3, top + 3.7, -0.9, 0.05, 0x4a3436, tile);
        costas(F, -0.1, w + 0.1, top + 3, top + 3.7, -0.9, 0x4a3436, tile);
        caixa(K, 2.4, w - 2.4, -d * 0.7, -3.6, roof, 3.2, 0xeceae4);
    },
    terreo: (K) => aberto(K, { deep: 3.6, forma: 'q', pilar: 0x3d2a28, pilarCode: tile, r: 0.3, n: 4, parede: 0x3d2a28, pc: tile, hall: [0.12, 0.88], vidro: 2.8, frame: FRAME.black, vigaCor: 0xeceae4 })
});
/** Excelsior: o prédio mais fotografado entre os tortos. Cai para leste, lado do canal. */
const excelsior = () => {
    const CONC = 0xc4c5b6;
    const cego = [{ w: 1.15, t: 'pano', color: VINHO, code: grille }, { w: 1.7, t: 'pano', color: 0xe6e6de }, { w: 1.15, t: 'pano', color: VINHO, code: grille }];
    const pilar = { w: 0.28, t: 'pano', color: CONC, code: concrete };
    const sala = { w: 6.2, t: 'vidro', panes: 7, frame: FRAME.black, door: 2.4 };
    return {
        code: concrete, wall: CONC, slab: CONC, accent: 0x6b4a3c, frame: FRAME.black, G: 5.6, cap: 0xe6e6de,
        front: (L) => [varanda(L, (W) => [[0, 0], [0, 1.55], [W + 1.55, 1.55], [W + 1.55, -7], [W, -7]], { rail: 'mista', ph: 0.86, edge: CONC, edgeCode: concrete, tubo: 0xf0f0ea, thick: 0.22, closed: 0.05, fundo: [pilar, ...cego, pilar, ...cego, pilar, sala, pilar, sala, pilar, ...cego, pilar] })],
        west: (L) => [wall(L * 0.5, { wall: 0x7d7a70 }), ...lado({ wall: 0x7d7a70 })(L * 0.5)],
        east: (L) => [wall(7, { wall: CONC }), ...lado({ ac: 0.5 })(L - 7)],
        coroa(K) {
            pergola(K, 0.2, K.w - 0.2, 0, K.top, 2.3, 15, 0xe6e6de, 4);
            caixa(K, 4, K.w - 5, -K.d * 0.62, -7, K.roof, 3.6, 0xf0f0ea);
            caixa(K, K.w * 0.4, K.w * 0.62, -K.d * 0.55, -9, K.roof + 3.6, 2.4, 0xe6e6de);
        },
        terreo: (K) => aberto(K, { deep: 3.4, forma: 'q', pilar: 0x6b4a3c, r: 0.3, n: 7, parede: 0x8d857a, hall: [0.22, 0.78], vidro: 3.1, ripa: 0x6e4636, vigaCor: 0xeef0f2, viga: 0.7, frame: FRAME.black })
    };
};
/** Santo Antônio: corpo de 13 pavimentos e três degraus até a torreta. */
const santoAntonio = () => {
    const V = 0xcfe6d8;
    const e = () => balc(5, { rail: 'wall', railTint: 0xd7ecdf, edge: 0x9a8a7d, closed: 0.6, closedFrame: FRAME.white, depth: 1.2, inset: 0.35 });
    return {
        wall: V, slab: 0xf2f5f0, accent: 0x8d7f74, frame: FRAME.white, closedFrame: FRAME.white, cap: 0xf2f5f0,
        front: () => [e(), win(4.4, { ww: 1.9, ring: 0x8d7f74, panes: 2 }), e()],
        east: lado({ ring: 0x8d7f74 }),
        west: (L) => [win(3, { ww: 1.4, ring: 0x8d7f74 }), varanda(3, (W) => [[0.3, 0], ...wave(0.3, W - 0.3, (t) => 1.1 * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2)), 8), [W - 0.3, 0]], { rail: 'iron', railTint: 0x2b2a28, closed: 0, edge: 0xf2f5f0 }), ...lado({ ring: 0x8d7f74 })(L - 6)],
        coroa(K) {
            const { w, d, roof } = K;
            caixa(K, w * 0.12, w * 0.88, -d * 0.9, -0.6, roof, 2.6, V);
            caixa(K, w * 0.24, w * 0.76, -d * 0.8, -1.2, roof + 2.6, 2.2, V);
            caixa(K, w * 0.36, w * 0.64, -d * 0.6, -1.8, roof + 4.8, 2.8, 0xdceee3);
            for (const [a, y] of [[0.12, 2.6], [0.24, 4.8], [0.36, 7.6]]) K.F.box(w * a - 0.1, w * (1 - a) + 0.1, roof + y - 0.18, roof + y + 0.06, -1.9, -0.4 - (y > 3 ? 0.6 : 0) - (y > 5 ? 0.6 : 0), 0xf2f5f0);
        }
    };
};
const veraLucia = () => {
    const ponta = () => vezes(2, () => win(2.6, { ww: 1.8, sill: 0.95, hh: 1.35, panes: 2, spandrel: 0x4f7fb8, spandrelCode: tile, pop: 0.04, opt: PERS, ac: 0.12 }));
    return {
        code: tile, wall: 0xc9ccca, slab: 0xe6e8e8, accent: 0x4f7fb8, frame: FRAME.white, G: 7.4, cap: 0xc9ccca,
        front: () => [...ponta(), wall(0.3, { d: 0.16 }), ...vezes(3, (k) => [win(4.6, { gap: 0, sill: 0.5, hh: 2.1, panes: 5, opt: BAND, spandrel: 0xe6e8e8, pop: 0.04 }), ...(k < 2 ? [wall(0.22, { d: 0.16 })] : [])]), wall(0.3, { d: 0.16 }), ...ponta()],
        side: lado({ ac: 0.5 }),
        coroa(K) {
            const { F, w, d, roof, top } = K;
            moldura(F, 0.35, w - 0.35, K.G + 0.35, top - 0.35, 0.35, 0.22, 0xdadcda, tile);
            caixa(K, w * 0.3, w * 0.7, -d * 0.6, -d * 0.3, roof, 2.6, 0xf0efe8, block);
            caixa(K, w * 0.32, w * 0.68, -d * 0.58, -d * 0.32, roof + 2.6, 2.6, 0x3f6586);
        }
    };
};
/** Embaré: creme com frisos vinho; na ponta oeste, duas janelas dentro de uma moldura só. */
const EMB = { wall: 0xebe7da, slab: 0xebe7da, accent: 0x8f3a33, frame: FRAME.alu, cap: 0x8f3a33 };
const embareCol = (w) => win(w, { ww: w * 0.66, sill: 0.95, hh: 1.3, panes: 4, ledge: 0x8f3a33, opt: PERS });
const embareChao = (K) => aberto(K, { deep: 4.4, forma: 'q', pilar: 0xb4402f, r: 0.24, parede: 0xd6d1c3, hall: [0.24, 0.66], vigaCor: 0x7e3a44, viga: 0.34 });
const embare = () => ({
    ...EMB, front: (L) => vezes(6, () => embareCol(L / 6)), side: lado({ ledge: 0x8f3a33 }),
    pele(K) { cada(K, (v) => K.F.box(0, K.w, v + 0.62, v + 0.72, 0, 0.05, 0x8f3a33)); },
    coroa(K) { casaMaq(K, 0xebe7da, 0.34, 3.4); caixa(K, K.w * 0.7, K.w * 0.9, -9, -4, K.roof, 2.4, 0xebe7da); },
    terreo: embareChao
});
const embareOeste = () => ({
    ...EMB, front: () => [win(2.8, { ww: 1.6, panes: 2, opt: PERS }), win(2.8, { ww: 1.6, panes: 2, opt: PERS })], east: (L) => [wall(L)],
    west: (L) => [win(3, { ww: 1.4, ledge: 0x8f3a33 }), ...lado({ ledge: 0x8f3a33 })(L - 13), logg(9, { parapet: 0xebe7da, parapetCode: paint, closed: 0 }), wall(1)],
    pele(K) { cada(K, (v) => moldura(K.F, 0.42, K.w - 0.42, v + 0.8, v + 2.42, 0.13, 0.12, 0x8f3a33)); },
    coroa() {}, terreo: embareChao
});

/* ---------- Embaré e Aparecida, do canal 4 ao canal 5 ---------- */
const xadrez = () => ({
    code: tile, wall: 0xeef1f1, slab: 0xeef1f1, accent: 0x93a9b2, frame: FRAME.white, roof: 0xa9c4d2,
    front: (L) => vezes(4, () => win(L / 4, { ww: L / 4 - 1.1, sill: 1.0, hh: 1.35, panes: 4 })), side: lado(),
    pele(K) {
        const n = 8;
        cada(K, (v, f) => { for (let k = 0; k < n; k++) if ((k + f) % 2) K.F.wall((K.w * k) / n, (K.w * (k + 1)) / n, v + 0.02, v + 0.98, 0.02, 0x93a9b2, tile); });
    }
});
const condeDoMar = () => ({
    wall: 0xefe6d0, slab: 0xefe6d0, accent: 0xb5662f, frame: FRAME.alu, platibanda: 0.2,
    front: () => [win(2.1, { ww: 1.1, panes: 2 }), wall(0.45, { wall: 0xb5662f, d: 0.4 }), logg(3.6, { rail: 'iron', railTint: 0xb5662f, parapet: 0xb5662f, parapetCode: paint, closed: 0.12 }), wall(0.45, { wall: 0xb5662f, d: 0.4 }), win(2.1, { ww: 1.1, panes: 2 }), win(2.1, { ww: 1.1, panes: 2 })],
    side: lado(),
    coroa(K) { telhado(K.F, 0, K.w, -K.d, 0, K.top, 2.4, 0.7, 0x6b3d2c); }
});
const gaivota = () => ({
    wall: 0xf1f1ec, slab: 0xdcdad2, accent: 0xdcdad2, frame: FRAME.alu,
    front: (L) => [wall(0.4), logg(L * 0.62, { parapet: 0xf6f6f2, parapetCode: paint, closed: 0.18, depth: 1.5 }), win(L * 0.36, { ww: 1.9, panes: 2 })],
    west: lado(), east: (L) => [wall(L * 0.4), ...lado()(L * 0.6)],
    coroa(K) { caixa(K, K.w * 0.24, K.w * 0.76, -K.d * 0.3, -3, K.roof, 3, 0xf1f1ec); }
});
const jardimAmerica = () => {
    const quina = () => win(2.8, { ww: 1.2, sill: 1, hh: 1.25, panes: 2, spandrel: 0xa5432d, spandrelCode: tile, pop: 0.03 });
    return {
        wall: 0xf3f3f0, slab: 0xf3f3f0, accent: 0xa5432d, frame: FRAME.white,
        front: () => [quina(), win(4.2, { ww: 3.3, sill: 0.8, hh: 1.6, panes: 3, opt: BAND }), logg(3.4, { parapet: 0xf3f3f0, parapetCode: paint, closed: 0.45 }), wall(0.5), logg(3.4, { parapet: 0xf3f3f0, parapetCode: paint, closed: 0.45 }), win(4.2, { ww: 3.3, sill: 0.8, hh: 1.6, panes: 3, opt: BAND }), quina()],
        side: (L) => vezes(Math.round(L / 9), (k) => (k % 2 ? [wall(3, { wall: 0xe9dfc6, code: block, d: 0.02 }), win(6, { ww: 1.8, panes: 4 })] : [bath({ w: 3, ww: 1.2, panes: 4 }), wall(2), win(4, { ww: 1.6, ac: 0.3 })])),
        coroa(K) { caixa(K, K.w * 0.3, K.w * 0.72, -14, -4, K.roof, 2.4, 0xe9dfc6); K.F.box(K.w * 0.3 - 0.5, K.w * 0.72 + 0.5, K.roof + 2.4, K.roof + 2.6, -14.5, -3.5, 0xf3f3f0); }
    };
};
const aureo = () => ({
    wall: 0xdccbb0, slab: 0xc9ab8f, accent: 0xc9ab8f, frame: FRAME.wood,
    front: () => [corpo(4.6, chanfro(0.9, 0.9, 0.2), { sill: 0.95, hh: 1.35, pane: 1.0, opt: PERS, solid: (k) => k !== 2, band: { h: 0.12, color: 0xc9ab8f, out: 0.05 } }), wall(0.9, { wall: 0xc99c8a, d: 0.05 }), varanda(4.4, chanfro(1.1, 0.9, 0.2), { rail: 'iron', railTint: 0x4a4038, edge: 0xc9ab8f, closed: 0.1 })],
    side: lado(),
    coroa(K) { caixa(K, K.w * 0.2, K.w * 0.5, -9, -3, K.roof, 3, 0xdccbb0); caixa(K, K.w * 0.52, K.w * 0.82, -11, -4.5, K.roof, 4.2, 0xdccbb0); }
});
const salinas = () => ({
    wall: 0xe9e8df, slab: 0xd9d8cf, accent: 0x4e5a44, frame: FRAME.black,
    front: (L) => [corpo(L * 0.42, (W) => [[0, -3], [-0.5, -3], [-0.5, 0.5], [W, 0.5], [W, 0]], { sill: 0.5, hh: 2.0, pane: 1, opt: CORT | PANE.dark, parapet: 0x4a4f49, solid: (k, n) => k === 1 || k === n }), win(L * 0.58, { ww: 3.4, sill: 1.05, hh: 1.3, panes: 4, spandrel: 0x4e5a44, spandrelCode: tile, pop: 0.05 })],
    east: (L) => [wall(L * 0.4, { wall: 0xc9c4b6 }), wall(0.4, { wall: 0x3e4640, d: 0.04 }), ...lado({ wall: 0xc9c4b6 })(L * 0.6)], west: lado(),
    coroa(K) { pergola(K, 0.4, K.w - 0.4, -0.4, K.roof + 0.3, 2.4, 4, 0xe9e8df, 5); caixa(K, 2, K.w - 2, -K.d * 0.7, -7, K.roof, 2.8, 0xe9e8df); },
    terreo: (K) => aberto(K, { deep: 7, forma: 'r', pilar: 0xc9c8c0, r: 0.3, n: 3, parede: 0x8a7f70, pc: concrete, hall: [0.55, 0.95] })
});
const tijolo = () => {
    const CONC = 0x8f9285;
    return {
        code: tile, wall: 0xb8694a, slab: CONC, accent: CONC, frame: FRAME.black, cap: CONC,
        front: (L) => [
            varanda(1.8, (W) => [[0, -1.4], [-0.8, -1.4], [-0.8, 0.2], [0, 1], [W, 1], [W, 0]], { rail: 'iron', railTint: 0x1c1e20, ph: 0.6, thick: 0.5, edge: CONC, edgeCode: concrete, closed: 0, fundo: [{ w: 1, t: 'pano' }] }),
            win(2.2, { ww: 0.8, sill: 0.5, hh: 1.9, panes: 1, opt: CORT }), win(2.2, { ww: 0.8, sill: 0.5, hh: 1.9, panes: 1, opt: CORT }), wall(1.6),
            varanda(L - 7.8, (W) => [[0, 0], [0.9, 1.6], [W - 0.2, 1.6], [W + 1.3, 0.2], [W + 1.3, -2.6], [W, -2.6]], { rail: 'iron', railTint: 0x1c1e20, ph: 0.75, thick: 0.5, edge: CONC, edgeCode: concrete, closed: 0.12 })
        ],
        west: lado({ frame: FRAME.black }),
        east: (L) => [wall(2.8), { t: 'bay', w: 3, depth: 0.7, ph: 0.6, frame: FRAME.black }, ...vezes(Math.round((L - 6) / 6), () => [win(3, { ww: 1.4, ac: 0.6, frame: FRAME.black, opt: CORT }), wall(3)])],
        pele(K) { cada(K, (v) => { for (const f of K.faces) f.box(-0.05, f.L + 0.05, v - 0.42, v + 0.08, 0, 0.07, CONC, concrete, { drip: 1 }); }); },
        coroa(K) { const { w, d, roof } = K; caixa(K, w * 0.1, w * 0.38, -d * 0.5, -d * 0.2, roof, 6.4, 0xb8694a, tile); caixa(K, w * 0.6, w * 0.9, -d * 0.5, -d * 0.2, roof, 5.4, 0xb8694a, tile); K.F.box(w * 0.1, w * 0.9, roof + 3.4, roof + 3.8, -d * 0.46, -d * 0.24, CONC, concrete); }
    };
};
const maembi = () => ({
    wall: 0xcfdcdc, slab: 0xb7c4c4, accent: 0xb7c4c4, frame: FRAME.white,
    front: (L) => [corpo(L, (W) => [[0, -3.4], [-0.9, -3.4], [-0.9, 0.9], [1.5, 0.9], [2.1, 0.9], [W / 2 - 0.35, 0.9], [W / 2 + 0.35, 0.9], [W - 2.1, 0.9], [W - 1.5, 0.9], [W + 0.9, 0.9], [W + 0.9, -3.4], [W, -3.4]], { sill: 0.75, hh: 1.9, pane: 1.05, opt: BAND, solid: (k) => [1, 4, 6, 8, 11].includes(k), band: { h: 0.16, color: 0xb7c4c4, out: 0.05 } })],
    side: lado({ frame: FRAME.white }),
    coroa(K) {
        const { F, w, d, roof } = K;
        caixa(K, 1, w - 1, -d * 0.8, -2.2, roof, 2.9, 0xcfdcdc);
        for (let k = 0; k < 4; k++) F.wall(2 + ((w - 4.8) * k) / 3, 2.9 + ((w - 4.8) * k) / 3, roof + 1, roof + 2.1, -2.17, 0xffffff, 0, 0, [MAT.glass, 40 + k * 30, 2, CORT]);
        caixa(K, w * 0.36, w * 0.66, -d * 0.6, -7, roof + 2.9, 2.6, 0xe6ecec);
    },
    terreo: (K) => aberto(K, { deep: 9, forma: 'r', pilar: 0xc7cfcf, r: 0.32, n: 4, parede: 0xdfe5e3, hall: [0.62, 0.94], vigaCor: 0xb7c4c4 })
});
const paineiras = () => {
    const c = 0xf0e8cf;
    const m = (w, ww, p) => win(w, { ww, sill: 0.95, hh: 1.35, panes: p, opt: CORT, spandrel: 0xe3d8b6, pop: 0.05 });
    const junta = wall(0.35, { wall: 0x3a3730, d: 0.01 });
    return {
        wall: c, slab: 0xd8cba6, accent: 0xd8cba6, frame: FRAME.white,
        front: () => [m(6, 4.4, 6), m(5, 2.6, 3), junta, m(6, 4.4, 6), m(6, 4.4, 6), junta, m(5, 2.6, 3), m(6, 4.4, 6)],
        side: lado(),
        pele(K) { cada(K, (v) => K.F.box(0, K.w, v - 0.06, v + 0.08, 0, 0.1, 0xd8cba6)); },
        coroa(K) { const { w, d, roof } = K; caixa(K, w * 0.08, w * 0.92, -d * 0.8, -2.6, roof, 2.9, c); K.F.wall(w * 0.12, w * 0.88, roof + 0.9, roof + 2.2, -2.57, 0xffffff, 0, 0, [MAT.glass, 70, 15, CORT]); caixa(K, w * 0.4, w * 0.62, -d * 0.6, -8, roof + 2.9, 3, c); }
    };
};
const vistaAoMar = () => ({
    wall: 0x2f6fae, slab: 0xf1f3f2, accent: 0xf1f3f2, frame: FRAME.black, G: 4, cap: 0xf1f3f2, platibanda: 0.7,
    front: (L) => vezes(4, () => [wall(0.4, { wall: 0xf1f3f2, d: 0.14 }), win(L / 4 - 0.4, { gap: 0.06, sill: 0.55, hh: 2.3, panes: 4, opt: PANE.dark | PANE.transom })]).concat(wall(0.4, { wall: 0xf1f3f2, d: 0.14 })),
    side: lado(),
    coroa(K) { const { F, w, top } = K; frontao(F, w / 2, w * 0.62, top - 0.5, 3, -0.3, 0.12, 0xf1f3f2); disco(F, w / 2, top + 1.1, 0.42, 0.14, 0x2f6fae); telhado(F, 0, w, -K.d, -0.4, K.roof + 0.2, 1.8, 0.3, 0xc9a98d); }
});
const casaCreme = () => ({
    wall: 0xe4dfd0, slab: 0xf1efe6, accent: 0xcfcabb, frame: FRAME.wood, platibanda: 0,
    front: () => [win(3, { ww: 1.1, sill: 1.1, hh: 1.15, panes: 2, opt: CORT, shutters: 0x5a4c42 }), wall(2), win(3, { ww: 1.1, sill: 1.1, hh: 1.15, panes: 2, opt: CORT, shutters: 0x5a4c42 }), win(3, { ww: 1.1, sill: 1.1, hh: 1.15, panes: 2, opt: CORT, shutters: 0x5a4c42 })],
    side: lado({ ww: 1, ac: 0.1 }), coroa(K) { telhado(K.F, 0, K.w, -K.d, 0, K.b.h, 2.3, 0.6, 0xa0573f); }
});
/** Marli: caixilho branco de ponta a ponta sobre térreo recuado e, no oeste, faixa marinho e branca. */
const marli = () => ({
    code: tile, wall: 0xc2b3a5, slab: 0xe8ecec, accent: NAVY, frame: FRAME.white, G: 6.2,
    front: (L) => [corpo(L, (W) => [[0, 0], [0, 1.1], [0.5, 1.1], ...vezes(3, (k) => [[0.5 + ((W - 1) * (k + 1)) / 3 - 0.12, 1.1], [0.5 + ((W - 1) * (k + 1)) / 3, 1.1]]).slice(0, 5), [W - 0.5, 1.1], [W, 1.1], [W, 0]], { sill: 0.75, hh: 1.85, pane: 0.95, opt: BAND, solid: (k, n) => k < 3 || k > n - 2, parapet: 0xdfe3e3 })],
    west: (L) => [wall(0.5), wall(0.5, { wall: 0x22242c, d: 0.02 }), win(3, { ww: 2.3, panes: 4 }), wall(1.4, { wall: NAVY, d: 0.03 }), wall(0.6, { wall: 0xf1f1ee, d: 0.03 }), win(3, { ww: 2.3, panes: 4 }), ...lado()(L - 9)], east: lado(),
    terreo(K) {
        const o = aberto(K, { deep: 4, forma: 'q', pilar: 0xd9d4ca, r: 0.28, n: 4, parede: 0xb9ae9f, pc: block, hall: [0.08, 0.7], vidro: 3, viga: 2.6, vigaCor: 0xd9d4ca, frame: FRAME.black });
        return K.b.shops ? null : o;
    }
});
const america = () => ({
    wall: 0xdcd9d1, slab: 0xc4c0b6, accent: 0xc4c0b6, frame: FRAME.alu, cap: 0xc4c0b6,
    front: (L) => vezes(4, (k) => [win(L / 4 - 0.4, { gap: 0.35, sill: 0.85, hh: 1.55, panes: 4, opt: PERS }), ...(k < 3 ? [wall(0.5, { wall: 0xc4c0b6, d: 0.2 })] : [])]),
    west: (L) => [win(3.2, { ww: 2.2, sill: 0.6, hh: 1.8, panes: 4 }), ...lado()(L - 3.2)], east: lado(),
    pele(K) { cada(K, (v) => { for (let k = 0; k < 4; k++) K.rails.push({ face: K.F, u: (K.w * (k + 0.5)) / 4, v: v + 0.5, w: K.w / 4 - 1.3, h: 0.55, d: 0.16, kind: 1, tint: 0x55595a }); }); }
});

/* ---------- Ponta da Praia ---------- */
const fitas5711 = () => ({
    wall: 0xdcd6b4, slab: 0xdcd6b4, accent: 0x3f5a6e, frame: FRAME.white, cap: 0x3f5a6e,
    front: (L) => [wall(0.5), ...vezes(2, () => win((L - 1) / 2, { gap: 0, sill: 1, hh: 1.4, panes: 4, opt: PERS })), wall(0.5)], side: lado(),
    pele(K) { cada(K, (v, f) => K.F.box(0.5, K.w - 0.5, v, v + 0.96, 0, 0.12, f % 2 ? 0x5f7f93 : 0xe0cf7c)); }
});
const branco5752 = () => ({
    wall: 0xecebe3, slab: 0xc9c7bd, accent: 0xc9c7bd, frame: FRAME.alu,
    front: (L) => vezes(4, () => win(L / 4, { ww: 1.7, ledge: 0xc9c7bd, ac: 0.5, panes: 2 })), west: lado(), east: (L) => [wall(L * 0.6), ...lado()(L * 0.4)],
    coroa(K) { caixa(K, 4, K.w - 4, -K.d * 0.6, -4, K.roof, 3.2, 0xf4f3ee); }
});
const bege5788 = () => ({
    code: tile, wall: 0xb7ad93, slab: 0x55524f, accent: 0x55524f, frame: FRAME.white, cap: 0x55524f,
    front: (L) => [varanda(L, chanfro(1.6, 1.4, 0.3), { rail: 'wall', railTint: 0x55524f, railCode: tile, edge: 0x55524f, closed: 0.12, under: 0xd9d4c6 })],
    side: (L) => [wall(2), ...vezes(Math.round((L - 2) / 7), () => [bath({ frame: FRAME.black }), bath({ frame: FRAME.black }), wall(3.4)])],
    coroa(K) { caixa(K, 1.4, K.w - 1.4, -K.d * 0.6, -2.4, K.roof, 2.9, 0x4b4846); caixa(K, K.w * 0.3, K.w * 0.7, -K.d * 0.5, -7, K.roof + 2.9, 2.6, 0xf0efe8); }
});
const estuario = () => {
    const T = 0xa5604c;
    return {
        wall: 0xefe3b4, slab: 0xefe3b4, accent: T, frame: FRAME.white, cap: T,
        front: (L) => [...vezes(3, () => win(3.8, { ww: 1.5, hh: 1.35, panes: 2, spandrel: T, spandrelCode: tile, pop: 0.05 })), wall(0.7, { wall: T, d: 0.12 }), corpo(L - 12.1, (W) => [[0, 0], [0, 1], ...wave(0, W - 1.4, () => 1, 6), ...bend(W - 0.4, -0.4, 1.4, false, 5), [W + 1, -7], [W, -7]], { sill: 0.85, hh: 1.7, pane: 0.95, opt: BAND, parapet: 0xefe3b4, solid: (k, n) => k === 1 || k === n, band: { h: 0.16, color: T, out: 0.05 } })],
        east: (L) => [wall(7.4), wall(0.6, { wall: T, d: 0.05 }), win(3, { ww: 2, opt: PERS, panes: 3 }), wall(0.6, { wall: T, d: 0.05 }), ...lado()(L - 11.6)], west: lado(),
        coroa(K) { const { F, w } = K; testeira(K, T, 0.8, 0.16); F.box(w * 0.46, w + 1, K.top - 0.7, K.top + 0.9, -7, 1.05, T); caixa(K, w * 0.2, w * 0.5, -14, -6, K.roof, 3.4, 0xefe3b4); }
    };
};
/** Prelúdio: metade oeste com painéis azuis em grelha branca, metade leste entre pilastras. */
const preludio = () => ({
    wall: 0xf2f1ea, slab: 0xe6e8e6, accent: 0x3f86ab, frame: FRAME.white,
    front: () => [...vezes(2, () => win(5, { gap: 0.28, sill: 1.15, hh: 1.2, panes: 4, opt: CORT, spandrel: 0x3f86ab, spandrelCode: tile, pop: 0.03 })), wall(0.6, { d: 0.3 }), ...vezes(3, () => [win(2.9, { ww: 0.95, sill: 0.7, hh: 1.6, panes: 1, ac: 0.4, opt: CORT }), wall(0.45, { d: 0.3 })])],
    west: lado(), east: (L) => [wall(6), bath({ w: 2.4, ww: 0.9, hh: 0.9, sill: 1.2 }), wall(1), wall(2, { wall: 0xe3ddcc, code: block, d: 0.02 }), ...lado()(L - 11.4)],
    pele(K) {
        const { F, w } = K;
        const W = (10 / (10.6 + 3 * 3.35)) * w;
        cada(K, (v) => {
            F.box(0, W, v - 0.1, v + 0.14, 0, 0.2, 0xf6f6f2);
            F.box(0, W, v + 0.98, v + 1.15, 0, 0.2, 0xf6f6f2);
            for (let k = 0; k <= 6; k++) F.box(Math.max(0, (W * k) / 6 - 0.1), (W * k) / 6 + 0.1, v + 0.14, v + 0.98, 0, 0.18, 0xf6f6f2, paint, { top: false, bottom: false });
        });
    },
    coroa(K) { caixa(K, 1, K.w - 1, -K.d, -9, K.roof, 2.9, 0xf2f1ea); caixa(K, K.w * 0.3, K.w * 0.7, -K.d * 0.6, -13, K.roof + 2.9, 3, 0xf2f1ea); },
    terreo: (K) => aberto(K, { deep: 7, forma: 'v', pilar: 0xf6f6f2, n: 4, abre: 1.2, parede: 0xdedcd3, hall: [0.55, 0.85], vigaCor: 0xf2f1ea })
});
/** Paysage: varandinhas em serrilha e dois pisos cegos de garagem. */
const paysage = () => {
    const C = 0xd9cfa0;
    return {
        code: tile, wall: C, slab: 0xb9b4a6, accent: 0xb9b4a6, frame: FRAME.bronze, G: 4,
        front: (L) => [wall(0.4, { wall: 0xc7a95c, from: 3 }), ...vezes(4, () => varanda((L - 0.8) / 4, (W) => [[0.15, 0], [0.15, 0.35], [W - 0.35, 1.6], [W - 0.05, 1.2], [W - 0.05, 0]], { rail: 'wall', ph: 1, edge: 0xb9b4a6, edgeCode: concrete, closed: 0.06, from: 3, fundo: [{ w: 0.5, t: 'pano' }, { w: 2, t: 'vidro', panes: 2, frame: FRAME.bronze }, { w: 0.4, t: 'pano' }] })), wall(0.4, { wall: 0xc7a95c })],
        side: (L) => [wall(3), win(2.4, { ww: 1.1, ac: 1 }), ...vezes(Math.round((L - 6) / 6), () => [bath(), win(3, { ww: 1.4, ac: 0.5 }), wall(1.2)])],
        pele(K) { const { F, G, H, w } = K; for (let k = 0; k < 2; k++) { F.box(0, w, G + k * H, G + k * H + H * 0.5, 0, 0.35, 0xc8bf9d, tile, { drip: 1 }); F.box(0, w, G + k * H + H * 0.5, G + k * H + H * 0.72, 0, 0.04, 0x1c1c1a); F.box(0, w, G + k * H + H * 0.72, G + (k + 1) * H, 0, 0.35, 0xc8bf9d, tile, { drip: 1 }); } },
        terreo: (K) => aberto(K, { deep: 4, forma: 'q', pilar: 0xc8bf9d, pilarCode: tile, r: 0.35, n: 3, parede: 0xc8bf9d, pc: tile, vigaCor: 0xc8bf9d, hall: [0.45, 0.9], frame: FRAME.bronze })
    };
};
/** Enseada (Artacho Jurado): varanda corrida em curva, filete vinho, quinas turquesa. */
const enseada = () => {
    const TURQ = 0x5fc4e0;
    const vao = () => [{ w: 0.5, t: 'pano', color: 0xa98a93, code: tile }, { w: 3.2, t: 'vidro', panes: 4, frame: FRAME.white, door: 2.1 }];
    return {
        code: tile, wall: 0xefe9d8, slab: 0xe9e4da, accent: TURQ, frame: FRAME.white, G: 4.8, cap: TURQ,
        // quina oeste com a faixa turquesa de alto a baixo; a ponta leste é creme, com janela
        front: (L) => [wall(1.6, { wall: TURQ, d: 0.04 }), varanda(L - 4.9, curva(1.1, 2.7), { rail: 'iron', railTint: 0xf4f6f6, ph: 0.85, edge: 0xe9e4da, thick: 0.34, fillet: 0x7a3440, closed: 0.05, closedFrame: FRAME.white, under: 0xf1ede2, fundo: [...vezes(7, vao), { w: 0.5, t: 'pano', color: 0xa98a93, code: tile }] }), win(3.3, { ww: 1.9, panes: 3, opt: PERS, ledge: 0xe9e4da })],
        side: (L) => [wall(1.2), ...vezes(Math.round((L - 1.6) / 4.6), () => win(4.6, { ww: 2, panes: 3, opt: PERS, ledge: 0xe9e4da }))],
        pele(K) {
            // persiana azul-petróleo no alto de cada vão
            const n = 7;
            const [a, b] = [1.6, K.w - 3.3];
            cada(K, (v) => { for (let k = 0; k < n; k++) { const s = (b - a) / (n * 3.7 + 0.5); const u = a + (k * 3.7 + 0.5) * s; K.F.wall(u, u + 3.2 * s, v + 2.14, v + 2.6, 0.02, 0x2f7f92, grille); } });
        },
        coroa(K) { const { F, w, d, roof, top } = K; testeira(K, TURQ, 0.5, 0.5); caixa(K, w * 0.2, w * 0.8, -d * 0.6, -6, roof, 3.2, 0xefe9d8, tile); for (let u = 1; u < w; u += 2.4) pillar(F, u, 0.2, 0.05, top + 0.1, top + 0.7, 0xf4f6f6, metal, 6); },
        terreo: (K) => aberto(K, { deep: 4.6, forma: 'r', pilar: 0x8d4a52, r: 0.34, n: 7, parede: 0x1f86a8, pc: tile, hall: [0.08, 0.3], frame: FRAME.white, teto: 0xf1ede2, vigaCor: 0xe9e4da, piso: 0xd9d2c2 })
    };
};

/* ---------- casarões ---------- */
const casarao11 = () => ({
    wall: 0xead9a8, slab: 0xf3ecd8, accent: 0xf3ecd8, frame: FRAME.wood, platibanda: 0, G: 3.9,
    front: () => vezes(5, () => win(4, { ww: 1.2, sill: 0.8, hh: 1.8, panes: 2, opt: CORT, shutters: 0x7c5b3c, ledge: 0xf3ecd8 })),
    side: (L) => vezes(Math.round(L / 4), () => win(4, { ww: 1.2, sill: 0.8, hh: 1.8, panes: 2, opt: CORT, shutters: 0x7c5b3c })),
    pele(K) { for (const f of K.faces) f.box(-0.1, f.L + 0.1, K.G - 0.2, K.G + 0.06, 0, 0.14, 0xf3ecd8); },
    coroa(K) { telhado(K.F, 0, K.w, -K.d, 0, K.b.h, 3.4, 0.8, 0x8a4f35); },
    terreo(K) {
        // varanda térrea de colunas com telhado próprio
        const { F, w, ctx, st, G } = K;
        for (const k of [1, 2, 3]) K.saia(k, 0, K.faces[k].L);
        F.wall(0, w, -0.3, G, 0, st.wall, ctx.code, 0.4);
        for (let k = 0; k < 5; k++) { const c = (w * (k + 0.5)) / 5; if (k === 2) F.wall(c - 0.7, c + 0.7, 0.05, 2.6, 0.02, 0x5a3a24, wood); else arched(F, c, 1.3, 0.7, 2.7, 0, ctx.rnd, FRAME.wood, 0xf3ecd8); }
        F.box(0.2, w - 0.2, 0, 0.3, 0, 3, 0xc9b48c, granite);
        for (let k = 0; k <= 6; k++) pillar(F, 0.6 + ((w - 1.2) * k) / 6, 2.7, 0.16, 0.3, 3.0, 0xf3ecd8, paint, 10);
        F.box(0.1, w - 0.1, 3.0, 3.25, 0, 3, 0xf3ecd8);
        telhado(F, 0.1, w - 0.1, -0.6, 3, 3.25, 1, 0.35, 0x8a4f35);
        return { u: w / 2, half: 0.6, deep: 0 };
    }
});

/* ---------- fachadas dos anúncios de condomínio (src 'numero'): cor, ritmo e volumes da foto ---------- */
/** Fachada lisa de pastilha ou pintura, com os módulos `mods` da esquerda para a direita. */
const liso = (base, ...mods) => () => ({ code: tile, slab: 0xe9e9e4, accent: base.wall, frame: FRAME.white, side: lado(), ...base, front: () => mods.flat() });
/** Janela corrida; com `c`, o peitoril é um painel dessa cor. */
const corr = (w, c, o = {}) => win(w, { gap: 0.12, sill: 0.95, hh: 1.4, panes: Math.max(2, Math.round(w / 0.9)), opt: CORT, ...(c === undefined ? {} : { spandrel: c }), ...o });
/** Pilastra ou painel cego colorido, saliente `d` metros. */
const pil = (w, c, d = 0.1, code = tile) => wall(w, { wall: c, code, d });
const BRANCO = 0xf2f2ee;
const CREME = 0xeee4cb;

const miami = liso({ wall: BRANCO }, corr(3, 0xf2f2ee), corr(3, 0xf2f2ee), pil(1.3, 0x1f4f4a), corr(3, 0xf2f2ee));
const torreAlta = liso({ wall: BRANCO }, pil(1.5, 0x26365c, 0.06, block), corr(6, 0x4f97cf));
const saintPeter = () => ({
    ...liso({ wall: 0xf1f0ea, code: paint }, bath(), wall(2), bath(), wall(4))(),
    // relevos em S na empena: caixas que alternam de lado a cada pavimento
    pele(K) { const a = K.w * 0.6; cada(K, (v, k) => K.F.box(a + (k % 2) * 0.9, a + 1.5 + (k % 2) * 0.9, v, v + K.H, 0, 0.16, k % 2 ? 0x7a2f38 : 0xc08a3e)); }
});
const riviera = liso({ wall: CREME }, corr(3.4, 0x3f7a5a), pil(1.5, 0x7a2a22, 0.04, block), corr(3.4, 0x6a9a72));
const nice = liso({ wall: BRANCO }, corr(3.4), corr(3.4), pil(1.4, 0x4a4c4e, 0.05, block), corr(3.4));
const capri = liso({ wall: BRANCO }, ...vezes(3, () => [win(2.4, { ww: 1.8, panes: 2, opt: PERS }), pil(1, 0x2f5f7d, 0.05)]), win(2.4, { ww: 1.8, panes: 2, opt: PERS }));
const guanabara = () => ({
    ...liso({ wall: CREME, code: paint }, varanda(6, (W) => [[0, -4], [-1.2, -4], ...bend(1.4, -1, 2.6, true, 6), [W, 1.6], [W, 0]], { rail: 'wall', railTint: CREME, edge: CREME, closed: 0.4 }), ...vezes(3, () => corr(3.2, 0x9fc3d6)))()
});
const veraCruz = () => ({
    ...liso({ wall: BRANCO }, pil(0.7, 0x2c5a48), win(3.2, { ww: 2.2, ring: 0x2c5a48 }), win(3.2, { ww: 2.2, ring: 0x2c5a48 }), pil(0.7, 0x2c5a48))(),
    coroa(K) { testeira(K, 0x2c5a48, 0.6, 0.1); casaMaq(K, BRANCO); }
});
const sacadaPreta = (w) => balc(w, { rail: 'glass', railTint: 0x3a4246, edge: 0x1d1f21, depth: 1.3, frame: FRAME.black, closed: 0.3 });
const paraci = liso({ wall: BRANCO, code: paint, frame: FRAME.black, penthouse: true }, sacadaPreta(4), wall(0.8), sacadaPreta(4));
const nobrega = liso({ wall: BRANCO }, wall(0.5), win(3, { ww: 2.1, wall: 0x3f6fa8, ring: 0xf4f4f0 }), win(3, { ww: 2.1, wall: 0x3f6fa8, ring: 0xf4f4f0 }), wall(0.5));
const siena = liso({ wall: CREME, code: paint, frame: FRAME.bronze }, balc(5, { rail: 'wall', railTint: 0x4f3226, railCode: wood, edge: CREME, depth: 1.4, closed: 0.25 }), win(2.4, { ww: 1.5, panes: 2 }));
const juanLesPins = liso({ wall: 0xd8c7ab, frame: FRAME.blue }, pil(1.1, 0x5a4034, 0.3), win(7, { gap: 0, sill: 0.7, hh: 2, panes: 7, spandrel: 0x1d2f52, frame: FRAME.blue, opt: PANE.dark | CORT }), pil(1.1, 0x5a4034, 0.3));
const costaEsmeralda = () => ({
    ...liso({ wall: 0xeadfca, code: paint, frame: FRAME.green }, balc(4.4, { rail: 'glass', railTint: 0x4f8f7a, edge: 0xe4e6dd, closed: 0.7, depth: 1.4 }), pil(1.3, 0x8d9a92, 1.5, granite), balc(4.4, { rail: 'glass', railTint: 0x4f8f7a, edge: 0xe4e6dd, closed: 0.7, depth: 1.4 }))(),
    closedFrame: FRAME.green, side: lado({ ac: 0.9 })
});
const rioNegro = () => ({ ...liso({ wall: 0xd9cbb0, code: paint, frame: FRAME.bronze }, ...vezes(6, () => win(3.1, { gap: 0.1, sill: 0.6, hh: 1.9, panes: 3, opt: BAND })))(), grid: 0xd9cbb0 });
const cordilheiras = liso({ wall: 0xd8c8a8, code: paint, frame: FRAME.blue }, balc(9, { rail: 'wall', railTint: 0x6b4a38, railCode: tile, edge: 0x6b4a38, closed: 0.6, depth: 1.3 }));
const brumar = liso({ wall: 0xdccdaa, code: paint }, corr(4.6, 0xc99a4a), wall(0.7), corr(4.6, 0xc99a4a));
const monteBranco = liso({ wall: 0xa9805c, accent: 0x5b4438 }, win(3, { ww: 2.1, panes: 3 }), pil(1.6, 0x4a352b, 0.12), win(3, { ww: 2.1, panes: 3 }));
const laguna = liso({ wall: BRANCO }, corr(4, 0x3a3d42), wall(0.6), corr(4, 0x3a3d42));
const estoril = liso({ wall: BRANCO, code: paint }, corr(3.6, 0x2f6fa8), wall(0.8), corr(3.6, 0x2f6fa8));
const brickmann = liso({ wall: 0xe6c9c2 }, corr(5, 0x8f4a52), wall(2.4));
const jandaia = liso({ wall: 0x7d4a35, frame: FRAME.blue }, corr(3.4, undefined, { frame: FRAME.blue, opt: BAND }), wall(0.8), corr(3.4, undefined, { frame: FRAME.blue, opt: BAND }));
const piratininga = liso({ wall: 0xaeb3b5, frame: FRAME.alu }, balc(5, { rail: 'iron', railTint: 0x5a5f62, edge: 0xc6cacb, closed: 0.6 }), corr(3, 0xaeb3b5, { frame: FRAME.alu }));
const antares = liso({ wall: BRANCO }, ...vezes(3, () => [corr(2.8, 0x1f4a3c), wall(0.5)]));
const veneza = () => ({
    ...liso({ wall: 0xf4f3ee }, corr(3), corr(3), corr(3))(),
    pele(K) { for (let k = 0; k <= 3; k++) K.F.box((K.w - 0.24) * k / 3, (K.w - 0.24) * k / 3 + 0.24, K.G, K.top, 0, 0.16, 0x2f5fa0, tile, { bottom: false }); }
});
const portoVelho = () => ({
    ...liso({ wall: 0xe9eaea }, corr(3.2), wall(0.6), corr(3.2))(),
    // sacadinhas cúbicas em xadrez
    pele(K) { cada(K, (v, k) => { const a = k % 2 ? 0.5 : K.w - 3.3; K.F.box(a, a + 2.8, v - 0.1, v + 0.9, 0, 0.75, k % 2 ? 0xb9bec0 : 0xf6f6f3); }); }
});
const palma = liso({ wall: 0xb79a7c, code: paint }, win(3, { ww: 2, panes: 2 }), balc(4, { rail: 'wall', railTint: 0xe9dcc4, edge: 0xe9dcc4, closed: 0.3 }), win(3, { ww: 2, panes: 2 }));
const mandarim = liso({ wall: 0xf1f1ee, frame: FRAME.black }, balc(5, { rail: 'glass', railTint: 0x2f383d, edge: 0xf1f1ee, closed: 0.7, depth: 1.4, frame: FRAME.black }), win(2.6, { ww: 1.6, panes: 2, opt: PERS }), win(2.6, { ww: 1.6, panes: 2, opt: PERS }));
const bruxelas = () => ({
    ...liso({ wall: BRANCO }, win(3, { ww: 2.2, panes: 3, opt: PERS }), win(3, { ww: 2.2, panes: 3, opt: PERS }), pil(1.6, 0x6f93a8, 0.05), win(3, { ww: 2.2, panes: 3, opt: PERS }))(),
    coroa(K) { testeira(K, 0x6f93a8, 2, 0.12); casaMaq(K, 0x6f93a8); }
});
const raquelDenise = liso({ wall: BRANCO, code: paint }, balc(4.2, { rail: 'wall', railTint: 0x4a3024, railCode: wood, edge: BRANCO, closed: 0.35 }), win(2.4, { ww: 1.5, panes: 2 }), balc(4.2, { rail: 'wall', railTint: 0x4a3024, railCode: wood, edge: BRANCO, closed: 0.35 }));
const sereia = () => ({
    ...liso({ wall: 0xd9a441, slab: 0xf2f1ec, frame: FRAME.alu }, pil(1.4, 0x6b3a35, 0.1), balc(7, { rail: 'glass', railTint: 0x5f9a83, edge: 0xf2f1ec, closed: 0.35, depth: 1.6 }), pil(1.4, 0x6b3a35, 0.1), win(3, { ww: 1.9, panes: 3 }))(),
    west: lado(), east: (L) => [wall(L)],
    coroa(K) { testeira(K, 0xf2f1ec, 1.3, 0.2); caixa(K, 1.5, K.w - 1.5, -K.d * 0.8, -2.4, K.roof, 3, 0x6b3a35, tile); },
    terreo: (K) => aberto(K, { deep: 5, forma: 'q', pilar: 0xd9a441, r: 0.35, parede: 0x6b3a35, vigaCor: 0xf2f1ec })
});
/* Gonzaga e Boqueirão */
const sacadinha = (o = {}) => balc(2.4, { rail: 'iron', railTint: 0xdfe2e2, edge: BRANCO, depth: 0.9, closed: 0.15, ...o });
const paulistania = liso({ wall: BRANCO }, sacadinha(), pil(0.4, 0xdcdcd6, 0.2), win(2.8, { ww: 2, panes: 3 }), pil(0.4, 0xdcdcd6, 0.2), win(2.8, { ww: 2, panes: 3 }), pil(0.4, 0xdcdcd6, 0.2), sacadinha());
const morena = liso({ wall: 0xdccbaa }, wall(3), win(2.8, { ww: 2, panes: 3 }), win(2.8, { ww: 2, panes: 3 }));
const belmar = liso({ wall: 0xf4f4f1, code: paint }, ...vezes(3, () => win(2.8, { ww: 1.9, panes: 3 })));
const indaia = liso({ wall: 0xeceeed, code: paint }, corr(3, 0xa9afb1), corr(3, 0xe8d98e), corr(3, 0xa9afb1));
const chile = () => ({
    ...liso({ wall: 0xf3f4f3, code: paint }, corr(4, 0x5f86b5, { wall: 0x5f86b5 }), corr(4, 0x5f86b5, { wall: 0x5f86b5 }))(),
    pele(K) { cada(K, (v) => K.F.box(0, K.w, v + 2.36, v + 2.9, 0, 0.08, 0xf3f4f3)); },
    terreo: (K) => aberto(K, { deep: 5, forma: 'r', pilar: 0xe9e9e4, parede: 0x5f86b5, vigaCor: 0xf3f4f3 })
});
const praiaPalace = liso({ wall: BRANCO }, win(2.6, { ww: 1.7, panes: 2 }), pil(1, 0x9b5f58, 0.25), win(4.6, { gap: 0, sill: 0.4, hh: 2.2, panes: 5, spandrel: BRANCO, opt: BAND }), pil(1, 0x9b5f58, 0.25), win(2.6, { ww: 1.7, panes: 2 }));
const igarata = liso({ wall: 0xb9b0bd, frame: FRAME.green }, balc(8, { rail: 'wall', railTint: 0xb9b0bd, edge: 0xb9b0bd, closed: 0.8, depth: 1.2 }));
/* Boqueirão a Embaré */
const nuncio = liso({ wall: 0xd6d9da }, corr(4, 0x8fa3b0), corr(4, 0x8fa3b0));
const graussas17 = () => ({ ...graussas(), front: () => [pil(1.5, 0xc8752f, 0.1), { t: 'bay', w: 8.6, depth: 0.8, ph: 0.8, frame: FRAME.alu }, wall(1.6)] });
const lucy = () => ({ ...liso({ wall: 0xcfae76 }, ...vezes(3, () => corr(3, 0xf0eee6)))(), grid: 0xcfae76 });
const atlante = liso({ wall: 0xb9bdbd }, ...vezes(3, () => [corr(2.8, 0x4f8589), pil(0.4, 0xe6e7e4, 0.18)]));
const guarau = liso({ wall: 0xf3f3f0, code: paint }, win(3, { ww: 2, panes: 3 }), pil(0.6, 0xb4282d, 0.1), balc(3.2, { rail: 'wall', railTint: 0xf3f3f0, edge: 0xf3f3f0, closed: 0.4 }), pil(0.6, 0xb4282d, 0.1), win(3, { ww: 2, panes: 3 }));
const moradaSol = liso({ wall: CREME }, balc(4, { rail: 'wall', railTint: 0xd8c8a4, railCode: block, edge: CREME, closed: 0.15 }), win(2.6, { ww: 1.7, panes: 2 }));
const tuttoBelo = liso({ wall: 0xf3f4f5, code: paint }, varanda(3, curva(0.7, 1.1), { rail: 'iron', railTint: 0x3a3f42, edge: 0xf3f4f5, closed: 0 }), win(2.6, { ww: 1.5, panes: 2, ring: 0xdfe3e6, opt: PERS }), win(2.6, { ww: 1.5, panes: 2, ring: 0xdfe3e6, opt: PERS }), win(2.6, { ww: 1.5, panes: 2, ring: 0xdfe3e6, opt: PERS }));
const saoGabriel = liso({ wall: 0x8a9468 }, corpo(5, (W) => [[0, -3], [-0.4, -3], [-0.4, 0.5], [W, 0.5], [W, 0]], { sill: 0.8, hh: 1.7, pane: 0.9, parapet: 0xf1f1ec }), win(3, { ww: 2, panes: 3 }), win(3, { ww: 2, panes: 3 }));
const iris = () => ({
    ...liso({ wall: 0xeadfc8, accent: 0xc0673f }, win(4.6, { gap: 0.3, sill: 0.7, hh: 1.75, panes: 4, opt: BAND }), pil(1.2, 0xc0673f, 0.2), win(4, { ww: 2.2, panes: 3 }))(),
    pele(K) { const { F, faces, w, d } = K; cada(K, (v) => { for (const y of [0.42, 2.5]) { F.box(-0.14, w * 0.46, v + y, v + y + 0.2, 0, 0.14, 0xc0673f); faces[3].box(d - 3.4, d + 0.14, v + y, v + y + 0.2, 0, 0.14, 0xc0673f); } }); },
    coroa(K) { testeira(K, 0xc0673f, 0.7, 0.12); casaMaq(K, 0xeadfc8); }
});
const marMediterraneo = () => ({
    ...liso({ wall: 0xf1efe9, code: paint, slab: 0x7a5548 }, win(2.4, { ww: 1.5, panes: 2 }), balc(3.6, { rail: 'wall', railTint: 0xf1efe9, edge: 0x7a5548, closed: 0.5 }), win(2.4, { ww: 1.5, panes: 2 }))(),
    band: 0x7a5548
});
/* Aparecida */
const lesteAmerica = () => ({ ...liso({ wall: 0xa5503c }, balc(6, { rail: 'wall', railTint: 0xa5503c, railCode: tile, edge: 0xd9ccb0, closed: 0.3 }))(), band: 0xd9ccb0 });
const granPiazza = liso({ wall: 0x8b8c76 }, corr(3.2, 0x9c5a62), wall(0.6), corr(3.2, 0x9c5a62));
const grandeSP = liso({ wall: BRANCO }, ...vezes(3, () => win(3, { ww: 2.1, panes: 3, ring: 0x2f7db5 })));
const villaFiori = liso({ wall: BRANCO, frame: FRAME.black }, balc(5, { rail: 'wall', railTint: BRANCO, edge: BRANCO, closed: 0.4, depth: 1.3 }), win(4.4, { gap: 0, sill: 0.06, hh: 2.7, panes: 5, frame: FRAME.black, opt: PANE.dark | PANE.low }));
const jardimAtlantico = liso({ wall: BRANCO, frame: FRAME.blue }, corr(4, 0x26365c), win(2, { ww: 1, hh: 0.9, sill: 1.3, panes: 2, frame: FRAME.blue }), corr(4, 0x26365c));
const ilhasSul = () => ({
    ...liso({ wall: BRANCO, code: paint }, ...vezes(4, () => win(2.8, { ww: 1.9, panes: 2 })))(),
    pele(K) { cada(K, (v, k) => { for (let c = 0; c < 4; c++) if ((c + k) % 2) K.F.box((K.w * c) / 4 + 0.1, (K.w * (c + 1)) / 4 - 0.1, v + 0.02, v + 0.85, 0, 0.06, 0xa9cba5); }); }
});
const maisonRoyalle = liso({ wall: 0xf3f3f0, code: paint, frame: FRAME.black }, varanda(12, arredonda(1.5, 1.2), { rail: 'wall', railTint: 0xf3f3f0, edge: 0xf3f3f0, closed: 0.7, closedFrame: FRAME.black }));
const saintHonore = liso({ wall: 0x9fb0bb, code: paint, slab: 0xf1f3f4 }, balc(4, { rail: 'glass', railTint: 0xb5d0d4, edge: 0xf1f3f4, closed: 0.4 }), win(2.8, { ww: 1.8, panes: 2 }), balc(4, { rail: 'glass', railTint: 0xb5d0d4, edge: 0xf1f3f4, closed: 0.4 }));
const costaBlanca = liso({ wall: 0xf3f2ed, code: paint }, balc(4, { rail: 'wall', railTint: 0xc99a4f, edge: 0xf3f2ed, closed: 0.3 }), win(2.6, { ww: 1.7, panes: 2 }), balc(4, { rail: 'wall', railTint: 0xc99a4f, edge: 0xf3f2ed, closed: 0.3 }));
const cristalPark = () => ({
    ...liso({ wall: 0xf2f3f3, code: paint, frame: FRAME.black }, corpo(9, (W) => [[0, 0], ...wave(0, W, (t) => 2.4 * Math.sin(t * Math.PI), 12)], { sill: 0.5, hh: 2.2, pane: 0.9, parapet: 0x1c2023, opt: CORT | PANE.dark }))()
});
/* Ponta da Praia */
const roma = liso({ wall: BRANCO }, ...vezes(3, () => win(3, { ww: 1.9, panes: 3, ring: 0x2f62a8 })));
const viena = liso({ wall: 0xe2c9b8, code: paint, slab: 0xf4f1ec }, balc(4, { rail: 'wall', railTint: 0xf4f1ec, edge: 0xf4f1ec, closed: 0.35 }), win(2.8, { ww: 1.8, panes: 2 }));
const danubio = liso({ wall: 0x93a496 }, corr(3.4), corr(3.4), corr(3.4));
const madrid = liso({ wall: 0x55595c }, win(2.8, { ww: 1.8, panes: 2 }), corr(4.6, 0xf1f1ee, { wall: 0xf1f1ee }), win(2.8, { ww: 1.8, panes: 2 }));
const prudente = liso({ wall: BRANCO, code: paint }, balc(4.2, { rail: 'wall', railTint: 0xa8323a, edge: BRANCO, closed: 0.3 }), win(2.6, { ww: 1.7, panes: 2 }), balc(4.2, { rail: 'wall', railTint: 0xa8323a, edge: BRANCO, closed: 0.3 }));
const barraLinda = liso({ wall: 0xe3d4b4 }, wall(1.4), corr(4, 0x1f7a72), corr(4, 0x1f7a72), wall(1.4));
const barramar = liso({ wall: 0xf2f4f1, code: paint }, balc(4, { rail: 'wall', railTint: 0xb5d1b2, edge: 0xf2f4f1, closed: 0.35 }), win(2.6, { ww: 1.7, panes: 2 }));
const bg174 = liso({ wall: 0x8b7a70 }, balc(3.6, { rail: 'wall', railTint: 0xc69a4c, edge: 0x8b7a70, closed: 0.3 }), corr(4), balc(3.6, { rail: 'wall', railTint: 0xc69a4c, edge: 0x8b7a70, closed: 0.3 }));
const pontalBarra = liso({ wall: BRANCO, frame: FRAME.black }, varanda(3.6, curva(0.5, 1.3), { rail: 'glass', railTint: 0xa9c3c6, edge: BRANCO, closed: 0.1 }), win(3, { gap: 0, sill: 0.05, hh: 2.7, panes: 3, frame: FRAME.black, opt: PANE.dark | PANE.low }), varanda(3.6, curva(0.5, 1.3), { rail: 'glass', railTint: 0xa9c3c6, edge: BRANCO, closed: 0.1 }));
const vistaMarina = liso({ wall: 0xe6dcc6, code: paint, slab: 0xf4f3ee, frame: FRAME.alu, penthouse: true }, balc(12, { rail: 'glass', railTint: 0xb5d3d0, edge: 0xf4f3ee, closed: 0.3, depth: 1.8 }));

export const RETRATOS = [
    { i: 582, fl: 17, h: 52.7, numero: 154, st: marajoara },
    { i: 615, fl: 22, h: 60, numero: 151, st: oceanic },
    { i: 644, fl: 19, h: 58.9, numero: 143, st: universo },
    { i: 758, fl: 15, h: 45, st: portoFino },
    {
        i: 938, fl: 38, h: 129, numero: 94, partes: [
            { dx: 4.5, w: 19, d: 30, fl: 34, h: 129, st: unlimited, chao: unlimitedBase },
            { dx: -9.5, df: 2, w: 9, d: 27, fl: 20, h: 78, st: unlimitedOeste, chao: unlimitedBase },
            { df: 30, w: 24, d: 28, fl: 27, h: 104, st: unlimitedOeste, chao: unlimitedBase }
        ]
    },
    { i: 994, fl: 12, h: 36, nome: 'Edifício Arlanza', numero: 87, st: arlanza, src: 'ordem' },
    { i: 1017, fl: 13, h: 39, nome: 'Costa Brava e Escorial', numero: 84, st: escorial, src: 'ordem' },
    // sequência da panorâmica de 2018 entre o Escorial e o canal 2: cores certas, lote pela ordem
    { i: 1004, style: 'painel', tint: 0xefe6cf, accent: 0xb5703c, src: 'ordem' },
    { i: 1031, fl: 7, h: 22, style: 'corrida', tint: 0x8a2a3a, src: 'ordem' },
    { i: 1038, style: 'painel', tint: 0xd3c07a, accent: 0xb06f35, nome: 'Edifício Monte Carlo', numero: 80, src: 'ordem' },
    { i: 1064, fl: 14, h: 42, nome: 'Edifício Monte Branco', numero: 78, st: monteBranco, src: 'numero' },
    { i: 1075, style: 'chanfrado', tint: 0xefe8d4, accent: 0x4f74b5, src: 'ordem' },
    { i: 1121, fl: 17, h: 51, nome: 'Edifício Laguna', numero: 76, st: laguna, src: 'numero' },
    { i: 1151, fl: 16, h: 48, nome: 'Edifício Brickmann', numero: 72, st: brickmann, src: 'ordem' },
    { i: 1168, fl: 9, h: 27, nome: 'Edifício Jandaia', numero: 70, st: jandaia, src: 'numero' },
    { i: 1190, fl: 9, h: 27, nome: 'Edifício Piratininga', numero: 68, st: piratininga, src: 'numero' },
    { i: 1207, style: 'painel', tint: 0xe9dfc9, accent: 0xc0643f, nome: 'Edifício Porto Feliz', numero: 64, src: 'ordem' },
    { i: 1255, fl: 17, h: 51, nome: 'Edifício Antares', numero: 61, st: antares, src: 'numero' },
    { i: 1268, fl: 9, h: 27, style: 'peitoril', tint: 0xf3f2ee, accent: 0xa8323a, src: 'ordem' },
    { i: 1288, style: 'peitoril', tint: 0xefe6d2, accent: 0x7d5a45, src: 'ordem' },
    { i: 1323, nome: 'Edifício Veneza', numero: 52, st: veneza, loja: { corpo: 0xc0282d, marquise: 0xe8b423 }, src: 'numero' },
    // lotes sem pegada no mapa, com nome e número conhecidos; posição pela ordem dos números
    // Preserva os 8 m de frente e o passeio da Rua Quintino Bocaiúva (eixo em s=1973,9).
    { lote: [1959, 1967], recuo: 5, fundo: 26, fl: 17, h: 51, nome: 'Porto Velho Porto Novo', numero: 45, st: portoVelho, src: 'ordem' },
    { lote: [2002, 2016], recuo: 5, fundo: 24, fl: 11, h: 33, est: true, nome: 'Palma de Mallorca', numero: 41, st: palma, loja: {}, src: 'ordem' },
    { lote: [2024, 2042], recuo: 6, fundo: 26, fl: 24, h: 74, est: true, nome: 'Marajá Mandarim', numero: 40, st: mandarim, loja: {}, src: 'ordem' },
    { lote: [2049, 2063], recuo: 5, fundo: 24, fl: 16, h: 48, nome: 'Edifício Bruxelas', numero: 39, st: bruxelas, src: 'ordem' },
    { lote: [2069, 2089], recuo: 5, fundo: 28, fl: 26, h: 80, nome: 'PW36', numero: 36, style: 'contemporaneo', src: 'texto' },
    { i: 1492, nome: 'Edifício Raquel e Denise', numero: 33, st: raquelDenise, src: 'numero' },
    { lote: [2137, 2166], recuo: 8, fundo: 26, tira: [1513, 1524, 1530], fl: 30, h: 95, nome: 'Prime Plaza', numero: 29, st: primePlaza, src: 'ordem' },
    { lote: [2174, 2185], recuo: 4, fundo: 24, fl: 11, h: 33, nome: 'Edifício Pérola', numero: 25, st: perola, src: 'ordem' },
    { lote: [2187, 2199], recuo: 4, fundo: 22, fl: 10, h: 31, nome: 'Edifício Esplendor', numero: 23, st: esplendor, src: 'ordem' },
    { lote: [2201, 2219], recuo: 4, fundo: 26, tira: [1570], fl: 10, h: 31, nome: 'Edifício Sereia', numero: 18, st: sereia, src: 'ordem' },
    { lote: [2221, 2247], recuo: 9, fundo: 28, fl: 11, h: 35, nome: 'Edifício Veleiro', numero: 16, st: veleiro, src: 'ordem' },
    { lote: [2261, 2279], recuo: 11, fundo: 16, tira: [1602], fl: 2, h: 7.6, numero: 11, st: casarao11, src: 'ordem' },
    {
        i: 1621, tira: [1631, 1632], fl: 4, h: 15.4, nome: 'Hotel Avenida Palace', numero: 10, loja: { toldo: 0xe8b423, corpo: 0xefc9b4, alto: 4.1 },
        partes: [{ fl: 3, h: 11.6, st: palace }, { y0: 11.6, fl: 2, h: 3.8, st: palaceTopo }]
    },
    { i: 1634, fl: 13, h: 39.5, numero: 7, st: numero7, loja: { corpo: 0xc98a7c, marquise: 0xb56f63, lojas: ['Hora Imóveis'] } },
    { i: 1642, fl: 13, h: 39.5, nome: 'Edifício Bandeirantes', numero: 5, st: bandeirantes },
    {
        i: 1649, tira: [1648], fl: 6, h: 18.6, nome: 'Atlântico Hotel', numero: 1, loja: { corpo: 0xf1efe6, toldo: 0x3f6f9a, alto: 4.1 },
        partes: [{ fl: 4, h: 14.6, st: atlantico }, { y0: 14.6, fl: 2, h: 4, st: atlanticoTopo }]
    },
    { i: 1670, fl: 13, h: 50, numero: 555, st: parqueHotel, frente: { marquise: 0x1d2024, letra: '#c9a75a', letreiro: 'HOTEL', semMuro: true } },
    { i: 1686, fl: 4, h: 14, st: shoppingParque },
    ...[[1675, 96], [1695, 94], [1707, 92]].map(([i, numero]) => ({ i, fl: 11, h: 31, numero, style: 'parque', frente: { muro: 0xf4f4f1, grade: 0xf4f4f1, pilares: true, marquise: 0xf4f3ef } })),
    ...[1718, 1725].map((i) => ({ i, fl: 16, h: 47, numero: 75, style: 'verdeAgua', accent: 0x9cc4c4, loja: { marquise: 0x8cc7c4, corpo: 0xcfccc2 } })),
    { i: 1747, fl: 10, h: 31, nome: 'Edifício Ronchamp', numero: 74, style: 'brutal' },
    { i: 2138, fl: 14, h: 43, nome: 'Edifício Astro', numero: 10, st: astro, frente: { marquise: 0x5c6650, curva: true } },
    { lote: [3287, 3330], recuo: 13.5, fundo: 17, tira: [2147, 2154, 2158], fl: 14, h: 45, nome: 'Edifício Parque Verde Mar', numero: 6, st: verdeMar, frente: { muro: 0xc9b04a, grade: 0x1d1e20, marquise: 0xb04a50, espelho: true } },
    { i: 2172, nome: 'Edifício Brasília', numero: 4, st: brasilia },
    { lote: [3635, 3648], recuo: 4.5, fundo: 26, fl: 17, h: 51, nome: 'Edifício Graussás', numero: 17, st: graussas17, src: 'ordem' },
    { lote: [3654.5, 3668.5], recuo: 9, fundo: 28, tira: [2472, 2480], fl: 14, h: 45, nome: 'Villa d’Este', numero: 18, st: villaDeste, frente: { grade: 0x4a2f2a, marquise: 0x3d2a28, letra: '#c9c6bd' } },
    { lote: [3679, 3711], recuo: 9.5, fundo: 29, tira: [2490, 2499, 2501, 2507, 2516], fl: 17, h: 54, torto: [1.3, Math.PI], nome: 'Edifício Excelsior', numero: 22, st: excelsior, frente: { grade: 0x33312e, marquise: 0xeef0f2 } },
    { lote: [3742, 3758], recuo: 12, fundo: 20, tira: [2537], fl: 14, h: 43, torto: [0.8, 0.4], nome: 'Edifício Santo Antônio', numero: 24, st: santoAntonio },
    { i: 2559, fl: 15, h: 51, numero: 29, st: veraLucia, loja: { rua: true, alto: 7, corpo: 0xa9a6a0, pilar: 0x6e4a3c, viga: 'ED VERA LUCIA 29' } },
    {
        i: 2581, fl: 15, h: 45, numero: 33, frente: { grade: 0xc4c8ca, muro: 0xb9b6ae, marquise: 0xebe7da },
        partes: [{ dx: 3.1, w: 22.8, fl: 15, h: 45, st: embare }, { dx: -11.4, w: 6.2, fl: 11, h: 33.2, st: embareOeste }]
    },
    { i: 2919, fl: 14, h: 42, numero: 51, st: xadrez, src: 'ordem' },
    { i: 2954, fl: 10, h: 33, numero: 55, st: condeDoMar },
    { i: 2974, fl: 14, h: 43, numero: 56, st: gaivota },
    { i: 2997, fl: 17, h: 51, numero: 57, st: jardimAmerica, frente: { grade: 0x26292a } },
    { i: 3022, fl: 9, h: 30, nome: 'Edifício Áureo', numero: 59, st: aureo },
    { lote: [4254, 4265], recuo: 11, fundo: 26, tira: [3045, 3049], fl: 12, h: 36, nome: 'Edifício Íris', numero: 60, st: iris, frente: { muro: 0x3a3634 } },
    { lote: [4268, 4278], recuo: 12, fundo: 24, tira: [3069], fl: 8, h: 26, nome: 'Edifício Salinas', numero: 61, st: salinas, frente: { muro: 0x8a7f70 } },
    { lote: [4280, 4289], recuo: 12, fundo: 26, tira: [3095, 3110, 3101], fl: 12, h: 37, nome: 'Mar Mediterrâneo', numero: 62, st: marMediterraneo, src: 'numero' },
    { lote: [4294, 4309], recuo: 12, fundo: 26, tira: [3134, 3114, 3115], fl: 13, h: 42, nome: 'Edifício Ópera', numero: 63, st: tijolo },
    { lote: [4313, 4327], recuo: 7, fundo: 30, tira: [3151, 3142], fl: 12, h: 37, nome: 'Mirage Ocean Front', numero: 64, style: 'contemporaneo', src: 'texto' },
    { lote: [4330, 4342], recuo: 8, fundo: 30, tira: [3167, 3158], fl: 9, h: 31, nome: 'Maembi', numero: 65, st: maembi, frente: { muro: 0xd9cfae, grade: 0xeef0f0, guarita: 0xeef0ee, porta: 0x1f2224 } },
    { lote: [4344.5, 4381], recuo: 4, fundo: 31, tira: [3179, 3201], fl: 11, h: 36, nome: 'Edifício Paineiras', numero: 66, st: paineiras },
    { i: 3226, fl: 2, h: 7.4, st: vistaAoMar, loja: { corpo: 0xeceae4, toldo: 0xe9ebe6, alto: 3.9 } },
    { i: 3248, fl: 2, h: 6.2, st: casaCreme },
    { i: 3259, fl: 14, h: 45, numero: 70, st: marli, loja: { corpo: 0xd9d4ca, marquise: 0x3a2f2a, alto: 3.4 } },
    { i: 3278, fl: 13, h: 40, numero: 73, st: america, frente: { grade: 0x26292a } },
    { i: 4178, fl: 13, h: 38, st: fitas5711, src: 'ordem' },
    { i: 4211, fl: 14, h: 40, st: branco5752, src: 'ordem' },
    { i: 4246, fl: 13, h: 38, st: bege5788, src: 'ordem' },
    { i: 4275, fl: 14, h: 41, nome: 'Edifício Estuário', st: estuario, loja: { toldo: 0x2f4f7f, corpo: 0xe9e7de, rua: true, lojas: ['Restaurante Estuário'] } },
    { i: 4299, fl: 16, h: 46, nome: 'Edifício Prelúdio', numero: 167, st: preludio, frente: { muro: 0xe9e8e2, grade: 0xe8eae8, guarita: 0xf4f4f0 } },
    { i: 4340, fl: 16, h: 48, nome: 'Edifício Paysage', numero: 178, st: paysage, frente: { muro: 0xe3dcc0, grade: 0xeeeee8 } },
    { i: 4347, tira: [4344], fl: 14, h: 44, nome: 'Edifício Enseada', numero: 180, st: enseada, frente: { muro: 0xe3dfd2, marquise: 0x8fa7ad, xadrez: true, baixo: true } },
    // foto do anúncio do condomínio, com nome e número na avenida
    { i: 441, fl: 13, h: 39, nome: 'Edifício Miami', numero: 180, st: miami, src: 'numero' },
    { i: 448, fl: 10, h: 30, nome: 'Torre Alta', numero: 177, st: torreAlta, src: 'ordem' },
    { i: 461, nome: 'Edifício Saint Peter', numero: 176, st: saintPeter, src: 'numero' },
    { i: 531, nome: 'Edifício Riviera', numero: 165, st: riviera, src: 'ordem' },
    { i: 537, fl: 11, h: 33, nome: 'Edifício Nice', numero: 163, st: nice, loja: {}, src: 'numero' },
    { i: 544, nome: 'Edifício Capri', numero: 161, st: capri, src: 'numero' },
    { lote: [783, 803], recuo: 5, fundo: 24, tira: [558], fl: 19, h: 57, est: true, nome: 'Edifício Guanabara', numero: 156, st: guanabara, src: 'ordem' },
    { i: 697, fl: 14, h: 42, nome: 'Edifício Vera Cruz', numero: 136, st: veraCruz, src: 'numero' },
    { i: 772, fl: 9, h: 27, nome: 'Residencial Paraci', numero: 118, st: paraci, src: 'numero' },
    { i: 787, fl: 10, h: 30, nome: 'Edifício Nóbrega', numero: 117, st: nobrega, src: 'numero' },
    { i: 802, nome: 'Edifício Siena', numero: 114, st: siena, src: 'ordem' },
    { i: 848, fl: 14, h: 42, nome: 'Juan Les Pins', numero: 112, st: juanLesPins, src: 'ordem' },
    { i: 855, fl: 15, h: 45, nome: 'Costa Esmeralda', numero: 108, st: costaEsmeralda, src: 'numero' },
    { i: 871, nome: 'Edifício Rio Negro', numero: 106, st: rioNegro, src: 'numero' },
    { i: 893, nome: 'Edifício Cordilheiras', numero: 103, st: cordilheiras, src: 'numero' },
    { i: 915, fl: 15, h: 45, nome: 'Edifício Brumar', numero: 100, st: brumar, src: 'numero' },
    { lote: [1638, 1651], recuo: 5, fundo: 26, tira: [1137, 1142], fl: 18, h: 54, nome: 'Edifício Estoril', numero: 74, st: estoril, loja: { corpo: 0xe9e9e4 }, src: 'ordem' },
    // Gonzaga e Boqueirão
    { i: 1887, fl: 12, h: 36, nome: 'Edifício Paulistânia', numero: 46, st: paulistania, src: 'numero' },
    { i: 1918, nome: 'Edifício Morena', numero: 40, st: morena, src: 'numero' },
    { i: 1979, nome: 'Edifício Belmar', numero: 36, st: belmar, loja: {}, src: 'numero' },
    { i: 2011, fl: 9, h: 27, nome: 'Edifício Indaiá', numero: 31, st: indaia, src: 'numero' },
    { i: 2051, fl: 9, h: 27, nome: 'Edifício Chile', numero: 27, st: chile, src: 'numero' },
    { i: 2093, fl: 14, h: 42, nome: 'Praia Palace', numero: 22, st: praiaPalace, src: 'numero' },
    { i: 2119, nome: 'Edifício Igaratá', numero: 14, st: igarata, loja: {}, src: 'numero' },
    { i: 2380, nome: 'Núncio Malzoni', numero: 14, st: nuncio, src: 'numero' },
    // Embaré
    { i: 2632, nome: 'Edifício Lucy', numero: 34, st: lucy, src: 'numero' },
    { i: 2653, nome: 'Edifício Atlante', numero: 36, st: atlante, src: 'numero' },
    { i: 2675, fl: 15, h: 45, nome: 'Edifício Guaraú', numero: 37, st: guarau, src: 'numero' },
    { i: 2695, fl: 13, h: 39, nome: 'Morada do Sol', numero: 39, st: moradaSol, src: 'ordem' },
    { i: 2721, fl: 11, h: 33, est: true, nome: 'Tutto Belo Tutto Bianco', numero: 41, st: tuttoBelo, src: 'numero' },
    { i: 2864, nome: 'Edifício São Gabriel', numero: 49, st: saoGabriel, loja: {}, src: 'ordem' },
    // Aparecida
    { i: 3285, st: lesteAmerica, loja: {}, src: 'ordem' },
    { i: 3290, nome: 'Gran Piazza', numero: 74, st: granPiazza, src: 'ordem' },
    { i: 3295, fl: 15, h: 45, nome: 'Grande São Paulo', numero: 75, st: grandeSP, src: 'numero' },
    { i: 3331, nome: 'Villa di Fiori', numero: 83, st: villaFiori, src: 'numero' },
    { i: 3336, nome: 'Jardim do Atlântico', numero: 84, st: jardimAtlantico, loja: {}, src: 'numero' },
    { i: 3340, nome: 'Jardim do Atlântico', numero: 85, st: jardimAtlantico, loja: {}, src: 'numero' },
    { i: 3367, nome: 'Ilhas do Sul', numero: 88, st: ilhasSul, loja: {}, src: 'numero' },
    { i: 3399, nome: 'Maison Royalle', numero: 93, st: maisonRoyalle, src: 'numero' },
    { i: 3408, nome: 'Edifício Saint Honoré', numero: 95, st: saintHonore, src: 'numero' },
    { i: 3420, nome: 'Costa Blanca', numero: 97, st: costaBlanca, src: 'numero' },
    { i: 3459, nome: 'Cristal Park', numero: 106, st: cristalPark, src: 'numero' },
    // Ponta da Praia; Roma e Danúbio têm números trocados entre o OpenStreetMap e o anúncio
    { i: 3845, nome: 'Edifício Roma', numero: 132, st: roma, src: 'numero' },
    { i: 3886, nome: 'Edifício Viena', numero: 133, st: viena, src: 'numero' },
    { i: 3909, nome: 'Edifício Danúbio', numero: 134, st: danubio, src: 'numero' },
    { i: 3980, nome: 'Edifício Madrid', numero: 138, st: madrid, loja: {}, src: 'numero' },
    { i: 3994, nome: 'Presidente Prudente', numero: 144, st: prudente, src: 'numero' },
    { i: 4001, nome: 'Edifício Barra Linda', numero: 146, st: barraLinda, src: 'numero' },
    { i: 4070, nome: 'Pontamar Barramar', numero: 151, st: barramar, src: 'numero' },
    { i: 4322, numero: 174, st: bg174, src: 'numero' },
    { i: 4468, nome: 'Pontal da Barra', numero: 67, st: pontalBarra, src: 'numero' },
    ...[4867, 4885].map((i) => ({ i, nome: 'Vista Marina', numero: 175, st: vistaMarina, src: 'numero' }))
];

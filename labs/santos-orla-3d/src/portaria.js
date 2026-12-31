/**
 * Frente dos prédios residenciais, da calçada ao hall: marquise com nome e número, escada e
 * rampa, porteiro eletrônico, portão de pedestres, portão da garagem, muro com gradil ou vidro,
 * guarita e canteiro. Medidas de projeto (portão de 1,2 m, garagem de 3,4 m, muro de 60 cm com
 * gradil até 2,1 m, rampa de 8 %); a posição de cada portaria é ESTIMATIVA, o mapa só traz o lote.
 *
 * `b.frente` (retratos.js) traz o que a foto mostra: `muro` e `grade` são cores, `guarita` a cor da
 * cabine, `marquise` e `letra` as da testeira, `letreiro` um texto no lugar do nome, `pilares` as
 * colunetas com lanterna do Conjunto Parque, `curva` a marquise redonda do Astro, `espelho` a rampa
 * sobre o espelho d'água do Verde Mar, `xadrez` a testeira do Enseada, `baixo` a jardineira no lugar
 * do gradil e `semMuro` a frente aberta para a calçada.
 */
import * as THREE from 'three';
import { S } from './ground.js';
import { P } from './props.js';
import { steel, glass, lit, surf } from './batch.js';
import { dressed } from './masonry.js';

const stone = (g) => surf(g, 0.3);

/** Letras do edifício em metal escovado sobre a testeira da marquise. */
function letters(batch, text, width, color, back) {
    return surf(batch.sign(256, 34, width, width * 34 / 256, (c, w, h) => {
        c.fillStyle = back;
        c.fillRect(0, 0, w, h);
        c.fillStyle = color;
        let size = 24;
        do c.font = `600 ${size}px "Helvetica Neue", Arial, sans-serif`; while (c.measureText(text).width > w - 16 && --size > 9);
        c.fillText(text, w / 2, h / 2 + 1);
    }, { key: `edificio:${text}:${back}`, glow: 1.4 }), 0.4, 0.3, 1.4);
}

/**
 * @param {object} site { batch, ground, base, rails, plant, halo }
 * @param {object} b prédio
 * @param {object} lobby o que torres.js abriu no térreo { u, half, deep, garage }
 * @param {number} gap metros entre a fachada e o fundo da calçada
 * @param {object} st tipo da fachada
 * @param {Function} r sorteio estável
 */
export function portaria(site, b, lobby, gap, st, r) {
    const { batch, base, rails, plant, side } = site;
    const { w, d } = b;
    const F = d / 2;
    const x0 = -w / 2;
    const cx = x0 + lobby.u;
    const tall = b.floors >= 5;
    const parts = [];
    const modern = !!(st.penthouse || st.mirror !== undefined);
    const o = b.frente || {};
    const metal = o.grade !== undefined ? o.grade : modern ? 0x2b2e30 : r(61) < 0.6 ? 0x1f2426 : 0xe6e6e2;
    const number = b.numero;
    if (!tall) {
        parts.push(P.box(1.7, 0.12, 0.9, cx, 2.45, F + 0.45, st.slab), stone(P.box(1.4, 0.14, 0.7, cx, 0.0, F + 0.35, 0x8d887e)), steel(P.sphere(0.035, cx + 0.38, 1.05, F - 0.1, 0xd0d2d2)));
        if (gap > 1.6) {
            const hw = w / 2;
            const z = F + gap - 0.12;
            const g = Math.min(1.1, hw * 0.4);
            for (const [a, c] of [[side[0], cx - g / 2 - 0.15], [cx + g / 2 + 0.15, side[1]]]) {
                if (c - a < 0.4) continue;
                parts.push(P.box(c - a, 0.75, 0.16, (a + c) / 2, 0.37, z, st.wall), P.box(c - a + 0.04, 0.06, 0.22, (a + c) / 2, 0.78, z, 0xd9d5ca));
                rails.push({ x: (a + c) / 2, y: 0.8, z, w: c - a, h: 1.1, kind: 1, tint: metal });
            }
            rails.push({ x: cx, y: 0.05, z, w: g, h: 1.85, kind: 1, tint: metal });
        }
        batch.add(dressed(parts, 0.9), base, { real: true, small: true });
        return;
    }
    // marquise: testeira de 32 cm, forro com luz e tirantes ou colunas
    const mw = Math.min(w - 0.6, lobby.half * 2 + 1.4);
    const md = Math.min(3.0, Math.max(1.1, gap - 0.5));
    const my = 3.02;
    const tone = o.marquise ?? (modern ? 0x3a3c3e : st.slab);
    if (o.curva) parts.push(P.geo(new THREE.CylinderGeometry(mw * 0.5, mw * 0.5, 0.34, 28, 1, false, -Math.PI / 2, Math.PI).scale(1, 1, md / (mw * 0.5)).translate(cx, my + 0.15, F), tone));
    else parts.push(P.box(mw, 0.3, md, cx, my + 0.15, F + md / 2, tone), steel(P.box(mw + 0.06, 0.05, md + 0.03, cx, my + 0.32, F + md / 2, 0x8f9396), 0.5));
    for (let k = 0; k < 3; k++) parts.push(lit(P.box(0.24, 0.02, 0.24, cx + (k - 1) * mw * 0.3, my - 0.005, F + md * 0.55, 0xfff0d6), 6, 0.3));
    if (md > 2) for (const s of [-1, 1]) parts.push(modern ? steel(P.box(0.12, my, 0.12, cx + s * (mw / 2 - 0.3), my / 2, F + md - 0.3, 0x55595c)) : stone(P.cyl(0.13, 0.13, my, cx + s * (mw / 2 - 0.35), my / 2, F + md - 0.35, 0xd9d6cd, 14)));
    if (o.xadrez) for (let k = 0; k < 24; k++) for (let j = 0; j < 2; j++) if ((k + j) % 2) parts.push(P.box(mw / 24, 0.15, 0.02, cx - mw / 2 + (mw * (k + 0.5)) / 24, my + 0.075 + j * 0.15, F + md + 0.012, 0xf4f6f6));
    const css = (c) => `#${c.toString(16).padStart(6, '0')}`;
    const pale = (c) => ((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11 > 140;
    const ink = o.letra ?? (pale(tone) ? '#4a4236' : '#e9e9e4');
    const title = o.letreiro ?? b.name;
    if (title && !o.xadrez) parts.push(letters(batch, title, Math.min(mw * 0.8, 5), ink, css(tone)).translate(cx, my + 0.15, F + md + 0.016));
    // piso de granito do hall à calçada e um degrau; capacho e vasos
    parts.push(stone(P.box(lobby.half * 2 + 0.6, 0.12, lobby.deep + 0.5, cx, -0.03, F - lobby.deep / 2 + 0.25, 0xa49d91)), P.box(1.7, 0.02, 0.9, cx, 0.045, F - lobby.deep + 0.8, 0x3a2f2a));
    for (const s of [-1, 1]) {
        const vx = cx + s * (lobby.half - 0.25);
        parts.push(surf(P.cyl(0.25, 0.18, 0.55, vx, 0.3, F - 0.5, modern ? 0x3b3d3f : 0xb9b1a2, 14), 0.6));
        plant('shrub', 0, vx, 0.55, F - 0.5, 0.42);
        parts.push(steel(P.box(0.035, 1.1, 0.05, cx + s * 0.09, 1.15, F - lobby.deep + 0.08, 0xd4d6d6), 0.25));
    }
    // mesa do porteiro e luminária do hall, vistas pelo vidro
    site.halo(cx, 2.4, F + 0.4, 2.4);

    if (gap > 1.4 && !o.semMuro) {
        const z = F + gap - 0.14;
        const hw = w / 2;
        const gateHalf = 0.75;
        const wall = o.baixo ? 0.8 : modern && o.muro === undefined ? 0.25 : r(62) < 0.5 ? 0.6 : 0.4;
        const kind = modern && o.grade === undefined ? 0 : 1;
        const top = 2.1;
        const cuts = [[cx - gateHalf, cx + gateHalf]];
        if (lobby.garage) cuts.push([x0 + lobby.garage[0], x0 + lobby.garage[1]]);
        cuts.sort((p, q) => p[0] - q[0]);
        let u = side[0];
        const fence = (a, c) => {
            c = Math.min(c, side[1]);
            if (c - a < 0.35) return;
            const m = (a + c) / 2;
            parts.push(stone(P.box(c - a, wall, 0.18, m, wall / 2, z, o.muro ?? (modern ? 0x57534d : st.accent ?? 0x8b867c))), P.box(c - a, 0.05, 0.24, m, wall + 0.02, z, 0xc9c5ba));
            if (o.baixo) {
                for (let x = a + 0.5; x < c - 0.3; x += 0.9) plant('shrub', 0, x, wall - 0.05, z, 0.4);
                return;
            }
            if (o.pilares) for (let k = 0; k <= Math.floor((c - a) / 7); k++) {
                // pilar branco de 2,2 m com capitel e lanterna preta
                const x = Math.min(c - 0.3, a + 0.3 + k * 7);
                parts.push(P.box(0.5, 2.1, 0.5, x, 1.05, z, o.muro), P.box(0.66, 0.14, 0.66, x, 2.17, z, o.muro), P.box(0.58, 0.1, 0.58, x, 1.86, z, o.muro), steel(P.cyl(0.13, 0.09, 0.34, x, 2.46, z, 0x17181a, 8)), lit(P.cyl(0.09, 0.07, 0.24, x, 2.45, z, 0xffe2ad, 8), 5), steel(P.cyl(0.02, 0.17, 0.12, x, 2.69, z, 0x17181a, 8)));
            }
            rails.push({ x: m, y: wall + 0.04, z, w: c - a, h: (o.pilares ? 1.2 : top) - wall, kind, tint: kind ? metal : 0xcfe3e2 });
            if (o.pilares) return;
            const n = Math.max(1, Math.round((c - a) / 2.6));
            for (let k = 0; k <= n; k++) parts.push(steel(P.box(0.06, top, 0.07, a + ((c - a) * k) / n, top / 2, z, metal), 0.45));
        };
        for (const [a, c] of cuts) {
            fence(u, a);
            u = c;
        }
        fence(u, side[1]);
        // portão de pedestres: quadro, folha, coluna do porteiro eletrônico e número
        rails.push({ x: cx, y: 0.06, z, w: gateHalf * 2 - 0.14, h: 2.05, kind: 1, tint: metal });
        for (const s of [-1, 1]) parts.push(stone(P.box(0.34, 2.35, 0.4, cx + s * (gateHalf + 0.17), 1.17, z, o.muro ?? (modern ? 0x57534d : 0xcdc7ba))));
        parts.push(P.box(gateHalf * 2 + 0.9, 0.14, 0.9, cx, 2.42, z, tone), steel(P.box(0.13, 0.24, 0.03, cx + gateHalf + 0.17, 1.35, z + 0.215, 0x1c1f21)), lit(P.box(0.07, 0.04, 0.01, cx + gateHalf + 0.17, 1.4, z + 0.234, 0x9fd0ff), 5));
        if (number != null) parts.push(surf(batch.sign(64, 34, 0.3, 0.16, (c, sw, sh) => {
            c.fillStyle = '#2a2d2f';
            c.fillRect(0, 0, sw, sh);
            c.fillStyle = '#f3f1ea';
            c.font = '700 24px Arial, sans-serif';
            c.fillText(number, sw / 2, sh / 2 + 1);
        }, { key: `numero:${number}`, glow: 1 }), 0.4).translate(cx - gateHalf - 0.17, 1.65, z + 0.21));
        if (lobby.garage) {
            const [g0, g1] = lobby.garage;
            const gm = x0 + (g0 + g1) / 2;
            rails.push({ x: gm, y: 0.05, z, w: g1 - g0 - 0.08, h: 2.05, kind: 1, tint: metal });
            for (const s of [-1, 1]) parts.push(steel(P.box(0.1, 2.2, 0.12, gm + s * ((g1 - g0) / 2 + 0.02), 1.1, z, metal), 0.45), lit(P.box(0.1, 0.12, 0.05, gm + s * ((g1 - g0) / 2 + 0.02), 2.3, z + 0.04, s < 0 ? 0xe23b2a : 0xf4b41a), 2.4));
        }
        if (o.guarita || (b.floors >= 11 && gap > 4.2 && w > 13 && !b.frente)) {
            // guarita de 1,9 m com vidro escuro nos quatro lados
            const gx = cx + (cx > 0 ? -1 : 1) * (gateHalf + 1.45);
            const gz = z - 1.1;
            parts.push(P.box(1.9, 1.0, 1.8, gx, 0.5, gz, o.guarita ?? st.wall), glass(P.box(1.86, 1.25, 1.76, gx, 1.62, gz, 0x141a1d)), P.box(2.2, 0.18, 2.1, gx, 2.34, gz, st.slab), steel(P.box(0.05, 1.25, 1.8, gx, 1.62, gz, 0x2a2d2f)));
        }
        // canteiro dos dois lados do caminho
        if (gap > 2.4) {
            const step = 0.95;
            for (let x = side[0] + 0.6; x < side[1] - 0.4; x += step) {
                if (cuts.some(([a, c]) => x > a - 0.75 && x < c + 0.75)) continue;
                plant('shrub', r(63) < 0.5 ? 0 : r(64) < 0.5 ? 1 : 3, x, 0, z - 0.7, 0.62 + 0.12 * r(70 + Math.round(x)));
                if (gap > 5 && r(90 + Math.round(x * 3)) < 0.4) plant('shrub', 0, x, 0, F + 0.9 + r(120 + Math.round(x * 5)) * 0.8, 0.8);
            }
            if (gap > 6 && w > 12) for (const s of [-1, 1]) {
                const px = s * hw * 0.68;
                if (px > side[0] + 1 && px < side[1] - 1 && !cuts.some(([a, c]) => px > a - 1.2 && px < c + 1.2)) plant('coco', 0, px, 0, F + gap * 0.5, 0.62 + 0.14 * r(66 + s));
            }
        }
    }
    batch.add(dressed(parts, 0.85), base, { real: true });
}

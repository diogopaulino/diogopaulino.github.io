/**
 * Carrocerias da avenida: hatch, sedã, SUV e ônibus municipal.
 *
 * Cada carroceria é uma superfície contínua torneada em seções transversais ao longo do
 * comprimento (como as balizas de um casco):
 *
 *   topo(z)   perfil lateral: capô → para-brisa → teto → vidro traseiro → tampa
 *   larg(z)   planta: afina nas pontas
 *   seção     soleira → flanco abaulado → ombro → vidro inclinado → teto com caimento
 *
 * O que é desenho e não volume (vidros, vincos de porta, faróis, grade, placa, raios da
 * roda) sai de um atlas de máscaras projetado de lado, de frente e de trás:
 *   R = tinta da instância · G = vidro · B = luz (branca na frente, vermelha atrás) · A = cinza
 *
 * Arco de roda: recorte circular no fragmento, |(z, y) − eixo| < R. Por instância, `aDrive` traz
 * (metros rolados, volante em rad, amasso da frente, amasso de trás): a roda gira metros / raio e
 * as dianteiras esterçam no próprio cubo; o amasso recua a ponta da carroceria até 22 cm com um
 * relevo irregular. `aSkin` = 1 veste a viatura da Guarda (faixa azul no flanco).
 *
 * Interior: o vidro é uma face pintada; o raio do olho segue por dentro da cabine e encontra
 * bancos, motorista e passageiros (elipsoides), com `aCrew` por instância: 0 = estacionado e
 * vazio, senão a semente que decide quem vai junto. No ônibus os passageiros ficam em um plano
 * de assentos a cada 0,8 m.
 *
 * ~1 mil triângulos por carro, um material, um desenho por carroceria.
 */
import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../../shared/gfx/core.js';
import { night } from './lights.js';

const SPECS = {
    hatch: {
        L: 4.02, W: 1.75, ground: 0.2, belt: 0.88, roof: 1.47, r: 0.315, front: 0.8, rear: 0.68,
        top: [[-1, 0.8], [-0.985, 0.98], [-0.93, 1.12], [-0.8, 1.42], [-0.6, 1.465], [-0.1, 1.475], [0.14, 1.43], [0.5, 0.985], [0.56, 0.945], [0.84, 0.84], [0.96, 0.7], [1, 0.58]]
    },
    sedan: {
        L: 4.5, W: 1.78, ground: 0.19, belt: 0.88, roof: 1.45, r: 0.32, front: 0.84, rear: 0.92,
        top: [[-1, 0.78], [-0.985, 0.94], [-0.9, 1.0], [-0.72, 1.01], [-0.42, 1.38], [-0.3, 1.44], [-0.02, 1.455], [0.13, 1.42], [0.48, 0.975], [0.54, 0.94], [0.85, 0.83], [0.965, 0.69], [1, 0.57]]
    },
    suv: {
        L: 4.36, W: 1.84, ground: 0.25, belt: 1.02, roof: 1.66, r: 0.355, front: 0.82, rear: 0.76,
        top: [[-1, 0.92], [-0.985, 1.14], [-0.94, 1.3], [-0.84, 1.6], [-0.62, 1.65], [-0.05, 1.66], [0.16, 1.61], [0.46, 1.13], [0.52, 1.09], [0.86, 1.0], [0.965, 0.84], [1, 0.66]]
    },
    bus: {
        L: 12.1, W: 2.52, ground: 0.34, belt: 1.36, roof: 3.08, r: 0.48, front: 2.55, rear: 3.25,
        top: [[-1, 2.7], [-0.995, 2.96], [-0.97, 3.07], [-0.5, 3.09], [0.5, 3.09], [0.955, 3.07], [0.985, 2.96], [1, 2.66]]
    }
};
export const CAR_KINDS = ['hatch', 'sedan', 'suv', 'bus'];

const curve = (pts, z) => {
    let i = 0;
    while (i < pts.length - 2 && pts[i + 1][0] < z) i++;
    const [a, b] = [pts[i], pts[i + 1]];
    return lerp(a[1], b[1], clamp((z - a[0]) / (b[0] - a[0]), 0, 1));
};

// ---------- atlas ----------
const AW = 1024;
const AH = 1024;
const ROWH = 256;
// centro e raio (px) da roda de liga, na coluna livre entre a lateral e a frente
const WHEEL = [608, 40, 28];
/** Retângulo (px) de cada projeção: lateral, frente e traseira por carroceria. */
const slot = (kind, view) => {
    const row = CAR_KINDS.indexOf(kind) * ROWH;
    if (view === 'side') return [2, row + 2, 572, 252];
    if (view === 'front') return [642, row + 2, 188, 252];
    if (view === 'rear') return [834, row + 2, 188, 252];
    return [2, row + 2, 4, 4];
};
const project = (kind, view, x, y, z) => {
    const s = SPECS[kind];
    const [px, py, w, h] = slot(kind, view);
    const v = clamp(y / (s.roof + 0.12), 0, 1);
    const u = view === 'side' ? z / s.L + 0.5 : (view === 'rear' ? -x : x) / (s.W + 0.1) + 0.5;
    return [(px + clamp(u, 0, 1) * w) / AW, 1 - (py + (1 - v) * h) / AH];
};

function atlas() {
    const make = () => Object.assign(document.createElement('canvas'), { width: AW, height: AH }).getContext('2d', { willReadFrequently: true });
    const mask = make();
    const grey = make();
    mask.fillStyle = '#f00';
    mask.fillRect(0, 0, AW, AH);
    grey.fillStyle = '#fff';
    grey.fillRect(0, 0, AW, AH);
    const M = { paint: '#f00', glass: '#0f0', lamp: '#00f', none: '#000' };
    /** Pincel em metros do carro. m = máscara (tinta, vidro, luz, nada), g = cinza 0–1. */
    const brush = (kind, view) => {
        const s = SPECS[kind];
        const [px, py, w, h] = slot(kind, view);
        const wide = view === 'side' ? s.L : s.W + 0.1;
        const at = (a, y) => [px + (a / wide + 0.5) * w, py + (1 - y / (s.roof + 0.12)) * h];
        const each = (m, g, fn) => {
            const v = Math.round(clamp(g, 0, 1) * 255);
            for (const [c, color] of [[mask, M[m]], [grey, `rgb(${v},${v},${v})`]]) {
                c.save();
                c.beginPath();
                c.rect(px - 1, py - 1, w + 2, h + 2);
                c.clip();
                c.fillStyle = c.strokeStyle = color;
                c.lineJoin = c.lineCap = 'round';
                fn(c);
                c.restore();
            }
        };
        const path = (c, pts, close) => {
            c.beginPath();
            pts.forEach((q, i) => (i ? c.lineTo(...at(...q)) : c.moveTo(...at(...q))));
            if (close) c.closePath();
        };
        return {
            poly: (m, g, pts, round = 0) => each(m, g, (c) => {
                path(c, pts, true);
                c.fill();
                if (round) { c.lineWidth = (round * w * 2) / wide; c.stroke(); }
            }),
            line: (m, g, pts, t) => each(m, g, (c) => { path(c, pts, false); c.lineWidth = Math.max(1, (t * w) / wide); c.stroke(); }),
            rect: (m, g, a, y, bw, bh) => each(m, g, (c) => {
                const [x0, y0] = at(a - bw / 2, y + bh / 2);
                const [x1, y1] = at(a + bw / 2, y - bh / 2);
                c.beginPath();
                c.roundRect(x0, y0, x1 - x0, y1 - y0, Math.min(3, (y1 - y0) * 0.3));
                c.fill();
            }),
            // o atlas estica cada vista num eixo: a letra é desenhada em metros e cabe em `fit`
            text: (g, str, a, y, size, fit) => each('none', g, (c) => {
                const v = h / (s.roof + 0.12);
                c.translate(...at(a, y));
                c.scale(w / wide / v, 1);
                c.font = `700 ${Math.round(size * v)}px Arial, sans-serif`;
                c.textAlign = 'center';
                c.textBaseline = 'middle';
                c.fillText(str, 0, 0, fit * v);
            })
        };
    };

    for (const kind of ['hatch', 'sedan', 'suv']) {
        const s = SPECS[kind];
        const f = s.L / 2;
        const sedan = kind === 'sedan';
        const top = (z) => curve(s.top, z / f);
        const side = brush(kind, 'side');
        // moldura preta e vidros: o contorno segue o perfil do teto
        const z0 = (sedan ? -0.6 : -0.86) * f;
        const z1 = 0.44 * f;
        const dlo = [[z1 + 0.05, s.belt + 0.03]];
        for (let i = 16; i >= 0; i--) {
            const z = lerp(z0, z1, i / 16);
            dlo.push([z, Math.max(s.belt + 0.03, top(z) - 0.1)]);
        }
        dlo.push([z0 - 0.04, s.belt + 0.1], [z0 + 0.08, s.belt + 0.03]);
        side.poly('none', 0.03, dlo, 0.014);
        side.poly('glass', 0.1, dlo);
        const post = (z, w) => side.poly('none', 0.03, [[z - w, s.belt], [z + w, s.belt], [z + w - 0.05, s.roof], [z - w - 0.05, s.roof]]);
        const mid = 0.02 * f;
        post(mid, 0.045);
        post((sedan ? -0.48 : -0.52) * f, 0.03);
        side.line('none', sedan ? 0.62 : 0.05, [[z0 + 0.06, s.belt + 0.018], [z1 + 0.05, s.belt + 0.018]], 0.02);
        // vãos das portas, maçanetas, friso e soleira
        const dz = (sedan ? -0.5 : -0.54) * f;
        side.line('none', 0.05, [[0.43 * f, s.belt - 0.02], [0.45 * f, s.belt - 0.2], [0.42 * f, s.ground + 0.17], [dz + 0.42, s.ground + 0.17], [dz + 0.12, s.ground + 0.42], [dz, s.belt - 0.12], [dz + 0.02, s.belt]], 0.011);
        side.line('none', 0.05, [[mid, s.belt], [mid - 0.01, s.belt - 0.3], [mid + 0.02, s.ground + 0.17]], 0.011);
        for (const z of [mid + 0.16, dz + 0.2]) side.rect('paint', 0.72, z, s.belt - 0.085, 0.19, 0.034);
        side.line('paint', 0.8, [[-0.86 * f, s.belt - 0.13], [0.84 * f, s.belt - 0.17]], 0.012);
        side.rect('none', 0.06, 0, s.ground + 0.04, s.L * 0.56, kind === 'suv' ? 0.14 : 0.07);
        // faróis e lanternas dobram na lateral
        const hy = top(f * 0.93) - 0.12;
        const ty = s.belt - 0.03;
        side.poly('lamp', 0.95, [[f, hy + 0.05], [f - 0.3, hy + 0.09], [f - 0.2, hy - 0.05], [f, hy - 0.07]]);
        side.poly('lamp', 0.5, [[-f, ty + 0.09], [-f + 0.26, ty + 0.05], [-f + 0.2, ty - 0.08], [-f, ty - 0.09]]);

        const face = brush(kind, 'front');
        const hw = s.W / 2;
        const cowl = curve(s.top, 0.52);
        const crest = s.roof - 0.055;
        face.poly('none', 0.03, [[-hw * 0.83, cowl], [hw * 0.83, cowl], [hw * 0.665, crest + 0.01], [-hw * 0.665, crest + 0.01]], 0.012);
        face.poly('glass', 0.1, [[-hw * 0.81, cowl + 0.035], [hw * 0.81, cowl + 0.035], [hw * 0.65, crest], [-hw * 0.65, crest]]);
        face.rect('none', 0.04, 0, crest - 0.05, 0.17, 0.06);
        for (const k of [1, -1]) {
            face.line('none', 0.02, [[k * 0.42, cowl + 0.03], [k * 0.42 - 0.44, cowl + 0.07]], 0.014);
            face.poly('none', 0.05, [[k * hw * 0.99, hy + 0.09], [k * hw * 0.5, hy + 0.05], [k * hw * 0.53, hy - 0.08], [k * hw * 0.99, hy - 0.09]]);
            face.poly('lamp', 0.95, [[k * hw * 0.97, hy + 0.07], [k * hw * 0.56, hy + 0.035], [k * hw * 0.58, hy - 0.06], [k * hw * 0.97, hy - 0.07]]);
            face.poly('none', 0.05, [[k * hw * 0.96, s.ground + 0.26], [k * hw * 0.7, s.ground + 0.24], [k * hw * 0.72, s.ground + 0.1], [k * hw * 0.94, s.ground + 0.12]]);
            face.rect('lamp', 0.4, k * hw * 0.83, s.ground + 0.18, 0.09, 0.07);
        }
        face.poly('none', 0.05, [[-hw * 0.48, hy + 0.045], [hw * 0.48, hy + 0.045], [hw * 0.42, hy - 0.1], [-hw * 0.42, hy - 0.1]], 0.01);
        for (let i = 0; i < 3; i++) face.line('none', 0.42, [[-hw * 0.44, hy + 0.02 - i * 0.045], [hw * 0.44, hy + 0.02 - i * 0.045]], 0.01);
        face.rect('none', 0.85, 0, hy - 0.015, 0.11, 0.08);
        face.rect('none', 0.05, 0, s.ground + 0.13, s.W * 0.58, 0.13);
        face.rect('none', 0.93, 0, s.ground + 0.27, 0.4, 0.125);
        face.text(0.08, 'SAN7O26', 0, s.ground + 0.262, 0.095, 0.35);
        face.rect('none', 0.06, 0, s.ground + 0.02, s.W, 0.06);

        const back = brush(kind, 'rear');
        const sill = sedan ? 1.02 : s.belt + 0.07;
        back.poly('none', 0.03, [[-hw * 0.77, sill], [hw * 0.77, sill], [hw * 0.64, crest], [-hw * 0.64, crest]], 0.02);
        back.poly('glass', 0.08, [[-hw * 0.76, sill + 0.02], [hw * 0.76, sill + 0.02], [hw * 0.62, crest - 0.01], [-hw * 0.62, crest - 0.01]]);
        for (let i = 1; i < 6; i++) back.line('glass', 0.2, [[-hw * 0.6, lerp(sill, crest, i / 6)], [hw * 0.6, lerp(sill, crest, i / 6)]], 0.004);
        for (const k of [1, -1]) {
            back.poly('lamp', 0.5, [[k * hw * 0.99, ty + 0.09], [k * hw * 0.56, ty + 0.06], [k * hw * 0.6, ty - 0.07], [k * hw * 0.99, ty - 0.1]]);
            back.poly('none', 0.8, [[k * hw * 0.78, ty - 0.02], [k * hw * 0.62, ty - 0.02], [k * hw * 0.63, ty - 0.055], [k * hw * 0.78, ty - 0.06]]);
        }
        back.line('none', 0.05, [[-hw * 0.58, ty + 0.07], [-hw * 0.62, ty - 0.26], [hw * 0.62, ty - 0.26], [hw * 0.58, ty + 0.07]], 0.01);
        back.rect('none', 0.93, 0, ty - 0.165, 0.4, 0.125);
        back.text(0.08, 'SAN7O26', 0, ty - 0.17, 0.095, 0.35);
        back.rect('none', 0.78, 0, ty + 0.01, 0.1, 0.07);
        back.rect('none', 0.06, 0, s.ground + 0.1, s.W * 0.86, 0.18);
        back.rect('none', 0.65, hw * 0.55, s.ground + 0.07, 0.1, 0.05);
    }

    // ônibus: faixa de janelas, portas do lado da calçada e letreiro de LED
    const f = SPECS.bus.L / 2;
    const { ground } = SPECS.bus;
    const side = brush('bus', 'side');
    side.rect('none', 0.035, -0.1, 2.05, 2 * f - 0.5, 1.06);
    for (let i = 0; i < 8; i++) {
        const z = -f + 0.98 + i * 1.44;
        side.rect('glass', 0.11, z, 2.05, 1.34, 0.96);
        side.line('none', 0.04, [[z - 0.67, 2.3], [z + 0.67, 2.3]], 0.03);
    }
    for (const z of [f - 1.0, -0.5]) {
        side.rect('none', 0.05, z, 1.58, 1.24, 2.26);
        for (const k of [-0.31, 0.31]) side.rect('glass', 0.12, z + k, 1.64, 0.54, 2.0);
    }
    side.rect('none', 0.06, 0, ground + 0.03, 2 * f, 0.09);
    side.line('none', 0.25, [[-f, 0.98], [f, 0.98]], 0.012);
    for (const z of [-4.6, -1.9, 1.4, 2.4]) side.line('none', 0.25, [[z, 0.42], [z, 1.44]], 0.012);
    side.rect('lamp', 0.6, f - 0.04, 0.92, 0.12, 0.2);
    side.rect('lamp', 0.5, -f + 0.04, 1.2, 0.12, 0.4);
    const face = brush('bus', 'front');
    face.poly('none', 0.03, [[-1.2, 1.26], [1.2, 1.26], [1.17, 2.98], [-1.17, 2.98]], 0.02);
    face.poly('glass', 0.12, [[-1.17, 1.3], [1.17, 1.3], [1.14, 2.5], [-1.14, 2.5]]);
    face.line('none', 0.04, [[0, 1.3], [0, 2.5]], 0.03);
    face.rect('none', 0.02, 0, 2.76, 1.9, 0.32);
    for (let i = 0; i < 15; i++) if (i !== 4) face.rect('lamp', 0.8, -0.82 + i * 0.117, 2.76, 0.07, 0.17);
    for (const k of [1, -1]) face.rect('lamp', 0.95, k * 0.92, 0.88, 0.4, 0.2);
    face.rect('none', 0.05, 0, 0.58, 2.3, 0.2);
    face.rect('none', 0.93, 0, 0.62, 0.42, 0.13);
    const back = brush('bus', 'rear');
    back.rect('none', 0.03, 0, 2.34, 2.1, 0.88);
    back.rect('glass', 0.1, 0, 2.34, 2.0, 0.78);
    back.rect('none', 0.07, 0, 1.2, 1.3, 0.62);
    for (let i = 0; i < 6; i++) back.line('none', 0.2, [[-0.6, 0.98 + i * 0.09], [0.6, 0.98 + i * 0.09]], 0.012);
    for (const k of [1, -1]) back.rect('lamp', 0.5, k * 1.06, 1.24, 0.17, 0.58);
    back.rect('none', 0.93, 0, 0.66, 0.42, 0.13);
    back.rect('none', 0.06, 0, 0.45, 2.4, 0.16);

    // roda de liga: cinco raios duplos sobre o disco escuro
    const [wx, wy, wr] = WHEEL;
    const disc = (g, r) => {
        const v = Math.round(g * 255);
        grey.fillStyle = `rgb(${v},${v},${v})`;
        grey.beginPath();
        grey.arc(wx, wy, r, 0, Math.PI * 2);
        grey.fill();
    };
    mask.fillStyle = '#000';
    mask.fillRect(wx - wr - 2, wy - wr - 2, wr * 2 + 4, wr * 2 + 4);
    disc(0.05, wr + 2);
    disc(0.62, wr * 0.97);
    disc(0.06, wr * 0.86);
    disc(0.16, wr * 0.5);
    grey.strokeStyle = 'rgb(172,176,180)';
    grey.lineWidth = wr * 0.13;
    for (let i = 0; i < 5; i++) for (const k of [-0.14, 0.14]) {
        const a = (i / 5) * Math.PI * 2;
        grey.beginPath();
        grey.moveTo(wx + Math.cos(a) * wr * 0.12, wy + Math.sin(a) * wr * 0.12);
        grey.lineTo(wx + Math.cos(a + k) * wr * 0.9, wy + Math.sin(a + k) * wr * 0.9);
        grey.stroke();
    }
    disc(0.7, wr * 0.2);
    disc(0.3, wr * 0.09);

    // junta as duas telas em RGBA cru (sem alfa pré-multiplicado), de baixo para cima
    const m = mask.getImageData(0, 0, AW, AH).data;
    const g = grey.getImageData(0, 0, AW, AH).data;
    for (let i = 0; i < m.length; i += 4) m[i + 3] = g[i];
    const flip = new Uint8Array(m.length);
    for (let y = 0; y < AH; y++) flip.set(m.subarray(y * AW * 4, (y + 1) * AW * 4), (AH - 1 - y) * AW * 4);
    const t = new THREE.DataTexture(flip, AW, AH);
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
}

const ARCH = (bus) => (bus ? 0.08 : 0.055);

/** Malha da carroceria + rodas. `aCar` = (z do eixo dianteiro, z do traseiro, raio do arco, peça). */
export function carBody(kind) {
    const s = SPECS[kind];
    const isBus = kind === 'bus';
    const f = s.L / 2;
    const hw = s.W / 2;
    const zF = f - s.front;
    const zR = -f + s.rear;
    const pos = [];
    const nor = [];
    const uv = [];
    const car = [];
    const idx = [];
    const push = (at, n, t, part) => {
        pos.push(...at);
        nor.push(...n);
        uv.push(...t);
        car.push(zF, zR, s.r + ARCH(isBus), part);
        return pos.length / 3 - 1;
    };

    // ---- seções ----
    const extra = isBus ? [-0.75, -0.25, 0, 0.25, 0.75] : [0.3, -0.35, 0.68, kind === 'sedan' ? -0.56 : -0.72];
    const cuts = [...new Set([...s.top.map((q) => q[0]), ...extra])].sort((a, b) => a - b);
    const width = (z) => hw * (1 - (isBus ? 0.03 : 0.13) * smoothstep(isBus ? 0.93 : 0.66, 1, Math.abs(z)) ** 1.5);
    const section = (z) => {
        const y = curve(s.top, z);
        const w = width(z);
        const cab = clamp((y - s.belt) / (s.roof - s.belt), 0, 1);
        const belt = Math.min(s.belt, y - 0.04);
        const wTop = lerp(w * 0.86, isBus ? w * 0.965 : w * 0.7, Math.sqrt(cab));
        const g0 = s.ground + (Math.abs(z) > 0.93 ? 0.05 : 0);
        const crown = isBus ? 0.03 : 0.028;
        const shoulder = isBus ? 0.995 : 0.955;
        return [
            [w * 0.86, g0], [w * 0.965, g0 + 0.035], [w * 0.995, lerp(g0, belt, 0.36)], [w, lerp(g0, belt, 0.66)], [w * (isBus ? 1 : 0.985), belt - 0.07], [w * shoulder, belt],
            [lerp(w * shoulder, wTop, 0.56), lerp(belt, y, 0.52)], [wTop + 0.012, y - 0.05 * Math.max(0.35, cab)], [wTop - 0.055, y - 0.008], [wTop * 0.5, y + crown * 0.75], [0, y + crown]
        ];
    };
    const rings = cuts.map((c) => ({ z: c * f, c, pts: section(c) }));
    // nariz e traseira: a última seção recua para dentro e fecha no eixo
    const close = (ring, out) => {
        const inner = { z: ring.z + out * 0.03, c: ring.c, end: true, pts: ring.pts.map(([x, y], i) => [x * 0.9, i < 2 ? y + 0.02 : i > 7 ? y - 0.04 : y]) };
        return [inner, { z: ring.z + out * 0.055, c: ring.c, end: true, pts: inner.pts.map(([, y]) => [0, y]) }];
    };
    const [r1, r0] = close(rings[0], -1);
    const [f1, f0] = close(rings[rings.length - 1], 1);
    const all = [r0, r1, ...rings, f1, f0];
    const cols = r0.pts.length;

    // normais suaves: média das faces vizinhas na grade
    const normals = all.map(() => Array.from({ length: cols }, () => new THREE.Vector3()));
    const at = (i, k) => new THREE.Vector3(all[i].pts[k][0], all[i].pts[k][1], all[i].z);
    for (let i = 0; i < all.length - 1; i++) for (let k = 0; k < cols - 1; k++) {
        const up = at(i, k + 1).sub(at(i + 1, k));
        const n = up.cross(at(i + 1, k + 1).sub(at(i, k)));
        const size = Math.sqrt(n.length());
        if (size < 1e-4) continue;
        n.normalize().multiplyScalar(clamp(size, 0.05, 0.3));
        for (const [a, b] of [[i, k], [i + 1, k], [i, k + 1], [i + 1, k + 1]]) normals[a][b].add(n);
    }
    normals.forEach((row, i) => row.forEach((n, k) => {
        if (k === cols - 1 || i === 0 || i === all.length - 1) n.x = 0;
        n.normalize();
    }));

    for (let i = 0; i < all.length - 1; i++) for (let k = 0; k < cols - 1; k++) {
        const mid = (all[i].c + all[i + 1].c) / 2;
        const slope = (curve(s.top, all[i + 1].c) - curve(s.top, all[i].c)) / Math.max(0.01, all[i + 1].z - all[i].z);
        const end = all[i].end || all[i + 1].end;
        const view = end ? (mid > 0 ? 'front' : 'rear')
            : k < 7 ? 'side' : Math.abs(slope) > 0.42 ? (slope < 0 ? 'front' : 'rear') : 'top';
        for (const m of [1, -1]) {
            const v = [[i, k], [i + 1, k], [i + 1, k + 1], [i, k + 1]].map(([a, b]) => {
                const [x, y] = all[a].pts[b];
                const { z } = all[a];
                const n = normals[a][b];
                return push([x * m, y, z], [n.x * m, n.y, n.z], project(kind, view, x * m, y, z), 0);
            });
            if (m > 0) idx.push(v[0], v[2], v[1], v[0], v[3], v[2]);
            else idx.push(v[0], v[1], v[2], v[0], v[2], v[3]);
        }
    }

    // ---- fundo e caixas de roda escuras (2), peças pintadas (3) ----
    const solid = (g, part = 2) => {
        const base = pos.length / 3;
        const { position, normal } = g.attributes;
        for (let i = 0; i < position.count; i++) {
            push([position.getX(i), position.getY(i), position.getZ(i)], [normal.getX(i), normal.getY(i), normal.getZ(i)], [0, 0], part);
        }
        for (let i = 0; i < g.index.count; i++) idx.push(base + g.index.getX(i));
        g.dispose();
    };
    solid(new THREE.BoxGeometry(s.W * 0.8, s.belt - s.ground - 0.14, s.L * 0.9).translate(0, (s.belt + s.ground) / 2 - 0.04, 0));
    for (const k of [1, -1]) {
        if (isBus) solid(new THREE.BoxGeometry(0.1, 0.36, 0.16).translate(k * (hw + 0.16), 2.36, f + 0.1));
        else solid(new THREE.SphereGeometry(1, 7, 5).scale(0.095, 0.062, 0.07).translate(k * (hw + 0.055), s.belt + 0.09, f * 0.36), 3);
        if (kind === 'suv') solid(new THREE.BoxGeometry(0.035, 0.03, s.L * 0.38).translate(k * hw * 0.68, s.roof + 0.03, -f * 0.27));
    }
    if (isBus) solid(new THREE.BoxGeometry(1.6, 0.2, 3.2).translate(0, 3.2, -0.6), 3);

    // ---- rodas: banda (4), lateral do pneu (4) e disco do atlas (5) ----
    const seg = 16;
    for (const z of [zF, zR]) for (const k of [1, -1]) {
        const xo = k * (hw - (isBus ? 0.04 : 0.035));
        const xi = xo - k * (isBus ? 0.3 : 0.2);
        const ring = (x, r, nx, nr, part) => Array.from({ length: seg + 1 }, (_, i) => {
            const a = (i / seg) * Math.PI * 2;
            const c = Math.cos(a);
            const t = Math.sin(a);
            return push([x, s.r + t * r, z + c * r], [nx, t * nr, c * nr],
                [(WHEEL[0] + c * WHEEL[2]) / AW, 1 - (WHEEL[1] + t * WHEEL[2]) / AH], part);
        });
        const strip = (a, b) => {
            for (let i = 0; i < seg; i++) {
                if (k > 0) idx.push(a[i], b[i], a[i + 1], a[i + 1], b[i], b[i + 1]);
                else idx.push(a[i], a[i + 1], b[i], a[i + 1], b[i + 1], b[i]);
            }
        };
        strip(ring(xi, s.r, 0, 1, 4), ring(xo - k * 0.025, s.r, 0, 1, 4));
        strip(ring(xo - k * 0.025, s.r, k * 0.6, 0.8, 4), ring(xo, s.r * 0.88, k, 0.1, 4));
        strip(ring(xo, s.r * 0.88, k, 0.1, 4), ring(xo - k * 0.012, s.r * 0.7, k, -0.2, 4));
        const outer = ring(xo - k * 0.012, s.r * 0.71, k, 0, 5);
        const c = push([xo - k * 0.035, s.r, z], [k, 0, 0], [WHEEL[0] / AW, 1 - WHEEL[1] / AH], 5);
        for (let i = 0; i < seg; i++) idx.push(...(k > 0 ? [c, outer[i + 1], outer[i]] : [c, outer[i], outer[i + 1]]));
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aCar', new THREE.Float32BufferAttribute(car, 4));
    g.setIndex(idx);
    return { geometry: g, L: s.L, W: s.W, r: s.r };
}

/** Pintura, vidro, borracha e luzes no mesmo material (Standard, sem a camada extra do Physical). */
/**
 * O que se vê pelo vidro. A cabine não tem malha: o raio que entra é seguido no espaço do carro.
 *   Gente: volume contínuo (tronco, ombros, pescoço, rosto, cabelo, braços) achado por passos de distância dentro
 *   de uma esfera de 0,62 m em volta de cada lugar, com normal e luz; roupa, pele e cabelo saem do sorteio do carro.
 *   Bancos, painel e volante: caixas arredondadas e um anel, pelo mesmo caminho. Onde nada barra, vê-se a rua do
 *   outro lado. O carro do visitante (`vCrew` = 0,5) leva a camisa listrada dele.
 */
const CABIN = `
varying vec3 vEye;
flat varying float vCrew;
float draw1(float n) { return fract(sin(n * 91.7 + vCrew * 437.3) * 4375.85); }
vec3 cloth3(float k) {
    return k < 0.2 ? vec3(0.62, 0.6, 0.56) : k < 0.36 ? vec3(0.05, 0.1, 0.24) : k < 0.5 ? vec3(0.4, 0.06, 0.05) : k < 0.64 ? vec3(0.035) : k < 0.78 ? vec3(0.07, 0.22, 0.16) : k < 0.9 ? vec3(0.24, 0.33, 0.45) : vec3(0.55, 0.38, 0.1);
}
vec3 skin3(float k) { return k < 0.3 ? vec3(0.15, 0.075, 0.045) : k < 0.65 ? vec3(0.36, 0.2, 0.125) : vec3(0.58, 0.36, 0.26); }
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float rod(vec3 p, vec3 a, vec3 b, float r0, float r1) {
    vec3 q = p - a, e = b - a;
    float h = clamp(dot(q, e) / dot(e, e), 0.0, 1.0);
    return length(q - e * h) - mix(r0, r1, h);
}
float egg(vec3 p, vec3 r) { float k = length(p / r); return k < 0.001 ? -min(r.x, min(r.y, r.z)) : k * (k - 1.0) / length(p / (r * r)); }
float slab(vec3 p, vec3 b, float r) { vec3 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - r; }
/** Distância até a pessoa sentada; origem no peito. \`w\`: 1 dirige, 0 mãos no colo. Material em \`m\`: 1 roupa, 2 pele, 3 cabelo. */
float person(vec3 p, float w, float who, out float m) {
    float long3 = step(0.5, who);
    float trunk = smin(egg(p - vec3(0.0, -0.06, -0.03), vec3(0.165, 0.3, 0.115)), rod(vec3(abs(p.x), p.yz), vec3(0.0, 0.17, -0.03), vec3(0.155, 0.155, -0.02), 0.075, 0.058), 0.09);
    float legs = rod(vec3(abs(p.x), p.yz), vec3(0.09, -0.3, 0.0), vec3(0.11, -0.27, 0.42), 0.085, 0.065);
    vec3 a = vec3(abs(p.x), p.yz);
    vec3 elbow = mix(vec3(0.225, -0.13, 0.06), vec3(0.235, -0.06, 0.17), w);
    vec3 hand = mix(vec3(0.07, -0.2, 0.25), vec3(0.15, 0.07, 0.405), w);
    float upper = rod(a, vec3(0.175, 0.14, -0.02), elbow, 0.052, 0.04);
    float fore = smin(rod(a, elbow, hand, 0.038, 0.027), egg(a - hand, vec3(0.034, 0.042, 0.04)), 0.03);
    float cloth = min(smin(trunk, upper, 0.05), legs);
    vec3 h = p - vec3(0.0, 0.415, 0.015);
    float face = smin(egg(h, vec3(0.073, 0.1, 0.09)), egg(h - vec3(0.0, -0.05, 0.03), vec3(0.052, 0.058, 0.058)), 0.05);
    face = smin(face, rod(h, vec3(0.0, 0.01, 0.092), vec3(0.0, -0.018, 0.106), 0.007, 0.013), 0.018);
    face = min(face, egg(vec3(abs(h.x), h.yz) - vec3(0.076, -0.006, -0.004), vec3(0.012, 0.028, 0.018)));
    float neck = rod(p, vec3(0.0, 0.17, -0.025), vec3(0.0, 0.35, 0.0), 0.055, 0.048);
    float skin = min(smin(face, neck, 0.03), fore);
    float hair = max(egg(h - vec3(0.0, 0.018, -0.012), vec3(0.083, 0.106, 0.098)), -(egg(h - vec3(0.0, -0.045, 0.085), vec3(0.078, 0.085, 0.075))));
    hair = max(hair, -0.035 - 0.05 * long3 - h.y + max(0.0, h.z) * 1.5);
    if (long3 > 0.5) hair = smin(hair, egg(h - vec3(0.0, -0.1, -0.055), vec3(0.088, 0.14, 0.05)), 0.04);
    m = cloth < skin && cloth < hair ? 1.0 : skin < hair ? 2.0 : 3.0;
    return min(cloth, min(skin, hair));
}
vec3 dress(vec3 p, vec3 n, float m, float w, float seed) {
    vec3 h = p - vec3(0.0, 0.415, 0.015);
    vec3 col = vSkin > 0.5 ? vec3(0.02, 0.045, 0.13) : cloth3(draw1(seed + 11.0));
    if (m > 2.5) col = draw1(seed + 4.0) < 0.14 ? vec3(0.32, 0.31, 0.3) : draw1(seed + 4.0) < 0.34 ? vec3(0.12, 0.06, 0.03) : vec3(0.02, 0.015, 0.012);
    else if (m > 1.5) {
        col = skin3(abs(vCrew - 0.5) < 0.001 ? 0.8 : draw1(seed + 13.0));
        vec2 e = vec2(abs(h.x) - 0.031, h.y - 0.012);
        if (h.z > 0.05) {
            if (draw1(seed + 9.0) < 0.3) { if (length(e / vec2(0.027, 0.019)) < 1.0 || (abs(h.y - 0.017) < 0.004 && abs(h.x) < 0.03)) return vec3(0.006); }
            else if (length(e / vec2(0.014, 0.0075)) < 1.0) col = abs(e.x) < 0.006 ? vec3(0.02) : vec3(0.6);
            if (length((e - vec2(0.0, 0.022)) / vec2(0.02, 0.004)) < 1.0) col *= 0.25;
            if (length((h.xy - vec2(0.0, -0.057)) / vec2(0.024, 0.005)) < 1.0) col *= vec3(0.75, 0.42, 0.4);
        }
    } else {
        if (abs(vCrew - 0.5) < 0.001 && w > 0.5) col = fract(p.x * 16.0 + 0.25) < 0.5 ? vec3(0.7) : vec3(0.02);
        if (p.y < -0.19) col = vec3(0.03, 0.045, 0.08);
        // cinto de segurança, do ombro de fora ao quadril de dentro
        if (vCar.z < 0.46 && n.z > 0.1 && abs(p.x * 0.78 - p.y * 0.62 + 0.03) < 0.024 && p.y > -0.2) col = vec3(0.018);
    }
    return col * (0.42 + 0.72 * max(0.0, dot(n, normalize(vec3(0.35, 0.75, 0.55)))));
}
/** Pessoa em \`at\` ao longo do raio: cor em rgb, distância em a (1e3 = não pega). */
vec4 seated(vec3 o, vec3 d, vec3 at, float w, float seed) {
    vec3 q = o - at - vec3(0.0, 0.1, 0.1);
    float b = dot(q, d), c = dot(q, q) - 0.38;
    float k = b * b - c;
    if (k < 0.0) return vec4(0.0, 0.0, 0.0, 1e3);
    float t = max(0.0, -b - sqrt(k)), end = -b + sqrt(k), m = 0.0, who = draw1(seed + 21.0);
    for (int i = 0; i < CABIN_STEPS; i++) {
        float h = person(o + d * t - at, w, who, m);
        if (h < 0.003) {
            vec3 p = o + d * t - at;
            vec2 e = vec2(0.006, 0.0);
            float z;
            vec3 n = normalize(vec3(person(p + e.xyy, w, who, z), person(p + e.yxy, w, who, z), person(p + e.yyx, w, who, z)) - h);
            return vec4(dress(p, n, m, w, seed), t);
        }
        t += h;
        if (t > end) break;
    }
    return vec4(0.0, 0.0, 0.0, 1e3);
}
/** Caixa cheia: distância de entrada ou 1e3; \`n\` = normal. */
float crate(vec3 o, vec3 d, vec3 c, vec3 b, out vec3 n) {
    vec3 m = 1.0 / (abs(d) + 1e-5) * sign(d + 1e-7), q = m * (o - c), k = abs(m) * b;
    vec3 a = -q - k, z = -q + k;
    float t = max(max(a.x, a.y), a.z), u = min(min(z.x, z.y), z.z);
    if (t > u || u < 0.0) return 1e3;
    n = -sign(d) * step(a.yzx, a) * step(a.zxy, a);
    return max(t, 0.0);
}
/** Cor do que o raio encontra na cabine. */
vec3 cabin(vec3 o, vec3 d, bool bus) {
    // o fundo é a rua pelo vidro do outro lado; abaixo do peitoril e acima do teto, forro
    float wide = bus ? 1.2 : 0.74;
    float exitX = (sign(d.x) * wide - o.x) / (abs(d.x) < 1e-4 ? 1e-4 : d.x);
    float exitZ = ((d.z > 0.0 ? (bus ? 5.6 : 0.95) : (bus ? -5.6 : -1.75)) - o.z) / (abs(d.z) < 1e-4 ? 1e-4 : d.z);
    vec3 out3 = o + d * min(exitX, exitZ);
    float lift = vCar.z > 0.4 ? 0.17 : 0.0;
    float sill = bus ? 1.45 : 0.95 + lift, roof = bus ? 2.55 : 1.4 + lift;
    float open = smoothstep(sill, sill + 0.03, out3.y) * smoothstep(roof, roof - 0.04, out3.y);
    if (exitX < exitZ) open *= smoothstep(0.03, 0.05, abs(out3.z - (bus ? floor(out3.z / 1.4 + 0.5) * 1.4 : out3.z > -0.75 ? -0.35 : -1.2)));
    vec3 col = mix(vec3(0.022, 0.024, 0.026), mix(vec3(0.2, 0.21, 0.2), vec3(0.5, 0.58, 0.66), smoothstep(sill, roof, out3.y + d.y * 2.0)) * (1.0 - 0.94 * uNight), open);
    float best = 40.0, t;
    vec3 n;
    vec4 hit;
    if (bus) {
        float side = o.x > 0.0 ? 1.0 : -1.0;
        for (int j = 0; j < 2; j++) {
            float x = (j == 0 ? side : -side) * 0.72;
            float at = (x - o.x) / (abs(d.x) < 0.02 ? 0.02 * sign(d.x + 1e-6) : d.x);
            if (at < 0.0) continue;
            float z = o.z + d.z * at;
            float row = floor(z / 0.8), zc = (row + 0.5) * 0.8;
            if (zc > 4.4 || zc < -5.2) continue;
            t = crate(o, d, vec3(x, 1.38, zc - 0.24), vec3(0.24, 0.42, 0.05), n);
            if (t < best) { best = t; col = vec3(0.03, 0.07, 0.19) * (0.6 + 0.5 * abs(n.z)); }
            if (vCrew > 0.0 && draw1(row + x * 40.0) < 0.55) {
                hit = seated(o, d, vec3(x, 1.45, zc), 0.0, row * 3.0 + x * 7.0);
                if (hit.a < best) { best = hit.a; col = hit.rgb; }
            }
        }
        if (vCrew > 0.0) {
            hit = seated(o, d, vec3(0.62, 1.62, 4.95), 1.0, 0.0);
            if (hit.a < best) col = hit.rgb;
        }
        return col;
    }
    // painel, volante e console
    t = crate(o, d, vec3(0.0, 0.74 + lift, 0.72), vec3(0.72, 0.13, 0.22), n);
    if (t < best) { best = t; vec3 p = o + d * t; col = vec3(0.03) * (0.6 + 0.8 * n.y); if (n.z < -0.5 && abs(p.x) < 0.13 && p.y > 0.76 + lift) col = vec3(0.02, 0.05, 0.08); }
    {
        vec3 c = vec3(0.35, 0.91 + lift, 0.36), up = normalize(vec3(0.0, 0.42, -0.9));
        t = dot(c - o, up) / dot(d, up);
        vec3 p = o + d * t - c;
        float r = length(p);
        if (t > 0.0 && t < best && (abs(r - 0.185) < 0.015 || (r < 0.18 && (abs(p.y + 0.01) < 0.016 || r < 0.055)))) { best = t; col = vec3(0.018); }
    }
    for (int i = 0; i < 4; i++) {
        float s = mod(float(i), 2.0) < 0.5 ? 1.0 : -1.0;
        vec3 at = vec3(s * 0.35, 0.86 + lift, i > 1 ? -1.02 : -0.1);
        t = crate(o, d, at + vec3(0.0, -0.05, -0.21), vec3(0.225, 0.33, 0.065), n);
        if (t < best) { best = t; col = vec3(0.05, 0.05, 0.054) * (0.5 + 0.6 * n.y + 0.45 * abs(n.z)); }
        t = crate(o, d, at + vec3(0.0, 0.37, -0.225), vec3(0.12, 0.08, 0.045), n);
        if (t < best) { best = t; col = vec3(0.045) * (0.5 + 0.6 * n.y + 0.45 * abs(n.z)); }
        bool here = vCrew > 0.0 && (i == 0 || (abs(vCrew - 0.5) > 0.001 && ((i == 1 && (vSkin > 0.5 || draw1(2.0) < 0.42)) || (i > 1 && draw1(float(i) + 5.0) < 0.14))));
        if (!here) continue;
        hit = seated(o, d, at, i == 0 ? 1.0 : 0.0, float(i) * 3.0);
        if (hit.a < best) { best = hit.a; col = hit.rgb; }
    }
    return col;
}`;

/** `low`: menos passos na cabine. */
export function carMaterial(low = false) {
    const material = new THREE.MeshStandardMaterial({ map: atlas(), roughness: 0.24, metalness: 0.3, envMapIntensity: 1.25 });
    material.name = 'orlaCars';
    const hub = '(vCar.z - (vCar.z > 0.5 ? 0.08 : 0.055))';
    material.onBeforeCompile = (sh) => {
        sh.uniforms.uNight = night;
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nattribute vec4 aCar;\nattribute float aCrew;\nattribute vec4 aDrive;\nattribute float aSkin;\nflat varying float vSkin;\nvarying vec3 vEye;\nflat varying float vCrew;\nvarying vec4 vCar;\nvarying vec3 vBody;')
            .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
                vCar = aCar;
                vBody = position;
                vCrew = aCrew;
                vSkin = aSkin;
                vEye = transpose(mat3(instanceMatrix)) * (cameraPosition - instanceMatrix[3].xyz);
                float axle = position.z > 0.0 ? aCar.x : aCar.y;
                float radius = ${hub};
                mat2 spin = mat2(1.0);
                if (aCar.w > 3.5) {
                    float turn = -aDrive.x / radius;
                    spin = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
                    objectNormal.zy = spin * objectNormal.zy;
                }`)
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                if (aCar.w > 3.5) {
                    transformed.zy = vec2(axle, radius) + spin * (transformed.zy - vec2(axle, radius));
                    if (position.z > 0.0) {
                        vec2 hubAt = vec2(sign(position.x) * (aCar.z > 0.5 ? 1.07 : 0.77), axle);
                        float cs = cos(aDrive.y), sn = sin(aDrive.y);
                        vec2 d = transformed.xz - hubAt;
                        transformed.xz = hubAt + vec2(d.x * cs + d.y * sn, d.y * cs - d.x * sn);
                    }
                } else {
                    float bend = position.z > 0.0 ? aDrive.z * smoothstep(0.35, 1.25, position.z / aCar.x) : aDrive.w * smoothstep(0.35, 1.25, position.z / aCar.y);
                    float crumple = sin(position.x * 7.3 + position.y * 5.1) * cos(position.y * 9.0 - position.x * 3.7);
                    transformed.z -= sign(position.z) * bend * (0.13 + 0.09 * crumple);
                    transformed.y -= bend * 0.05 * (0.4 + crumple) * step(0.5, position.y);
                }`);
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>\nflat varying float vSkin;\nvarying vec4 vCar;\nvarying vec3 vBody;\nvec4 carMask;\nfloat carGloss;\nuniform float uNight;\n#define CABIN_STEPS ${low ? 16 : 30}\n${CABIN}`)
            .replace('#include <map_fragment>', 'carMask = texture2D(map, vMapUv);\ncarGloss = 0.0;')
            .replace('#include <color_fragment>', `
                vec3 paint = diffuseColor.rgb;
                #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA) || defined(USE_INSTANCING_COLOR)
                    paint *= vColor.rgb;
                #endif
                if (vCar.w < 0.5) {
                    // arco de roda recortado e sua sombra na lataria
                    vec2 a = vec2(vBody.z - (vBody.z > 0.0 ? vCar.x : vCar.y), vBody.y - ${hub});
                    float arch = length(a) - vCar.z;
                    if (arch < 0.0) discard;
                    // faixa azul da frota municipal
                    if (vCar.z > 0.5) paint = mix(paint, vec3(0.012, 0.13, 0.34), step(0.72, vBody.y) * step(vBody.y, 1.28));
                    // Guarda Municipal: faixa azul com filete amarelo
                    if (vSkin > 0.5) {
                        paint = mix(paint, vec3(0.012, 0.09, 0.34), step(0.5, vBody.y) * step(vBody.y, 0.79 + 0.06 * vBody.z));
                        paint = mix(paint, vec3(0.9, 0.62, 0.03), step(0.79 + 0.06 * vBody.z, vBody.y) * step(vBody.y, 0.825 + 0.06 * vBody.z));
                    }
                    vec3 other = mix(vec3(carMask.a * carMask.a), carMask.g > 0.3 ? cabin(vBody, normalize(vBody - vEye), vCar.z > 0.5) * 0.62 : vec3(0.014, 0.022, 0.026), carMask.g);
                    other = mix(other, vBody.z > 0.0 ? vec3(0.8, 0.84, 0.88) : vec3(0.42, 0.012, 0.01), carMask.b);
                    diffuseColor.rgb = mix(other, paint * mix(1.0, carMask.a, 0.6), carMask.r);
                    diffuseColor.rgb *= mix(0.55, 1.0, smoothstep(0.15, 0.75, vBody.y)) * (0.5 + 0.5 * smoothstep(-0.02, 0.018, arch));
                    carGloss = max(carMask.r, max(carMask.g, carMask.b));
                } else if (vCar.w < 2.5) {
                    diffuseColor.rgb = vec3(0.006);
                    carMask = vec4(0.0);
                } else if (vCar.w < 3.5) {
                    diffuseColor.rgb = paint;
                    carGloss = 1.0;
                    carMask = vec4(1.0, 0.0, 0.0, 1.0);
                } else if (vCar.w < 4.5) {
                    diffuseColor.rgb = vec3(0.016);
                    carMask = vec4(0.0);
                } else {
                    diffuseColor.rgb = vec3(carMask.a * carMask.a);
                    carGloss = carMask.a;
                    carMask = vec4(0.0);
                }`)
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.85, mix(roughness, 0.05, carMask.g), carGloss);')
            .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vCar.w > 4.5 ? 0.8 * carGloss : metalness * carMask.r;')
            .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
                material.specularColorBlended = mix(material.specularColorBlended, vec3(0.1, 0.11, 0.115), carMask.g);
                material.specularColor = mix(material.specularColor, vec3(0.1, 0.11, 0.115), carMask.g);`)
            .replace('#include <emissivemap_fragment>', `
                if (vCar.w < 0.5) {
                    bool board = vCar.z > 0.5 && vBody.y > 2.0;
                    vec3 glow = vBody.z < 0.0 ? vec3(3.4, 0.12, 0.05) : board ? vec3(2.4, 1.05, 0.12) : vec3(6.4, 5.8, 4.8);
                    totalEmissiveRadiance += glow * carMask.b * (board ? 0.35 + uNight : uNight);
                    // salão do ônibus aceso; no carro, só o brilho do painel
                    totalEmissiveRadiance += carMask.g * uNight * (vCar.z > 0.5 ? vec3(0.62, 0.64, 0.6) : vec3(0.012, 0.014, 0.018));
                }`);
    };
    material.customProgramCacheKey = () => `orlaCars${low ? 'Low' : ''}`;
    return material;
}

/**
 * Carrocerias da avenida: hatch, sedã, SUV, ônibus municipal, picape, esportivo, conversível e
 * jipe. Motos e scooters usam o mesmo material com a malha de motos.js.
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
 * Na luz, A é o brilho da peça: 0,1 = fundo escuro do farol, 1 = projetor e filete.
 *
 * Arco de roda: recorte circular no fragmento, |(z, y) − eixo| < R. A roda gira pela posição
 * do carro no mundo, ângulo = x / raio, então nada precisa ser animado na CPU.
 *
 * Interior: o vidro é uma face pintada; o raio do olho segue por dentro da cabine e encontra
 * bancos (elipsoides), motorista e passageiros (fotos de tripulacao.js). `aCrew.x` por
 * instância: 0 = estacionado e vazio, 0 a 1 = semente que decide quem vai junto, 1,1 a 1,7 = prefixo da patrulha,
 * 2 = jogador, 3 = jogador e passageiro.
 * Os outros três canais guardam os amassados da frente e de trás, placa e seta (2 = pisca-alerta).
 * No ônibus a projeção lateral escolhe uma fileira a cada 0,8 m. A partir de 38 m basta o fundo do salão.
 *
 * O raio do arco também identifica o porte no shader: < 0,36 moto · 0,383 esportivo · 0,387
 * conversível · > 0,4 cabine alta · > 0,5 ônibus. No conversível a cabine aberta é uma redoma
 * invisível: o raio que não acha banco nem gente é descartado e mostra o que está atrás.
 *
 * ~1 mil triângulos por carro, um material, um desenho por carroceria.
 */
import * as THREE from 'three';
import { clamp, lerp, smoothstep } from '../../shared/gfx/core.js';
import { night } from './lights.js';
import { badge } from './giroflex.js';
import { FROTA, TAXI_PAINT } from './frota.js';
import { FRONT, REAR, PUNCTURES, sidePane } from './tiros.js';
import { MOTOS, motoGeometry } from './motos.js';

// Amostras do mesmo céu da cena. O reflexo de baixa frequência não precisa
// renderizar seis vistas do mundo nem fazer leituras de tela por carro.
const horizon = { value: new THREE.Color(0xb0cddd) };
const zenith = { value: new THREE.Color(0x548aba) };
/** Fotos da tripulação e o lado da célula em pixels; 0 = ainda não fotografada (tripulacao.js). */
export const crewSheet = { map: { value: null }, cell: { value: 0 } };
export function vehicleSky(sky) {
    horizon.value = sky.horizonColor;
    zenith.value = sky.zenithColor;
}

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
    },
    picape: {
        L: 4.95, W: 1.86, ground: 0.27, belt: 1.02, roof: 1.68, r: 0.37, front: 0.86, rear: 1.02,
        cab: [-0.4, 0.42], bed: -0.46, wheel: 1,
        top: [[-1, 0.98], [-0.99, 1.07], [-0.97, 1.09], [-0.5, 1.09], [-0.46, 1.11], [-0.38, 1.58], [-0.33, 1.655], [-0.24, 1.68], [0.06, 1.67], [0.16, 1.62], [0.42, 1.13], [0.48, 1.09], [0.86, 1.03], [0.965, 0.88], [1, 0.68]]
    },
    esportivo: {
        L: 4.42, W: 1.88, ground: 0.14, belt: 0.81, roof: 1.25, r: 0.328, front: 0.86, rear: 0.86,
        cab: [-0.62, 0.4], wheel: 1, two: true, sill: 0.93,
        top: [[-1, 0.72], [-0.985, 0.9], [-0.95, 0.945], [-0.86, 0.93], [-0.7, 0.98], [-0.4, 1.18], [-0.2, 1.245], [-0.02, 1.25], [0.08, 1.225], [0.45, 0.87], [0.52, 0.84], [0.82, 0.735], [0.95, 0.62], [1, 0.48]]
    },
    conversivel: {
        L: 4.3, W: 1.82, ground: 0.15, belt: 0.83, roof: 1.3, r: 0.332, front: 0.84, rear: 0.84,
        cab: [-0.44, 0.3], wheel: 1, two: true, open: true,
        top: [[-1, 0.72], [-0.985, 0.88], [-0.93, 0.925], [-0.6, 0.94], [-0.5, 0.91], [-0.42, 0.872], [0.3, 0.872], [0.42, 0.9], [0.52, 0.87], [0.84, 0.77], [0.955, 0.64], [1, 0.5]]
    },
    jipe: {
        L: 4.0, W: 1.84, ground: 0.3, belt: 1.02, roof: 1.84, r: 0.4, front: 0.68, rear: 0.7,
        cab: [-0.88, 0.32], boxy: true,
        top: [[-1, 1.0], [-0.99, 1.24], [-0.975, 1.76], [-0.94, 1.83], [-0.5, 1.845], [0.1, 1.84], [0.2, 1.79], [0.35, 1.14], [0.4, 1.09], [0.9, 1.05], [0.97, 1.0], [1, 0.74]]
    }
};
export const CAR_KINDS = FROTA.map((k) => k.id);
/** Medidas dos eixos e da cabine, sem criar outra malha. */
export const carSpecs = (kind) => SPECS[CAR_KINDS[kind]] ?? MOTOS[CAR_KINDS[kind]];
/** Tipos com carroceria pintada no atlas. */
const BODIES = Object.keys(SPECS);

const curve = (pts, z) => {
    let i = 0;
    while (i < pts.length - 2 && pts[i + 1][0] < z) i++;
    const [a, b] = [pts[i], pts[i + 1]];
    return lerp(a[1], b[1], clamp((z - a[0]) / (b[0] - a[0]), 0, 1));
};

// ---------- atlas ----------
// Medidas em unidades; a textura tem FINE pixels por unidade.
const AW = 1024;
const AH = 2048;
const FINE = globalThis.matchMedia?.('(pointer: coarse)').matches ? 1.25 : 2;
const ROWH = 256;
// centro e raio (px) das rodas, na coluna livre entre a lateral e a frente: liga comum e a de raios finos
const WHEELS = [[608, 40, 28], [608, 1990, 28]];
/** Retângulo (px) de cada projeção: lateral, frente e traseira por carroceria. */
const slot = (kind, view) => {
    const index = BODIES.indexOf(kind);
    const row = index * ROWH;
    if (view === 'side') return [2, row + 2, 572, 252];
    if (view === 'front') return [642, row + 2, 188, 252];
    if (view === 'rear') return [834, row + 2, 188, 252];
    if (view === 'top' && kind !== 'bus') return [577, (index < 3 ? 334 : 1026 - 4 * 230) + index * 230, 60, 226];
    return [2, row + 2, 4, 4];
};
const project = (kind, view, x, y, z) => {
    const s = SPECS[kind];
    const [px, py, w, h] = slot(kind, view);
    const v = view === 'top' ? z / s.L + 0.5 : clamp(y / (s.roof + 0.12), 0, 1);
    const u = view === 'side' ? z / s.L + 0.5 : (view === 'rear' ? -x : x) / (s.W + 0.1) + 0.5;
    return [(px + clamp(u, 0, 1) * w) / AW, 1 - (py + (1 - v) * h) / AH];
};

let sheet = null;
function atlas() {
    if (sheet) return sheet;
    const make = () => {
        const c = Object.assign(document.createElement('canvas'), { width: AW * FINE, height: AH * FINE }).getContext('2d', { willReadFrequently: true });
        c.scale(FINE, FINE);
        return c;
    };
    const mask = make();
    const grey = make();
    mask.fillStyle = '#f00';
    mask.fillRect(0, 0, AW, AH);
    grey.fillStyle = '#fff';
    grey.fillRect(0, 0, AW, AH);
    const M = { paint: '#f00', glass: '#0f0', lamp: '#00f', plate: '#f0f', none: '#000' };
    /** Pincel em metros do carro. m = máscara (tinta, vidro, luz, nada), g = cinza 0–1. */
    const brush = (kind, view) => {
        const s = SPECS[kind];
        const [px, py, w, h] = slot(kind, view);
        const wide = view === 'side' ? s.L : s.W + 0.1;
        // De cima, o segundo eixo é o comprimento, com o zero no centro do carro.
        const at = (a, y) => [px + (a / wide + 0.5) * w, py + (1 - (view === 'top' ? y / s.L + 0.5 : y / (s.roof + 0.12))) * h];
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
            line: (m, g, pts, t) => each(m, g, (c) => { path(c, pts, false); c.lineWidth = Math.max(0.6, (t * w) / wide); c.stroke(); }),
            rect: (m, g, a, y, bw, bh) => each(m, g, (c) => {
                const [x0, y0] = at(a - bw / 2, y + bh / 2);
                const [x1, y1] = at(a + bw / 2, y - bh / 2);
                c.beginPath();
                c.roundRect(x0, y0, x1 - x0, y1 - y0, Math.min(3, (y1 - y0) * 0.3));
                c.fill();
            }),
            oval: (m, g, a, y, bw, bh, t = 0) => each(m, g, (c) => {
                const [x, cy] = at(a, y);
                const [x1, y1] = at(a + bw / 2, y - bh / 2);
                c.beginPath();
                c.ellipse(x, cy, x1 - x, y1 - cy, 0, 0, Math.PI * 2);
                if (!t) return c.fill();
                c.lineWidth = (t * w) / wide;
                c.stroke();
            }),
            // o atlas estica cada vista num eixo: a letra é desenhada em metros e cabe em `fit`
            text: (g, str, a, y, size, fit, m = 'none') => each(m, g, (c) => {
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

    for (const kind of BODIES) {
        if (kind === 'bus') continue;
        const s = SPECS[kind];
        const f = s.L / 2;
        const sedan = kind === 'sedan';
        const top = (z) => curve(s.top, z / f);
        const side = brush(kind, 'side');
        // moldura preta e vidros: o contorno segue o perfil do teto
        // tampa ou caçamba atrás da cabine: o vidro traseiro começa mais alto que a cintura
        const deck = sedan || s.two || s.bed;
        const z0 = (s.cab?.[0] ?? (sedan ? -0.6 : -0.86)) * f;
        const z1 = (s.cab?.[1] ?? 0.44) * f;
        const dlo = [[z1 + 0.05, s.belt + 0.03]];
        for (let i = 16; i >= 0; i--) {
            const z = lerp(z0, z1, i / 16);
            dlo.push([z, Math.max(s.belt + 0.03, top(z) - 0.1)]);
        }
        dlo.push([z0 - 0.04, s.belt + 0.1], [z0 + 0.08, s.belt + 0.03]);
        if (!s.open) {
            side.poly('none', 0.03, dlo, 0.014);
            side.poly('glass', 0.1, dlo);
        }
        const post = (z, w) => side.poly('none', 0.03, [[z - w, s.belt], [z + w, s.belt], [z + w - 0.05, s.roof], [z - w - 0.05, s.roof]]);
        const mid = 0.02 * f;
        if (s.two) { if (!s.open) post(-0.21 * f, 0.05); }
        else {
            post(mid, 0.045);
            post((sedan ? -0.48 : s.bed ? -0.36 : -0.52) * f, 0.03);
        }
        side.line('none', sedan ? 0.62 : 0.05, [[z0 + 0.06, s.belt + 0.018], [z1 + 0.05, s.belt + 0.018]], 0.02);
        // vãos das portas, maçanetas, friso e soleira
        const dz = (s.two ? -0.24 : s.bed ? -0.36 : sedan ? -0.5 : -0.54) * f;
        if (s.two) side.line('none', 0.05, [[0.42 * f, s.belt - 0.02], [0.43 * f, s.belt - 0.2], [0.4 * f, s.ground + 0.14], [dz + 0.12, s.ground + 0.14], [dz + 0.02, s.belt - 0.2], [dz, s.belt]], 0.011);
        else side.line('none', 0.05, [[0.43 * f, s.belt - 0.02], [0.45 * f, s.belt - 0.2], [0.42 * f, s.ground + 0.17], [dz + 0.42, s.ground + 0.17], [dz + 0.12, s.ground + 0.42], [dz, s.belt - 0.12], [dz + 0.02, s.belt]], 0.011);
        if (!s.two) side.line('none', 0.05, [[mid, s.belt], [mid - 0.01, s.belt - 0.3], [mid + 0.02, s.ground + 0.17]], 0.011);
        if (s.bed) side.line('none', 0.05, [[s.bed * f, s.ground + 0.2], [s.bed * f, 1.08]], 0.014);
        for (const z of s.two ? [dz + 0.2] : [mid + 0.16, dz + 0.2]) {
            side.rect('paint', 0.18, z, s.belt - 0.1, 0.2, 0.055);
            side.rect('paint', 1, z, s.belt - 0.09, 0.19, 0.026);
        }
        side.line('paint', 0.62, [[-0.8 * f, s.belt - 0.2], [0.8 * f, s.belt - 0.235]], 0.01);
        side.oval('none', 0.05, s.two ? -0.74 * f : dz - 0.16, s.belt - 0.16, 0.15, 0.15, 0.009);
        side.line('paint', 0.8, [[-0.86 * f, s.belt - 0.13], [0.84 * f, s.belt - 0.17]], 0.012);
        side.rect('none', 0.06, 0, s.ground + 0.04, s.L * 0.56, s.ground > 0.22 ? 0.14 : 0.07);
        // faróis e lanternas dobram na lateral
        // O conjunto cabe abaixo da quina do capô, onde acaba a projeção frontal.
        const nose = s.top.at(-2)[1];
        const hy = Math.min(top(f * 0.93) - 0.12, nose - 0.1);
        const ty = s.belt - 0.03;
        side.poly('none', 0.03, [[f, hy + 0.07], [f - 0.32, hy + 0.095], [f - 0.2, hy - 0.065], [f, hy - 0.085]]);
        side.poly('lamp', 0.24, [[f, hy + 0.055], [f - 0.3, hy + 0.085], [f - 0.2, hy - 0.05], [f, hy - 0.07]]);
        side.line('lamp', 1, [[f, hy - 0.052], [f - 0.2, hy - 0.034], [f - 0.27, hy + 0.066]], 0.014);
        side.poly('lamp', 0.5, [[-f, ty + 0.09], [-f + 0.26, ty + 0.05], [-f + 0.2, ty - 0.08], [-f, ty - 0.09]]);
        side.line('lamp', 0.95, [[-f, ty + 0.055], [-f + 0.2, ty + 0.03]], 0.016);
        side.line('lamp', 0.16, [[-f, ty + 0.012], [-f + 0.2, ty - 0.006]], 0.012);
        for (const z of [f - 0.44, -f + 0.42]) side.rect('none', 0.3, z, s.ground + 0.34, 0.08, 0.026);

        const face = brush(kind, 'front');
        const hw = s.W / 2;
        const cowl = curve(s.top, s.boxy ? 0.4 : 0.52);
        const crest = s.roof - 0.055;
        face.poly('none', 0.03, [[-hw * 0.83, cowl], [hw * 0.83, cowl], [hw * 0.665, crest + 0.01], [-hw * 0.665, crest + 0.01]], 0.012);
        face.poly('glass', 0.1, [[-hw * 0.81, cowl + 0.035], [hw * 0.81, cowl + 0.035], [hw * 0.65, crest], [-hw * 0.65, crest]]);
        face.rect('none', 0.04, 0, crest - 0.05, 0.17, 0.06);
        // vão do capô, rente à quina
        face.line('none', 0.05, [[-hw * 0.8, nose + 0.012], [0, nose + 0.024], [hw * 0.8, nose + 0.012]], 0.01);
        for (const k of [1, -1]) {
            face.line('none', 0.02, [[k * 0.42, cowl + 0.03], [k * 0.42 - 0.44, cowl + 0.07]], 0.014);
            face.poly('none', 0.03, [[k * hw * 0.99, hy + 0.085], [k * hw * 0.52, hy + 0.05], [k * hw * 0.55, hy - 0.075], [k * hw * 0.99, hy - 0.09]]);
            // farol: fundo escuro, refletor, dois projetores com aro e filete diurno
            face.poly('lamp', 0.24, [[k * hw * 0.98, hy + 0.072], [k * hw * 0.55, hy + 0.038], [k * hw * 0.575, hy - 0.062], [k * hw * 0.98, hy - 0.075]]);
            for (const [u, size] of [[0.84, 0.098], [0.68, 0.078]]) {
                face.oval('lamp', 0.62, k * hw * u, hy + 0.004, size * 1.12, size * 1.12);
                face.oval('lamp', 0.12, k * hw * u, hy + 0.004, size * 0.94, size * 0.94);
                face.oval('lamp', 0.9, k * hw * u, hy + 0.004, size * 0.74, size * 0.74);
                face.oval('lamp', 1, k * hw * u - 0.008, hy + 0.012, size * 0.3, size * 0.3);
            }
            face.line('lamp', 1, [[k * hw * 0.59, hy - 0.052], [k * hw * 0.97, hy - 0.06]], 0.013);
            face.poly('none', 0.05, [[k * hw * 0.96, s.ground + 0.26], [k * hw * 0.7, s.ground + 0.24], [k * hw * 0.72, s.ground + 0.1], [k * hw * 0.94, s.ground + 0.12]]);
            face.oval('none', 0.5, k * hw * 0.83, s.ground + 0.18, 0.1, 0.1);
            face.oval('lamp', 0.5, k * hw * 0.83, s.ground + 0.18, 0.08, 0.08);
        }
        // grade com moldura cromada, aletas e emblema liso
        const grille = [[-hw * 0.49, hy + 0.048], [hw * 0.49, hy + 0.048], [hw * 0.43, hy - 0.105], [-hw * 0.43, hy - 0.105]];
        face.poly('none', 0.7, grille, 0.012);
        face.poly('none', 0.03, grille, 0.002);
        for (let i = 0; i < 5; i++) face.line('none', 0.3, [[-hw * (0.47 - i * 0.01), hy + 0.026 - i * 0.028], [hw * (0.47 - i * 0.01), hy + 0.026 - i * 0.028]], 0.007);
        face.oval('none', 0.04, 0, hy - 0.022, 0.125, 0.095);
        face.oval('none', 0.8, 0, hy - 0.022, 0.108, 0.078);
        face.line('none', 0.12, [[-0.036, hy - 0.026], [-0.014, hy - 0.014], [0.014, hy - 0.03], [0.036, hy - 0.018]], 0.01);
        face.rect('none', 0.05, 0, s.ground + 0.13, s.W * 0.58, 0.13);
        for (let i = 0; i < 3; i++) face.line('none', 0.22, [[-s.W * 0.27, s.ground + 0.095 + i * 0.035], [s.W * 0.27, s.ground + 0.095 + i * 0.035]], 0.006);
        face.rect('plate', 0.93, 0, s.ground + (s.two ? 0.2 : 0.27), 0.4, 0.125);
        face.rect('none', 0.06, 0, s.ground + 0.02, s.W, 0.06);

        const back = brush(kind, 'rear');
        const sill = s.sill ?? (sedan ? 1.02 : s.bed ? 1.14 : s.belt + 0.07);
        if (!s.open) {
            back.poly('none', 0.03, [[-hw * 0.77, sill], [hw * 0.77, sill], [hw * 0.64, crest], [-hw * 0.64, crest]], 0.02);
            back.poly('glass', 0.08, [[-hw * 0.76, sill + 0.02], [hw * 0.76, sill + 0.02], [hw * 0.62, crest - 0.01], [-hw * 0.62, crest - 0.01]]);
        }
        for (let i = 1; i < 6 && !s.open && !s.bed; i++) back.line('glass', 0.2, [[-hw * 0.6, lerp(sill, crest, i / 6)], [hw * 0.6, lerp(sill, crest, i / 6)]], 0.004);
        for (const k of [1, -1]) {
            back.poly('lamp', 0.5, [[k * hw * 0.99, ty + 0.09], [k * hw * 0.56, ty + 0.06], [k * hw * 0.6, ty - 0.07], [k * hw * 0.99, ty - 0.1]]);
            back.line('lamp', 0.95, [[k * hw * 0.98, ty + 0.055], [k * hw * 0.6, ty + 0.036]], 0.018);
            back.line('lamp', 0.16, [[k * hw * 0.98, ty + 0.012], [k * hw * 0.61, ty + 0.006]], 0.012);
            back.poly('none', 0.8, [[k * hw * 0.78, ty - 0.02], [k * hw * 0.63, ty - 0.02], [k * hw * 0.64, ty - 0.055], [k * hw * 0.78, ty - 0.06]]);
            back.poly('lamp', 0.3, [[k * hw * 0.9, s.ground + 0.235], [k * hw * 0.62, s.ground + 0.235], [k * hw * 0.64, s.ground + 0.205], [k * hw * 0.9, s.ground + 0.205]]);
        }
        back.line('none', 0.05, [[-hw * 0.58, ty + 0.07], [-hw * 0.62, ty - 0.26], [hw * 0.62, ty - 0.26], [hw * 0.58, ty + 0.07]], 0.01);
        back.rect('plate', 0.93, 0, ty - 0.165, 0.4, 0.125);
        back.rect('none', 0.62, 0, ty - 0.085, 0.5, 0.018);
        back.oval('none', 0.8, 0, ty + 0.012, 0.1, 0.072);
        back.line('none', 0.12, [[-0.034, ty + 0.008], [-0.013, ty + 0.02], [0.013, ty + 0.004], [0.034, ty + 0.016]], 0.01);
        back.rect('none', 0.06, 0, s.ground + 0.1, s.W * 0.86, 0.18);
        back.rect('none', 0.65, hw * 0.55, s.ground + 0.07, 0.1, 0.05);
        back.rect('none', 0.02, hw * 0.55, s.ground + 0.07, 0.07, 0.03);

        // de cima: vãos e vincos do capô, grelha sob o para-brisa, esguichos e tampa traseira
        const over = brush(kind, 'top');
        const c0 = 0.535 * f;
        over.rect('none', 0.04, 0, 0.525 * f, s.W * 0.78, 0.05);
        for (const k of [1, -1]) {
            over.line('none', 0.05, [[k * hw * 0.75, c0], [k * hw * 0.74, 0.7 * f], [k * hw * 0.7, 0.92 * f]], 0.012);
            over.line('paint', 0.7, [[k * hw * 0.5, c0], [k * hw * 0.4, 0.92 * f]], 0.02);
            over.rect('none', 0.08, k * hw * 0.3, 0.57 * f, 0.03, 0.03);
            over.line('none', 0.12, [[k * hw * 0.62, 0.12 * f], [k * hw * 0.62, -0.42 * f]], 0.014);
            if (deck && !s.bed) over.line('none', 0.05, [[k * hw * 0.8, -0.72 * f], [k * hw * 0.78, -0.97 * f]], 0.012);
        }
        if (s.bed) {
            // capota marítima sobre a caçamba, com as costelas marcando a lona
            over.rect('none', 0.2, 0, -0.74 * f, s.W * 0.84, 0.49 * f);
            for (let i = 0; i < 5; i++) over.line('none', 0.29, [[-hw * 0.82, (-0.93 + i * 0.095) * f], [hw * 0.82, (-0.93 + i * 0.095) * f]], 0.018);
            over.line('none', 0.62, [[-hw * 0.86, -0.965 * f], [hw * 0.86, -0.965 * f]], 0.03);
        }
        if (s.open) {
            // boca da cabine, com o arremate cromado, e a capota recolhida atrás dos bancos
            over.rect('none', 0.66, 0, -0.045 * f, s.W * 0.84, 0.74 * f);
            over.rect('glass', 0.1, 0, -0.045 * f, s.W * 0.8, 0.71 * f);
            over.rect('none', 0.1, 0, -0.5 * f, s.W * 0.74, 0.13 * f);
            over.line('none', 0.2, [[-hw * 0.7, -0.5 * f], [hw * 0.7, -0.5 * f]], 0.012);
        }
        if (!deck) over.line('none', 0.05, [[-hw * 0.6, -0.8 * f], [hw * 0.6, -0.8 * f]], 0.012);
        if (!s.open) over.poly('none', 0.03, [[-0.035, -0.5 * f], [0.035, -0.5 * f], [0.012, -0.4 * f], [-0.012, -0.4 * f]].map(([x, z]) => [x, z + (sedan ? 0.12 * f : 0)]));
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
    face.text(0.88, '106   ORLA', 0, 2.76, 0.255, 1.68, 'lamp');
    for (const k of [1, -1]) face.rect('lamp', 0.95, k * 0.92, 0.88, 0.4, 0.2);
    face.rect('none', 0.05, 0, 0.58, 2.3, 0.2);
    face.rect('plate', 0.93, 0, 0.62, 0.42, 0.13);
    const back = brush('bus', 'rear');
    back.rect('none', 0.03, 0, 2.34, 2.1, 0.88);
    back.rect('glass', 0.1, 0, 2.34, 2.0, 0.78);
    back.rect('none', 0.04, 0, 2.57, 0.66, 0.3);
    back.text(0.92, '106', 0, 2.56, 0.24, 0.5, 'lamp');
    back.text(0.21, 'S A N T O S', 0, 1.72, 0.144, 1.15);
    back.rect('none', 0.07, 0, 1.2, 1.3, 0.62);
    for (let i = 0; i < 6; i++) back.line('none', 0.2, [[-0.6, 0.98 + i * 0.09], [0.6, 0.98 + i * 0.09]], 0.012);
    for (const k of [1, -1]) {
        back.rect('none', 0.02, k * 1.06, 1.24, 0.2, 0.63);
        for (const y of [1.06, 1.24, 1.42]) back.rect('lamp', 0.5, k * 1.06, y, 0.145, 0.14);
        back.rect('none', 0.82, k * 0.78, 0.68, 0.51, 0.064);
        for (const x of [0.6, 0.8, 1]) back.rect('lamp', 0.25, k * x, 0.68, 0.1, 0.06);
    }
    back.rect('plate', 0.93, 0, 0.66, 0.42, 0.13);
    back.rect('none', 0.06, 0, 0.45, 2.4, 0.16);

    // rodas: cinco raios duplos na de liga comum, dez raios finos com aba polida na outra
    WHEELS.forEach(([wx, wy, wr], fine) => {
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
        disc(fine ? 0.86 : 0.62, wr * 0.97);
        disc(0.06, wr * (fine ? 0.9 : 0.86));
        disc(fine ? 0.3 : 0.16, wr * (fine ? 0.6 : 0.5));
        grey.strokeStyle = fine ? 'rgb(120,124,130)' : 'rgb(172,176,180)';
        grey.lineWidth = wr * (fine ? 0.085 : 0.13);
        const arms = fine ? 10 : 5;
        for (let i = 0; i < arms; i++) for (const k of fine ? [0] : [-0.14, 0.14]) {
            const a = (i / arms) * Math.PI * 2;
            grey.beginPath();
            grey.moveTo(wx + Math.cos(a) * wr * 0.12, wy + Math.sin(a) * wr * 0.12);
            grey.lineTo(wx + Math.cos(a + k) * wr * 0.92, wy + Math.sin(a + k) * wr * 0.92);
            grey.stroke();
        }
        disc(0.7, wr * 0.2);
        disc(0.3, wr * 0.09);
    });

    // Faixa antes vazia entre as vistas lateral e frontal, abaixo da roda.
    // A placa de cada instância combina sete glifos da própria textura.
    const glyphs = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    grey.font = 'bold 19px monospace';
    grey.textAlign = 'center';
    grey.textBaseline = 'middle';
    grey.fillStyle = '#101010';
    for (let i = 0; i < glyphs.length; i++) grey.fillText(glyphs[i], 584 + i % 4 * 16, 92 + Math.floor(i / 4) * 24);

    // junta as duas telas em RGBA cru (sem alfa pré-multiplicado), de baixo para cima
    const [tw, th] = [AW * FINE, AH * FINE];
    const m = mask.getImageData(0, 0, tw, th).data;
    const g = grey.getImageData(0, 0, tw, th).data;
    for (let i = 0; i < m.length; i += 4) m[i + 3] = g[i];
    const flip = new Uint8Array(m.length);
    for (let y = 0; y < th; y++) flip.set(m.subarray(y * tw * 4, (y + 1) * tw * 4), (th - 1 - y) * tw * 4);
    const t = new THREE.DataTexture(flip, tw, th);
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return (sheet = t);
}

/** Retrovisor: casca arredondada na frente e reta atrás, haste e espelho recuado. */
function mirror(k, x, y, z) {
    const shell = new THREE.SphereGeometry(1, 14, 10);
    const { position: at } = shell.attributes;
    for (let i = 0; i < at.count; i++) {
        const v = [at.getX(i), at.getY(i), at.getZ(i)].map((n) => Math.sign(n) * Math.abs(n) ** 0.62);
        at.setXYZ(i, v[0] * 0.098, v[1] * (0.062 + 0.008 * v[0] * k), v[2] > 0 ? v[2] * 0.085 : v[2] * 0.028);
    }
    shell.computeVertexNormals();
    return {
        paint: [shell.translate(x, y, z)],
        dark: [
            new THREE.BoxGeometry(0.09, 0.026, 0.05).translate(x - k * 0.1, y - 0.05, z + 0.01),
            new THREE.BoxGeometry(0.15, 0.092, 0.008).translate(x, y, z - 0.026)
        ]
    };
}

const ARCH = (bus) => (bus ? 0.08 : 0.055);

/** Malha da carroceria + rodas. `aCar` = (z do eixo dianteiro, z do traseiro, raio do arco, peça). */
export function carBody(kind) {
    if (MOTOS[kind]) return { ...MOTOS[kind], geometry: motoGeometry(kind, { wheel: WHEELS[1], plate: project('sedan', 'rear', 0, 0.685, 0), size: [AW, AH] }) };
    const s = SPECS[kind];
    const WHEEL = WHEELS[s.wheel || 0];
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
    const extra = isBus ? [-0.75, -0.25, 0, 0.25, 0.75] : [0.3, -0.35, 0.68, s.bed ? -0.74 : kind === 'sedan' ? -0.56 : -0.72];
    const cuts = [...new Set([...s.top.map((q) => q[0]), ...extra])].sort((a, b) => a - b);
    const width = (z) => hw * (1 - (isBus ? 0.03 : s.boxy ? 0.06 : 0.13) * smoothstep(isBus ? 0.93 : 0.66, 1, Math.abs(z)) ** 1.5);
    const section = (z) => {
        const y = curve(s.top, z);
        const w = width(z);
        const cab = clamp((y - s.belt) / (s.roof - s.belt), 0, 1);
        const belt = Math.min(s.belt, y - 0.04);
        const wTop = lerp(w * 0.86, w * (isBus ? 0.965 : s.boxy ? 0.8 : 0.7), Math.sqrt(cab));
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
    // Curto e baixo o bastante para não furar a quina do capô.
    solid(isBus ? new THREE.BoxGeometry(s.W * 0.8, s.belt - s.ground - 0.14, s.L * 0.9).translate(0, (s.belt + s.ground) / 2 - 0.04, 0)
        : new THREE.BoxGeometry(s.W * 0.8, s.belt - s.ground - 0.2, s.L * 0.8).translate(0, (s.belt + s.ground) / 2 - 0.07, 0));
    for (const k of [1, -1]) {
        if (isBus) solid(new THREE.BoxGeometry(0.1, 0.36, 0.16).translate(k * (hw + 0.16), 2.36, f + 0.1));
        else {
            const { paint, dark } = mirror(k, k * (hw + 0.075), s.belt + 0.1, f * 0.36);
            paint.forEach((g) => solid(g, 3));
            dark.forEach((g) => solid(g));
        }
        if (kind === 'suv' || kind === 'jipe') solid(new THREE.BoxGeometry(0.035, 0.03, s.L * 0.38).translate(k * hw * 0.68, s.roof + 0.03, -f * 0.27));
    }
    if (isBus) solid(new THREE.BoxGeometry(1.6, 0.2, 3.2).translate(0, 3.2, -0.6), 3);
    if (kind === 'jipe') {
        // estepe na tampa, para-choques retos e alargadores dos para-lamas
        solid(new THREE.CylinderGeometry(0.355, 0.355, 0.2, 22).rotateX(Math.PI / 2).translate(0, 1.3, -f - 0.1));
        solid(new THREE.CylinderGeometry(0.21, 0.21, 0.03, 18).rotateX(Math.PI / 2).translate(0, 1.3, -f - 0.21), 3);
        for (const k of [1, -1]) solid(new THREE.BoxGeometry(s.W * 0.94, 0.14, 0.16).translate(0, 0.5, k * (f + 0.05)));
    }
    if (kind === 'picape') {
        // barra atrás da cabine
        for (const k of [1, -1]) solid(new THREE.CylinderGeometry(0.028, 0.028, 0.52, 8).rotateX(-0.5).translate(k * hw * 0.72, 1.3, -0.52 * f));
        solid(new THREE.CylinderGeometry(0.03, 0.03, hw * 1.44, 8).rotateZ(Math.PI / 2).translate(0, 1.52, -0.468 * f));
    }
    if (kind === 'esportivo') {
        solid(new THREE.BoxGeometry(s.W * 0.78, 0.022, 0.22).rotateX(0.12).translate(0, 1.1, -f * 0.9), 3);
        for (const k of [1, -1]) solid(new THREE.BoxGeometry(0.03, 0.17, 0.12).translate(k * hw * 0.52, 1.02, -f * 0.9));
    }
    if (s.open) windscreen();

    /** Conversível: para-brisa com quadro e a redoma por onde se enxerga a cabine aberta. */
    function windscreen() {
        const low = [0.41 * f, s.belt + 0.05], high = [0.2 * f, s.roof];
        const wl = hw * 0.8, wh = hw * 0.66;
        const quad = (pts, n) => {
            const v = pts.map((p) => push(p, n, project('hatch', 'front', 0, 1.2, 0), 0));
            idx.push(v[0], v[1], v[2], v[0], v[2], v[3]);
        };
        quad([[-wl, low[1], low[0]], [wl, low[1], low[0]], [wh, high[1], high[0]], [-wh, high[1], high[0]]], [0, 0.45, 0.89]);
        const long = Math.hypot(high[1] - low[1], high[0] - low[0]);
        const slope = Math.atan2(high[0] - low[0], high[1] - low[1]);
        for (const k of [1, -1]) solid(new THREE.BoxGeometry(0.05, long, 0.05).rotateX(slope).rotateZ(k * Math.atan2(wl - wh, long))
            .translate(k * (wl + wh) / 2, (low[1] + high[1]) / 2, (low[0] + high[0]) / 2 - 0.02));
        solid(new THREE.BoxGeometry(wh * 2 + 0.05, 0.05, 0.05).translate(0, high[1], high[0] - 0.02));
        // santantônio atrás de cada banco
        for (const k of [1, -1]) solid(new THREE.TorusGeometry(0.15, 0.022, 8, 16, Math.PI).translate(k * 0.355, 0.94, -0.36));
        const a = hw * 0.72, z0 = -0.4 * f, z1 = 0.19 * f, y0 = s.belt + 0.045, y1 = 1.38;
        const p = (x, y, z) => [x * a, y, z];
        const dome = (pts, n) => {
            const v = pts.map((q) => push(q, n, project('hatch', 'front', 0, 1.2, 0), 1));
            idx.push(v[0], v[1], v[2], v[0], v[2], v[3]);
        };
        dome([p(1, y0, z1), p(1, y0, z0), p(1, y1, z0), p(1, y1, z1)], [1, 0, 0]);
        dome([p(-1, y0, z0), p(-1, y0, z1), p(-1, y1, z1), p(-1, y1, z0)], [-1, 0, 0]);
        dome([p(1, y0, z0), p(-1, y0, z0), p(-1, y1, z0), p(1, y1, z0)], [0, 0, -1]);
        dome([p(-1, y0, z1), p(1, y0, z1), p(1, y1, z1), p(-1, y1, z1)], [0, 0, 1]);
        dome([p(-1, y1, z1), p(1, y1, z1), p(1, y1, z0), p(-1, y1, z0)], [0, 1, 0]);
    }

    // ---- rodas: banda (4), lateral do pneu (4) e disco do atlas (5) ----
    const seg = 24;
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
    return { geometry: g, L: s.L, W: s.W, r: s.r, roof: s.roof, ground: s.ground, belt: s.belt, open: !!s.open };
}

// Só no disparo, depois da caixa orientada. Testa a malha compartilhada no referencial
// do carro, lê o pixel da máscara já em RAM e não confunde coluna, capô ou poste do vidro
// com a janela. A redoma do conversível cobre os bancos, mas nunca vira vidro.
const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
const point = new THREE.Vector3(), bary = new THREE.Vector3();
// Mesmos vértices deformados do shader. O impacto fica em coordenadas
// baricêntricas da chapa original, acompanhando futuros amassados.
function dentVertex(p, part, i, car) {
    const piece = part.getW(i), role = piece % 10;
    if (role === 4 || role === 5 || (p.z > 0 && piece > 9)) return;
    const front = p.z > 0;
    const amount = Math.min(.97, (front ? car.frontDent : car.rearDent) || 0);
    if (amount < .008 || p.y >= 1.6) return;
    const axle = front ? part.getX(i) : part.getY(i);
    if (Math.abs(p.z) <= Math.abs(axle) + .28) return;
    const dent = amount * smoothstep(.28, .8, Math.abs(p.z) - Math.abs(axle)) * (1 - smoothstep(.9, 1.6, p.y));
    p.z -= Math.sign(p.z) * dent * (.24 - .08 * Math.abs(p.x));
    p.y += dent * (.1 * p.x + .06);
}

// As peças de uma moto têm até 24 mil triângulos. Vizinhos no índice
// costumam ser do mesmo tubo ou painel. Uma caixa por trecho da malha
// compartilhada dispensa a deformação e o teste das peças fora da reta.
const SECTION = 64 * 3;
const sections = new WeakMap();
function ranges(g, damaged) {
    if (g.index.count < 8192) return null;
    let bounds = sections.get(g);
    if (!bounds) {
        const { position } = g.attributes;
        bounds = { whole: [], dented: [] };
        const margin = new THREE.Vector3(.001, .18, .24);
        for (let start = 0; start < g.index.count; start += SECTION) {
            const box = new THREE.Box3();
            const end = Math.min(start + SECTION, g.index.count);
            for (let i = start; i < end; i++) box.expandByPoint(va.fromBufferAttribute(position, g.index.array[i]));
            bounds.whole.push(box);
            bounds.dented.push(box.clone().expandByVector(margin));
        }
        sections.set(g, bounds);
    }
    return damaged ? bounds.dented : bounds.whole;
}

export function carSurface(body, kind, ray, limit, car = {}) {
    const { index, attributes: { position, uv, aCar } } = body.geometry;
    let result = null;
    const damaged = car.frontDent || car.rearDent;
    const bounds = ranges(body.geometry, damaged);
    for (let i = 0; i < index.count; i += 3) {
        if (bounds && i % SECTION === 0 && !ray.intersectsBox(bounds[i / SECTION])) {
            i += SECTION - 3;
            continue;
        }
        const a = index.array[i], b = index.array[i + 1], c = index.array[i + 2];
        const part = aCar.getW(a);
        if (part === 1 || (part === 22 && (car.crew || car.lying))) continue;
        va.fromBufferAttribute(position, a);
        vb.fromBufferAttribute(position, b);
        vc.fromBufferAttribute(position, c);
        if (damaged) {
            dentVertex(va, aCar, a, car);
            dentVertex(vb, aCar, b, car);
            dentVertex(vc, aCar, c, car);
        }
        if (!ray.intersectTriangle(va, vb, vc, false, point)) continue;
        const dist = point.distanceTo(ray.origin);
        if (dist > limit) continue;
        const at = point.toArray();
        THREE.Triangle.getBarycoord(point, va, vb, vc, bary);
        const mix = (array, axis) => bary.x * array[axis](a) + bary.y * array[axis](b) + bary.z * array[axis](c);
        const coat = damaged ? [mix(position, 'getX'), mix(position, 'getY'), mix(position, 'getZ')] : at.slice();
        const role = part > 10 ? part - 10 : part;
        let pane = 0, material = role === 4 ? 2 : role === 7 || role === 8 ? 3 : role === 11 ? 4 : 1;
        if (role === 4 || role === 5) {
            // Inverter o giro para a marca continuar presa à borracha.
            const radius = aCar.getZ(a) - (aCar.getZ(a) > .9 ? 1.055 : body.L > 9 ? .08 : .055);
            const axle = coat[2] > 0 ? aCar.getX(a) : aCar.getY(a);
            const turn = (car.odo != null ? car.odo % 1000 : (car.x || 0) * Math.sign(Math.sin(car.yaw || 0))) / radius;
            const cs = Math.cos(turn), sn = Math.sin(turn), y = coat[1] - radius, z = coat[2] - axle;
            coat[1] = radius + z * sn + y * cs;
            coat[2] = axle + z * cs - y * sn;
        }
        if (part === 0) {
            const [x, y, z] = coat;
            if (Math.hypot(z - (z > 0 ? aCar.getX(a) : aCar.getY(a)), y - body.r) < aCar.getZ(a)) continue;
            const { width, height, data } = atlas().image;
            const u = mix(uv, 'getX'), v = mix(uv, 'getY');
            const pixel = 4 * (Math.floor(v * height) * width + Math.floor(u * width));
            // A janela junto ao motorista do ônibus substitui a porta do atlas.
            const driver = body.L > 9 && x > 1.15 && y > 1.59 && y < 2.52 && z > 4.37 && z < 5.75;
            if (driver || data[pixel + 1] > 76) {
                pane = u * AW < 575 ? sidePane(x, z, kind) : z > 0 ? FRONT : REAR;
                // Se o temperado já caiu, procurar no habitáculo e na outra face.
                if (pane !== FRONT && car.panes & pane) continue;
            } else if (y < 2 && data[pixel + 2] > 128 && data[pixel] < 128) material = 3;
        }
        limit = dist;
        result = { distance: limit, at, coat, pane, material };
    }
    return result;
}

/** Pintura, vidro, borracha e luzes no mesmo material (Standard, sem a camada extra do Physical). */
const CABIN = `
varying vec3 vEye;
flat varying float vCrew;
// Vidros quebrados, lugares ocupados e quem já não reage; furos do para-brisa (tiros.js).
flat varying vec2 vShot;
flat varying vec4 vGlass;
flat varying vec4 vDamage;
uniform sampler2D uDamage;
uniform sampler2D uCrewMap;
uniform float uCrewCell;
// Radianos por pixel do raio: escolhe o nível da textura sem derivada dentro do laço.
float vPix;
float draw1(float n) { return fract(sin(n * 91.7 + min(vCrew, 2.0) * 437.3) * 4375.85); }
vec3 cloth3(float k) {
    return k < 0.25 ? vec3(0.67,0.61,0.48) : k < 0.45 ? vec3(0.08,0.23,0.46) :
        k < 0.62 ? vec3(0.52,0.082,0.032) : k < 0.8 ? vec3(0.12,0.06,0.16) : vec3(0.036,0.36,0.32);
}
// Raio no espaço do banco. rgb guarda a superfície mais próxima, w a sua
// distância do vidro. A normal do elipsoide dá volume mesmo na sombra.
bool shape(inout vec4 hit, vec3 o, vec3 d, vec3 center, vec3 r, vec3 color) {
    vec3 p = (o - center) / r, q = d / r;
    float b = dot(p,q), a = dot(q,q);
    float h = b * b - a * (dot(p,p) - 1.0);
    if (h < 0.0) return false;
    float t = (-b - sqrt(h)) / a;
    if (t <= 0.0 || t >= hit.w) return false;
    vec3 n = p + t * q;
    float light = 0.57 + dot(n,vec3(0.11,0.27,0.17)) + 0.13 * abs(n.x);
    hit = vec4(color * light, t);
    return true;
}
// Pessoa fotografada em tripulacao.js, num plano em pé no banco e de frente para o olho.
void sitter(inout vec4 hit, vec3 o, vec3 d, vec3 eye, float row) {
    vec2 n = normalize(eye.xz);
    float den = dot(d.xz, n);
    if (den > -0.05) return;
    float t = -dot(o.xz, n) / den;
    if (t < 0.0 || t >= hit.w) return;
    vec3 p = o + d * t;
    vec2 q = vec2(p.x * n.y - p.z * n.x, p.y - 0.06) + 0.5;
    if (q.x < 0.004 || q.x > 0.996 || q.y < 0.004 || q.y > 0.996) return;
    float turn = atan(n.x, n.y) * 2.5464791 + 16.0;
    float view = floor(turn);
    float lod = clamp(log2(uCrewCell * vPix * length(eye)), 0.0, 4.0);
    vec2 grid = vec2(1.0 / 16.0, 1.0 / 13.0);
    vec4 a = textureLod(uCrewMap, vec2(mod(view, 16.0) + q.x, row + q.y) * grid, lod);
    vec4 b = textureLod(uCrewMap, vec2(mod(view + 1.0, 16.0) + q.x, row + q.y) * grid, lod);
    a = mix(a, b, smoothstep(0.32, 0.68, turn - view));
    hit.rgb = a.rgb + (1.0 - a.a) * hit.rgb;
    if (a.a > 0.5) hit.w = t;
}
void wheel(inout vec4 hit, vec3 o, vec3 d, float steer) {
    // Disco inclinado. Aros, raios e mãos seguem o esterço do carro.
    vec3 p = o - vec3(0.0,0.146,0.408);
    float den = d.z - 0.45 * d.y;
    if (abs(den) < 0.001) return;
    float t = (0.45 * p.y - p.z) / den;
    if (t < 0.0 || t >= hit.w) return;
    vec2 q = (p + t * d).xy * vec2(1.0,1.1);
    q = mat2(cos(steer),-sin(steer),sin(steer),cos(steer)) * q;
    float a = length(q);
    if (a > 0.192) return;
    if (a > 0.163 || abs(q.y) < 0.019 || a < 0.066 || (q.y < 0.0 && abs(q.x) < 0.019))
        hit = vec4(vec3(a < 0.022 ? 0.31 : a < 0.065 ? 0.045 : 0.014), t);
}
// Uma fileira por raio lateral no ônibus. Nos carros examinamos até quatro
// bancos, descartando por esfera os que o raio não pode atingir.
void seat(inout vec4 hit, vec3 o, vec3 d, vec3 eye, float id, bool occupied, bool driver, bool bus, bool limp) {
    vec3 delta = o + vec3(0,-0.11,0) - d * dot(o + vec3(0,-0.11,0),d);
    if (dot(delta,delta) > 0.52) return;
    vec3 fabric = bus ? vec3(0.026,0.12,0.26) : vec3(0.047,0.046,0.048);
    shape(hit,o,d,vec3(0,0.0,-0.23),vec3(0.25,0.344,0.115),fabric);
    shape(hit,o,d,vec3(0,0.325,-0.24),vec3(0.145,0.112,0.062),fabric * 1.15);
    if (!occupied) return;
    bool officer = vCrew > 1.0 && vCrew < 2.0;
    bool visitor = driver && vCrew >= 2.0;
    vec3 wo = o, wd = d;
    if (limp) {
        // caído para a frente e de lado, preso pelo cinto
        mat3 tip = mat3(0.863, 0.475, -0.174, -0.482, 0.876, 0.0, 0.152, 0.084, 0.985);
        vec3 pivot = vec3(0.0, -0.18, 0.04);
        o = tip * (o - pivot) + pivot + vec3(0.0, 0.03, 0.0);
        eye = tip * (eye - pivot) + pivot + vec3(0.0, 0.03, 0.0);
        d = tip * d;
    }
    if (uCrewCell > 0.0) {
        float who = floor(draw1(id + 11.0) * 4.99);
        sitter(hit,o,d,eye,visitor ? 0.0 : officer ? (driver ? 1.0 : 2.0) : who + (driver ? 3.0 : 8.0));
    } else {
        // Vulto até os avatares chegarem.
        shape(hit,o,d,vec3(0,0.008,0),vec3(0.21,0.256,0.142),cloth3(draw1(id + 11.0)));
        shape(hit,o,d,vec3(0,0.35,0.038),vec3(0.099,0.131,0.109),vec3(0.36,0.2,0.12));
    }
    if (driver) wheel(hit,wo,wd,vCrew >= 2.0 ? uDrive.x : 0.0);
}
bool cabinHit;
vec3 cabin(vec3 o, vec3 d, bool bus) {
    cabinHit = false;
    float distance2 = dot(vEye,vEye);
    vec4 hit = vec4(0.014,0.021,0.026,40.0);
    if (distance2 > 1444.0) return hit.rgb;
    bool low = vCar.z > 0.379 && vCar.z < 0.39;
    int count = bus || low ? 2 : 4;
    for (int i = 0; i < count; i++) {
        vec3 at;
        float id = float(i) * 3.0;
        bool here = vCrew > 0.0;
        bool limp = (int(vShot.x + 0.5) & (512 << i)) != 0;
        if (bus) {
            if (i == 0) {
                at = vec3(0.64,1.67,4.87);
            } else {
                if (abs(d.x) < 0.12) break;
                float side = sign(o.x);
                float t = (side * 0.86 - o.x) / d.x;
                vec3 p = o + d * t;
                if (t < 0.0 || p.z >= 4.0 || p.z <= -5.6) break;
                float row = floor(p.z / 0.8);
                id = row + side * 40.0;
                at = vec3(side * 0.86,1.49,(row + 0.5) * 0.8);
                int bit = 1 << (int(row) + (side > 0.0 ? 7 : 19));
                here = here && (int(vDamage.y) & bit) != 0;
                limp = (int(vDamage.z) & bit) != 0;
                if (t < hit.w && p.y > 2.27 && p.y < 2.30) hit = vec4(0.68,0.46,0.035,t);
            }
        } else {
            float lift = vCar.z > 0.4 ? 0.17 : low ? -0.12 : 0.0;
            float side = i == 0 || i == 2 ? 1.0 : -1.0;
            at = vec3(side*0.355,0.818+lift,i<2 ? 0.166 : -0.79);
            if (i > 0) here = (int(vShot.x + 0.5) & (32 << i)) != 0;
        }
        if (!limp && (!bus || i == 0) && (int(vDamage.w) & (512 << i)) != 0) at.yz += vec2(-0.08,0.07);
        seat(hit,o-at,d,vEye-at,id,here,i==0,bus,limp);
    }
    if (bus && o.z > 4.1 && abs(d.z) > 0.02) {
        // Painel sob o volante e coluna de direção.
        float t = (5.5 - o.z) / d.z;
        vec3 p = o + d * t;
        if (t > 0.0 && t < hit.w && p.y < 1.64 && abs(p.x) < 1.22)
            hit = vec4(p.y > 1.614 ? vec3(0.095) : vec3(0.026),t);
        shape(hit,o,d,vec3(0.64,1.584,5.27),vec3(0.053,0.255,0.06),vec3(0.018));
    }
    cabinHit = hit.w < 39.0;
    return hit.rgb;
}
`;

// Para-brisa laminado: o furo, o miolo esfarelado, os raios e os anéis da trinca, em metros.
// Mesmo retângulo lateral do atlas nos dois lados do carro.
const SIDE_SIZE = BODIES.map((kind) => `vec2(${SPECS[kind].L.toFixed(3)}, ${(SPECS[kind].roof + .12).toFixed(3)})`).join(', ');
const CRACKS = `
bool daylight(sampler2D atlas, int broken, float divider, float uvY) {
    vec3 ray = vBody - vEye;
    if (abs(ray.x) < 0.1) return false;
    vec2 shift = ray.zy * (-2.0 * vBody.x / ray.x);
    vec2 farSide = vBody.zy + shift;
    int pane = (vBody.x < 0.0 ? 4 : 16) * (farSide.x > divider ? 1 : 2);
    if ((broken & pane) == 0) return false;
    vec2 size[8] = vec2[8](${SIDE_SIZE});
    int row = int(clamp(floor((1.0 - uvY) * 8.0), 0.0, 7.0));
    vec2 uv = farSide / size[row] + vec2(0.5, 0.0);
    if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return false;
    vec2 texel = vec2(2.0, 1794.0 - 256.0 * float(row)) + uv * vec2(572.0, 252.0);
    return textureLod(atlas, texel / vec2(1024.0, 2048.0), 0.0).g > 0.5;
}

vec2 web(vec2 p, float seed) {
    float r = length(p);
    if (r > 0.48) return vec2(0.0);
    // 13 raios irregulares, com quebras de direção, bifurcações e pontes entre raios.
    float a = atan(p.y, p.x) * 2.069 + seed;
    float k = mod(floor(a + 0.5), 13.0);
    float h = fract(sin(k * 12.9 + seed * 7.0) * 437.5);
    float offset = (fract(a + 0.5) - 0.5 + 0.38 * (h - 0.5)) * r * 0.483;
    float kink = (abs(fract(r * 14.0 + h) - 0.5) - 0.25) * 0.018 +
                 (abs(fract(r * 39.0 - k * 0.47) - 0.5) - 0.25) * 0.006;
    float ray = abs(offset + kink);
    float branch = r - (0.038 + 0.09 * h);
    if (branch > 0.0) ray = min(ray, abs(offset + kink + branch * (h - 0.5) * 0.66) * 1.6);
    float width = clamp(vPix * length(vBody - vEye) * 0.65, 0.002, 0.006);
    float span = 0.18 + 0.3 * h;
    float ink = (1.0 - smoothstep(0.00055, width, ray)) * (1.0 - smoothstep(span * 0.72, span, r));
    float q = (r - abs(offset) * 0.46) * 23.0 + seed + 0.4 * h;
    float ring = abs(fract(q) - 0.5) / 23.0;
    ink = max(ink, (1.0 - smoothstep(0.0003, width, ring)) * (1.0 - smoothstep(0.05, 0.19, r)) * 0.7);
    // Fragmentos da primeira lâmina, retidos pelo filme plástico.
    float grain = fract(sin(dot(floor(p * 427.0), vec2(8.33,31.11)) + seed) * 1735.0);
    float core = r + (grain - 0.5) * 0.009 + (h - 0.5) * 0.008;
    float frost = (0.53 + grain * 0.47) * (1.0 - smoothstep(0.013, 0.052, core));
    ink = max(ink, frost);
    return vec2(ink, 1.0 - smoothstep(0.006, 0.011, core));
}
vec2 cracks(float belt, bool bus) {
    vec2 sum = vec2(0.0);
    vec2 previous = vec2(0.0);
    for (int i = 0; i < 4; i++) {
        int code = int((i < 2 ? vShot.y : vGlass.x) + 0.5);
        int hole = (i & 1) == 0 ? code & 255 : code >> 8;
        if (hole == 0) break;
        int offsets = int((i < 2 ? vGlass.z : vGlass.w) + 0.5) >> ((i & 1) * 8);
        vec2 fine = vec2((offsets << 28) >> 28, (offsets << 24) >> 28) / 14.0;
        vec2 cell = vec2((hole >> 1) & 15, hole >> 5) + fine;
        vec2 at = vec2((cell.x / 15.0 - 0.5) * (bus ? 2.52 : 1.82), belt + cell.y / 7.0 * (bus ? 1.3 : 0.6));
        bool pierced = (hole & 1) != 0;
        vec2 p = (vBody.xy - at) * vec2(1.0, bus ? 1.0 : 1.5);
        vec2 mark = web(p * (pierced ? 1.0 : 0.62), float(hole) * 0.37);
        if (!pierced) mark.y = 0.0;
        // Sob tensão, as fissuras alcançam o centro de um impacto vizinho.
        if (i > 0) {
            vec2 axis = p - previous;
            float len2 = dot(axis, axis);
            if (len2 > 0.001 && len2 < 0.55) {
                float t = clamp(dot(p, axis) / len2, 0.0, 1.0);
                vec2 v = p - axis * t;
                float zig = (abs(fract(t * 7.0) - 0.5) - 0.25) * 0.023 +
                            (abs(fract(t * 19.0) - 0.5) - 0.25) * 0.006;
                float link = abs(dot(v,vec2(-axis.y,axis.x)) * inversesqrt(len2) + zig);
                if (t > 0.0 && t < 1.0) mark.x = max(mark.x, 1.0 - smoothstep(0.0006, 0.0033, link));
            }
        }
        previous = p;
        sum = max(sum, mark);
    }
    return sum;
}`;

const TAXI_LINEAR = new THREE.Color(TAXI_PAINT).toArray().map((v) => v.toFixed(6)).join(', ');

const PATROL = `
uniform sampler2D uBadge;
/** Letra ou algarismo do atlas: 0 no traço, 1 no fundo. */
float glyph(sampler2D atlas, int g, vec2 at, float d2) {
    vec2 pixel = vec2(584 + g % 4 * 16, 92 + g / 4 * 24) + vec2((at.x - 0.5) * 12.0, (0.5 - at.y) * 20.0);
    return textureLod(atlas, vec2(pixel.x, 2048.0 - pixel.y) / vec2(1024.0, 2048.0), min(2.0, d2 * 0.03)).a;
}
// Formato ABC1D23. Código zero é SAN7O26 (dois táxis em "Placa fria").
// As demais placas fictícias começam de A a R. Só ler o glifo de perto.
float plateInk(sampler2D atlas) {
    float d2 = dot(vEye, vEye);
    if (d2 > 400.0) return 0.72;
    bool bus = vCar.z > 0.5;
    bool suv = vCar.z > 0.39;
    bool low = vCar.z > 0.379 && !suv;
    float front = bus ? 0.62 : suv ? vCar.z > 0.44 ? 0.57 : vCar.z > 0.42 ? 0.54 : 0.52 : low ? vCar.z > 0.385 ? 0.35 : 0.34 : vCar.z < 0.372 ? 0.47 : 0.46;
    float rear = bus ? 0.66 : suv ? 0.825 : low ? vCar.z > 0.385 ? 0.635 : 0.615 : 0.685;
    if (vCar.z < 0.36) front = rear = vCar.z > 0.32 ? 0.6 : 0.52;
    float x = vBody.x * sign(vBody.z) * (vCar.z < 0.36 ? 31.0 : 19.0) + 3.5;
    float y = (vBody.y - (vBody.z > 0.0 ? front : rear)) * 9.0 + 0.5;
    if (x < 0.0 || x >= 7.0 || y < 0.0 || y > 1.0) return 0.93;
    int n = int(vDent.z + 0.5);
    int serial = n == 0 ? 316725626 : (n % 50000 * 32743 + 117) % 316368000;
    int i = int(x);
    int g = i == 0 ? serial / 17576000 : i == 1 ? serial / 676000 % 26 : i == 2 ? serial / 26000 % 26 :
        i == 3 ? 26 + serial / 2600 % 10 : i == 4 ? serial / 100 % 26 : i == 5 ? 26 + serial / 10 % 10 : 26 + serial % 10;
    return glyph(atlas, g, vec2(fract(x), y), d2) * 0.93;
}
// Branco, com três faixas inclinadas (vermelha, cinza e preta) e "Polícia" em preto.
vec3 stripes(vec3 base, float s, float w) {
    return s < 0.0 ? base : s < w ? vec3(0.62, 0.008, 0.016) : s < 2.0 * w ? vec3(0.34, 0.35, 0.36) : s < 3.4 * w ? vec3(0.012) : base;
}
// Letreiro do atlas: r = preto, g = vermelho.
vec3 letters(vec3 base, vec2 uv, vec3 ink) {
    if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return base;
    vec2 m = texture2D(uBadge, vec2(uv.x, 0.75 + 0.25 * uv.y)).rg;
    return mix(mix(base, ink, m.r), vec3(0.62, 0.008, 0.016), m.g);
}
// Prefixo no formato I-06112-13.
float prefix(sampler2D atlas, vec2 uv, float d2) {
    if (d2 > 200.0 || uv.x <= 0.0 || uv.x >= 1.0 || uv.y <= 0.0 || uv.y >= 1.0) return 0.0;
    float x = uv.x * 10.0;
    int i = int(x), n = int(vDent.z + 0.5) * 37 % 90 + 10;
    if (i == 1 || i == 7) return step(0.2, fract(x)) * step(fract(x), 0.8) * step(abs(uv.y - 0.5), 0.07);
    int g = i == 0 ? 8 : 26 + (i == 2 ? 0 : i == 3 ? 6 : i == 4 ? 1 : i == 5 ? n / 10 : i == 6 ? n % 10 : i == 8 ? 1 : n % 7);
    return 1.0 - glyph(atlas, g, vec2(fract(x), uv.y), d2);
}
vec3 patrolPaint(vec3 paint, sampler2D atlas) {
    vec3 ink = vec3(0.012);
    vec3 p = vBody;
    float d2 = dot(vEye, vEye);
    float side = sign(p.x);
    if (vCar.z < 0.36) {
        if (p.z < -0.6 && p.y > 1.06) {
            // faixa do baú: vermelha na ponta, cinza no resto, letreiro branco atrás e dos lados
            vec3 band = (abs(p.x) > 0.19 ? p.z > -0.8 : abs(p.x) > 0.12) ? vec3(0.62, 0.008, 0.016) : vec3(0.34, 0.35, 0.36);
            vec2 uv = abs(p.x) > 0.19 ? vec2(0.5 - side * (p.z + 0.86) / 0.26, (p.y - 1.1) / 0.04) : vec2(sign(p.z + 0.86) * p.x / 0.26 + 0.5, (p.y - 1.1) / 0.04);
            return uv.y > 0.0 && uv.y < 1.0 && uv.x > 0.0 && uv.x < 1.0 ? mix(band, vec3(0.9), texture2D(uBadge, vec2(0.235 + 0.765 * uv.x, 0.8 + 0.16 * uv.y)).r) : band;
        }
        if (p.z > 0.43 && p.y > 0.96) {
            // base do para-brisa: preta, com o letreiro branco
            vec2 uv = vec2(p.x / 0.2 + 0.5, (p.y - 1.055) / 0.065);
            return uv.y > 0.0 && uv.y < 1.0 && uv.x > 0.0 && uv.x < 1.0 ? mix(ink, vec3(0.9), texture2D(uBadge, vec2(0.235 + 0.765 * uv.x, 0.8 + 0.16 * uv.y)).r) : ink;
        }
        if (p.z > 0.4 && p.y > 0.7 && abs(p.x) < 0.1) return paint;
        if (abs(p.x) > 0.09 && p.z > -0.1 && p.y > 0.5) {
            // aba do tanque: marca, letreiro e o filete preto embaixo
            float slope = p.y - 0.12 * (p.z - 0.2);
            if (slope < 0.795 && slope > 0.765 - 0.06 * (p.z - 0.1) && p.z > -0.02 && p.z < 0.42) return ink;
            return letters(paint, vec2(0.5 - side * (p.z - 0.19) / 0.4, (slope - 0.812) / 0.1), ink);
        }
        if (abs(p.x) > 0.07 && p.z < 0.0 && p.z > -0.95) {
            float s = -0.155 - p.z + (p.y - 0.74) * 0.42;
            vec3 c = stripes(paint, s, 0.036);
            return mix(c, ink, prefix(atlas, vec2(0.5 - side * (p.z + 0.53) / 0.3, (p.y - 0.865 + 0.13 * (p.z + 0.53)) / 0.036), d2));
        }
        return paint;
    }
    if (p.y > 1.64 && abs(p.x) < 0.53 && abs(p.z + 0.65) < 0.32) {
        float id = vCrew > 3.0 || vCrew < 0.0 ? 7.0 : floor(vCrew * 10.0 + 0.5) - 11.0;
        vec2 uv = vec2(-p.x / 1.06, (p.z + 0.65) / 0.64) + 0.5;
        uv += vec2(mod(id, 4.0), 1.0 - floor(id / 4.0));
        return mix(paint, ink, texture2D(uBadge, vec2(uv.x * 0.25, 0.5 + uv.y * 0.125)).a);
    }
    if (abs(p.x) > 0.74) {
        // lateral: letreiro nas portas da frente, faixas subindo para a coluna traseira
        float s = -0.62 - p.z + (p.y - 0.7) * 0.55;
        vec3 c = p.y > 0.36 && p.y < 1.0 ? stripes(paint, s, 0.13) : paint;
        c = mix(c, ink, prefix(atlas, vec2(0.5 - side * (p.z - 1.0) / 0.44, (p.y - 0.855) / 0.05), d2));
        return letters(c, vec2(0.5 - side * (p.z - 0.07) / 1.1, (p.y - 0.6) / 0.275), ink);
    } else if (p.z > 1.26 && p.z < 1.75 && abs(p.x) < 0.71 && p.y > 0.8) {
        return letters(paint, vec2(p.x / 1.3 + 0.5, 0.06 + (1.72 - p.z) / 0.44), ink);
    } else if (p.z < -2.0 && p.y > 0.9 && p.y < 1.08) {
        return letters(paint, vec2(0.5 - p.x / 0.74, (p.y - 0.91) / 0.16), ink);
    }
    return paint;
}
// Táxi de Santos, pelas fotos da Prefeitura: prata, faixa verde nas portas e na ponta do capô,
// TÁXI em branco e o prefixo em preto no para-lama.
bool isTaxi(vec3 tint) { return vCar.z > 0.36 && distance(tint, vec3(${TAXI_LINEAR})) < 0.002; }
vec3 taxiPaint(vec3 paint, sampler2D atlas) {
    vec3 green = vec3(0.004, 0.33, 0.085);
    vec3 letter = vec3(0.86, 0.89, 0.87);
    vec3 p = vBody;
    float belt = vCar.z > 0.4 ? 1.02 : 0.88;
    float nose = p.z - vCar.x;
    if (abs(p.x) > 0.7 && nose < 0.34) {
        float y = (p.y - belt + 0.335) / 0.245;
        if (y > 0.0 && y < 1.0 && p.z > -1.22 && p.z < 0.7) {
            vec2 uv = vec2(0.5 - sign(p.x) * (p.z - 0.2) / 0.6, (y - 0.5) * 1.15 + 0.5);
            return uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0 ? mix(green, letter, texture2D(uBadge, uv * vec2(1.0, 0.44)).a) : green;
        }
        float d2 = dot(vEye, vEye);
        float x = (0.5 - sign(p.x) * (nose + 0.24) / 0.29) * 5.0;
        y = (p.y - belt + 0.1) / 0.078;
        if (d2 < 260.0 && x > 0.0 && x < 5.0 && y > 0.0 && y < 1.0) {
            int i = int(x), n = int(vDent.z + 0.5) * 37 % 1162 + 1;
            int g = i == 0 ? 2 : 26 + (i == 1 ? n / 1000 : i == 2 ? n / 100 % 10 : i == 3 ? n / 10 % 10 : n % 10);
            return paint * (0.06 + 0.94 * glyph(atlas, g, vec2(fract(x), y), d2));
        }
    } else if (nose > 0.3 + 0.34 * p.x * p.x && abs(p.x) < 0.8 && p.y > belt - 0.22) {
        vec2 uv = vec2(p.x / 0.56 + 0.5, (0.66 - nose) / 0.26);
        return uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0 ? mix(green, letter, texture2D(uBadge, uv * vec2(1.0, 0.44)).a) : green;
    }
    return paint;
}`;

/** Faróis e lanternas acesos, de 0 a 1: um valor só para toda a frota. */
export const lamps = { value: 0 };

export function carMaterial(drive = new THREE.Vector4(0, 0, 0, 0), lit = { value: 0 }, odo = { value: 0 }, door = { value: new THREE.Vector4() }, damage = null) {
    const material = new THREE.MeshStandardMaterial({ map: atlas(), roughness: 0.24, metalness: 0.3, envMapIntensity: 1.25 });
    material.name = 'orlaCars';
    material.defaultAttributeValues = { aDamage: [0, 0, 0, 0] };
    const hub = '(vCar.z - (vCar.z > 0.5 ? 0.08 : 0.055))';
    material.onBeforeCompile = (sh) => {
        sh.uniforms.uNight = night;
        sh.uniforms.uTrafficLamps = lit;
        sh.uniforms.uBadge = { value: badge() };
        sh.uniforms.uCarHorizon = horizon;
        sh.uniforms.uCarZenith = zenith;
        // Um vetor para a frota inteira. Só o carro do visitante lê o esterço,
        // a suspensão (arfagem e rolagem) e o estado das lanternas de freio e ré.
        sh.uniforms.uDrive = { value: drive };
        sh.uniforms.uOdo = odo;
        sh.uniforms.uDamage = { value: damage };
        sh.uniforms.uCrewMap = crewSheet.map;
        sh.uniforms.uCrewCell = crewSheet.cell;
        // Centro do carro com a porta aberta e o lado do vão (porta.js).
        sh.uniforms.uDoor = door;
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nuniform vec4 uDrive;\nuniform float uOdo;\nuniform vec4 uDoor;\nflat varying float vGap;\nattribute vec4 aCar;\nattribute vec4 aCrew;\nattribute vec4 aGlass;\nattribute vec4 aDamage;\nflat varying vec4 vDamage;\nflat varying vec4 vGlass;\nvarying vec3 vEye;\nflat varying float vCrew;\nflat varying vec2 vShot;\nvarying vec4 vCar;\nvarying vec3 vBody;\nvarying vec3 vDent;')
            .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
                vCar = aCar;
                vBody = position;
                vCrew = aCrew.x;
                vShot = floor(aCrew.yz + 0.004);
                vGlass = aGlass;
                vDamage = aDamage;
                vGap = uDoor.w != 0.0 && distance(instanceMatrix[3].xyz, uDoor.xyz) < 0.06 ? uDoor.w : 0.0;
                // Nos carros da balsa aCrew tem um único canal (w = 1).
                float plate = aCrew.w < 4.0 ? 8000.0 + floor(aCrew.x * 999.0) : floor(aCrew.w / 4.0) - 1.0;
                vDent = vec3(0.0, mod(aCrew.w, 4.0) - 1.0, plate);
                vEye = transpose(mat3(instanceMatrix)) * (cameraPosition - instanceMatrix[3].xyz);
                float axle = position.z > 0.0 ? aCar.x : aCar.y;
                // Roda com raio próprio (motos.js) vem somada de 1.
                float radius = aCar.z > 0.9 ? aCar.z - 1.055 : ${hub};
                mat2 spin = mat2(1.0);
                mat2 steering = mat2(1.0);
                float role = mod(aCar.w, 10.0);
                bool turns = position.z > 0.0 && (role > 3.5 && role < 5.5 || aCar.w > 9.5);
                if (role > 3.5 && role < 5.5) {
                    // A frota roda pela posição na avenida; o jogador, pela distância percorrida.
                    float turn = -(aCrew.x >= 2.0 ? uOdo : instanceMatrix[3].x * sign(instanceMatrix[2].x)) / radius;
                    spin = mat2(cos(turn), sin(turn), -sin(turn), cos(turn));
                    objectNormal.zy = spin * objectNormal.zy;
                }
                if (turns && aCrew.x >= 2.0) {
                    float a = uDrive.x;
                    steering = mat2(cos(a), sin(a), -sin(a), cos(a));
                    objectNormal.xz = steering * objectNormal.xz;
                }`)
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                if (role > 3.5 && role < 5.5 || turns) {
                    if (role < 5.5 && role > 3.5) {
                        transformed.zy = vec2(axle, radius) + spin * (transformed.zy - vec2(axle, radius));
                        int tyre = (position.x > 0.0 ? 1 : 2) * (position.z > 0.0 ? 1 : 4);
                        if ((int(aDamage.w) & tyre) != 0) {
                            transformed.y = max(0.004, transformed.y - radius * 0.165);
                            if (role < 4.5) transformed.x += sign(position.x) * 0.02 * (1.0 - smoothstep(0.0,0.09,transformed.y));
                        }
                    }
                    if (turns && aCrew.x >= 2.0) {
                        vec2 pivot = aCar.z < 0.36 || aCar.z > 0.9 ? vec2(0.0, axle - min(aCar.z, 0.355) * 0.7) : vec2(sign(position.x) * (aCar.z > 0.5 ? 1.12 : 0.76), axle);
                        transformed.xz = pivot + steering * (transformed.xz - pivot);
                    }
                } else {
                    if (aCrew.x >= 2.0) transformed.y += position.z * uDrive.y - position.x * uDrive.z;
                    // Comprimir só o balanço além do eixo, preservando cabine e rodas.
                    float dent = max(0.0, position.z > 0.0 ? aCrew.y - vShot.x : aCrew.z - vShot.y);
                    dent = dent < 0.008 ? 0.0 : dent;
                    if (dent > 0.0) {
                        vDent.x = dent * smoothstep(0.28, 0.8, abs(position.z) - abs(axle)) * (1.0 - smoothstep(0.9, 1.6, position.y));
                        transformed.z -= sign(position.z) * vDent.x * (0.24 - 0.08 * abs(position.x));
                        transformed.y += vDent.x * (0.1 * position.x + 0.06);
                    }
                }`);
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>\nuniform vec4 uDrive;\nflat varying float vGap;\nuniform float uTrafficLamps;\nuniform vec3 uCarHorizon, uCarZenith;\nvarying vec4 vCar;\nvarying vec3 vBody;\nvarying vec3 vDent;\nvec4 carMask;\nfloat carGloss;\n${CABIN}\n${CRACKS}\n${PATROL}`)
            .replace('#include <map_fragment>', `carMask = texture2D(map, vMapUv);
                if (carMask.r + carMask.b > 1.4) carMask = vec4(0.0, 0.0, 0.0, plateInk(map));
                carGloss = 0.0;`)
            .replace('#include <color_fragment>', `
                vec3 paint = diffuseColor.rgb;
                #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA) || defined(USE_INSTANCING_COLOR)
                    paint *= vColor.rgb;
                #endif
                // 12 a 19 são as peças 2 a 9 que viram com o guidão da moto.
                if (vCar.w == 22.0 && (vCrew > 0.0 || vDamage.w > 255.5)) discard;
                float piece = vCar.w == 22.0 ? 9.0 : vCar.w > 10.5 ? vCar.w - 10.0 : vCar.w;
                bool patrol = (vCrew > 1.0 && vCrew < 2.0) || vCrew > 3.0 || vCrew < 0.0;
                if (abs(piece - 1.0) < 0.5) {
                    // redoma do conversível: só existe onde o raio encontra banco ou gente
                    vPix = length(fwidth(normalize(vBody - vEye))) * 0.7;
                    diffuseColor.rgb = cabin(vBody, normalize(vBody - vEye), false) * 0.95;
                    if (!cabinHit) discard;
                    carMask = vec4(0.0);
                } else if (piece < 0.5) {
                    // arco de roda recortado e sua sombra na lataria
                    vec2 a = vec2(vBody.z - (vBody.z > 0.0 ? vCar.x : vCar.y), vBody.y - ${hub});
                    float arch = length(a) - vCar.z;
                    if (arch < 0.0) discard;
                    // faixa azul da frota municipal
                    if (vCar.z > 0.5) paint = mix(paint, vec3(0.012, 0.13, 0.34), step(0.72, vBody.y) * step(vBody.y, 1.28));
                    if (patrol) paint = patrolPaint(paint, map);
                    else if (isTaxi(paint)) paint = taxiPaint(paint, map);
                    // O motorista fica à esquerda. As portas do ônibus são só à direita.
                    if (vCar.z > 0.5 && vBody.x > 1.15 && vBody.y > 1.59 && vBody.y < 2.52 && vBody.z > 4.37 && vBody.z < 5.75)
                        carMask = vec4(0.0,1.0,0.0,0.12);
                    bool gap = false;
                    if (vGap != 0.0 && vBody.x * vGap > 0.3) {
                        bool low = vCar.z > 0.379 && vCar.z < 0.39;
                        float belt = vCar.z > 0.4 ? 1.02 : low ? 0.82 : 0.88;
                        float roof = vCar.z > 0.4 ? 1.62 : low ? 1.2 : 1.42;
                        float front = 0.72 - 0.48 * clamp((vBody.y - belt) / (roof - belt), 0.0, 1.0);
                        gap = vBody.z > -0.4 && vBody.z < front && vBody.y > 0.32 && vBody.y < roof;
                        if (gap) carMask = vec4(0.0, 1.0, 0.0, 0.12);
                    }
                    vec3 interior = vec3(0.014,0.022,0.026);
                    vPix = length(fwidth(normalize(vBody - vEye))) * 0.7;
                    if (carMask.g > 0.3) interior = cabin(vBody, normalize(vBody - vEye), vCar.z > 0.5);
                    bool open = false;
                    vec2 web = vec2(0.0);
                    if (carMask.g > 0.3 && (vShot.x > 0.5 || vGlass.y > 0.5)) {
                        float belt = vCar.z > 0.5 ? 1.36 : vCar.z > 0.4 ? 1.02 : vCar.z > 0.379 && vCar.z < 0.39 ? 0.82 : 0.88;
                        bool flank = vMapUv.x * 1024.0 < 575.0;
                        bool busSide = flank && vCar.z > 0.5;
                        float divider = abs(vCar.z - 0.383) < 0.001 ? -0.46 : 0.0;
                        int pane = flank ? (vBody.x > 0.0 ? 4 : 16) * (vBody.z > divider ? 1 : 2) : vBody.z > 0.0 ? 1 : 2;
                        int broken = int(vShot.x + 0.5);
                        if (busSide) {
                            int bay = int(clamp(floor((vBody.z + 5.07) / 1.44 + 0.5), 0.0, 7.0));
                            pane = 4 << (bay + (vBody.x > 0.0 ? 0 : 8));
                            broken = int(vGlass.y + 0.5) << 2;
                        }
                        if ((broken & pane) != 0) {
                            if (pane == 1) web = cracks(belt, vCar.z > 0.5);
                            else {
                                // Grãos de temperado presos na canaleta. A inclinação das faces
                                // e a altura dos aglomerados variam ao longo do mesmo vidro.
                                float along = flank ? vBody.z : vBody.x;
                                float sill = belt + 0.03;
                                if (vCar.z > 0.5) {
                                    bool door = abs(vBody.z + 0.5) < 0.62 || (vBody.x < 0.0 && abs(vBody.z - 5.05) < 0.62);
                                    sill = !flank ? 1.95 : door ? 0.64 : 1.57;
                                } else if (!flank) {
                                    sill = abs(vCar.z - 0.375) < 0.001 ? 1.04 : abs(vCar.z - 0.425) < 0.001 ? 1.16 :
                                        vCar.z > 0.379 && vCar.z < 0.39 ? 0.95 : belt + 0.09;
                                }
                                float strip = along * 47.8 + 0.38 * sin(along * 56.0) + (vBody.y - sill) * 17.0;
                                float h = fract(sin(floor(strip) * 31.1 + sign(vBody.x)) * 215.4);
                                float jag = h * h * 0.033 + h * 0.012 - abs(fract(strip) - 0.46) * 0.015;
                                open = vBody.y > sill + jag;
                                // Aberto dos dois lados: preservar bancos e pessoas,
                                // deixar o cenário passar onde o raio não tocou nada.
                                if (open && flank && !busSide && !cabinHit && daylight(map, broken, divider, vMapUv.y)) discard;
                                web.x = open ? 0.0 : 0.19 + 0.49 * fract(3.5 * h) + 0.31 * step(jag - 0.004, vBody.y - sill);
                            }
                        }
                    }
                    vec3 other = mix(vec3(carMask.a * carMask.a), mix(interior * (open ? 1.0 : 0.74), vec3(0.62, 0.72, 0.69), web.x * 0.72) * (1.0 - web.y), carMask.g);
                    other = mix(other, vBody.z > 0.0 ? vec3(0.86, 0.9, 0.94) * (0.02 + carMask.a * carMask.a) : vec3(0.42, 0.012, 0.01) * (0.4 + 1.2 * carMask.a), carMask.b);
                    diffuseColor.rgb = mix(other, paint * mix(1.0, carMask.a, 0.6), carMask.r);
                    diffuseColor.rgb *= mix(0.55, 1.0, smoothstep(0.15, 0.75, vBody.y)) * (0.5 + 0.5 * smoothstep(-0.02, 0.018, arch));
                    carGloss = max(carMask.r, max(carMask.g, carMask.b));
                    if (open) { carGloss = 0.0; carMask = vec4(0.0); }
                    else carGloss *= 1.0 - 0.6 * web.x;
                    if (gap) { carGloss = 0.0; carMask = vec4(0.0); }
                    if (vDent.x > 0.0) {
                        float scratch = abs(vBody.y - 0.58 + 0.08 * sin(vBody.x * 9.0) - 0.05 * sin(vBody.z * 19.0));
                        float scuff = vDent.x * (0.32 + 0.55 * (1.0 - smoothstep(0.0, 0.05, scratch)));
                        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.12, 0.11, 0.1), scuff);
                        carGloss *= 1.0 - scuff;
                    }
                } else if (piece > 10.5) {
                    // acrílico do para-brisa da moto: trama de pixels, mais fechada na incidência rasante
                    float rim = 1.0 - abs(dot(normalize(vViewPosition), normalize(vNormal)));
                    if (mod(floor(gl_FragCoord.x) + 2.0 * mod(floor(gl_FragCoord.y), 2.0), 4.0) > 0.5 + 2.4 * rim * rim) discard;
                    diffuseColor.rgb = vec3(0.5, 0.56, 0.6);
                    carGloss = 0.9;
                    carMask = vec4(0.0);
                } else if (piece < 2.5) {
                    diffuseColor.rgb = vec3(0.006);
                    carMask = vec4(0.0);
                } else if (piece < 3.5) {
                    if (patrol && vCar.z < 0.36) paint = patrolPaint(paint, map);
                    diffuseColor.rgb = paint;
                    carGloss = 1.0;
                    carMask = vec4(1.0, 0.0, 0.0, 1.0);
                } else if (piece < 4.5) {
                    diffuseColor.rgb = vec3(0.016);
                    carMask = vec4(0.0);
                } else if (piece < 5.5) {
                    diffuseColor.rgb = vec3(carMask.a * carMask.a);
                    carGloss = carMask.a;
                    carMask = vec4(0.0);
                } else {
                    // peças das motos (motos.js): cromado, farol, lanterna, borracha e placa
                    carMask = vec4(0.0);
                    if (piece > 9.5) diffuseColor.rgb = vec3(plateInk(map));
                    else if (piece < 6.5) { diffuseColor.rgb = vec3(0.42, 0.43, 0.45); carGloss = 1.0; }
                    else if (piece < 7.5) { diffuseColor.rgb = vec3(0.8, 0.84, 0.88); carGloss = 0.8; carMask.b = carMask.a = 1.0; }
                    else if (piece < 8.5) {
                        // lanterna atrás; na frente, pisca âmbar apagado
                        diffuseColor.rgb = vBody.z > 0.0 ? vec3(0.62, 0.2, 0.012) : vec3(0.4, 0.012, 0.01);
                        carGloss = 0.8;
                        carMask.b = vBody.z > 0.0 ? 0.0 : 1.0;
                    } else { diffuseColor.rgb = vec3(0.021); carGloss = 0.22; }
                }
                if (carMask.b > 0.5 && vDamage.w > 0.5 && vBody.y < 2.0) {
                    int lamp = (vBody.x > 0.0 ? 16 : 32) * (vBody.z > 0.0 ? 1 : 4);
                    if ((int(vDamage.w) & lamp) != 0) {
                        carMask.b = 0.0;
                        carGloss *= 0.28;
                        diffuseColor.rgb *= 0.17;
                    }
                }
                // Só as instâncias perfuradas por perto consultam a textura.
                // A tinta lascada em volta expõe metal, a borracha permanece fosca.
                if (vDamage.x > 0.5 && carMask.g < 0.3) {
                    for (int i = 0; i < ${PUNCTURES}; i++) {
                        vec4 mark = texelFetch(uDamage, ivec2(i, int(vDamage.x) - 1), 0);
                        if (mark.w == 0.0) break;
                        vec3 dp = vBody - mark.xyz;
                        float d2 = dot(dp,dp);
                        if (d2 > 0.0016) continue;
                        float r = sqrt(d2);
                        vec3 v = dp / max(0.001,r);
                        float grain = fract(sin(dot(floor(vBody*485.0),vec3(41.5,19.7,32.8))) * 1945.0);
                        float curl = sin(dot(v,vec3(8.1,10.7,12.3)) + dot(mark.xyz,vec3(24.0,15.0,42.0)));
                        float edge = r + 0.0016 * curl + 0.002 * (grain - 0.5);
                        float shade = clamp(0.48 - v.y*.37 + v.z*.21,0.13,1.0);
                        float lip = 1.0 - smoothstep(0.012,0.017,edge);
                        float raw = mark.w == 2.0 ? 0.046 : mark.w >= 3.0 ? 0.97 : 0.69;
                        vec3 steel = vec3(0.87,0.91,0.96) * raw * shade * (0.42 + grain);
                        float chip = 1.0 - smoothstep(0.014,0.036,r);
                        diffuseColor.rgb *= 1.0 + (shade - 0.92) * chip;
                        diffuseColor.rgb = mix(diffuseColor.rgb,steel,lip);
                        diffuseColor.rgb *= smoothstep(0.007,0.011,edge);
                        carGloss *= 1.0 - chip;
                        carMask *= 1.0 - chip;
                    }
                }`)
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.85, mix(roughness, 0.05, carMask.g), carGloss);')
            .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = mod(vCar.w, 10.0) > 4.5 && mod(vCar.w, 10.0) < 6.5 ? 0.8 * carGloss : metalness * carMask.r;')
            .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
                material.specularColorBlended = mix(material.specularColorBlended, vec3(0.1, 0.11, 0.115), carMask.g);
                material.specularColor = mix(material.specularColor, vec3(0.1, 0.11, 0.115), carMask.g);`)
            .replace('#include <emissivemap_fragment>', `
                if (vCar.w > 6.5 && carMask.b > 0.5) {
                    float lights = vCrew > 0.0 ? max(uNight, max(uTrafficLamps, vBody.z > 0.0 ? 0.35 : 0.2)) : 0.0;
                    totalEmissiveRadiance += (vBody.z > 0.0 ? vec3(6.8, 6.2, 5.2) : vec3(2.6, 0.09, 0.04)) * lights;
                    if (vCrew >= 2.0 && vBody.z < 0.0) totalEmissiveRadiance += vec3(3.4, 0.12, 0.05) * max(0.0, uDrive.w);
                }
                if (vCar.w < 0.5) {
                    bool board = vCar.z > 0.5 && vBody.y > 2.0;
                    // Vidro fumê e verniz: a incidência rasante reflete mais
                    // o horizonte. Preservar a vista da cabine olhando de frente.
                    if (carGloss > 0.1) {
                        vec3 eye = normalize(vViewPosition);
                        vec3 ray = (vec4(reflect(-eye, normal), 0.0) * viewMatrix).xyz;
                        float edge = 1.0 - clamp(dot(eye, normal), 0.0, 1.0);
                        float grazing = edge * edge * edge;
                        float elevation = ray.y + 0.08;
                        vec3 sky = mix(uCarHorizon, uCarZenith, smoothstep(0.0, 0.7, elevation));
                        vec3 light = mix(uCarZenith * 0.15, sky, smoothstep(-0.17, 0.04, elevation));
                        float reflection = carMask.g * (0.052 + 0.46 * grazing) + carMask.r * (0.013 + 0.15 * grazing) + carMask.b * (0.05 + 0.4 * grazing);
                        totalEmissiveRadiance += light * reflection * carGloss;
                    }
                    vec3 glow = board ? vec3(2.4, 1.05, 0.12) : vBody.z < 0.0 ? vec3(3.4, 0.12, 0.05) : vec3(6.4, 5.8, 4.8);
                    if (!board) glow *= vBody.z < 0.0 ? 0.4 + 1.2 * carMask.a : 1.15 * carMask.a * carMask.a;
                    float lights = vCrew > 0.0 && vCrew < 2.0 ? max(uNight, uTrafficLamps) : uNight;
                    totalEmissiveRadiance += glow * carMask.b * (board ? 0.35 + uNight : lights);
                    if ((vDent.y > 1.5 ? abs(vBody.x) : vBody.x * vDent.y) > 0.55) totalEmissiveRadiance += vec3(6.8, 2.1, 0.04) * carMask.b;
                    if (vCrew >= 2.0 && vBody.z < 0.0 && !board) {
                        totalEmissiveRadiance += glow * carMask.b * max(0.0, uDrive.w);
                        if (uDrive.w < 0.0 && abs(vBody.x) < 0.66) totalEmissiveRadiance += vec3(3.0) * carMask.b;
                    }
                    // salão do ônibus aceso; no carro, só o brilho do painel
                    totalEmissiveRadiance += carMask.g * uNight * (vCar.z > 0.5 ? diffuseColor.rgb * 0.78 + vec3(0.034,0.042,0.046) : diffuseColor.rgb * 0.15);
                }`);
    };
    material.customProgramCacheKey = () => 'orlaCars';
    return material;
}

/** Altura da carroceria a `u` m do centro (+ = frente): para-choque, capô, para-brisa e teto. */
export function carTop(kind, u) {
    const s = carSpecs(kind);
    return curve(s.top, clamp(u / (s.L / 2), -1, 1));
}

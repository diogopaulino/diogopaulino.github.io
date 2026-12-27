/**
 * Esculturas, bustos, faróis e passarelas da orla, de José Menino à Ponta da Praia.
 *
 * MEDIDA: posição de cada peça (OpenStreetMap, ver MONUMENTS e LIGHTHOUSES em config.js);
 * altura dos faróis nº 2 (17 m) e nº 4 (12 m) e a cor das faixas (carta náutica no mapa);
 * posição e comprimento das passarelas da areia.
 *
 * PELAS FOTOS: desenho e cor de Santo Antônio, Saturnino de Brito, Imigrantes Japoneses,
 * Descobrimento da América, João Otávio, Tobias de Aguiar, Santos Dumont, Martins Fontes,
 * Pioneiro do Surfe, faróis, passarelas e Marco da Ponta da Praia.
 *
 * ESTIMATIVA (sem foto livre encontrada): onça, leão, Poeta do Mar, relógio de sol, Rotary,
 * Maçom, Praça Molay, Paulo Gonçalves, Tamandaré, Imigrantes, Iemanjá e Duque de Caxias têm
 * só o ponto e o nome do mapa; a figura é do modelo. As alturas das estátuas saem da
 * proporção com pessoas e postes nas fotos.
 */
import * as THREE from 'three';
import { applyWorldUV } from '../../shared/gfx/core.js';
import { MONUMENTS, LIGHTHOUSES, BEACH_BRIDGES, X_WEST, X_EAST, bridgeY, worldGroundY, unwarpZ, mapX, mapZ } from './config.js';
import { surf, steel, lit, glass } from './batch.js';
import { S } from './ground.js';
import { P } from './props.js';
import { Y, WHITE, dressed, bronze, frame, discGeo, waterDisc, drum, arcJet } from './masonry.js';

const DARK_BRONZE = 0x857a64;
const GRANITE = 0xaaa59b;

/** Tronco de cone entre dois pontos. */
function limb(a, b, r0, r1, color, seg = 8) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const g = new THREE.CylinderGeometry(r1, r0, d.length(), seg);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    return P.geo(g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), color);
}

/** Cabeça modelada: crânio, queixo, nariz, cabelo e orelhas, com o rosto em +z. */
function head(x, y, z, r, color, { hair = 1, beard = false } = {}) {
    const out = [
        P.sphere(r, x, y, z, color, 0.86, 1.12, 0.98, 14, 10),
        P.sphere(r * 0.62, x, y - r * 0.55, z + r * 0.24, color, 0.92, 0.8, 0.95, 10, 7),
        P.sphere(r * 0.2, x, y - r * 0.02, z + r * 0.98, color, 0.7, 1.3, 1, 7, 5),
        P.box(r * 0.95, r * 0.12, r * 0.2, x, y + r * 0.24, z + r * 0.84, color)
    ];
    for (const s of [-1, 1]) out.push(P.sphere(r * 0.2, x + s * r * 0.86, y, z, color, 0.5, 1.2, 0.8, 6, 5));
    if (hair) out.push(P.sphere(r * 1.05, x, y + r * 0.22, z - r * 0.12, color, 0.92, 1, 1.02, 12, 8));
    if (beard) out.push(P.sphere(r * 0.6, x, y - r * 0.85, z + r * 0.36, color, 0.9, 1.1, 0.8, 8, 6));
    return out;
}

/**
 * Figura em pé de altura `h`, de frente para +z. `coat` é a barra do casaco (fração da
 * altura; 0,03 = hábito até o pé), `arms` traz cotovelo e mão de cada braço em frações de h.
 */
function figure(h, color, { coat = 0, arms = {}, x = 0, y = 0, z = 0, ry = 0, hair = 1, beard = false, skirt = false } = {}) {
    const u = (v) => v * h;
    const L = arms.l || [[-0.165, 0.62, 0.02], [-0.15, 0.46, 0.07]];
    const R = arms.r || [[0.165, 0.62, 0.02], [0.15, 0.46, 0.07]];
    const parts = [
        ...head(0, u(0.93), u(0.01), u(0.065), color, { hair, beard }),
        P.cyl(u(0.036), u(0.045), u(0.06), 0, u(0.85), 0, color, 8),
        P.cyl(u(0.105), u(0.082), u(0.24), 0, u(0.71), 0, color, 12),
        P.sphere(u(0.108), 0, u(0.81), 0, color, 1.12, 0.5, 0.82, 12, 7),
        P.sphere(u(0.09), 0, u(0.54), 0, color, 1.05, 0.8, 0.9, 12, 7)
    ];
    for (const s of [-1, 1]) {
        parts.push(limb([s * u(0.05), u(0.52), 0], [s * u(0.055), u(0.27), u(0.012)], u(0.058), u(0.042), color),
            limb([s * u(0.055), u(0.27), u(0.012)], [s * u(0.058), u(0.03), -u(0.005)], u(0.042), u(0.028), color),
            P.box(u(0.052), u(0.032), u(0.14), s * u(0.06), u(0.016), u(0.032), color));
    }
    if (coat || skirt) {
        const foot = skirt ? 0.03 : coat;
        const g = new THREE.CylinderGeometry(u(0.095), u(skirt ? 0.16 : 0.125), u(0.62 - foot), 18, 4, true);
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
            const a = Math.atan2(p.getZ(i), p.getX(i));
            const k = 1 + 0.07 * Math.sin(a * 9) * (0.6 - p.getY(i) / u(0.62));
            p.setX(i, p.getX(i) * k);
            p.setZ(i, p.getZ(i) * k * 0.86);
        }
        g.computeVertexNormals();
        const cloak = P.geo(g.translate(0, u((0.62 + foot) / 2), 0), color);
        parts.push(cloak);
    }
    for (const [s, [e, m]] of [[-1, L], [1, R]]) {
        const sh = [s * u(0.115), u(0.8), 0];
        const el = e.map(u);
        const hd = m.map(u);
        parts.push(limb(sh, el, u(0.04), u(0.032), color), limb(el, hd, u(0.032), u(0.022), color), P.sphere(u(0.028), ...hd, color, 1, 1, 1, 7, 5), P.sphere(u(0.034), ...el, color, 1, 1, 1, 7, 5));
    }
    for (const g of parts) g.rotateY(ry).translate(x, y, z);
    return parts;
}

/** Busto de altura `h` com a gola na base. */
function bust(y, h, color, { uniform = false, beard = false } = {}) {
    const parts = [
        ...head(0, y + h * 0.74, 0, h * 0.2, color, { beard }),
        P.cyl(h * 0.1, h * 0.14, h * 0.2, 0, y + h * 0.48, 0, color, 10),
        P.sphere(h * 0.42, 0, y + h * 0.26, 0, color, 1, 0.52, 0.56, 16, 8),
        P.cyl(h * 0.2, h * 0.16, h * 0.16, 0, y + h * 0.06, 0, color, 12)
    ];
    if (uniform) for (const s of [-1, 1]) {
        parts.push(P.sphere(h * 0.14, s * h * 0.38, y + h * 0.36, 0, color, 1.1, 0.4, 1, 9, 5));
        for (let k = 0; k < 4; k++) parts.push(P.sphere(h * 0.018, s * h * 0.06, y + h * (0.2 + k * 0.055), h * 0.23, color, 1, 1, 1, 6, 4));
    }
    return parts;
}

/** Placa de bronze gravada numa face voltada para +z. */
const plaque = (batch, key, lines, w, h, x, y, z, { bg = '#3a332a', fg = '#cdb98a' } = {}) => surf(batch.sign(160, Math.round(160 * h / w), w, h, (g, sw, sh) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, sw, sh);
    g.strokeStyle = fg;
    g.strokeRect(4, 4, sw - 8, sh - 8);
    g.fillStyle = fg;
    lines.forEach((t, i) => {
        let size = Math.min(17, sh / (lines.length + 1));
        do g.font = `600 ${size}px Georgia, serif`; while (g.measureText(t).width > sw - 16 && --size > 6);
        g.fillText(t, sw / 2, sh * (i + 1) / (lines.length + 1));
    });
}, { key: `placa:${key}`, rough: 0.4 }), 0.4, 0.5).translate(x, y, z);

/** Touceira baixa de folhas (dracena vermelha, pingo-de-ouro). */
function foliage(x, z, rx, rz, color, n, h = 0.5) {
    const out = [];
    for (let k = 0; k < n; k++) {
        const a = k * 2.4;
        const r = Math.sqrt((k + 0.5) / n);
        const px = x + Math.cos(a) * rx * r;
        const pz = z + Math.sin(a) * rz * r;
        for (let b = 0; b < 5; b++) {
            const l = h * (0.75 + ((k + b) % 5) * 0.12);
            const g = new THREE.ConeGeometry(0.055, l, 3, 1, true).scale(1, 1, 0.35).translate(0, l / 2, 0).rotateZ(b ? 0.62 : 0).rotateY(b * 1.57 + a);
            out.push(surf(P.geo(g.translate(px, 0.03, pz), color), 0.7));
        }
    }
    return out;
}
const flagpole = (x, z, h, color = 0x1f7a4a) => [steel(P.cyl(0.05, 0.07, h, x, h / 2, z, color, 8), 0.5), P.sphere(0.08, x, h, z, color)];

/** Cada peça recebe { batch, ground, f, site } e devolve as partes no referencial da obra (frente em +z). */
const WORKS = {
    // família em bronze sobre bloco alto de granito marrom com placa preta
    japoneses({ batch }) {
        const B = 2.55;
        const c = DARK_BRONZE;
        const man = figure(1.95, c, { x: -0.28, y: B, arms: { l: [[-0.27, 0.85, 0.08], [-0.47, 0.96, 0.16]] } });
        const hat = [P.cyl(0.24, 0.24, 0.03, -0.28, B + 1.93, 0.02, c, 14), P.cyl(0.13, 0.15, 0.14, -0.28, B + 2.0, 0.02, c, 12)];
        const woman = figure(1.72, c, { x: 0.42, y: B, z: -0.05, skirt: true, arms: { l: [[-0.17, 0.62, 0.06], [-0.2, 0.5, 0.2]] } });
        const child = figure(1.15, c, { x: 0.08, y: B, z: 0.36, coat: 0.3 });
        return [
            P.box(2.3, 0.2, 1.7, 0, 0.1, 0, 0x9c9184), surf(P.box(1.75, 2.3, 1.2, 0, 1.35, 0, 0x7a5846), 0.25), surf(P.box(1.62, 0.12, 1.1, 0, 2.52, 0, 0x6b4c3c), 0.25),
            surf(P.box(1.15, 1.5, 0.04, 0, 1.1, 0.61, 0x17191a), 0.12),
            plaque(batch, 'japoneses', ['AOS IMIGRANTES', 'JAPONESES'], 1.3, 0.3, 0, 2.1, 0.612, { bg: '#7a5846', fg: '#2a1c14' }),
            ...[...man, ...hat, ...woman, ...child].map(bronze),
            // pedra escura gravada no gramado
            surf(P.sphere(0.8, 2.6, 0.25, 1.5, 0x3a3d40, 1, 0.55, 0.6, 9, 6), 0.35),
            ...foliage(0, -1.6, 2.4, 0.5, 0x3f6a32, 26, 0.7)
        ];
    },
    // Saturnino: sobretudo, capa no braço e bengala, no canteiro vermelho e amarelo
    saturnino() {
        const c = 0x7f7866;
        const parts = figure(3.2, c, { coat: 0.2, beard: true, y: 0.35, arms: { r: [[0.17, 0.62, 0.03], [0.12, 0.44, 0.13]], l: [[-0.165, 0.63, -0.02], [-0.15, 0.47, 0.05]] } });
        parts.push(limb([0.38, 1.76, 0.42], [0.42, 0.36, 0.5], 0.03, 0.025, c), P.sphere(0.35, 0.36, 1.35, 0.3, c, 0.7, 1.5, 0.5));
        return [
            ...parts.map(bronze), bronze(P.box(1.1, 0.35, 1.1, 0, 0.17, 0, c)),
            ...foliage(0, 0, 2.5, 1.9, 0xb01c44, 70, 0.75).filter((_, k) => k > 6),
            ...foliage(0, 2.3, 2.8, 0.55, 0xd9c51f, 44, 0.4), ...foliage(0, -2.2, 2.8, 0.5, 0xd9c51f, 40, 0.4)
        ];
    },
    // metal escuro: velas, globo, cruz e figura no alto, sobre plataforma branca triangular
    descobrimento({ ground, f, site }) {
        const c = 0x555c5e;
        const tri = new THREE.Shape();
        tri.moveTo(-7.6, 1.2); tri.lineTo(7.2, 4.4); tri.lineTo(4.6, -4.2); tri.closePath();
        const g = new THREE.ExtrudeGeometry(tri, { depth: 0.45, bevelEnabled: false }).rotateX(-Math.PI / 2);
        ground.add(f.ground(applyWorldUV(g, 3)), S.concrete, 0xf1eee6, true);
        site.blockers.push({ ...f.point(0.6, 0), r: 2 });
        const parts = [];
        const sail = (r, w, y, x, z, ry, a0 = -1, a1 = 1) => {
            const q = new THREE.CylinderGeometry(r, r * 0.8, w, 14, 1, true, a0, a1 - a0).rotateY(ry).translate(x, y, z);
            const inner = q.clone();
            const idx = inner.index.array;
            for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
            inner.computeVertexNormals();
            parts.push(P.geo(q, c), P.geo(inner, 0x3c4244));
        };
        sail(1.5, 2.1, 2.6, 0.2, -0.4, 0.4); sail(1.15, 1.5, 4.3, 0.1, -0.2, 0.7); sail(0.95, 1.2, 2.4, 1.3, 0.3, -0.7); sail(0.8, 1.0, 3.6, 1.2, 0.2, -0.4);
        parts.push(P.cyl(0.07, 0.12, 6.4, 0.3, 3.6, 0, c, 8), P.cyl(0.05, 0.05, 2.6, 0.3, 4.9, 0, c, 6, 0, Math.PI / 2), P.sphere(0.62, -1.15, 2.6, 0.5, c, 1, 1, 1, 18, 12));
        for (const r of [0, 1.05]) parts.push(P.geo(new THREE.TorusGeometry(0.72, 0.035, 5, 28).rotateY(r).translate(-1.15, 2.6, 0.5), 0x50565a));
        parts.push(P.cyl(0.05, 0.05, 2.2, -1.15, 1.4, 0.5, c, 6), P.cyl(0.04, 0.04, 1.6, -1.15, 4.0, 0.5, 0xb9bdbf, 6), P.cyl(0.04, 0.04, 0.9, -1.15, 4.25, 0.5, 0xb9bdbf, 6, 0, Math.PI / 2));
        parts.push(...figure(1.5, c, { x: 0.3, y: 6.7, arms: { r: [[0.24, 0.86, 0.05], [0.4, 1.02, 0.08]] } }), ...figure(1.7, c, { x: 0.75, y: 0.8, z: 0.75, coat: 0.25 }));
        return [
            surf(P.sphere(1.9, 0.4, 0.45, 0, 0xcfcabd, 1.1, 0.55, 0.9, 14, 8), 0.7), ...parts.map((q) => surf(q, 0.5, 0.55)),
            ...[0, 1, 2, 3].flatMap((k) => flagpole(5 + k * 0.8, -2.6 + k * 1.9, 8.5)), ...foliage(4.4, -1.6, 1.4, 0.9, 0x4d7a35, 24, 0.9)
        ];
    },
    // homem magro ao lado do pranchão de madeira em pé, piso circular de pedra
    pioneiro({ batch, ground, f }) {
        ground.add(f.ground(discGeo(3.6, 3.6, 0.045, 3)), S.path, 0xb58f7e);
        const c = DARK_BRONZE;
        const B = 1.0;
        const plank = new THREE.Shape();
        plank.moveTo(-0.17, 0); plank.quadraticCurveTo(-0.34, 1.6, -0.27, 3.4); plank.quadraticCurveTo(-0.2, 4.1, 0, 4.25);
        plank.quadraticCurveTo(0.2, 4.1, 0.27, 3.4); plank.quadraticCurveTo(0.34, 1.6, 0.17, 0); plank.closePath();
        return [
            surf(P.box(1.7, 0.86, 1.25, 0, 0.43, 0, 0x8f918f), 0.3), surf(P.box(1.76, 0.08, 1.3, 0, 0.9, 0, 0x7c7f7e), 0.25),
            plaque(batch, 'pioneiro', ['PIONEIRO DO SURFE', 'OSMAR GONÇALVES', '1938'], 0.7, 0.42, 0, 0.46, 0.63),
            bronze(P.box(1.4, 0.1, 0.9, 0, B - 0.02, 0, c)), ...figure(1.95, c, { x: 0.32, y: B, arms: { l: [[-0.2, 0.68, 0.04], [-0.26, 0.6, 0.13]] } }).map(bronze),
            surf(P.geo(new THREE.ExtrudeGeometry(plank, { depth: 0.09, bevelEnabled: false }).rotateZ(0.02).translate(-0.4, B, 0.12), 0x9c9478), 0.45, 0.3)
        ];
    },
    martinsFontes({ batch }) {
        return [P.box(1.3, 0.18, 1.1, 0, 0.09, 0, 0xa7a28f), P.geo(new THREE.CylinderGeometry(0.42, 0.27, 1.85, 4).rotateY(Math.PI / 4).translate(0, 1.1, 0), 0xb0ab97),
            plaque(batch, 'martins', ['A MARTINS FONTES', 'SUA TERRA', 'E SUA GENTE'], 0.46, 0.4, 0, 1.68, 0.29, { bg: '#b0ab97', fg: '#3a372e' }), ...bust(2.02, 0.85, 0x857a64).map(bronze)];
    },
    onca: () => feline(0),
    leao: () => feline(1),
    poetaDoMar: () => [P.box(1.0, 0.7, 1.0, 0, 0.35, 0, GRANITE), ...figure(1.85, DARK_BRONZE, { y: 0.7, coat: 0.35, arms: { r: [[0.17, 0.62, 0.08], [0.07, 0.66, 0.16]] } }).map(bronze)],
    relogioDoSol: () => [P.cyl(1.5, 1.6, 0.35, 0, 0.17, 0, 0xc9c4b8, 28), P.cyl(0.9, 1.0, 0.5, 0, 0.55, 0, 0xdad5c9, 24),
        surf(P.cyl(0.95, 0.95, 0.04, 0, 0.82, 0, 0xefeade, 28), 0.5), bronze(P.box(0.03, 0.75, 1.2, 0, 1.05, 0, 0x5b4a30, 0, 0.42)),
        ...Array.from({ length: 12 }, (_, k) => P.box(0.05, 0.02, 0.18, Math.sin(k * Math.PI / 6) * 0.78, 0.85, Math.cos(k * Math.PI / 6) * 0.78, 0x3a332a, k * Math.PI / 6))],
    rotary: ({ batch }) => [P.box(1.2, 1.5, 0.5, 0, 0.75, 0, GRANITE), ...gear(0, 2.1, 0.55), plaque(batch, 'rotary', ['ROTARY CLUB', 'DE SANTOS'], 0.8, 0.4, 0, 0.9, 0.26)],
    macon: ({ batch }) => [P.box(1.1, 1.7, 0.55, 0, 0.85, 0, GRANITE), plaque(batch, 'macon', ['AO MAÇOM'], 0.7, 0.3, 0, 0.75, 0.285),
        bronze(limb([-0.35, 1.75, 0.05], [0, 2.75, 0.05], 0.05, 0.03, 0x8a6a34)), bronze(limb([0.35, 1.75, 0.05], [0, 2.75, 0.05], 0.05, 0.03, 0x8a6a34)),
        bronze(limb([-0.42, 2.35, 0], [0, 1.85, 0], 0.05, 0.05, 0x8a6a34)), bronze(limb([0.42, 2.35, 0], [0, 1.85, 0], 0.05, 0.05, 0x8a6a34))],
    molay: ({ batch }) => [P.box(1.0, 1.4, 0.6, 0, 0.7, 0, GRANITE), plaque(batch, 'molay', ['PRAÇA', 'ORDEM DeMOLAY'], 0.8, 0.4, 0, 0.9, 0.31), ...bust(1.4, 0.8, DARK_BRONZE, { beard: true }).map(bronze)],
    // hábito franciscano, bloco de pedra avermelhada no espelho oval cercado de capim
    santoAntonio({ batch, ground, f, site }) {
        const RX = 6.2;
        const RZ = 4.1;
        ground.add(f.ground(discGeo(RX + 0.9, RZ + 0.9, 0.06)), S.grass, 0xffffff);
        batch.add([waterDisc(RX - 0.7, RZ - 0.7, 0.42, 0x9fb79a)], f.m, { real: true, cast: false });
        const kerb = new THREE.TorusGeometry(1, 0.16, 6, 56).rotateX(Math.PI / 2);
        const parts = [P.geo(kerb.clone().scale(RX - 0.6, 2.2, RZ - 0.6).translate(0, 0.25, 0), 0xe2dcc8), P.geo(kerb.scale(RX + 0.9, 1.6, RZ + 0.9).translate(0, 0.12, 0), 0x8d8371)];
        for (let k = 0; k < 420; k++) {
            const a = k * Math.PI / 210;
            const r = 1 + (k % 4) * 0.035;
            const l = 0.5 + (k % 5) * 0.08;
            const g = new THREE.ConeGeometry(0.05, l, 3, 1, true).translate(0, l / 2, 0).rotateZ((k % 5 - 2) * 0.3).rotateY(k * 2.4);
            parts.push(surf(P.geo(g.translate(Math.cos(a) * RX * r, 0.12, Math.sin(a) * RZ * r), k % 9 ? 0x4f7a30 : 0xd9a62a), 0.8));
        }
        const c = 0x8a8a70;
        const B = 1.55;
        // bloco bruto: caixa com os cantos deslocados
        const rock = new THREE.BoxGeometry(1.55, 1.3, 1.35, 3, 3, 3);
        const p = rock.attributes.position;
        for (let i = 0; i < p.count; i++) {
            const n = Math.sin(p.getX(i) * 9 + p.getY(i) * 5) * Math.cos(p.getZ(i) * 7 - p.getY(i) * 4) * 0.06;
            p.setXYZ(i, p.getX(i) * (1 + n), p.getY(i), p.getZ(i) * (1 - n));
        }
        rock.computeVertexNormals();
        const saint = figure(3.0, c, { coat: 0.03, y: B, hair: 0, arms: { l: [[-0.17, 0.63, 0.05], [-0.13, 0.6, 0.2]], r: [[0.17, 0.63, 0.02], [0.17, 0.48, 0.1]] } });
        saint.push(P.geo(new THREE.TorusGeometry(0.15, 0.055, 6, 16).rotateX(Math.PI / 2 - 0.25).translate(0, B + 2.86, -0.01), c), P.geo(new THREE.TorusGeometry(0.33, 0.045, 6, 18).rotateX(Math.PI / 2).translate(0, B + 1.78, 0), c),
            limb([0.12, B + 1.72, 0.3], [0.14, B + 0.7, 0.36], 0.03, 0.035, c), P.sphere(0.3, 0, B + 2.42, -0.1, c, 1.0, 0.45, 0.75));
        for (let k = 0; k < 14; k++) {
            const a = k * Math.PI / 7;
            const from = [Math.cos(a) * (RX - 1), 0.45, Math.sin(a) * (RZ - 1)];
            site.streams.push(arcJet(f, from, [Math.cos(a) * 1.1, 1.0, Math.sin(a) * 1.0], 1.9, 0.02));
        }
        site.blockers.push({ ...f.point(0, 0), r: 4.4 }, { ...f.point(3.6, 0), r: 3 }, { ...f.point(-3.6, 0), r: 3 });
        return [...parts, surf(P.geo(rock.translate(0, 0.9, 0), 0x9a5f4c), 0.95), bronze(P.box(1.2, 0.12, 1.0, 0, B, 0, c)), ...saint.map(bronze)];
    },
    pauloGoncalves: ({ batch }) => [P.box(0.75, 1.7, 0.6, 0, 0.85, 0, GRANITE), plaque(batch, 'paulo', ['PAULO GONÇALVES', 'POETA'], 0.6, 0.3, 0, 1.1, 0.31), ...bust(1.7, 0.8, DARK_BRONZE).map(bronze)],
    tamandare: ({ batch }) => [P.box(2.4, 0.3, 2.4, 0, 0.15, 0, 0xc9c4b8), P.box(1.1, 2.0, 1.1, 0, 1.3, 0, GRANITE), plaque(batch, 'tamandare', ['ALMIRANTE', 'TAMANDARÉ'], 0.8, 0.45, 0, 1.5, 0.56),
        ...figure(2.1, DARK_BRONZE, { y: 2.3, coat: 0.38, beard: true, arms: { r: [[0.17, 0.62, 0.05], [0.1, 0.56, 0.14]] } }).map(bronze)],
    imigrantes: ({ batch }) => [P.box(3.4, 0.35, 2.2, 0, 0.17, 0, 0xc9c4b8), P.box(2.0, 1.1, 1.1, 0, 0.9, 0, GRANITE), plaque(batch, 'imigrantes', ['AOS IMIGRANTES'], 1.3, 0.35, 0, 0.95, 0.56),
        ...[...figure(1.95, DARK_BRONZE, { x: -0.45, y: 1.45, coat: 0.4 }), ...figure(1.75, DARK_BRONZE, { x: 0.35, y: 1.45, skirt: true }), P.box(0.45, 0.35, 0.25, -0.95, 1.65, 0.25, DARK_BRONZE)].map(bronze)],
    // busto entre muretas curvas concêntricas com três mastros
    santosDumont({ batch, site, f }) {
        const parts = [];
        const arc = (r, h, y, a0, a1, t = 0.35) => {
            const s = new THREE.Shape();
            s.absarc(0, 0, r, a0, a1, false);
            s.absarc(0, 0, r - t, a1, a0, true);
            s.closePath();
            parts.push(P.geo(new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 28 }).rotateX(-Math.PI / 2).translate(0, y, 0), 0xa39d8c));
        };
        arc(6.6, 0.45, 0, Math.PI, Math.PI * 2);
        arc(3.6, 0.75, 0, Math.PI, Math.PI * 2);
        arc(7.0, 0.95, 0, 0.12, Math.PI - 0.12, 0.45);
        parts.push(P.cyl(2.0, 2.0, 0.55, 0, 0.27, -1.4, 0xb3ad9d, 28), P.cyl(6.25, 6.25, 0.08, 0, 0.05, 0, 0xb09183, 40), P.box(0.75, 1.7, 0.75, 0, 1.4, -1.4, 0x9a9688));
        parts.push(...bust(2.25, 0.95, DARK_BRONZE).map((g) => bronze(g.translate(0, 0, -1.4))), bronze(P.cyl(0.3, 0.26, 0.12, 0, 3.17, -1.4, DARK_BRONZE, 14)));
        for (const [x, h] of [[-1.7, 8], [0, 10], [1.7, 8]]) parts.push(...flagpole(x, -3.0, h));
        parts.push(plaque(batch, 'dumont', ['SANTOS DUMONT'], 0.6, 0.3, 0, 1.6, -1.02));
        site.blockers.push({ ...f.point(0, -1.4), r: 2 });
        return parts;
    },
    // granito claro: homem e menino, a mão no ombro
    joaoOctavio({ batch }) {
        const c = 0xb9b4a6;
        const B = 2.0;
        return [P.box(1.75, 1.5, 1.5, 0, 0.75, 0, 0xaca798), P.box(1.3, 0.5, 1.0, 0, 1.75, 0, 0xb3ae9f), plaque(batch, 'joao', ['JOÃO OTÁVIO', 'DOS SANTOS'], 1.0, 0.4, 0, 0.95, 0.76, { bg: '#aca798', fg: '#4c473c' }),
            ...figure(2.35, c, { x: 0.18, y: B, coat: 0.3, hair: 0, arms: { l: [[-0.17, 0.66, 0.06], [-0.14, 0.7, 0.16]] } }), ...figure(1.75, c, { x: -0.28, y: B, z: 0.3, coat: 0.45 })];
    },
    tobias({ batch }) {
        const ped = new THREE.CylinderGeometry(0.75, 0.42, 1.7, 4).rotateY(Math.PI / 4).scale(1, 1, 0.75).translate(0, 0.95, 0);
        return [P.box(1.6, 0.14, 1.3, 0, 0.07, 0, 0xa8a393), P.geo(ped, 0xb4b09e), plaque(batch, 'tobias', ['TOBIAS DE AGUIAR'], 0.8, 0.2, 0, 1.6, 0.4), ...bust(1.8, 1.15, 0x857a64, { uniform: true }).map(bronze),
            ...[-1.6, -0.8, 0.8, 1.6].flatMap((x) => flagpole(x, -1.6, 7))];
    },
    iemanja: ({ batch }) => [P.cyl(1.5, 1.6, 0.5, 0, 0.25, 0, 0xdfe9ec, 24), P.box(0.9, 0.9, 0.9, 0, 0.9, 0, 0xf0eee8), plaque(batch, 'iemanja', ['IEMANJÁ'], 0.6, 0.25, 0, 0.95, 0.46, { bg: '#2f6fa8', fg: '#ffffff' }),
        ...figure(1.9, 0x8fc0dd, { y: 1.35, skirt: true, arms: { l: [[-0.2, 0.62, 0.08], [-0.27, 0.5, 0.17]], r: [[0.2, 0.62, 0.08], [0.27, 0.5, 0.17]] } })],
    // Fábio Montenegro (Novo Milênio dá a inscrição), Santini e Lanza: posição e tema do mapa, feitio estimado
    montenegro: ({ batch }) => [P.box(0.8, 1.7, 0.7, 0, 0.85, 0, GRANITE), plaque(batch, 'montenegro', ['AO POETA', 'FÁBIO MONTENEGRO', '1892 · 1920'], 0.6, 0.36, 0, 1.15, 0.36), ...bust(1.7, 0.85, DARK_BRONZE).map(bronze)],
    santini: ({ batch }) => [P.box(0.8, 1.6, 0.7, 0, 0.8, 0, 0x8f8a80), plaque(batch, 'santini', ['GIUSFREDO SANTINI'], 0.6, 0.2, 0, 1.15, 0.36), ...bust(1.6, 0.85, DARK_BRONZE).map(bronze)],
    lanza: ({ batch }) => [P.box(0.8, 1.6, 0.7, 0, 0.8, 0, GRANITE), plaque(batch, 'lanza', ['VICTÓRIO LANZA FILHO', 'PROFESSOR E SOCIÓLOGO'], 0.64, 0.26, 0, 1.15, 0.36), ...bust(1.6, 0.85, DARK_BRONZE).map(bronze)],
    // Cruzeiro do Aquário (1977): cruz com placa; proporção estimada
    cruzeiro: ({ batch }) => [P.box(1.7, 0.3, 1.7, 0, 0.15, 0, 0xc4c0b6), P.box(1.0, 0.7, 1.0, 0, 0.65, 0, 0xd8d4ca), P.box(0.3, 3.8, 0.3, 0, 2.9, 0, 0xe6e2d8), P.box(1.9, 0.3, 0.3, 0, 3.7, 0, 0xe6e2d8),
        plaque(batch, 'cruzeiro', ['28 · 11 · 77'], 0.6, 0.26, 0, 0.68, 0.51)],
    // Canhão do antigo Forte Augusto sobre reparo de alvenaria; feitio estimado
    canhao: () => [P.box(1.3, 0.55, 2.0, 0, 0.28, 0, 0xbab5a9), P.box(0.9, 0.3, 1.1, 0, 0.7, -0.1, 0xa8a397), limb([0, 1.02, -1.1], [0, 1.16, 1.35], 0.24, 0.15, 0x2b2c2e, 18), P.sphere(0.13, 0, 1.0, -1.25, 0x2b2c2e, 1, 1, 1, 12, 8),
        ...[[-0.95, 0.252], [-0.35, 0.226], [0.35, 0.2], [1.3, 0.19]].map(([z, r]) => P.geo(new THREE.CylinderGeometry(r, r, 0.07, 18).rotateX(Math.PI / 2 - 0.057).translate(0, 1.09 + z * 0.057, z), 0x35373a)), P.cyl(0.07, 0.07, 0.66, 0, 1.06, -0.1, 0x2b2c2e, 10, 0, Math.PI / 2)],
    caxias: ({ batch }) => [P.box(0.95, 1.8, 0.75, 0, 0.9, 0, GRANITE), plaque(batch, 'caxias', ['DUQUE DE CAXIAS', 'O PACIFICADOR'], 0.7, 0.35, 0, 1.15, 0.385), ...bust(1.8, 0.95, DARK_BRONZE, { uniform: true }).map(bronze)]
};

/** Felino branco em pé sobre pedestal; `mane` = juba do leão. */
function feline(mane) {
    const c = 0xf0ece2;
    const y = 1.35;
    const parts = [P.box(2.5, 0.2, 1.2, 0, 0.1, 0, 0xc9c4b8), P.box(2.1, 0.75, 0.85, 0, 0.55, 0, 0xdcd7cb), P.box(2.25, 0.12, 1.0, 0, 0.98, 0, 0xe8e4d9),
        P.sphere(0.34, -0.1, y + 0.42, 0, c, 2.0, 0.92, 0.85, 14, 9), P.sphere(0.3, 0.45, y + 0.5, 0, c, 1.05, 1.1, 0.95, 12, 8), P.sphere(0.2, 0.86, y + 0.78, 0, c, 1.15, 1, 0.95, 12, 8),
        P.sphere(0.11, 1.05, y + 0.72, 0, c, 1.2, 0.8, 0.95, 8, 6)];
    for (const s of [-1, 1]) {
        parts.push(limb([0.5, y + 0.4, s * 0.15], [0.55 + s * 0.08, y - 0.28, s * 0.16], 0.12, 0.07, c), limb([-0.62, y + 0.4, s * 0.16], [-0.66 - s * 0.08, y - 0.28, s * 0.17], 0.15, 0.07, c),
            P.box(0.2, 0.08, 0.13, 0.62 + s * 0.08, y - 0.28, s * 0.16, c), P.box(0.2, 0.08, 0.13, -0.6 - s * 0.08, y - 0.28, s * 0.17, c), P.sphere(0.055, 0.8, y + 0.97, s * 0.12, c, 1, 1.2, 0.7, 7, 5));
    }
    parts.push(P.tube([[-0.75, y + 0.5, 0], [-1.05, y + 0.25, 0.05], [-1.1, y - 0.1, 0.1], [-0.95, y - 0.24, 0.16]], 0.04, c, 6));
    if (mane) {
        parts.push(P.sphere(0.34, 0.68, y + 0.72, 0, c, 0.85, 1.15, 1.05, 12, 8), P.sphere(0.1, -0.94, y - 0.24, 0.17, c));
        for (let k = 0; k < 14; k++) {
            const a = k * Math.PI / 7;
            parts.push(P.sphere(0.12, 0.72, y + 0.74 + Math.cos(a) * 0.32, Math.sin(a) * 0.29, c, 1, 1.2, 1, 7, 5));
        }
    }
    return parts;
}
/** Engrenagem do Rotary. */
function gear(x, y, r) {
    const out = [bronze(P.geo(new THREE.TorusGeometry(r, r * 0.13, 7, 30).translate(x, y, 0), 0xb58a34)), bronze(P.cyl(r * 0.22, r * 0.22, 0.14, x, y, 0, 0xb58a34, 12, Math.PI / 2))];
    for (let k = 0; k < 24; k++) out.push(bronze(P.geo(new THREE.BoxGeometry(r * 0.12, r * 0.16, 0.14).translate(0, r * 1.16, 0).rotateZ(k * Math.PI / 12).translate(x, y, 0), 0xb58a34)));
    for (let k = 0; k < 3; k++) out.push(bronze(P.geo(new THREE.BoxGeometry(r * 0.12, r * 2, 0.08).rotateZ(k * Math.PI / 3).translate(x, y, 0), 0xb58a34)));
    return out;
}

/** Farol quadrangular de concreto: cinco faixas, base alargada, balcão com caixa e lanterna. */
function lighthouse({ h, band }) {
    const parts = [P.box(3.0, 0.6, 3.0, 0, 0.1, 0, 0x55534e), P.box(2.6, 0.5, 2.6, 0, 0.6, 0, band)];
    const H = h - 2.2;
    const n = 5;
    for (let k = 0; k < n; k++) parts.push(P.box(1.9, H / n, 1.9, 0, 0.8 + H * (k + 0.5) / n, 0, k % 2 ? 0xf5f3ed : band));
    const top = 0.8 + H;
    parts.push(P.box(2.7, 0.16, 2.7, 0, top + 0.08, 0, 0xf5f3ed), P.box(1.2, 1.1, 1.2, 0, top + 0.7, 0, 0xf5f3ed), P.box(1.4, 0.1, 1.4, 0, top + 1.28, 0, 0xd9d6ce));
    for (const s of [-1, 1]) {
        parts.push(steel(P.box(2.7, 0.05, 0.05, 0, top + 1.05, s * 1.3, 0xe4e4e0), 0.5), steel(P.box(0.05, 0.05, 2.7, s * 1.3, top + 1.05, 0, 0xe4e4e0), 0.5));
        for (const x of [-1.3, 0, 1.3]) parts.push(steel(P.box(0.05, 0.95, 0.05, x, top + 0.6, s * 1.3, 0xe4e4e0), 0.5));
    }
    parts.push(steel(P.cyl(0.035, 0.05, 1.5, 0.3, top + 2.0, 0.2, 0xa5a9ab, 6)), lit(P.cyl(0.16, 0.16, 0.34, 0, top + 1.5, 0, 0xfff2c8, 10), 14), steel(P.box(0.6, 0.05, 0.05, 0.3, top + 2.3, 0.2, 0xa5a9ab)));
    for (let y = 1.2; y < top; y += 0.4) parts.push(steel(P.box(0.4, 0.035, 0.05, 0, y, -1.0, 0x8c9194), 0.5));
    parts.push(P.box(0.8, 1.9, 0.06, 0, 1.75, 0.97, 0x3c4245));
    return parts;
}

/** Inox escovado: claro mesmo sem céu para refletir. */
const brushed = (g) => surf(g, 0.38, 0.35);

/**
 * Passarela da areia: tabuleiro de concreto em arco com a face de baixo pintada e guarda-corpo
 * de aço escovado com um círculo entre cada par de montantes (fotos dos Canais 4 e 6; o
 * laranja é do 4 e vale de estimativa para os outros, o verde é do 6). Coordenadas reais.
 */
function beachBridge(site, b) {
    const { ground, batch } = site;
    const n = 20;
    const w = b.wide + 0.15;
    const paint = b === BEACH_BRIDGES[5] ? 0x3f8a5b : 0xd8693a;
    const deck = [];
    const pos = [];
    const idx = [];
    const ys = Array.from({ length: n + 1 }, (_, i) => bridgeY(b, b.x + (2 * i / n - 1) * b.half));
    for (let i = 0; i <= n; i++) {
        const x = b.x + (2 * i / n - 1) * b.half;
        pos.push(x, ys[i], b.zr - w, x, ys[i], b.zr + w);
        if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    g.userData.real = true;
    ground.add(applyWorldUV(g, 3), S.concrete, 0xd6d2c8, true);
    const at = (i) => b.x + (2 * i / n - 1) * b.half;
    for (let i = 0; i < n; i++) {
        const x0 = at(i);
        const x1 = at(i + 1);
        const len = Math.hypot(x1 - x0, ys[i + 1] - ys[i]) + 0.03;
        const rz = Math.atan2(ys[i + 1] - ys[i], x1 - x0);
        const mx = (x0 + x1) / 2;
        const my = (ys[i] + ys[i + 1]) / 2;
        deck.push(P.box(len, 0.16, w * 2, mx, my - 0.09, b.zr, 0xb9b4a8, 0, 0, rz), surf(P.box(len, 0.1, w * 2 + 0.06, mx, my - 0.22, b.zr, paint, 0, 0, rz), 0.55));
        for (const s of [-1, 1]) {
            const z = b.zr + s * (w - 0.06);
            for (const [h, r] of [[0.16, 0.017], [0.9, 0.017], [1.08, 0.032]]) {
                deck.push(brushed(P.tube([[x0 - 0.01, ys[i] + h, z], [x1 + 0.01, ys[i + 1] + h, z]], r, 0xd2d5d4, 8)));
            }
            const post = (t, h, r) => deck.push(brushed(P.cyl(r, r, h, x0 + (x1 - x0) * t, ys[i] + (ys[i + 1] - ys[i]) * t + h / 2, z, 0xc9cccb, 8)));
            post(0, 1.08, 0.03);
            const ring = Math.min(0.35, (x1 - x0) * 0.36);
            for (const t of [0.5 - (ring + 0.08) / (x1 - x0), 0.5 + (ring + 0.08) / (x1 - x0)]) post(t, 0.9, 0.013);
            deck.push(brushed(P.geo(new THREE.TorusGeometry(ring, 0.017, 6, 26).translate(mx, my + 0.53, z), 0xd2d5d4)));
        }
        if (Math.abs(mx - b.x) < b.half * 0.82) for (const s of [-1, 1]) site.solids.push({ x0, x1, z0: b.zr + s * w - 0.08, z1: b.zr + s * w + 0.08 });
    }
    // encontros de concreto junto às paredes do canal
    for (const s of [-1, 1]) {
        const x = b.x + s * Math.min(5.2, b.half * 0.55);
        const y = bridgeY(b, x);
        deck.push(P.box(0.6, 2.6, w * 2 - 0.2, x, y - 1.5, b.zr, 0x8f897c));
    }
    batch.add(dressed(deck, 0.2), null, { real: true });
}

/** Marco da Ponta da Praia: coluna fina de concreto sobre base na água. */
function marco(site) {
    const f = frame(mapX(6085.4), mapZ(64));
    const C = 0x9c978b;
    const parts = [P.box(3.4, 3.2, 3.4, 0, -2.4, 0, 0x57544c), P.box(4.4, 0.45, 4.4, 0, -0.7, 0, C), P.box(1.5, 1.2, 1.5, 0, 0.1, 0, C), P.cyl(0.36, 0.46, 8.2, 0, 4.6, 0, C, 14), P.cyl(0.75, 0.36, 0.8, 0, 9.0, 0, C, 14), P.cyl(0.78, 0.78, 0.5, 0, 9.6, 0, C, 14)];
    for (let k = 0; k < 8; k++) parts.push(P.box(0.14, 0.4, 0.14, Math.cos(k * Math.PI / 4) * 0.6, 10.0, Math.sin(k * Math.PI / 4) * 0.6, C));
    site.batch.add(dressed(parts, 0.7), f.m, { real: true });
}

/** Santo Antônio olha para o mar; as demais obras ficam de frente para a avenida. */
const SEAWARD = new Set(['santoAntonio']);
const inside = (x) => x >= X_WEST && x < X_EAST;

/** Peças do trecho; `site` é o mesmo canteiro de obras de landmarks.js. */
export function monuments(site) {
    let any = false;
    for (const m of MONUMENTS) {
        if (!inside(m.x)) continue;
        any = true;
        const f = frame(m.x, m.z, SEAWARD.has(m.id) ? 0 : Math.PI, worldGroundY(m.x, m.z) + 0.02);
        const parts = WORKS[m.id]({ batch: site.batch, ground: site.ground, f, site });
        site.batch.add(dressed(parts, 0.8), f.m, { real: true });
        if (!['santoAntonio', 'santosDumont', 'descobrimento'].includes(m.id)) site.blockers.push({ x: m.x, z: m.z, r: 1.35 });
        if (m.id !== 'descobrimento') site.batch.halos.push({ x: m.x, y: Y + 0.5, z: unwarpZ(m.x, m.z), s: 1.1 });
    }
    for (const l of LIGHTHOUSES) {
        if (!inside(l.x)) continue;
        any = true;
        const f = frame(l.x, l.z, 0, worldGroundY(l.x, l.z));
        site.batch.add(dressed(lighthouse(l), 0.5), f.m, { real: true });
        site.blockers.push({ x: l.x, z: l.z, r: 1.9 });
        site.batch.halos.push({ x: l.x, y: f.m.elements[13] + l.h + 0.1, z: unwarpZ(l.x, l.z), s: 3.4 });
    }
    for (const b of BEACH_BRIDGES) if (inside(b.x)) { any = true; beachBridge(site, b); }
    if (inside(mapX(6085.4))) { any = true; marco(site); }
    return any;
}

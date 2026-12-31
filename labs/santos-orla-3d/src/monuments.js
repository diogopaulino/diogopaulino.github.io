/**
 * Esculturas, bustos, faróis e passarelas da orla, de José Menino à Ponta da Praia.
 *
 * MEDIDA: posição de cada peça (OpenStreetMap, ver MONUMENTS e LIGHTHOUSES em config.js);
 * altura dos faróis nº 2 (17 m) e nº 4 (12 m) e a cor das faixas (carta náutica no mapa);
 * posição e comprimento das passarelas da areia.
 *
 * PELAS FOTOS: desenho, cor e proporção de Santo Antônio, Saturnino de Brito, Imigrantes
 * Japoneses, Descobrimento da América, João Otávio, Tobias de Aguiar, Santos Dumont, Martins
 * Fontes, Pioneiro do Surfe, faróis, passarelas e Marco da Ponta da Praia (Wikimedia Commons);
 * onça, leão, Poeta do Mar, relógio de sol, Rotary, Maçom, DeMolay, Tamandaré, Os Imigrantes,
 * Montenegro, Cruzeiro, Caxias e "O pneu furou" (fotos do Novo Milênio, 2007).
 *
 * ESTIMATIVA: Iemanjá (só a descrição da Prefeitura: sereia negra de fibra, tons de cobre, ~2 m),
 * Paulo Gonçalves, Santini, Lanza e canhão. As alturas saem da proporção com pessoas e postes.
 *
 * As figuras são malhas esculpidas (statues.js); aqui ficam pedestais, placas e canteiros.
 * Nenhum rosto é retrato: a pose, a roupa e a proporção seguem as fotos, a feição não.
 */
import * as THREE from 'three';
import { applyWorldUV } from '../../shared/gfx/core.js';
import { MONUMENTS, LIGHTHOUSES, BEACH_BRIDGES, X_WEST, X_EAST, bridgeY, worldGroundY, unwarpZ, mapX, mapZ } from './config.js';
import { surf, steel, lit, glass } from './batch.js';
import { S } from './ground.js';
import { P } from './props.js';
import { statue, spot } from './statues.js';
import { pool } from './water.js';
import { Y, WHITE, dressed, bronze, frame, discGeo, drum, arcJet } from './masonry.js';

const DARK_BRONZE = 0x857a64;
const GRANITE = 0xaaa59b;

/** Tronco de cone entre dois pontos. */
function limb(a, b, r0, r1, color, seg = 8) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const g = new THREE.CylinderGeometry(r1, r0, d.length(), seg);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    return P.geo(g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), color);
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

/** Folha lanceolada arqueada, da base à ponta: `l` comprimento, `w` largura, `bend` quanto cai (rad). */
function blade(pos, col, idx, x, y, z, a, tilt, l, w, bend, c0, c1) {
    const n = 4;
    const at = pos.length / 3;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    let r = 0;
    let h = 0;
    for (let i = 0; i <= n; i++) {
        const t = i / n;
        const half = w * Math.sin(Math.PI * (0.12 + 0.88 * t)) ** 0.8;
        for (const s of [-1, 1]) {
            pos.push(x + ca * r - sa * half * s, y + h, z + sa * r + ca * half * s);
            for (let k = 0; k < 3; k++) col.push(c0[k] + (c1[k] - c0[k]) * t);
        }
        const e = tilt - bend * t;
        r += Math.cos(e) * l / n;
        h += Math.sin(e) * l / n;
        if (i < n) idx.push(at + i * 2, at + i * 2 + 1, at + i * 2 + 2, at + i * 2 + 1, at + i * 2 + 3, at + i * 2 + 2);
    }
}

/** Touceiras de folha comprida (dracena vermelha, pingo-de-ouro, moreia) numa elipse. */
function foliage(x, z, rx, rz, color, n, h = 0.5, inner = 0) {
    const pos = [];
    const col = [];
    const idx = [];
    const base = new THREE.Color(color);
    for (let k = 0; k < n; k++) {
        const a = k * 2.4;
        const r = inner + (1 - inner) * Math.sqrt((k + 0.5) / n);
        const light = 0.75 + ((k * 7) % 10) * 0.05;
        const tip = base.clone().multiplyScalar(light).toArray();
        const root = base.clone().multiplyScalar(light * 0.42).toArray();
        for (let b = 0; b < 13; b++) {
            const l = h * (0.8 + ((k * 3 + b * 5) % 7) * 0.07);
            blade(pos, col, idx, x + Math.cos(a) * rx * r, 0.02, z + Math.sin(a) * rz * r, b * 2.4 + k, 1.45 - (b % 5) * 0.2, l, h * 0.055, 0.5 + (b % 4) * 0.28, root, tip);
        }
    }
    // frente e verso
    const m = pos.length / 3;
    for (let i = 0; i < m * 3; i++) { pos.push(pos[i]); col.push(col[i] * 0.86); }
    for (let i = 0, t = idx.length; i < t; i += 3) idx.push(m + idx[i], m + idx[i + 2], m + idx[i + 1]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    // a normal puxada para cima deixa a touceira receber luz como um volume, sem lascas pretas
    const nor = g.attributes.normal.array;
    for (let i = 1; i < nor.length; i += 3) nor[i] += 0.9;
    g.normalizeNormals();
    return [surf(g, 0.55)];
}
const flagpole = (x, z, h, color = 0x1f7a4a) => [steel(P.cyl(0.05, 0.07, h, x, h / 2, z, color, 8), 0.5), P.sphere(0.08, x, h, z, color)];

/** Cada peça recebe { batch, ground, f, site } e devolve as partes no referencial da obra (frente em +z). */
const WORKS = {
    // família em bronze sobre bloco alto de granito marrom com placa preta
    japoneses({ batch, f, site }) {
        const B = 2.58;
        statue(site, 'japones', spot(f, -0.28, B, 0, 1.06));
        statue(site, 'japonesa', spot(f, 0.4, B, -0.12, 0.97, -0.12));
        statue(site, 'menino', spot(f, 0.1, B, 0.32, 0.84));
        return [
            P.box(2.3, 0.2, 1.7, 0, 0.1, 0, 0x9c9184), surf(P.box(1.75, 2.3, 1.2, 0, 1.35, 0, 0x7a5846), 0.25), surf(P.box(1.62, 0.12, 1.1, 0, 2.52, 0, 0x6b4c3c), 0.25),
            surf(P.box(1.15, 1.5, 0.04, 0, 1.1, 0.61, 0x17191a), 0.12),
            plaque(batch, 'japoneses', ['AOS IMIGRANTES', 'JAPONESES'], 1.3, 0.3, 0, 2.1, 0.612, { bg: '#7a5846', fg: '#2a1c14' }),
            // pedra escura gravada no gramado
            surf(P.sphere(0.8, 2.6, 0.25, 1.5, 0x3a3d40, 1, 0.55, 0.6, 9, 6), 0.35),
            ...foliage(0, -1.6, 2.4, 0.5, 0x3f6a32, 26, 0.8)
        ];
    },
    // Saturnino: sobretudo, capa no braço e bengala, no canteiro vermelho e amarelo
    saturnino({ f, site }) {
        statue(site, 'saturnino', spot(f, 0, 0.35, 0, 1.79));
        return [
            bronze(P.box(1.1, 0.35, 1.3, 0, 0.17, 0.15, 0x7f7866)),
            ...foliage(0, 0, 2.5, 1.9, 0xb01c44, 78, 0.8, 0.3), ...foliage(0, 2.3, 2.8, 0.55, 0xd9c51f, 54, 0.42), ...foliage(0, -2.2, 2.8, 0.5, 0xd9c51f, 50, 0.42)
        ];
    },
    // metal escuro: velas, globo, cruz e figura no alto, sobre plataforma branca triangular
    descobrimento({ ground, f, site }) {
        const C = 0x3b4043;
        const tri = new THREE.Shape();
        tri.moveTo(-7.6, 1.2); tri.lineTo(7.2, 4.4); tri.lineTo(4.6, -4.2); tri.closePath();
        const g = new THREE.ExtrudeGeometry(tri, { depth: 0.22, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, 0.26, 0);
        ground.add(f.ground(applyWorldUV(g, 3)), S.concrete, 0xf1eee6, true);
        site.blockers.push({ ...f.point(0.6, 0), r: 2.4 });
        const plinth = tri.clone();
        const metal = (q) => surf(q, 0.42, 0.55, 0, 0.5);
        const parts = [P.geo(new THREE.ExtrudeGeometry(plinth, { depth: 0.27, bevelEnabled: false }).scale(0.9, 0.9, 1).rotateX(-Math.PI / 2), 0x6d6a63)];
        // pano enfunado entre quatro cantos: ventre em sen·sen e dobras ao longo da largura
        const veil = (a, b, c, d, belly, folds = 3) => {
            const n = 26;
            const m = 20;
            const [A, B, D, E] = [a, b, c, d].map((q) => new THREE.Vector3(...q));
            const normal = B.clone().sub(A).cross(D.clone().sub(A)).normalize();
            const pos = [];
            const idx = [];
            for (let side = 0; side < 2; side++) for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
                const u = i / n;
                const v = j / m;
                const q = A.clone().lerp(B, u).lerp(D.clone().lerp(E, u), v);
                const w = belly * Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, v * 1.1)) + 0.09 * Math.sin(u * folds * Math.PI * 2 + v * 3) * v + (side ? 0.03 : 0);
                pos.push(...q.addScaledVector(normal, w).toArray());
            }
            for (let side = 0; side < 2; side++) for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
                const k = side * (n + 1) * (m + 1) + j * (n + 1) + i;
                const quad = [k, k + n + 1, k + 1, k + 1, k + n + 1, k + n + 2];
                idx.push(...(side ? quad.reverse() : quad));
            }
            const q = new THREE.BufferGeometry();
            q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
            q.setIndex(idx);
            q.computeVertexNormals();
            return P.geo(q, C);
        };
        const rod = (a, b, r = 0.045) => {
            const A = new THREE.Vector3(...a);
            const B = new THREE.Vector3(...b);
            const l = A.distanceTo(B);
            const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
            return P.geo(new THREE.CylinderGeometry(r * 0.8, r, l, 10).applyQuaternion(q).translate(...A.add(B).multiplyScalar(0.5).toArray()), C);
        };
        const M = [
            // mastro da mão direita com a cruz e a flâmula; mastro da vela às costas
            rod([-0.35, 1.9, 0.35], [-0.42, 8.6, 0.3]), rod([-0.75, 8.1, 0.3], [-0.09, 8.1, 0.3], 0.035),
            veil([-0.4, 7.9, 0.3], [-0.4, 6.7, 0.3], [0.75, 7.2, 0.1], [0.55, 6.5, 0.1], 0.3, 1),
            rod([0.75, 1.9, -0.75], [0.7, 7.4, -0.7], 0.06), rod([-0.75, 6.4, -0.75], [2.1, 6.1, -0.6]), rod([-1.0, 3.0, -0.8], [2.0, 2.7, -0.6]),
            veil([-0.75, 6.35, -0.75], [2.1, 6.05, -0.6], [-1.15, 3.0, -0.8], [2.05, 2.7, -0.6], -0.75, 2), veil([1.1, 6.1, -0.5], [2.3, 5.9, -0.2], [1.5, 2.3, 0.1], [2.5, 1.7, 0.5], 0.45, 1),
            veil([-0.9, 6.9, -0.6], [0.4, 6.8, -0.6], [-1.35, 5.4, -0.4], [-0.5, 5.7, -0.6], 0.55, 1),
            // globo sobre três hastes, com meridianos
            P.sphere(0.46, -1.45, 4.25, 0.75, C, 1, 1, 1, 32, 22), ...[0, 1.05, 2.1].map((r) => P.geo(new THREE.TorusGeometry(0.475, 0.018, 6, 40).rotateY(r).translate(-1.45, 4.25, 0.75), C)), P.geo(new THREE.TorusGeometry(0.475, 0.022, 6, 40).rotateX(1.2).translate(-1.45, 4.25, 0.75), C),
            rod([-1.7, 0.5, 0.9], [-1.5, 3.85, 0.75]), rod([-1.25, 0.5, 1.05], [-1.42, 3.85, 0.78]), rod([-1.4, 0.5, 0.5], [-1.45, 3.85, 0.7])
        ];
        // proa sob os pés
        const hull = new THREE.SphereGeometry(1, 28, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1.55, 0.62, 0.72).translate(0.25, 2.1, 0);
        M.push(P.geo(hull, C), P.geo(new THREE.CylinderGeometry(1, 1, 0.08, 40).scale(1.6, 1, 0.76).translate(0.25, 2.1, 0), C));
        statue(site, 'navegador', spot(f, 0.25, 2.12, 0, 2.15), { finish: 'escuro' });
        return [
            surf(P.geo(new THREE.SphereGeometry(1, 40, 14, 0, Math.PI * 2, 0, Math.PI / 2).scale(2.5, 1.25, 2.1).translate(0.3, 0.47, 0), 0xb9b3a4), 0.85, 0, 0, 0.6), surf(P.box(0.5, 0.42, 0.06, 0.3, 1.0, 1.82, 0x3c3f3f, 0, -0.55), 0.4, 0.5),
            ...[0, 1, 2].map((k) => P.box(2.6, 0.13, 0.36, -4.4, 0.06 + k * 0.13, 1.75 + (2 - k) * 0.34, 0xa8a49a, -0.21)), ...parts, ...M.map(metal),
            ...[0, 1, 2, 3].flatMap((k) => flagpole(5 + k * 0.8, -2.6 + k * 1.9, 8.5)), ...foliage(4.4, -1.6, 1.6, 1.0, 0x4d7a35, 46, 1.3), ...foliage(-3.6, -1.6, 1.8, 0.9, 0x4d7a35, 40, 1.2)
        ];
    },
    // homem magro ao lado do pranchão de madeira em pé, piso circular de pedra
    pioneiro({ batch, ground, f, site }) {
        ground.add(f.ground(discGeo(3.6, 3.6, 0.045, 3)), S.path, 0xb58f7e);
        statue(site, 'pioneiro', spot(f, 0.3, 1.03, -0.05, 1.12));
        return [
            surf(P.box(1.7, 0.86, 1.25, 0, 0.43, 0, 0x8f918f), 0.3), surf(P.box(1.76, 0.08, 1.3, 0, 0.9, 0, 0x7c7f7e), 0.25),
            plaque(batch, 'pioneiro', ['PIONEIRO DO SURFE', 'OSMAR GONÇALVES', '1938'], 0.7, 0.42, 0, 0.46, 0.63),
            bronze(P.box(1.4, 0.1, 0.9, 0, 0.98, 0, DARK_BRONZE))
        ];
    },
    martinsFontes({ batch, f, site }) {
        statue(site, 'martins-fontes', spot(f, 0, 2.02, 0, 1.2));
        return [P.box(1.3, 0.18, 1.1, 0, 0.09, 0, 0xa7a28f), P.geo(new THREE.CylinderGeometry(0.42, 0.27, 1.85, 4).rotateY(Math.PI / 4).translate(0, 1.1, 0), 0xb0ab97),
            plaque(batch, 'martins', ['A MARTINS FONTES', 'SUA TERRA', 'E SUA GENTE'], 0.46, 0.4, 0, 1.68, 0.29, { bg: '#b0ab97', fg: '#3a372e' })];
    },
    // par branco do Gonzaga: a onça sentada numa base baixa, o leão andando direto no piso
    onca({ ground, f, site }) {
        ground.add(f.ground(discGeo(2.6, 2.6, 0.04, 3, 4)), S.path, 0x9a948c);
        statue(site, 'onca', spot(f, 0, 0.36, 0, 1.25, -0.6), { finish: 'branco' });
        const base = [P.box(1.75, 0.24, 2.3, 0, 0.12, 0, 0xe9e6dd), P.box(1.5, 0.14, 2.0, 0, 0.3, 0, 0xefece4)];
        return base.map((g) => g.rotateY(-0.6));
    },
    leao({ ground, f, site }) {
        ground.add(f.ground(discGeo(2.6, 2.6, 0.04, 3, 4)), S.path, 0x9a948c);
        statue(site, 'leao', spot(f, 0, 0.02, 0, 1.0, 1.35), { finish: 'branco' });
        return [];
    },
    // Vicente de Carvalho sentado na pedra; no granito, a sereia com a lira e as ondas. Piso de
    // mosaico xadrez dentro de uma mureta azul octogonal
    poetaDoMar({ batch, ground, f, site }) {
        const STONE = 0xcfc4b0;
        ground.add(f.ground(discGeo(5.6, 5.6, 0.05, 1.2, 8)), S.concrete, 0xaab4c0);
        ground.add(f.ground(discGeo(3.2, 3.2, 0.09, 3, 28)), S.grass, 0xffffff);
        const parts = [];
        for (let k = 0; k < 8; k++) {
            if (k === 1 || k === 2) continue;
            const a = (k + 0.5) * Math.PI / 4;
            parts.push(P.box(0.42, 0.5, 4.3, Math.cos(a) * 5.25, 0.25, Math.sin(a) * 5.25, 0x4f7fb5, -a), P.box(0.52, 0.07, 4.4, Math.cos(a) * 5.25, 0.53, Math.sin(a) * 5.25, 0x6f98c6, -a));
        }
        parts.push(waveRock(STONE));
        parts.push(plaque(batch, 'poeta', ['VICENTE DE CARVALHO', '"O POETA DO MAR"', '1866 · 1924'], 0.5, 0.34, -0.42, 2.75, 0.56));
        statue(site, 'poeta-do-mar', spot(f, 0.42, 1.72, 0.12, 1.45, 0.35));
        statue(site, 'sereia', spot(f, -0.15, 0.62, 0.98, 1.12, -0.12), { finish: 'pedra' });
        return parts;
    },
    // rosa dos ventos em mosaico, mesa octogonal de granito com o gnômon e quatro esferas
    relogioDoSol({ batch, ground, f, site }) {
        ground.add(f.ground(discGeo(5.2, 4.8, 0.045, 2, 8)), S.path, 0x9c9184);
        const parts = [];
        const flat = (pts, y, color) => {
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap(([x, z]) => [x, y, z]), 3));
            g.setIndex(pts.slice(2).flatMap((_, i) => [0, i + 2, i + 1]));
            g.computeVertexNormals();
            parts.push(surf(P.geo(g, color), 0.85));
        };
        for (let k = 0; k < 16; k++) {
            const a = k * Math.PI / 8;
            const r = k % 4 === 0 ? 4.0 : k % 2 ? 3.0 : 3.5;
            const at = (b, d) => [Math.cos(b) * d, Math.sin(b) * d];
            flat([[0, 0], at(a - Math.PI / 16, 3.5), at(a + Math.PI / 16, 3.5)], 0.062, 0xd9cdb2);
            flat([at(a, 1.0), at(a - 0.13, 2.0), at(a, r)], 0.075, 0x35322f);
            flat([at(a, 1.0), at(a, r), at(a + 0.13, 2.0)], 0.075, 0x6b655c);
        }
        const T = 0.17;
        parts.push(P.geo(new THREE.CylinderGeometry(1.66, 1.72, 0.16, 8).rotateY(Math.PI / 8).translate(0, 0.1, 0), 0xc3bfc0));
        parts.push(surf(batch.sign(256, 256, 2.3, 2.3, (g, w) => {
            g.fillStyle = '#c3bfc0';
            g.fillRect(0, 0, w, w);
            g.strokeStyle = g.fillStyle = '#2d2b2c';
            g.lineWidth = 1.6;
            for (const r of [98, 30]) { g.beginPath(); g.arc(128, 150, r, Math.PI, 0); g.closePath(); g.stroke(); }
            g.font = '600 9px Georgia, serif';
            // hora h: tg(ângulo) = sen(latitude) · tg(15° · (h − 12)), latitude 23°56′
            for (let h = 6; h <= 18; h++) {
                const b = Math.abs(h - 12) === 6 ? Math.sign(h - 12) * Math.PI / 2 : Math.atan(Math.sin(0.4177) * Math.tan((h - 12) * Math.PI / 12));
                const x = Math.sin(b);
                const y = -Math.cos(b);
                g.beginPath(); g.moveTo(128 + x * 30, 150 + y * 30); g.lineTo(128 + x * 90, 150 + y * 90); g.stroke();
                g.fillText(String(h), 128 + x * 107, 150 + y * 107);
            }
            g.font = '600 11px Georgia, serif';
            g.fillText('LATITUDE 23°56′ S', 128, 176);
            g.fillText('LONGITUDE 3°10′ RJ', 128, 192);
            g.font = '600 15px Georgia, serif';
            g.fillText('SANTOS', 128, 212);
        }, { key: 'relogio-de-sol', rough: 0.55 }), 0.55).rotateX(-Math.PI / 2).translate(0, T + 0.015, 0));
        const fin = new THREE.Shape();
        fin.moveTo(0, 0); fin.lineTo(0.95, 0); fin.lineTo(0.95, 0.42); fin.closePath();
        parts.push(steel(P.geo(new THREE.ExtrudeGeometry(fin, { depth: 0.03, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-0.015, T, 0.2), 0x9aa0a4), 0.4));
        for (const [x, z] of [[4.3, 0], [-4.3, 0], [0, 4.0], [0, -4.0]]) {
            parts.push(P.box(0.62, 0.22, 0.62, x, 0.11, z, 0xd8d3c8), P.sphere(0.4, x, 0.55, z, 0xe4e0d6, 1, 1, 1, 24, 16));
            const p = f.point(x, z);
            site.solids.push({ x: p.x, z: p.z, r: 0.45 });
        }
        return parts;
    },
    // dois pilares creme que se tocam e se abrem, com três emblemas no vão e a escadinha de colunas
    rotary({ batch }) {
        const C = 0xe3d6ac;
        const parts = [P.box(5.2, 0.12, 1.5, 0, 0.06, 0, 0x8d877c)];
        const arch = (y0, y1, up) => {
            const o = new THREE.Shape();
            const R = 0.62;
            const r = 0.4;
            const c = up ? y0 + R : y1 - R;
            const far = up ? y1 : y0;
            const sweep = up ? [Math.PI, 0, false] : [Math.PI, 0, true];
            o.moveTo(-R, far); o.lineTo(-R, c); o.absarc(0, c, R, ...sweep); o.lineTo(R, far);
            o.lineTo(r, far); o.lineTo(r, c); o.absarc(0, c, r, 0, Math.PI, up); o.lineTo(-r, far); o.closePath();
            parts.push(P.geo(new THREE.ExtrudeGeometry(o, { depth: 0.5, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1, curveSegments: 20 }).translate(0, 0, -0.25), C));
        };
        arch(0.1, 2.75, false);
        arch(2.75, 5.9, true);
        for (let k = 0; k < 6; k++) for (const s of [-1, 1]) parts.push(P.box(0.24, 1.75 - k * 0.27, 0.34, s * (0.86 + k * 0.33), (1.75 - k * 0.27) / 2, 0, C));
        parts.push(plaque(batch, 'rotary', ['MARCO ROTÁRIO'], 0.7, 0.16, 0, 1.9, 0.05), P.box(0.42, 1.6, 0.1, 0, 0.85, -0.05, 0x4a4640));
        for (let k = 0; k < 4; k++) parts.push(plaque(batch, `rotary${k % 2}`, ['VERDADE', 'JUSTIÇA'].slice(k % 2, k % 2 + 1), 0.34, 0.3, 0, 0.3 + k * 0.36, 0.01));
        const medal = (y, color, rim) => [P.cyl(0.36, 0.36, 0.08, 0, y, 0, color, 32, Math.PI / 2), P.geo(new THREE.TorusGeometry(0.36, 0.05, 8, 36).translate(0, y, 0), rim)];
        parts.push(...medal(4.35, 0xa6492c, 0xd2a24a), ...medal(3.55, 0x5d8fb8, 0xb9c6cf));
        parts.push(...gear(0, 5.2, 0.33));
        return parts;
    },
    // esquadro e compasso de chapa cinza com o G, em canteiro triangular
    macon({ ground, f }) {
        const C = 0x5f666c;
        const parts = [];
        const tri = [[-2.9, 1.5], [2.9, 1.5], [0, -2.6]];
        const s = new THREE.Shape(tri.map(([x, z]) => new THREE.Vector2(x, -z)));
        ground.add(f.ground(applyWorldUV(new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2).translate(0, 0.14, 0), 2)), S.path, 0x6f4a35);
        tri.forEach((a, i) => {
            const b = tri[(i + 1) % 3];
            const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
            parts.push(P.box(l + 0.2, 0.3, 0.2, (a[0] + b[0]) / 2, 0.15, (a[1] + b[1]) / 2, 0xb8b6b0, -Math.atan2(b[1] - a[1], b[0] - a[0])));
        });
        const slab = (x0, y0, x1, y1, w0, w1, z, cutEnd = 0) => {
            const dx = x1 - x0;
            const dy = y1 - y0;
            const l = Math.hypot(dx, dy);
            const nx = -dy / l;
            const ny = dx / l;
            const o = new THREE.Shape();
            o.moveTo(x0 + nx * w0, y0 + ny * w0); o.lineTo(x1 + nx * w1, y1 + ny * w1); o.lineTo(x1 - nx * w1 + dx / l * cutEnd, y1 - ny * w1 + dy / l * cutEnd); o.lineTo(x0 - nx * w0, y0 - ny * w0); o.closePath();
            parts.push(surf(P.geo(new THREE.ExtrudeGeometry(o, { depth: 0.12, bevelEnabled: false }).translate(0, 0, z), C), 0.45, 0.45));
        };
        slab(-0.22, 2.75, -1.12, 0.12, 0.24, 0.12, 0, 0.1); slab(0.22, 2.75, 1.12, 0.12, 0.24, 0.12, 0, 0.1);
        slab(0, 0.5, -1.25, 1.68, 0.17, 0.17, 0.13); slab(0, 0.5, 1.25, 1.68, 0.17, 0.17, 0.13);
        parts.push(surf(P.geo(new THREE.TorusGeometry(0.34, 0.085, 10, 36).scale(1, 1, 0.9).translate(0, 3.12, 0.06), C), 0.45, 0.45));
        // o G: arco de 300° com a barra
        parts.push(surf(P.geo(new THREE.TorusGeometry(0.24, 0.075, 8, 30, Math.PI * 1.65).rotateZ(Math.PI * 0.2).translate(0, 1.42, 0.2), 0x474d52), 0.45, 0.45), surf(P.box(0.26, 0.11, 0.13, 0.14, 1.38, 0.2, 0x474d52), 0.45, 0.45));
        parts.push(...foliage(0, 1.1, 2.1, 0.25, 0x4c7a33, 34, 0.42), ...foliage(-1.2, -0.3, 0.3, 1.2, 0x4c7a33, 16, 0.42), ...foliage(1.2, -0.3, 0.3, 1.2, 0x4c7a33, 16, 0.42));
        return parts;
    },
    // granito preto: pedestal octogonal, anel octogonal com o brasão e estrela no piso em degraus
    molay({ batch }) {
        const K = 0x1d1f21;
        const polished = (g) => surf(g, 0.16, 0.05);
        const star = new THREE.Shape();
        for (let k = 0; k < 10; k++) {
            const a = k * Math.PI / 5 + Math.PI / 2;
            const r = k % 2 ? 0.95 : 2.1;
            star[k ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
        }
        star.closePath();
        const ring = new THREE.Shape();
        const hole = new THREE.Path();
        for (let k = 0; k <= 8; k++) {
            const a = (k + 0.5) * Math.PI / 4;
            ring[k ? 'lineTo' : 'moveTo'](Math.cos(a) * 0.72, Math.sin(a) * 0.72);
            hole[k ? 'lineTo' : 'moveTo'](Math.cos(a) * 0.54, Math.sin(a) * 0.54);
        }
        ring.holes.push(hole);
        return [
            surf(P.box(5.4, 0.18, 4.8, 0, 0.09, 0, 0xb39a82), 0.25), surf(P.box(4.6, 0.18, 4.0, 0, 0.27, 0, 0xbfa78f), 0.2),
            polished(P.geo(new THREE.ShapeGeometry(star).rotateX(-Math.PI / 2).translate(0, 0.368, 0), K)),
            polished(P.geo(new THREE.CylinderGeometry(0.66, 0.6, 1.15, 8).rotateY(Math.PI / 8).translate(0, 0.94, 0), K)), polished(P.geo(new THREE.CylinderGeometry(0.72, 0.72, 0.07, 8).rotateY(Math.PI / 8).translate(0, 1.54, 0), K)),
            polished(P.geo(new THREE.ExtrudeGeometry(ring, { depth: 0.16, bevelEnabled: false }).translate(0, 2.24, -0.08), K)),
            plaque(batch, 'molay', ['PRAÇA', 'DeMOLAY'], 0.42, 0.3, 0, 1.2, 0.6),
            surf(batch.sign(180, 200, 0.7, 0.78, (g, w, h) => {
                g.fillStyle = '#1d1f21';
                g.fillRect(0, 0, w, h);
                const cx = w / 2;
                g.strokeStyle = '#c9a03c'; g.lineWidth = 7;
                for (const s of [-1, 1]) { g.beginPath(); g.moveTo(cx - s * 74, 40); g.lineTo(cx + s * 60, 150); g.stroke(); }
                g.fillStyle = '#b22a2a';
                g.beginPath(); g.moveTo(34, 62); g.lineTo(w - 34, 62); g.lineTo(w - 40, 140); g.quadraticCurveTo(cx, 200, 40, 140); g.closePath(); g.fill();
                g.strokeStyle = '#d8b04a'; g.lineWidth = 5; g.stroke();
                g.fillStyle = '#2a5f9e'; g.beginPath(); g.arc(cx, 112, 30, 0, 7); g.fill();
                g.fillStyle = '#f0ede2';
                for (let k = 0; k < 10; k++) { const a = k * Math.PI / 5; g.beginPath(); g.arc(cx + Math.cos(a) * 30, 112 + Math.sin(a) * 30, 5.5, 0, 7); g.fill(); }
                g.fillStyle = '#d8b04a'; g.beginPath(); g.moveTo(cx - 34, 58); g.lineTo(cx - 40, 26); g.lineTo(cx - 16, 40); g.lineTo(cx, 16); g.lineTo(cx + 16, 40); g.lineTo(cx + 40, 26); g.lineTo(cx + 34, 58); g.fill();
            }, { key: 'brasao-demolay', rough: 0.35 }), 0.35).translate(0, 2.24, 0.02)
        ];
    },
    // hábito franciscano, bloco de pedra avermelhada no espelho oval cercado de capim
    santoAntonio({ batch, ground, f, site }) {
        const RX = 6.2;
        const RZ = 4.1;
        ground.add(f.ground(discGeo(RX + 0.9, RZ + 0.9, 0.06)), S.grass, 0xffffff);
        site.pools.push(pool(f, { rx: RX - 0.7, rz: RZ - 0.7, y: Y + 0.42, depth: 0.4, color: 0x9fb79a }));
        const kerb = new THREE.TorusGeometry(1, 0.16, 6, 56).rotateX(Math.PI / 2);
        const parts = [P.geo(kerb.clone().scale(RX - 0.6, 2.2, RZ - 0.6).translate(0, 0.25, 0), 0xe2dcc8), P.geo(kerb.scale(RX + 0.9, 1.6, RZ + 0.9).translate(0, 0.12, 0), 0x8d8371)];
        for (let k = 0; k < 60; k++) {
            const a = k * Math.PI / 30;
            parts.push(...foliage(Math.cos(a) * RX * 1.03, Math.sin(a) * RZ * 1.03, 0.28, 0.28, k % 9 ? 0x4f7a30 : 0xc99a2a, 5, 0.62));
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
        statue(site, 'santo-antonio', spot(f, 0, B + 0.06, 0, 1.7));
        for (let k = 0; k < 14; k++) {
            const a = k * Math.PI / 7;
            const from = [Math.cos(a) * (RX - 1), 0.45, Math.sin(a) * (RZ - 1)];
            site.streams.push(arcJet(f, from, [Math.cos(a) * 1.1, 1.0, Math.sin(a) * 1.0], 1.9, 0.02));
        }
        site.blockers.push({ ...f.point(0, 0), r: 4.4 }, { ...f.point(3.6, 0), r: 3 }, { ...f.point(-3.6, 0), r: 3 });
        return [...parts, surf(P.geo(rock.translate(0, 0.9, 0), 0x9a5f4c), 0.95), bronze(P.box(1.2, 0.12, 1.0, 0, B, 0, c))];
    },
    pauloGoncalves({ batch, f, site }) {
        statue(site, 'paulo-goncalves', spot(f, 0, 1.7, 0, 1.15));
        return [P.box(0.75, 1.7, 0.6, 0, 0.85, 0, GRANITE), plaque(batch, 'paulo', ['PAULO GONÇALVES', 'POETA'], 0.6, 0.3, 0, 1.1, 0.31)];
    },
    // busto barbado sobre coluna afunilada de granito escuro, base de mármore em dois degraus
    tamandare({ batch, f, site }) {
        statue(site, 'tamandare', spot(f, 0, 2.62, 0, 1.4));
        return [surf(P.box(3.4, 0.2, 3.0, 0, 0.1, 0, 0xe3dfd4), 0.4), surf(P.box(2.2, 0.18, 2.0, 0, 0.29, 0, 0xeae6dc), 0.4), ...darkPillar(0.38, 2.24),
            plaque(batch, 'tamandare', ['JOAQUIM MARQUES LISBOA', 'ALMTE MARQUÊS DE TAMANDARÉ', '★', 'A CIDADE DE SANTOS', 'À MARINHA', '13 · 12 · 1957'], 0.56, 0.36, 0, 2.0, 0.345),
            ...foliage(0, 1.8, 2.0, 0.25, 0x5c4a2e, 26, 0.42), ...foliage(0, -1.8, 2.0, 0.25, 0x5c4a2e, 26, 0.42)];
    },
    // painel de bronze em relevo de Lecy Beltran, suspenso entre pilares de granito preto
    imigrantes({ batch, f, site }) {
        const K = 0x25292a;
        const y = 1.75;
        const relief = (id, x, s, depth, ry = 0) => {
            const m = spot(f, x, y + 0.14, 0.09, s, 0).multiply(new THREE.Matrix4().makeScale(1, 1, depth)).multiply(new THREE.Matrix4().makeRotationY(ry));
            statue(site, id, m, { finish: 'escuro' });
        };
        relief('imigrante', -0.42, 1.06, 0.42); relief('imigrante-mulher', 0.12, 1.0, 0.42); relief('imigrante-menino', 0.66, 0.8, 0.42);
        const name = batch.sign(200, 90, 0.72, 0.32, (g, w, h) => {
            g.fillStyle = '#34383a';
            g.fillRect(0, 0, w, h);
            g.fillStyle = '#c9b47c';
            g.font = 'italic 600 34px Georgia, serif';
            g.fillText('Os', 40, 26);
            g.fillText('Imigrantes', 104, 62);
        }, { key: 'os-imigrantes', rough: 0.4 });
        return [
            surf(P.box(0.62, 1.75, 0.42, -1.3, 0.87, 0, K), 0.18), surf(P.box(0.62, 1.75, 0.42, 1.3, 0.87, 0, K), 0.18), surf(P.box(0.42, 2.7, 0.42, 1.42, 3.1, 0, K), 0.18),
            surf(P.box(2.5, 2.35, 0.14, -0.1, y + 1.18, 0, 0x34383a), 0.42, 0.5),
            ...[[0, 2.33], [0, 0.02]].map(([x, h]) => surf(P.box(2.5, 0.07, 0.22, -0.1 + x, y + h, 0.02, 0x2b2f31), 0.42, 0.5)), ...[-1, 1].map((s) => surf(P.box(0.07, 2.35, 0.22, -0.1 + s * 1.22, y + 1.18, 0.02, 0x2b2f31), 0.42, 0.5)),
            surf(P.box(0.42, 0.75, 0.16, -1.05, y + 0.5, 0.1, 0x3a3f41), 0.42, 0.5), surf(P.box(0.36, 0.95, 0.14, 0.93, y + 0.6, 0.09, 0x3a3f41), 0.42, 0.5),
            surf(name, 0.4, 0.4).translate(0.72, y + 1.95, 0.085),
            surf(P.box(1.0, 0.08, 0.8, -0.1, 0.05, 3.0, 0x3a4348), 0.25), ...foliage(-0.1, -1.0, 1.9, 0.5, 0xc3c832, 60, 0.42)
        ];
    },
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
        arc(6.6, 0.42, 0, 0, Math.PI * 1.42);
        arc(7.6, 0.42, 0, Math.PI * 1.36, Math.PI * 1.6, 0.4);
        parts.push(P.cyl(6.25, 6.25, 0.08, 0, 0.05, 0, 0xb09183, 40), leaning(0.62, 2.2, 0.5, 0xd8cdae).translate(0, 0, -1.4), P.box(0.95, 0.08, 0.7, 0, 2.24, -1.4, 0xd8cdae));
        statue(site, 'santos-dumont', spot(f, 0, 2.25, -1.4, 1.3));
        for (const [x, h] of [[-1.7, 8], [0, 10], [1.7, 8]]) parts.push(...flagpole(x, -3.0, h, 0xb4b9bc));
        parts.push(plaque(batch, 'dumont', ['ALBERTO SANTOS DUMONT', '1873 · 1932'], 0.46, 0.3, 0, 1.5, -0.98, { bg: '#b9b6ae', fg: '#2c2a26' }));
        site.blockers.push({ ...f.point(0, -1.4), r: 2 });
        return parts;
    },
    // granito claro: homem e menino, a mão no ombro
    joaoOctavio({ batch, f, site }) {
        statue(site, 'joao-octavio', spot(f, 0.2, 2.0, -0.05, 1.3), { finish: 'granito' });
        statue(site, 'crianca', spot(f, -0.34, 2.0, 0.28, 1.15), { finish: 'granito' });
        return [P.box(1.75, 1.5, 1.5, 0, 0.75, 0, 0xaca798), P.box(1.3, 0.5, 1.0, 0, 1.75, 0, 0xb3ae9f), plaque(batch, 'joao', ['JOÃO OTÁVIO', 'DOS SANTOS'], 1.0, 0.4, 0, 0.95, 0.76, { bg: '#aca798', fg: '#4c473c' })];
    },
    tobias({ batch, f, site }) {
        statue(site, 'tobias', spot(f, 0, 1.8, 0, 1.6));
        const ped = new THREE.CylinderGeometry(0.75, 0.42, 1.7, 4).rotateY(Math.PI / 4).scale(1, 1, 0.75).translate(0, 0.95, 0);
        return [P.box(1.6, 0.14, 1.3, 0, 0.07, 0, 0xa8a393), P.geo(ped, 0xb4b09e), plaque(batch, 'tobias', ['TOBIAS DE AGUIAR'], 0.8, 0.2, 0, 1.6, 0.4),
            ...[-1.6, -0.8, 0.8, 1.6].flatMap((x) => flagpole(x, -1.6, 7))];
    },
    // sereia negra de fibra em tons de cobre (2021)
    iemanja({ batch, f, site }) {
        statue(site, 'iemanja', spot(f, 0, 0.98, 0, 1.12), { finish: 'cobre' });
        return [P.cyl(1.15, 1.25, 0.3, 0, 0.15, 0, 0xdfe9ec, 40), P.geo(new THREE.CylinderGeometry(0.62, 0.74, 0.7, 40).translate(0, 0.65, 0), 0xf0eee8), plaque(batch, 'iemanja', ['IEMANJÁ', 'RAINHA DO MAR'], 0.52, 0.24, 0, 0.68, 0.7, { bg: '#2f6fa8', fg: '#ffffff' })];
    },
    // Fábio Montenegro (Novo Milênio dá a inscrição), Santini e Lanza: posição e tema do mapa, feitio estimado
    montenegro({ batch, f, site }) {
        statue(site, 'montenegro', spot(f, 0, 1.85, 0, 1.2));
        const C = 0xd9d0b8;
        return [P.box(0.86, 0.12, 0.8, 0, 0.06, 0, C), P.box(0.72, 0.14, 0.66, 0, 0.19, 0, C), P.box(0.56, 1.55, 0.5, 0, 1.03, 0, C), P.box(0.62, 0.07, 0.56, 0, 1.82, 0, C),
            plaque(batch, 'montenegro', ['AO POETA', 'FÁBIO MONTENEGRO', 'A CIDADE DE SANTOS', '1892 · 1920'], 0.46, 0.3, 0, 1.55, 0.26), ...foliage(0, 0, 1.5, 1.2, 0x3e6b2c, 12, 0.6, 0.75)];
    },
    santini({ batch, f, site }) {
        statue(site, 'santini', spot(f, 0, 1.6, 0, 1.2));
        return [P.box(0.8, 1.6, 0.7, 0, 0.8, 0, 0x8f8a80), plaque(batch, 'santini', ['GIUSFREDO SANTINI'], 0.6, 0.2, 0, 1.15, 0.36)];
    },
    lanza({ batch, f, site }) {
        statue(site, 'lanza', spot(f, 0, 1.6, 0, 1.2));
        return [P.box(0.8, 1.6, 0.7, 0, 0.8, 0, GRANITE), plaque(batch, 'lanza', ['VICTÓRIO LANZA FILHO', 'PROFESSOR E SOCIÓLOGO'], 0.64, 0.26, 0, 1.15, 0.36)];
    },
    // Cruzeiro do Aquário (1977): cruz de madeira escura com o Cristo sobre pilar de granito rosado,
    // em canteiro redondo de pedra
    cruzeiro({ batch, ground, f, site }) {
        ground.add(f.ground(discGeo(2.5, 2.5, 0.05, 2)), S.path, 0x8f8b84);
        ground.add(f.ground(discGeo(1.75, 1.75, 0.16, 2)), S.grass, 0xffffff);
        const W = 0x4a3a2c;
        const wood = (g) => surf(g, 0.75);
        statue(site, 'cristo', spot(f, 0, 2.42, 0.13, 0.72), { finish: 'escuro' });
        return [P.geo(new THREE.TorusGeometry(1.95, 0.24, 8, 40).rotateX(Math.PI / 2).scale(1, 1.3, 1).translate(0, 0.16, 0), 0x5b5852), surf(P.box(0.62, 1.9, 0.62, 0, 1.0, 0, 0xa98672), 0.35), surf(P.box(0.7, 0.08, 0.7, 0, 1.98, 0, 0x9c7a67), 0.35),
            wood(P.box(0.2, 2.35, 0.16, 0, 3.15, 0, W)), wood(P.box(1.55, 0.2, 0.16, 0, 3.72, 0, W)), plaque(batch, 'cruzeiro', ['OFERECIDO POR', 'GUILHERME DA SILVA DIAS E ESPOSA', '28 · 11 · 77'], 0.48, 0.34, 0, 1.25, 0.315)];
    },
    canhao({ f, site }) {
        statue(site, 'canhao', spot(f, 0, 0.5, 0, 1.1, Math.PI / 2), { finish: 'natural' });
        return [P.box(2.4, 0.5, 3.2, 0, 0.25, 0, 0xbab5a9), P.box(2.6, 0.1, 3.4, 0, 0.45, 0, 0xcac5b9)];
    },
    caxias({ batch, f, site }) {
        statue(site, 'caxias', spot(f, 0, 2.24, 0, 1.45), { finish: 'verdete' });
        return [surf(P.box(1.5, 0.1, 1.4, 0, 0.05, 0, 0x4a4644), 0.4), ...darkPillar(0.1, 2.14), plaque(batch, 'caxias', ['DUQUE DE CAXIAS'], 0.5, 0.14, 0, 1.75, 0.345), ...foliage(0, -1.5, 2.2, 0.45, 0xc3c832, 50, 0.45)];
    }
};

/** Pilar que se inclina para a frente: a base recua 28 cm e o topo fica sob o busto. */
function leaning(w, h, d, color) {
    const g = new THREE.BoxGeometry(w, h, d, 1, 6, 1).translate(0, h / 2, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
        const t = 1 - p.getY(i) / h;
        p.setXYZ(i, p.getX(i) * (1 + 0.12 * t), p.getY(i), p.getZ(i) + 0.3 * t);
    }
    g.computeVertexNormals();
    return P.geo(g, color);
}

/** Coluna afunilada de granito escuro polido com base e capitel, de `y` com altura `h`. */
function darkPillar(y, h) {
    const K = 0x3a3634;
    const polish = (g) => surf(g, 0.22, 0.03);
    return [polish(P.box(0.95, 0.16, 0.95, 0, y + 0.08, 0, K)), polish(P.geo(new THREE.CylinderGeometry(0.5, 0.42, h - 0.32, 4).rotateY(Math.PI / 4).translate(0, y + h / 2, 0), K)),
        polish(P.box(0.86, 0.16, 0.86, 0, y + h - 0.08, 0, K))];
}

/**
 * Pedra do Poeta do Mar: bloco alto que se espalha em ondas. Superfície em coluna (ângulo a,
 * altura t): raio = bloco retangular arredondado no alto → base larga, mais cristas que sobem
 * em espiral, r += A·(1 − t)²·crista(6a + 9t).
 */
function waveRock(color) {
    const nu = 160;
    const nv = 72;
    const H = 3.25;
    const pos = [];
    const idx = [];
    for (let j = 0; j <= nv; j++) {
        const t = j / nv;
        for (let i = 0; i < nu; i++) {
            const a = i / nu * Math.PI * 2;
            const c = Math.cos(a);
            const s = Math.sin(a);
            // seção: superelipse; o alto é o encosto estreito, à esquerda de quem olha
            const k = (Math.abs(c) ** 4 + Math.abs(s) ** 4) ** -0.25;
            const spread = (1 - t) ** 1.7;
            // ondas talhadas: três cristas que sobem em espiral e se enrolam, com estrias finas
            const roll = Math.abs(Math.sin(a * 1.5 + t * 9)) ** 0.45;
            const groove = Math.sin(a * 13 + t * 46) * (0.5 + 0.5 * Math.sin(a * 1.5 + t * 9));
            const wave = (1 - t) ** 0.8 * (0.42 * (roll - 0.7) + 0.05 * groove);
            const grain = 0.014 * Math.sin(a * 41 + t * 63) * Math.cos(a * 23 - t * 87) + 0.008 * Math.sin(a * 97 + t * 151);
            const rx = (0.5 + 1.55 * spread) * k * (1 + wave + grain);
            const rz = (0.46 + 1.0 * spread) * k * (1 + wave + grain);
            // assento: o lado direito para em 1,75 m
            const top = c > 0.05 ? 1.78 + 0.05 * Math.sin(a * 9) : H;
            pos.push(-0.42 * t + c * rx + 0.35 * spread, Math.min(top, H * t) + 0.02, s * rz);
        }
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        const a = j * nu + i;
        const b = j * nu + (i + 1) % nu;
        idx.push(a, a + nu, b, b, a + nu, b + nu);
    }
    const cap = pos.length / 3;
    pos.push(-0.42, H + 0.02, 0);
    for (let i = 0; i < nu; i++) idx.push(nv * nu + i, cap, nv * nu + (i + 1) % nu);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return surf(P.geo(g, color), 0.85, 0, 0, 0.8);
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
export function* monuments(site) {
    let any = false;
    for (const m of MONUMENTS) {
        if (!inside(m.x)) continue;
        any = true;
        yield;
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

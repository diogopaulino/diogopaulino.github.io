/**
 * O que fica em pé na beira da avenida e não é jardim nem prédio: rede elétrica, placas de rua,
 * de trânsito e de direção, relógio digital, orelhão, bocas de lobo e tampas de ferro.
 *
 * Do mapa: nomes, posição e mão das ruas (REAL.streets), faixas e semáforos. Das fotos: poste de
 * concreto com cruzeta, transformador e base caiada do lado dos prédios; placa azul com o nome
 * da rua; placa verde de direção em braço; relógio com anúncio no Canal 4 e na Praça da
 * Independência; orelhão azul em frente à Escolástica Rosa.
 * ESTIMATIVA: o passo dos postes (34 m), onde cai cada placa de estacionamento e de direção e a
 * posição das bocas de lobo.
 *
 * Fio em catenária aproximada por parábola: y(t) = y₀ + (y₁ − y₀) t − 4 f t (1 − t), com flecha
 * f = vão² / 1600 (0,72 m em 34 m), 1,4× maior nos cabos de telefonia, que são mais pesados.
 */
import * as THREE from 'three';
import { REAL } from './orla-real.js';
import {
    LAND_Y, S0, X_WEST, X_EAST, WORLD_WEST, WORLD_EAST, ZONES, CANALS, MOUTHS, CROSSINGS, mapX, warpZ, crossingAt, crossoverAt
} from './config.js';
import { P, BUS_STOPS } from './props.js';
import { surf, lit } from './batch.js';
import { JUNCTIONS } from './signals.js';
import { streetPoint, TRAVESSAS } from './travessas.js';
import { crossesRoad } from './ruas.js';

const CITY_Z = ZONES.cityWalk[1] - 0.45;
const SEA_Z = ZONES.walk[0] + 0.55;
const CONCRETE = 0x8d887e;
const POST = 0x8b9093;
const PITCH = 34;

/** Tinta sobre metal: reflete menos que o aço nu e não escurece com o céu. */
const painted = (g) => surf(g, 0.5, 0.18);

// ---------- rede elétrica ----------
const hashOf = (k, s = 0) => {
    const v = Math.sin(k * 91.7 + s * 47.3 + 5.1) * 43758.5453;
    return v - Math.floor(v);
};
const clearOf = (x) => !CANALS.some((c) => Math.abs(x - c.x) < c.width / 2 + 1.2)
    && !MOUTHS.some((m) => Math.abs(x - m.x) < (m.canal ? 0 : m.half + 0.8))
    && !CROSSINGS.some((c) => Math.abs(x - c) < 3.6)
    && !BUS_STOPS.some((b) => b.side < 0 && Math.abs(b.x - x) < 3.4);
/** Postes de concreto da calçada dos prédios em toda a orla: passo de 34 m, desviando do que há. */
const POLES = (() => {
    const out = [];
    for (let k = Math.ceil((WORLD_WEST + 4) / PITCH); k * PITCH < WORLD_EAST - 4; k++) {
        const x = k * PITCH + 3;
        const at = [0, 1.5, -1.5, 3, -3, 4.5, -4.5, 6, -6, 8, -8, 10, -10].map((d) => x + d).find(clearOf);
        if (at !== undefined) out.push({ x: at, k, tank: ((k % 3) + 3) % 3 === 0 });
    }
    return out;
})();

let kit = null;
function templates() {
    if (kit) return kit;
    kit = {};
    // poste de concreto de 11 m, cruzeta de madeira com três isoladores e estribos da rede baixa
    const pole = (tank) => {
        const parts = [
            surf(P.cyl(0.105, 0.17, 9.2, 0, 6.5, 0, CONCRETE, 10), 0.92),
            surf(P.cyl(0.17, 0.185, 1.9, 0, 0.95, 0, 0xd8d5cb, 10), 0.92),
            surf(P.box(0.1, 0.11, 2.2, 0.13, 10.5, 0, 0x6b5b49), 0.9),
            painted(P.box(0.02, 0.05, 0.85, 0.14, 10.15, 0.35, POST, 0, 0.75)), painted(P.box(0.02, 0.05, 0.85, 0.14, 10.15, -0.35, POST, 0, -0.75))
        ];
        for (const z of [-1, 0.32, 1]) {
            parts.push(surf(P.cyl(0.035, 0.05, 0.16, 0.13, 10.64, z, 0x6e3f2c, 8), 0.3), painted(P.cyl(0.012, 0.012, 0.1, 0.13, 10.56, z, POST, 5)));
        }
        for (let k = 0; k < 4; k++) parts.push(painted(P.box(0.05, 0.03, 0.12, 0, 8.05 - k * 0.2, 0.19, POST)), surf(P.cyl(0.035, 0.035, 0.06, 0, 8.05 - k * 0.2, 0.25, 0x6e3f2c, 8), 0.3));
        // caixa de emenda da telefonia
        parts.push(P.box(0.16, 0.42, 0.2, 0, 5.4, 0.2, 0x25282b));
        if (tank) {
            // transformador de distribuição: tanque com aletas, buchas e chaves-fusíveis
            parts.push(surf(P.cyl(0.32, 0.32, 0.86, 0, 9.0, -0.56, 0xa4a8a6, 16), 0.45, 0.2), surf(P.cyl(0.34, 0.34, 0.05, 0, 9.44, -0.56, 0x93978f, 16), 0.45, 0.2), painted(P.box(0.12, 0.5, 0.3, 0, 9.0, -0.25, POST)));
            for (let k = 0; k < 9; k++) {
                const a = (k / 9) * Math.PI * 1.5 - Math.PI * 1.25;
                parts.push(surf(P.box(0.02, 0.62, 0.1, Math.cos(a) * 0.36, 8.98, -0.56 + Math.sin(a) * 0.36, 0x989c98, -a + Math.PI / 2), 0.5, 0.2));
            }
            for (const x of [-0.16, 0, 0.16]) parts.push(surf(P.cyl(0.028, 0.045, 0.2, x, 9.55, -0.56, 0x6e3f2c, 8), 0.3));
            for (const z of [-0.8, 0.05, 0.8]) parts.push(surf(P.box(0.05, 0.42, 0.05, 0.3, 10.28, z, 0x5a3527, 0, 0, 0.35), 0.4));
        }
        return parts;
    };
    kit.pole = pole(false);
    kit.tank = pole(true);
    // orelhão: concha azul de fibra, aparelho e haste
    const shell = new THREE.SphereGeometry(0.46, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.62);
    shell.scale(1, 1.15, 1.05).rotateX(-0.42);
    const dome = shell.clone();
    for (let i = 0; i < dome.index.count; i += 3) {
        const v = dome.index.getX(i);
        dome.index.setX(i, dome.index.getX(i + 1));
        dome.index.setX(i + 1, v);
    }
    dome.scale(0.97, 0.97, 0.97);
    dome.computeVertexNormals();
    kit.phone = [
        surf(P.geo(shell.translate(0, 1.72, 0), 0x1a57a6), 0.32), surf(P.geo(dome.translate(0, 1.71, 0), 0xe8eaec), 0.6),
        painted(P.cyl(0.05, 0.06, 1.7, 0, 0.85, -0.34, 0x55595c, 10)), surf(P.box(0.24, 0.42, 0.16, 0, 1.5, -0.24, 0x2a6cba), 0.4),
        P.box(0.05, 0.22, 0.06, -0.15, 1.52, -0.18, 0x17191b), surf(P.box(0.14, 0.12, 0.01, 0.02, 1.48, -0.155, 0xc9ced0), 0.3, 0.6),
        surf(P.cyl(0.16, 0.18, 0.05, 0, 0.025, -0.34, 0x6e6f6c, 12), 0.9)
    ];
    // boca de lobo sob a guia e tampa de ferro na pista
    kit.gully = [surf(P.box(1.0, 0.02, 0.5, 0, 0.012, 0, 0x77746c), 0.95), P.box(0.86, 0.11, 0.03, 0, 0.075, -0.235, 0x0b0c0d)];
    kit.cover = [surf(P.cyl(0.36, 0.36, 0.012, 0, 0.006, 0, 0x34363a, 20), 0.6, 0.5), surf(P.cyl(0.29, 0.29, 0.018, 0, 0.008, 0, 0x43464a, 20), 0.55, 0.5)];
    kit.kerb = [
        P.box(0.19, 0.105, 1, 0, -0.012, 0, 0xb5afa3),
        P.box(0.2, 0.11, 0.009, 0, -0.012, 0.49, 0x666460)
    ];
    kit.paint = surf(P.box(1, 0.008, 1, 0, 0.009, 0, 0xe4dfcf), 0.89);
    // Cavaletes temporários sinalizam o limite da área jogável.
    kit.fence = [P.box(2.12, 0.25, 0.075, 0, 0.84, 0, 0xe7651a)];
    for (const side of [-1, 1]) {
        const x = side * 0.84;
        for (const r of [-1, 1]) kit.fence.push(P.box(0.074, 1, 0.06, x, 0.47, r * 0.17, 0x5f5953, 0, -r * 0.32));
        kit.fence.push(P.box(0.19, 0.075, 0.83, x, 0.035, 0, 0x282b30),
            lit(P.cyl(0.048, 0.064, 0.1, x, 1.02, 0, 0xffaa19, 8), 1.25));
    }
    for (let i = -2; i <= 2; i++) kit.fence.push(lit(P.box(0.14, 0.2, 0.08, i * 0.4, 0.84, 0, 0xf0ede4, 0, 0, -0.47), 0.24));
    return kit;
}

const wireMat = new THREE.LineBasicMaterial({ color: 0x14171a, transparent: true, opacity: 0.72 });
wireMat.name = 'fiacao';

/** Fios do poste `a` ao seguinte, já no corte real. Cabos grossos viram tubo no lote estático. */
function span(a, b, lines, thick) {
    const len = b.x - a.x;
    if (len > 110) return;
    const za = warpZ(a.x, CITY_Z);
    const zb = warpZ(b.x, CITY_Z);
    const at = (t, dx, y, dz, sag) => new THREE.Vector3(a.x + dx + len * t, LAND_Y + y - 4 * sag * t * (1 - t), za + (zb - za) * t + dz);
    const f = (len * len) / 1600;
    const N = 10;
    const wire = (dx, y, dz, sag) => {
        let p = at(0, dx, y, dz, sag);
        for (let i = 1; i <= N; i++) {
            const q = at(i / N, dx, y, dz, sag);
            lines.push(p.x, p.y, p.z, q.x, q.y, q.z);
            p = q;
        }
    };
    for (const z of [-1, 0.32, 1]) wire(0.13, 10.72, z, f);
    for (let k = 0; k < 4; k++) wire(0, 8.05 - k * 0.2, 0.27, f * 1.05);
    for (const [y, dz, r, k] of [[5.75, 0.2, 0.014, 1.4], [5.45, 0.24, 0.02, 1.55]]) {
        const pts = Array.from({ length: 7 }, (_, i) => at(i / 6, 0, y, dz, f * k));
        thick.push(surf(P.geo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 9, r, 4, false), 0x17191b), 0.8));
    }
}

// ---------- placas ----------
const SHORT = [[/^Avenida /, 'Av. '], [/^Rua /, 'R. '], [/^Praça /, 'Pça. '], [/^Alameda /, 'Al. '], [/Doutora? /, 'Dr. '], [/Professora? /, 'Prof. '],
    [/Almirante /, 'Alm. '], [/Coronel /, 'Cel. '], [/Capitão /, 'Cap. '], [/General /, 'Gal. '], [/Conselheiro /, 'Cons. '], [/Senador /, 'Sen. '],
    [/Vereador /, 'Ver. '], [/Ministro /, 'Min. '], [/Prefeito /, 'Pref. '], [/Doutor /, 'Dr. ']];
const shorten = (name) => SHORT.reduce((s, [re, to]) => s.replace(re, to), name).replace('Dr. Dr.', 'Dr.');
/** Nome da avenida da praia em cada trecho, pelos endereços do mapa. Da Rua Carlos de Campos em
 * diante, a antiga Saldanha da Gama é Avenida Rei Pelé (Lei 4.550/2024). */
export const avenueAt = (x) => {
    const s = x + S0;
    return s < 2425 ? 'Avenida Presidente Wilson' : s < 3385 ? 'Avenida Vicente de Carvalho' : s < 5954 ? 'Avenida Bartolomeu de Gusmão' : 'Avenida Rei Pelé';
};

/** Disco recortado de uma placa do atlas (a placa pintada é quadrada). */
function disc(plane, r, sides = 24, turn = 0) {
    const uv = plane.attributes.uv.array;
    const u0 = Math.min(uv[0], uv[2]);
    const u1 = Math.max(uv[0], uv[2]);
    const v0 = Math.min(uv[1], uv[5]);
    const v1 = Math.max(uv[1], uv[5]);
    const g = new THREE.CircleGeometry(r, sides, turn);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) g.attributes.uv.setXY(i, u0 + (u1 - u0) * (p.getX(i) / r / 2 + 0.5), v0 + (v1 - v0) * (p.getY(i) / r / 2 + 0.5));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3).fill(1), 3));
    return surf(g, 0.45, 0, 0.7);
}
const RED = '#c5161d';
const ring = (g, w, h) => {
    g.fillStyle = RED;
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#f5f5f2';
    g.beginPath();
    g.arc(w / 2, h / 2, w * 0.385, 0, 6.3);
    g.fill();
};
const FACES = {
    // R-6a: proibido estacionar
    park(g, w, h) {
        ring(g, w, h);
        g.fillStyle = '#16181a';
        g.font = '900 54px Arial, sans-serif';
        g.fillText('E', w / 2, h / 2 + 4);
        g.strokeStyle = RED;
        g.lineWidth = 9;
        g.beginPath();
        g.moveTo(w * 0.2, h * 0.2);
        g.lineTo(w * 0.8, h * 0.8);
        g.stroke();
    },
    // R-19: velocidade máxima da avenida
    speed(g, w, h) {
        ring(g, w, h);
        g.fillStyle = '#16181a';
        g.font = '900 40px Arial, sans-serif';
        g.fillText('50', w / 2, h / 2 - 2);
        g.font = '800 13px Arial, sans-serif';
        g.fillText('km/h', w / 2, h * 0.73);
    },
    // R-24a: sentido da via
    oneway(g, w, h) {
        ring(g, w, h);
        g.fillStyle = '#16181a';
        g.fillRect(w * 0.24, h * 0.45, w * 0.34, h * 0.1);
        g.beginPath();
        g.moveTo(w * 0.54, h * 0.32);
        g.lineTo(w * 0.78, h * 0.5);
        g.lineTo(w * 0.54, h * 0.68);
        g.fill();
    },
    // A-32b: passagem sinalizada de pedestres
    walk(g, w, h) {
        g.fillStyle = '#f0b90f';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#16181a';
        g.beginPath();
        g.arc(w * 0.5, h * 0.3, 6, 0, 6.3);
        g.fill();
        g.lineWidth = 7;
        g.lineCap = 'round';
        g.strokeStyle = '#16181a';
        g.beginPath();
        g.moveTo(w * 0.5, h * 0.42);
        g.lineTo(w * 0.48, h * 0.56);
        g.lineTo(w * 0.38, h * 0.72);
        g.moveTo(w * 0.48, h * 0.56);
        g.lineTo(w * 0.6, h * 0.71);
        g.moveTo(w * 0.36, h * 0.52);
        g.lineTo(w * 0.5, h * 0.43);
        g.lineTo(w * 0.62, h * 0.52);
        g.stroke();
        for (let k = 0; k < 4; k++) g.fillRect(w * (0.27 + k * 0.13), h * 0.77, w * 0.08, h * 0.05);
    }
};
/** Placa de regulamentação em haste: a face olha para +z local. */
function roadSign(batch, kind, y = 2.35, back = 0x8d9294) {
    const plane = batch.sign(96, 96, 1, 1, FACES[kind], { key: `transito:${kind}` });
    const r = 0.27;
    if (kind === 'walk') {
        const q = plane.clone().scale(0.46, 0.46, 1).rotateZ(Math.PI / 4);
        // o losango gira a chapa, não o desenho: a figura é pintada de pé
        const uv = q.attributes.uv.array;
        const [u0, u1, v0, v1] = [Math.min(uv[0], uv[2]), Math.max(uv[0], uv[2]), Math.min(uv[1], uv[5]), Math.max(uv[1], uv[5])];
        const p = q.attributes.position;
        for (let i = 0; i < p.count; i++) q.attributes.uv.setXY(i, u0 + (u1 - u0) * (p.getX(i) / 0.652 + 0.5), v0 + (v1 - v0) * (p.getY(i) / 0.652 + 0.5));
        return [q.translate(0, y, 0.012), painted(P.box(0.46, 0.46, 0.014, 0, y, 0, back, 0, 0, Math.PI / 4))];
    }
    return [disc(plane, r).translate(0, y, 0.012), painted(P.cyl(r, r, 0.014, 0, y, 0, back, 24, Math.PI / 2))];
}
const signPost = (h) => painted(P.cyl(0.03, 0.03, h, 0, h / 2, -0.035, POST, 8));

/** Placa azul com o nome da rua, dos dois lados. */
function nameplate(batch, name, y, turn) {
    const face = batch.sign(168, 34, 0.94, 0.19, (g, w, h) => {
        g.fillStyle = '#123f86';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(255,255,255,0.8)';
        g.lineWidth = 1.5;
        g.strokeRect(2, 2, w - 4, h - 4);
        g.fillStyle = '#ffffff';
        let size = 17;
        do g.font = `700 ${size}px Arial, sans-serif`; while (g.measureText(name).width > w - 14 && --size > 8);
        g.fillText(name, w / 2, h / 2 + 1);
    }, { key: `rua:${name}`, glow: 0.6 });
    // a chapa sai de lado da haste: braço de 0,5 m
    const place = (g, z) => g.translate(0.52, y, z);
    return [place(face.clone(), 0.012), place(face.rotateY(Math.PI), -0.012), painted(P.box(0.96, 0.21, 0.018, 0.52, y, 0, 0x123f86))].map((g) => g.rotateY(turn));
}

/** Placa verde de direção em semipórtico: coluna, braço de 5 m e painel sobre a pista. */
function gantry(batch, rows) {
    const h = rows.length * 0.62 + 0.18;
    const face = batch.sign(300, rows.length * 58 + 16, 3.3, h, (g, w, hh) => {
        g.fillStyle = '#0f6b3c';
        g.fillRect(0, 0, w, hh);
        g.strokeStyle = '#eef3ee';
        g.lineWidth = 3;
        g.strokeRect(5, 5, w - 10, hh - 10);
        rows.forEach(([arrow, text], k) => {
            const y = 37 + k * 58;
            g.save();
            g.translate(34, y);
            g.rotate({ up: 0, left: -Math.PI / 2, right: Math.PI / 2 }[arrow]);
            g.fillStyle = '#ffffff';
            g.fillRect(-3.5, -6, 7, 24);
            g.beginPath();
            g.moveTo(0, -20);
            g.lineTo(13, -3);
            g.lineTo(-13, -3);
            g.fill();
            g.restore();
            g.fillStyle = '#ffffff';
            g.textAlign = 'left';
            let size = 30;
            do g.font = `700 ${size}px Arial, sans-serif`; while (g.measureText(text).width > w - 84 && --size > 12);
            g.fillText(text, 64, y + 1);
            g.textAlign = 'center';
        });
    }, { key: `direcao:${rows.join()}`, glow: 1.1 });
    // o braço sai para −x local: com a face virada para quem vem, é o lado da pista
    return [
        painted(P.cyl(0.1, 0.13, 6.7, 0, 3.35, 0, POST, 12)), surf(P.cyl(0.24, 0.26, 0.16, 0, 0.08, 0, 0x8a877e, 12), 0.9),
        painted(P.tube([[0, 6.3, 0], [-0.4, 6.56, 0], [-2.6, 6.62, 0], [-5.2, 6.6, 0]], 0.065, POST, 8)), painted(P.tube([[0, 5.5, 0], [-0.4, 5.72, 0], [-2.6, 5.76, 0], [-5.2, 5.74, 0]], 0.05, POST, 8)),
        painted(P.box(3.34, h + 0.04, 0.05, -3.5, 6.15, 0.09, 0x8b9093)), face.translate(-3.5, 6.15, 0.12),
        ...[2.2, 3.5, 4.8].map((x) => painted(P.box(0.06, 1.1, 0.05, -x, 6.15, 0.05, POST)))
    ];
}
/** Destinos reais nos dois sentidos; a posição (30 a 60 m antes do cruzamento) é ESTIMATIVA. */
const GANTRIES = [
    { s: 1050, east: true, rows: [['up', 'Gonzaga'], ['left', 'Centro']] },
    { s: 2352, east: true, rows: [['up', 'Ponta da Praia'], ['left', 'Centro']] },
    { s: 3318, east: true, rows: [['up', 'Ponta da Praia'], ['left', 'Boqueirão']] },
    { s: 5300, east: true, rows: [['up', 'Balsa Guarujá'], ['left', 'Macuco']] },
    { s: 6880, east: true, rows: [['up', 'Balsa Guarujá'], ['left', 'Porto']] },
    { s: 1222, east: false, rows: [['up', 'São Vicente'], ['right', 'Centro']] },
    { s: 2520, east: false, rows: [['up', 'José Menino'], ['right', 'Centro']] },
    { s: 3560, east: false, rows: [['up', 'Gonzaga'], ['right', 'Centro']] },
    { s: 4560, east: false, rows: [['up', 'Boqueirão'], ['right', 'Aparecida']] }
];

/** Relógio digital com anúncio: coluna, painel iluminado e mostrador dos dois lados. */
function clock(batch) {
    const ad = batch.sign(128, 184, 1.2, 1.72, (g, w, h) => {
        const sky = g.createLinearGradient(0, 0, 0, h);
        sky.addColorStop(0, '#2b7fb8');
        sky.addColorStop(0.55, '#9ad0df');
        sky.addColorStop(0.56, '#1f6f94');
        sky.addColorStop(1, '#154e6e');
        g.fillStyle = sky;
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#e7cf9a';
        g.beginPath();
        g.ellipse(w / 2, h + 8, w * 0.8, 46, 0, 0, 7);
        g.fill();
        g.fillStyle = '#ffffff';
        g.font = '800 25px Arial, sans-serif';
        g.fillText('SANTOS', w / 2, 40);
        g.font = '600 12px Arial, sans-serif';
        g.fillText('7 km de jardim', w / 2, 62);
    }, { glow: 3.2, rough: 0.2, key: 'relogio:anuncio' });
    const face = batch.sign(128, 40, 1.14, 0.36, (g, w, h) => {
        g.fillStyle = '#090b0c';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#ff7a2a';
        g.font = '700 30px "Courier New", monospace';
        g.fillText('27°C', w / 2, h / 2 + 2);
    }, { glow: 5, rough: 0.3, key: 'relogio:hora' });
    return [
        painted(P.box(0.24, 2.4, 0.16, 0, 1.2, 0, 0x4b5054)), surf(P.box(0.7, 0.12, 0.5, 0, 0.06, 0, 0x8a877e), 0.9),
        painted(P.box(1.34, 2.46, 0.2, 0, 3.55, 0, 0x2e3235)), painted(P.box(1.42, 0.07, 0.26, 0, 4.8, 0, 0x4b5054)),
        ad.clone().translate(0, 3.24, 0.106), ad.rotateY(Math.PI).translate(0, 3.24, -0.106),
        face.clone().translate(0, 4.4, 0.106), face.rotateY(Math.PI).translate(0, 4.4, -0.106)
    ];
}

/** Guias, drenagem e pintura de solo estimadas, seguindo o mesmo eixo
 * em metros reais do asfalto do mapa. Todo o detalhe fica no lote estático. */
function sideRoads(batch, T) {
    const opts = { real: true, cast: false, small: true };
    for (const s of TRAVESSAS) {
        if (s.x < X_WEST || s.x >= X_EAST) continue;
        const half = s.width / 2;
        const place = (part, d, offset, sx = 1, sz = 1, turn = 0) => {
            const { x, z, yaw } = streetPoint(s, d, offset);
            batch.add(part, { x, z, y: LAND_Y - 0.012, ry: yaw + turn, sx, sz }, part === T.fence ? { real: true } : opts);
        };
        for (let o = -half + 0.6; o < half - 0.25; o += 0.91) place(T.paint, 6.95, o, 0.41, 2.55);
        place(T.paint, 9.6, -half / 2, half - 0.3, 0.32);
        for (let d = 10; d < s.length; d += 3) {
            for (const side of [-1, 1]) {
                const { x, z } = streetPoint(s, d, half * side);
                if (crossesRoad(x, z, 1.25)) continue;
                place(T.kerb, d, (half + 0.09) * side, 1, 3);
                if (d % 33 === 13) place(T.gully, d, (half - 0.25) * side, 1, 1, side * Math.PI / 2);
                if (d > 14 && d % 6 === 4) {
                    place(T.paint, d, (half - 2.1) * side, 0.1, 0.74);
                    place(T.paint, d, (half - 1.88) * side, 0.45, 0.1);
                }
            }
        }
        for (let d = 18; d < s.length; d += 39) place(T.cover, d, hashOf(s.id, d) * 2 - 1);
        const count = Math.floor(s.width / 2.35);
        for (let k = 0; k < count; k++) place(T.fence, s.length + 0.85, ((k + 0.5) / count - 0.5) * s.width);
    }
}

export function avenueSector({ batch, props }) {
    const T = templates();
    const here = (x) => x >= X_WEST && x < X_EAST;
    const solids = [];
    sideRoads(batch, T);
    const put = (parts, x, z, ry = 0, y = LAND_Y, opts) => batch.add(parts, [{ x, y, z, ry }], opts);
    // Placa ao alcance de quem sobe na calçada do mar: cede à batida (quebra.js).
    const loose = (parts, x, z, ry) => {
        const sign = { x, y: LAND_Y, z, ry };
        batch.add(parts, [sign], { removable: true });
        props.signs.push(sign);
    };
    const stake = (x, z, r = 0.09) => solids.push({ x, z: warpZ(x, z), r });

    // ---------- rede elétrica ----------
    const lines = [];
    const thick = [];
    POLES.forEach((p, i) => {
        if (!here(p.x)) return;
        put(p.tank ? T.tank : T.pole, p.x, CITY_Z);
        stake(p.x, CITY_Z, 0.2);
        const next = POLES[i + 1];
        if (next) span(p, next, lines, thick);
    });
    if (thick.length) batch.add(thick, null, { real: true });

    // ---------- nome das ruas, na esquina de cada boca ----------
    for (const m of MOUTHS) {
        if (!m.name) continue;
        const x = m.x - m.half - 0.7;
        if (!here(x)) continue;
        const z = ZONES.cityWalk[1] - 0.6;
        put([signPost(2.95), ...nameplate(batch, shorten(avenueAt(x)), 2.82, 0), ...nameplate(batch, shorten(m.name), 2.6, -Math.PI / 2)], x, z);
        stake(x, z, 0.06);
    }
    // seta de mão única no canteiro, de frente para quem sai de cada rua: a pista vai para oeste
    for (const r of REAL.streets) {
        const x = r[0] - S0;
        if (r[3] === 'sea' || r[3] === 'median' || !r[1] || !here(x) || crossingAt(x, 3) !== null || crossoverAt(x, 7) !== null) continue;
        put([signPost(2.7), ...roadSign(batch, 'oneway')], x, ZONES.median[0] + 0.7, Math.PI);
        stake(x, ZONES.median[0] + 0.7, 0.06);
    }

    // ---------- regulamentação ao longo das duas pistas ----------
    const busy = (x, side) => CROSSINGS.some((c) => Math.abs(c - x) < 5) || CANALS.some((c) => Math.abs(c.x - x) < c.width / 2 + 3)
        || BUS_STOPS.some((b) => b.side === side && Math.abs(b.x - x) < 6) || (side < 0 && MOUTHS.some((m) => Math.abs(m.x - x) < m.half + 2.5));
    for (let k = Math.ceil((X_WEST - 21) / 58); k * 58 + 21 < X_EAST; k++) {
        const x = k * 58 + 21;
        const kind = ((k % 5) + 5) % 5 === 0 ? 'speed' : 'park';
        // quem lê vem de oeste na pista do mar e de leste na pista da cidade
        if (!busy(x, 1)) {
            loose([signPost(2.7), ...roadSign(batch, kind)], x, SEA_Z, -Math.PI / 2);
        }
        if (!busy(x + 27, -1) && here(x + 27)) {
            put([signPost(2.7), ...roadSign(batch, kind)], x + 27, ZONES.cityWalk[1] - 0.5, Math.PI / 2);
            stake(x + 27, ZONES.cityWalk[1] - 0.5, 0.06);
        }
    }
    // faixa sem semáforo: advertência amarela junto à retenção, dos dois lados
    for (const j of JUNCTIONS) {
        if (j.signal) continue;
        if (here(j.x - 3.6)) {
            loose([signPost(2.75), ...roadSign(batch, 'walk')], j.x - 3.6, SEA_Z, -Math.PI / 2);
        }
        if (here(j.x + 3.6) && !MOUTHS.some((m) => Math.abs(m.x - j.x - 3.6) < m.half)) {
            put([signPost(2.75), ...roadSign(batch, 'walk')], j.x + 3.6, ZONES.cityWalk[1] - 0.5, Math.PI / 2);
            stake(j.x + 3.6, ZONES.cityWalk[1] - 0.5, 0.06);
        }
    }
    for (const q of GANTRIES) {
        const x = mapX(q.s);
        if (!here(x)) continue;
        const z = q.east ? SEA_Z - 0.1 : ZONES.cityWalk[1] - 0.45;
        put(gantry(batch, q.rows), x, z, q.east ? -Math.PI / 2 : Math.PI / 2);
        stake(x, z, 0.16);
    }

    // ---------- relógios e orelhão vistos nas fotos ----------
    for (const [s, z] of [[3764, SEA_Z + 0.25], [2446, ZONES.cityWalk[1] - 0.75]]) {
        if (here(mapX(s))) {
            put(clock(batch), mapX(s), z, Math.PI / 2);
            stake(mapX(s), z, 0.3);
        }
    }
    if (here(mapX(5031))) {
        put(T.phone, mapX(5031), ZONES.cityWalk[1] - 0.8, Math.PI);
        stake(mapX(5031), ZONES.cityWalk[1] - 0.6, 0.2);
    }

    // ---------- drenagem: boca de lobo na sarjeta e tampas na pista ----------
    const small = { small: true };
    for (let k = Math.ceil((X_WEST - 9) / 44); k * 44 + 9 < X_EAST; k++) {
        const x = k * 44 + 9;
        const roadY = LAND_Y - 0.14;
        if (!CROSSINGS.some((c) => Math.abs(c - x) < 4)) {
            put(T.gully, x, ZONES.roadS[1] - 0.25, Math.PI, roadY, small);
            if (!MOUTHS.some((m) => Math.abs(m.x - x) < m.half + 1)) put(T.gully, x, ZONES.roadN[0] + 0.25, 0, roadY, small);
        }
        const cx = x + 12 + hashOf(k) * 16;
        if (here(cx) && !CROSSINGS.some((c) => Math.abs(c - cx) < 3.2)) {
            put(T.cover, cx, ZONES.roadS[0] + 1.6 + hashOf(k, 1) * 6.4, 0, roadY, small);
            put(T.cover, cx - 9, ZONES.roadN[0] + 1.6 + hashOf(k, 2) * 6.4, 0, roadY, small);
        }
    }

    if (!lines.length) return { solids };
    const root = new THREE.Group();
    root.name = 'fiacao';
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
    const wires = new THREE.LineSegments(g, wireMat);
    wires.matrixAutoUpdate = false;
    root.add(wires);
    return { root, solids };
}

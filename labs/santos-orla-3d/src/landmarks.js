/**
 * Marcos da orla de Santos, de oeste a leste, cada um montado pelo setor em que o mapa o põe
 * (`landmarkSector`). Posições e pegadas vêm de `PLACES`, `REAL.landmarks`, `REAL.seaside` e
 * `REAL.piers` (config.js / orla-real.js); mundo: x = s − S0, z = n − N0, giro = −rot do mapa.
 *
 * MEDIDA DO MAPA / DO INVENTÁRIO
 *   - Emissário / Parque Roberto Mário Santini: plataforma de 93 m (retângulo de config.js,
 *     o mesmo em que o visitante anda); pista de skate 35,4 × 68,6 m, quadra 3x3, pump track,
 *     Museu do Surfe (24,7 × 23,7 × 6 m), academia (16,3 × 34,6 × 6 m) e base da Guarda
 *     (13,5 × 21,9 × 3,1 m) nas pegadas do mapa; escultura de Tomie Ohtake com ~15 m de
 *     altura × 20 m × fita de 2 m, vermelha.
 *   - Monumento ao Surfista: 5,60 m, no ponto do mapa (Posto 2), com 8 bancos em volta.
 *   - Praça das Bandeiras: Fonte 9 de Julho no ponto do mapa, bandeira do Brasil + 27
 *     unidades da Federação (28 mastros) em arco atrás dos jatos, bonde ao lado.
 *   - Concha Acústica: os seis patamares da arquibancada (2 m → 0,1 m), o palco de 1 m e a
 *     concha de 5 m nas pegadas e giros do mapa, ao lado do Canal 3.
 *
 * ESTIMATIVA DO MODELO
 *   - Emissário: traçado dos caminhos, gramados, mureta baixa, enrocamento (altura e largura
 *     do talude), obstáculos da pista de skate, fachadas dos três prédios e terraço da
 *     escultura (a foto mostra um terraço de concreto com mureta; medidas não encontradas).
 *     Ficam de fora o playground (cai na borda do retângulo) e a torre de jurados (posição e
 *     altura não encontradas).
 *   - Surfista: figura de bronze com a prancha em pé, pedestal, espelho d'água (o mapa marca
 *     uma fonte no ponto) e raio da praça.
 *   - Bandeiras: tamanho do espelho d'água (elipse de 19 × 12 m, pelas fotos), taça central,
 *     anjos, balaustrada, raio do arco de mastros e desenho simplificado das bandeiras
 *     (brasões reduzidos a manchas de cor). O bonde ocupa a pegada de 3,2 × 9,4 m que o
 *     mapa traz ao lado da fonte (sem nome no mapa: a identificação é do modelo).
 *   - Concha: perfil da casca (quarto de elipse), fechamento de vidro e cores.
 *
 * Contrato de setor: devolve { root, blockers, solids, update, setNight, dispose } com os
 * obstáculos em coordenadas REAIS. Geometria e material de vida longa ficam no módulo.
 */
import * as THREE from 'three';
import { applyWorldUV, seeded } from '../../shared/gfx/core.js';
import { wind } from '../../shared/gfx/flora.js';
import { createParticles } from '../../shared/gfx/particles.js';
import { ZONES, LAND_Y, S0, N0, PLATFORMS, PLACES, X_WEST, X_EAST, warpZ, unwarpZ, sandY } from './config.js';
import { streetcar } from './streets.js';
import { surf, steel, lit, glass } from './batch.js';
import { S } from './ground.js';
import { cuts, grid } from './terrain.js';
import { P, instances } from './props.js';
import { rockKit } from './hills.js';

const Y = LAND_Y;
const WHITE = 0xf3f0e8;
const DARK = 0x2a2e33;
const BRONZE = 0x6a5236;

/** Pedra, reboco e pintura dos monumentos: recebem o refletor de piso à noite. */
const stone = (g, wash = 1, rough = 0.72) => surf(g, rough, 0, 0, wash);
/** Peça sem acabamento próprio ganha o de pedra/reboco. */
const dressed = (parts, wash = 1) => parts.map((g) => (g.attributes.aSurf ? g : stone(g, wash)));
const bronze = (g) => surf(g, 0.42, 0.62);

function boxGeo(w, h, d, x, y, z, uvScale = 2) {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, z);
    return applyWorldUV(g, uvScale);
}

/** Disco de piso (ou elipse) no referencial do marco. */
function discGeo(rx, rz, y, uvScale = 3, seg = 40) {
    const g = new THREE.CircleGeometry(1, seg);
    g.rotateX(-Math.PI / 2);
    g.scale(rx, 1, rz);
    g.translate(0, y, 0);
    return applyWorldUV(g, uvScale);
}

/**
 * Referencial de um marco: origem (x, z) em coordenadas reais, piso em y e giro `ry`
 * (= −rot do mapa). `ground` leva uma peça de chão já com UV para o corte real; `m` é a
 * matriz para `batch.add(peças, m, { real: true })`; `point` converte um ponto local.
 */
function frame(x, z, ry = 0, y = Y) {
    const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
    const c = Math.cos(ry);
    const s = Math.sin(ry);
    return {
        x, z, ry, m,
        ground(g) {
            g.applyMatrix4(m);
            g.userData.real = true;
            return g;
        },
        point: (lx, lz) => ({ x: x + lx * c + lz * s, z: z - lx * s + lz * c })
    };
}

/** Espelho d'água das fontes: lâmina quase especular, com luz submersa à noite. */
function waterDisc(rx, rz, y, color = 0x2c6670) {
    const g = new THREE.CircleGeometry(1, 36);
    g.rotateX(-Math.PI / 2);
    g.scale(rx, 1, rz);
    g.translate(0, y, 0);
    return lit(P.geo(g, color), 3.2, 0.05);
}

/** Anel de borda (mureta de fonte), elíptico. */
function rimGeo(rx, rz, tube, y, color) {
    const g = new THREE.TorusGeometry(1, tube / Math.min(rx, rz), 8, 44);
    g.rotateX(Math.PI / 2);
    g.scale(rx, Math.min(rx, rz), rz);
    g.translate(0, y, 0);
    return P.geo(g, color);
}

/**
 * Fita de aço da escultura de Tomie Ohtake: cada uma das 4 faces da seção retangular
 * compartilha vértices ao longo da curva (160 divisões), o que dá normais suaves na
 * curvatura e aresta viva nas quinas. `twist` torce a seção ao longo da fita (rad), como a
 * echarpe ao vento da obra.
 */
function ribbonSculpture(points, width, thick, twist = 0) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.5);
    const n = 160;
    const frames = curve.computeFrenetFrames(n, false);
    const pos = [];
    const idx = [];
    const v = new THREE.Vector3();
    const nrm = new THREE.Vector3();
    const bin = new THREE.Vector3();
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let f = 0; f < 4; f++) {
        const [a0, b0] = corners[f];
        const [a1, b1] = corners[(f + 1) % 4];
        const base = pos.length / 3;
        for (let i = 0; i <= n; i++) {
            const u = i / n;
            const p = curve.getPointAt(u);
            const ca = Math.cos(twist * u);
            const sa = Math.sin(twist * u);
            const N = nrm.copy(frames.normals[i]).multiplyScalar(ca).addScaledVector(frames.binormals[i], -sa);
            const Bn = bin.copy(frames.binormals[i]).multiplyScalar(ca).addScaledVector(frames.normals[i], sa);
            const w = width * (0.72 + 0.28 * Math.sin(u * Math.PI));
            v.copy(p).addScaledVector(Bn, a0 * w * 0.5).addScaledVector(N, b0 * thick * 0.5);
            pos.push(v.x, v.y, v.z);
            v.copy(p).addScaledVector(Bn, a1 * w * 0.5).addScaledVector(N, b1 * thick * 0.5);
            pos.push(v.x, v.y, v.z);
            if (i < n) {
                const o = base + i * 2;
                idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
            }
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
}

/** Rampa em quarto de círculo (quarter pipe) de raio `r`, mesa `deck` e comprimento `len` ao longo de z. */
function quarterPipe(r, deck, len) {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    for (let k = 1; k <= 7; k++) {
        const a = (k / 7) * Math.PI / 2;
        s.lineTo(r * Math.sin(a), r - r * Math.cos(a));
    }
    s.lineTo(r + deck, r);
    s.lineTo(r + deck, 0);
    s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2);
}

/** Cunha (rampa reta): sobe `h` em `run` ao longo de +x, largura `len` em z. */
function wedge(run, h, len) {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.lineTo(run, h);
    s.lineTo(run, 0);
    s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2);
}

/** Tambor de base elíptica (bacia, taça, degrau de fonte). */
function drum(rx, rz, h, y, color, seg = 32, taper = 1) {
    const g = new THREE.CylinderGeometry(taper, 1, h, seg);
    g.scale(rx, 1, rz);
    g.translate(0, y + h / 2, 0);
    return P.geo(g, color);
}

/** Peça girada em torno de y e levada a (x, y, z) no referencial do marco. */
const place = (g, x, y, z, ry = 0) => {
    if (ry) g.rotateY(ry);
    return g.translate(x, y, z);
};

/** Água dos jatos: translúcida de dia, acesa pelos refletores submersos à noite. */
let jetMat = null;
function jetMaterial() {
    if (!jetMat) {
        jetMat = new THREE.MeshStandardMaterial({
            color: 0xb7dfec, roughness: 0.14, transparent: true, opacity: 0.62, depthWrite: false
        });
    }
    return jetMat;
}

/**
 * Jato parabólico de `from` a `to` (pontos locais [x, y, z]) com flecha `rise` acima da
 * corda: y(t) = lerp(y0, y1, t) + 4 · rise · t · (1 − t).
 */
function arcJet(f, from, to, rise, r = 0.03) {
    const path = [];
    for (let j = 0; j <= 8; j++) {
        const t = j / 8;
        const p = f.point(from[0] + (to[0] - from[0]) * t, from[2] + (to[2] - from[2]) * t);
        path.push([p.x, Y + from[1] + (to[1] - from[1]) * t + 4 * rise * t * (1 - t), p.z]);
    }
    return P.tube(path, r, WHITE, 4);
}

// =========================================================
// Emissário Submarino / Parque Roberto Mário Santini
// =========================================================
function emissario(site) {
    const { ground, batch, quality } = site;
    const { x0, x1, z1 } = PLATFORMS[0];
    const z0 = ZONES.wall;
    const cx = (x0 + x1) / 2;
    const rnd = seeded(0x3e15);
    const knots = [ZONES.sandTop, ZONES.waterline];
    // a deformação do corte é linear entre os nós: uma fileira em cada nó basta para a
    // laje acompanhar a plataforma em que o visitante anda (config.js: platformAt)
    const rows = (za, zb) => [za, ...knots.filter((k) => k > za + 0.01 && k < zb - 0.01), zb];
    const strip = (xa, xb, za, zb, y = Y + 0.02) => grid(cuts(xa, xb), rows(za, zb), y, 3);

    ground.add(grid(cuts(x0, x1), rows(z0, z1), Y, 4), S.grass);
    // caminhos: esplanada de entrada, passeio de contorno e largo da escultura (estimativa)
    ground.add([
        strip(x0 + 1.2, x1 - 1.2, z0, 62),
        strip(x0 + 1.2, x0 + 6.4, 62, z1 - 1.2),
        strip(x1 - 6.4, x1 - 1.2, 62, z1 - 1.2),
        strip(x0 + 6.4, x1 - 6.4, z1 - 6.4, z1 - 1.2),
        strip(cx - 25, cx + 25, z1 - 50, z1 - 6.4),
        strip(x0 + 6.4, x1 - 6.4, 164, 168)
    ], S.path, 0xe6e1d6);

    // mureta baixa e paramento até abaixo da maré, nos três lados sobre a areia e o mar
    const curb = [];
    const zr = rows(z0 + 1.5, z1);
    for (let i = 0; i < zr.length - 1; i++) {
        curb.push(boxGeo(0.6, 4.4, zr[i + 1] - zr[i], x0 + 0.2, Y - 1.65, (zr[i] + zr[i + 1]) / 2, 2.4),
            boxGeo(0.6, 4.4, zr[i + 1] - zr[i], x1 - 0.2, Y - 1.65, (zr[i] + zr[i + 1]) / 2, 2.4));
    }
    const xr = cuts(x0, x1);
    for (let i = 0; i < xr.length - 1; i++) curb.push(boxGeo(xr[i + 1] - xr[i], 4.4, 0.6, (xr[i] + xr[i + 1]) / 2, Y - 1.65, z1 - 0.2, 2.4));
    ground.add(curb, S.concrete, 0xd6d2c8);

    // Enrocamento: fiadas de pedra descendo do topo da mureta até a areia ou a linha d'água.
    // topo da fiada r: Y − 0,35 − 0,75·r, a 0,9 + 1,7·r m da borda; para quando encontra o chão.
    const step = quality.id === 'low' ? 2.5 : 1.85;
    const riprap = (x, zc, nx, nz) => {
        const floor = Math.max(sandY(x, zc), -0.3);
        for (let r = 0; r < 4; r++) {
            const top = Y - 0.35 - r * 0.75;
            if (top < floor + 0.25) break;
            const d = 0.9 + r * 1.7 + rnd() * 0.5;
            const s = 1.05 + rnd() * 0.75 + r * 0.12;
            const px = x + nx * d + (rnd() - 0.5) * 0.5;
            const pz = zc + nz * d + (rnd() - 0.5) * 0.5;
            site.rocks.push({
                x: px, y: top - s * 0.6, z: warpZ(px, pz), s, ry: rnd() * 6.28, rx: (rnd() - 0.5) * 0.5,
                color: [0xb3afa6, 0xa39f96, 0xc2beb4, 0x97948c][Math.floor(rnd() * 4)]
            });
        }
    };
    for (let z = 64; z < z1; z += step) {
        riprap(x0, z + rnd() * 0.6, -1, 0);
        riprap(x1, z + rnd() * 0.6, 1, 0);
    }
    for (let x = x0 - 3; x < x1 + 3; x += step) riprap(x + rnd() * 0.6, z1, 0, 1);

    // postes do passeio de contorno e bancos do mirante da ponta (modelos do mobiliário)
    const poles = [];
    for (let z = 76; z < z1 - 6; z += 30) for (const x of [x0 + 7, x1 - 7]) poles.push({ x, y: Y, z });
    batch.add(batch.kit.walkPole, poles);
    for (const p of poles) {
        batch.halos.push({ x: p.x, y: Y + 4.42, z: p.z, s: 1.5 });
        site.solids.push({ x: p.x, z: warpZ(p.x, p.z), r: 0.14 });
    }
    const seats = [];
    for (let k = -3; k <= 3; k++) seats.push({ x: cx + k * 11, y: Y, z: z1 - 7.2 });
    batch.add(batch.kit.bench, seats, { small: true });
    for (const b of seats) site.solids.push({ x: b.x, z: warpZ(b.x, b.z), r: 0.9 });

    // ----- Escultura de Tomie Ohtake: ~15 m de altura × 20 m, fita de 2 m, aço vermelho -----
    {
        // o terraço acompanha a ponta da plataforma, que no corte real fica enviesada
        const skew = Math.atan2(warpZ(x0, z1) - warpZ(x1, z1), x1 - x0);
        const f = frame(cx, warpZ(cx, z1 - 27), skew);
        ground.add([
            f.ground(boxGeo(30, 0.5, 15, 0, 0.25, 0, 3)),
            f.ground(boxGeo(30.6, 0.45, 0.5, 0, 0.72, 7.5, 2)),
            f.ground(boxGeo(0.5, 0.45, 15, -15.05, 0.72, 0, 2)),
            f.ground(boxGeo(0.5, 0.45, 15, 15.05, 0.72, 0, 2)),
            f.ground(boxGeo(12, 0.17, 1.1, 0, 0.085, -8.6, 2)),
            f.ground(boxGeo(12, 0.34, 0.6, 0, 0.17, -7.8, 2))
        ], S.concrete, 0xd9d5cb, true);
        const parts = [surf(P.geo(ribbonSculpture([
            [-11, 0.2, 2], [-10, 7, 1], [-6, 13.5, -1], [0.5, 15.2, 0], [6.5, 11, 2], [8.5, 4.5, 1],
            [5, 1.2, -2.5], [-1, 3.6, -3], [-4.5, 8.2, -0.5], [-2, 11.2, 2.4], [2.5, 8.6, 3]
        ], 2.0, 0.22, 2.4).translate(0, 0.5, 0), 0xc91914), 0.24, 0.12, 0, 1)];
        // refletores de piso
        for (const [dx, dz] of [[-7, 5], [0, 5.4], [7, 5], [-7, -5], [7, -5]]) {
            parts.push(P.box(0.34, 0.2, 0.26, dx, 0.6, dz, DARK), lit(P.box(0.26, 0.05, 0.18, dx, 0.72, dz, 0xfff0d8), 13));
        }
        batch.add(parts, f.m, { real: true });
        for (const lx of [-10, 0, 10]) site.blockers.push({ ...f.point(lx, 0), r: 8.2 });
    }

    // ----- Pista de skate: 35,4 × 68,6 m no mapa (obstáculos: estimativa) -----
    {
        const f = frame(-3165.3, 332.9, -0.1);
        const C = 0xc9c5bc;
        ground.add(f.ground(boxGeo(35.4, 0.09, 68.6, 0, 0.045, 0, 3)), S.concrete, 0xd4d0c6);
        const parts = [
            // área de flow (sul): quarter pipes nas bordas e um spine
            // (a rampa sobe para +x; girada por ∓π/2 passa a subir para ±z)
            place(P.geo(quarterPipe(2.1, 1.3, 30), C), -14.3, 0.09, 17, Math.PI),
            place(P.geo(quarterPipe(2.1, 1.3, 30), C), 14.3, 0.09, 17),
            place(P.geo(quarterPipe(1.7, 1.2, 26), C), 0, 0.09, 31.4, -Math.PI / 2),
            place(P.geo(quarterPipe(1.3, 0.15, 14), C), -1.45, 0.09, 15),
            place(P.geo(quarterPipe(1.3, 0.15, 14), C), 1.45, 0.09, 15, Math.PI),
            // área de street (norte): caixote com rampas, palco baixo, banco e corrimãos
            P.box(6, 0.75, 4.4, -5, 0.46, -16, C),
            place(P.geo(wedge(3.2, 0.75, 4.4), C), -11.2, 0.09, -16, 0),
            place(P.geo(wedge(3.2, 0.75, 4.4), C), 1.2, 0.09, -16, Math.PI),
            P.box(9, 0.34, 3.2, 7.5, 0.26, -5, C),
            P.box(4.6, 0.5, 0.5, -9, 0.34, -3, 0xb8b4aa),
            place(P.geo(quarterPipe(1.5, 1.1, 24), C), 0, 0.09, -31.7, Math.PI / 2)
        ];
        for (const [x, z, len] of [[9, -22, 6], [-8, 4, 7]]) {
            parts.push(
                steel(P.box(len, 0.07, 0.07, x, 0.62, z, 0x8f969c)),
                steel(P.cyl(0.035, 0.035, 0.55, x - len / 2 + 0.3, 0.36, z, 0x8f969c, 6)),
                steel(P.cyl(0.035, 0.035, 0.55, x + len / 2 - 0.3, 0.36, z, 0x8f969c, 6))
            );
        }
        batch.add(dressed(parts, 0.4), f.m, { real: true });
        for (const [lx, lz, r] of [[-5, -16, 3.4], [7.5, -5, 2.4]]) site.solids.push({ ...f.point(lx, lz), r });
    }

    // ----- Quadra de basquete 3x3 (14,8 × 18,4 m) e pump track (24,7 × 38,5 m), do mapa -----
    {
        const f = frame(-3147.8, 171.9, -0.2);
        ground.add(f.ground(boxGeo(14.8, 0.07, 18.4, 0, 0.035, 0, 3)), S.concrete, 0x5f89ad);
        ground.add(f.ground(boxGeo(5.8, 0.075, 5.6, 0, 0.0375, -6.4, 3)), S.concrete, 0xc8684a);
        batch.add([
            steel(P.cyl(0.09, 0.11, 3.5, 0, 1.75, -9.6, 0x4a5157, 8)),
            steel(P.box(0.1, 0.1, 1.3, 0, 3.45, -9.0, 0x4a5157)),
            P.box(1.8, 1.05, 0.05, 0, 3.4, -8.4, WHITE),
            P.box(0.59, 0.45, 0.06, 0, 3.2, -8.38, 0xc23a2e),
            steel(P.geo(new THREE.TorusGeometry(0.23, 0.018, 5, 14).rotateX(Math.PI / 2).translate(0, 3.05, -8.1), 0xd9622a))
        ], f.m, { real: true });
        site.solids.push({ ...f.point(0, -9.6), r: 0.2 });

        const p = frame(-3143, 191.8, -0.6);
        ground.add(p.ground(boxGeo(24.7, 0.06, 38.5, 0, 0.03, 0, 3)), S.asphalt, 0x8d8f8c);
        // ondulações (rollers) nas retas e duas curvas inclinadas nas pontas
        const bumps = [];
        for (const sx of [-1, 1]) for (let k = -4; k <= 4; k++) {
            bumps.push(P.cyl(0.62, 0.62, 5.2, sx * 6.2, -0.14, k * 3.4, 0x6f716e, 12, 0, Math.PI / 2));
        }
        for (const sz of [-1, 1]) {
            const berm = new THREE.TorusGeometry(6.2, 1.5, 5, 14, Math.PI);
            berm.rotateX(-Math.PI / 2);
            berm.scale(1, 0.62, 1);
            if (sz > 0) berm.rotateY(Math.PI);
            bumps.push(P.geo(berm.translate(0, -0.25, sz * 15.3), 0x6f716e));
        }
        batch.add(dressed(bumps, 0.3), p.m, { real: true, cast: false });
    }

    // ----- Prédios do parque, na pegada e na altura do mapa (fachadas: estimativa) -----
    const hall = (f, w, d, h, tint, band, label, key) => {
        ground.add(f.ground(boxGeo(w, h, d, 0, h / 2, 0, 3)), S.wall, tint, true);
        const parts = [P.box(w + 0.5, 0.3, d + 0.5, 0, h + 0.15, 0, WHITE)];
        // faixa de vidro na frente (lado da entrada do parque) e porta
        parts.push(lit(P.box(w * 0.72, h * 0.42, 0.1, 0, h * 0.5, -d / 2 - 0.03, 0x24343c), 4, 0.1),
            P.box(w + 0.06, 0.5, d + 0.06, 0, h - 0.55, 0, band));
        for (let k = -2; k <= 2; k++) parts.push(steel(P.box(0.07, h * 0.42, 0.06, k * w * 0.144, h * 0.5, -d / 2 - 0.09, 0xc6d3d5)));
        batch.add(dressed(parts, 0.8), f.m, { real: true });
        if (label) {
            batch.add(batch.sign(256, 40, Math.min(w * 0.6, 9), Math.min(w * 0.6, 9) * 0.156, (g, sw, sh) => {
                g.fillStyle = '#f3f0e8';
                g.fillRect(0, 0, sw, sh);
                g.fillStyle = '#1d3b48';
                g.font = 'bold 24px Arial, sans-serif';
                g.fillText(label, sw / 2, sh / 2 + 1);
            }, { glow: 1.2, key }).rotateY(Math.PI).translate(0, h * 0.86, -d / 2 - 0.06), f.m, { real: true });
        }
        const r = Math.min(w, d) / 2 + 0.6;
        const n = Math.max(1, Math.round(Math.abs(d - w) / r));
        for (let k = 0; k <= n; k++) {
            const t = n ? (k / n - 0.5) * (Math.max(w, d) - 2 * r + 1.2) : 0;
            site.blockers.push({ ...(d > w ? f.point(0, t) : f.point(t, 0)), r });
        }
    };
    hall(frame(-3124.6, 255, 0.673), 24.7, 23.7, 6, 0xf1eee6, 0x1f7a8c, 'MUSEU DO SURFE', 'emissario:surfe');
    hall(frame(-3159.1, 281.2, -0.161), 16.3, 34.6, 6, 0xe4e2dc, 0x3a3f45, null);
    hall(frame(-3134.9, 148, -0.145), 13.5, 21.9, 3.1, 0xf3f1ea, 0x1d4f91, 'GUARDA CIVIL MUNICIPAL', 'emissario:gcm');
}

// =========================================================
// Monumento ao Surfista (Posto 2): 5,60 m, com 8 bancos em volta
// =========================================================
function surfista(site) {
    const { ground, batch } = site;
    const f = frame(PLACES.surfista.x, PLACES.surfista.z);
    ground.add(f.ground(discGeo(8.6, 8.6, 0.05, 5.4)), S.mosaic);

    // espelho d'água raso em volta do pedestal (o mapa marca uma fonte no ponto)
    const parts = [
        P.cyl(3.3, 3.4, 0.28, 0, 0.14, 0, 0xe6e2d8, 32),
        rimGeo(3.2, 3.2, 0.2, 0.3, 0xeae6dc),
        // pedestal de pedra: 2,9 m; figura + prancha em pé: 2,7 m → 5,6 m
        P.box(1.9, 0.5, 1.9, 0, 0.6, 0, 0xb5b0a4),
        P.box(1.35, 2.2, 1.35, 0, 1.9, 0, 0xc4bfb2),
        P.box(1.6, 0.2, 1.6, 0, 2.8, 0, 0xb5b0a4)
    ];
    const B = 2.9;
    const fig = [
        P.cyl(0.1, 0.09, 0.98, -0.14, B + 0.49, 0, BRONZE, 8),
        P.cyl(0.1, 0.09, 0.98, 0.14, B + 0.49, 0.05, BRONZE, 8),
        P.sphere(1, 0, B + 1.36, 0, BRONZE, 0.27, 0.43, 0.17),
        P.sphere(0.135, 0, B + 1.97, 0.02, BRONZE),
        P.cyl(0.055, 0.05, 0.74, -0.34, B + 1.3, 0.02, BRONZE, 6, 0, -0.14),
        // o braço direito abraça a prancha de madeira, em pé ao lado do corpo
        P.cyl(0.055, 0.05, 0.6, 0.4, B + 1.5, 0.02, BRONZE, 6, 0, 0.9),
        P.sphere(1, 0.66, B + 1.35, 0, 0x7a5a36, 0.27, 1.35, 0.045, 12, 10)
    ];
    parts.push(...fig.map(bronze));
    batch.add(dressed(parts, 0.7), f.m, { real: true });
    batch.add(waterDisc(3.05, 3.05, 0.34), f.m, { real: true, cast: false });
    site.fountains.push({ ...f.point(0, 0), y: Y + 0.4, r: 2.1, h: 0.9, jets: 26 });
    site.blockers.push({ x: f.x, z: f.z, r: 3.5 });

    // 8 bancos de madeira com o perfil das pranchas, em roda
    const bench = [
        P.box(2.0, 0.09, 0.52, 0, 0.46, 0, 0x8a5b36),
        P.box(0.16, 0.42, 0.46, -0.72, 0.21, 0, 0x6b4428),
        P.box(0.16, 0.42, 0.46, 0.72, 0.21, 0, 0x6b4428),
        P.sphere(1, 0, 0.86, -0.22, 0x93623a, 0.92, 0.3, 0.035, 10, 6)
    ];
    const ring = [];
    for (let k = 0; k < 8; k++) {
        const a = (k + 0.5) * Math.PI / 4;
        const p = f.point(Math.sin(a) * 6.3, Math.cos(a) * 6.3);
        ring.push({ x: p.x, y: Y + 0.05, z: p.z, ry: a + Math.PI });
        site.solids.push({ x: p.x, z: p.z, r: 0.9 });
    }
    batch.add(bench, ring, { real: true, small: true });
}

// =========================================================
// Praça das Bandeiras + Fonte 9 de Julho + bonde (Gonzaga, eixo da Av. Ana Costa)
// =========================================================
const FG = '#1a8a45';
const FY = '#f2c81e';
const FB = '#1d4f91';
const FR = '#c8242b';
const FW = '#f5f3ed';
const FK = '#1c1d20';
const FC = '#5ca3dc';
const LOZ = [0.5, 0.1, 0.92, 0.5, 0.5, 0.9, 0.08, 0.5];
/**
 * Bandeira do Brasil e das 27 unidades da Federação, simplificadas. Cada uma é uma lista de
 * [forma, cor, …] em coordenadas 0–1 (x da tralha ao batente, y para baixo):
 *   h / v  listras iguais · r  retângulo x, y, w, h · o  disco cx, cy, raio · p  polígono
 */
const FLAGS = [
    /* BR */ [['r', FG, 0, 0, 1, 1], ['p', FY, ...LOZ], ['o', FB, 0.5, 0.5, 0.2], ['r', FW, 0.33, 0.49, 0.34, 0.05]],
    /* AC */ [['r', FG, 0, 0, 1, 1], ['p', FY, 0, 0, 1, 0, 0, 1], ['o', FR, 0.16, 0.2, 0.07]],
    /* AL */ [['v', FR, FW, FB], ['o', '#b98a3a', 0.5, 0.5, 0.12]],
    /* AP */ [['h', FB, FY, FG], ['r', FK, 0, 0.32, 1, 0.025], ['r', FK, 0, 0.645, 1, 0.025], ['p', FG, 0, 0.38, 0.2, 0.38, 0.26, 0.5, 0.2, 0.62, 0, 0.62]],
    /* AM */ [['h', FW, FR, FW], ['r', FB, 0, 0, 0.4, 0.34]],
    /* BA */ [['h', FW, FR, FW, FR], ['r', FB, 0, 0, 0.4, 0.5], ['p', FW, 0.2, 0.1, 0.33, 0.4, 0.07, 0.4]],
    /* CE */ [['r', FG, 0, 0, 1, 1], ['p', FY, ...LOZ], ['o', FW, 0.5, 0.5, 0.19]],
    /* DF */ [['r', FW, 0, 0, 1, 1], ['r', FG, 0.3, 0.3, 0.4, 0.4], ['o', FY, 0.5, 0.5, 0.1]],
    /* ES */ [['h', '#4f8fd0', FW, '#f08fb0']],
    /* GO */ [['h', FG, FY, FG, FY, FG, FY, FG, FY], ['r', FB, 0, 0, 0.4, 0.5]],
    /* MA */ [['h', FR, FW, FK, FW, FR, FW, FK, FW, FR], ['r', FB, 0, 0, 0.33, 0.45], ['o', FW, 0.165, 0.225, 0.09]],
    /* MT */ [['r', FB, 0, 0, 1, 1], ['p', FW, ...LOZ], ['o', FG, 0.5, 0.5, 0.22], ['o', FY, 0.5, 0.5, 0.09]],
    /* MS */ [['r', FB, 0, 0, 1, 1], ['p', FG, 0, 0, 0.7, 0, 0, 0.75], ['p', FW, 0.7, 0, 1, 0, 1, 0.25, 0.3, 1, 0, 1, 0, 0.75], ['o', FY, 0.78, 0.72, 0.08]],
    /* MG */ [['r', FW, 0, 0, 1, 1], ['p', FR, 0.5, 0.22, 0.74, 0.76, 0.26, 0.76]],
    /* PA */ [['r', FR, 0, 0, 1, 1], ['p', FW, 0, 0, 0.22, 0, 1, 0.78, 1, 1, 0.78, 1, 0, 0.22], ['o', FB, 0.5, 0.5, 0.1]],
    /* PB */ [['r', FR, 0, 0, 1, 1], ['r', FK, 0, 0, 0.33, 1]],
    /* PR */ [['r', FG, 0, 0, 1, 1], ['p', FW, 0, 0.1, 1, 0.6, 1, 0.9, 0, 0.4], ['o', FB, 0.5, 0.5, 0.17]],
    /* PE */ [['r', FB, 0, 0, 1, 0.66], ['r', FW, 0, 0.66, 1, 0.34], ['o', FY, 0.5, 0.5, 0.07], ['r', FR, 0.47, 0.72, 0.06, 0.22], ['r', FR, 0.41, 0.79, 0.18, 0.06]],
    /* PI */ [['h', FG, FY, FG, FY, FG, FY, FG, FY, FG, FY, FG, FY, FG], ['r', FB, 0, 0, 0.38, 0.5], ['o', FW, 0.19, 0.25, 0.08]],
    /* RJ */ [['r', FW, 0, 0, 1, 1], ['r', FC, 0.5, 0, 0.5, 0.5], ['r', FC, 0, 0.5, 0.5, 0.5], ['o', '#b98a3a', 0.5, 0.5, 0.14]],
    /* RN */ [['h', FG, FW], ['o', '#d9b648', 0.5, 0.5, 0.17]],
    /* RS */ [['r', FG, 0, 0, 1, 1], ['p', FR, 1, 0, 1, 0.65, 0, 1, 0, 0.35], ['p', FY, 1, 0.55, 1, 1, 0, 1], ['o', FW, 0.5, 0.5, 0.14]],
    /* RO */ [['r', FB, 0, 0, 1, 0.5], ['r', FG, 0, 0.5, 1, 0.5], ['p', FY, 0.2, 1, 0.5, 0.5, 0.8, 1], ['o', FW, 0.5, 0.4, 0.06]],
    /* RR */ [['r', FW, 0, 0, 1, 1], ['p', FC, 0, 0, 0.55, 0, 0, 0.75], ['p', FG, 1, 0.25, 1, 1, 0.45, 1], ['o', FY, 0.5, 0.45, 0.11], ['r', FR, 0, 0.82, 1, 0.04]],
    /* SC */ [['h', FR, FW, FR], ['p', FG, 0.5, 0.2, 0.72, 0.5, 0.5, 0.8, 0.28, 0.5]],
    /* SP */ [['h', FK, FW, FK, FW, FK, FW, FK, FW, FK, FW, FK, FW, FK], ['r', FR, 0, 0, 0.4, 0.38], ['o', FW, 0.2, 0.19, 0.12], ['o', FB, 0.2, 0.19, 0.07]],
    /* SE */ [['h', FG, FY, FG, FY], ['r', FB, 0, 0, 0.36, 0.5]],
    /* TO */ [['r', FW, 0, 0, 1, 1], ['p', FB, 0, 0, 0.7, 0, 0, 0.7], ['p', FY, 1, 0.3, 1, 1, 0.3, 1], ['o', FY, 0.5, 0.5, 0.13]]
];

/** Atlas 8 × 4 das bandeiras (células de 64 px) e material com o pano ao vento: 1 draw call. */
let flagKit = null;
function flagMaterial() {
    if (flagKit) return flagKit;
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const g = c.getContext('2d');
    const U = 64;
    FLAGS.forEach((ops, i) => {
        g.save();
        g.translate((i % 8) * U, Math.floor(i / 8) * U);
        g.beginPath();
        g.rect(0, 0, U, U);
        g.clip();
        for (const [kind, ...a] of ops) {
            if (kind === 'h' || kind === 'v') {
                a.forEach((color, k) => {
                    g.fillStyle = color;
                    if (kind === 'h') g.fillRect(0, k * U / a.length, U, U / a.length + 1);
                    else g.fillRect(k * U / a.length, 0, U / a.length + 1, U);
                });
                continue;
            }
            g.fillStyle = a[0];
            g.beginPath();
            if (kind === 'r') g.rect(a[1] * U, a[2] * U, a[3] * U, a[4] * U);
            // a célula é quadrada e o pano é 1,48:1 — o disco entra achatado para sair redondo
            else if (kind === 'o') g.ellipse(a[1] * U, a[2] * U, a[3] * U * 0.68, a[3] * U, 0, 0, 6.3);
            else for (let k = 1; k < a.length; k += 2) g.lineTo(a[k] * U, a[k + 1] * U);
            g.fill();
        }
        g.restore();
    });
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    const m = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.78 });
    m.onBeforeCompile = (sh) => {
        sh.uniforms.uWindTime = wind.uWindTime;
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nattribute vec2 aFlagCell;\nvarying vec2 vFlagUv;\nuniform float uWindTime;')
            .replace('#include <uv_vertex>', '#include <uv_vertex>\nvFlagUv = vec2((uv.x + aFlagCell.x) * 0.125, (uv.y + aFlagCell.y) * 0.25);')
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                float fPh = instanceMatrix[3].x * 1.7 + instanceMatrix[3].z * 0.9;
                float fW = uv.x;
                transformed.z += sin(uv.x * 7.0 - uWindTime * 5.0 + fPh) * 0.15 * fW
                    + sin(uv.x * 13.0 - uWindTime * 8.0 + fPh * 2.0) * 0.045 * fW;
                transformed.y += sin(uv.x * 5.0 - uWindTime * 4.0 + fPh) * 0.05 * fW - fW * fW * 0.09;`);
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying vec2 vFlagUv;')
            .replace('#include <map_fragment>', 'diffuseColor *= texture2D(map, vFlagUv);');
    };
    m.customProgramCacheKey = () => 'orlaFlagAtlasV3';
    flagKit = m;
    return m;
}

/** [s, n, largura, fundo, rot] de REAL.seaside: a pegada estreita e comprida ao lado da fonte. */
const BONDE = [2412, 28.6, 3.2, 9.4, -0.201];

function bandeiras(site) {
    const { ground, batch } = site;
    // origem na Fonte 9 de Julho (ponto do mapa); +z aponta para o mar
    const f = frame(PLACES.fonte9.x, PLACES.fonte9.z);
    const STONE = 0xd9cfb4;
    const RX = 8.4;
    const RZ = 5.6;

    // ----- espelho d'água oval, borda branca em degrau, taça de pedra e anjos -----
    const parts = [
        drum(RX + 0.55, RZ + 0.55, 0.2, 0, 0xdedad0, 44),
        drum(RX + 0.2, RZ + 0.2, 0.32, 0, 0xf1eee6, 44),
        rimGeo(RX, RZ, 0.26, 0.32, 0xf4f1ea),
        // taça central oitavada, com os peixes na base
        drum(2.35, 2.35, 1.3, 0.3, STONE, 8, 0.94),
        drum(2.75, 2.75, 0.3, 1.6, 0xe3dac2, 8, 1.04),
        drum(0.75, 0.75, 0.7, 1.9, STONE, 10, 0.7),
        drum(1.15, 1.15, 0.16, 2.6, 0xe3dac2, 14, 1.1)
    ];
    for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2 + Math.PI / 4;
        parts.push(place(P.sphere(0.36, 0, 0, 0, STONE, 0.6, 1.1, 0.95), Math.cos(a) * 2.45, 0.78, Math.sin(a) * 2.45, -a));
    }
    // pedestais na borda e anjos de cimento branco dentro do espelho
    for (const [lx, lz] of [[-RX, 0], [RX, 0], [0, -RZ], [0, RZ]]) parts.push(P.box(lx ? 0.9 : 1.5, 0.62, lx ? 1.5 : 0.9, lx, 0.31, lz, 0xf1eee6));
    const angels = [];
    for (let k = 0; k < 6; k++) {
        const a = (k + 0.5) * Math.PI / 3;
        const ax = Math.cos(a) * RX * 0.8;
        const az = Math.sin(a) * RZ * 0.8;
        angels.push([ax, az]);
        parts.push(
            P.box(0.44, 0.62, 0.44, ax, 0.31, az, 0xeae6dc),
            P.sphere(0.19, ax, 0.98, az, WHITE, 1, 1.45, 0.9),
            P.sphere(0.125, ax, 1.36, az, WHITE),
            P.cyl(0.05, 0.045, 0.34, ax, 1.08, az, WHITE, 6, 0, 1.1)
        );
    }
    batch.add(dressed(parts, 0.55), f.m, { real: true });
    batch.add([waterDisc(RX - 0.1, RZ - 0.1, 0.38, 0x3d7a72), waterDisc(2.3, 2.3, 1.84, 0x3d7a72)], f.m, { real: true, cast: false });
    for (const lx of [-4, 0, 4]) site.blockers.push({ ...f.point(lx, 0), r: lx ? 5.1 : 6.2 });

    // jatos: coroa da taça para o espelho e um fio de cada anjo para a taça
    for (let k = 0; k < 16; k++) {
        const a = k * Math.PI / 8;
        const r = k % 2 ? 4.3 : 3.2;
        site.streams.push(arcJet(f, [Math.cos(a) * 1.1, 2.7, Math.sin(a) * 1.1], [Math.cos(a) * r, 0.4, Math.sin(a) * r * 0.78], k % 2 ? 1.3 : 2.3));
    }
    for (const [ax, az] of angels) site.streams.push(arcJet(f, [ax, 1.2, az], [ax * 0.3, 1.9, az * 0.3], 0.9, 0.022));
    site.fountains.push({ ...f.point(0, 0), y: Y + 2.7, r: 0.4, h: 7.5, jets: 90 }, { ...f.point(0, 0), y: Y + 1.9, r: 1.9, h: 3.2, jets: 70 });

    // ----- terraço das bandeiras: meia-lua de mosaico atrás da fonte, com balaustrada -----
    // (o arco vai de 20° a 160°: a oeste, mais perto da avenida, fica o bonde)
    const IN = [10.8, 8.0];
    const OUT = [16, 17.6];
    const MAST = [14.2, 15.2];
    const A0 = 20;
    const A1 = 160;
    {
        const pos = [];
        const idx = [];
        const n = 36;
        for (let i = 0; i <= n; i++) {
            const a = (A0 + (i / n) * (A1 - A0)) * Math.PI / 180;
            for (const [rx, rz] of [IN, OUT]) pos.push(Math.cos(a) * rx, 0.05, Math.sin(a) * rz);
            if (i < n) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setIndex(idx);
        g.computeVertexNormals();
        ground.add(f.ground(applyWorldUV(g, 5.4)), S.mosaic);
    }
    const rail = [];
    const node = (deg) => {
        const a = deg * Math.PI / 180;
        return [Math.cos(a) * IN[0], Math.sin(a) * IN[1]];
    };
    for (let deg = A0 + 4; deg < A1 - 4; deg += 12) {
        const [ax, az] = node(deg);
        const [bx, bz] = node(deg + 12);
        const open = deg + 6 > 80 && deg + 6 < 100;
        rail.push(P.box(0.36, 1.12, 0.36, ax, 0.56, az, WHITE), P.sphere(0.2, ax, 1.24, az, WHITE));
        const p = f.point(ax, az);
        site.solids.push({ x: p.x, z: p.z, r: 0.45 });
        if (open) continue;
        const len = Math.hypot(bx - ax, bz - az);
        const ry = -Math.atan2(bz - az, bx - ax);
        const mx = (ax + bx) / 2;
        const mz = (az + bz) / 2;
        rail.push(
            P.box(len, 0.13, 0.3, mx, 0.98, mz, WHITE, ry),
            P.box(len, 0.14, 0.3, mx, 0.12, mz, WHITE, ry),
            P.box(len, 0.74, 0.09, mx, 0.56, mz, 0xe2ddd0, ry)
        );
        const q = f.point(mx, mz);
        site.solids.push({ x: q.x, z: q.z, r: 0.7 });
    }
    {
        const [ax, az] = node(A1 - 4);
        rail.push(P.box(0.36, 1.12, 0.36, ax, 0.56, az, WHITE), P.sphere(0.2, ax, 1.24, az, WHITE));
    }
    batch.add(dressed(rail, 0.5), f.m, { real: true });

    // ----- 28 mastros: Brasil no centro do arco, mais alto; as 27 unidades em ordem alfabética -----
    const masts = [];
    const flags = [];
    const cells = [];
    const order = [];
    for (let k = 0; k < 28; k++) order.push(k < 14 ? k + 1 : k === 14 ? 0 : k);
    order.forEach((id, k) => {
        const a = (A0 + (k / 27) * (A1 - A0)) * Math.PI / 180;
        const p = f.point(Math.cos(a) * MAST[0], Math.sin(a) * MAST[1]);
        const h = id ? 9.6 : 11;
        masts.push(
            P.cyl(0.26, 0.32, 0.4, p.x, Y + 0.25, p.z, 0xd8d2c6, 10),
            steel(P.cyl(0.045, 0.08, h, p.x, Y + h / 2 + 0.4, p.z, 0xeeeeee, 8)),
            P.sphere(0.1, p.x, Y + h + 0.46, p.z, 0xd8b648)
        );
        flags.push({ x: p.x, y: Y + h - 0.35, z: p.z, ry: Math.PI });
        // linha 0 do atlas fica no topo do canvas (v alto)
        cells.push(id % 8, 3 - Math.floor(id / 8));
        site.solids.push({ x: p.x, z: p.z, r: 0.3 });
    });
    batch.add(masts, null, { real: true });
    // pano de 1,5 × 1,0 m preso pela tralha; o vento corre ao longo da praia, para oeste
    const cloth = new THREE.PlaneGeometry(1.5, 1.0, 12, 4);
    cloth.translate(0.75, 0, 0);
    cloth.setAttribute('aFlagCell', new THREE.InstancedBufferAttribute(new Float32Array(cells), 2));
    const banner = instances(cloth, flagMaterial(), flags, { real: true });
    banner.name = 'bandeiras';
    banner.frustumCulled = false;
    banner.userData.keep = true;
    site.root.add(banner);

    // ----- bonde: na pegada de 3,2 × 9,4 m que o mapa traz 12 m a oeste da fonte -----
    // (o carro do modelo tem 12,4 m: encolhe 20 % no comprimento para caber na pegada)
    {
        const [s, n, , , rot] = BONDE;
        const ry = -rot - Math.PI / 2;
        const t = frame(s - S0, n - N0, ry);
        const m = new THREE.Matrix4().makeRotationY(ry).scale(new THREE.Vector3(0.8, 1, 1)).setPosition(t.x, Y, t.z);
        const car = streetcar(batch);
        car.bed.applyMatrix4(m);
        car.bed.userData.real = true;
        ground.add(car.bed, S.concrete, 0x9c968b);
        batch.add(car.parts, m, { real: true });
        const panes = new THREE.Mesh(car.glass.geometry, car.glass.material);
        panes.userData.sharedGeometry = true;
        panes.applyMatrix4(m);
        site.root.add(panes);
        for (const lx of [-3.9, -1.3, 1.3, 3.9]) site.blockers.push({ ...t.point(lx, 0), r: 1.7 });
    }
}

// =========================================================
// Concha Acústica (Canal 3): arquibancada, palco e concha nas pegadas do mapa
// =========================================================
/** [s, n, largura, fundo, rot, altura] de REAL.seaside: seis patamares, palco e concha. */
const CONCHA = [
    [2807.1, 39, 6.4, 29.6, 0.659, 2], [2808.6, 39.9, 6, 27.3, 0.656, 1.5], [2810.5, 40.5, 5.8, 24.9, 0.664, 1],
    [2811.8, 41.6, 5.5, 22.5, 0.679, 0.5], [2812.9, 42.7, 4.9, 20.1, 0.691, 0.2], [2814.2, 43.4, 4.5, 18.2, 0.71, 0.1],
    [2820.8, 48.1, 5, 21.9, 0.599, 1], [2821.7, 48.8, 4.5, 23, 0.589, 5]
];
function concha(site) {
    const { ground, batch } = site;
    const at = ([s, n, , , rot]) => frame(s - S0, n - N0, -rot);
    // arquibancada de concreto: cada patamar é uma caixa do mapa (x local aponta para o palco)
    const tiers = CONCHA.slice(0, 6);
    ground.add(tiers.map((row) => at(row).ground(boxGeo(row[2], row[5], row[3], 0, row[5] / 2, 0, 2.4))), S.concrete, 0xe4e0d6, true);
    const mid = frame((tiers[0][0] + tiers[5][0]) / 2 - S0, (tiers[0][1] + tiers[5][1]) / 2 - N0, -0.67);
    for (const lz of [-10, 0, 10]) site.solids.push({ ...mid.point(-1.5, lz), r: 6.2 });

    // palco de 1 m com piso de ipê
    const stage = at(CONCHA[6]);
    ground.add(stage.ground(boxGeo(5, 0.94, 21.9, 0, 0.47, 0, 2.4)), S.concrete, 0xd9d5cb, true);
    ground.add(stage.ground(boxGeo(5, 0.06, 21.9, 0, 0.97, 0, 2.2)), S.planks, 0xd8c2a0);

    // concha: casca em quarto de elipse, 4,5 m de fundo × 23 m × 5 m, aberta para a plateia
    const shell = at(CONCHA[7]);
    const [, , depth, width, , height] = CONCHA[7];
    const arc = new THREE.Shape();
    const T = 0.28;
    arc.moveTo(depth / 2, 0);
    for (let k = 1; k <= 10; k++) {
        const a = (k / 10) * Math.PI / 2;
        arc.lineTo(-depth / 2 + depth * Math.cos(a), height * Math.sin(a));
    }
    for (let k = 10; k >= 0; k--) {
        const a = (k / 10) * Math.PI / 2;
        arc.lineTo(-depth / 2 + (depth - T) * Math.cos(a), (height - T) * Math.sin(a));
    }
    arc.closePath();
    const vault = new THREE.ExtrudeGeometry(arc, { depth: width, bevelEnabled: false }).translate(0, 0, -width / 2);
    // empenas: fecham as duas pontas da casca
    const gable = new THREE.Shape();
    gable.moveTo(-depth / 2, 0);
    for (let k = 0; k <= 10; k++) {
        const a = (k / 10) * Math.PI / 2;
        gable.lineTo(-depth / 2 + depth * Math.cos(a), height * Math.sin(a));
    }
    gable.closePath();
    const parts = [P.geo(vault, 0xf4f2ec)];
    for (const s of [-1, 1]) parts.push(P.geo(new THREE.ExtrudeGeometry(gable, { depth: 0.3, bevelEnabled: false }).translate(0, 0, s * width / 2 - 0.15), 0xeceae3));
    // fechamento de vidro temperado na boca de cena (2014/15), com montantes
    parts.push(glass(P.box(0.06, height - 1.3, width - 0.6, -depth / 2 + 0.1, 1 + (height - 1.3) / 2, 0, 0x2f4a55)));
    for (let k = -4; k <= 4; k++) parts.push(steel(P.box(0.1, height - 1.3, 0.08, -depth / 2 + 0.06, 1 + (height - 1.3) / 2, k * width / 9.2, 0xc6d3d5)));
    parts.push(steel(P.box(0.12, 0.12, width - 0.5, -depth / 2 + 0.06, height - 0.36, 0, 0xc6d3d5)),
        lit(P.box(0.5, 0.06, width - 3, -0.4, height - 0.55, 0, 0xffe9c4), 6));
    batch.add(dressed(parts, 0.9), shell.m, { real: true });
    for (const lz of [-8.6, -2.9, 2.9, 8.6]) site.blockers.push({ ...shell.point(-0.6, lz), r: 3.6 });
}

// =========================================================
// Montagem por setor
// =========================================================
/** Marcos e a abscissa que decide o setor de cada um. */
const MARKS = [
    [(PLATFORMS[0].x0 + PLATFORMS[0].x1) / 2, emissario],
    [PLACES.surfista.x, surfista],
    [PLACES.bandeiras.x, bandeiras],
    [PLACES.concha.x, concha]
];

const waterTint = new THREE.Color();

export function landmarkSector({ quality, terrain, batch }) {
    const here = MARKS.filter(([x]) => x >= X_WEST && x < X_EAST);
    if (!here.length) return null;
    const root = new THREE.Group();
    root.name = 'landmarks';
    const site = { quality, batch, ground: terrain.ground, root, blockers: [], solids: [], fountains: [], streams: [], rocks: [] };
    for (const [, build] of here) build(site);

    if (site.rocks.length) {
        const kit = rockKit();
        const rocks = instances(kit.geometry, kit.material, site.rocks, { cast: false, receive: true, colors: true, real: true });
        rocks.name = 'enrocamento';
        rocks.userData.reach = 460;
        root.add(rocks);
    }
    if (site.streams.length) {
        const jets = new THREE.Mesh(P.merge(site.streams), jetMaterial());
        jets.name = 'jatos';
        root.add(jets);
    }
    // Spray das fontes: cada gota sobe com v0 = √(2·g·h) e cai em 2·√(2h/g) segundos.
    const emitters = site.fountains.map((f) => {
        const e = createParticles({
            count: f.jets * (quality.id === 'low' ? 2 : 5),
            life: 2 * Math.sqrt(2 * f.h / 9.8),
            origin: new THREE.Vector3(f.x, f.y, f.z),
            spread: new THREE.Vector3(f.rx ?? f.r, 0.02, f.rz ?? f.r),
            velocity: new THREE.Vector3(0, Math.sqrt(2 * 9.8 * f.h), 0),
            velocitySpread: new THREE.Vector3(0.35, 0.5, 0.35),
            accel: new THREE.Vector3(0, -9.8, 0),
            turbulence: 0.04,
            size: [0.08, 0.23], stretch: 1.5,
            color: 0xffffff,
            opacity: 0.6
        });
        e.at = f;
        root.add(e.mesh);
        return e;
    });

    return {
        root,
        blockers: site.blockers,
        solids: site.solids,
        update(t, dt, { camera, sky }) {
            if (!emitters.length) return;
            waterTint.copy(sky.lightColor).multiplyScalar(sky.lightIntensity * 0.22).add(sky.zenithColor).multiplyScalar(1.3).addScalar(0.05);
            for (const e of emitters) {
                e.mesh.visible = Math.hypot(camera.position.x - e.at.x, camera.position.z - e.at.z) < 320;
                if (!e.mesh.visible) continue;
                e.update(t);
                e.uniforms.uColor.value.copy(waterTint);
            }
        },
        setNight(k) {
            jetMaterial().emissive.setRGB(0.10 * k, 0.48 * k, 0.76 * k);
        },
        dispose() {
            for (const e of emitters) e.dispose();
        }
    };
}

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
 *   - Pinacoteca Benedicto Calixto: pegada de 18 × 20,3 m, lado cidade, com o recuo de jardim
 *     que o mapa deixa até a calçada.
 *   - Basílica de Santo Antônio do Embaré: pegada de 18,8 × 72,5 m, torres a ±7,45 m do eixo
 *     com 31 m de altura, giro do mapa; o adro vai da fachada à calçada.
 *   - Fonte do Sapo: espelho d'água retangular de 28,1 × 17,1 m e ponto da fonte, do mapa.
 *   - Aquário Municipal: pegada de 45,4 × 65,5 m na praça entre as duas pistas.
 *   - Deck do Pescador: barra do "T" de 58,9 m (REAL.piers); a haste é a faixa de 13 m de
 *     config.js em que o visitante anda.
 *   - Museu de Pesca: bloco da frente de 61,3 × 16 m e 9 m de altura (REAL.buildings).
 *   - Ponte Edgard Perdigão e os dois píeres do Terminal de Balsas que encostam na orla do
 *     modelo: contorno de REAL.piers.
 *   - Enrocamento da Ponta da Praia: trechos em x do mapa (REAL.islands, "bare_rock").
 *   - Números dos canais: 7 esculturas de 1,5 × 1,1 m, uma por canal (CANALS), no calçadão.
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
 *   - Pinacoteca: altura (9,4 m de parede), desenho da fachada, pórtico e gradil.
 *   - Basílica: composição da fachada neogótica (portais, rosácea, galeria, pináculos),
 *     número de vãos laterais (a cada 3,9 m), altura da nave (cumeeira a ~19 m; o mapa dá 21 m
 *     para o corpo) e cores da pedra, tiradas da foto.
 *   - Fonte do Sapo: taça canelada, sapos, bloco da cascata e jatos (pela foto); o espelho
 *     fica 10 cm acima do gramado, porque o chão do jardim não é escavado.
 *   - Aquário: o mapa só dá o contorno do conjunto. A divisão em ala azul de telha, tambor
 *     verde com o letreiro, muro de três óculos, planos vermelho e cinza (tudo pelas fotos),
 *     as alturas, o lado da entrada (voltada para o mar) e o pátio interno — aberto na linha
 *     do canteiro, onde passam os postes e as palmeiras da avenida — são do modelo.
 *   - Deck: largura da barra (10 m; o mapa dá só o eixo), estacas, guarda-corpo de madeira e
 *     postes de dois braços (pela foto). Só a haste é andável (PLATFORMS de config.js).
 *   - Museu de Pesca: fachada (pavilhão central e das pontas, vãos a cada 3,4 m), telhado e
 *     a cor amarelo-claro (o inventário não traz a cor). O modelo envolve o prédio genérico
 *     que city.js ainda desenha nesta pegada.
 *   - Perdigão e terminal: espessura da laje, estacas, guarda-corpo, cabeços e postes. As
 *     gavetas das balsas do mapa ficam a leste do fim do mundo modelado (x > 3817) e ficam
 *     de fora; as balsas são de scenery.js. Nenhum dos dois é andável.
 *   - Números dos canais: desenho do algarismo, cores e o ponto exato no calçadão (margem
 *     oeste, borda da ciclovia, de frente para a avenida).
 *
 * Contrato de setor: devolve { root, blockers, solids, update, setNight, dispose } com os
 * obstáculos em coordenadas REAIS. Geometria e material de vida longa ficam no módulo.
 */
import * as THREE from 'three';
import { applyWorldUV, seeded } from '../../shared/gfx/core.js';
import { wind } from '../../shared/gfx/flora.js';
import { createParticles } from '../../shared/gfx/particles.js';
import { ZONES, LAND_Y, S0, N0, PLATFORMS, PLACES, CANALS, X_WEST, X_EAST, warpZ, unwarpZ, sandY, hasSand } from './config.js';
import { REAL } from './orla-real.js';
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

/**
 * Fileiras canônicas de za a zb. A deformação do corte é linear entre os nós: uma fileira
 * em cada nó basta para a laje acompanhar a plataforma em que o visitante anda
 * (config.js: platformAt).
 */
const KNOTS = [ZONES.sandTop, ZONES.waterline];
const rows = (za, zb) => [za, ...KNOTS.filter((k) => k > za + 0.01 && k < zb - 0.01), zb];

/** Marca uma peça de chão como já estando em z real. */
const real = (g) => {
    g.userData.real = true;
    return g;
};

/** Laje de contorno poligonal (pontos reais [x, z]) com o topo em `y` e espessura `t`. */
function slab(points, y, t, uvScale = 3) {
    const [ox, oz] = points[0];
    const shape = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x - ox, oz - z)));
    const g = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false });
    // (x, y, z) → (x, z, −y): a extrusão vira a espessura e o contorno volta ao plano do chão
    g.rotateX(-Math.PI / 2);
    g.translate(ox, y - t, oz);
    return real(applyWorldUV(g, uvScale));
}

/** Guarda-corpo de `a` a `b` (pontos reais [x, z]): pontalete a cada ~2 m, corrimão e régua. */
function rail(parts, a, b, color = 0x6e4c34, h = 1.05) {
    const dx = b[0] - a[0];
    const dz = b[1] - a[1];
    const len = Math.hypot(dx, dz);
    if (len < 0.4) return;
    const ry = Math.atan2(-dz, dx);
    const n = Math.max(1, Math.round(len / 2));
    for (let k = 0; k <= n; k++) parts.push(P.box(0.12, h, 0.12, a[0] + dx * k / n, Y + h / 2, a[1] + dz * k / n, color, ry));
    const mx = a[0] + dx / 2;
    const mz = a[1] + dz / 2;
    parts.push(P.box(len, 0.08, 0.16, mx, Y + h, mz, color, ry), P.box(len, 0.07, 0.06, mx, Y + h * 0.52, mz, color, ry));
}

/** Estaca de concreto com capitel, do fundo raso até a laje do píer (origem no topo). */
const pile = () => dressed([P.cyl(0.3, 0.3, 4.6, 0, -2.75, 0, 0xb9b5ab, 8), P.box(0.95, 0.42, 0.95, 0, -0.66, 0, 0xc4c0b6)], 0.3);

/** Poste de píer com dois braços e lanternas pendentes (estimativa pela foto do Deck). */
const pierLamp = () => [
    ...dressed([
        P.cyl(0.06, 0.09, 4.3, 0, 2.15, 0, DARK, 8), P.box(1.7, 0.07, 0.07, 0, 4.2, 0, DARK),
        P.box(0.05, 0.3, 0.05, -0.8, 4.05, 0, DARK), P.box(0.05, 0.3, 0.05, 0.8, 4.05, 0, DARK)
    ], 0.2),
    lit(P.box(0.3, 0.34, 0.3, -0.8, 3.76, 0, 0xfff0d0), 11), lit(P.box(0.3, 0.34, 0.3, 0.8, 3.76, 0, 0xfff0d0), 11)
];
function pierLamps(site, spots) {
    site.batch.add(pierLamp(), spots.map(([x, z, ry = 0]) => ({ x, y: Y, z, ry })), { real: true });
    for (const [x, z] of spots) site.batch.halos.push({ x, y: Y + 3.76, z: unwarpZ(x, z), s: 1.6 });
}

/**
 * Enrocamento ao pé de um trecho reto de mureta ou de píer, em coordenadas reais: fiadas
 * descendo de 0,35 m abaixo do piso até a água (topo da fiada r: Y − 0,35 − 0,75·r, a
 * 0,9 + 1,7·r m da borda), afastadas para o lado (nx, nz).
 */
function riprapLine(site, rnd, a, b, nx, nz, rowsN = 4) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const step = site.quality.id === 'low' ? 2.5 : 1.85;
    for (let d = rnd() * step; d < len; d += step) {
        const t = d / len;
        for (let r = 0; r < rowsN; r++) {
            const sc = 1.05 + rnd() * 0.75 + r * 0.12;
            const out = 0.9 + r * 1.7 + rnd() * 0.5;
            site.rocks.push({
                x: a[0] + (b[0] - a[0]) * t + nx * out + (rnd() - 0.5) * 0.5,
                y: Y - 0.35 - r * 0.75 - sc * 0.6,
                z: a[1] + (b[1] - a[1]) * t + nz * out + (rnd() - 0.5) * 0.5,
                s: sc, ry: rnd() * 6.28, rx: (rnd() - 0.5) * 0.5,
                color: [0xb3afa6, 0xa39f96, 0xc2beb4, 0x97948c][Math.floor(rnd() * 4)]
            });
        }
    }
}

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

/** Telhado de quatro águas indexado (fundível por material). */
function hipRoofGeo(w, d, h, x, y, z, overhang = 0.6) {
    const g = new THREE.BufferGeometry();
    const a = w / 2 + overhang;
    const b = d / 2 + overhang;
    const r = Math.max(0, a - b);
    const v = [
        [-a, 0, -b], [a, 0, -b], [a, 0, b], [-a, 0, b], [-r, h, 0], [r, h, 0]
    ];
    const tris = [[0, 4, 5], [0, 5, 1], [2, 5, 4], [2, 4, 3], [1, 5, 2], [3, 4, 0]];
    const pos = [];
    for (const t of tris) for (const i of t) pos.push(v[i][0] + x, v[i][1] + y, v[i][2] + z);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const idx = Uint16Array.from({ length: pos.length / 3 }, (_, i) => i);
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals();
    // canal da telha desce a água: u corre no beiral, v sobe do beiral à cumeeira
    const uv = new Float32Array(pos.length / 3 * 2);
    for (let i = 0; i < uv.length / 2; i++) {
        const side = i >= 12;
        const run = side ? pos[i * 3] - x : pos[i * 3 + 2] - z;
        uv[i * 2] = pos[i * 3 + (side ? 2 : 0)] / 3;
        uv[i * 2 + 1] = -Math.abs(run) * Math.hypot(1, h / b) / 3;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return g;
}

/**
 * Referencial de um edifício do mapa: [s, n, largura, fundo, rot] é a pegada; o modelo é
 * desenhado em medidas próprias, com a fachada em z = `front` e o fundo em z = `back`, e a
 * matriz o encaixa na pegada (escala sx em x, sz em z, sy na altura). `base` afunda o
 * embasamento até o chão dos lotes, 22 cm abaixo da calçada.
 */
function building([s, n, , depth, rot], front, back, sx, sy, base = -0.25) {
    const ry = -rot;
    const sz = depth / (front - back);
    const mid = (front + back) / 2 * sz;
    const x = s - S0 - Math.sin(ry) * mid;
    const z = n - N0 - Math.cos(ry) * mid;
    const m = new THREE.Matrix4().makeRotationY(ry).scale(new THREE.Vector3(sx, sy, sz)).setPosition(x, Y + base, z);
    return {
        m, ry, sz,
        ground(g) {
            g.applyMatrix4(m);
            g.userData.real = true;
            return g;
        },
        // referencial sem escala na frente da pegada, para adro, jardim e gradil
        yard: frame(s - S0 + Math.sin(ry) * depth / 2, n - N0 + Math.cos(ry) * depth / 2, ry)
    };
}

// =========================================================
// Pinacoteca Benedicto Calixto: o casarão branco de 1900, lado cidade
// =========================================================
/** [s, n, largura, fundo, rot] do mapa. */
const PINACOTECA = [3600.3, -38.7, 18, 20.3, 0.074];
const ROOF = 0xf2ddd0;
const WARM_GLASS = 0x3c3128;
function pinacoteca(site) {
    const { ground, batch } = site;
    // modelo: corpo de 24 × 14 (fundo em z = −14) e pórtico até z = 4,9
    const b = building(PINACOTECA, 4.9, -14, PINACOTECA[2] / 24.6, 1);
    ground.add([b.ground(hipRoofGeo(24, 14, 4.2, 0, 9.4, -7)), b.ground(hipRoofGeo(8.4, 3.6, 2.6, 0, 10.6, 1.0, 0.4))], S.tile, ROOF, true);
    ground.add(b.ground(boxGeo(24, 9.4, 14, 0, 4.7, -7, 3)), S.wall, 0xf7f4ec, true);
    ground.add(b.ground(boxGeo(8.4, 10.6, 3, 0, 5.3, 1.0, 3)), S.wall, 0xfaf8f1, true);

    const parts = [];
    const pane = (fx, fy, z, w = 1.3, h = 2.6) => {
        parts.push(lit(P.box(w, h, 0.12, fx, fy, z, WARM_GLASS), 9, 0.12));
        parts.push(P.box(0.06, h, 0.05, fx, fy, z + 0.07, WHITE), P.box(w, 0.06, 0.05, fx, fy + h * 0.2, z + 0.07, WHITE));
    };
    const GREEN = 0x2c4b3b;
    for (const fy of [2.4, 6.6]) {
        for (const fx of [-9.6, -6.4, 6.4, 9.6]) {
            pane(fx, fy, 0.05);
            parts.push(
                P.box(1.65, 0.24, 0.32, fx, fy + 1.45, 0.1, WHITE),
                P.box(1.65, 0.18, 0.34, fx, fy - 1.4, 0.1, WHITE),
                P.box(0.55, 2.6, 0.06, fx - 0.98, fy, 0.12, GREEN),
                P.box(0.55, 2.6, 0.06, fx + 0.98, fy, 0.12, GREEN)
            );
        }
        for (const fx of [-2.4, 2.4]) {
            pane(fx, fy, 2.55);
            parts.push(P.box(1.65, 0.24, 0.32, fx, fy + 1.45, 2.6, WHITE));
        }
        // janelas das laterais
        for (const sx of [-1, 1]) for (const fz of [-11, -7, -3]) {
            parts.push(lit(P.box(0.12, 2.6, 1.1, sx * 12.02, fy, fz, WARM_GLASS), 9, 0.12),
                P.box(0.3, 0.24, 1.4, sx * 12.06, fy + 1.45, fz, WHITE), P.box(0.3, 0.18, 1.4, sx * 12.06, fy - 1.4, fz, WHITE));
        }
    }
    parts.push(P.box(1.9, 3.4, 0.14, 0, 1.7, 2.56, 0x4e3120));
    for (const fx of [-3.6, -1.2, 1.2, 3.6]) parts.push(P.cyl(0.2, 0.24, 4.2, fx, 2.1, 4.4, WHITE, 12));
    parts.push(P.box(9.4, 0.4, 2.6, 0, 4.4, 3.6, WHITE), P.box(9.6, 0.5, 2.9, 0, 0.25, 3.5, 0xded8ca));
    for (let k = -4; k <= 4; k++) parts.push(P.cyl(0.07, 0.09, 0.8, k * 1.0, 5.0, 4.75, WHITE, 6));
    parts.push(
        P.box(9.4, 0.14, 0.24, 0, 5.45, 4.75, WHITE),
        P.box(24.6, 0.45, 14.6, 0, 9.3, -7, WHITE),
        P.box(8.9, 0.45, 3.5, 0, 10.5, 1.0, WHITE)
    );
    // balaústres no coroamento, cunhais e pinhas
    for (let k = -11; k <= 11; k++) if (Math.abs(k) > 4) parts.push(P.cyl(0.08, 0.12, 0.6, k * 1.04, 9.8, 0.12, WHITE, 6));
    for (const sx of [-1, 1]) {
        parts.push(P.box(7.4, 0.12, 0.3, sx * 8.2, 10.12, 0.12, WHITE), P.box(0.5, 9.2, 0.3, sx * 11.8, 4.7, 0.06, WHITE),
            P.box(0.45, 10.2, 0.26, sx * 4.0, 5.2, 2.56, WHITE), P.sphere(0.24, sx * 11.8, 10.5, 0.1, WHITE));
    }
    parts.push(P.box(24.3, 0.22, 0.22, 0, 4.75, 0.08, WHITE), P.box(8.6, 0.22, 0.22, 0, 4.75, 2.58, WHITE), P.box(24.2, 0.5, 14.2, 0, 0.25, -7, 0xc9c2b2));
    batch.add(dressed(parts), b.m, { real: true });

    // jardim do lote até a calçada (12 m no mapa), caminho de entrada e gradil
    const f = b.yard;
    const deep = warpZ(f.x, ZONES.cityWalk[0]) - f.z - 0.15;
    ground.add(f.ground(boxGeo(27, 0.3, deep + 16, 0, -0.16, deep / 2 - 8, 4)), S.grass, 0xffffff);
    ground.add(f.ground(boxGeo(2.8, 0.3, deep, 0, -0.14, deep / 2, 3)), S.path, 0xe6e1d6);
    const fence = [];
    for (const sx of [-1, 1]) {
        fence.push(P.box(11.6, 0.7, 0.35, sx * 7.6, 0.35, deep - 0.3, WHITE));
        for (let k = 0; k < 11; k++) fence.push(P.box(0.05, 1.1, 0.05, sx * (2.4 + k * 1.1), 1.25, deep - 0.3, DARK));
        fence.push(P.box(11.6, 0.06, 0.06, sx * 7.6, 1.75, deep - 0.3, DARK), P.cyl(0.26, 0.26, 2.1, sx * 1.8, 1.05, deep - 0.3, WHITE, 8),
            P.sphere(0.3, sx * 1.8, 2.25, deep - 0.3, WHITE));
    }
    batch.add(dressed(fence, 0.6), f.m, { real: true });
}

// =========================================================
// Basílica de Santo Antônio do Embaré: neogótica, 18,8 × 72,5 m, torres de 31 m
// =========================================================
/** [s, n, largura, fundo, rot] do mapa; as torres ficam a ±7,45 m do eixo e sobem a 31 m. */
const BASILICA = [3848.7, -86.4, 18.8, 72.5, 0.08];
function basilica(site) {
    const { ground, batch } = site;
    // O modelo tem a nave de 15 m entre torres de 6,2 m a ±10 m do eixo e a flecha a 37,2 m:
    // 0,73 na planta põe as torres a ±7,3 m e 0,833 na altura leva a flecha aos 31 m do mapa.
    const SX = 0.73;
    const SY = 31 / 37.2;
    const BACK = 2.5 - BASILICA[3] / SX;
    const b = building(BASILICA, 2.5, BACK, SX, SY);
    const LEN = 1.5 - BACK;
    const MID = (1.5 + BACK) / 2;
    const trim = 0xcfcbc1;
    const wall = 0xaeaaa1;
    const shaded = 0x827f78;
    const gold = 0xc8a45c;
    const stoneParts = [];
    const glassParts = [];
    const vitral = (geo, color = 0x4a3a30, glow = 9) => glassParts.push(lit(P.geo(geo, color), glow, 0.14));

    // pedra com UV de mundo e cor por vértice, para o chão (S.ashlar desenha a cantaria)
    const stonePiece = (geo, color) => {
        const n = geo.index ? geo.toNonIndexed() : geo;
        applyWorldUV(n, 3.2);
        const c = new THREE.Color(color);
        const cnt = n.attributes.position.count;
        const col = new Float32Array(cnt * 3);
        for (let i = 0; i < cnt; i++) {
            col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
        }
        n.setAttribute('color', new THREE.BufferAttribute(col, 3));
        if (!n.attributes.normal) n.computeVertexNormals();
        stoneParts.push(n);
        return n;
    };
    const block = (x, y, z, w, h, d, color = trim, rx = 0, ry = 0, rz = 0) => {
        const bg = new THREE.BoxGeometry(w, h, d);
        if (rx || ry || rz) bg.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
        bg.translate(x, y, z);
        stonePiece(bg, color);
    };
    const archGeo = (x, base, z, width, height) => {
        const r = width / 2;
        const side = height - 1.6 * r;
        const s = new THREE.Shape();
        s.moveTo(-r, 0);
        s.lineTo(-r, side);
        s.quadraticCurveTo(-r, height - 0.8 * r, 0, height);
        s.quadraticCurveTo(r, height - 0.8 * r, r, side);
        s.lineTo(r, 0);
        s.closePath();
        return new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: false, curveSegments: 6 }).translate(x, base, z);
    };
    const opening = (x, y, z, w, h, isDoor = false) => {
        stonePiece(archGeo(x, y, z, w + 0.48, h + 0.46), trim);
        stonePiece(archGeo(x, y, z + 0.13, w + 0.23, h + 0.22), shaded);
        if (isDoor) stonePiece(archGeo(x, y, z + 0.26, w, h), 0x4b2f20);
        else vitral(archGeo(x, y, z + 0.26, w, h));
        block(x, y + h * 0.41, z + 0.40, 0.09, h * 0.82, 0.08, isDoor ? shaded : gold);
        block(x, y, z + 0.18, w + 0.66, 0.16, 0.64);
    };
    const cross = (x, y, z) => {
        block(x, y + 0.75, z, 0.14, 1.7, 0.14, 0xd8b264);
        block(x, y + 1.05, z, 1.05, 0.14, 0.14, 0xd8b264);
    };

    // nave, naves laterais e torres
    for (const [w, h, d, x, y, z] of [
        [15, 15.5, LEN, 0, 7.75, MID], [25, 9.5, LEN - 8, 0, 4.75, MID - 3],
        [6.2, 24.8, 8.6, -10, 12.4, -1.8], [6.2, 24.8, 8.6, 10, 12.4, -1.8]
    ]) stonePiece(new THREE.BoxGeometry(w, h, d).translate(x, y, z), wall);
    for (let k = 2; k < 7; k++) for (const s of [-1, 1]) block(s * 10, 6.75 + k * 1.28, -1.8, 6.26, 0.05, 8.66, shaded);

    // empena e telhado de duas águas ao longo da nave
    const gable = new THREE.Shape();
    gable.moveTo(-7.5, 0); gable.lineTo(0, 7.5); gable.lineTo(7.5, 0); gable.closePath();
    stonePiece(new THREE.ExtrudeGeometry(gable, { depth: LEN - 0.6, bevelEnabled: false }).translate(0, 15.5, BACK), 0x9d9990);
    for (const s of [-1, 1]) {
        block(s * 3.75, 19.35, MID - 0.5, 10.95, 0.28, LEN - 1.4, 0x5f5750, 0, 0, -s * Math.PI / 4);
        // água das naves laterais
        block(s * 10.1, 10.3, MID - 3, 5.6, 0.22, LEN - 7.6, 0x5f5750, 0, 0, -s * 0.34);
    }

    for (const s of [-1, 1]) {
        const tx = s * 10;
        for (const height of [0.5, 6.75, 15.3, 17.2, 23.8, 24.7]) {
            block(tx, height, -1.8, 6.82, 0.32, 9.1);
            block(tx, height - 0.24, -1.8, 6.5, 0.15, 8.92, shaded);
        }
        for (const side of [-1, 1]) {
            const x = tx + 2.72 * side;
            block(x, 12.7, 2.72, 0.64, 25.4, 0.92);
            block(x, 4.4, 3.22, 0.83, 8.8, 0.4, 0xbab6ad);
            for (const z of [-5.68, 2.36]) {
                stonePiece(new THREE.CylinderGeometry(0.52, 0.58, 2, 6).translate(x, 25.6, z), trim);
                stonePiece(new THREE.CylinderGeometry(0.02, 0.66, 3.6, 6).translate(x, 28.4, z), 0x6a6660);
            }
            opening(tx + side * 0.94, 18.3, 2.5, 1.23, 4.55);
            opening(tx + side * 0.94, 8.1, 2.5, 1.16, 5.8);
        }
        opening(tx, 0.62, 2.5, 2.5, 4.97, true);
        // flecha de ardósia escura, com nervuras e cruz
        stonePiece(new THREE.CylinderGeometry(0.08, 3.64, 12.4, 8).translate(tx, 31, -1.8), 0x4c4946);
        for (let j = 0; j < 8; j++) {
            const angle = j * Math.PI / 4;
            const curve = new THREE.CatmullRomCurve3([
                new THREE.Vector3(tx + Math.sin(angle) * 3.65, 24.8, -1.8 + Math.cos(angle) * 3.65),
                new THREE.Vector3(tx, 37.2, -1.8)
            ]);
            stonePiece(new THREE.TubeGeometry(curve, 2, 0.094, 4, false), 0x77736c);
        }
        cross(tx, 37.2, -1.8);
        // vãos laterais: contraforte e vitrais da nave lateral e do clerestório
        for (let z = -9; z > BACK + 4; z -= 5.4) {
            block(s * 12.74, 5.15, z, 1.1, 10.3, 1.1);
            glassParts.push(
                lit(P.box(0.12, 5.1, 1.8, s * 12.54, 5, z + 2.7, 0x4a3a30), 9, 0.14),
                lit(P.box(0.12, 3.8, 1.8, s * 7.54, 12.6, z + 2.7, 0x4a3a30), 9, 0.14)
            );
        }
    }
    // aberturas laterais das torres
    for (const s of [-1, 1]) for (const [y, h] of [[9.2, 4.6], [18.3, 4.4]]) for (const z of [-3.6, -0.2]) {
        const spin = (geo) => geo.rotateY(s * Math.PI / 2).translate(s * 13.1, y, z);
        stonePiece(spin(archGeo(0, 0, 0, 1.7, h + 0.4)), trim);
        stonePiece(spin(archGeo(0, 0, 0.08, 1.42, h + 0.2)), shaded);
        vitral(spin(archGeo(0, 0, 0.14, 1.2, h)));
    }
    // corpo central: três portais, janelas, galeria de arcos e balaustrada entre as torres
    block(0, 19.4, 1.25, 14.2, 7.8, 0.5, wall);
    for (let j = -3; j <= 3; j++) opening(j * 1.69, 16.2, 1.5, 0.86, 3.6);
    for (let j = -6; j <= 6; j++) block(j * 1.12, 23.75, 1.3, 0.22, 0.9, 0.22);
    block(0, 24.25, 1.3, 14.2, 0.16, 0.34);
    block(0, 23.3, 1.4, 14.4, 0.24, 0.7);
    for (const x of [-4.35, 0, 4.35]) {
        opening(x, 0.74, 1.51, x ? 2.35 : 3.8, x ? 4.9 : 6.45, true);
        block(x, 0.37, 2, 4.5, 0.74, 1.4, shaded);
    }
    for (const x of [-5.66, -4.13, 4.13, 5.66]) opening(x, 8.14, 1.5, 0.84, 5.5);
    block(0, 7.82, 1.81, 14.3, 0.26, 1);
    block(0, 15.1, 1.81, 14.3, 0.28, 1);

    // Rosácea: vitral e rendilhado dourado. A escala da planta (0,73) é menor que a da
    // altura (0,833): as peças entram alargadas em x para o círculo sair redondo.
    {
        const K = SY / SX;
        const from = stoneParts.length;
        const glassFrom = glassParts.length;
        const ring = (x, y, z, r, thickness, color) => stonePiece(new THREE.TorusGeometry(r, thickness, 6, r > 1 ? 36 : 14).translate(x, y, z), color);
        const disc = new THREE.CylinderGeometry(2.96, 2.96, 0.25, 36);
        disc.rotateX(Math.PI / 2);
        disc.translate(0, 11.48, 1.58);
        vitral(disc, 0x4a5a70, 6);
        for (const r of [0.53, 2.82, 3.02]) ring(0, 11.48, 1.84, r, 0.11, gold);
        for (let j = 0; j < 12; j++) {
            const a = j * Math.PI / 6;
            const dx = Math.sin(a);
            const dy = Math.cos(a);
            ring(dx * 2.12, 11.48 + dy * 2.12, 1.83, 0.52, 0.065, gold);
            const petal = new THREE.CylinderGeometry(0.42, 0.42, 0.22, 12);
            petal.rotateX(Math.PI / 2);
            petal.translate(dx * 2.12, 11.48 + dy * 2.12, 1.64);
            vitral(petal, j % 3 === 0 ? 0x9b2c38 : j % 3 === 1 ? 0xd4962a : 0x265894, 5);
            block(dx * 1.06, 11.48 + dy * 1.06, 1.82, 0.088, 1.13, 0.14, gold, 0, 0, -a);
        }
        for (let i = from; i < stoneParts.length; i++) stoneParts[i].scale(K, 1, 1);
        for (let i = glassFrom; i < glassParts.length; i++) glassParts[i].scale(K, 1, 1);
    }
    for (let k = 0; k < 4; k++) block(0, 0.1 + k * 0.18, 4.58 - k * 0.55, 25 - k * 0.35, 0.2, 1.4, 0xb5b1a8);

    ground.add(stoneParts.map((g) => b.ground(g)), S.ashlar, 0xffffff, true);
    batch.add(glassParts, b.m, { real: true });

    // adro: do pé da escadaria à calçada, na largura do lote
    const f = b.yard;
    const deep = warpZ(f.x, ZONES.cityWalk[0]) - f.z - 0.15;
    ground.add(f.ground(boxGeo(36, 0.3, deep + 6.5, 0, -0.17, deep / 2 - 0.75, 3)), S.path, 0xdcd8ce);
    const posts = [];
    for (const sx of [-1, 1]) for (const lz of [deep * 0.3, deep * 0.72]) posts.push({ ...f.point(sx * 12.5, lz), y: Y });
    batch.add(batch.kit.walkPole, posts.map((p) => ({ x: p.x, y: p.y, z: p.z })), { real: true });
    for (const p of posts) batch.halos.push({ x: p.x, y: Y + 4.42, z: unwarpZ(p.x, p.z), s: 1.5 });
}

// =========================================================
// Fonte do Sapo (Aparecida): espelho d'água de 28,1 × 17,1 m
// =========================================================
/** [s, n, largura, fundo, rot] do mapa. */
const SAPO = [4803.3, 38.1, 28.1, 17.1, 0.023];
function fonteSapo(site) {
    const { batch, ground } = site;
    const [s, n, w, d, rot] = SAPO;
    const f = frame(s - S0, n - N0, -rot);
    const hw = w / 2;
    const hd = d / 2;
    const BRICK = 0xa8483a;
    // o ponto da fonte no mapa fica 3 m a leste do centro do espelho
    const c = { x: (PLACES.fonteSapo.x - f.x), z: (PLACES.fonteSapo.z - f.z) };
    // Fundo pintado de turquesa sob a lâmina d'água. Vai no código do caminho de propósito:
    // os caminhos sinuosos do jardim passam por baixo e têm viés de profundidade; com o
    // mesmo código o fundo, 5 cm acima, os cobre a qualquer distância.
    ground.add(f.ground(boxGeo(w - 0.5, 0.1, d - 0.5, 0, 0.05, 0, 2)), S.path, 0x4cc3d6);

    const parts = [
        // borda de tijolo aparente
        P.box(w + 0.5, 0.2, 0.55, 0, 0.1, -hd, BRICK), P.box(w + 0.5, 0.2, 0.55, 0, 0.1, hd, BRICK),
        P.box(0.55, 0.2, d - 0.5, -hw, 0.1, 0, BRICK), P.box(0.55, 0.2, d - 0.5, hw, 0.1, 0, BRICK),
        // ilha redonda azul e branca com a taça canelada
        P.cyl(2.15, 2.15, 0.62, c.x, 0.31, c.z, 0x2f8fc8, 28),
        P.cyl(2.3, 2.3, 0.09, c.x, 0.66, c.z, WHITE, 28),
        P.cyl(0.42, 0.55, 0.5, c.x, 0.95, c.z, 0xd8cfb8, 12),
        P.cyl(1.2, 0.34, 1.55, c.x, 1.97, c.z, WHITE, 16),
        P.cyl(1.26, 1.2, 0.1, c.x, 2.78, c.z, 0xe9e5db, 16),
        // bloco da cascata, com floreira, na borda do lado do mar
        P.box(4.4, 1.15, 1.7, c.x + 4.6, 0.575, hd - 1.2, WHITE),
        P.box(4.0, 0.3, 1.3, c.x + 4.6, 1.26, hd - 1.2, 0x4c8a45),
        lit(P.box(2.6, 0.9, 0.05, c.x + 4.6, 0.55, hd - 2.08, 0xd6f0f4), 2, 0.1)
    ];
    // sapos de cimento pintado em volta da taça
    const G = 0x4b8838;
    for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2 + 0.5;
        const fx = c.x + Math.cos(a) * 1.55;
        const fz = c.z + Math.sin(a) * 1.55;
        parts.push(
            P.sphere(0.3, fx, 0.92, fz, G, 1.05, 0.72, 1.2, 10, 7),
            P.sphere(0.2, fx + Math.cos(a) * 0.26, 1.04, fz + Math.sin(a) * 0.26, G, 1.15, 0.7, 1.0, 10, 7),
            P.sphere(0.06, fx + Math.cos(a) * 0.36 - Math.sin(a) * 0.1, 1.16, fz + Math.sin(a) * 0.36 + Math.cos(a) * 0.1, 0xebe2a4),
            P.sphere(0.06, fx + Math.cos(a) * 0.36 + Math.sin(a) * 0.1, 1.16, fz + Math.sin(a) * 0.36 - Math.cos(a) * 0.1, 0xebe2a4)
        );
    }
    batch.add(dressed(parts, 0.55), f.m, { real: true });

    // bicos da borda: jatos baixos em arco para dentro do espelho (a fonte tem 128 bicos)
    for (let k = 0; k < 30; k++) {
        const along = k < 10 ? [-hw + 1.6 + k * 2.75, -hd + 0.5, 0, 1] : k < 20 ? [-hw + 1.6 + (k - 10) * 2.75, hd - 0.5, 0, -1]
            : k < 25 ? [-hw + 0.5, -hd + 1.8 + (k - 20) * 3.3, 1, 0] : [hw - 0.5, -hd + 1.8 + (k - 25) * 3.3, -1, 0];
        const [jx, jz, dx, dz] = along;
        site.streams.push(arcJet(f, [jx, 0.1, jz], [jx + dx * 2.4, 0.1, jz + dz * 2.4], 0.85, 0.02));
    }
    const p = f.point(c.x, c.z);
    site.fountains.push({ x: p.x, z: p.z, y: Y + 2.8, r: 0.9, h: 0.7, jets: 40 }, { x: f.x, z: f.z, y: Y + 0.12, rx: hw - 1.5, rz: hd - 1.5, h: 0.8, jets: 70 });
    site.blockers.push({ x0: f.x - hw - 0.3, x1: f.x + hw + 0.3, z0: f.z - hd - 0.3, z1: f.z + hd + 0.3 });
}

// =========================================================
// Aquário Municipal (Ponta da Praia): conjunto de 45,4 × 65,5 m na praça entre as pistas
// =========================================================
/** [s, n, largura, fundo, rot] do mapa. */
const AQUARIO = [5660.9, 0.5, 45.4, 65.5, -0.042];

/** Refaz uma placa do atlas como faixa curva sobre um tambor de raio R (voltada para +z). */
function bentSign(sign, R, seg = 14) {
    const { width, height } = sign.parameters;
    const src = sign.attributes.uv;
    let u0 = 1, u1 = 0, v0 = 1, v1 = 0;
    for (let i = 0; i < src.count; i++) {
        u0 = Math.min(u0, src.getX(i)); u1 = Math.max(u1, src.getX(i));
        v0 = Math.min(v0, src.getY(i)); v1 = Math.max(v1, src.getY(i));
    }
    const g = new THREE.PlaneGeometry(width, height, seg, 1);
    const p = g.attributes.position;
    const t = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
        const a = p.getX(i) / R;
        t.setXY(i, u0 + t.getX(i) * (u1 - u0), v0 + t.getY(i) * (v1 - v0));
        p.setXYZ(i, Math.sin(a) * R, p.getY(i), Math.cos(a) * R);
    }
    g.computeVertexNormals();
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3).fill(1), 3));
    sign.dispose();
    return g;
}

function aquario(site) {
    const { ground, batch } = site;
    const [s, n, w, d, rot] = AQUARIO;
    const f = frame(s - S0, n - N0, -rot);
    const hw = w / 2;
    const hd = d / 2;
    const BLUE = 0x86abe4;
    const GREEN = 0x4e9b50;
    // +z local é o lado do mar. Frente: ala azul (z 8…fundo sul) e tambor verde; fundos: bloco
    // norte; entre os dois, o pátio na linha do canteiro central da avenida.
    const wing = { x0: -8, x1: hw, z0: 8, z1: hd, h: 4.3 };
    const rear = { x0: -hw, x1: hw, z0: -hd, z1: -6, h: 4.3 };
    const walls = [];
    const roofs = [];
    for (const b of [wing, rear]) {
        const bw = b.x1 - b.x0;
        const bd = b.z1 - b.z0;
        walls.push(f.ground(boxGeo(bw, b.h + 0.3, bd, (b.x0 + b.x1) / 2, b.h / 2 - 0.15, (b.z0 + b.z1) / 2, 3)));
        roofs.push(f.ground(hipRoofGeo(bw, bd, 3.2, (b.x0 + b.x1) / 2, b.h, (b.z0 + b.z1) / 2, 0.7)));
    }
    ground.add(walls, S.wall, BLUE, true);
    ground.add(roofs, S.tile, 0xe9c9b4, true);
    // tambor verde de 8,2 m, no canto sudoeste
    const DR = 9.2;
    const drum = { x: -hw + DR + 0.1, z: hd - DR - 0.1 };
    const cyl = new THREE.CylinderGeometry(DR, DR, 8.5, 44).translate(drum.x, 3.95, drum.z);
    ground.add(f.ground(applyWorldUV(cyl, 3)), S.wall, GREEN, true);
    // pátio, portal de pedra da entrada e muros do pátio
    ground.add(f.ground(boxGeo(w, 0.1, 14, 0, 0.02, 1, 3)), S.path, 0xdcd8ce);
    ground.add(f.ground(boxGeo(6.6, 4.5, 1.5, -4.6, 2.25, hd + 0.2, 2)), S.ashlar, 0xb9b3a6, true);
    ground.add([
        f.ground(boxGeo(0.35, 2.6, 14, hw - 0.18, 1.3, 1, 3)),
        f.ground(boxGeo(0.35, 2.6, 20, -hw + 0.18, 1.3, 4, 3))
    ], S.wall, BLUE, true);

    const parts = [
        // beiral e embasamento de pedra das duas alas
        P.box(wing.x1 - wing.x0 + 0.1, 0.9, 0.12, (wing.x0 + wing.x1) / 2, 0.45, hd + 0.03, 0x8f8a7e),
        P.box(w + 0.1, 0.9, 0.12, 0, 0.45, -hd - 0.03, 0x8f8a7e),
        // porta em arco e marquise curva do portal
        P.box(2.6, 3.3, 0.12, -4.6, 1.65, hd + 0.98, 0x2a2420),
        P.geo(new THREE.CylinderGeometry(1.3, 1.3, 0.12, 14, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2).translate(-4.6, 3.3, hd + 0.98), 0x2a2420),
        steel(P.geo(new THREE.CylinderGeometry(2.4, 2.4, 3.6, 12, 1, true, 0, Math.PI / 2).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).translate(-4.6, 2.5, hd + 0.9), 0xb9bcc0)),
        // faixa de cobogó e remate do tambor
        P.geo(new THREE.CylinderGeometry(DR + 0.06, DR + 0.06, 0.42, 44, 1, true).translate(drum.x, 6.75, drum.z), 0xa6c9a2),
        P.geo(new THREE.CylinderGeometry(DR + 0.1, DR + 0.1, 0.2, 44).translate(drum.x, 8.3, drum.z), 0x3f8443),
        // plano vermelho e plano cinza junto ao tambor
        P.box(0.35, 7.2, 5.2, -hw + 0.18, 3.6, hd - 2.4, 0xb23a2e),
        P.box(3.6, 5.6, 0.3, -hw + 2.1, 2.8, hd + 0.35, 0xb9b9b4)
    ];
    // muro verde-claro com três óculos, à frente do tambor
    {
        const wall = new THREE.Shape();
        wall.moveTo(-4.75, 0); wall.lineTo(4.75, 0); wall.lineTo(4.75, 3.5); wall.lineTo(-4.75, 3.5); wall.closePath();
        for (const hx of [-2.9, 0, 2.9]) {
            const hole = new THREE.Path();
            hole.absarc(hx, 1.95, 1.0, 0, Math.PI * 2, true);
            wall.holes.push(hole);
        }
        parts.push(P.geo(new THREE.ExtrudeGeometry(wall, { depth: 0.32, bevelEnabled: false, curveSegments: 10 }).translate(-hw + 8.7, 0, hd + 0.75), 0x8cc48a));
    }
    // janelas pequenas, aos pares, na ala azul (frente e lado leste) e no bloco dos fundos
    const win = (x, y, z, ry) => parts.push(
        P.box(1.5, 1.0, 0.1, x, y, z, WHITE, ry), lit(P.box(1.3, 0.8, 0.12, x, y, z, 0x1d3b48, ry), 5, 0.08));
    for (let x = wing.x0 + 6.5; x < wing.x1 - 1; x += 3.4) win(x, 2.9, hd + 0.02, 0);
    for (let z = wing.z0 + 2; z < wing.z1 - 1; z += 3.4) win(hw + 0.02, 2.9, z, Math.PI / 2);
    for (let x = -hw + 2.5; x < hw - 1; x += 3.6) win(x, 2.9, -hd - 0.02, 0);
    batch.add(dressed(parts, 0.8), f.m, { real: true });

    // letreiro prateado na curva do tambor, voltado para a avenida da praia
    const sign = bentSign(batch.sign(384, 128, 8.4, 2.8, (g, sw, sh) => {
        g.fillStyle = '#3b8a42';
        g.fillRect(0, 0, sw, sh);
        g.fillStyle = '#e4e7e4';
        g.font = 'bold 34px Arial, sans-serif';
        g.fillText('AQUÁRIO DE', sw / 2, 30);
        g.font = 'bold 50px Arial, sans-serif';
        g.fillText('SANTOS', sw / 2, 74);
        g.strokeStyle = '#e4e7e4';
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(sw * 0.2, 102);
        g.quadraticCurveTo(sw * 0.55, 118, sw * 0.82, 96);
        g.stroke();
    }, { glow: 1.4, key: 'aquario:letreiro' }), DR + 0.09);
    batch.add(surf(sign, 0.5, 0, 1.4).rotateY(0.28).translate(drum.x, 4.6, drum.z), f.m, { real: true });

    // obstáculos: frente (ala + tambor) e fundos, com o pátio livre no meio
    const a = f.point(0, 20);
    const b = f.point(0, -19.4);
    site.blockers.push({ x0: a.x - hw - 0.5, x1: a.x + hw + 0.5, z0: a.z - 12.6, z1: a.z + 13.6 }, { x0: b.x - hw - 0.5, x1: b.x + hw + 0.5, z0: b.z - 13.8, z1: b.z + 13.8 });
}

// =========================================================
// Deck do Pescador (Ponta da Praia): píer em "T" sobre estacas
// =========================================================
/** Barra do "T" no mapa (REAL.piers): de s 6120,1 a 6179,0, eixo em n ≈ 52,5. */
const DECK_BAR = [6120.1 - S0, 6179 - S0];
function deck(site) {
    const { ground, batch } = site;
    const { x0, x1, z1 } = PLATFORMS[1];
    const [bx0, bx1] = DECK_BAR;
    const zw = (x) => warpZ(x, ZONES.wall);
    // A haste é a faixa de 13 m em que o visitante anda (config.js); a barra tem 10 m e a
    // borda do mar no fim dessa faixa, 1,8 m além do eixo que o mapa dá.
    const bz1 = Math.max(warpZ(x0, z1), warpZ(x1, z1)) + 0.1;
    const bz0 = bz1 - 10;
    const bcx = (bx0 + bx1) / 2;
    const bcz = (bz0 + bz1) / 2;
    const PLANK = 0xe6d6c0;
    ground.add(grid(cuts(x0, x1), rows(ZONES.wall, z1), Y, 2), S.planks, PLANK);
    ground.add(real(boxGeo(bx1 - bx0, 0.1, 10, bcx, Y - 0.07, bcz, 2)), S.planks, PLANK);
    // laje de concreto sob o tabuado
    ground.add([
        real(boxGeo(bx1 - bx0 + 0.3, 0.45, 10.3, bcx, Y - 0.35, bcz, 2.4)),
        boxGeo(x1 - x0 + 0.3, 0.45, z1 - ZONES.wall, (x0 + x1) / 2, Y - 0.35, (ZONES.wall + z1) / 2, 2.4)
    ], S.concrete, 0xcfcbc1);

    const piles = [];
    for (const x of [x0 + 1.7, x1 - 1.7]) for (let z = zw(x) + 3.2; z < bz0 - 1; z += 5) piles.push({ x, y: Y, z });
    for (let x = bx0 + 2.2; x < bx1 - 1; x += 4.96) for (const z of [bz0 + 1.8, bz1 - 1.8]) piles.push({ x, y: Y, z });
    batch.add(pile(), piles, { real: true });

    const parts = [];
    const e = 0.12;
    rail(parts, [x0 + e, zw(x0)], [x0 + e, bz0 + e]);
    rail(parts, [x1 - e, zw(x1)], [x1 - e, bz0 + e]);
    rail(parts, [bx0 + e, bz0 + e], [x0 + e, bz0 + e]);
    rail(parts, [x1 - e, bz0 + e], [bx1 - e, bz0 + e]);
    rail(parts, [bx0 + e, bz0 + e], [bx0 + e, bz1 - e]);
    rail(parts, [bx1 - e, bz0 + e], [bx1 - e, bz1 - e]);
    rail(parts, [bx0 + e, bz1 - e], [bx1 - e, bz1 - e]);
    batch.add(dressed(parts, 0.35), null, { real: true });

    // postes junto ao guarda-corpo do mar e na entrada da haste
    const lamps = [];
    for (let x = bx0 + 4.5; x < bx1 - 2; x += 10) lamps.push([x, bz1 - 0.7]);
    lamps.push([x0 + 0.75, zw(x0) + 6, Math.PI / 2], [x1 - 0.75, zw(x1) + 6, Math.PI / 2]);
    pierLamps(site, lamps);
    for (const [x, z] of lamps) site.solids.push({ x, z, r: 0.14 });
}

// =========================================================
// Museu de Pesca (Ponta da Praia): bloco eclético de 1908, lado cidade
// =========================================================
/** Bloco da frente no mapa: [s, n, largura, fundo, rot], prédio de 9 m em REAL.buildings. */
const MUSEU = [6163.4, -40.9, 61.3, 16, 0.004];
function museuPesca(site) {
    const { ground, batch } = site;
    // city.js só deixa livre o miolo do lote (30 m em volta do ponto do museu) e ainda ergue um
    // prédio genérico nesta pegada: o modelo o envolve, 45 cm maior em planta e na altura.
    const W = MUSEU[2] + 0.9;
    const D = MUSEU[3] + 0.9;
    const H = 10.4;
    const b = building([MUSEU[0], MUSEU[1], W, D, MUSEU[4]], D / 2, -D / 2, 1, 1);
    const F = D / 2;
    const YELLOW = 0xffdc96;
    const ex = W / 2 - 4;
    ground.add([
        b.ground(boxGeo(W, H, D, 0, H / 2, 0, 3)),
        // pavilhão central e pavilhões das pontas, salientes
        b.ground(boxGeo(10, 13, 6, 0, 6.5, F - 1.4, 3)),
        b.ground(boxGeo(8, H + 0.6, D + 1.6, -ex, (H + 0.6) / 2, 0, 3)), b.ground(boxGeo(8, H + 0.6, D + 1.6, ex, (H + 0.6) / 2, 0, 3))
    ], S.wall, YELLOW, true);
    ground.add([
        b.ground(hipRoofGeo(W - 16, D, 3.4, 0, H, 0, 0.7)), b.ground(hipRoofGeo(10, 6, 2.6, 0, 13, F - 1.4, 0.5)),
        b.ground(hipRoofGeo(8, D + 1.6, 3.2, -ex, H + 0.6, 0, 0.6)), b.ground(hipRoofGeo(8, D + 1.6, 3.2, ex, H + 0.6, 0, 0.6))
    ], S.tile, ROOF, true);

    const parts = [];
    const win = (fx, fy, z, w = 1.3, h = 2.7) => parts.push(
        lit(P.box(w, h, 0.12, fx, fy, z, WARM_GLASS), 7, 0.12),
        P.box(0.07, h, 0.05, fx, fy, z + 0.07, WHITE), P.box(w, 0.07, 0.05, fx, fy + h * 0.22, z + 0.07, WHITE),
        P.box(w + 0.5, 0.24, 0.3, fx, fy + h / 2 + 0.16, z + 0.05, WHITE), P.box(w + 0.5, 0.18, 0.3, fx, fy - h / 2 - 0.1, z + 0.05, WHITE)
    );
    for (const fy of [2.8, 7.4]) {
        // alas entre os pavilhões: um vão a cada 3,4 m
        for (let fx = 7.6; fx < ex - 4.6; fx += 3.4) for (const sx of [-1, 1]) win(sx * fx, fy, F + 0.02);
        for (const sx of [-1, 1]) for (const dx of [-1.9, 1.9]) win(sx * ex + dx, fy, F + 0.82);
        // laterais
        for (const sx of [-1, 1]) for (const fz of [-4.5, 0, 4.5]) {
            parts.push(lit(P.box(0.12, 2.7, 1.3, sx * (W / 2 + 0.02), fy, fz, WARM_GLASS), 7, 0.12),
                P.box(0.3, 0.24, 1.8, sx * (W / 2 + 0.05), fy + 1.51, fz, WHITE), P.box(0.3, 0.18, 1.8, sx * (W / 2 + 0.05), fy - 1.45, fz, WHITE));
        }
    }
    for (const fx of [-3.1, 3.1]) win(fx, 2.8, F + 1.62);
    for (const fx of [-3.1, 0, 3.1]) win(fx, 7.4, F + 1.62);
    win(0, 11.2, F + 1.62, 1.6, 1.5);
    parts.push(
        P.box(2.3, 3.9, 0.14, 0, 1.95, F + 1.64, 0x4a2f20), P.box(3.0, 0.3, 0.36, 0, 4.05, F + 1.68, WHITE),
        P.box(5.4, 0.5, 2.4, 0, 0.25, F + 2.6, 0xd6d0c2), P.box(4.6, 0.25, 2.0, 0, 0.12, F + 3.2, 0xd6d0c2),
        // cornijas, friso do andar, embasamento e cunhais
        P.box(W - 15.6, 0.5, D + 0.5, 0, H - 0.1, 0, WHITE), P.box(W - 16, 0.26, 0.26, 0, 5.2, F + 0.06, WHITE),
        P.box(10.5, 0.5, 6.5, 0, 12.9, F - 1.4, WHITE), P.box(10.3, 0.26, 0.26, 0, 5.2, F + 1.66, WHITE), P.box(10.3, 0.3, 0.26, 0, 9.6, F + 1.66, WHITE),
        P.box(W + 0.3, 0.6, D + 0.3, 0, 0.3, 0, 0xc9c2b2)
    );
    for (const sx of [-1, 1]) {
        parts.push(
            P.box(8.5, 0.5, D + 2.1, sx * ex, H + 0.5, 0, WHITE), P.box(8.3, 0.26, 0.26, sx * ex, 5.2, F + 0.86, WHITE),
            P.box(0.5, 13, 0.3, sx * 4.8, 6.5, F + 1.66, WHITE), P.box(0.5, H + 0.4, 0.3, sx * (ex - 3.8), (H + 0.4) / 2, F + 0.86, WHITE),
            P.box(0.5, H + 0.4, 0.3, sx * (ex + 3.8), (H + 0.4) / 2, F + 0.86, WHITE)
        );
    }
    batch.add(dressed(parts), b.m, { real: true });
    const c = b.yard.point(0, -D / 2);
    site.blockers.push({ x0: c.x - W / 2 - 0.5, x1: c.x + W / 2 + 0.5, z0: c.z - D / 2 - 1.3, z1: c.z + D / 2 + 2.2 });
}

// =========================================================
// Ponte Edgard Perdigão ("Ponte dos Práticos"): píer de concreto em "T"
// =========================================================
/** Pontos reais [x, z] de um píer do mapa (REAL.piers), pelo nome. */
const pierOutline = (name) => {
    const { pts } = REAL.piers.find((p) => p.name === name);
    return Array.from({ length: pts.length / 2 }, (_, i) => [pts[i * 2] - S0, pts[i * 2 + 1] - N0]);
};
function perdigao(site) {
    const { ground, batch } = site;
    // o contorno do mapa começa no passeio; a laje começa na mureta (a 10 cm, sob ela)
    const edge = (x) => warpZ(x, ZONES.wall) - 0.1;
    const pts = pierOutline('Ponte Edgard Perdigão').slice(0, -1).map(([x, z]) => [x, Math.max(z, edge(x))]);
    ground.add(slab(pts, Y, 0.6), S.concrete, 0xd2cec4, true);

    const parts = [];
    for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        // sem guarda-corpo no lado que encosta na mureta
        if (a[1] < edge(a[0]) + 0.5 && b[1] < edge(b[0]) + 0.5) continue;
        rail(parts, a, b, 0xe9e6de, 1.1);
    }
    batch.add(dressed(parts, 0.35), null, { real: true });

    // estacas: sob a barra (duas filas), o braço de acesso e a esplanada
    const piles = [];
    for (let x = 2775; x < 2832; x += 6.2) for (const z of [39.2, 41.2]) piles.push({ x, y: Y - 0.2, z });
    for (const x of [2800.6, 2804.2]) for (let z = 20; z < 36; z += 5) piles.push({ x, y: Y - 0.2, z });
    for (const x of [2796, 2808.6]) for (const z of [10.5, 15.5]) piles.push({ x, y: Y - 0.2, z });
    batch.add(pile(), piles, { real: true });
    pierLamps(site, [[2780, 40.3], [2792, 40.3], [2812, 40.3], [2824, 40.3], [2802.3, 27, Math.PI / 2], [2802.3, 13]]);
}

// =========================================================
// Terminal de balsas e barcas (Praça Almirante Gago Coutinho)
// =========================================================
function balsa(site) {
    const { ground, batch } = site;
    const edge = (x) => warpZ(x, ZONES.wall) - 0.1;
    const o = pierOutline('Terminal de Balsas');
    // Dois píeres do contorno do mapa que encostam na orla do modelo: o cais em "L" junto ao
    // ponto do terminal (pontos 0–7) e a ponte com flutuante em "T" (pontos 10–17).
    const quay = [[o[0][0], edge(o[0][0])], ...o.slice(1, 7), [3736.5, edge(3736.5)], [3725, edge(3725)]];
    const tee = [[o[10][0], edge(o[10][0])], ...o.slice(11, 17), [o[17][0], edge(o[17][0])]];
    ground.add([slab(quay, Y, 0.6), slab(tee, Y, 0.6)], S.concrete, 0xd2cec4, true);

    const parts = [];
    const closed = (pts) => {
        for (let i = 0; i < pts.length - 1; i++) rail(parts, pts[i], pts[i + 1], 0xe9e6de, 1.1);
    };
    closed(quay.slice(0, 8));
    closed(tee);
    // cabeços de amarração na cabeça do flutuante e na ponta do cais
    for (const [x, z] of [[3748, 56.6], [3758.8, 56.1], [3769.6, 55.6], [3707, 30.8], [3714, 31.2], [3721, 31.6]]) {
        parts.push(steel(P.cyl(0.16, 0.2, 0.42, x, Y + 0.21, z, 0x3c4046, 8)), steel(P.cyl(0.26, 0.26, 0.1, x, Y + 0.45, z, 0x3c4046, 8)));
    }
    batch.add(dressed(parts, 0.35), null, { real: true });

    const piles = [];
    for (const x of [3747, 3753.7, 3762.3, 3770.5]) for (const z of [45, 54.5]) piles.push({ x, y: Y - 0.2, z });
    for (const x of [3754.4, 3761.8]) for (const z of [26, 33, 39.5]) piles.push({ x, y: Y - 0.2, z });
    for (const x of [3706.5, 3719.5, 3732]) for (const z of [26.5, 30.5]) piles.push({ x, y: Y - 0.2, z });
    for (const x of [3719.5, 3732]) for (const z of [12.5, 19.5]) piles.push({ x, y: Y - 0.2, z });
    batch.add(pile(), piles, { real: true });
    pierLamps(site, [[3726.5, 20], [3712, 28.2], [3758.2, 32, Math.PI / 2], [3751, 50], [3766.5, 49.6]]);
}

// =========================================================
// Números dos canais: sete esculturas de fibra de 1,5 × 1,1 m no calçadão (2020)
// =========================================================
/**
 * Eixo dos traços de cada algarismo, em metros, numa caixa de 0,8 × 1,2 m: com o traço de
 * 0,3 m a peça fecha os 1,1 × 1,5 m do inventário. [suave, pontos]: suave = curva de
 * Catmull-Rom pelos pontos; senão, linha quebrada com quina viva.
 */
const DIGITS = {
    1: [[false, [[-0.22, 1.05], [0.1, 1.35], [0.1, 0.15]]]],
    2: [[true, [[-0.4, 1.02], [-0.28, 1.27], [0, 1.35], [0.28, 1.27], [0.4, 1.0], [0.26, 0.7], [-0.4, 0.15]]], [false, [[-0.4, 0.15], [0.4, 0.15]]]],
    3: [[true, [[-0.4, 1.2], [-0.1, 1.35], [0.25, 1.3], [0.4, 1.05], [0.25, 0.82], [-0.05, 0.76]]],
        [true, [[-0.05, 0.76], [0.25, 0.7], [0.4, 0.45], [0.25, 0.2], [-0.1, 0.15], [-0.4, 0.3]]]],
    4: [[false, [[0.2, 0.15], [0.2, 1.35]]], [false, [[0.2, 1.35], [-0.4, 0.5], [0.4, 0.5]]]],
    5: [[false, [[0.4, 1.35], [-0.3, 1.35], [-0.35, 0.8]]],
        [true, [[-0.35, 0.8], [0, 0.92], [0.3, 0.8], [0.4, 0.5], [0.3, 0.25], [0, 0.15], [-0.4, 0.3]]]],
    6: [[true, [[0.3, 1.3], [0, 1.35], [-0.3, 1.1], [-0.4, 0.6], [-0.3, 0.25], [0, 0.15], [0.3, 0.25], [0.4, 0.5], [0.3, 0.75], [0, 0.85], [-0.36, 0.62]]]],
    7: [[false, [[-0.4, 1.35], [0.4, 1.35], [-0.05, 0.15]]]]
};
/** Duas cores por canal (pé → topo). Cada escultura real foi pintada por um artista: ESTIMATIVA. */
const DIGIT_COLORS = [
    [0xe94f37, 0xf6c544], [0x1f8ac0, 0x6fd3c7], [0x7b3fa0, 0xe85d9a], [0x2a9d58, 0xcfe05a],
    [0xf28c28, 0xe83f6f], [0x1b5fa8, 0x9b6fd0], [0x0fa3a3, 0xf2d15c]
];

/** Algarismo em volume: cada traço vira uma fita de 0,3 m com pontas redondas, extrudada 0,28 m. */
function digitGeometry(n) {
    const W = 0.3;
    const DEPTH = 0.28;
    const parts = [];
    for (const [smooth, pts] of DIGITS[n]) {
        let line = pts.map(([x, y]) => new THREE.Vector2(x, y));
        if (smooth) line = new THREE.SplineCurve(line).getPoints(26);
        const left = [];
        const right = [];
        for (let i = 0; i < line.length; i++) {
            const t0 = i > 0 ? line[i].clone().sub(line[i - 1]).normalize() : null;
            const t1 = i < line.length - 1 ? line[i + 1].clone().sub(line[i]).normalize() : null;
            const t = t0 && t1 ? t0.clone().add(t1).normalize() : t0 || t1;
            // na quina a fita alarga 1/cos(meio ângulo), limitado a 1,8× (quina chanfrada)
            const k = t0 && t1 ? Math.min(1.8, 1 / Math.max(0.2, t.dot(t1))) : 1;
            const nx = -t.y * W / 2 * k;
            const ny = t.x * W / 2 * k;
            left.push(new THREE.Vector2(line[i].x + nx, line[i].y + ny));
            right.push(new THREE.Vector2(line[i].x - nx, line[i].y - ny));
        }
        parts.push(new THREE.ExtrudeGeometry(new THREE.Shape([...left, ...right.reverse()]), { depth: DEPTH, bevelEnabled: false }));
        for (const p of [line[0], line[line.length - 1]]) {
            const cap = new THREE.Shape();
            cap.absarc(p.x, p.y, W / 2, 0, Math.PI * 2);
            parts.push(new THREE.ExtrudeGeometry(cap, { depth: DEPTH, bevelEnabled: false, curveSegments: 5 }));
        }
    }
    const [c0, c1] = DIGIT_COLORS[n - 1].map((c) => new THREE.Color(c));
    const g = P.geo(P.merge(parts.map((q) => q.deleteAttribute('uv'))).translate(0, 0, -DEPTH / 2), 0xffffff);
    const col = g.attributes.color;
    const c = new THREE.Color();
    for (let i = 0; i < col.count; i++) {
        c.copy(c0).lerp(c1, Math.min(1, Math.max(0, g.attributes.position.getY(i) / 1.5)));
        col.setXYZ(i, c.r, c.g, c.b);
    }
    return g;
}

function canalNumbers(site) {
    let any = false;
    for (const c of CANALS) {
        // margem oeste do canal, na borda do calçadão junto à ciclovia, de frente para a avenida
        const x = c.x - c.width / 2 - 2.2;
        if (x < X_WEST || x >= X_EAST) continue;
        const zc = ZONES.walk[1] - 0.7;
        site.batch.add([
            surf(digitGeometry(c.id).translate(0, 0.12, 0), 0.38, 0, 0, 0.6),
            stone(P.box(1.5, 0.12, 0.62, 0, 0.06, 0, 0x8d8a84), 0.6)
        ], [{ x, y: Y, z: zc, ry: Math.PI }]);
        site.solids.push({ x, z: warpZ(x, zc), r: 0.65 });
        any = true;
    }
    return any;
}

/**
 * Enrocamento da Ponta da Praia: o mapa traz duas faixas de pedra ao pé da mureta, de
 * x = 1922 a 2358 e de 2400 a 2587 (REAL.islands, "bare_rock"). Aqui as pedras acompanham a
 * mureta do modelo, trecho a trecho, na parte que cai no setor.
 */
const ROCK_SPANS = [[1922, 2358], [2400, 2587]];
function pontaRiprap(site) {
    let any = false;
    for (const [a, b] of ROCK_SPANS) {
        const xa = Math.max(a, X_WEST);
        const xb = Math.min(b, X_EAST);
        if (xb - xa < 2) continue;
        const rnd = seeded(0x9e7a + Math.round(xa));
        const xs = cuts(xa, xb);
        for (let i = 0; i < xs.length - 1; i++) {
            if (hasSand((xs[i] + xs[i + 1]) / 2)) continue;
            riprapLine(site, rnd, [xs[i], warpZ(xs[i], ZONES.wall)], [xs[i + 1], warpZ(xs[i + 1], ZONES.wall)], 0, 1, 3);
            any = true;
        }
    }
    return any;
}

// =========================================================
// Montagem por setor
// =========================================================
/** Marcos e a abscissa que decide o setor de cada um. */
const MARKS = [
    [(PLATFORMS[0].x0 + PLATFORMS[0].x1) / 2, emissario],
    [PLACES.surfista.x, surfista],
    [PLACES.bandeiras.x, bandeiras],
    [PLACES.concha.x, concha],
    [PLACES.pinacoteca.x, pinacoteca],
    [PLACES.basilica.x, basilica],
    [PLACES.fonteSapo.x, fonteSapo],
    [PLACES.aquario.x, aquario],
    [PLACES.deck.x, deck],
    [MUSEU[0] - S0, museuPesca],
    [PLACES.perdigao.x, perdigao],
    [PLACES.balsa.x, balsa]
];

const waterTint = new THREE.Color();

export function landmarkSector({ quality, terrain, batch }) {
    const here = MARKS.filter(([x]) => x >= X_WEST && x < X_EAST);
    const root = new THREE.Group();
    root.name = 'landmarks';
    const site = { quality, batch, ground: terrain.ground, root, blockers: [], solids: [], fountains: [], streams: [], rocks: [] };
    for (const [, build] of here) build(site);
    // o que não é marco pontual: enrocamento da Ponta da Praia e número de cada canal
    const rocks = pontaRiprap(site);
    const numbers = canalNumbers(site);
    if (!here.length && !rocks && !numbers) return null;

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

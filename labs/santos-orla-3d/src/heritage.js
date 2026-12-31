/**
 * Os dois prédios históricos do lado da cidade: Basílica de Santo Antônio do Embaré e
 * Pinacoteca Benedicto Calixto.
 *
 * MEDIDA
 *   - Pegada e giro dos dois: mapa (orla-real.js).
 *   - Basílica, fachada: proporções tiradas de foto frontal corrigida. Os 885 px da base
 *     valem os 18,8 m da pegada, ou 21,2 mm por px; X() e Y() abaixo convertem da foto. A
 *     cruz fica a 37,1 m.
 *   - Pinacoteca: composição pelas fotos (ala oeste avançada, varanda com terraço, rotunda na
 *     quina sudeste, duas escadas, anexo do arco). Sem planta publicada: as medidas internas à
 *     pegada saem da proporção das fotos.
 *
 * ESTIMATIVA
 *   - Profundidade dos relevos da Basílica, laterais e fundos (só a frente tem foto frontal).
 *   - Fundos da Pinacoteca, desenho exato dos vitrais e o traçado do jardim.
 */
import * as THREE from 'three';
import { applyWorldUV } from '../../shared/gfx/core.js';
import { ZONES, warpZ, unwarpZ } from './config.js';
import { surf, steel, lit } from './batch.js';
import { S } from './ground.js';
import { P } from './props.js';
import { Y as GROUND, DARK, stone, dressed, boxGeo, discGeo, building, place } from './masonry.js';

/** Peça não indexada, com UV de mundo e cor por vértice, para o lote do chão. */
function painted(geo, color, stain = null) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (!g.attributes.normal) g.computeVertexNormals();
    applyWorldUV(g, 3.2);
    const c = new THREE.Color(color);
    const p = g.attributes.position;
    const col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
        const k = stain ? stain(p.getX(i), p.getY(i), p.getZ(i)) : 1;
        col[i * 3] = c.r * k;
        col[i * 3 + 1] = c.g * k;
        col[i * 3 + 2] = c.b * k;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
}

/** Contorno de ogiva: vão `w`, pé-direito `side` e flecha `rise`, da base esquerda à direita. */
function ogive(w, side, rise, n = 7) {
    const r = w / 2;
    const pts = [[-r, 0]];
    for (let k = 0; k <= n; k++) {
        const t = k / n;
        const u = 1 - t;
        pts.push([-r * (u ** 3 + 3 * u * u * t + 1.5 * u * t * t), side + rise * (1.74 * u * u * t + 2.76 * u * t * t + t ** 3)]);
    }
    for (let k = pts.length - 2; k >= 0; k--) pts.push([-pts[k][0], pts[k][1]]);
    return pts;
}
const shapeOf = (pts) => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
const extrude = (shape, depth) => new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 16 });
/** Ogiva cheia. */
const lancet = (w, side, rise, depth) => extrude(shapeOf(ogive(w, side, rise)), depth);
/** Arquivolta: moldura de espessura `t` por fora do vão. */
const archivolt = (w, side, rise, t, depth) => extrude(shapeOf([...ogive(w + 2 * t, side, rise + t * 1.25), ...ogive(w, side, rise).reverse()]), depth);

// =========================================================
// Basílica de Santo Antônio do Embaré
// =========================================================
/** [s, n, largura, fundo, rot] do mapa. */
const BASILICA = [3848.7, -86.4, 18.8, 72.5, 0.08];
const MM = 18.8 / 885;
const X = (px) => (px - 484) * MM;
const Y = (py) => (1840 - py) * MM;

export function* basilica(site) {
    const { ground, batch, quality } = site;
    const rich = quality.id !== 'low';
    const b = building(BASILICA, 0, -BASILICA[3], 1, 1, 0);
    const LILAC = 0xd3c7c4;
    const GREY = 0xbcb6b5;
    const PALE = 0xe4dcd7;
    const DUSK = 0x6b6668;
    const OCHRE = 0xc4a873;
    const SPIRE = 0x6e5c53;
    const RELIEF = 0xd3cfc0;
    const stoneParts = [];
    const glassParts = [];
    // Mancha de chuva: escorridos em x e fuligem logo abaixo das três cornijas.
    const stain = (x, y) => {
        const streak = Math.sin(x * 7.3) * 0.5 + Math.sin(x * 17.9 + 1.3) * 0.3 + Math.sin(x * 3.1 + y * 0.6) * 0.4;
        const under = Math.max(...[Y(1345), Y(965), Y(655)].map((c) => (y < c ? Math.exp(-(c - y) * 0.55) : 0)));
        return 0.98 + streak * 0.055 - under * (0.26 + streak * 0.14);
    };
    const add = (geo, color, dirty = true) => {
        const g = painted(geo, color, dirty ? stain : null);
        stoneParts.push(g);
        return g;
    };
    const box = (x, y, z, w, h, d, color = GREY, rz = 0, ry = 0) => {
        const g = new THREE.BoxGeometry(w, h, d);
        if (rz) g.rotateZ(rz);
        if (ry) g.rotateY(ry);
        return add(g.translate(x, y, z), color);
    };
    /** Caixa pelos cantos da foto (px): x0–x1, y0 (topo)–y1 (pé), do plano z0 ao z1 em metros. */
    const block = (x0, x1, y0, y1, z0, z1, color = GREY) => {
        const w = (x1 - x0) * MM;
        const h = (y1 - y0) * MM;
        const g = new THREE.BoxGeometry(w, h, z1 - z0, Math.max(1, Math.round(w / 0.7)), Math.max(1, Math.round(h / 0.9)), 1);
        return add(g.translate((X(x0) + X(x1)) / 2, (Y(y0) + Y(y1)) / 2, (z0 + z1) / 2), color);
    };
    /** Ogiva pelos px: centro, largura, pé, arranque e ponta. */
    const arch = (cx, w, foot, spring, top) => [w * MM, (foot - spring) * MM, (spring - top) * MM, X(cx), Y(foot)];
    const pointed = (cx, w, foot, spring, top, z, depth, color) => {
        const [aw, side, rise, x, y] = arch(cx, w, foot, spring, top);
        return add(lancet(aw, side, rise, depth).translate(x, y, z), color);
    };
    const trim = (cx, w, foot, spring, top, t, z, depth, color = OCHRE) => {
        const [aw, side, rise, x, y] = arch(cx, w, foot, spring, top);
        return add(archivolt(aw, side, rise, t * MM, depth).translate(x, y, z), color);
    };
    const pane = (cx, w, foot, spring, top, z, color = 0x3c4654, glow = 7) => {
        const [aw, side, rise, x, y] = arch(cx, w, foot, spring, top);
        glassParts.push(lit(P.geo(lancet(aw, side, rise, 0.06).translate(x, y, z), color), glow, 0.16));
    };
    const shaft = (px, foot, top, z, r = 0.09, color = OCHRE, seg = 6) => {
        const h = (foot - top) * MM;
        add(new THREE.CylinderGeometry(r, r, h, seg).translate(X(px), Y(foot) + h / 2, z), color);
        add(new THREE.BoxGeometry(r * 3, 0.14, r * 3).translate(X(px), Y(top), z), color);
        add(new THREE.BoxGeometry(r * 3, 0.16, r * 3).translate(X(px), Y(foot) + 0.08, z), color);
    };
    const ring = (x, y, z, r, t, color = OCHRE, seg = 32) => add(new THREE.TorusGeometry(r, t, 5, seg).translate(x, y, z), color, false);
    const disc = (x, y, z, r, color, glow = 6, seg = 24) => {
        const g = new THREE.CylinderGeometry(r, r, 0.06, seg).rotateX(Math.PI / 2).translate(x, y, z);
        glassParts.push(lit(P.geo(g, color), glow, 0.16));
    };
    /** Cruz de florão no topo de flecha ou pináculo. */
    const finial = (x, y, z, s) => {
        add(new THREE.OctahedronGeometry(0.24 * s).translate(x, y, z), DUSK);
        box(x, y + 0.5 * s, z, 0.12 * s, 0.9 * s, 0.12 * s, DUSK);
        box(x, y + 0.62 * s, z, 0.62 * s, 0.14 * s, 0.12 * s, DUSK);
    };
    /** Venezianas de sino: caixa escura com réguas. */
    const louver = (cx, w, y0, y1, z, color = 0x7d6a45) => {
        block(cx - w / 2, cx + w / 2, y0, y1, z - 0.05, z, 0x1d1b1d);
        const n = Math.round((y1 - y0) / 9);
        for (let k = 0; k <= n; k++) box(X(cx), Y(y1 - (y1 - y0) * k / n), z + 0.04, w * MM, 0.05, 0.09, color);
    };
    const quatrefoil = (cx, cy, r, z, color = OCHRE) => {
        for (let k = 0; k < 4; k++) {
            const a = k * Math.PI / 2;
            ring(X(cx) + Math.cos(a) * r * MM * 0.5, Y(cy) + Math.sin(a) * r * MM * 0.5, z, r * MM * 0.42, 0.035, color, 10);
        }
    };

    // ----- massa: corpo da nave atrás do coroamento, naves laterais e paredes da fachada -----
    const LEN = BASILICA[3];
    const wallAt = (w, h, z0, z1, x, color) => add(new THREE.BoxGeometry(w, h, z0 - z1, 1, 6, 14).translate(x, h / 2, (z0 + z1) / 2), color);
    wallAt(10.4, 16.4, -5, -LEN + 6, 0, LILAC);
    wallAt(18.2, 9.6, -5, -LEN + 3, 0, LILAC);
    add(new THREE.CylinderGeometry(5.2, 5.2, 14.5, 10, 1, false, Math.PI / 2, Math.PI).translate(0, 7.25, -LEN + 6), LILAC);
    {
        const roof = new THREE.Shape();
        roof.moveTo(-5.6, 0); roof.lineTo(0, 3.9); roof.lineTo(5.6, 0); roof.closePath();
        add(extrude(roof, LEN - 11).translate(0, 16.4, -LEN + 6), 0x6d5a50);
        for (const s of [-1, 1]) box(s * 7.3, 10.35, -LEN / 2 - 1, 4.5, 0.22, LEN - 8, 0x6d5a50, -s * 0.3);
    }
    yield;
    // laterais: contraforte, janela ogival da nave lateral e do clerestório a cada 5,6 m
    for (let z = -9; z > -LEN + 7; z -= 5.6) for (const s of [-1, 1]) {
        box(s * 9.3, 4.9, z, 0.7, 9.8, 0.9, GREY);
        box(s * 5.4, 13.2, z, 0.5, 6.4, 0.7, GREY);
        for (const [x, y, h] of [[9.1, 2.6, 3.4], [5.2, 11.2, 2.6]]) {
            const side = (g) => g.rotateY(s * Math.PI / 2).translate(s * x, y, z - 2.8);
            add(side(archivolt(1.3, h, 1.1, 0.18, 0.14)), OCHRE);
            glassParts.push(lit(P.geo(side(lancet(1.3, h, 1.1, 0.05)), 0x3c4654), 7, 0.16));
        }
    }

    yield;
    // ===== corpo inferior (cornija em y = 1345 px) =====
    // pano central com o vão do portal vazado
    {
        const wall = new THREE.Shape([[340, 1840], [632, 1840], [632, 1345], [340, 1345]].map(([a, c]) => new THREE.Vector2(X(a), Y(c))));
        const [w, side, rise, cx] = arch(487, 262, 1840, 1588, 1432);
        wall.holes.push(new THREE.Path(ogive(w, side, rise).map(([a, c]) => new THREE.Vector2(a + cx, c))));
        add(extrude(wall, 2.2).translate(0, 0, -2.2), LILAC);
    }
    for (const [a, c] of [[60, 340], [632, 912]]) block(a, c, 1345, 1840, -5, 0, LILAC);
    block(45, 60, 1400, 1840, -5, -0.5, LILAC);
    block(912, 930, 1400, 1840, -5, -0.5, LILAC);
    block(45, 930, 1345, 1372, -5, -0.15, GREY);
    yield;
    // embasamento claro
    for (const [a, c] of [[143, 275], [345, 428], [545, 630], [697, 828]]) block(a, c, 1768, 1840, 0, 0.22, PALE);
    // contrafortes com nicho cego, capitel e painel de quadrifólio
    const BUTTRESS = [107, 307, 663, 861];
    for (const cx of BUTTRESS) {
        block(cx - 36, cx + 36, 1772, 1840, 0, 0.95, PALE);
        block(cx - 40, cx + 40, 1762, 1774, 0, 1.02, GREY);
        block(cx - 32, cx + 32, 1452, 1764, 0, 0.8, GREY);
        block(cx - 35, cx + 35, 1436, 1452, 0, 0.98, DUSK);
        block(cx - 30, cx + 30, 1364, 1436, 0, 0.7, PALE);
        trim(cx, 34, 1745, 1505, 1464, 5, 0.8, 0.1, PALE);
        pointed(cx, 34, 1745, 1505, 1464, 0.8, 0.03, LILAC);
        quatrefoil(cx, 1401, 21, 0.72);
        box(X(cx), Y(1401), 0.72, 0.9, 0.05, 0.04, OCHRE);
        block(cx - 44, cx + 44, 1318, 1352, -0.2, 1.1, GREY);
        block(cx - 40, cx + 40, 1352, 1364, 0, 0.95, LILAC);
    }
    // cornija principal com a água escura por cima
    block(48, 922, 1322, 1348, -0.4, 0.75, GREY);
    add(new THREE.CylinderGeometry(0.02, 1.0, 874 * MM, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.75).rotateZ(Math.PI / 2).translate(0, Y(1322), 0), 0x6a6055);
    // friso de arquinhos: cheios, vidro e veneziana
    const arcade = (list, foot, spring, top, w, z) => {
        for (const [cx, kind] of list) {
            trim(cx, w, foot, spring, top, 4, z, 0.14);
            if (kind === 'v') pane(cx, w, foot, spring, top, z + 0.02, 0x2b3442, 5);
            else if (kind === 'l') louver(cx, w * 0.86, spring - 4, foot, z + 0.03);
            else pointed(cx, w, foot, spring, top, z, 0.02, PALE);
        }
    };
    arcade([[161, 0], [196, 'v'], [231, 'v'], [265, 0], [705, 0], [739, 'v'], [774, 'v'], [808, 0]], 1428, 1392, 1370, 25, 0.02);
    arcade([[355, 'l'], [391, 0], [427, 'l'], [463, 0], [506, 0], [543, 'l'], [579, 0], [615, 'l']], 1428, 1392, 1370, 26, 0.02);
    for (const [a, c] of [[143, 275], [345, 630], [697, 828]]) block(a, c, 1430, 1440, 0, 0.2, OCHRE);

    yield;
    // portal central: cinco ordens recuadas, tímpano, estátuas e porta de madeira
    const ORDERS = [[262, 1432, 0], [236, 1450, -0.3], [206, 1470, -0.62], [176, 1488, -0.95], [146, 1500, -1.28]];
    ORDERS.forEach(([w, top, z], k) => {
        trim(487, w - 18, 1768, 1588, top + 14, 9, z - 0.16, 0.32, k % 2 ? LILAC : OCHRE);
        for (const s of [-1, 1]) {
            shaft(487 + s * (w / 2 - 6), 1755, 1588, z + 0.05, 0.1, k % 2 ? PALE : OCHRE);
            block(487 + s * (w / 2 - 6) - 9, 487 + s * (w / 2 - 6) + 9, 1755, 1840, z - 0.32, z + 0.18, PALE);
        }
    });
    trim(487, 262, 1588, 1587, 1432, 12, 0, 0.42, GREY);
    for (let k = 0; k < 9; k++) {
        // cogulhos na linha de fora da arquivolta
        const t = (k + 0.5) / 9 * Math.PI;
        box(X(487) - Math.cos(t) * 146 * MM, Y(1588) + Math.sin(t) ** 0.9 * 160 * MM, 0.3, 0.2, 0.2, 0.22, DUSK, t);
    }
    block(478, 496, 1378, 1430, 0, 0.3, OCHRE);
    ring(X(487), Y(1395), 0.3, 0.26, 0.07, OCHRE, 12);
    finial(X(487), Y(1382), 0.25, 0.8);
    block(345, 630, 1500, 1840, -2.35, -2.2, DUSK);
    block(430, 544, 1595, 1648, -1.9, -1.3, RELIEF);
    pointed(487, 114, 1595, 1580, 1508, -1.6, 0.3, RELIEF);
    if (rich) {
        // relevo do tímpano: grupo de figuras, a maior no centro
        for (let k = -4; k <= 4; k++) {
            const h = 0.95 - Math.abs(k) * 0.13;
            add(new THREE.SphereGeometry(0.15, 7, 5).scale(0.95, h / 0.24, 0.8).translate(X(487) + k * 0.23, Y(1592) + h * 0.55, -1.24), 0xdedacd, false);
            add(new THREE.SphereGeometry(0.085, 6, 5).translate(X(487) + k * 0.23, Y(1592) + h * 1.2, -1.18), 0xdedacd, false);
        }
        for (let k = -2; k < 2; k++) ring(X(487) + (k + 0.5) * 0.58, Y(1622), -1.28, 0.2, 0.05, RELIEF, 12);
    }
    pointed(487, 108, 1826, 1690, 1650, -1.7, 0.12, 0x5a2f1f);
    trim(487, 108, 1826, 1690, 1650, 4, -1.7, 0.2, 0x3a2016);
    box(X(487), Y(1745), -1.56, 0.06, 3.0, 0.05, 0x2c1810);
    for (const s of [-1, 1]) for (const y of [1700, 1745, 1790]) {
        box(X(487) + s * 0.56, Y(y), -1.56, 0.72, 0.62, 0.05, 0x6d3b27);
        ring(X(487) + s * 0.56, Y(y), -1.53, 0.19, 0.03, 0x3a2016, 10);
    }
    for (const cx of [387, 588]) {
        // santo sob dossel, em coluna curta
        shaft(cx, 1755, 1716, 0.02, 0.12);
        add(new THREE.CylinderGeometry(0.15, 0.24, 1.2, 8).translate(X(cx), Y(1712) + 0.6, 0.1), RELIEF, false);
        add(new THREE.SphereGeometry(0.2, 8, 6).scale(1, 0.8, 0.8).translate(X(cx), Y(1712) + 1.18, 0.1), RELIEF, false);
        add(new THREE.SphereGeometry(0.125, 8, 6).translate(X(cx), Y(1712) + 1.46, 0.12), RELIEF, false);
        box(X(cx), Y(1616), 0.1, 0.42, 0.24, 0.42, OCHRE);
        add(new THREE.ConeGeometry(0.26, 0.9, 6).translate(X(cx), Y(1616) + 0.55, 0.1), OCHRE);
    }
    yield;
    // vãos laterais: arco ocre, rosácea pequena e janela geminada
    for (const cx of [209, 762]) {
        trim(cx, 112, 1596, 1590, 1494, 10, 0, 0.32, GREY);
        trim(cx, 98, 1596, 1590, 1506, 6, 0, 0.24);
        pointed(cx, 98, 1596, 1590, 1506, 0, 0.04, PALE);
        for (const s of [-1, 1]) {
            shaft(cx + s * 56, 1760, 1592, 0.2, 0.1);
            shaft(cx + s * 47, 1760, 1592, 0.12, 0.07);
        }
        box(X(cx), Y(1478), 0.2, 0.2, 0.5, 0.2, OCHRE);
        ring(X(cx), Y(1556), 0.1, 0.66, 0.09, GREY, 24);
        disc(X(cx), Y(1556), 0.06, 0.56, 0x26262c, 5);
        for (let k = 0; k < 6; k++) {
            const a = k * Math.PI / 3;
            ring(X(cx) + Math.sin(a) * 0.33, Y(1556) + Math.cos(a) * 0.33, 0.12, 0.15, 0.03, OCHRE, 10);
        }
        ring(X(cx), Y(1556), 0.12, 0.13, 0.03, OCHRE, 10);
        for (const s of [-1, 1]) {
            const wx = cx + s * 22;
            trim(wx, 29, 1762, 1692, 1658, 6, 0.02, 0.18);
            pane(wx, 29, 1762, 1692, 1658, 0.04, 0x232733, 7);
            for (let k = -1; k <= 1; k++) box(X(wx) + k * 0.15, Y(1728), 0.12, 0.03, 1.5, 0.04, OCHRE);
            for (const y of [1750, 1728, 1706]) box(X(wx), Y(y), 0.12, 0.6, 0.03, 0.04, OCHRE);
        }
        block(cx - 48, cx + 48, 1762, 1770, 0, 0.3, OCHRE);
    }

    yield;
    // ===== corpo superior (y = 1312 a 965 px) =====
    block(80, 888, 965, 1345, -5, -0.3, GREY);
    const BUTTRESS2 = [108, 305, 662, 854];
    for (const cx of BUTTRESS2) {
        block(cx - 30, cx + 30, 968, 1312, -0.4, 0.42, GREY);
        block(cx - 34, cx + 34, 1288, 1312, -0.4, 0.5, PALE);
        trim(cx, 30, 1285, 1020, 984, 4, 0.42, 0.08, PALE);
        block(cx - 38, cx + 38, 950, 970, -0.4, 0.68, DUSK);
    }
    block(66, 902, 954, 968, -5.2, 0.3, DUSK);
    for (const [a, c] of [[143, 270], [340, 630], [697, 824]]) for (let px = a + 9; px < c; px += 18) {
        add(new THREE.CylinderGeometry(0.03, 0.12, 0.4, 5).rotateX(Math.PI).translate(X(px), Y(985), -0.16), PALE);
    }
    yield;
    // janelões laterais: quadrifólio de vidro claro sobre três lancetas de treliça ocre
    for (const cx of [208, 757]) {
        trim(cx, 136, 1312, 1135, 1008, 9, -0.3, 0.5, GREY);
        pointed(cx, 136, 1312, 1135, 1008, -0.3, 0.1, 0x9b8a6a);
        trim(cx, 124, 1312, 1135, 1020, 6, -0.3, 0.34);
        box(X(cx), Y(1000), 0, 0.22, 0.5, 0.22, OCHRE);
        for (let k = 0; k < 5; k++) {
            const a = k * Math.PI * 0.4;
            const px = X(cx) + Math.sin(a) * 0.52;
            const py = Y(1088) + Math.cos(a) * 0.52;
            const petal = new THREE.CylinderGeometry(0.27, 0.27, 0.06, 12).rotateX(Math.PI / 2).scale(0.92, 1.35, 1).rotateZ(-a).translate(px, py, -0.1);
            glassParts.push(lit(P.geo(petal, 0xaab9c4), 5, 0.2));
            add(new THREE.TorusGeometry(0.29, 0.045, 4, 14).scale(0.92, 1.35, 1).rotateZ(-a).translate(px, py, -0.06), OCHRE, false);
        }
        ring(X(cx), Y(1088), -0.04, 0.14, 0.05, OCHRE, 10);
        for (const [dx, dark] of [[-47, false], [1, true], [48, false]]) {
            const wx = cx + dx;
            trim(wx, 34, 1312, 1158, 1126, 5, -0.24, 0.24);
            pointed(wx, 34, 1312, 1158, 1126, -0.2, 0.03, dark ? 0x353034 : 0xe2ded6);
            if (!rich) continue;
            // treliça de escamas: diagonais nas duas direções, cortadas na largura do vão
            const w = 34 * MM;
            for (let y = Y(1306); y < Y(1150); y += 0.27) for (const s of [-1, 1]) box(X(wx), y + w * 0.3, -0.13, w * 1.16, 0.05, 0.05, OCHRE, s * 0.56);
        }
        for (const dx of [-70, -24, 25, 70]) shaft(cx + dx, 1312, 1150, -0.02, 0.07);
    }
    yield;
    // vão central: arco apontado raso, rosácea e arcaria cega na base
    trim(483, 246, 1312, 1190, 990, 9, -0.3, 0.42, GREY);
    pointed(483, 246, 1312, 1190, 990, -0.3, 0.06, 0xa7a09f);
    for (const [px, top] of [[378, 1232], [413, 1264], [448, 1284], [484, 1290], [520, 1284], [555, 1264], [592, 1232]]) {
        trim(px, 26, 1312, top + 20, top, 4, -0.24, 0.12, PALE);
    }
    {
        const cx = X(483);
        const cy = Y(1167);
        const R = 111 * MM;
        const z = -0.05;
        add(new THREE.CylinderGeometry(R + 0.12, R + 0.12, 0.24, 40).rotateX(Math.PI / 2).translate(cx, cy, -0.2), GREY, false);
        disc(cx, cy, z, R - 0.05, 0x8b99a4, 5, 40);
        ring(cx, cy, z + 0.06, R, 0.13, OCHRE, 48);
        ring(cx, cy, z + 0.08, R - 0.2, 0.05, OCHRE, 48);
        // doze lóbulos com óculo, oito raios em coluneta e miolo
        for (let k = 0; k < 12; k++) {
            const a = k * Math.PI / 6;
            const px = cx + Math.sin(a) * (R - 0.44);
            const py = cy + Math.cos(a) * (R - 0.44);
            ring(px, py, z + 0.08, 0.2, 0.055, OCHRE, 14);
            disc(px, py, z + 0.04, 0.17, 0xb8c6cd, 5, 12);
            const lobe = new THREE.TorusGeometry(0.44, 0.05, 4, 12, Math.PI).rotateZ(Math.PI - a - Math.PI / 12);
            add(lobe.translate(cx + Math.sin(a + Math.PI / 12) * (R - 0.62), cy + Math.cos(a + Math.PI / 12) * (R - 0.62), z + 0.07), OCHRE, false);
        }
        for (let k = 0; k < 8; k++) {
            const a = k * Math.PI / 4;
            const spoke = new THREE.CylinderGeometry(0.055, 0.075, R - 1.15, 6).translate(0, (R - 1.15) / 2 + 0.42, 0);
            add(spoke.rotateZ(-a).translate(cx, cy, z + 0.1), OCHRE, false);
            add(new THREE.BoxGeometry(0.24, 0.13, 0.2).translate(0, R - 0.78, 0).rotateZ(-a).translate(cx, cy, z + 0.1), OCHRE, false);
        }
        for (const r of [1.05, 1.5]) ring(cx, cy, z + 0.02, r, 0.018, 0x5e666c, 40);
        ring(cx, cy, z + 0.1, 0.4, 0.1, OCHRE, 20);
        ring(cx, cy, z + 0.1, 0.26, 0.03, OCHRE, 16);
        disc(cx, cy, z + 0.06, 0.34, 0x9aa7ae, 5, 16);
        // relevo dourado sobre a rosácea
        for (let k = -5; k <= 5; k++) {
            const a = k * 0.1;
            box(cx + Math.sin(a) * (R + 0.34), cy + Math.cos(a) * (R + 0.34), -0.14, 0.26, 0.24 - Math.abs(k) * 0.015, 0.16, OCHRE, -a);
        }
    }

    yield;
    // ===== galeria (y = 955 a 870 px), balaustrada e gabletes =====
    block(86, 880, 866, 955, -5, -0.42, GREY);
    const gallery = (list, w) => {
        for (const [cx, open] of list) {
            trim(cx, w, 955, 900, 878, 4, -0.42, 0.2);
            if (open) louver(cx, w, 908, 955, -0.36);
            shaft(cx - w / 2 - 4, 955, 902, -0.2, 0.06);
        }
    };
    gallery([[157, 0], [194, 1], [231, 1], [262, 0], [711, 0], [732, 1], [769, 1], [804, 0]], 27);
    gallery([[349, 0], [391, 1], [426, 1], [463, 0], [502, 0], [539, 1], [575, 1], [614, 0]], 29);
    block(140, 276, 858, 870, -5, -0.1, DUSK);
    block(334, 632, 858, 870, -5, -0.1, DUSK);
    block(694, 828, 858, 870, -5, -0.1, DUSK);
    for (const cx of BUTTRESS2) {
        block(cx - 22, cx + 22, 846, 950, -0.5, 0.2, PALE);
        trim(cx, 28, 950, 868, 838, 4, 0.2, 0.08, OCHRE);
        for (const s of [-1, 1]) shaft(cx + s * 24, 950, 880, 0.18, 0.06);
        const g = new THREE.Shape();
        g.moveTo(-0.62, 0); g.lineTo(0, 0.98); g.lineTo(0.62, 0); g.closePath();
        add(extrude(g, 0.8).translate(X(cx), Y(850), -0.55), DUSK);
        finial(X(cx), Y(800), -0.1, 0.75);
    }
    for (const px of [86, 880]) finial(X(px), Y(815), -0.5, 0.75);
    // balaustrada vazada com sete pontas
    for (let k = 0; k <= 6; k++) {
        const px = 369 + k * 38;
        box(X(px), Y(832), -0.3, 0.12, 1.25, 0.14, DUSK);
        add(new THREE.ConeGeometry(0.12, 0.5, 5).translate(X(px), Y(806), -0.3), DUSK);
    }
    for (let k = 0; k < 14; k++) {
        const px = 345 + k * 21;
        ring(X(px), Y(838), -0.3, 0.17, 0.04, DUSK, 9);
        box(X(px) + 0.22, Y(852), -0.3, 0.06, 0.4, 0.08, DUSK);
    }
    block(334, 632, 820, 826, -0.38, -0.22, DUSK);

    yield;
    // ===== torres: octógono, quatro torreões ocre, gabletes nas faces e flecha =====
    const TZ = -2.45;
    for (const cx of [213, 748]) {
        const x = X(cx);
        const oct = (r0, r1, h, y, color, seg = 8) => add(new THREE.CylinderGeometry(r1, r0, h, seg, 3).rotateY(Math.PI / 8).translate(x, y + h / 2, TZ), color);
        oct(1.95, 1.95, Y(655) - Y(866), Y(866), GREY);
        oct(2.0, 2.0, 0.24, Y(664), DUSK);
        // flecha de seção octogonal, com nervura em cada aresta
        const top = Y(168);
        const foot = Y(655);
        oct(1.62, 0.09, top - foot, foot, SPIRE);
        for (let k = 0; k < 8; k++) {
            const a = k * Math.PI / 4 + Math.PI / 8;
            const rib = new THREE.CylinderGeometry(0.025, 0.06, Math.hypot(top - foot, 1.53), 4);
            const m = new THREE.Matrix4().makeRotationAxis(new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)), -Math.atan2(1.53, top - foot));
            rib.applyMatrix4(m).translate(x + Math.sin(a) * 0.86, (top + foot) / 2, TZ + Math.cos(a) * 0.86);
            add(rib, 0x735e54);
        }
        finial(x, Y(150), TZ, 1.35);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
            const px = x + sx * 1.66;
            const pz = TZ + sz * 1.66;
            const t = (r0, r1, h, y, color, seg = 8) => add(new THREE.CylinderGeometry(r1, r0, h, seg).translate(px, y + h / 2, pz), color);
            t(0.4, 0.4, Y(660) - Y(866), Y(866), OCHRE);
            for (let k = 0; k < 8; k++) {
                const a = k * Math.PI / 4 + 0.39;
                box(px + Math.sin(a) * 0.38, Y(735), pz + Math.cos(a) * 0.38, 0.06, 2.4, 0.06, 0x8f6f3a, 0, a);
            }
            t(0.42, 0.84, 0.42, Y(690), OCHRE);
            t(0.86, 0.86, 0.26, Y(670), DUSK);
            t(0.52, 0.08, 2.3, Y(656), SPIRE);
            finial(px, Y(540), pz, 0.62);
        }
        for (let f = 0; f < 4; f++) {
            const from = stoneParts.length;
            // face: janela de sino com balcãozinho e gablete vazado
            const face = new THREE.Shape();
            face.moveTo(-0.72, 0); face.lineTo(-0.72, Y(655) - Y(866)); face.lineTo(0, Y(552) - Y(866)); face.lineTo(0.72, Y(655) - Y(866)); face.lineTo(0.72, 0); face.closePath();
            add(extrude(face, 0.4).translate(0, Y(866), 1.72), GREY);
            for (const s of [-1, 1]) {
                box(s * 0.4, Y(604), 2.16, 0.1, 2.35, 0.14, OCHRE, s * 0.315);
                box(s * 0.68, Y(762), 2.16, 0.1, 4.4, 0.12, OCHRE);
            }
            const lx = (px) => (px - 484) * MM;
            const w = 40 * MM;
            add(archivolt(w, 1.8, 0.62, 0.09, 0.12).translate(0, Y(798), 2.1), OCHRE);
            add(lancet(w, 1.8, 0.62, 0.02).translate(0, Y(798), 2.12), 0x1d1b1d);
            for (let k = 0; k <= 9; k++) box(0, Y(797) + k * 0.2, 2.16, w, 0.05, 0.09, OCHRE);
            for (let k = -2; k <= 2; k++) box(k * 0.2, Y(826), 2.2, 0.1, 0.62, 0.1, RELIEF);
            box(0, Y(808), 2.22, 1.16, 0.12, 0.2, OCHRE);
            box(0, Y(844), 2.22, 1.16, 0.12, 0.2, OCHRE);
            add(new THREE.TorusGeometry(0.24, 0.05, 5, 12).translate(lx(484), Y(655), 2.14), DUSK);
            add(new THREE.CircleGeometry(0.22, 12).translate(0, Y(655), 2.14), 0x1d1b1d);
            finial(0, Y(552), 1.95, 0.6);
            for (let i = from; i < stoneParts.length; i++) stoneParts[i].rotateY(f * Math.PI / 2).translate(x, 0, TZ);
        }
    }

    ground.add(stoneParts.map((g) => b.ground(g)), S.wall, 0xffffff, true);
    yield;
    batch.add(glassParts, b.m, { real: true });

    // adro de concreto com piso tátil amarelo no eixo da porta
    const f = b.yard;
    const deep = warpZ(f.x, ZONES.cityWalk[0]) - f.z - 0.15;
    ground.add(f.ground(boxGeo(36, 0.3, deep + 6.5, 0, -0.17, deep / 2 - 0.75, 3)), S.path, 0xc4c1ba);
    ground.add(f.ground(boxGeo(5.6, 0.16, 1.5, 0, 0.05, 0.4, 3)), S.path, 0xb9b5ae);
    yield;
    batch.add(P.box(0.26, 0.02, deep - 1.6, 0, 0.0, deep / 2 + 0.6, 0xd6b65a), f.m, { real: true, cast: false, small: true });
    const posts = [];
    for (const sx of [-1, 1]) for (const lz of [deep * 0.3, deep * 0.72]) posts.push({ ...f.point(sx * 12.5, lz), y: GROUND });
    yield;
    batch.add(batch.kit.walkPole, posts.map((p) => ({ x: p.x, y: p.y, z: p.z })), { real: true });
    for (const p of posts) batch.halos.push({ x: p.x, y: GROUND + 4.42, z: unwarpZ(p.x, p.z), s: 1.5 });
}

// =========================================================
// Pinacoteca Benedicto Calixto: o Casarão Branco
// =========================================================
/** [s, n, largura, fundo, rot] do mapa. */
const PINACOTECA = [3600.3, -38.7, 18, 20.3, 0.074];
const PAINT = 0xf6f4ee;
/** Níveis: piso da varanda, terraço, cornija e topo da platibanda. */
const L0 = 1.4;
const L1 = 5.75;
const L2 = 9.85;
const L3 = 10.95;

/** Vitral pendente: campo âmbar em caixilho de chumbo, medalhão oval e bordado cinza embaixo. */
function drawVitral(g, w, h) {
    g.fillStyle = '#6f7276';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#8a5a26';
    g.fillRect(w * 0.1, h * 0.06, w * 0.8, h * 0.58);
    g.strokeStyle = '#2b2a2a';
    g.lineWidth = 3;
    g.strokeRect(w * 0.1, h * 0.06, w * 0.8, h * 0.58);
    for (const u of [0.3, 0.7]) { g.beginPath(); g.moveTo(w * u, h * 0.06); g.lineTo(w * u, h * 0.64); g.stroke(); }
    g.beginPath(); g.moveTo(w * 0.1, h * 0.36); g.lineTo(w * 0.9, h * 0.36); g.stroke();
    g.fillStyle = '#2f3336';
    g.beginPath(); g.ellipse(w * 0.5, h * 0.36, w * 0.25, h * 0.2, 0, 0, 7); g.fill();
    g.fillStyle = '#c3cfd2';
    g.beginPath(); g.ellipse(w * 0.5, h * 0.36, w * 0.19, h * 0.14, 0, 0, 7); g.fill();
    g.fillStyle = '#4b5a5f';
    g.beginPath(); g.ellipse(w * 0.5, h * 0.4, w * 0.13, h * 0.05, 0, 0, 7); g.fill();
    g.lineWidth = 2;
    for (let k = 0; k < 5; k++) { g.beginPath(); g.arc(w * (0.14 + k * 0.18), h * 0.78, w * 0.09, 0, Math.PI * 2); g.stroke(); }
    g.fillStyle = '#7c2f2a';
    g.beginPath(); g.moveTo(w * 0.5, h * 0.7); g.lineTo(w * 0.57, h * 0.86); g.lineTo(w * 0.43, h * 0.86); g.fill();
}

/** Veneziana branca de duas folhas. */
function drawShutter(g, w, h) {
    g.fillStyle = '#eceae3';
    g.fillRect(0, 0, w, h);
    for (let leaf = 0; leaf < 4; leaf++) {
        const x = leaf * w / 4 + w * 0.025;
        const lw = w / 4 - w * 0.05;
        for (const [y0, y1] of [[0.03, 0.47], [0.52, 0.97]]) {
            for (let y = h * y0; y < h * y1; y += 4) {
                g.fillStyle = '#a9a7a0';
                g.fillRect(x, y, lw, 1.6);
            }
        }
        g.fillStyle = '#bdbab2';
        g.fillRect((leaf + 1) * w / 4 - 1, 0, 1.5, h);
    }
}

export function pinacoteca(site) {
    const { ground, batch, quality } = site;
    const rich = quality.id !== 'low';
    const b = building(PINACOTECA, 0, -PINACOTECA[3], 1, 1, 0);
    const walls = [];
    const trimG = [];
    const parts = [];
    const wall = (x0, x1, y0, y1, z0, z1) => walls.push(applyWorldUV(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), 3));
    const trim = (w, h, d, x, y, z, ry = 0) => {
        const g = new THREE.BoxGeometry(w, h, d);
        if (ry) g.rotateY(ry);
        trimG.push(applyWorldUV(g.translate(x, y, z), 3));
    };
    const free = (g) => trimG.push(applyWorldUV(g, 3));
    const shutter = (w, h, x, y, z, ry = 0) => {
        parts.push(place(batch.sign(96, 160, w, h, drawShutter, { key: 'pina-veneziana', rough: 0.7 }), x, y, z, ry));
        const c = Math.cos(ry);
        const s = Math.sin(ry);
        const at = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
        for (const k of [-1, 1]) { const [px, pz] = at(k * (w / 2 + 0.07), 0); trim(0.14, h + 0.2, 0.14, px, y, pz, ry); }
        let [px, pz] = at(0, 0.02);
        trim(w + 0.4, 0.16, 0.2, px, y + h / 2 + 0.1, pz, ry);
        trim(w + 0.4, 0.14, 0.26, px, y - h / 2 - 0.08, pz, ry);
        // florão de estuque sobre a verga
        for (const [dx, r] of [[-0.45, 0.2], [0.45, 0.2], [0, 0.26]]) {
            [px, pz] = at(dx * w * 0.6, 0);
            free(new THREE.TorusGeometry(r, 0.05, 4, 10).scale(1.25, 0.7, 1).rotateY(ry).translate(px, y + h / 2 + 0.36, pz));
        }
    };
    /** Balaustrada de ovais entrelaçados entre dois pontos, com pilarete e pinha nas pontas. */
    const balustrade = (ax, az, bx, bz, y, { h = 0.95, posts = 3 } = {}) => {
        const len = Math.hypot(bx - ax, bz - az);
        if (len < 0.2) return;
        const ry = Math.atan2(-(bz - az), bx - ax);
        const mx = (ax + bx) / 2;
        const mz = (az + bz) / 2;
        trim(len, 0.15, 0.24, mx, y + 0.08, mz, ry);
        trim(len, 0.14, 0.26, mx, y + h - 0.07, mz, ry);
        const n = Math.max(1, Math.round(len / 0.36));
        for (let k = 0; k < n; k++) {
            const t = (k + 0.5) / n;
            const g = new THREE.TorusGeometry(0.2, 0.045, rich ? 5 : 3, rich ? 12 : 7).scale(k % 2 ? 1.05 : 0.8, (h - 0.27) / 0.49, 1);
            free(g.rotateY(ry).translate(ax + (bx - ax) * t, y + h / 2, az + (bz - az) * t));
        }
        for (const [px, pz, on] of [[ax, az, posts & 1], [bx, bz, posts & 2]]) {
            if (!on) continue;
            trim(0.32, h + 0.16, 0.32, px, y + (h + 0.16) / 2, pz, ry);
            free(new THREE.CylinderGeometry(0.16, 0.16, 0.32, 10).rotateX(Math.PI / 2).rotateY(ry).translate(px, y + h + 0.2, pz));
        }
    };
    const column = (x, z, ry = 0) => {
        trim(0.32, L1 - L0, 0.32, x, (L0 + L1) / 2, z, ry);
        trim(0.4, 0.7, 0.4, x, L0 + 0.35, z, ry);
        free(new THREE.CylinderGeometry(0.15, 0.15, 0.4, 10).rotateX(Math.PI / 2).rotateY(ry).translate(x, L1 - 0.3, z));
    };
    /** Vitral pendente de barra recortada, visível dos dois lados. */
    const vitral = (w, x, z, ry) => {
        const h = 1.12;
        const src = batch.sign(128, 112, w, h, drawVitral, { key: 'pina-vitral', glow: 5, rough: 0.2 });
        const uv = src.attributes.uv;
        const u0 = uv.getX(0);
        const u1 = uv.getX(1);
        const v0 = uv.getY(0);
        const v1 = uv.getY(2);
        const n = 10;
        const g = new THREE.PlaneGeometry(w, h, n, 1);
        for (let i = 0; i <= n; i++) {
            const t = i / n;
            // recorte: pontas altas, bojo no meio
            const cut = 0.24 * Math.abs(2 * t - 1) ** 2.2;
            g.attributes.position.setY(n + 1 + i, -h / 2 + cut * h);
            g.attributes.uv.setXY(i, u0 + (u1 - u0) * t, v0);
            g.attributes.uv.setXY(n + 1 + i, u0 + (u1 - u0) * t, v1 + (v0 - v1) * cut);
        }
        const idx = Array.from(g.index.array);
        const back = [];
        for (let i = 0; i < idx.length; i += 3) back.push(idx[i], idx[i + 2], idx[i + 1]);
        g.setIndex([...idx, ...back]);
        g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
        parts.push(place(surf(g, 0.2, 0, 5), x, L1 - 0.32 - h / 2, z, ry));
    };
    const cornice = (x0, x1, z0, z1) => {
        const w = x1 - x0;
        const d = z1 - z0;
        const x = (x0 + x1) / 2;
        const z = (z0 + z1) / 2;
        trim(w + 0.35, 0.22, d + 0.35, x, L2 - 0.25, z);
        trim(w + 1.0, 0.2, d + 1.0, x, L2, z);
        trim(w + 0.75, 0.12, d + 0.75, x, L2 - 0.13, z);
    };
    /** Platibanda com painéis, pilaretes e pinhas arredondadas. */
    const parapet = (ax, az, bx, bz) => {
        const len = Math.hypot(bx - ax, bz - az);
        const ry = Math.atan2(-(bz - az), bx - ax);
        const c = Math.cos(ry);
        const s = Math.sin(ry);
        trim(len, L3 - L2 - 0.12, 0.26, (ax + bx) / 2, (L2 + L3) / 2, (az + bz) / 2, ry);
        trim(len + 0.1, 0.12, 0.4, (ax + bx) / 2, L3 - 0.06, (az + bz) / 2, ry);
        const n = Math.max(1, Math.round(len / 2.6));
        for (let k = 0; k <= n; k++) {
            const px = ax + (bx - ax) * k / n;
            const pz = az + (bz - az) * k / n;
            trim(0.36, L3 - L2, 0.42, px, (L2 + L3) / 2, pz, ry);
            free(new THREE.CylinderGeometry(0.19, 0.19, 0.34, 10).rotateX(Math.PI / 2).rotateY(ry).translate(px, L3 + 0.14, pz));
            if (k === n) continue;
            for (const e of [0.22, 0.78]) {
                const t = (k + e) / n;
                for (const f of [-1, 1]) {
                    free(new THREE.TorusGeometry(0.17, 0.035, 4, 9).rotateY(ry).translate(ax + (bx - ax) * t + s * f * 0.13, (L2 + L3) / 2, az + (bz - az) * t + c * f * 0.13));
                }
            }
        }
    };

    // ----- volumes: ala oeste avançada, corpo central recuado, ala leste e varanda -----
    const WEST = [-9, -3.7, -20.3, 0];
    const CORE = [-3.7, 3.5, -20.3, -3.6];
    const EAST = [3.5, 7.4, -17.2, -10];
    const BAY = [3.5, 9, -16.4, -9];
    for (const [x0, x1, z0, z1] of [WEST, CORE, EAST]) {
        wall(x0, x1, L0, L2, z0, z1);
        cornice(x0, x1, z0, z1);
        free(new THREE.BoxGeometry(x1 - x0, 0.1, z1 - z0).translate((x0 + x1) / 2, L2 + 0.1, (z0 + z1) / 2));
    }
    const base = (x0, x1, z0, z1) => {
        free(new THREE.BoxGeometry(x1 - x0 + 0.3, L0, z1 - z0 + 0.3).translate((x0 + x1) / 2, L0 / 2, (z0 + z1) / 2));
        trim(x1 - x0 + 0.5, 0.16, z1 - z0 + 0.5, (x0 + x1) / 2, L0 - 0.08, (z0 + z1) / 2);
    };
    for (const v of [WEST, CORE, BAY]) base(...v);
    wall(BAY[0], BAY[1], L0, L1, BAY[2], BAY[3]);
    // friso entre os pavimentos
    for (const [x0, x1, z0, z1] of [WEST, EAST]) trim(x1 - x0 + 0.18, 0.18, z1 - z0 + 0.18, (x0 + x1) / 2, L1 + 0.1, (z0 + z1) / 2);

    // ala oeste: frontão curvo, janela com sacada bojuda e janela de folhas abertas
    parapet(-9, 0, -7.9, 0);
    parapet(-4.8, 0, -3.7, 0);
    parapet(-9, -20.3, -9, 0);
    parapet(-3.7, -3.6, -3.7, 0);
    parapet(-3.7, -3.6, 3.5, -3.6);
    parapet(3.5, -10, 3.5, -3.6);
    parapet(3.5, -10, 7.4, -10);
    parapet(7.4, -17.2, 7.4, -10);
    parapet(-9, -20.3, 3.5, -20.3);
    {
        const s = new THREE.Shape();
        s.moveTo(-1.65, 0); s.lineTo(-1.65, 1.05);
        s.quadraticCurveTo(-1.1, 1.15, -0.95, 1.5);
        s.quadraticCurveTo(0, 2.25, 0.95, 1.5);
        s.quadraticCurveTo(1.1, 1.15, 1.65, 1.05);
        s.lineTo(1.65, 0); s.closePath();
        free(new THREE.ExtrudeGeometry(s, { depth: 0.28, bevelEnabled: false }).translate(-6.35, L2 + 0.02, -0.14));
        free(new THREE.TorusGeometry(0.42, 0.09, 6, 18).translate(-6.35, L2 + 1.0, 0.16));
        free(new THREE.SphereGeometry(0.3, 10, 6).scale(1, 1.2, 0.3).translate(-6.35, L2 + 1.0, 0.16));
        for (const k of [-1, 1]) for (const [dx, dy, r] of [[0.66, 0.75, 0.22], [0.98, 0.5, 0.16], [0.55, 1.3, 0.14]]) {
            free(new THREE.TorusGeometry(r, 0.05, 4, 10).translate(-6.35 + k * dx, L2 + dy, 0.15));
        }
        free(new THREE.SphereGeometry(0.24, 8, 6).translate(-6.35, L2 + 1.98, 0));
    }
    shutter(2.0, 2.45, -6.35, 7.95, 0.02);
    {
        // sacada bojuda: laje curva sobre concha de estuque
        const arc = [];
        for (let k = 0; k <= 5; k++) {
            const a = (k / 5 - 0.5) * 1.5;
            arc.push([-6.35 + Math.sin(a) * 2.1, Math.cos(a) * 2.1 - 1.42]);
        }
        for (let k = 0; k < 5; k++) balustrade(...arc[k], ...arc[k + 1], 6.42, { h: 0.78, posts: k === 0 ? 1 : k === 4 ? 2 : 0 });
        free(new THREE.SphereGeometry(1.5, 18, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(1, 0.72, 0.46).translate(-6.35, 6.46, 0));
        for (const [dx, dy, r] of [[-0.7, 5.95, 0.24], [0.7, 5.95, 0.24], [-0.35, 5.7, 0.2], [0.35, 5.7, 0.2], [0, 6.05, 0.22]]) {
            free(new THREE.TorusGeometry(r, 0.05, 4, 10).rotateX(-0.5).translate(-6.35 + dx, dy, 0.55 - Math.abs(dx) * 0.2));
        }
    }
    /** Janela de caixilho branco com vidro escuro e, se pedido, as folhas de veneziana abertas. */
    const casement = (w, h, x, y, z, ry = 0, leaves = false) => {
        const c = Math.cos(ry);
        const s = Math.sin(ry);
        const on = (g) => parts.push(g.rotateY(ry).translate(x, y, z));
        on(lit(P.box(w, h, 0.05, 0, 0, 0.02, 0x2a2420), 9, 0.1));
        for (let k = 0; k <= 4; k++) on(P.box(k % 4 ? 0.045 : 0.1, h, 0.06, -w / 2 + w * k / 4, 0, 0.05, 0xf4f2ec));
        for (let k = 0; k <= 5; k++) on(P.box(w, k % 5 ? 0.045 : 0.1, 0.06, 0, -h / 2 + h * k / 5, 0.05, 0xf4f2ec));
        trim(w + 0.5, 0.18, 0.24, x, y + h / 2 + 0.12, z, ry);
        if (leaves) for (const k of [-1, 1]) parts.push(place(batch.sign(96, 160, 0.62, h, drawShutter, { key: 'pina-veneziana', rough: 0.7 }), x + k * (w / 2 + 0.34) * c + 0.1 * s, y, z - k * (w / 2 + 0.34) * s + 0.1 * c, ry));
    };
    casement(1.1, 2.5, -6.35, 3.05, 0.02, 0, true);
    // óculos gradeados do porão
    const oculus = (x, z, ry = 0) => {
        parts.push(place(P.box(0.8, 0.62, 0.05, 0, 0, 0, 0x2d2b2a), x, 0.66, z, ry));
        for (const [dx, dy] of [[-0.2, 0.1], [0.2, 0.1], [0, -0.12], [0, 0.14]]) {
            free(new THREE.TorusGeometry(0.15, 0.035, 4, 9).translate(dx, dy, 0.04).rotateY(ry).translate(x, 0.66, z));
        }
        free(new THREE.TorusGeometry(0.4, 0.06, 4, 14).scale(1.1, 0.9, 1).rotateY(ry).translate(x, 0.66, z));
    };
    oculus(-6.35, 0.17);

    // ----- varanda: piso, forro-terraço, colunas geminadas e vitrais pendentes -----
    const FRONT = -1.0;
    const SIDE = 6.1;
    const RC = [4.75, -2.35];
    const RR = 2.35;
    free(new THREE.BoxGeometry(SIDE + 3.7, L0, FRONT + 9).translate((SIDE - 3.7) / 2, L0 / 2, (FRONT - 9) / 2));
    free(new THREE.BoxGeometry(SIDE + 3.9, 0.42, FRONT + 9.1).translate((SIDE - 3.7) / 2, L1 - 0.12, (FRONT - 9) / 2));
    free(new THREE.CylinderGeometry(RR + 0.1, RR + 0.18, L0, 28).translate(RC[0], L0 / 2, RC[1]));
    free(new THREE.CylinderGeometry(RR + 0.2, RR + 0.12, 0.46, 28).translate(RC[0], L1 - 0.1, RC[1]));
    for (let k = 0; k < 3; k++) {
        const x = -2.6 + k * 2.0;
        vitral(1.3, x, FRONT - 0.05, 0);
        for (const dx of [0.8, 1.2]) if (k < 2 || dx < 1) column(x + dx, FRONT - 0.15);
        oculus(x, FRONT + 0.03);
    }
    column(-3.5, FRONT - 0.15);
    balustrade(-3.6, FRONT - 0.1, 2.5, FRONT - 0.1, L0, { h: 0.8, posts: 0 });
    balustrade(-3.6, FRONT, 0.2, FRONT, L1 + 0.1);
    balustrade(0.2, FRONT, 2.75, FRONT, L1 + 0.1, { posts: 2 });
    for (const z of [-5.2, -7.4]) {
        column(SIDE - 0.15, z, Math.PI / 2);
        vitral(1.35, SIDE - 0.05, z - 1.1, Math.PI / 2);
    }
    balustrade(SIDE, -4.3, SIDE, -8.8, L1 + 0.1);
    balustrade(SIDE - 0.1, -4.6, SIDE - 0.1, -8.9, L0, { h: 0.8, posts: 0 });

    // rotunda: arco de 230° voltado para a quina sudeste
    const AX = Math.PI / 4;
    const at = (a, r) => [RC[0] + Math.sin(a) * r, RC[1] + Math.cos(a) * r];
    const span = 2.0;
    const N = 5;
    for (let k = 0; k <= N; k++) {
        const a = AX - span + (2 * span * k) / N;
        const [x, z] = at(a, RR);
        column(x, z, a);
        if (k === N) continue;
        const mid = a + span / N;
        const [vx, vz] = at(mid, RR * 0.97);
        vitral(1.32, vx, vz, mid);
        for (let j = 0; j < 3; j++) {
            const a0 = a + (2 * span / N) * j / 3;
            const a1 = a + (2 * span / N) * (j + 1) / 3;
            balustrade(...at(a0, RR + 0.05), ...at(a1, RR + 0.05), L1 + 0.12, { h: 1.1, posts: j === 0 ? 1 : 0 });
            if (k > 0 && k < N - 1) balustrade(...at(a0, RR), ...at(a1, RR), L0, { h: 0.85, posts: 0 });
        }
    }
    // colunas engastadas e portas no fundo da varanda
    for (const x of [-3.4, 3.3]) free(new THREE.CylinderGeometry(0.22, 0.22, L1 - L0, 12).translate(x, (L0 + L1) / 2, -3.5));
    casement(1.0, 2.9, -2.4, L0 + 1.5, -3.56, 0, true);
    casement(1.0, 2.9, 0.1, L0 + 1.5, -3.56, 0, true);
    const door = (x, z, ry) => {
        parts.push(place(P.box(1.5, 3.1, 0.1, 0, 0, 0, 0x2f1c12), x, L0 + 1.55, z, ry));
        parts.push(place(lit(P.box(1.4, 0.8, 0.06, 0, 0, 0, 0xa8662a), 9, 0.2), x + Math.sin(ry) * 0.05, L0 + 2.6, z + Math.cos(ry) * 0.05, ry));
    };
    door(2.3, -3.56, 0);
    door(3.56, -6.4, Math.PI / 2);
    // luz quente da varanda à noite
    parts.push(lit(P.box(5.6, 0.04, 1.6, -0.6, L1 - 0.36, -2.4, 0xffe2b0), 5));

    // janelas do pavimento de cima e das laterais
    for (const x of [-2.5, -0.1, 2.3]) shutter(1.05, 1.85, x, 7.75, -3.58);
    for (const z of [-5.2, -7.8]) shutter(1.15, 2.2, 3.52, 7.75, z, Math.PI / 2);
    shutter(1.3, 2.4, 5.6, 7.8, -9.98);
    for (const z of [-11.4, -13.6, -15.8]) shutter(1.0, 2.2, 7.42, 7.8, z, Math.PI / 2);
    for (const z of [-2.6, -5.6, -9.4, -13.4, -17.4]) {
        if (z > -8 || z < -13) shutter(1.2, 2.3, -9.02, 3.2, z, -Math.PI / 2);
        shutter(1.2, 2.2, -9.02, 7.85, z, -Math.PI / 2);
    }
    for (const x of [-6.4, -1.6, 1.6]) { shutter(1.2, 2.2, x, 7.8, -20.32, Math.PI); shutter(1.2, 2.3, x, 3.2, -20.32, Math.PI); }
    // sala dos vitrais escuros, a leste, com terraço
    trim(5.9, 0.3, 7.8, 6.25, L1 - 0.1, -12.7);
    for (const [ax, az, bx, bz] of [[3.6, -8.95, 6.3, -8.95], [6.3, -8.95, 9, -8.95], [9, -8.95, 9, -12.6], [9, -12.6, 9, -16.4]]) balustrade(ax, az, bx, bz, L1 + 0.05);
    for (const [x, z, ry] of [[5.0, -8.97, 0], [7.6, -8.97, 0], [9.03, -10.6, Math.PI / 2], [9.03, -12.7, Math.PI / 2], [9.03, -14.8, Math.PI / 2]]) {
        parts.push(place(lit(P.box(1.15, 3.2, 0.06, 0, 0, 0, 0x211d22), 6, 0.12), x, 3.5, z, ry));
        for (let k = -2; k <= 2; k++) parts.push(place(P.box(0.03, 3.2, 0.08, k * 0.24, 0, 0, 0x55585c), x, 3.5, z, ry));
        for (let k = -4; k <= 4; k++) parts.push(place(P.box(1.15, 0.03, 0.08, 0, k * 0.36, 0, 0x55585c), x, 3.5, z, ry));
        for (const k of [-0.78, 0.78]) trim(0.26, L1 - L0, 0.2, x + k * Math.cos(ry), (L0 + L1) / 2, z - k * Math.sin(ry), ry);
    }

    // ----- duas escadas de mármore, uma de cada lado da rotunda, com voluta e cabeça de leão -----
    const MARBLE = 0xdfe1e0;
    const ux = Math.sin(AX);
    const uz = Math.cos(AX);
    for (const side of [-1, 1]) {
        // origem: patamar da varanda, 3,35 m para o lado do eixo diagonal
        const ox = RC[0] + ux * 0.4 + side * uz * 3.35;
        const oz = RC[1] + uz * 0.4 - side * ux * 3.35;
        const p = (u, v) => [ox + ux * u + side * uz * v, oz + uz * u - side * ux * v];
        for (let k = 0; k < 8; k++) {
            const w = 1.75 + k * 0.05;
            const [x, z] = p(0.32 * k - 0.4, 0);
            parts.push(stone(P.box(w, L0 - k * L0 / 8, 1.2, x, (L0 - k * L0 / 8) / 2, z, MARBLE, AX)));
        }
        const [bx, bz] = p(2.55, 0.15);
        parts.push(stone(P.geo(new THREE.CylinderGeometry(1.35, 1.35, 0.17, 28).translate(bx, 0.085, bz), MARBLE)));
        // guarda-corpo externo em curva descendente
        const rail = [];
        for (let k = 0; k <= 8; k++) {
            const t = k / 8;
            const [x, z] = p(-0.6 + t * 2.9, 1.0 + 0.35 * t * t);
            rail.push([x, L0 + 0.85 - (t < 0.25 ? 0 : (t - 0.25) / 0.75) ** 1.5 * 1.35, z]);
        }
        free(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rail.map((v) => new THREE.Vector3(...v))), 20, 0.12, 6));
        for (let k = 0; k < 8; k++) {
            const y = (rail[k][1] + rail[k + 1][1]) / 2;
            free(new THREE.TorusGeometry(0.2, 0.045, 4, 10).scale(0.95, 1.35, 1).rotateY(AX + Math.PI / 2).translate((rail[k][0] + rail[k + 1][0]) / 2, y - 0.4, (rail[k][2] + rail[k + 1][2]) / 2));
        }
        const [lx, lz] = p(2.45, 1.38);
        free(new THREE.CylinderGeometry(0.2, 0.26, 0.55, 10).translate(lx, 0.4, lz));
        free(new THREE.SphereGeometry(0.25, 12, 9).scale(1, 1.1, 1).translate(lx, 0.62, lz));
        free(new THREE.SphereGeometry(0.13, 8, 6).translate(lx + ux * 0.22, 0.56, lz + uz * 0.22));
        free(new THREE.TorusGeometry(0.2, 0.09, 6, 12).rotateY(AX).translate(lx, 0.66, lz));
    }

    // ----- anexo do arco, a oeste: passagem de carros com o letreiro da Fundação -----
    {
        const x0 = -12.6;
        const x1 = -9.05;
        const s = new THREE.Shape();
        s.moveTo(x0, 0); s.lineTo(x0, 7.0); s.lineTo(x1, 7.0); s.lineTo(x1, 0); s.closePath();
        const hole = new THREE.Path();
        hole.moveTo(x0 + 0.4, 0); hole.lineTo(x0 + 0.4, 2.75);
        hole.quadraticCurveTo((x0 + x1) / 2, 3.65, x1 - 0.35, 2.75);
        hole.lineTo(x1 - 0.35, 0); hole.closePath();
        s.holes.push(hole);
        walls.push(applyWorldUV(new THREE.ExtrudeGeometry(s, { depth: 3.4, bevelEnabled: false, curveSegments: 12 }).translate(0, 0, -12), 3));
        trim(3.75, 0.2, 3.7, (x0 + x1) / 2, 3.95, -10.3);
        trim(3.75, 0.2, 3.7, (x0 + x1) / 2, 6.95, -10.3);
        balustrade(x0 + 0.1, -8.55, x1 - 0.1, -8.55, 7.05);
        balustrade(x0 + 0.05, -12, x0 + 0.05, -8.6, 7.05, { posts: 0 });
        shutter(1.15, 1.5, (x0 + x1) / 2, 5.45, -8.58);
        parts.push(place(batch.sign(384, 28, 2.9, 0.22, (g, w, h) => {
            g.fillStyle = '#efede6';
            g.fillRect(0, 0, w, h);
            g.fillStyle = '#2a2927';
            g.font = '600 20px Georgia, serif';
            g.fillText('FUNDAÇÃO PINACOTECA BENEDICTO CALIXTO', w / 2, h / 2 + 1, w - 10);
        }, { key: 'pina-arco' }), (x0 + x1) / 2, 3.62, -8.57));
        // pérgola branca de base vermelha, atrás do arco
        for (const x of [x0 + 0.3, x1 - 0.5]) for (const z of [-13.4, -15.6, -17.8]) {
            parts.push(stone(P.cyl(0.13, 0.13, 2.7, x, 1.35, z, PAINT, 8)), stone(P.box(0.4, 0.75, 0.4, x, 0.37, z, 0x8f3b2c)));
        }
        for (const x of [x0 + 0.3, x1 - 0.5]) trim(0.16, 0.2, 5.6, x, 2.78, -15.6);
        for (let z = -18.2; z < -12.8; z += 0.5) trim(3.5, 0.12, 0.09, (x0 + x1) / 2, 2.92, z);
    }
    // faixa da casa, presa ao terraço
    parts.push(place(batch.sign(96, 256, 1.05, 3.5, (g, w, h) => {
        g.fillStyle = '#17181a';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#f0eee8';
        g.fillRect(0, h * 0.66, w, h * 0.34);
        g.font = '600 13px Arial';
        g.fillText('PINACOTECA', w / 2, 34);
        g.fillStyle = '#e9c832';
        g.font = '700 19px Arial';
        g.fillText('Benedicto', w / 2, 66);
        g.fillText('Calixto', w / 2, 90);
        g.fillStyle = '#55585c';
        for (let k = 0; k < 6; k++) g.fillRect(12 + (k % 2) * 40, h * 0.72 + Math.floor(k / 2) * 22, 26, 9);
    }, { key: 'pina-faixa' }), 1.4, 4.5, FRONT + 0.18));

    ground.add(walls.map((g) => b.ground(g)), S.rustic, PAINT, true);
    ground.add(trimG.map((g) => b.ground(g)), S.wall, 0xfaf8f3, true);
    batch.add(dressed(parts), b.m, { real: true });
    jardimDaPinacoteca(site, b.yard);
}

/** Jardim, vaso, poste de cinco globos, estrelítzias, portão de pedra e grade de ripas brancas. */
function jardimDaPinacoteca(site, f) {
    const { ground, batch } = site;
    const deep = warpZ(f.x, ZONES.cityWalk[0]) - f.z - 0.15;
    // calçamento escuro do pátio e ilhas de gramado com guia
    ground.add(f.ground(boxGeo(27, 0.3, deep + 21, 0, -0.17, deep / 2 - 10.5, 3)), S.path, 0x8b887f);
    const kerb = [];
    for (const [x, z, rx, rz] of [[-6.2, deep * 0.44, 5.2, deep * 0.34], [9.4, deep * 0.5, 3.4, deep * 0.3], [11.4, -8.5, 1.5, 7]]) {
        ground.add(f.ground(discGeo(rx, rz, 0.05).translate(x, 0, z)), S.grass, 0xffffff);
        const g = new THREE.TorusGeometry(1, 0.05, 5, 40).rotateX(Math.PI / 2).scale(rx, 1.4, rz);
        kerb.push(P.geo(g.translate(x, 0.03, z), 0xbab5aa));
    }
    // tufos de estrelítzia: lâminas em leque
    const leaf = [];
    for (const [x, z, s] of [[-7.4, deep * 0.24, 1.25], [-4.2, deep * 0.3, 1.1], [-9.3, deep * 0.5, 1], [2.6, 1.9, 0.9], [8.6, deep * 0.34, 1.2], [10.6, deep * 0.6, 1], [11.2, -4, 1.1]]) {
        for (let k = 0; k < 26; k++) {
            const a = k * 2.4;
            const tilt = 0.18 + (k % 7) * 0.12;
            const h = (1.55 - (k % 5) * 0.14) * s;
            const g = new THREE.CylinderGeometry(0.015, 0.085 * s, h, 4).scale(1, 1, 0.3).translate(0, h / 2, 0).rotateZ(-tilt).rotateY(a);
            leaf.push(surf(P.geo(g.translate(x, 0, z), k % 3 ? 0x3d5a2c : 0x527038), 0.7));
        }
    }
    const parts = [];
    // vaso de pedra no eixo da rotunda
    const [vx, vz] = [8.6, 1.6];
    parts.push(
        P.cyl(0.34, 0.42, 0.14, vx, 0.07, vz, 0xb7b2a6, 12), P.cyl(0.2, 0.26, 0.8, vx, 0.5, vz, 0xc6c1b5, 12),
        P.cyl(0.72, 0.36, 0.42, vx, 1.1, vz, 0xc6c1b5, 16), P.cyl(0.8, 0.76, 0.1, vx, 1.34, vz, 0xb7b2a6, 16),
        P.sphere(0.6, vx, 1.42, vz, 0x5b4a30, 1, 0.4, 1)
    );
    // grade de ripas brancas entre pilares de pedra bruta; pérgola curva no portão
    const gz = deep - 0.35;
    const post = (x) => parts.push(P.box(0.85, 2.3, 0.85, x, 1.15, gz, 0x8d877b), P.box(1.0, 0.16, 1.0, x, 2.36, gz, 0xb3ada0));
    for (const x of [-13.1, -7.4, -2.3, 2.3, 7.6, 13.1]) post(x);
    for (const [a, c] of [[-12.7, -7.8], [-7.0, -2.7], [2.7, 7.2], [8.0, 12.7]]) {
        const w = c - a;
        parts.push(P.box(w, 0.5, 0.4, (a + c) / 2, 0.25, gz, 0x9a9488));
        for (const y of [0.72, 1.9]) parts.push(P.box(w, 0.08, 0.07, (a + c) / 2, y, gz, PAINT));
        for (let x = a + 0.1; x < c; x += 0.17) parts.push(P.box(0.09, 1.5, 0.03, x, 1.3, gz + 0.04, PAINT));
    }
    for (const dz of [-0.55, 0.55]) parts.push(P.tube([[-2.6, 2.6, gz + dz], [-1.3, 3.15, gz + dz], [0, 3.35, gz + dz], [1.3, 3.15, gz + dz], [2.6, 2.6, gz + dz]], 0.09, PAINT, 5));
    for (let k = -6; k <= 6; k++) parts.push(P.box(0.08, 0.12, 1.7, k * 0.4, 3.46 - k * k * 0.024, gz, PAINT));
    batch.add([...dressed([...kerb, ...parts], 0.6), ...leaf], f.m, { real: true });
    // poste antigo de cinco globos
    const px = -1.6;
    const pz = deep * 0.42;
    const pole = [steel(P.cyl(0.07, 0.13, 3.6, px, 1.8, pz, DARK, 10)), steel(P.cyl(0.2, 0.26, 0.5, px, 0.25, pz, DARK, 10)), steel(P.cyl(0.13, 0.09, 0.3, px, 3.1, pz, DARK, 10)),
        lit(P.sphere(0.24, px, 3.86, pz, 0xfff6e2), 11)];
    for (let k = 0; k < 4; k++) {
        const a = k * Math.PI / 2 + 0.5;
        const c = Math.cos(a);
        const s = Math.sin(a);
        pole.push(steel(P.tube([[px + c * 0.1, 2.75, pz + s * 0.1], [px + c * 0.4, 2.6, pz + s * 0.4], [px + c * 0.62, 2.85, pz + s * 0.62], [px + c * 0.62, 3.05, pz + s * 0.62]], 0.03, DARK, 5)),
            lit(P.sphere(0.2, px + c * 0.62, 3.25, pz + s * 0.62, 0xfff6e2), 11));
    }
    batch.add(pole, f.m, { real: true });
    const h = f.point(px, pz);
    batch.halos.push({ x: h.x, y: GROUND + 3.5, z: unwarpZ(h.x, h.z), s: 1.9 });
}

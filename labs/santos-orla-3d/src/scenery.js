/**
 * Cenário costeiro e marítimo: morros de Santos, Serra do Mar, Guarujá (com a Fortaleza
 * de Santo Amaro da Barra Grande), Ilha Porchat/São Vicente, promontório do José Menino,
 * Ilha Urubuqueçaba (com costão rochoso de granito, dossel orgânico de Mata Atlântica e
 * coqueiros) e o tráfego marítimo da baía (porta-contêineres, graneleiros e veleiros).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pbr } from '../../shared/gfx/textures.js';
import { createPalmKit, instanceKit } from '../../shared/gfx/flora.js';
import { fbm2, seeded, paint, smoothstep, applyWorldUV } from '../../shared/gfx/core.js';
import { LAND_Y } from './config.js';

const gauss = (x, z, cx, cz, h, r, rz = r) => h * Math.exp(-(((x - cx) / r) ** 2 + ((z - cz) / rz) ** 2));

function heightfield({ x0, x1, z0, z1, nx, nz, fn, uvScale = 80, skipBelow = null, rockyBase = 3.2 }) {
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz);
    g.rotateX(-Math.PI / 2);
    g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
    const p = g.attributes.position;
    const uv = g.attributes.uv;
    const col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const z = p.getZ(i);
        const border = Math.min((x - x0) / (x1 - x0), (x1 - x) / (x1 - x0),
            (z - z0) / (z1 - z0), (z1 - z) / (z1 - z0));
        const y = (fn(x, z) + 2) * smoothstep(0, 0.065, border) - 2;
        p.setY(i, y);
        uv.setXY(i, x / uvScale, z / uvScale);
        const noise = (fbm2(x * 0.018, z * 0.018, 4, 0, 5) - 0.5) * 0.58;
        const k = 0.66 + smoothstep(0, 140, y) * 0.38 + noise;
        // Transição natural de costão rochoso úmido na linha d'água para mata densa acima
        const rockBand = smoothstep(rockyBase, 0.3, y);
        const wetSplash = smoothstep(1.1, -0.2, y);
        const r = k * (1 + rockBand * 0.36) * (1 - wetSplash * 0.45);
        const gr = k * (1 + rockBand * 0.08) * (1 - wetSplash * 0.45);
        const b = k * (1 + rockBand * 0.14) * (1 - wetSplash * 0.42);
        col[i * 3] = r;
        col[i * 3 + 1] = gr;
        col[i * 3 + 2] = b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (skipBelow !== null) {
        const idx = g.index.array;
        const keep = [];
        for (let i = 0; i < idx.length; i += 3) {
            if (p.getY(idx[i]) > skipBelow || p.getY(idx[i + 1]) > skipBelow || p.getY(idx[i + 2]) > skipBelow) {
                keep.push(idx[i], idx[i + 1], idx[i + 2]);
            }
        }
        g.setIndex(keep);
    }
    g.computeVertexNormals();
    return g;
}

/**
 * Copa orgânica multi-lobular de Mata Atlântica (substitui os icosaedros D20 facetados!).
 * 3 lóbulos suaves fundidos com normais esféricas apontando para fora do dossel:
 * sombreamento aveludado contínuo sem faces triangulares aparentes.
 */
function forestCrownGeometry() {
    const rnd = seeded(731);
    const lobes = [
        { x: -0.14, y: 0.05, z: -0.08, sx: 1.02, sy: 0.78, sz: 0.98 },
        { x: 0.28, y: -0.04, z: 0.18, sx: 0.82, sy: 0.68, sz: 0.84 }
    ];
    const parts = [];
    const center = new THREE.Vector3(0, -0.35, 0);
    const v = new THREE.Vector3();
    for (const lb of lobes) {
        const g = new THREE.IcosahedronGeometry(1, 1);
        const p = g.attributes.position;
        const n = g.attributes.normal;
        for (let i = 0; i < p.count; i++) {
            const px = p.getX(i);
            const py = p.getY(i);
            const pz = p.getZ(i);
            const bump = 0.86 + 0.26 * fbm2(px * 1.9 + lb.x * 3, pz * 1.9 + py * 1.4, 2, 0, 17) + (rnd() - 0.5) * 0.04;
            const fx = lb.x + px * lb.sx * bump;
            const fy = lb.y + py * lb.sy * bump;
            const fz = lb.z + pz * lb.sz * bump;
            p.setXYZ(i, fx, fy, fz);
            v.set(fx, fy, fz).sub(center).normalize();
            v.y = v.y * 0.65 + 0.45;
            v.normalize();
            n.setXYZ(i, v.x, v.y, v.z);
        }
        applyWorldUV(g, 6);
        parts.push(paint(g, 0xffffff));
    }
    const merged = mergeGeometries(parts);
    parts.forEach((p) => p.dispose());
    return merged;
}

/** Casco indexado de cargueiro com faixa de linha d'água e bulbo de proa sutil. */
function shipHull(L, beam, depth, draft) {
    const st = 16;
    const seg = 12;
    const pos = [];
    const col = [];
    const idx = [];
    for (let i = 0; i <= st; i++) {
        const t = i / st;
        const z = (t - 0.5) * L;
        const fore = smoothstep(1.0, 0.70, t);
        const aft = smoothstep(0.0, 0.13, t);
        const half = (beam / 2) * Math.min(1, 0.54 + 0.46 * aft) * (0.05 + 0.95 * Math.pow(fore, 0.74));
        const sheer = depth + (t > 0.84 ? (t - 0.84) * 21 : 0) + (t < 0.1 ? (0.1 - t) * 9 : 0);
        for (let s = 0; s <= seg; s++) {
            const a = (s / seg) * Math.PI;
            const cx = Math.cos(a);
            const sx = Math.sin(a);
            const xx = Math.sign(cx) * Math.pow(Math.abs(cx), 0.45) * half;
            const yy = -draft + (1 - Math.pow(sx, 0.4)) * (sheer + draft);
            pos.push(xx, yy, z);
            // Obra viva vermelha anti-incrustante, faixa branca na linha d'água e costado azul-marinho escuro
            if (yy < 0.95) col.push(0.46, 0.12, 0.09);
            else if (yy < 1.55) col.push(0.86, 0.86, 0.84);
            else col.push(0.08, 0.11, 0.15);
        }
    }
    const row = seg + 1;
    for (let i = 0; i < st; i++) {
        for (let s = 0; s < seg; s++) {
            const a = i * row + s;
            idx.push(a, a + row, a + 1, a + 1, a + row, a + row + 1);
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
}

const cbox = (w, h, d, x, y, z, color) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y + h / 2, z);
    g.deleteAttribute('uv');
    return paint(g, color);
};

function cargoShip(kind, seed) {
    const rnd = seeded(seed);
    const L = kind === 'container' ? 230 : 190;
    const beam = kind === 'container' ? 32 : 30;
    const depth = kind === 'container' ? 9 : 7.5;
    const parts = [shipHull(L, beam, depth, 6)];
    parts.push(cbox(beam * 0.92, 0.45, L * 0.86, 0, depth - 0.2, -L * 0.02, 0x4f2c22));
    const hz = -L * 0.36;
    parts.push(cbox(beam * 0.8, 9, 16, 0, depth, hz, 0xefece4));
    parts.push(cbox(beam * 0.66, 6, 13, 0, depth + 9, hz, 0xf6f3ec));
    parts.push(cbox(beam * 1.0, 2.7, 8, 0, depth + 15, hz + 1.5, 0xf6f3ec));
    parts.push(cbox(beam * 0.84, 1.1, 0.35, 0, depth + 16, hz + 5.6, 0x162430));
    parts.push(cbox(4.6, 8.2, 6, 0, depth + 15, hz - 8, kind === 'container' ? 0x1d4f8a : 0xc48828));
    parts.push(cbox(4.7, 1.2, 6.1, 0, depth + 22, hz - 8, 0x1c1e22));
    parts.push(cbox(0.45, 12, 0.45, 0, depth + 17.7, hz + 1, 0xd8d8d8));
    if (kind === 'container') {
        const cols = [0xb53b2e, 0x285b9a, 0x3b8450, 0xd99829, 0x7c848c, 0x1d6876, 0xc7c2b8, 0x8c3b2b];
        // Pilhas agrupadas por coluna (reduz vértices em 65 % mantendo silhueta e cores por fiada)
        for (let bay = 0; bay < 11; bay++) {
            const z = -L * 0.24 + bay * 14.5;
            const taper = z > L * 0.3 ? 0.7 : 1;
            const rows = Math.floor(8 * taper);
            for (let r = 0; r < rows; r++) {
                const tiers = 2 + Math.floor(rnd() * 4);
                for (let t = 0; t < tiers; t++) {
                    parts.push(cbox(2.48, 2.68, 12.3, (r - (rows - 1) / 2) * 2.78, depth + 0.28 + t * 2.72, z, rnd.pick(cols)));
                }
            }
        }
    } else {
        for (let h = 0; h < 5; h++) {
            const z = -L * 0.22 + h * 24;
            parts.push(cbox(beam * 0.64, 1.6, 17, 0, depth + 0.2, z, 0x8f432d));
            if (h < 4) {
                parts.push(cbox(1.5, 15, 1.5, 0, depth + 0.2, z + 12, 0xe4bf38));
                parts.push(cbox(0.95, 0.95, 15, 0, depth + 13.6, z + 5, 0xe4bf38));
            }
        }
    }
    parts.push(cbox(0.55, 9, 0.55, 0, depth + 3, L * 0.44, 0xd8d8d8));
    const merged = mergeGeometries(parts);
    parts.forEach((p) => p.dispose());
    return { geometry: merged, L, beam, depth };
}

function sailboat() {
    const parts = [];
    const hull = shipHull(9.4, 2.85, 1.05, 0.6);
    const col = hull.attributes.color;
    for (let i = 0; i < col.count; i++) {
        const y = hull.attributes.position.getY(i);
        if (y < 0.15) col.setXYZ(i, 0.14, 0.26, 0.42);
        else col.setXYZ(i, 0.95, 0.95, 0.93);
    }
    parts.push(hull);
    parts.push(cbox(1.5, 0.55, 3.1, 0, 1.0, -0.5, 0xebe8e0));
    parts.push(cbox(1.1, 0.22, 1.6, 0, 1.32, -0.2, 0x223648));
    parts.push(cbox(0.09, 11.4, 0.09, 0, 1.0, 0.6, 0xd0d4d8));
    const sail = (pts, color) => {
        const g = new THREE.BufferGeometry();
        const v = [];
        for (const pt of pts) v.push(...pt);
        g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
        g.setIndex([0, 1, 2, 0, 2, 1]);
        g.computeVertexNormals();
        return paint(g, color);
    };
    // Velas levemente abauladas pelo vento
    parts.push(sail([[0.12, 1.6, 0.52], [0.52, 1.72, -3.65], [0.08, 11.8, 0.56]], 0xfbfaf5));
    parts.push(sail([[0.0, 1.32, 4.35], [-0.52, 1.5, 0.82], [0.05, 10.4, 0.7]], 0xf4f1e8));
    const merged = mergeGeometries(parts);
    parts.forEach((p) => p.dispose());
    return merged;
}

export function createScenery(quality) {
    const root = new THREE.Group();
    root.name = 'scenery';
    const canopy = pbr('canopy', { vertexColors: true, color: 0x8d9e8a, envMapIntensity: 0.48, normalScale: 0.16, roughness: 1 });
    canopy.roughnessMap = null;
    canopy.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_fragment>',
            '#include <lights_physical_fragment>\nmaterial.specularColor *= 0.025;');
    };
    canopy.customProgramCacheKey = () => 'orlaCanopyMatte';

    // ---------- morros de Santos (atrás da cidade) ----------
    const cityHills = (x, z) => {
        let y = gauss(x, z, -190, -820, 168, 190, 150) + gauss(x, z, -390, -700, 138, 170)
            + gauss(x, z, -30, -980, 152, 230, 170) + gauss(x, z, -560, -900, 185, 250, 200)
            + gauss(x, z, 190, -1150, 118, 240) + gauss(x, z, -760, -620, 120, 180);
        y *= 0.8 + fbm2(x * 0.006, z * 0.006, 4, 0, 3) * 0.45;
        return y * smoothstep(-1450, -1250, z) + LAND_Y - 0.5;
    };
    root.add(new THREE.Mesh(heightfield({
        x0: -1300, x1: 800, z0: -1500, z1: -470, nx: 84, nz: 46, fn: cityHills, uvScale: 70, skipBelow: LAND_Y + 1.5, rockyBase: 0
    }), canopy));

    // ---------- Serra do Mar ----------
    const serra = (x, z) => {
        const ridge = Math.exp(-(((z + 3250) / 520) ** 2));
        const n = fbm2(x * 0.0011, z * 0.0011, 5, 0, 11);
        const ends = smoothstep(3350, 2200, Math.abs(x));
        return ridge * (305 + n * 360) * ends - 30;
    };
    root.add(new THREE.Mesh(heightfield({
        x0: -3400, x1: 3400, z0: -4300, z1: -2300, nx: 110, nz: 18, fn: serra, uvScale: 260, skipBelow: 0, rockyBase: 0
    }), canopy));

    // ---------- Guarujá, do outro lado do canal do porto ----------
    const guaruja = (x, z) => {
        let y = gauss(x, z, 640, 150, 92, 120, 150) + gauss(x, z, 760, -260, 150, 240)
            + gauss(x, z, 1000, 260, 190, 300) + gauss(x, z, 1350, -150, 230, 380)
            + gauss(x, z, 900, -760, 170, 300) + gauss(x, z, 780, 590, 58, 90);
        y *= 0.75 + fbm2(x * 0.007, z * 0.007, 4, 0, 23) * 0.5;
        const plain = smoothstep(470, 500, x) * smoothstep(420, 330, z) * 3.2;
        return Math.max(y, plain) - 1.2;
    };
    root.add(new THREE.Mesh(heightfield({
        x0: 405, x1: 1800, z0: -1100, z1: 760, nx: 70, nz: 76, fn: guaruja, uvScale: 70, skipBelow: -0.4
    }), canopy));

    // ---------- Ilha Porchat e São Vicente (oeste) ----------
    const west = (x, z) => {
        let y = gauss(x, z, -690, 102, 42, 70, 64) + gauss(x, z, -980, -300, 165, 260)
            + gauss(x, z, -1530, -175, 165, 355, 215) + gauss(x, z, -840, 42, 46, 82);
        y *= 0.78 + fbm2(x * 0.008, z * 0.008, 4, 0, 41) * 0.5;
        const plain = smoothstep(95, 32, z + (x + 440) * 0.06) * smoothstep(-1240, -940, x) * 3.0;
        const edge = smoothstep(-1950, -1680, x) * smoothstep(360, 190, z);
        return Math.max(y * edge * 0.77, plain) - 1.0;
    };
    root.add(new THREE.Mesh(heightfield({
        x0: -1950, x1: -360, z0: -700, z1: 420, nx: 130, nz: 90, fn: west, uvScale: 70, skipBelow: -0.3
    }), canopy));

    // Promontório rochoso do José Menino / Itaquitanduva fechando organicamente a enseada a oeste
    const point = (x, z) => {
        const rise = gauss(x, z, -468, 48, 44, 34, 62) + gauss(x, z, -438, 102, 17, 16, 30);
        return rise * (0.68 + fbm2(x * 0.055, z * 0.055, 4, 0, 75) * 0.62) - 1.0;
    };
    root.add(new THREE.Mesh(heightfield({
        x0: -548, x1: -395, z0: -99, z1: 185, nx: 48, nz: 60, fn: point, uvScale: 18, skipBelow: -0.5, rockyBase: 4.5
    }), canopy));

    // ---------- Ilha Urubuqueçaba ----------
    const urubu = (x, z) => {
        const core = gauss(x, z, -364, 179, 15.5, 13.5, 16.5) + gauss(x, z, -356, 171, 6.5, 8.5, 9.5);
        return core * (0.82 + fbm2(x * 0.085, z * 0.085, 3, 0, 9) * 0.45) - 0.9;
    };
    const island = new THREE.Mesh(heightfield({
        x0: -394, x1: -336, z0: 141, z1: 211, nx: 38, nz: 38, fn: urubu, uvScale: 14, skipBelow: -0.6, rockyBase: 4.2
    }), canopy);
    island.castShadow = true;
    island.receiveShadow = true;
    root.add(island);

    // Costão rochoso de granito na base da Ilha Urubuqueçaba e do promontório oeste
    {
        const rockRnd = seeded(884);
        const boulders = [];
        // Anel de matacões graníticos na linha d'água de Urubuqueçaba
        for (let k = 0; k < 78; k++) {
            const a = (k / 78) * Math.PI * 2 + (rockRnd() - 0.5) * 0.12;
            const radX = 13.5 + rockRnd() * 6.5;
            const radZ = 16.5 + rockRnd() * 7.5;
            const rx = -363 + Math.cos(a) * radX;
            const rz = 178 + Math.sin(a) * radZ;
            const ry = Math.max(-0.2, urubu(rx, rz));
            if (ry > 3.6) continue;
            boulders.push({ x: rx, y: ry + 0.15, z: rz, s: 1.1 + rockRnd() * 1.65 });
        }
        // Rochas na ponta oeste junto ao Emissário
        for (let k = 0; k < 46; k++) {
            const rx = -442 + rockRnd() * 42;
            const rz = 56 + rockRnd() * 96;
            const ry = point(rx, rz);
            if (ry < -0.3 || ry > 4.2) continue;
            boulders.push({ x: rx, y: ry + 0.1, z: rz, s: 1.3 + rockRnd() * 2.1 });
        }
        const rockGeo = new THREE.IcosahedronGeometry(1, 1);
        const rp = rockGeo.attributes.position;
        for (let i = 0; i < rp.count; i++) {
            const k = 0.78 + rockRnd() * 0.42;
            rp.setXYZ(i, rp.getX(i) * k * 1.2, rp.getY(i) * k * 0.68, rp.getZ(i) * k);
        }
        rockGeo.computeVertexNormals();
        applyWorldUV(rockGeo, 1.6);
        const rockMat = pbr('rock', { color: 0x8f887e, roughness: 0.84 });
        const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, boulders.length);
        const rm = new THREE.Matrix4();
        const rq = new THREE.Quaternion();
        const re = new THREE.Euler();
        const rc = new THREE.Color();
        boulders.forEach((b, idx) => {
            re.set((rockRnd() - 0.5) * 0.5, rockRnd() * 6.28, (rockRnd() - 0.5) * 0.5);
            rq.setFromEuler(re);
            rm.compose(new THREE.Vector3(b.x, b.y, b.z), rq, new THREE.Vector3(b.s, b.s * (0.65 + rockRnd() * 0.4), b.s));
            rockInst.setMatrixAt(idx, rm);
            const wet = b.y < 0.85 ? 0.56 : 0.88 + rockRnd() * 0.2;
            rockInst.setColorAt(idx, rc.setRGB(wet, wet * 0.98, wet * 0.95));
        });
        rockInst.castShadow = true;
        rockInst.receiveShadow = true;
        rockInst.instanceMatrix.needsUpdate = true;
        if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
        root.add(rockInst);
    }

    // Dossel volumétrico orgânico da Mata Atlântica separado por região (habilita frustum culling!)
    const forest = seeded(120);
    const crownGeo = forestCrownGeometry();
    const transform = new THREE.Matrix4();
    const gq = new THREE.Quaternion();
    const ge = new THREE.Euler();
    const gs = new THREE.Vector3();
    const gp = new THREE.Vector3();
    const shade = new THREE.Color();
    const plantRegion = (fn, cx, cz, w, d, size, count, minY = 2.2) => {
        const list = [];
        for (let i = 0; i < count; i++) {
            const x = cx + (forest() - 0.5) * w;
            const z = cz + (forest() - 0.5) * d;
            const y = fn(x, z);
            if (y > minY) list.push({ x, z, y, r: size * (0.58 + forest() * 0.78) });
        }
        if (!list.length) return;
        const grove = new THREE.InstancedMesh(crownGeo, canopy, list.length);
        list.forEach(({ x, y, z, r }, i) => {
            ge.set(0, forest() * Math.PI * 2, 0);
            gq.setFromEuler(ge);
            gs.set(r, r * (0.72 + forest() * 0.45), r);
            gp.set(x, y + r * 0.34, z);
            transform.compose(gp, gq, gs);
            grove.setMatrixAt(i, transform);
            grove.setColorAt(i, shade.setRGB(0.66 + forest() * 0.52, 0.76 + forest() * 0.38, 0.56 + forest() * 0.26));
        });
        grove.instanceMatrix.needsUpdate = true;
        if (grove.instanceColor) grove.instanceColor.needsUpdate = true;
        grove.computeBoundingSphere();
        root.add(grove);
    };
    const densityK = quality.id === 'low' ? 0.55 : quality.id === 'medium' ? 0.8 : 1;
    plantRegion(urubu, -364, 179, 30, 40, 2.0, Math.round(135 * densityK), 2.3);
    plantRegion(point, -466, 63, 88, 150, 3.5, Math.round(240 * densityK), 2.8);
    plantRegion(west, -725, 90, 285, 132, 5.4, Math.round(270 * densityK), 3.2);
    plantRegion(guaruja, 617, 125, 266, 321, 7.2, Math.round(290 * densityK), 3.5);

    // Palmeiras nativas despontando no cume da Ilha Urubuqueçaba
    {
        const islandPalms = [];
        for (let k = 0; k < (quality.id === 'low' ? 6 : 13); k++) {
            const px = -374 + forest() * 22;
            const pz = 166 + forest() * 26;
            const py = urubu(px, pz);
            if (py > 4.2) {
                islandPalms.push({ x: px, y: py - 0.25, z: pz, rot: forest() * 6.28, scale: 0.78 + forest() * 0.32 });
            }
        }
        if (islandPalms.length) {
            root.add(instanceKit(createPalmKit({ kind: 'coco', seed: 19 }), islandPalms, { castShadow: false, receiveShadow: true }));
        }
    }

    // ---------- Fortaleza de Santo Amaro da Barra Grande (Guarujá) ----------
    {
        const white = pbr('plaster', { color: 0xf2eee4 });
        const tile = pbr('roofTile');
        const g = new THREE.Group();
        const wall = new THREE.Mesh(new THREE.CylinderGeometry(30, 34, 9, 7, 1, false, 0.4), white);
        wall.position.y = 3.5;
        wall.scale.z = 0.62;
        const house = new THREE.Mesh(new THREE.BoxGeometry(26, 5, 9), white);
        house.position.set(-2, 10.5, -2);
        const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 7.2, 3.4, 4, 1), tile);
        roof.rotation.y = Math.PI / 4;
        roof.scale.set(2.6, 1, 0.92);
        roof.position.set(-2, 14.6, -2);
        g.add(wall, house, roof);
        g.position.set(532, 0, 128);
        g.rotation.y = -0.5;
        root.add(g);
    }

    // ---------- navios fundeados na barra ----------
    const shipMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.56, metalness: 0.28, envMapIntensity: 1.0 });
    const rnd = seeded(5150);
    const fleet = [];
    const classes = [cargoShip('container', 3), cargoShip('bulk', 8)];
    const perClass = Math.ceil(quality.ships / 2);
    classes.forEach((cls, ci) => {
        const mesh = new THREE.InstancedMesh(cls.geometry, shipMat, perClass + (ci === 0 ? 1 : 0));
        mesh.frustumCulled = false;
        for (let i = 0; i < perClass; i++) {
            fleet.push({
                mesh, index: i, cls,
                x: (rnd() - 0.5) * 3600 + (ci ? 180 : -120),
                z: 900 + rnd() * 2300,
                yaw: Math.PI * (0.35 + rnd() * 0.5) * rnd.sign(),
                speed: 0, phase: rnd() * 6
            });
        }
        if (ci === 0) {
            fleet.push({ mesh, index: perClass, cls, x: 428, z: 900, yaw: Math.PI, speed: 4.2, phase: 1, transit: true });
        }
        root.add(mesh);
    });

    const lamp = new THREE.InstancedMesh(
        new THREE.SphereGeometry(1.4, 6, 5),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.9, 1.1) }),
        fleet.length * 3
    );
    lamp.frustumCulled = false;
    lamp.visible = false;
    root.add(lamp);

    // ---------- veleiros ----------
    const sailMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, side: THREE.DoubleSide });
    const sailCount = quality.id === 'low' ? 4 : 9;
    const sails = new THREE.InstancedMesh(sailboat(), sailMat, sailCount);
    sails.frustumCulled = false;
    sails.castShadow = true;
    const boats = [];
    for (let i = 0; i < sailCount; i++) {
        boats.push({
            x: -300 + rnd() * 700, z: 230 + rnd() * 380,
            yaw: rnd() * Math.PI * 2, speed: 1.2 + rnd() * 1.6, turn: (rnd() - 0.5) * 0.02, phase: rnd() * 6
        });
    }
    root.add(sails);

    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const pose = {};
    const v = new THREE.Vector3();
    const one = new THREE.Vector3(1, 1, 1);

    function update(t, dt, ocean, night) {
        for (const s of fleet) {
            if (s.transit) {
                s.z -= s.speed * dt;
                if (s.z < -520) s.z = 1500;
            }
            const roll = Math.sin(t * 0.35 + s.phase) * 0.012;
            const pitch = Math.sin(t * 0.27 + s.phase * 1.7) * 0.006;
            e.set(pitch, s.yaw, roll, 'YXZ');
            q.setFromEuler(e);
            v.set(s.x, Math.sin(t * 0.4 + s.phase) * 0.25, s.z);
            m.compose(v, q, one);
            s.mesh.setMatrixAt(s.index, m);
            s.mesh.instanceMatrix.needsUpdate = true;
        }
        lamp.visible = night > 0.3;
        if (lamp.visible) {
            let li = 0;
            for (const s of fleet) {
                const fx = Math.sin(s.yaw);
                const fz = Math.cos(s.yaw);
                const L = s.cls.L;
                for (const [along, h] of [[-0.36, s.cls.depth + 22], [0.44, s.cls.depth + 13], [-0.36, s.cls.depth + 12]]) {
                    v.set(s.x + fx * along * L, h, s.z + fz * along * L);
                    m.compose(v, q.identity(), one);
                    lamp.setMatrixAt(li++, m);
                }
            }
            lamp.instanceMatrix.needsUpdate = true;
        }
        boats.forEach((b, i) => {
            b.yaw += b.turn * dt * 6;
            b.x += Math.sin(b.yaw) * b.speed * dt;
            b.z += Math.cos(b.yaw) * b.speed * dt;
            if (b.z < 205 || b.z > 640 || b.x < -360 || b.x > 420) b.yaw += Math.PI * 0.6 * dt;
            ocean.floatAt(b.x, b.z, t, b.yaw, 3.5, 1.2, pose);
            const heel = Math.sin(b.yaw - 0.45) * (0.13 + 0.03 * Math.sin(t * 0.7 + b.phase));
            e.set(pose.pitch, b.yaw, heel + pose.roll * 0.8, 'YXZ');
            q.setFromEuler(e);
            v.set(b.x, pose.y, b.z);
            m.compose(v, q, one);
            sails.setMatrixAt(i, m);
        });
        sails.instanceMatrix.needsUpdate = true;
        return fleet.find((s) => s.transit);
    }

    return { root, update, fleet };
}

/**
 * Mobiliário urbano e de praia da orla de Santos:
 *   - Postes da avenida e globos do calçadão/passeio com halos atmosféricos e poças de luz à noite;
 *   - Bancos de madeira e ferro, lixeiras, relógios/termômetros digitais da orla (27°C);
 *   - Quiosques modernizados com forro amadeirado, mesas, ombrelones e iluminação quente;
 *   - Os 7 postos de salvamento numerados (placas fundidas em 1 único atlas → 1 draw call!) e boias;
 *   - Chuveiros nos acessos, guarda-sóis, cadeiras, cangas/esteiras e caixas térmicas na areia;
 *   - Traves de futebol e redes de vôlei/futevôlei (redes instanciadas em 1 draw call + fitas de quadra);
 *   - Abrigos de ônibus envidraçados.
 *
 * Otimização: `P` preserva malhas indexadas (~55 % menos vértices em todo o mobiliário e marcos).
 */
import * as THREE from 'three';
import { installLifebuoys } from '../../shared/gfx/lifebuoy.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { paint, seeded } from '../../shared/gfx/core.js';
import { ZONES, CANALS, LAND_Y, GARDEN_KEEPOUT, PLATFORMS, groundY, shoreline } from './config.js';
import { X_WEST, X_EAST, gardenPathA } from './terrain.js';

const strip = (g) => {
    for (const k of Object.keys(g.attributes)) {
        if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k);
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.index) {
        const count = g.attributes.position.count;
        const arr = count > 65535 ? new Uint32Array(count) : new Uint16Array(count);
        for (let i = 0; i < count; i++) arr[i] = i;
        g.setIndex(new THREE.BufferAttribute(arr, 1));
    }
    return g;
};

export const P = {
    box(w, h, d, x, y, z, color, ry = 0, rx = 0, rz = 0) {
        const g = new THREE.BoxGeometry(w, h, d);
        if (rx || ry || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
        g.translate(x, y, z);
        return paint(strip(g), color);
    },
    cyl(rt, rb, h, x, y, z, color, seg = 8, rx = 0, rz = 0) {
        const g = new THREE.CylinderGeometry(rt, rb, h, seg);
        if (rx || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz)));
        g.translate(x, y, z);
        return paint(strip(g), color);
    },
    sphere(r, x, y, z, color, sx = 1, sy = 1, sz = 1, ws = 10, hs = 7) {
        const g = new THREE.SphereGeometry(r, ws, hs);
        g.scale(sx, sy, sz);
        g.translate(x, y, z);
        return paint(strip(g), color);
    },
    tube(points, r, color, seg = 6) {
        const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
        return paint(strip(new THREE.TubeGeometry(curve, points.length * 4, r, seg, false)), color);
    },
    geo(g, color) {
        return paint(strip(g), color);
    },
    merge(parts) {
        const g = mergeGeometries(parts);
        parts.forEach((p) => p.dispose());
        return g;
    }
};

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

export function instances(geometry, material, list, { cast = true, receive = false, colors = false } = {}) {
    const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, list.length));
    mesh.count = list.length;
    const c = new THREE.Color();
    list.forEach((it, i) => {
        _e.set(it.rx || 0, it.ry || 0, it.rz || 0);
        _q.setFromEuler(_e);
        const sc = it.s ?? 1;
        _m.compose(_p.set(it.x, it.y, it.z), _q, _s.set(it.sx ?? sc, it.sy ?? sc, it.sz ?? sc));
        mesh.setMatrixAt(i, _m);
        if (colors) mesh.setColorAt(i, c.set(it.color ?? 0xffffff));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    mesh.computeBoundingSphere();
    return mesh;
}

let _propMat = null;
export function propMaterial() {
    if (!_propMat) {
        _propMat = new THREE.MeshStandardMaterial({
            vertexColors: true, roughness: 0.64, metalness: 0.1, envMapIntensity: 0.95
        });
    }
    return _propMat;
}

function signTexture(lines, { w = 256, h = 128, bg = '#1c5fa8', fg = '#ffffff', font = 'bold 54px Arial' } = {}) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.fillStyle = fg;
    g.font = font;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    lines.forEach((t, i) => g.fillText(t, w / 2, (h * (i + 0.5)) / lines.length + 2));
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
}
export { signTexture };

/** Atlas único para as placas dos 7 Postos de Salvamento → 1 draw call em vez de 7! */
function postosSignsMesh(postos) {
    const w = 256;
    const rowH = 96;
    const h = rowH * 8;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    g.fillStyle = '#185498';
    g.fillRect(0, 0, w, h);
    postos.forEach((p, i) => {
        const y0 = i * rowH;
        g.fillStyle = '#1a5ca6';
        g.fillRect(4, y0 + 4, w - 8, rowH - 8);
        g.strokeStyle = 'rgba(255,255,255,0.85)';
        g.lineWidth = 4;
        g.strokeRect(10, y0 + 10, w - 20, rowH - 20);
        g.fillStyle = '#ffffff';
        g.font = 'bold 48px Arial, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(`POSTO ${p.id}`, w / 2, y0 + rowH / 2 + 2);
    });
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;

    const geos = postos.map((p, i) => {
        const vTop = 1 - (i * rowH) / h;
        const vBot = 1 - ((i + 1) * rowH) / h;
        const pl = new THREE.PlaneGeometry(2.6, 1.0);
        pl.translate(p.x + 1.9, LAND_Y + 4.4, p.z + 1.53);
        const uv = pl.attributes.uv;
        for (let k = 0; k < uv.count; k++) {
            uv.setY(k, uv.getY(k) > 0.5 ? vTop - 0.002 : vBot + 0.002);
        }
        return pl;
    });
    const merged = mergeGeometries(geos);
    geos.forEach((pl) => pl.dispose());
    return new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 }));
}

function glowTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 2, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.32, 'rgba(255,244,218,0.45)');
    gr.addColorStop(1, 'rgba(255,235,190,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
}

function netTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    g.clearRect(0, 0, 64, 64);
    g.strokeStyle = 'rgba(245,245,240,0.95)';
    g.lineWidth = 3;
    g.strokeRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
}

export function postoSpots() {
    return [-271, -186, -138, -68, 18, 108, 199].map((x, i) => ({ x, z: 36.8, id: i + 1 }));
}

export const KIOSK_Z = 33.4;
export function kioskSpots(openings = []) {
    const inCanal = (x, m) => CANALS.some((c) => Math.abs(x - c.x) < c.width / 2 + m);
    const out = [];
    for (let x = -330; x < X_EAST - 20; x += 49) {
        let kx = x;
        if (inCanal(kx, 10) || openings.some((o) => Math.abs(o - kx) < 5)) kx += 13;
        if (inCanal(kx, 10) || postoSpots().some((p) => Math.abs(kx - p.x) < 11)) continue;
        if (GARDEN_KEEPOUT.some((k) => (k.r ? Math.abs(kx - k.x) < k.r + 9 : kx > k.x0 - 9 && kx < k.x1 + 9))) continue;
        out.push(kx);
    }
    return out;
}

export function createProps(quality, terrain) {
    const root = new THREE.Group();
    root.name = 'props';
    const rnd = seeded(0xb0a7);
    const mat = propMaterial();
    const inCanal = (x, m = 2) => CANALS.some((c) => Math.abs(x - c.x) < c.width / 2 + m);
    const openings = terrain?.openings || [];
    const nearOpening = (x, m = 3) => openings.some((o) => Math.abs(o - x) < m);

    const DARK = 0x2a2e33;
    const WOOD = 0x8a5a34;
    const WHITE = 0xf1eee6;

    // ---------- postes da avenida e luminárias coloniais/globos do passeio ----------
    const avenuePole = P.merge([
        P.cyl(0.085, 0.15, 9.2, 0, 4.6, 0, DARK, 8),
        P.cyl(0.2, 0.24, 0.5, 0, 0.25, 0, DARK, 8),
        P.tube([[0, 8.6, 0], [0, 9.4, 0.5], [0, 9.6, 1.8], [0, 9.5, 3.0]], 0.052, DARK),
        P.tube([[0, 8.6, 0], [0, 9.4, -0.5], [0, 9.6, -1.8], [0, 9.5, -3.0]], 0.052, DARK),
        P.box(0.34, 0.11, 0.85, 0, 9.44, 3.25, 0x3a3f45),
        P.box(0.34, 0.11, 0.85, 0, 9.44, -3.25, 0x3a3f45)
    ]);
    const walkPole = P.merge([
        P.cyl(0.052, 0.085, 4.1, 0, 2.05, 0, DARK, 8),
        P.cyl(0.13, 0.17, 0.48, 0, 0.24, 0, DARK, 8),
        P.cyl(0.19, 0.06, 0.16, 0, 4.16, 0, DARK, 10),
        P.cyl(0.02, 0.25, 0.14, 0, 4.66, 0, DARK, 10)
    ]);
    const avenue = [];
    const walk = [];
    const bulbs = [];
    const halos = [];
    const pools = [];
    for (let x = X_WEST + 10; x < X_EAST - 4; x += 30) {
        const z = (ZONES.median[0] + ZONES.median[1]) / 2;
        avenue.push({ x, y: LAND_Y, z });
        for (const s of [-1, 1]) {
            bulbs.push({ x, y: LAND_Y + 9.34, z: z + s * 3.25, sx: 0.3, sy: 0.07, sz: 0.74 });
            halos.push({ x, y: LAND_Y + 9.25, z: z + s * 3.25, s: 2.3 });
            pools.push({ x, y: LAND_Y - 0.11, z: z + s * 5.2, s: 13.5 });
        }
    }
    const walkStep = quality.id === 'low' ? 30 : 21;
    for (let x = X_WEST + 6; x < X_EAST - 3; x += walkStep) {
        for (const z of [ZONES.bike[1] + 0.2, ZONES.promenade[1] - 0.6]) {
            if (inCanal(x, 1.2)) continue;
            const px = x + (z > 20 ? walkStep / 2 : 0);
            if (px > X_EAST - 3 || inCanal(px, 1.2)) continue;
            walk.push({ x: px, y: LAND_Y, z });
            bulbs.push({ x: px, y: LAND_Y + 4.42, z, sx: 0.19, sy: 0.19, sz: 0.19 });
            halos.push({ x: px, y: LAND_Y + 4.42, z, s: 1.55 });
            pools.push({ x, y: LAND_Y + 0.06, z, s: 8.8 });
        }
    }
    root.add(instances(avenuePole, mat, avenue), instances(walkPole, mat, walk));
    const bulbMat = new THREE.MeshStandardMaterial({ color: 0xfff5de, emissive: 0xffd9a0, emissiveIntensity: 0.06, roughness: 0.35 });
    root.add(instances(new THREE.SphereGeometry(1, 10, 8), bulbMat, bulbs, { cast: false }));

    const glowTex = glowTexture();
    const poolGeo = new THREE.PlaneGeometry(1, 1);
    poolGeo.rotateX(-Math.PI / 2);
    const poolMat = new THREE.MeshBasicMaterial({
        map: glowTex, color: 0xffb264, transparent: true, opacity: 0, depthWrite: false,
        blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4
    });

    // Halos atmosféricos suaves ao redor das luminárias acesas à noite (billboard no shader, 1 draw call!)
    const haloMat = new THREE.MeshBasicMaterial({
        map: glowTex, color: 0xffcb88, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending
    });
    haloMat.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `
            vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
            vec3 camUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
            vec3 transformed = camRight * position.x + camUp * position.y;
        `);
    };
    haloMat.customProgramCacheKey = () => 'orlaLampHalo';
    const haloMesh = instances(new THREE.PlaneGeometry(1, 1), haloMat, halos, { cast: false });
    haloMesh.frustumCulled = false;
    haloMesh.visible = false;
    haloMesh.renderOrder = 10;
    root.add(haloMesh);

    // ---------- relógios / termômetros digitais clássicos da orla de Santos ----------
    {
        const totems = [-142, -44, 52, 146, 236].filter((x) => !inCanal(x, 6)).map((x) => ({ x, y: LAND_Y, z: ZONES.bike[1] + 0.35 }));
        const totemGeo = P.merge([
            P.cyl(0.08, 0.1, 2.7, 0, 1.35, 0, DARK, 8),
            P.box(0.96, 0.56, 0.14, 0, 2.95, 0, 0x1e242a),
            P.box(1.02, 0.08, 0.18, 0, 3.26, 0, 0x185494)
        ]);
        root.add(instances(totemGeo, mat, totems));
        const ledTex = signTexture(['27°C · SANTOS'], { w: 256, h: 96, bg: '#10161a', fg: '#ffb844', font: 'bold 34px monospace' });
        const ledMat = new THREE.MeshStandardMaterial({ map: ledTex, emissiveMap: ledTex, emissive: 0xffb844, emissiveIntensity: 0.9, roughness: 0.3 });
        const ledGeo = mergeGeometries([
            new THREE.PlaneGeometry(0.86, 0.42).translate(0, 2.95, 0.075),
            new THREE.PlaneGeometry(0.86, 0.42).rotateY(Math.PI).translate(0, 2.95, -0.075)
        ]);
        root.add(instances(ledGeo, ledMat, totems, { cast: false }));
    }

    // ---------- bancos e lixeiras ----------
    const benchParts = [];
    for (const s of [-0.75, 0.75]) {
        benchParts.push(P.box(0.07, 0.44, 0.5, s, 0.22, 0, DARK), P.box(0.07, 0.5, 0.06, s, 0.66, -0.24, DARK, 0, -0.2));
    }
    for (let k = 0; k < 4; k++) benchParts.push(P.box(1.8, 0.035, 0.1, 0, 0.46, -0.17 + k * 0.125, WOOD));
    for (let k = 0; k < 3; k++) benchParts.push(P.box(1.8, 0.1, 0.035, 0, 0.6 + k * 0.13, -0.25 - k * 0.026, WOOD));
    const benchGeo = P.merge(benchParts);
    const benches = [];
    const bins = [];
    for (let x = X_WEST + 9; x < X_EAST - 4; x += 14) {
        if (inCanal(x, 3)) continue;
        if (!terrain.crossings.some((c) => Math.abs(c - x) < 3)) benches.push({ x, y: LAND_Y, z: ZONES.walk[0] + 0.7, ry: 0 });
        if (!nearOpening(x + 7, 3)) benches.push({ x: x + 7, y: LAND_Y, z: ZONES.promenade[0] + 0.8, ry: 0 });
        if (Math.floor(x / 14) % 3 === 0) {
            const bx = x + 3.5;
            benches.push({ x: bx, y: LAND_Y, z: gardenPathA(bx) - 1.9, ry: 0 });
        }
        if (Math.floor(x / 14) % 2 === 0) bins.push({ x: x + 1.6, y: LAND_Y, z: ZONES.walk[0] + 0.6 });
    }
    root.add(instances(benchGeo, mat, benches, { receive: true }));
    const binGeo = P.merge([
        P.cyl(0.24, 0.2, 0.7, 0, 0.55, 0, 0x2b6a48, 10),
        P.cyl(0.04, 0.04, 0.5, 0, 0.25, 0, DARK, 6),
        P.cyl(0.26, 0.26, 0.04, 0, 0.91, 0, DARK, 10)
    ]);
    root.add(instances(binGeo, mat, bins));

    // ---------- quiosques modernizados da orla ----------
    const kioskParts = [];
    const hex = (r, h, y, color, seg = 6) => {
        const g = new THREE.CylinderGeometry(r, r, h, seg);
        g.rotateY(Math.PI / 6);
        g.translate(0, y, 0);
        return paint(strip(g), color);
    };
    kioskParts.push(hex(7.4, 0.07, 0.04, 0xd8d2c4, 12));
    kioskParts.push(hex(2.5, 1.05, 0.525, WHITE));
    kioskParts.push(hex(2.58, 0.07, 1.08, 0x724e2f));
    kioskParts.push(hex(2.2, 1.35, 1.75, 0x1e252c));
    kioskParts.push(hex(2.5, 0.48, 2.68, 0x2f6b56)); // faixa verde-costeira santista
    kioskParts.push(hex(4.45, 0.09, 2.94, 0x825634)); // forro amadeirado sob o beiral
    kioskParts.push(hex(4.5, 0.14, 3.06, WHITE));
    kioskParts.push(hex(1.2, 0.45, 3.34, 0xcfd2d4));
    for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        kioskParts.push(P.cyl(0.075, 0.075, 3.0, Math.cos(a) * 2.5, 1.5, Math.sin(a) * 2.5, 0x424a50, 6));
    }
    const tableSet = (tx, tz, color) => {
        const parts = [
            P.cyl(0.46, 0.46, 0.04, tx, 0.74, tz, 0xebe8e0, 12),
            P.cyl(0.04, 0.04, 0.74, tx, 0.37, tz, DARK, 6),
            P.cyl(0.025, 0.025, 2.5, tx, 1.25, tz, 0xd8d8d8, 6),
            P.cyl(0.06, 1.58, 0.48, tx, 2.42, tz, color, 10)
        ];
        for (let c = 0; c < 4; c++) {
            const a = (c / 4) * Math.PI * 2 + 0.6;
            const cx = tx + Math.cos(a) * 0.8;
            const cz = tz + Math.sin(a) * 0.8;
            parts.push(
                P.box(0.4, 0.04, 0.4, cx, 0.45, cz, 0xf4f1ea, -a),
                P.box(0.4, 0.42, 0.04, cx + Math.cos(a) * 0.19, 0.68, cz + Math.sin(a) * 0.19, 0xf4f1ea, -a + Math.PI / 2),
                P.cyl(0.02, 0.02, 0.45, cx, 0.225, cz, 0xd0d0d0, 5)
            );
        }
        return parts;
    };
    kioskParts.push(
        ...tableSet(4.4, 2.6, 0xe8c648),
        ...tableSet(-4.4, 2.4, 0xd6483a),
        ...tableSet(4.6, -1.2, 0x2b7ab2),
        ...tableSet(-4.5, -1.4, 0x2e8562)
    );
    const kioskGeo = P.merge(kioskParts);
    const kiosks = kioskSpots(openings).map((kx) => ({ x: kx, y: LAND_Y, z: KIOSK_Z, ry: rnd() * 0.4 }));
    root.add(instances(kioskGeo, mat, kiosks, { receive: true }));
    const kioskGlow = new THREE.MeshStandardMaterial({ color: 0x38281c, emissive: 0xffc878, emissiveIntensity: 0, roughness: 0.55 });
    const glowGeo = new THREE.CylinderGeometry(2.3, 2.3, 0.24, 6);
    glowGeo.rotateY(Math.PI / 6);
    root.add(instances(glowGeo, kioskGlow, kiosks.map((k) => ({ ...k, y: LAND_Y + 2.32 })), { cast: false }));
    for (const k of kiosks) pools.push({ x: k.x, y: LAND_Y + 0.06, z: k.z, s: 15.5 });

    // ---------- postos de salvamento (1–7) ----------
    const postoGeo = P.merge([
        P.box(7.5, 2.9, 4.6, 0, 1.45, 0, WHITE),
        P.box(7.54, 0.36, 4.64, 0, 0.23, 0, 0x164f8b),
        P.box(7.54, 0.08, 4.64, 0, 0.51, 0, 0x298aac),
        P.box(7.54, 0.07, 4.64, 0, 2.56, 0, 0x164f8b),
        P.box(0.42, 0.07, 0.13, 0.48, 1.95, 2.34, 0x343a42),
        P.box(1.08, 0.09, 0.56, 2.2, 2.16, 2.5, 0x1c5fa8),
        P.box(0.055, 0.31, 0.07, 2.56, 1.05, 2.39, 0xc2a972),
        P.box(1.75, 0.08, 0.32, -1.6, 1.22, 2.39, 0xb7bab6),
        ...[-2.4, -1.6, -0.8].map((x) => P.box(0.055, 0.92, 0.08, x, 1.7, 2.36, WHITE)),
        ...[-2.47, -1.94, -1.4, -0.86, -0.33].map((x) => P.box(0.065, 1.14, 0.07, x, 4.6, 1.57, WHITE)),
        P.box(7.9, 0.22, 5.0, 0, 3.0, 0, 0x1c5fa8),
        P.box(3.2, 2.5, 3.0, -1.4, 4.35, 0, WHITE),
        P.box(3.8, 0.2, 3.6, -1.4, 5.7, 0, 0x1c5fa8),
        P.box(2.2, 1.1, 0.08, -1.4, 4.6, 1.52, 0x1b2a36),
        P.box(1.0, 2.0, 0.08, 2.2, 1.0, 2.31, 0x1b2a36),
        P.box(1.6, 0.9, 0.08, -1.6, 1.7, 2.31, 0x1b2a36),
        P.cyl(0.05, 0.05, 3.2, 3.3, 4.6, 1.9, 0xd8d8d8, 6),
        P.box(0.9, 0.55, 0.03, 3.78, 5.85, 1.9, 0xd8281e),
        ...[-3.6, -1.2, 1.2, 3.6].map((px) => P.cyl(0.035, 0.035, 1.0, px, 3.6, 2.4, 0xd8d8d8, 5)),
        P.box(7.6, 0.05, 0.05, 0, 4.1, 2.4, 0xd8d8d8),
        P.box(7.6, 0.05, 0.05, 0, 3.6, 2.4, 0xd8d8d8)
    ]);
    const postos = postoSpots().map((p) => ({ ...p, y: LAND_Y, ry: 0 }));
    root.add(instances(postoGeo, mat, postos, { receive: true }));
    installLifebuoys(root, postos.map((p) => [p.x + 0.48, LAND_Y + 1.53, p.z + 2.43]), quality.id === 'low');
    root.add(postosSignsMesh(postos));

    // ---------- chuveiros nos acessos ----------
    const showerGeo = P.merge([
        P.cyl(0.05, 0.05, 2.4, 0, 1.2, 0, 0xc8cdd0, 6),
        P.tube([[0, 2.3, 0], [0, 2.5, 0.2], [0, 2.4, 0.45]], 0.03, 0xc8cdd0),
        P.cyl(0.09, 0.05, 0.06, 0, 2.36, 0.47, 0xc8cdd0, 8),
        P.cyl(0.55, 0.6, 0.06, 0, 0.03, 0.2, 0x9a9c98, 12)
    ]);
    root.add(instances(showerGeo, mat, openings.map((x) => ({ x: x + 2.5, y: groundY(x, ZONES.sandTop + 1), z: ZONES.sandTop + 1, ry: Math.PI }))));

    // ---------- areia: guarda-sóis, cadeiras, cangas e coolers ----------
    const canopy = new THREE.ConeGeometry(1.32, 0.46, 12, 2, true);
    canopy.translate(0, 2.02, 0);
    const umbrellaGeo = P.merge([P.geo(canopy, 0xffffff), P.cyl(1.32, 1.33, 0.105, 0, 1.74, 0, 0xffffff, 12)]);
    const ribs = [P.cyl(0.024, 0.024, 2.37, 0, 1.12, 0, WHITE, 6)];
    for (let k = 0; k < 12; k += 2) {
        const vertex = (a) => [1.32 * Math.sin(a), 1.799, 1.32 * Math.cos(a)];
        const face = new THREE.BufferGeometry();
        face.setAttribute('position', new THREE.Float32BufferAttribute([
            0, 2.259, 0, ...vertex(k * Math.PI / 6), ...vertex((k + 1) * Math.PI / 6)
        ], 3));
        face.computeVertexNormals();
        ribs.push(P.geo(face, WHITE));
    }
    const chairGeo = P.merge([
        P.box(0.5, 0.03, 0.5, 0, 0.26, 0, 0xffffff, 0, -0.12),
        P.box(0.5, 0.6, 0.03, 0, 0.55, -0.3, 0xffffff, 0, -0.42),
        P.box(0.03, 0.3, 0.03, -0.24, 0.13, 0.2, 0xb8c0c6),
        P.box(0.03, 0.3, 0.03, 0.24, 0.13, 0.2, 0xb8c0c6),
        P.box(0.03, 0.3, 0.03, -0.24, 0.13, -0.2, 0xb8c0c6),
        P.box(0.03, 0.3, 0.03, 0.24, 0.13, -0.2, 0xb8c0c6)
    ]);
    // Canga listrada estendida na areia + caixa térmica pequena ao lado
    const towelGeo = P.merge([
        P.box(0.86, 0.018, 1.62, 0, 0.015, 0, 0xffffff),
        P.box(0.87, 0.02, 0.12, 0, 0.016, 0.64, 0xf6f3ec),
        P.box(0.87, 0.02, 0.12, 0, 0.016, -0.64, 0xf6f3ec)
    ]);

    const UMB = [0xdc3a38, 0xefc032, 0x287bc8, 0x289e6c, 0xec7824, 0xf4f1ea, 0xd24c92, 0x1d5ca4];
    const umbrellas = [];
    const chairs = [];
    const towels = [];
    const beachSpots = [];
    let guard = 0;
    while (umbrellas.length < quality.beachSets && guard++ < quality.beachSets * 8) {
        const x = -335 + rnd() * 670;
        const z = 58 + Math.pow(rnd(), 0.8) * 42;
        if (z > shoreline(x) - 6.5 || inCanal(x, 5) || PLATFORMS.some((pl) => x > pl.x0 - 3 && x < pl.x1 + 3)) continue;
        if (beachSpots.some((b) => Math.hypot(b.x - x, b.z - z) < 4.3)) continue;
        const y = groundY(x, z);
        const color = rnd.pick(UMB);
        beachSpots.push({ x, z });
        umbrellas.push({ x, y, z, ry: rnd() * 6, rz: (rnd() - 0.5) * 0.18, color, s: 0.95 + rnd() * 0.2 });
        const n = 1 + Math.floor(rnd() * 3);
        for (let k = 0; k < n; k++) {
            const offset = k - (n - 1) / 2;
            const cx = x + offset * 0.95;
            const cz = z + 0.86 - Math.abs(offset) * 0.3 + rnd() * 0.22;
            chairs.push({ x: cx, y: groundY(cx, cz), z: cz, ry: -offset * 0.46, color: rnd.pick(UMB) });
        }
        if (rnd() < 0.58) {
            const tx = x + (rnd() < 0.5 ? -1.45 : 1.45);
            const tz = z + 0.5 + rnd() * 0.8;
            if (tz < shoreline(tx) - 5) {
                towels.push({ x: tx, y: groundY(tx, tz), z: tz, ry: (rnd() - 0.5) * 0.5, rx: 0.028, color: rnd.pick(UMB) });
            }
        }
    }
    const tintMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide });
    root.add(
        instances(umbrellaGeo, tintMat, umbrellas, { colors: true, receive: true }),
        instances(P.merge(ribs), tintMat, umbrellas, { cast: false }),
        instances(chairGeo, tintMat, chairs, { colors: true, receive: true }),
        instances(towelGeo, tintMat, towels, { cast: false, colors: true, receive: true })
    );

    // ---------- traves e redes de vôlei/futevôlei (instanciadas em 1 draw call!) ----------
    const goalGeo = P.merge([
        P.cyl(0.05, 0.05, 2.2, -2.5, 1.1, 0, WHITE, 6),
        P.cyl(0.05, 0.05, 2.2, 2.5, 1.1, 0, WHITE, 6),
        P.cyl(0.05, 0.05, 5.1, 0, 2.2, 0, WHITE, 6, 0, Math.PI / 2)
    ]);
    const goals = [];
    const nets = [];
    for (let x = -300; x < 200; x += 62) {
        if (inCanal(x, 34)) continue;
        const z = 74 + rnd() * 8;
        goals.push({ x: x - 16, y: groundY(x - 16, z), z, ry: Math.PI / 2 }, { x: x + 16, y: groundY(x + 16, z), z, ry: Math.PI / 2 });
        nets.push({ x: x + 6 + rnd() * 10, z: 60 + rnd() * 4 });
    }
    root.add(instances(goalGeo, mat, goals));
    const netTex = netTexture();
    netTex.repeat.set(40, 5);
    const netMat = new THREE.MeshStandardMaterial({ map: netTex, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.9 });
    const netPlane = new THREE.PlaneGeometry(9, 1);
    netPlane.rotateY(Math.PI / 2);
    root.add(instances(netPlane, netMat, nets.map((n) => ({ x: n.x, y: groundY(n.x, n.z) + 1.95, z: n.z })), { cast: false }));

    const courtPoleGeo = P.merge([
        P.cyl(0.05, 0.05, 2.5, 0, 1.25, 0, 0xf2d24a, 6)
    ]);
    root.add(instances(courtPoleGeo, mat,
        nets.flatMap((n) => [{ x: n.x, y: groundY(n.x, n.z - 4.5), z: n.z - 4.5 }, { x: n.x, y: groundY(n.x, n.z + 4.5), z: n.z + 4.5 }])));

    // ---------- abrigos de ônibus ----------
    const stopGeo = P.merge([
        P.box(4.2, 0.1, 1.6, 0, 2.5, 0, 0x2f3a44),
        P.box(4.0, 1.9, 0.05, 0, 1.45, -0.7, 0x7fa0aa),
        P.cyl(0.05, 0.05, 2.5, -2.0, 1.25, -0.7, DARK, 6),
        P.cyl(0.05, 0.05, 2.5, 2.0, 1.25, -0.7, DARK, 6),
        P.box(3.0, 0.06, 0.4, 0, 0.5, -0.4, WOOD)
    ]);
    const stops = [];
    for (let x = -300; x < 330; x += 96) {
        if (!inCanal(x, 16) && Math.abs(x - 86) > 12) {
            stops.push(
                { x, y: LAND_Y, z: ZONES.cityWalk[1] - 0.9, ry: 0 },
                { x: x + 40, y: LAND_Y, z: ZONES.walk[0] + 0.3, ry: Math.PI }
            );
        }
    }
    root.add(instances(stopGeo, mat, stops.filter((s) => !inCanal(s.x, 14))));

    // Poças de luz noturnas
    const poolFinal = instances(poolGeo, poolMat, pools, { cast: false });
    poolFinal.renderOrder = 3;
    poolFinal.visible = false;
    root.add(poolFinal);

    return {
        root,
        benches,
        chairs,
        kiosks,
        postos,
        beachSpots,
        bins,
        poles: [...walk, ...avenue],
        update() {},
        setNight(k) {
            bulbMat.emissiveIntensity = 0.06 + k * 9.5;
            kioskGlow.emissiveIntensity = k * 3.4;
            poolMat.opacity = k * 0.48;
            poolFinal.visible = k > 0.03;
            haloMat.opacity = k * 0.44;
            haloMesh.visible = k > 0.05;
        }
    };
}

/**
 * Gente no mar além da arrebentação: caiaques, pranchas de stand up, canoas havaianas de
 * seis remadores e surfistas. As distâncias são estimativa pelas fotos da orla.
 *
 *   anel        a frota vive a ±RING m do foco e reaparece na outra ponta quando sai dele;
 *   faixa       distância da linha d'água (m): surfe 12–44 · stand up 30–90 ·
 *               caiaque 40–150 · canoa 120–230;
 *   velocidade  stand up 1,0–1,5 m/s · caiaque 1,5–2,3 · canoa 3,2–3,9;
 *   remada      ângulo(t) = A · sin(ω · t + fase), aplicada no vertex shader só ao tronco, aos
 *               braços e ao remo (`aStroke`: peso no eixo z, peso no eixo x, altura do pivô);
 *   onda        o surfista espera deitado atrás da arrebentação, sobe numa crista de surf.js, corre
 *               com ela até o raso, na diagonal da parede, e volta remando em 16 a 30 s.
 * No José Menino (canal 1 para oeste), onde fica o pico do Quebra-Mar, todos surfam; no resto
 * da orla só um em cada três entra na água.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded, lerp, smoothstep } from '../../shared/gfx/core.js';
import { CANALS, PLATFORMS, WALK_WEST, hasSand, seaDepth, shoreline, warpZ, warpSlope } from './config.js';
import { P } from './props.js';
import { crestDepth, nextCrest, peakAt, waveAt, zAt } from './surf.js';

const RING = 480;
const SKIN = [0x9a6a48, 0xc08a62, 0x6b4530];
const mod = (v, n) => ((v % n) + n) % n;

/** Junta peças em {geo, tint, stroke}: `tint` recebe a cor do casco de cada instância. */
function rig(list) {
    const parts = list.map(({ g, tint = 0, stroke = [0, 0, 0] }) => {
        const n = g.attributes.position.count;
        const a = new Float32Array(n * 4);
        for (let i = 0; i < n; i++) a.set([tint, ...stroke], i * 4);
        g.setAttribute('aRig', new THREE.BufferAttribute(a, 4));
        return g;
    });
    const merged = mergeGeometries(parts);
    parts.forEach((g) => g.dispose());
    return merged;
}

/** Casco fino de seção oval, bicudo nas duas pontas, ao longo de z. */
export function hull(length, beam, depth, y, color, rocker = 0.12, seg = 12) {
    const g = new THREE.SphereGeometry(1, seg, 14);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
        const z = p.getZ(i);
        const slim = Math.pow(Math.max(0, 1 - z * z), 0.18);
        p.setXYZ(i, p.getX(i) * beam * 0.5 * slim, p.getY(i) * depth * 0.5 + rocker * z * z * z * z, z * length * 0.5);
    }
    g.computeVertexNormals();
    return P.geo(g.translate(0, y, 0), color);
}

function limb(a, b, r, color) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const g = new THREE.CylinderGeometry(r * 0.88, r, d.length(), 6, 1);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    return P.geo(g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), color);
}

/** Tronco, cabeça e braços até as mãos `hl` e `hr`; `y` é o quadril e `lean` empurra o peito em z. */
function torso(z, y, skin, shirt, hl, hr, stroke, { lean = 0.06, cap = 0 } = {}) {
    const s = y + 0.46;
    const list = [
        P.sphere(1, 0, y + 0.1, z, shirt, 0.17, 0.16, 0.13, 10, 7),
        P.sphere(1, 0, y + 0.32, z + lean, shirt, 0.2, 0.24, 0.13, 10, 8),
        P.cyl(0.05, 0.06, 0.12, 0, y + 0.57, z + lean, skin, 8),
        P.sphere(1, 0, y + 0.72, z + lean + 0.02, skin, 0.09, 0.125, 0.105, 10, 8),
        P.sphere(1, 0, y + 0.755, z + lean - 0.005, cap || 0x1d1612, 0.1, 0.11, 0.115, 10, 7)
    ];
    if (cap) list.push(P.box(0.15, 0.015, 0.12, 0, y + 0.77, z + lean + 0.14, cap));
    for (const [side, hand] of [[1, hl], [-1, hr]]) {
        const elbow = [side * 0.3 + hand[0] * 0.25, (s + hand[1]) / 2 - 0.05, (z + lean + hand[2]) / 2];
        list.push(limb([side * 0.2, s, z + lean], elbow, 0.045, skin), limb(elbow, hand, 0.037, skin), P.sphere(0.05, ...hand, skin, 1, 1, 1, 6, 5));
    }
    return list.map((g) => ({ g, stroke }));
}

/** Pernas do quadril ao pé: [quadril, joelho, pé] por lado. */
function legs(chains, skin, shorts) {
    return chains.flatMap(([hip, knee, foot]) => {
        const mid = hip.map((v, i) => lerp(v, knee[i], 0.6));
        return [limb(hip, mid, 0.085, shorts), limb(mid, knee, 0.062, skin), limb(knee, foot, 0.048, skin),
            P.sphere(1, foot[0], foot[1] - 0.01, foot[2] + 0.06, skin, 0.05, 0.035, 0.12, 6, 5)].map((g) => ({ g }));
    });
}

function kayak() {
    const stroke = [0.55, 0, 0.62];
    const paddle = [P.cyl(0.017, 0.017, 2.15, 0, 0.62, 0.5, 0x20262b, 6, 0, Math.PI / 2)];
    for (const s of [-1, 1]) paddle.push(P.sphere(1, s * 1.15, 0.62, 0.5, 0xf2c230, 0.21, 0.085, 0.02, 8, 5));
    return rig([
        { g: hull(3.7, 0.74, 0.34, 0.06, 0xffffff), tint: 1 },
        { g: hull(3.2, 0.5, 0.1, 0.2, 0xe8e6e0, 0.1) },
        { g: P.box(0.42, 0.3, 0.07, 0, 0.36, -0.36, 0x23282d, 0, 0.2) },
        ...legs([[[0.1, 0.26, 0], [0.17, 0.46, 0.5], [0.13, 0.2, 0.98]], [[-0.1, 0.26, 0], [-0.17, 0.46, 0.5], [-0.13, 0.2, 0.98]]], SKIN[1], 0x1f3a63),
        ...torso(-0.06, 0.24, SKIN[1], 0xe4622a, [0.36, 0.62, 0.48], [-0.36, 0.62, 0.48], stroke, { cap: 0xf3f0e8 }),
        ...paddle.map((g) => ({ g, stroke }))
    ]);
}

function standUp() {
    const stroke = [0.12, 0.3, 1.15];
    return rig([
        { g: hull(3.2, 0.82, 0.13, 0.06, 0xffffff, 0.1), tint: 1 },
        { g: P.box(0.5, 0.012, 1.7, 0, 0.13, -0.1, 0x2c3338) },
        ...legs([[[0.09, 0.98, 0], [0.18, 0.55, 0.1], [0.2, 0.17, -0.02]], [[-0.09, 0.98, 0], [-0.18, 0.55, 0.1], [-0.2, 0.17, -0.02]]], SKIN[0], 0x20262e),
        ...torso(0, 0.96, SKIN[0], 0x2c7fb8, [0.22, 1.62, 0.34], [0.34, 1.12, 0.36], stroke, { lean: 0.1 }),
        { g: limb([0.2, 1.72, 0.32], [0.5, 0.08, 0.5], 0.016, 0x23282d), stroke },
        { g: P.sphere(1, 0.52, -0.06, 0.51, 0xf2c230, 0.1, 0.22, 0.02, 8, 5), stroke }
    ]);
}

function outrigger() {
    const list = [
        { g: hull(12.8, 0.56, 0.6, 0.16, 0xffffff, 0.34, 14), tint: 1 },
        { g: hull(5, 0.26, 0.26, 0.06, 0xffffff, 0.2, 8).translate(1.75, 0, 0.2), tint: 1 }
    ];
    for (const z of [-1.3, 1.6]) list.push({ g: P.tube([[-0.25, 0.5, z], [0.6, 0.72, z], [1.35, 0.5, z], [1.75, 0.14, z]], 0.04, 0x8a5a34) });
    const shirts = [0xf4f1ea, 0xd8322a, 0xf4f1ea, 0xd8322a, 0xf4f1ea, 0xd8322a];
    for (let k = 0; k < 6; k++) {
        const z = 3.4 - k * 1.4;
        const side = k % 2 ? 1 : -1;
        const stroke = [0, 0.34, 0.6];
        // o pivô do giro em x é local a cada remador: a mão acompanha o quadril dele
        const body = [
            ...legs([[[0.1, 0.34, z], [0.13, 0.5, z + 0.42], [0.12, 0.2, z + 0.62]], [[-0.1, 0.34, z], [-0.13, 0.5, z + 0.42], [-0.12, 0.2, z + 0.62]]], SKIN[k % 3], 0x1d232a),
            ...torso(z, 0.32, SKIN[k % 3], shirts[k], side > 0 ? [0.42, 0.44, z + 0.42] : [0.2, 0.98, z + 0.36], side > 0 ? [-0.2, 0.98, z + 0.36] : [-0.42, 0.44, z + 0.42], [0, 0, 0], { lean: 0.12, cap: k % 3 ? 0 : 0xf4f1ea }),
            { g: limb([side * 0.12, 1.02, z + 0.36], [side * 0.56, 0.02, z + 0.46], 0.015, 0x2a2f34), stroke: [0.1 * side, 0, stroke[2]] },
            { g: P.sphere(1, side * 0.58, -0.1, z + 0.47, 0x20262b, 0.11, 0.2, 0.02, 8, 5), stroke: [0.1 * side, 0, stroke[2]] }
        ];
        list.push(...body);
    }
    return rig(list);
}

const board = (y) => ({ g: hull(1.95, 0.52, 0.07, y, 0xffffff, 0.12), tint: 1 });

function surferUp() {
    return rig([
        board(0.05),
        ...legs([[[0, 0.78, 0.09], [0.16, 0.52, 0.34], [0, 0.12, 0.42]], [[0, 0.78, -0.09], [0.16, 0.5, -0.24], [0, 0.12, -0.36]]], 0x15181b, 0x15181b),
        ...torso(0, 0.74, SKIN[1], 0x15181b, [0.5, 1.2, 0.36], [-0.46, 1.24, -0.34], [0.12, 0, 0.8], { lean: 0.14 })
    ]);
}

function surferProne() {
    return rig([
        board(0.05),
        { g: P.sphere(1, 0, 0.2, 0.16, 0x15181b, 0.2, 0.13, 0.32, 10, 7) },
        { g: P.sphere(1, 0, 0.18, -0.18, 0x15181b, 0.17, 0.12, 0.24, 10, 7) },
        { g: P.sphere(1, 0, 0.42, 0.55, SKIN[1], 0.09, 0.115, 0.11, 10, 8) },
        { g: P.sphere(1, 0, 0.455, 0.52, 0x1d1612, 0.1, 0.1, 0.115, 10, 7) },
        ...[1, -1].flatMap((s) => [
            { g: limb([s * 0.08, 0.17, -0.3], [s * 0.1, 0.13, -1.15], 0.06, 0x15181b) },
            { g: limb([s * 0.19, 0.24, 0.34], [s * 0.42, 0.05, 0.62], 0.045, 0x15181b), stroke: [0.32, 0, 0.2] }
        ])
    ]);
}

let craftMat = null;
const uRow = { value: 0 };
function craftMaterial() {
    if (craftMat) return craftMat;
    craftMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0 });
    craftMat.name = 'orlaNautica';
    craftMat.onBeforeCompile = (sh) => {
        sh.uniforms.uRow = uRow;
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nattribute vec4 aRig;\nattribute vec3 aHull;\nattribute vec2 aRow;\nuniform float uRow;')
            .replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= mix(vec3(1.0), aHull, aRig.x);')
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                float beat = sin(uRow * aRow.x + aRow.y);
                float az = beat * aRig.y, ax = beat * aRig.z;
                transformed.y -= aRig.w;
                transformed.xy = mat2(cos(az), sin(az), -sin(az), cos(az)) * transformed.xy;
                transformed.yz = mat2(cos(ax), sin(ax), -sin(ax), cos(ax)) * transformed.yz;
                transformed.y += aRig.w;`);
    };
    craftMat.customProgramCacheKey = () => 'orlaNautica';
    return craftMat;
}

const FLEET = {
    kayak: { build: kayak, near: 40, far: 150, slow: 1.5, fast: 2.3, beat: 3.4, half: 1.6, lift: 0.02, colors: [0xe8b92a, 0xd8432c, 0x2a86c4, 0xef7a24, 0x35a35c, 0xe8b92a] },
    sup: { build: standUp, near: 30, far: 90, slow: 1, fast: 1.5, beat: 2.6, half: 1.4, lift: 0, colors: [0xf4f1ea, 0xf0d24a, 0x57b8c9, 0xe86a4a, 0xf4f1ea] },
    vaa: { build: outrigger, near: 120, far: 230, slow: 3.2, fast: 3.9, beat: 5.8, half: 4.5, lift: -0.02, colors: [0xf4f1ea, 0xd8322a, 0xf0b429] },
    ride: { build: surferUp, near: 12, far: 44, beat: 2, half: 0.9, lift: 0.02, colors: [0xf6f4ee, 0xf0e3b2, 0xd9ebf0] },
    prone: { build: surferProne, beat: 3, half: 0.9, lift: 0, colors: [0xf6f4ee, 0xf0e3b2, 0xd9ebf0] }
};

export function createWatersports(quality) {
    const root = new THREE.Group();
    root.name = 'watersports';
    const rnd = seeded(0x5ea);
    const size = quality.id === 'low' ? 0.4 : quality.id === 'medium' ? 0.8 : 1;
    const amount = (n) => Math.max(2, Math.round(n * size));
    const counts = { kayak: amount(24), sup: amount(20), vaa: amount(4), ride: amount(18), prone: amount(18) };
    const meshes = {};
    const color = new THREE.Color();
    for (const [id, type] of Object.entries(FLEET)) {
        const n = counts[id];
        const geo = type.build();
        const hullColor = new Float32Array(n * 3);
        const row = new Float32Array(n * 2);
        for (let i = 0; i < n; i++) {
            color.set(type.colors[i % type.colors.length]).toArray(hullColor, i * 3);
            row.set([type.beat * (0.9 + rnd() * 0.2), id === 'vaa' ? 0 : rnd() * 6.28], i * 2);
        }
        geo.setAttribute('aHull', new THREE.InstancedBufferAttribute(hullColor, 3));
        geo.setAttribute('aRow', new THREE.InstancedBufferAttribute(row, 2));
        const mesh = new THREE.InstancedMesh(geo, craftMaterial(), n);
        mesh.name = `nautica:${id}`;
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.frustumCulled = false;
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        meshes[id] = mesh;
        root.add(mesh);
    }

    const crafts = [];
    for (const id of ['kayak', 'sup', 'vaa', 'ride']) {
        const type = FLEET[id];
        for (let i = 0; i < counts[id]; i++) {
            crafts.push({
                id, x: rnd() * 2 * RING, off: lerp(type.near, type.far, rnd()), dir: rnd() < 0.5 ? -1 : 1,
                speed: id === 'ride' ? 0 : lerp(type.slow, type.fast, rnd()), phase: rnd() * 30, order: i
            });
        }
    }

    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler(0, 0, 0, 'YXZ');
    const v = new THREE.Vector3();
    const one = new THREE.Vector3(1, 1, 1);
    const float = {}, face = {};
    const west = CANALS[0].x;
    let night = 0;

    const eye = new THREE.Vector3();
    const look = new THREE.Vector3();
    function update(t, dt, { ocean, focus, camera, world, player }) {
        // A raia é liberada para o bote quando a equipe de apoio entra na água.
        root.visible = night < 0.55 && !player?.vehicle?.boat && !(world?.climate.rain > .68);
        if (!root.visible) return;
        uRow.value = t;
        camera.getWorldPosition(eye);
        camera.getWorldDirection(look);
        const spread = Math.tan((camera.fov * Math.PI) / 360) * Math.max(1, camera.aspect) * 1.15;
        const used = { kayak: 0, sup: 0, vaa: 0, ride: 0, prone: 0 };
        for (const c of crafts) {
            c.x += c.dir * c.speed * dt;
            const x = focus.x - RING + mod(c.x - (focus.x - RING), 2 * RING);
            c.x = x;
            const surf = c.id === 'ride';
            if (x < WALK_WEST - 40 || !hasSand(x) || PLATFORMS.some((p) => x > p.x0 - 26 && x < p.x1 + 26)) continue;
            if (surf && x > west && c.order % 3) continue;
            let id = c.id;
            let off = c.off;
            let along = 0;
            let yaw;
            if (surf) {
                const out = 1.5 + 2 * peakAt(x);
                if (c.wave === undefined) { c.wave = null; c.rest = c.phase * 0.4; c.deep = out; c.side = 0; }
                const crest = c.wave === null ? null : crestDepth(x + c.side, c.wave, t);
                if (c.wave !== null && (crest === null || crest < 0.7)) { c.wave = null; c.deep = Math.max(0.7, crest ?? 0.7); c.rest = 16 + c.phase * 0.5; }
                if (c.wave === null) {
                    c.rest -= dt;
                    c.deep += Math.min(out - c.deep, dt * 0.13);
                    c.side -= Math.sign(c.side) * Math.min(Math.abs(c.side), dt * 1.2);
                    if (c.rest <= 0 && out - c.deep < 0.05) {
                        const id = nextCrest(x, c.deep, t), gap = crestDepth(x, id, t);
                        if (gap !== null && gap - c.deep < 0.03) { c.wave = id; c.dir = waveAt(x, c.deep, t, face).open; }
                    }
                } else {
                    c.deep = crest - 0.07;
                    c.side += c.dir * 4.6 * dt;
                }
                id = c.wave === null ? 'prone' : 'ride';
                along = c.side;
                off = zAt(x + along, c.deep) - shoreline(x + along);
                yaw = c.wave !== null ? Math.PI + c.dir * -0.9 : c.rest > 3 ? c.dir * 0.3 : Math.PI;
            } else {
                off += Math.sin(t * 0.05 + c.phase) * 5;
                yaw = c.dir * (Math.PI / 2) + Math.sin(t * 0.09 + c.phase) * 0.12;
            }
            const type = FLEET[id];
            const px = x + along;
            // um surfista por onda: quem está perto do jogador espera a próxima
            if (id === 'ride' && player?.sea?.on && Math.abs(px - player.x) < 24) continue;
            const zc = shoreline(px) + off;
            const pz = warpZ(px, zc);
            // fora do cone da câmera não gasta triângulo
            const depthEye = (px - eye.x) * look.x - eye.y * look.y + (pz - eye.z) * look.z;
            const side = Math.sqrt(Math.max(0, (px - eye.x) ** 2 + eye.y ** 2 + (pz - eye.z) ** 2 - depthEye ** 2));
            if (side > depthEye * spread + 8) continue;
            if (!surf) yaw -= Math.atan(warpSlope(px, zc));
            const depth = seaDepth(zc, px);
            ocean.floatAt(px, pz, t, yaw, type.half, 0.35, float, Math.min(1, depth * 0.3));
            if (surf) float.y = ocean.faceAt(px, pz, t);
            e.set(float.pitch, yaw, float.roll * 0.6 + (id === 'ride' ? c.dir * 0.12 : 0));
            m.compose(v.set(px, float.y + type.lift, pz), q.setFromEuler(e), one);
            if (used[id] < counts[id]) meshes[id].setMatrixAt(used[id]++, m);
        }
        for (const [id, mesh] of Object.entries(meshes)) {
            mesh.count = used[id];
            mesh.visible = used[id] > 0;
            mesh.instanceMatrix.needsUpdate = true;
        }
    }

    return { root, update, crafts, setNight(k) { night = k; } };
}

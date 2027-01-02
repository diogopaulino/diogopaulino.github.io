/**
 * Quem vende andando pela areia: carrinho de milho e de sorvete empurrados a pé e os galões de
 * mate e de suco de abacaxi no ombro.
 *
 * São pessoas do mesmo fluxo de pedestres (`life.js`), num trilho a 9 m da linha d'água, a 0,55 a
 * 0,8 m/s. O carrinho vai 0,95 m à frente; a roda gira com o caminho (ω = v / r). Se a pessoa foge,
 * o carrinho fica onde estava. Desenho e medidas estimados a partir de fotos da orla.
 */
import * as THREE from 'three';
import { P } from './props.js';
import { limb } from './bike.js';
import { worldGroundY } from './config.js';
import { MENUS } from './cardapio.js';
import { approachSpeed } from './livre.js';
import { smoothstep } from '../../shared/gfx/core.js';

const AHEAD = 0.95, WHEEL = 0.27, MAX = 6;
export const HAWKS = ['milho', 'mate', 'sorvete', 'mate'];

export function canServe(w) {
    return w && !w.gone && !w.flee && !w.fall && !w.threat && !w.aimFear && !w.stagger && !w.alarm && !w.danger && !(w.panic > 0);
}

/** O alcance parte da caixa que o ambulante empurra. A voz sai de quem a empurra. */
export function hawkerShop(w) {
    if (!HAWKS.includes(w.hawk) || !w.seen || !canServe(w)) return null;
    const seller = { x: w.lx, z: w.lz };
    const counter = w.hawk === 'mate' ? seller : w.left;
    if (!counter || counter.broken) return null;
    return { x: counter.x, z: counter.z, menu: w.hawk, name: MENUS[w.hawk].name, seller, who: w };
}

const trunk = new THREE.Matrix4(), goal = new THREE.Vector3(), pole = new THREE.Vector3(), m = new THREE.Matrix4(), r = new THREE.Matrix4();

/** O disco da caixa é menor que a cobertura. Consultar o movimento do para-choque
 * em subpassos de até 25 cm, inclusive de ré. Um raspão lateral não solta a barra. */
export function hitCart(w, car, dt, space) {
    const at = w.left;
    if (!at || at.broken || !CARTS[w.hawk] || !car || car.boat || !(dt > 0)) return false;
    const x = at.x - car.x, z = at.z - car.z;
    const { vx, vz } = car;
    const v = Math.hypot(vx, vz);
    if (!(v > 2.5) || Math.hypot(x, z) > car.len * .6 + .5 + v * dt || Math.abs(at.y - car.y) > 1.2) return false;
    const sn = Math.sin(car.yaw), cs = Math.cos(car.yaw);
    const n = Math.min(24, Math.ceil(v * dt / .25));
    for (let i = n; i >= 0; i--) {
        const t = dt * i / n, rx = x + vx * t, rz = z + vz * t;
        const speed = approachSpeed(car, rx * sn + rz * cs, rx * cs - rz * sn, .35, vx, vz, sn, cs);
        if (speed < Math.max(2.5, v * .28)) continue;
        const s = Math.sin(at.yaw), c = Math.cos(at.yaw);
        const side = Math.sign(rz * s - rx * c) || 1;
        const way = Math.sign(vx * s + vz * c) || 1;
        const angle = at.yaw + Math.round((Math.atan2(vx, vz) - at.yaw) / (Math.PI / 2)) * Math.PI / 2;
        // Uma pancada fora do centro desvia a caixa para a quina livre.
        // A componente transversal acaba no atrito, sem impulso para cima.
        const across = rx * cs - rz * sn;
        const sign = Math.sign(across) || side;
        const distance = Math.min(Math.max(0, car.wid / 2 + .78 - Math.abs(across)), .17 * speed);
        at.broken = true;
        at.hit = {
            slip: distance, sx: cs * sign, sz: -sn * sign, duration: Math.max(.18, 2 * distance / (.57 * speed)),
            x: at.x, z: at.z, dx: vx / v, dz: vz / v, time: 0, v: Math.min(4.6, .32 * speed),
            axis: new THREE.Vector3(Math.cos(angle), 0, -Math.sin(angle)), body: new THREE.Matrix4(),
            side: speed >= 9 ? side : 0, way, wheel: speed >= 9 ? new THREE.Matrix4() : null
        };
        w.talk = w.service = w.patience = w.greeting = 0;
        space?.onHit?.('carrinho', at.x, at.z, speed);
        return true;
    }
    return false;
}

// Apoiar a malha pelos vértices, incluindo a borda do guarda-sol. A posição
// da instância não muda depois do repouso e as etiquetas seguem a caixa.
function bottom(geometry, matrix, sx = 0, sz = 0) {
    const p = geometry.attributes.position.array, e = matrix.elements;
    const a = e[1] - sx * e[0] - sz * e[2];
    const b = e[5] - sx * e[4] - sz * e[6];
    const c = e[9] - sx * e[8] - sz * e[10];
    let y = Infinity;
    for (let i = 0; i < p.length; i += 3) y = Math.min(y, p[i] * a + p[i + 1] * b + p[i + 2] * c);
    return y + e[13] - sx * e[12] - sz * e[14];
}

function topple(at, dt, box, wheel) {
    const h = at.hit;
    if (h.time >= 2) return;
    const t = h.time = Math.min(2, h.time + dt);
    const slide = Math.min(t, h.v / 5), d = slide * (h.v - 2.5 * slide);
    const u = Math.min(1, t / h.duration), slip = h.slip * u * (2 - u);
    at.x = h.x + d * h.dx + h.sx * slip;
    at.z = h.z + d * h.dz + h.sz * slip;
    // A capota é mais larga que a caixa. Ela toca a areia antes dos 90°.
    const after = Math.max(0, t - .58);
    const tilt = 1.33 * smoothstep(0, .58, t) - .08 * Math.sin(19 * after) * Math.exp(-7 * after);
    const body = h.body.makeRotationAxis(h.axis, tilt).multiply(r.makeRotationY(at.yaw));
    const floor = worldGroundY(at.x, at.z);
    const sx = worldGroundY(at.x + 1, at.z) - floor, sz = worldGroundY(at.x, at.z + 1) - floor;
    let low = bottom(box, body, sx, sz);
    for (const s of [-1, 1]) {
        if (s === h.side) continue;
        r.makeRotationX(at.roll).setPosition(s * .35, WHEEL, .12).premultiply(body);
        low = Math.min(low, bottom(wheel, r, sx, sz));
    }
    at.y = floor - low + .002;
    body.setPosition(at.x, at.y, at.z);
    if (!h.wheel) return;
    // Uma roda continua no rumo em que pode rolar, perde velocidade e deita no cubo.
    const sn = Math.sin(at.yaw), cs = Math.cos(at.yaw);
    const roll = Math.min(t, h.v / 2.6);
    const along = h.way * roll * (h.v - 1.3 * roll);
    const x = h.x + .35 * h.side * cs + (.12 + along) * sn;
    const z = h.z - .35 * h.side * sn + (.12 + along) * cs;
    h.wheel.makeRotationY(at.yaw).multiply(r.makeRotationZ(-h.side * Math.PI / 2 * smoothstep(.5, 1.3, t)))
        .multiply(r.makeRotationX(at.roll + along / WHEEL));
    h.wheel.setPosition(x, worldGroundY(x, z) - bottom(wheel, h.wheel) + .002, z);
}

/** Guarda-sol de gomos alternados. */
function shade(y, rad, a, b) {
    const parts = [P.cyl(0.013, 0.013, y - 0.7, 0, (y + 0.7) / 2, 0, 0xe8eaec, 8)];
    for (let k = 0; k < 8; k++) parts.push(P.geo(new THREE.ConeGeometry(rad, 0.3, 3, 1, true, k * Math.PI / 4, Math.PI / 4).translate(0, y, 0), k % 2 ? a : b),
        P.geo(new THREE.CylinderGeometry(rad, rad, 0.09, 3, 1, true, k * Math.PI / 4, Math.PI / 4).translate(0, y - 0.19, 0), k % 2 ? a : b));
    return parts;
}
const frame = () => [
    ...[-1, 1].flatMap((s) => [P.tube([[s * 0.24, 0.62, -0.3], [s * 0.24, 0.93, -0.5], [s * 0.24, 0.98, -0.62]], 0.014, 0xc9ced2, 8), P.box(0.03, 0.03, 0.66, s * 0.25, 0.37, 0, 0x7d8388), P.cyl(0.013, 0.013, 0.34, s * 0.22, 0.19, -0.27, 0x7d8388, 8)]),
    P.cyl(0.015, 0.015, 0.5, 0, 0.98, -0.62, 0x23262a, 10, 0, Math.PI / 2), P.cyl(0.011, 0.011, 0.74, 0, WHEEL, 0.12, 0x8d9398, 8, 0, Math.PI / 2)
];
const CARTS = {
    milho: () => [...frame(), P.box(0.6, 0.46, 0.66, 0, 0.62, 0, 0x4f9e35), P.box(0.62, 0.03, 0.68, 0, 0.86, 0, 0xd4d9dc), P.box(0.605, 0.05, 0.665, 0, 0.42, 0, 0xf0cf3b),
        // panela no fogareiro, tampa meio aberta, espigas e pratos
        P.cyl(0.17, 0.165, 0.2, -0.08, 0.975, 0.1, 0xc3c9cd, 22), P.cyl(0.176, 0.176, 0.012, -0.08, 1.078, 0.1, 0xdde1e4, 22), P.cyl(0.15, 0.15, 0.012, -0.08, 1.07, 0.1, 0xd8c56a, 20),
        ...Array.from({ length: 6 }, (_, i) => P.geo(new THREE.CapsuleGeometry(0.021, 0.12, 4, 9).rotateX(Math.PI / 2 - 0.25).rotateY(i * 1.05).translate(-0.08 + 0.07 * Math.sin(i * 1.05), 1.095, 0.1 + 0.07 * Math.cos(i * 1.05)), 0xf4c93a)),
        ...Array.from({ length: 5 }, (_, i) => P.geo(new THREE.CapsuleGeometry(0.024, 0.13, 4, 8).rotateZ(Math.PI / 2 + (i % 2) * 0.3).translate(0.1, 0.9 + Math.floor(i / 3) * 0.04, -0.27 + (i % 3) * 0.055), i % 2 ? 0x8fb552 : 0xf1cb48)),
        P.cyl(0.075, 0.075, 0.08, 0.2, 0.915, 0.2, 0xffffff, 16), P.cyl(0.028, 0.034, 0.11, 0.2, 0.93, 0.02, 0xf3e27a, 12), ...shade(2.15, 0.82, 0x3f9a45, 0xf6e05a)],
    sorvete: () => [...frame(), P.box(0.58, 0.5, 0.7, 0, 0.64, 0, 0xf7f5f0), P.box(0.585, 0.07, 0.705, 0, 0.45, 0, 0xd8407e), P.box(0.6, 0.05, 0.72, 0, 0.905, 0, 0xe9ecee),
        ...[-0.16, 0.17].map((z) => P.cyl(0.115, 0.12, 0.05, 0, 0.945, z, 0xb9c1c6, 20)), ...[-0.16, 0.17].map((z) => P.sphere(0.02, 0, 0.98, z, 0x30353a, 1, 1, 1, 10, 8)),
        ...Array.from({ length: 6 }, (_, i) => P.geo(new THREE.ConeGeometry(0.022, 0.09, 10).rotateX(Math.PI).translate(0.24, 0.98 + i * 0.022, 0.28), 0xd9a55a)), ...shade(2.1, 0.8, 0xd8407e, 0xffffff)]
};
/** Galão de inox com tampa, torneira e alça: origem no fundo. */
const drum = (band) => [P.cyl(0.13, 0.13, 0.4, 0, 0.2, 0, 0xcfd5d9, 24), P.cyl(0.133, 0.133, 0.13, 0, 0.2, 0, band, 24), P.cyl(0.09, 0.13, 0.05, 0, 0.425, 0, 0xdfe3e6, 24), P.cyl(0.06, 0.06, 0.03, 0, 0.46, 0, 0x2a2e33, 18),
    P.tube([[-0.09, 0.42, 0], [-0.07, 0.5, 0], [0.07, 0.5, 0], [0.09, 0.42, 0]], 0.009, 0x8b9196, 8), P.cyl(0.011, 0.011, 0.05, 0, 0.06, 0.15, 0x30353a, 8, Math.PI / 2), P.box(0.012, 0.035, 0.012, 0, 0.075, 0.17, 0xc8332b)];

const wheel = () => [P.geo(new THREE.TorusGeometry(WHEEL - 0.022, 0.022, 8, 26).rotateY(Math.PI / 2), 0x1c1e20), P.cyl(0.03, 0.03, 0.05, 0, 0, 0, 0x9aa1a6, 10, 0, Math.PI / 2),
    ...Array.from({ length: 7 }, (_, k) => P.box(0.005, (WHEEL - 0.03) * 2, 0.005, 0, 0, 0, 0xb9c0c5, 0, k * 0.449))];

function board(text, bg, fg) {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = bg;
    g.fillRect(0, 0, 256, 128);
    g.fillStyle = fg;
    g.textAlign = 'center';
    g.font = '900 52px Arial, sans-serif';
    g.fillText(text[0], 128, 62, 236);
    g.font = '700 27px Arial, sans-serif';
    g.fillText(text[1], 128, 102, 236);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 });
}

export function createHawkers(low) {
    const root = new THREE.Group();
    root.name = 'ambulantes';
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide });
    const batch = (g, n, material = mat) => {
        const mesh = new THREE.InstancedMesh(g, material, n);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.frustumCulled = false;
        mesh.castShadow = !low && material === mat;
        mesh.count = 0;
        root.add(mesh);
        return mesh;
    };
    const carts = Object.fromEntries(Object.entries(CARTS).map(([k, make]) => [k, batch(P.merge(make()), MAX)]));
    const plate = (w, h, d, y) => {
        const a = new THREE.PlaneGeometry(w, h).rotateY(Math.PI / 2).translate(d, y, 0);
        return [a, new THREE.PlaneGeometry(w, h).rotateY(-Math.PI / 2).translate(-d, y, 0)];
    };
    const signs = {
        milho: plate(0.62, 0.31, 0.306, 0.64).map((g) => batch(g, MAX, board(['MILHO VERDE', 'no prato · espiga'], '#f6dc3f', '#1f6b2c'))),
        sorvete: plate(0.64, 0.32, 0.297, 0.68).map((g) => batch(g, MAX, board(['SORVETE', 'picolé · geladinho'], '#ffffff', '#c62368')))
    };
    const drums = [batch(P.merge(drum(0xd9661f)), MAX), batch(P.merge(drum(0xf2c12e)), MAX)], strap = batch(P.merge([P.tube([[-0.31, 1.0, 0], [-0.17, 1.44, -0.03], [0, 1.47, -0.09], [0.17, 1.44, -0.03], [0.31, 1.0, 0]], 0.014, 0x2d3237, 8)]), MAX), wheels = batch(P.merge(wheel()), MAX * 4);
    const all = [...Object.values(carts), ...Object.values(signs).flat(), ...drums, strap, wheels];
    const reach = (h, s, x, y, z) => {
        const b = h.bones, k = 1 / h.object.scale.y;
        b.hips.updateMatrix(); b.spine.updateMatrix(); b.chest.updateMatrix();
        trunk.copy(b.hips.matrix).multiply(b.spine.matrix).multiply(b.chest.matrix);
        limb(trunk, s > 0 ? b.armL : b.armR, s > 0 ? b.foreL : b.foreR, s > 0 ? b.handL : b.handR, goal.set(x, y, z).multiplyScalar(k), pole.set(s * 0.8, -0.8, -0.4));
    };
    const cart = (kind, at, dt = 0) => {
        const mesh = carts[kind];
        if (mesh.count >= MAX) return;
        if (at.hit) {
            topple(at, dt, mesh.geometry, wheels.geometry);
            m.copy(at.hit.body);
        } else m.makeRotationY(at.yaw).setPosition(at.x, at.y, at.z);
        mesh.setMatrixAt(mesh.count++, m);
        for (const s of signs[kind]) s.setMatrixAt(s.count++, m);
        for (const s of [-1, 1]) {
            const matrix = s === at.hit?.side ? at.hit.wheel : r.makeRotationX(at.roll).setPosition(s * .35, WHEEL, .12).premultiply(m);
            wheels.setMatrixAt(wheels.count++, matrix);
        }
    };
    return {
        root,
        begin() { for (const mesh of all) mesh.count = 0; },
        /** Antes de `crowd.write`: mãos na barra do carrinho ou na alça dos galões. */
        pose(w) {
            const mate = w.hawk === 'mate';
            const wave = w.greeting, k = w.h.object.scale.y;
            if (wave > 0.001) w.h.bones.head.rotation.x += wave * 0.14 * Math.sin(w.service * 7.5);
            for (const s of [1, -1]) {
                // Quem leva os galões mantém a pegada e cumprimenta com a cabeça.
                if (mate) reach(w.h, s, s * 0.31, 0.97, 0.02);
                else {
                    const free = s === w.waveSide ? wave : 0;
                    const swing = 0.24 + 0.09 * Math.sin(15 * w.service);
                    reach(w.h, s, s * (0.17 + free * swing), 1.03 + free * (1.72 * k - 1.03), AHEAD - 0.655 - 0.08 * free);
                }
            }
        },
        hold(w) {
            const { position: p } = w.h.object, s = Math.sin(w.yaw), c = Math.cos(w.yaw), k = w.h.object.scale.y;
            if (w.hawk === 'mate') {
                if (strap.count >= MAX) return;
                m.makeRotationY(w.yaw).setPosition(p.x, p.y, p.z);
                strap.setMatrixAt(strap.count++, r.makeScale(1, k, 1).premultiply(m));
                const swing = 0.02 * Math.sin((w.phase || 0) * 6.28);
                drums.forEach((d, i) => d.setMatrixAt(d.count++, r.makeRotationX(swing * (i ? 1 : -1) * 2).setPosition(i ? 0.31 : -0.31, 0.49 * k, swing).premultiply(m)));
                return;
            }
            const at = w.left ??= {};
            const x = p.x + s * AHEAD, z = p.z + c * AHEAD;
            // A roda só gira pelo deslocamento ao longo da marcha, mesmo nas curvas.
            at.roll = (at.roll ?? 0) + ((x - (at.x ?? x)) * s + (z - (at.z ?? z)) * c) / WHEEL;
            at.x = x; at.z = z; at.yaw = w.yaw;
            at.y = worldGroundY(x, z);
            cart(w.hawk, at);
        },
        /** A pessoa largou o carrinho e correu. */
        left(w, dt) { if (w.left) cart(w.hawk, w.left, dt); },
        end() {
            for (const mesh of all) {
                mesh.visible = mesh.count > 0;
                if (mesh.count) mesh.instanceMatrix.needsUpdate = true;
            }
        }
    };
}

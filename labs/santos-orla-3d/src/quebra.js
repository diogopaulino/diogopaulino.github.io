/**
 * No choque, os móveis soltam suas próprias peças (avarias.js).
 * Placas, cavaletes e guarda-sóis giram a partir da base:
 *   ω₀ = 0,35·v (até 6 rad/s), dω/dt = 1,5·g/L·sen θ (haste uniforme, L = 2,75 m)
 * Móveis leves deslizam na areia com desaceleração de 5,6 m/s². Acima de `tip`
 * tombam sobre a lateral da própria malha. `transfer` é a fração da velocidade recebida.
 * Peça mais forte (poste, abrigo, árvore) não entra aqui e barra o carro.
 * `force` é a menor velocidade (m/s) que quebra a peça e também o que ela tira do carro.
 */
import * as THREE from 'three';
import { seeded } from '../../shared/gfx/core.js';
import { warpZ, worldGroundY } from './config.js';
import { litByLamps } from './lights.js';
import { damageMesh } from './avarias.js';
import { DUSK } from './batch.js';
import { tentFrame } from './armacao.js';

const LIMIT = 48;
const BENCH = { type: 'banco', prefix: 'b', hx: 0.9, hz: 0.33, force: 5.8 };
const BIN = { type: 'lixeira', prefix: 'l', hx: 0.28, hz: 0.28, force: 4.8 };
const BOARD = { prefix: 'a', hx: .29, hz: .23, force: 1.9, day: true };
const SIGN = { prefix: 'p', hx: 0.08, hz: 0.08, force: 3.6 };
const SHADE = { prefix: 'g', hx: 0.1, hz: 0.1, force: 1.5, day: true };
const CHAIR = { prefix: 'c', hx: 0.24, hz: 0.26, force: 1.2, transfer: .39, tip: 2.6, day: true };
const COOLER = { prefix: 'i', hx: 0.22, hz: 0.18, force: 1.2, transfer: .27, tip: 4.2, day: true };
const CART = { type: 'carrinho', prefix: 'k', hx: 0.68, hz: 0.4, force: 4.6, day: true };
const PLASTIC = { prefix: 'm', hx: 0.24, hz: 0.24, force: 1.1, transfer: .36, tip: 2.5, day: true };
const TABLE = { prefix: 't', hx: 0.34, hz: 0.34, force: 1.8, transfer: .31, tip: 3.8, day: true };
// carrinho de bebida pesa bem mais que o de sorvete
const TRAILER = { type: 'reboque', prefix: 'k', hx: 1.02, hz: 0.62, force: 7.5, day: true };
const LYING = 22;           // peças inteiras no chão por setor
const FLAT = 1.53;
const DRAG = 5.6, SIDE = Math.PI / 2;
const matrix = new THREE.Matrix4();
const position = new THREE.Vector3();
const quaternion = new THREE.Quaternion();
const euler = new THREE.Euler();
const scale = new THREE.Vector3();
const color = new THREE.Color();
const axis = new THREE.Vector3();

export function furniture(group, props, space, broken = new Set(), damage = new Map(), onHit) {
    const items = new Map();
    let mesh;
    const pieces = [];
    const fallen = [];
    const wrecks = [];
    const fixed = (x, z, r = .12) => space.hard(x, z, r);

    function release(piece) {
        if (piece.solid) {
            space.setBroken(piece.solid, true);
            const index = space.furniture.indexOf(piece.solid);
            if (index >= 0) space.furniture.splice(index, 1);
            piece.solid = null;
        }
    }

    // Só o corpo que ficou alto barra a passagem. Ao bater de novo,
    // desliza a carcaça, sem relançar a carga nem duplicar o som da quebra.
    function park(piece) {
        const { mesh, shell, impact, kind } = piece;
        piece.advance = null;
        if (!shell || kind === BENCH) return;
        const attr = mesh.geometry.attributes.position;
        const box = new THREE.Box3();
        for (const [lo, hi] of shell) {
            for (let i = lo; i < hi; i++) box.expandByPoint(position.fromBufferAttribute(attr, i));
        }
        if (box.max.y - box.min.y < .38) return;
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3()).add(mesh.position);
        // A grade já arredonda para fora em células de 25 cm.
        const hx = Math.min(kind.hx, size.x * .4), hz = Math.min(kind.hz, size.z * .4);
        const shift = (x, z) => {
            const rise = worldGroundY(center.x + x, center.z + z) - worldGroundY(center.x, center.z);
            center.x += x;
            center.z += z;
            for (const [lo, hi] of shell) for (let i = lo; i < hi; i++)
                attr.setXYZ(i, attr.getX(i) + x, attr.getY(i) + rise, attr.getZ(i) + z);
            attr.needsUpdate = true;
            mesh.geometry.boundingSphere = null;
        };
        function stop() {
            piece.solid = space.movable(center.x, center.z, hx, hz, kind.force * .55, (v, dx, dz) => {
                release(piece);
                onHit?.(kind.type, center.x, center.z, v);
                const speed = Math.min(v * .46, 5);
                let time = 0;
                piece.advance = dt => {
                    const t = Math.min(time + dt, speed / 6);
                    const d = (t - time) * (speed - 3 * (t + time));
                    const steps = Math.max(1, Math.ceil(d / .15));
                    const x = d * dx / steps, z = d * dz / steps;
                    for (let i = 0; i < steps; i++) {
                        const sx = (impact.sx || 0) + x, sz = (impact.sz || 0) + z;
                        if (Math.hypot(sx, sz) > 5 || fixed(center.x + x, center.z + z, Math.hypot(size.x, size.z) / 2)) {
                            stop();
                            return true;
                        }
                        shift(x, z);
                        impact.sx = sx;
                        impact.sz = sz;
                    }
                    time = t;
                    if (time < speed / 6) return false;
                    stop();
                    return true;
                };
            }, kind.day);
        }
        stop();
    }

    function discardOldest() {
        const piece = wrecks.shift();
        release(piece);
        piece.mesh.removeFromParent();
        piece.mesh.geometry.dispose();
    }

    function damagePart(key, at, range, indices, kind, impact, restored, vehicle) {
        let material;
        group.traverse(o => { if (o.geometry === range.geometry) material = o.material; });
        const piece = damageMesh(kind.type, at, range, indices, material, impact, restored ? null : fixed, vehicle);
        piece.key = key;
        piece.kind = kind;
        piece.impact = impact;
        piece.mesh.userData.ghost = true;
        piece.mesh.userData.fallen = true;
        piece.mesh.userData.day = !!kind.day;
        piece.mesh.visible = !kind.day || !space.dark;
        group.add(piece.mesh);
        if (restored) {
            piece.advance(4);
            park(piece);
        }
        wrecks.push(piece);
        // Peças grandes permanecem ao revisitar o setor. Limite por setor
        // independente da quantidade de cadeiras, placas ou cacos pequenos.
        if (wrecks.length > 12) discardOldest();
    }

    // Lascas pequenas na face atingida, com baixo impulso. Só madeira e
    // concreto soltam lascas. A caixa e o conteúdo vêm da malha original.
    function chips(b, z, kind, { speed, dx, dz, cx, cz }) {
        if (speed < 8 || (kind !== BENCH && kind !== BIN)) return;
        const bench = kind === BENCH;
        if (!mesh) {
            const material = new THREE.MeshStandardMaterial({ roughness: 0.85 });
            litByLamps(material);
            mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), material, LIMIT);
            mesh.name = 'destroços';
            mesh.frustumCulled = false;
            mesh.castShadow = mesh.receiveShadow = true;
            mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            mesh.count = 0;
            group.add(mesh);
        }
        const rnd = seeded(Math.round(b.x * 37));
        const count = Math.min(12, 4 + Math.floor((speed - 8) * .55));
        for (let i = 0; i < count; i++) {
            const impulse = rnd() * Math.min(1.8, speed * .12);
            if (pieces.length >= LIMIT) pieces.shift();
            pieces.push({
                x: b.x + cx + (rnd() - .5) * .16, y: b.y + .34 + rnd() * .19, z: z + cz + (rnd() - .5) * .16,
                vx: impulse * dx - dz * (rnd() - .5) * 1.8, vy: rnd() * 1.1, vz: impulse * dz + dx * (rnd() - .5) * 1.8,
                w: bench ? .055 + rnd() * .16 : .025 + rnd() * .04, h: .008 + .015 * rnd(), d: .012 + rnd() * .023,
                tint: bench ? (i % 2 ? 0x82492d : 0xb48150) : i % 2 ? 0x9b9180 : 0xb6b2a8,
                tilt: 0, yaw: rnd() * Math.PI, spin: (2.2 + rnd() * 4) * (i % 2 ? -1 : 1), age: 0
            });
        }
    }

    /** Recorta do lote a malha da peça atingida e a solta com a base no chão. */
    function topple(b, z, geometry, indices, speed, dx, dz, kind) {
        const slot = new Map();
        const index = Array.from(indices, (i) => {
            if (!slot.has(i)) slot.set(i, slot.size);
            return slot.get(i);
        });
        const g = new THREE.BufferGeometry();
        for (const [name, a] of Object.entries(geometry.attributes)) {
            const out = new a.array.constructor(slot.size * a.itemSize);
            for (const [from, to] of slot) for (let k = 0; k < a.itemSize; k++) out[to * a.itemSize + k] = a.array[from * a.itemSize + k];
            g.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize, a.normalized));
        }
        g.setIndex(index);
        g.translate(-b.x, -b.y, -z);
        let material;
        group.traverse((o) => { if (o.geometry === geometry) material = o.material; });
        const sign = new THREE.Mesh(g, material);
        sign.name = kind === SIGN ? 'placa caída' : 'peça caída';
        sign.userData.day = kind.day;
        sign.userData.fallen = true;
        sign.position.set(b.x, b.y, z);
        sign.castShadow = sign.receiveShadow = true;
        group.add(sign);
        // Tecido e armação da cadeira vêm de intervalos diferentes do lote.
        // Compartilham o mesmo movimento e deixam a cena juntos.
        if (fallen.length >= LYING) {
            const old = fallen[0];
            do {
                const removed = fallen.shift().mesh;
                removed.removeFromParent();
                removed.geometry.dispose();
            } while (fallen[0]?.lead === old);
        }
        if (!kind.transfer) {
            fallen.push({ mesh: sign, dx, dz, angle: 0.05, spin: Math.min(6, 0.35 * speed), v: 0.22 * speed });
            return;
        }
        const previous = fallen.at(-1);
        const lead = previous?.lead ?? previous;
        if (lead?.owner === b) {
            lead.support.push(g.attributes.position.array);
            fallen.push({ mesh: sign, lead });
            return;
        }
        // Deslizamento máximo de 2,42 m, mesmo em uma batida muito rápida.
        const v = Math.min(5.2, kind.transfer * speed);
        let stop = v * v / (2 * DRAG);
        const steps = Math.ceil(stop / .15);
        for (let i = 1; i <= steps; i++) {
            const d = stop * i / steps;
            if (fixed(b.x + d * dx, z + d * dz, Math.max(kind.hx, kind.hz))) {
                stop *= (i - 1) / steps;
                break;
            }
        }
        const ry = b.ry || 0;
        const side = ry + SIDE * Math.round((Math.atan2(dx, dz) - ry) / SIDE);
        fallen.push({
            mesh: sign, owner: b, support: [g.attributes.position.array], x: b.x, z, dx, dz, v, stop,
            ax: Math.cos(side), az: -Math.sin(side), tip: speed >= kind.tip, age: 0,
            duration: .72 - .06 * v, lift: Math.min(1.05, Math.max(0, v - 1.4) * .3)
        });
    }

    function fall(p, dt) {
        const { mesh: sign } = p;
        if (p.lead) {
            sign.position.copy(p.lead.mesh.position);
            sign.quaternion.copy(p.lead.mesh.quaternion);
            p.still = p.lead.still;
            return;
        }
        if (p.support) {
            // Trajetória em função da idade, sem somar erros nos quadros mais longos.
            const t = p.age = Math.min(1.8, p.age + dt);
            const slide = Math.min(t, p.v / DRAG);
            const d = Math.min(p.stop, slide * (p.v - .5 * DRAG * slide));
            const x = p.x + p.dx * d, z = p.z + p.dz * d;
            const u = Math.min(1, t / p.duration), after = Math.max(0, t - p.duration);
            // Ao tocar a lateral, o giro perde energia. Um empurrão leve só balança o móvel.
            const angle = p.tip
                ? SIDE * u * (1.2 - .2 * u) - .1 * Math.sin(after * 21) * Math.exp(-after * 8)
                : .19 * Math.sin(12 * t) * Math.exp(-5 * t);
            sign.quaternion.setFromAxisAngle(axis.set(p.ax, 0, p.az), angle);
            // Projetar os vértices no plano local da areia. O apoio inclui todas as partes
            // e acompanha o declive sem testar o terreno para cada vértice.
            const y = worldGroundY(x, z);
            const sx = 2 * (worldGroundY(x + .5, z) - y);
            const sz = 2 * (worldGroundY(x, z + .5) - y);
            const e = matrix.makeRotationFromQuaternion(sign.quaternion).elements;
            const a = e[1] - sx * e[0] - sz * e[2];
            const b = e[5] - sx * e[4] - sz * e[6];
            const c = e[9] - sx * e[8] - sz * e[10];
            let low = Infinity;
            for (const points of p.support) {
                for (let i = 0; i < points.length; i += 3) {
                    low = Math.min(low, a * points[i] + b * points[i + 1] + c * points[i + 2]);
                }
            }
            const hop = Math.max(0, t * (p.lift - 4.905 * t));
            sign.position.set(x, y - low + hop + .002, z);
            p.still = t >= 1.8;
            return;
        }
        axis.set(p.dz, 0, -p.dx);
        p.spin += 5.35 * Math.sin(p.angle) * dt;
        p.angle += p.spin * dt;
        if (p.angle > FLAT) {
            p.angle = FLAT;
            p.spin *= -0.24;
        }
        p.v = Math.max(0, p.v - 6 * dt);
        sign.position.x += p.dx * p.v * dt;
        sign.position.z += p.dz * p.v * dt;
        sign.position.y = worldGroundY(sign.position.x, sign.position.z) + 0.04 * Math.min(1, p.angle);
        sign.quaternion.setFromAxisAngle(axis, p.angle);
        p.still = !p.v && p.angle === FLAT && Math.abs(p.spin) < 0.12;
    }

    function register(list, kind, only) {
        for (const b of only ? list.filter(only) : [...list]) {
            const ranges = [b, ...(b.extra || [])].map((e) => e.range).filter((r) => r?.index);
            if (b.range && !ranges.length) continue;
            const z = warpZ(b.x, b.z);
            // Endereço estável da peça no calçadão, independente da qualidade gráfica.
            const key = kind.prefix + b.x + ',' + b.z;
            const at = { x: b.x, y: b.y, z, ry: b.ry };
            const item = space.movable(b.x, z, kind.hx, kind.hz, kind.force, (speed, dx, dz, x, hitZ, vehicle) => {
                broken.add(key);
                hide();
                if (kind.type) {
                    const cx = THREE.MathUtils.clamp(x - b.x, -kind.hx, kind.hx);
                    const cz = THREE.MathUtils.clamp(hitZ - z, -kind.hz, kind.hz);
                    const hit = { speed, dx, dz, cx, cz };
                    damage.set(key, hit);
                    if (damage.size > 48) damage.delete(damage.keys().next().value);
                    ranges.forEach((r, i) => damagePart(key, at, r, saved[i], kind, hit, false, vehicle));
                    chips(b, z, kind, hit);
                } else ranges.forEach((r, i) => topple(b, z, r.geometry, saved[i], speed, dx, dz, kind));
                onHit?.(kind.type ?? (kind === SIGN ? 'placa' : 'leve'), b.x, z, speed);
            }, kind.day);
            for (const range of ranges) {
                range.strike = (x, z, dx, dz) => {
                    const norm = Math.hypot(dx, dz);
                    if (item.broken || kind.force > 1.6 || norm < .001 || (space.dark && kind.day)) return false;
                    space.setBroken(item, true);
                    item.smash(1.6, dx / norm, dz / norm, x, z);
                    return true;
                };
            }
            let saved;
            function dirty(range) {
                range.index.addUpdateRange(range.start, range.end - range.start);
                range.index.needsUpdate = true;
            }
            function hide() {
                saved = ranges.map((range) => {
                    const kept = range.index.array.slice(range.start, range.end);
                    range.index.array.fill(0, range.start, range.end);
                    dirty(range);
                    return kept;
                });
                b.broken = true;
                list.splice(list.indexOf(b), 1);
            }
            items.set(key, () => {
                const absent = broken.has(key);
                if (absent !== !!b.broken) space.setBroken(item, absent);
                if (absent) {
                    if (!b.broken) hide();
                    const hit = damage.get(key);
                    if (kind.type && hit) ranges.forEach((r, i) => damagePart(key, at, r, saved[i], kind, hit, true));
                    return;
                }
                if (!b.broken) return;
                if (saved) {
                    ranges.forEach((range, i) => {
                        range.index.array.set(saved[i], range.start);
                        dirty(range);
                    });
                    saved = null;
                }
                b.broken = false;
                list.push(b);
            });
        }
    }
    register(props.benches, BENCH);
    register(props.bins, BIN);
    if (props.boards) register(props.boards, BOARD);
    if (props.signs) register(props.signs, SIGN);
    if (props.shades) register(props.shades, SHADE);
    if (props.chairs) register(props.chairs, CHAIR);
    if (props.coolers) register(props.coolers, COOLER);
    if (props.carts) {
        register(props.carts, TRAILER, (c) => c.sells === 'bebida');
        register(props.carts, CART, (c) => c.sells !== 'bebida');
    }
    if (props.plasticSeats) register(props.plasticSeats, PLASTIC);
    if (props.tables) register(props.tables, TABLE);

    const frames = new Set();
    const env = { group, space, broken, damage, onHit };
    function mountTent(site) {
        const frame = tentFrame(env, site);
        frames.add(frame);
        return () => { if (frames.delete(frame)) frame.remove(); };
    }
    for (const t of [...(props.tents || []), ...(props.gazebos || [])]) if (t.range?.geometry) mountTent(t);

    function restore() {
        for (const frame of frames) frame.restore();
        pieces.length = 0;
        for (const piece of wrecks) release(piece);
        for (const { mesh: sign } of [...fallen.splice(0), ...wrecks.splice(0)]) {
            sign.removeFromParent();
            sign.geometry.dispose();
        }
        if (mesh) mesh.visible = false;
        for (const [key, sync] of items) if (!damage.has(key)) sync();
        // Mesma ordem das colisões, inclusive se o setor excedeu o limite.
        for (const key of damage.keys()) items.get(key)?.();
    }
    if (broken.size) restore();
    return {
        restore, mountTent,
        setNight(k) {
            space.dark = k > DUSK;
            for (const frame of frames) frame.night(space.dark);
            for (const { mesh: m } of wrecks) if (m.userData.day) m.visible = k <= DUSK;
            for (const { mesh: m } of fallen) if (m.userData.day) m.visible = k <= DUSK;
        },
        update(t, dt, ctx) {
            if (!(dt > 0)) return;
            for (const frame of frames) frame.update(dt, ctx);
            // Uma colisão em outro setor pode ter descartado o registro
            // mais antigo. A grade e a malha saem juntas no próximo passo.
            while (wrecks.length && !damage.has(wrecks[0].key)) discardOldest();
            for (const piece of wrecks) {
                if (!piece.advance?.(dt)) continue;
                if (piece.solid) piece.advance = null;
                else park(piece);
            }
            for (const p of fallen) if (!p.still) fall(p, dt);
            if (!pieces.length) return;
            let n = 0;
            for (const p of pieces) {
                p.age += dt;
                if (p.age >= 9) continue;
                if (!p.still) {
                    p.vy -= 9.81 * dt;
                    p.x += p.vx * dt;
                    p.z += p.vz * dt;
                    p.y += p.vy * dt;
                    p.yaw += p.spin * dt;
                    p.tilt += p.spin * dt * 0.77;
                    const floor = worldGroundY(p.x, p.z) + p.h / 2 + 0.005;
                    if (p.y < floor) {
                        p.y = floor;
                        p.tilt = 0;
                        p.vy *= -0.29;
                        p.vx *= 0.56;
                        p.vz *= 0.56;
                        p.spin *= 0.44;
                        if (p.vy < 0.22) p.still = true;
                    }
                }
                pieces[n] = p;
                scale.set(p.w, p.h, p.d).multiplyScalar(Math.min(1, 9 - p.age));
                quaternion.setFromEuler(euler.set(0, p.yaw, p.tilt));
                mesh.setMatrixAt(n, matrix.compose(position.set(p.x, p.y, p.z), quaternion, scale));
                mesh.setColorAt(n++, color.set(p.tint));
            }
            pieces.length = mesh.count = n;
            mesh.visible = n > 0;
            mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
        },
        dispose() {
            if (!mesh) return;
            mesh.dispose();
            mesh.material.dispose();
        }
    };
}

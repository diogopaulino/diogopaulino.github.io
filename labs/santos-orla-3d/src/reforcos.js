/**
 * Reforços da patrulha. Todas as posições são em metros no mundo, inclusive o z
 * recebido da viatura. A busca só sabe a última posição comunicada pela ocorrência.
 */
import * as THREE from 'three';
import { poseHuman } from '../../shared/gfx/human.js';
import { person, stride } from './people.js';
import { fardado, insignia } from './farda.js';
import { knockDown, tickFall, fallPose, carry } from './queda.js';
import { clipOf, locomotion, motionReady, strideLength } from './motion.js';
import { P, propMaterial } from './props.js';
import { litByLamps } from './lights.js';
import { covers, outline } from './space.js';
import { isOpening } from './terrain.js';
import { HELI } from './ocorrencia.js';
import { twoWheels } from './frota.js';
import {
    CANALS, CITY_NORTH, FOOTBRIDGE_Z, WALK_EAST, WALK_WEST, ZONES, beachBridgeAt, canalEnd, hasSand,
    platformAt, seaDepth, unwarpZ, warpZ, worldGroundY
} from './config.js';

// Cinza da farda e as cores da pintura: branco, preto e vermelho.
const BLUE = 0x2b2e33, INK = 0x14161a, WHITE = 0xe8eaeb, RED = 0xb4101c, GOLD = 0xffb744;
const TAU = Math.PI * 2;
const radius = 0.29;
const BIKE_SIDE = 0.95;      // m do eixo da moto até quem acabou de descer
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const damp = (a, b, dt, k) => a + (b - a) * (1 - Math.exp(-dt * k));
const turn = (a, b, dt, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * (1 - Math.exp(-dt * k));
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const up = new THREE.Vector3(0, 1, 0);

function part(parent, pieces, material = propMaterial()) {
    litByLamps(material);
    const mesh = new THREE.Mesh(P.merge(pieces), material);
    mesh.receiveShadow = mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
}

// O clone copia a marca em userData, mas não o shader dos postes.
function uniformMaterial(source) {
    const material = source.clone();
    material.colorWrite = material.depthWrite = true;
    delete material.userData.lamps;
    litByLamps(material);
    return material;
}

// Corpos cujas roupas frias viram farda (farda.js); o quarto repete a agente.
const BODIES = ['h1', 'm1', 'h3', 'm1'], TALL = [1.78, 1.7, 1.81, 1.74];

export function uniform(index, cast) {
    const avatar = cast?.get(BODIES[index]);
    const h = avatar ? fardado(avatar, { height: TALL[index] }) : kitOfficer(index);
    h.object.name = 'agente';
    return h;
}

/** Reserva para quando os avatares não chegam. */
function kitOfficer(index) {
    const h = person({
        height: TALL[index], skin: [0xb67e56, 0xe0b48c, 0x865235, 0xc38d6e][index],
        female: index % 2 === 1, hairStyle: index % 2 ? 'bun' : 'short',
        hat: 'cap', hatColor: BLUE, top: 'tee', topColor: 0x8a8f95,
        bottom: 'pants', bottomColor: BLUE, shoes: 'boot', shoeColor: INK
    });
    // A primeira pessoa desliga a escrita de cor no material do visitante.
    h.object.material = uniformMaterial(h.object.material);
    // Boné com copa mais alta para que o cabelo não atravesse o tecido.
    const { position, color } = h.object.geometry.attributes;
    const cap = new THREE.Color(BLUE);
    for (let i = 0; i < position.count; i++) {
        const y = position.getY(i);
        if (y < 1.68 || Math.abs(color.getZ(i) - cap.b) > 0.0001) continue;
        position.setXYZ(i, position.getX(i) * 1.04, 1.69 + (y - 1.69) * 1.28, position.getZ(i) * 1.09);
    }
    const vest = [
        P.box(0.29, 0.29, 0.09, 0, -0.01, 0.104, BLUE),
        P.box(0.29, 0.29, 0.085, 0, -0.01, -0.093, BLUE),
        insignia(0.25).rotateY(Math.PI).translate(0, 0.055, -0.137),
        insignia(0.14).translate(-0.06, 0.062, 0.151),
        P.box(0.26, 0.013, 0.006, 0, -0.005, -0.136, 0xd5dece),
        P.box(0.052, 0.071, 0.032, -0.102, -0.027, 0.161, INK),
        P.cyl(0.003, 0.005, 0.095, -0.119, 0.05, 0.17, INK),
        P.cyl(0.023, 0.023, 0.006, 0.088, 0.064, 0.153, GOLD, 6, TAU / 4),
        P.box(0.33, 0.048, 0.258, 0, -0.253, 0, INK),
        P.box(0.058, 0.035, 0.01, 0, -0.253, 0.133, 0x79828c)
    ];
    for (const s of [-1, 1]) {
        vest.push(P.box(0.047, 0.07, 0.183, s * 0.108, 0.154, 0, BLUE),
            P.box(0.061, 0.082, 0.049, s * 0.084, -0.177, 0.135, INK));
    }
    part(h.bones.chest, vest, uniformMaterial(propMaterial()));
    return h;
}

/** Porta em torno da dobradiça dianteira. A mesma animação roda ao contrário no embarque. */
function door(root) {
    const frame = part(root, [
        P.box(1.07, 0.77, 0.065, -0.535, 0.635, 0, WHITE),
        P.box(1.07, 0.085, 0.075, -0.535, 0.36, 0, INK),
        P.box(0.19, 0.035, 0.09, -0.88, 0.98, 0, INK),
        P.box(0.81, 0.04, 0.04, -0.65, 1.51, 0, INK),
        P.box(0.05, 0.46, 0.04, -1.035, 1.285, 0, INK),
        P.box(0.043, 0.52, 0.04, -0.132, 1.29, 0, INK, 0, 0, 0.52)
    ]);
    frame.name = 'portaViatura';
    return frame;
}

/** Cor aditiva que se dissolve até a borda. Evita luz dinâmica e recompilar os materiais da cidade. */
function searchlight(root, g, intensity) {
    const pos = g.attributes.position;
    const rgb = [];
    for (let i = 0; i < pos.count; i++) {
        const a = intensity(pos.getX(i), pos.getY(i), pos.getZ(i));
        rgb.push(a * 0.76, a * 0.9, a);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3));
    const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({
        vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false
    }));
    root.add(mesh);
    return mesh;
}

/** Fuselagem de 5,4 m, bico em +Z. Os dois rotores articulam em eixos independentes. */
function aircraft(root) {
    const body = new THREE.Group();
    body.name = 'helicoptero';
    root.add(body);
    const shell = [
        P.sphere(1, 0, 0, 0.01, WHITE, 1.04, 0.99, 2.75, 24, 14),
        P.sphere(1, 0, -0.28, 0.07, BLUE, 1.04, 0.82, 2.66, 24, 12),
        P.sphere(1, 0, 0.17, 1.47, 0x1b3848, 0.91, 0.78, 1.34, 24, 12),
        P.tube([[0, 0.92, 1.22], [0, 0.82, 2.18], [0, 0.44, 2.75], [0, -0.1, 2.78]], 0.036, WHITE),
        P.sphere(1, 0, 0.84, -0.4, RED, 0.74, 0.48, 1.65, 14, 9),
        P.cyl(0.48, 0.12, 5.24, 0, 0.34, -4.35, WHITE, 14, TAU / 4 + 0.09),
        P.cyl(0.18, 0.16, 0.65, 0, 0.53, -6.45, RED, 12, TAU / 4 + 0.09),
        P.box(0.14, 1.83, 0.67, 0, 0.93, -6.91, BLUE, 0, -0.27),
        P.box(0.15, 0.26, 0.69, 0, 1.74, -7.13, RED, 0, -0.27),
        P.box(2.47, 0.095, 0.51, 0, 0.53, -5.4, BLUE),
        P.cyl(0.116, 0.16, 0.72, 0, 1.34, 0, INK, 14),
        P.sphere(0.24, 0, -0.89, 1.63, INK, 1, 1, 1, 14),
        P.cyl(0.092, 0.12, 0.52, 0, 0.65, -6.99, INK, 8, 0, TAU / 4)
    ];
    for (const s of [-1, 1]) {
        shell.push(P.box(0.043, 0.54, 1.43, s * 0.994, 0.17, -0.23, 0x1b3447),
            P.box(0.067, 0.56, 0.069, s * 1.011, 0.17, -0.26, WHITE),
            P.box(0.042, 0.11, 1.93, s * 1.022, -0.135, 0.01, RED),
            P.box(0.068, 0.39, 1.68, s * 1.003, -0.38, -0.08, BLUE),
            insignia(1.39).rotateY(s * Math.PI / 2).translate(s * 1.04, -0.38, -0.08),
            P.cyl(0.17, 0.21, 0.74, s * 0.46, 0.94, -1.53, INK, 12, TAU / 4),
            P.tube([[s * 1.03, -1.51, -1.74], [s * 1.03, -1.51, 1.36], [s * 1.03, -1.42, 1.93], [s * 1.03, -1.26, 2.11]], 0.055, INK));
        for (const z of [-1.05, 0.98]) shell.push(P.tube([[s * 0.42, -0.77, z], [s * 0.83, -1.02, z], [s * 1.03, -1.5, z]], 0.057, INK));
    }
    part(body, shell);
    const blades = [P.cyl(0.25, 0.33, 0.16, 0, 0, 0, 0x515960, 12)];
    for (let i = 0; i < 4; i++) {
        const angle = i * Math.PI / 2;
        blades.push(P.box(5.07, 0.046, 0.235, 2.72, 0, 0, INK).rotateY(angle),
            P.box(0.24, 0.049, 0.235, 5.36, 0, 0, GOLD).rotateY(angle));
    }
    const rotor = part(body, blades);
    rotor.position.y = 1.66;
    const tail = part(body, [P.box(0.055, 1.88, 0.13, 0, 0, 0, INK), P.box(0.055, 0.13, 1.88, 0, 0, 0, INK)]);
    tail.position.set(0.26, 0.65, -6.99);
    const lights = part(body, [
        P.sphere(0.12, 0, 1.92, -7.12, 0xff2430), P.sphere(0.09, -1.23, 0.54, -5.4, 0x40ff98),
        P.sphere(0.09, 1.23, 0.54, -5.4, 0xff3521), P.sphere(0.155, 0, -1.05, 1.68, 0xeaf7ff)
    ], new THREE.MeshBasicMaterial({ vertexColors: true }));
    lights.castShadow = rotor.castShadow = tail.castShadow = false;
    // Cone de comprimento unitário. A ponta fica na origem local e a abertura em -Y.
    const beam = searchlight(root, new THREE.CylinderGeometry(0.025, 1, 1, 24, 8, true).translate(0, -0.5, 0), (x, y) => 0.02 + 0.2 * (1 + y) ** 2);
    const spot = searchlight(root, new THREE.CircleGeometry(1, 36).rotateX(-TAU / 4), (x, y, z) => 1 - Math.hypot(x, z));
    return { body, rotor, tail, lights, beam, spot };
}

function fly(h, state, t, dt, night, player) {
    const { body, rotor, tail, lights, beam, spot } = h;
    const active = state.level >= HELI;
    // A aproximação e a saída são pelo lado do mar, livres da muralha de prédios.
    const tx = active ? state.x + 35 * state.dir + 13 * Math.sin(t * 0.6) : h.x + 38;
    const tz = active ? Math.max(warpZ(h.x, 5), state.z + 13 + 8 * Math.cos(t * 0.6)) : h.z + 95;
    const ty = active ? 29 + 2 * Math.cos(t * 0.77) : 85;
    const d = Math.hypot(tx - h.x, tz - h.z);
    const k = Math.min(1.6, 42 / Math.max(1, d));
    h.vx = damp(h.vx, (tx - h.x) * k, dt, 1.8);
    h.vz = damp(h.vz, (tz - h.z) * k, dt, 1.8);
    h.x += dt * h.vx;
    h.z += dt * h.vz;
    h.y = damp(h.y, ty, dt, active ? 0.6 : 0.28);
    const yaw = d > 13 || !active ? Math.atan2(h.vx, h.vz) : Math.atan2(state.x - h.x, state.z - h.z);
    const bank = clamp(Math.sin(body.rotation.y - yaw) * 0.38, -0.32, 0.32);
    body.rotation.set(0.005 * Math.hypot(h.vx, h.vz), turn(body.rotation.y, yaw, dt, 1.8), damp(body.rotation.z, bank, dt, 2.4), 'YXZ');
    body.position.set(h.x, h.y, h.z);
    rotor.rotation.y = (rotor.rotation.y + dt * 37) % TAU;
    tail.rotation.x = (tail.rotation.x + dt * 115) % TAU;
    lights.material.color.setScalar(1.8 + night * (Math.sin(t * 9) > 0.83 ? 12 : 3));
    h.ready = active && distance(h, state) < 74;
    h.power = damp(h.power, h.ready ? night : 0, dt, 4);
    beam.visible = spot.visible = h.power > 0.03;
    if (beam.visible) {
        if (active) {
            const spread = state.seen ? 0.45 : 9;
            h.aimX = damp(h.aimX, state.x + spread * Math.sin(t * 1.2), dt, 7);
            h.aimZ = damp(h.aimZ, state.z + spread * Math.cos(t * 0.82), dt, 7);
        }
        spot.position.set(h.aimX, worldGroundY(h.aimX, h.aimZ) + 0.065, h.aimZ);
        beam.position.set(0, -1.05, 1.68).applyQuaternion(body.quaternion).add(body.position);
        const axis = h.axis.subVectors(beam.position, spot.position);
        const length = axis.length();
        const r = Math.min(6.8, length * 0.095);
        beam.scale.set(r, length, r);
        beam.quaternion.setFromUnitVectors(up, axis.normalize());
        beam.material.opacity = 0.32 * h.power;
        spot.material.opacity = 0.48 * h.power;
        spot.scale.set(r, 1, r * Math.min(2.5, length / h.y));
        spot.rotation.y = Math.atan2(axis.x, axis.z);
    }
    if (!active && distance(h, player) > 225) h.root.visible = false;
}

function blocked(app, x, z, obstacles) {
    if (x <= WALK_WEST || x >= WALK_EAST || app.player.space?.solid(x, z, radius)) return true;
    const cz = unwarpZ(x, z);
    if (z < CITY_NORTH + radius) return true;
    if (cz > ZONES.garden[0]) {
        for (const c of CANALS) {
            if (Math.abs(c.x - x) > c.width / 2 + radius + 0.4) continue;
            if (cz < ZONES.promenade[0] && !(cz > FOOTBRIDGE_Z[0] + radius && cz < FOOTBRIDGE_Z[1] - radius)) return true;
            if (cz > ZONES.wall && cz < canalEnd(c) && !beachBridgeAt(x, cz)) return true;
        }
        if (cz > ZONES.wall - radius && !platformAt(x, cz)) {
            if (!hasSand(x) || seaDepth(cz, x) > 0.1) return true;
            if (cz <= ZONES.wall + radius && !isOpening(x)) return true;
        }
    }
    for (const b of obstacles) {
        if (covers(b, x, z, radius)) return true;
    }
    return false;
}

// Busca local em largura só se houver bloqueio. A fila e os antecessores são
// reutilizados entre os quatro agentes. Não percorre a orla nem cria uma grade por quadro.
const WIDTH = 35;
const MID = (WIDTH - 1) / 2;
const STEP = 0.72;
const queue = new Int16Array(WIDTH * WIDTH);
const parent = new Int16Array(queue.length);
const moves = [-1, 1, -WIDTH, WIDTH];
function detour(app, o, tx, tz) {
    const near = o.near;
    parent.fill(-1);
    const start = MID * WIDTH + MID;
    parent[start] = start;
    queue[0] = start;
    let size = 1;
    let best = start;
    let score = (tx - o.x) ** 2 + (tz - o.z) ** 2;
    const px = (i) => o.x + (i % WIDTH - MID) * STEP;
    const pz = (i) => o.z + (Math.floor(i / WIDTH) - MID) * STEP;
    for (let k = 0; k < size && score > 0.35; k++) {
        const from = queue[k];
        const x = px(from), z = pz(from);
        for (const move of moves) {
            const i = from + move;
            if (parent[i] !== -1 || Math.abs(px(i) - x) > STEP + 0.01) continue;
            const nx = px(i), nz = pz(i);
            if (blocked(app, nx, nz, near)) {
                parent[i] = -2;
                continue;
            }
            if (blocked(app, (x + nx) / 2, (z + nz) / 2, near)) continue;
            parent[i] = from;
            queue[size++] = i;
            const cost = (tx - nx) ** 2 + (tz - nz) ** 2;
            if (cost < score) {
                score = cost;
                best = i;
            }
        }
    }
    o.route.length = 0;
    for (let i = best; i !== start; i = parent[i]) o.route.push({ x: px(i), z: pz(i) });
}

function nearby(app, o, agents) {
    const list = o.near;
    list.length = 0;
    for (const b of app.player.blockers || []) {
        if (Math.abs((b.x ?? b.x0) - o.x) < 17 && Math.abs((b.z ?? b.z0) - o.z) < 17) list.push(b);
    }
    for (const p of app.player.people || []) if (Math.abs(p.x - o.x) < 14 && Math.abs(p.z - o.z) < 14) list.push(p);
    for (const a of agents) if (a !== o && a.active) list.push(a);
    // A viatura fica parada durante o desembarque. O carro do jogador não está em footprints.
    for (const c of [o.car, app.driver.car]) {
        if (!c) continue;
        const box = {};
        outline(box, { x: c.x, z: c.z, yaw: c.yaw ?? Math.PI / 2, len: c.len || 4.36, wid: c.wid || 1.84 });
        list.push(box);
    }
}

function advance(app, o, x, z, speed, dt) {
    const d = Math.hypot(x - o.x, z - o.z);
    if (d < 0.17) return 0;
    const stop = Math.min(0.93, d);
    const testX = o.x + (x - o.x) * stop / d, testZ = o.z + (z - o.z) * stop / d;
    o.nextPlan -= dt;
    while (o.route.length && distance(o, o.route.at(-1)) < 0.12) o.route.pop();
    if (o.nextPlan <= 0 && (!o.route.length || o.nextPlan < -0.7)) {
        o.route.length = 0;
        if (blocked(app, testX, testZ, o.near) || blocked(app, (o.x + testX) / 2, (o.z + testZ) / 2, o.near)) {
            detour(app, o, x, z);
            o.nextPlan = 0.44;
        }
    }
    const aim = o.route.at(-1);
    const dx = (aim?.x ?? x) - o.x, dz = (aim?.z ?? z) - o.z;
    const len = Math.hypot(dx, dz);
    const step = Math.min(speed * dt, len);
    const nx = o.x + dx / len * step, nz = o.z + dz / len * step;
    if (blocked(app, nx, nz, o.near)) {
        o.route.length = 0;
        return 0;
    }
    o.x = nx;
    o.z = nz;
    o.yaw = turn(o.yaw, Math.atan2(dx, dz), dt, 13);
    return step;
}

function pose(o, moved, dt, t, seated) {
    const { h, car, side } = o;
    const mesh = h.object;
    const speed = dt > 0 ? moved / dt : 0;
    o.pace = damp(o.pace, speed / mesh.scale.y, dt, 12);
    const sex = h.opts.female ? 'f' : 'm';
    if (motionReady()) {
        const clip = clipOf(sex, 'idle1');
        o.phase += moved / (strideLength(sex, o.pace) * mesh.scale.y);
        locomotion(h, sex, o.phase, o.pace, { clip, u: t / clip.dur });
    } else if (o.pace > 0.15) {
        o.phase += moved / (o.pace > 2.4 ? 2.84 : 1.52);
        stride(h, o.phase * TAU, o.pace);
    } else poseHuman(h, 'idle', t);
    const bend = clamp(seated * 1.42, 0, 1);
    // `side`: 1 na porta esquerda da viatura, −1 na direita, em qualquer rumo.
    const sn = Math.sin(car.yaw), cs = Math.cos(car.yaw);
    const bike = twoWheels(car);
    const shift = bike ? BIKE_SIDE : 0.91;
    o.door.visible = !bike && seated > 0 && seated < 1;
    if (o.door.visible) {
        o.door.position.set(car.x + sn * 0.84 + cs * side * 0.92, worldGroundY(car.x, car.z), car.z + cs * 0.84 - sn * side * 0.92);
        const swing = Math.min(1, Math.sin(seated * Math.PI) * 1.7);
        o.door.rotation.y = car.yaw - Math.PI / 2 - side * swing;
    }
    if (bend > 0) {
        h.bones.spine.rotation.x += 0.36 * bend;
        for (const leg of ['L', 'R']) {
            h.bones['thigh' + leg].rotation.x -= 1.1 * bend;
            h.bones['shin' + leg].rotation.x += 1.2 * bend;
        }
    }
    mesh.position.set(o.x - cs * side * shift * bend, worldGroundY(o.x, o.z) - (bike ? 0.05 : 0.35) * bend, o.z + sn * side * shift * bend);
    mesh.rotation.y = o.yaw;
    // Arma apontada com as duas mãos (luta.js decide quando).
    const aim = (o.aim || 0) * (1 - bend);
    if (aim > 0.01) for (const s of [1, -1]) {
        const arm = s > 0 ? h.bones.armL : h.bones.armR, fore = s > 0 ? h.bones.foreL : h.bones.foreR;
        arm.rotation.x += (-1.42 - arm.rotation.x) * aim;
        arm.rotation.z += (-s * 0.28 - arm.rotation.z) * aim;
        fore.rotation.x += (-0.22 - fore.rotation.x) * aim;
    }
}

function release(o) {
    if (o.gen === o.car.gen) o.car.deployed = false;
}

function dismiss(o) {
    release(o);
    o.active = o.ready = o.holding = o.door.visible = o.h.object.visible = false;
    o.fall = null;
}

export class Reforcos {
    constructor(app) {
        this.app = app;
        this.t = 0;
        this.cooldown = 0;
        this.officers = [];
        this.pool = [];
        app.world.parts?.life?.trackOfficers?.(this.pool);
        this.heli = null;
        this.flight = null;
        this.root = new THREE.Group();
        this.root.name = 'reforcos';
        app.scene.add(this.root);
    }

    hit(o, type = 'officer', dx = 1, dz = 0, speed = 8, how, part) {
        if (!(o?.ready || o?.stagger) || type !== 'officer' || !knockDown(o, type, dx, dz, speed, this.app.player.space, how, part)) return false;
        o.ready = false;
        this.app.world.parts?.life?.startle(o.x, o.z);
        return true;
    }

    /** O agente foi puxado para fora da viatura ou caiu da moto. */
    eject(car, x, z, dx, dz, speed = 3, how) {
        let o = this.pool.find((a) => !a.active);
        if (!o) {
            if (this.pool.length >= 8) return;
            o = this.recruit();
        }
        o.car = { x: 1e6, z: 1e6, yaw: 0, dir: car.dir, v: 0, gen: -1, off: true };
        o.gen = 0;
        o.side = 1;
        o.homeX = o.x = x;
        o.homeZ = o.z = z;
        o.yaw = Math.atan2(-dx, -dz);
        o.active = o.ready = o.h.object.visible = true;
        o.returning = false;
        o.fall = o.stagger = o.blow = null;
        o.hp = 120;
        o.age = 1;
        o.phase = o.pace = o.nextPlan = o.withdraw = o.board = 0;
        o.route.length = 0;
        o.h.object.position.set(x, worldGroundY(x, z), z);
        o.h.object.rotation.y = o.yaw;
        this.hit(o, 'officer', dx, dz, speed, how);
    }

    recruit() {
        const h = uniform(this.pool.length % 4, this.app.world.parts?.life?.cast);
        this.root.add(h.object);
        const o = { h, door: door(this.root), r: radius, route: [], near: [] };
        this.pool.push(o);
        o.h.object.visible = o.door.visible = false;
        return o;
    }

    reset() {
        for (const o of this.pool) if (o.active) dismiss(o);
        this.cooldown = 0;
        this.officers.length = 0;
        this.heli = null;
        if (this.flight) this.flight.root.visible = false;
    }

    deploy(car, state) {
        let o = this.pool.find((a) => !a.active);
        // Com oito em cena, o corpo mais antigo dá lugar.
        if (!o && this.pool.length >= 8) {
            o = this.pool.filter((a) => a.fall?.dead).sort((a, b) => b.fall.age - a.fall.age)[0];
            if (!o) return false;
            dismiss(o);
        }
        o ??= this.recruit();
        o.car = car;
        o.gen = car.gen;
        const sn = Math.sin(car.yaw), cs = Math.cos(car.yaw);
        const along = twoWheels(car) ? -0.2 : 0.21, out = twoWheels(car) ? BIKE_SIDE : 1.53;
        const at = (side) => {
            o.side = side;
            o.x = car.x + sn * along + cs * side * out;
            o.z = car.z + cs * along - sn * side * out;
        };
        at((state.x - car.x) * cs - (state.z - car.z) * sn >= 0 ? 1 : -1);
        nearby(this.app, o, this.pool);
        if (blocked(this.app, o.x, o.z, o.near)) {
            at(-o.side);
            if (blocked(this.app, o.x, o.z, o.near)) return false;
        }
        o.homeX = o.x;
        o.homeZ = o.z;
        o.yaw = Math.atan2(cs * o.side, -sn * o.side);
        o.active = car.deployed = o.h.object.visible = true;
        o.returning = o.ready = false;
        o.stagger = o.blow = null;
        o.hp = 120;
        o.age = o.phase = o.pace = o.nextPlan = o.withdraw = o.board = 0;
        o.route.length = 0;
        return true;
    }

    update(dt, state) {
        dt = clamp(dt, 0, 0.1);
        this.t += dt;
        const { player, driver, world } = this.app;
        const patrols = driver.traffic.patrols;
        if (state.level >= HELI) {
            if (!this.flight) {
                const root = new THREE.Group();
                this.root.add(root);
                this.flight = { root, ...aircraft(root), axis: new THREE.Vector3() };
                root.visible = false;
            }
            const h = this.heli = this.flight;
            if (!h.root.visible) {
                h.root.visible = true;
                h.x = state.x + state.dir * 114;
                h.y = 55;
                h.z = state.z + 116;
                h.vx = h.vz = h.power = 0;
                h.aimX = state.x;
                h.aimZ = state.z;
            }
        } else this.heli = null;
        if (this.flight?.root.visible) fly(this.flight, state, this.t, dt, world.sky.night, player);

        const moving = driver.car && Math.abs(driver.car.v) > 1.4;
        const max = Math.min(state.level, 4);
        this.officers.length = 0;
        if (max && !moving && state.seen && this.cooldown <= 0 && this.pool.filter((o) => o.active && !o.fall?.dead).length < max) {
            for (const p of patrols) {
                if (p.off || p.active === false || p.responding === false || p.deployed || Math.abs(p.v) > 0.75 || distance(p, state) > 36) continue;
                if (this.pool.some((o) => o.active && o.car === p)) continue;
                this.cooldown = 0.42;
                if (this.deploy(p, state)) break;
            }
        }
        this.cooldown -= dt;
        for (const o of this.pool) {
            if (!o.active) continue;
            o.age += dt;
            if (o.fall?.dead) {
                o.fall.age += dt;
                const far = distance(o, player);
                if (far > 90 || (o.fall.age > 25 && far > 45)) {
                    dismiss(o);
                    continue;
                }
                pose(o, 0, dt, this.t, 0);
                carry(o);
                fallPose(o);
                continue;
            }
            const sameCar = o.gen === o.car.gen && o.car.deployed && o.car.active !== false && !o.car.off && Math.abs(o.car.v) <= 1.1;
            const range = distance(o, state);
            const close = state.seen && range < 29;
            if (moving || (!sameCar && !close) || !max || range > 72 || this.officers.length >= max) {
                if (!o.returning) {
                    o.returning = true;
                    o.route.length = 0;
                }
                if (moving) release(o);
            } else if (o.returning && close && !o.board) {
                // Se o carro saiu mas o motorista parou de novo, retoma a busca a pé.
                o.returning = false;
                o.withdraw = o.route.length = 0;
            }
            if (o.returning) o.withdraw += dt;
            if (o.withdraw > 9.2) release(o);
            if (o.returning && distance(o, player) > 89) {
                dismiss(o);
                continue;
            }
            if (o.holding && !o.fall) {
                o.ready = true;
                o.returning = false;
                o.age = Math.max(o.age, 1);
                this.officers.push(o);
                pose(o, 0, dt, this.t, 0);
                this.app.patrol.prison.escort(o, dt);
                continue;
            }
            o.grip = 0;
            const home = o.returning && sameCar;
            tickFall(o, dt);
            o.ready = !o.fall && !o.stagger && !o.returning && o.age >= 0.76;
            if (!o.returning) this.officers.push(o);
            let seated = sameCar ? Math.max(0, 1 - o.age / 0.76) : 0;
            let moved = 0;
            if (o.fall) {
                pose(o, 0, dt, this.t, 0);
                carry(o);
                fallPose(o);
                continue;
            }
            if (home && (o.board || (o.age >= 0.85 && Math.hypot(o.x - o.homeX, o.z - o.homeZ) < 0.29))) {
                o.board += dt;
                seated = o.board / 0.71;
                if (seated >= 1) {
                    dismiss(o);
                    continue;
                }
            } else if (seated === 0) {
                nearby(this.app, o, this.pool);
                // Se a viatura partiu, sai andando pela calçada em vez de sumir em frente à câmera.
                const exitDir = o.homeX > 0 ? -1 : 1;
                const x = home ? o.homeX : o.returning ? o.x + exitDir * 12 : state.x;
                const z = home ? o.homeZ : o.returning ? warpZ(o.x, 0) : state.z;
                const d = Math.hypot(x - o.x, z - o.z);
                if (o.stagger) moved = 0;
                else if (!o.blow && d > (o.returning ? 0.18 : 0.95)) {
                    const speed = o.returning ? (home ? 3.3 : 1.65) : state.seen ? 4.2 + state.level * 0.18 : 2.1;
                    moved = advance(this.app, o, x, z, speed, dt);
                }
                if (!moved && d > 0.1) o.yaw = turn(o.yaw, Math.atan2(x - o.x, z - o.z), dt, 9);
            }
            pose(o, moved, dt, this.t, seated);
            if (o.stagger) this.app.brawl.flinch(o, dt);
            else this.app.brawl.baton(o, dt);
        }
    }
}

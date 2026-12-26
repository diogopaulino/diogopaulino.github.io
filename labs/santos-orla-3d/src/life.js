/**
 * Vida na orla: gente de verdade (corpos de figure.js, multidão instanciada de crowd.js e
 * marcha procedural do kit gfx/human) — pedestres no calçadão, no passeio da praia e nos
 * caminhos do jardim, corredores, quem passeia com cachorro, ciclistas na ciclovia, gente
 * nos bancos, nas mesas dos quiosques, nas cadeiras e cangas da praia, rodas de conversa,
 * banhistas com água pela cintura, surfistas esperando a série no José Menino, pescadores
 * no deck e gaivotas/urubus planando.
 *
 * Regras:
 *   - quem anda segue um "trilho" z = f(x) e inverte nas pontas do seu trecho; a fase da
 *     marcha avança com a distância (cadência 1,45 passo/m) → o pé não desliza;
 *   - velocidades: caminhada 1,0–1,45 m/s, trote 2,6–3,9 m/s, bike 4,6–7,2 m/s (16–26 km/h);
 *   - desvio: quem vem de frente se mantém à direita (mão brasileira: +z indo para leste)
 *     e ninguém atravessa o visitante — abre ~1,2 m de lado e reduz o passo
 *       v = v_cruzeiro · clamp((distância − 0,6) / 2,5, 0,25, 1);
 *   - ciclistas freiam para o visitante na ciclovia e seguem quem vai à frente
 *       v_alvo = min(v_cruzeiro, v_líder se vão < 5 m, (vão − 1,5)·1,2 s⁻¹), a ≤ 1 m/s², freio 3,5 m/s²;
 *   - alcance: ao nível da rua a pessoa some depois de ~140 m (< 5 px), mais longe em voo;
 *   - aves: um único InstancedMesh; a batida de asa é feita no vertex shader
 *       y += |aWing| · sin(t·f + fase) · amplitude   (urubus planam: amplitude ≈ 0).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pose, ride, stride } from './people.js';
import { SKIN_TONES, HAIR_TONES } from '../../shared/gfx/human.js';
import { Crowd } from './crowd.js';
import { seeded, paint } from '../../shared/gfx/core.js';
import { ZONES, CANALS, LAND_Y, PLATFORMS, WALK, groundY, seaDepth, shoreline } from './config.js';
import { gardenPathA, gardenPathB, X_WEST, X_EAST } from './terrain.js';
import { P, propMaterial } from './props.js';

const SHIRTS = [0x2c6ea0, 0xd84a3a, 0xf2c230, 0x3d8a52, 0xf4f1ea, 0x1a1a1e, 0x8a4ab0, 0xf07a22, 0x1f8a8a, 0xd86a9a, 0x9aa0a8, 0x224488];
const BOTTOMS = [0x2a303a, 0x3d4856, 0xd9d2c0, 0x1e242c, 0x4a6a8a, 0x6a5a48, 0x15171a];
const SWIM = [0xd8283a, 0x1f6fb8, 0x15171a, 0xf2c230, 0x22aa88, 0xe86aa8, 0xf4f1ea, 0xf07a22];

const PASTEL = [0xf4f1ea, 0xf2c230, 0xe86a5a, 0x3f8fb8, 0x2a7d74, 0xc65a8a, 0x23344e, 0xe9dcc3];
const HATS = [0xe8dcb8, 0xd9c08a, 0xf4f1ea];
const CAPS = [0x224488, 0xf4f1ea, 0x15171a, 0xc93a31, 0x2f6b56];

/** Sorteia quem é a pessoa: corpo (tipo de malha), medidas, cores e estampa. */
function outfit(rnd, kind) {
    const age = rnd();
    const look = {
        skin: rnd.pick(SKIN_TONES), hair: age > 0.84 ? 0xb8b0a6 : rnd.pick(HAIR_TONES),
        build: 0.93 + rnd() * 0.17, bottomPattern: 0, shoe: rnd.pick([0xf2f0ea, 0x2a2a2e, 0x8a5a34, 0x2f5d8a])
    };
    const who = {
        beach: ['banhista', 'banhista', 'biquini', 'biquini', 'canga', 'crianca'],
        jog: ['bone', 'esportiva', 'esportiva', 'homem'],
        bike: ['bone', 'esportiva', 'homem', 'moca'],
        surf: ['surfista'], fish: ['senhor'],
        street: ['homem', 'homem', 'vestido', 'vestido', 'moca', 'moca', 'senhor', 'bone', 'esportiva', 'crianca']
    }[kind];
    look.kind = rnd.pick(who);
    const female = ['vestido', 'esportiva', 'moca', 'biquini', 'canga'].includes(look.kind);
    look.height = look.kind === 'crianca' ? 1.02 + rnd() * 0.32 : (female ? 1.62 : 1.75) * (0.95 + rnd() * 0.1);
    look.top = rnd.pick(SHIRTS);
    look.bottom = rnd.pick(BOTTOMS);
    look.hat = rnd.pick(HATS);
    look.pattern = rnd.pick([0, 0, 0, 1, 3, 4, 5, 5]);
    if (look.kind === 'bone') look.hat = rnd.pick(CAPS);
    if (look.kind === 'vestido') {
        look.top = rnd.pick(PASTEL);
        look.pattern = rnd.pick([0, 2, 2, 1]);
        look.hat = rnd.pick([0xb98a4e, 0x7a4a2c, 0xe9dcc3, 0x23344e]);
    }
    if (look.kind === 'esportiva') {
        look.bottom = rnd.pick([0x15171a, 0x23344e, 0x3d2a4a, 0x2a4a4a]);
        look.pattern = rnd.pick([0, 0, 3]);
        look.shoe = rnd.pick([0xf2f0ea, 0xd8f23a, 0xf07a22, 0xe86aa8]);
    }
    if (look.kind === 'moca') look.hat = rnd.pick([0x23344e, 0xb45a2c, 0x2f6b56, 0xc65a8a]);
    if (look.kind === 'senhor') look.pattern = rnd.pick([0, 0, 1, 4]);
    if (look.kind === 'banhista') {
        look.bottom = rnd.pick(SWIM);
        look.bottomPattern = rnd.pick([0, 0, 2, 1]);
    }
    if (look.kind === 'biquini') look.top = look.bottom = rnd.pick(SWIM);
    if (look.kind === 'canga') {
        look.top = rnd.pick(SWIM);
        look.bottom = rnd.pick(PASTEL);
        look.bottomPattern = 2;
        look.pattern = 0;
    }
    if (look.kind === 'surfista') {
        look.top = look.bottom = 0x15171a;
        look.pattern = rnd.pick([0, 3]);
    }
    return look;
}

// A bicicleta do visitante anima ambas as rodas no mesmo lote. Para os
// demais ciclistas fundimos as rodas ao quadro de cada instância.
export function wheelGeometry(detail = false) {
    const tire = new THREE.TorusGeometry(0.33, 0.028, detail ? 9 : 6, detail ? 36 : 20);
    const rim = new THREE.TorusGeometry(0.3, 0.012, 4, detail ? 32 : 16);
    const parts = [
        P.geo(tire.rotateY(Math.PI / 2), 0x1d1f23),
        P.geo(rim.rotateY(Math.PI / 2), 0xb8bcc0)
    ];
    const pairs = detail ? 10 : 6;
    for (let s = 0; s < pairs; s++) {
        parts.push(P.box(0.005, 0.6, 0.005, 0, 0, 0, 0xb8bcc0, 0, s * Math.PI / pairs));
    }
    if (detail) {
        parts.push(P.cyl(0.028, 0.028, 0.11, 0, 0, 0, 0x94989d, 12, 0, Math.PI / 2));
        for (const side of [-1, 1]) {
            parts.push(P.box(0.009, 0.085, 0.022, 0, side * 0.238, 0, 0xf7a638));
        }
    }
    return P.merge(parts);
}

export function bikeGeometry(rolling = false, frameColor = 0xffffff) {
    const D = 0x1d1f23;
    const parts = [];
    if (rolling) {
        // Cubo, corrente e refletor traseiro. Apenas o quadro recebe a tinta.
        parts.push(P.cyl(0.06, 0.06, 0.018, 0.055, 0.36, -0.53, 0x65696c, 12, 0, Math.PI / 2));
        for (const side of [-1, 1]) {
            parts.push(P.tube([[0.055, 0.36 + side * 0.06, -0.53], [0.055, 0.34 + side * 0.09, -0.06]], 0.006, D));
            parts.push(P.box(0.12, 0.033, 0.033, side * 0.2, 1.02, 0.33, D));
        }
        parts.push(P.box(0.08, 0.045, 0.025, 0, 0.912, -0.265, 0xbc1e11));
    } else {
        const wheel = wheelGeometry();
        parts.push(wheel.clone().translate(0, 0.36, -0.53), wheel.translate(0, 0.36, 0.53));
    }
    const F = frameColor;
    parts.push(P.tube([[0, 0.36, -0.53], [0, 0.78, -0.2]], 0.018, F), P.tube([[0, 0.78, -0.2], [0, 0.84, 0.36]], 0.02, F));
    parts.push(P.tube([[0, 0.36, -0.53], [0, 0.34, -0.06], [0, 0.84, 0.36]], 0.02, F), P.tube([[0, 0.34, -0.06], [0, 0.78, -0.2], [0, 0.96, -0.24]], 0.018, F));
    parts.push(P.tube([[0, 0.36, 0.53], [0, 0.86, 0.37], [0, 1.02, 0.33]], 0.018, 0xb8bcc0));
    parts.push(P.box(0.5, 0.025, 0.025, 0, 1.02, 0.33, D), P.box(0.13, 0.04, 0.26, 0, 0.98, -0.25, D));
    parts.push(P.cyl(0.09, 0.09, 0.02, rolling ? 0.055 : 0, 0.34, -0.06, 0xb8bcc0, 10, 0, Math.PI / 2));
    return P.merge(parts);
}

function birdGeometry() {
    const body = new THREE.SphereGeometry(1, 8, 6);
    body.scale(0.09, 0.08, 0.3);
    const parts = [];
    const add = (g, wingFn) => {
        const n = g.index ? g.toNonIndexed() : g;
        n.deleteAttribute('uv');
        const p = n.attributes.position;
        const w = new Float32Array(p.count);
        for (let i = 0; i < p.count; i++) w[i] = wingFn(p.getX(i));
        n.setAttribute('aWing', new THREE.BufferAttribute(w, 1));
        n.computeVertexNormals();
        parts.push(n);
    };
    add(body, () => 0);
    for (const s of [-1, 1]) {
        const g = new THREE.BufferGeometry();
        // asa em 2 segmentos (braço + mão), afilando
        const v = [
            [0, 0, 0.1], [0, 0, -0.1], [s * 0.38, 0, 0.11], [0, 0, -0.1], [s * 0.38, 0, -0.07], [s * 0.38, 0, 0.11],
            [s * 0.38, 0, 0.11], [s * 0.38, 0, -0.07], [s * 0.78, 0, 0.0]
        ];
        const order = s > 0 ? v : v.map((_, i, a) => a[i - (i % 3) + (2 - (i % 3))]);
        g.setAttribute('position', new THREE.Float32BufferAttribute(order.flat(), 3));
        add(g, (x) => Math.abs(x));
    }
    const tail = new THREE.BufferGeometry();
    tail.setAttribute('position', new THREE.Float32BufferAttribute([0.05, 0, -0.26, -0.05, 0, -0.26, 0, 0, -0.44], 3));
    add(tail, () => 0);
    return mergeGeometries(parts);
}

export function createLife(quality, terrain, props) {
    const root = new THREE.Group();
    root.name = 'life';
    const rnd = seeded(0x71fe);
    const actors = [];
    const walkers = [];

    const low = quality.id === 'low';
    const crowd = new Crowd(quality.people * 2 + 56, low);
    root.add(crowd.root);
    const spawn = (look, mode) => {
        const h = crowd.add(look);
        h.mode = mode;
        h.t0 = rnd() * 20;
        h.phase = rnd() * 6;
        actors.push(h);
        return h;
    };

    const canalSpan = (x) => {
        let a = X_WEST + 4;
        let b = X_EAST - 3;
        for (const c of CANALS) {
            if (c.x < x) a = Math.max(a, c.x + c.width / 2 + 2.5);
            else b = Math.min(b, c.x - c.width / 2 - 2.5);
        }
        return [a, b];
    };

    // ---------- pedestres ----------
    const lanes = [
        { z: () => -1.6, w: 0.8, n: 0.2, span: null, kind: 'street' },                 // calçadão (lado da avenida)
        { z: () => 1.3, w: 1.0, n: 0.2, span: null, kind: 'street' },                  // calçadão (lado do jardim)
        { z: () => 43.0, w: 1.4, n: 0.2, span: null, kind: 'street' },                 // passeio da praia
        { z: gardenPathA, w: 0.5, n: 0.12, span: 'canal', kind: 'street' },
        { z: gardenPathB, w: 0.4, n: 0.08, span: 'canal', kind: 'street' },
        { z: (x) => shoreline(x) - 3.5, w: 1.6, n: 0.2, span: null, kind: 'beach' } // beira d'água
    ];
    const nWalk = Math.round(quality.people * 0.52);
    for (let i = 0; i < nWalk; i++) {
        let r = rnd();
        let lane = lanes[lanes.length - 1];
        for (const l of lanes) {
            if (r < l.n) { lane = l; break; }
            r -= l.n;
        }
        const jog = lane.kind === 'street' && !lane.span && rnd() < 0.2;
        const x = -330 + rnd() * 665;
        // Evita que o caminho do jardim atravesse a fonte, o bonde e o Aquário.
        const [a, b] = lane.kind === 'beach' || lane.span === 'canal' ? canalSpan(x) : [-342, 346];
        if (b - a < 12 || (lane.kind === 'beach' && (x < -296 || x > 246))) continue;
        let start = lane.kind === 'beach' ? Math.max(a, -296) : a;
        let end = lane.kind === 'beach' ? Math.min(b, 246) : b;
        if (lane.span) {
            for (const [west, east] of [[-124, -89], [164, 186], [246, 288]]) {
                if (x < (west + east) / 2) end = Math.min(end, west);
                else start = Math.max(start, east);
            }
            if (end - start < 10) continue;
        }
        const h = spawn(outfit(rnd, jog ? 'jog' : lane.kind), jog ? 'run' : 'walk');
        Object.assign(h, {
            x: Math.min(end - 1, Math.max(start + 1, x)), lane, off: (rnd() - 0.5) * 2 * lane.w, dir: rnd.sign(),
            speed: (jog ? 3.1 : 1.15) * (0.85 + rnd() * 0.4), a: start, b: end, stride: h.height / 1.75
        });
        h.cur = h.speed;
        h.dodge = 0;
        walkers.push(h);
    }
    // Gente em duplas na avenida e na praia. A mesma velocidade mantém
    // o par junto, mas as fases são individuais e cada um desvia do visitante.
    for (let i = 0; i < (quality.id === 'low' ? 6 : 12); i++) {
        const dir = i % 2 ? -1 : 1;
        for (let j = 0; j < 2; j++) {
            const h = spawn(outfit(rnd, i % 3 === 2 ? 'beach' : 'street'), 'walk');
            Object.assign(h, { x: -88 + i * 53 - (i > 7 ? 675 : 0) + j * 0.28,
                lane: lanes[i % 3], off: j * 0.88 - 0.4, dir, a: -342, b: 346,
                speed: 1.09 + i * 0.028, cur: 1.09, dodge: 0, stride: h.height / 1.75 });
            walkers.push(h);
        }
    }
    const laneGroups = lanes.map((l) => walkers.filter((w) => w.lane === l));

    // ---------- sentados: bancos, mesas dos quiosques, cadeiras e cangas ----------
    const take = (list) => list.splice(Math.floor(rnd() * list.length), 1)[0];
    const seat = (look, mode, x, y, z, ry, lift) => {
        const h = spawn(look, mode);
        h.object.position.set(x, y + lift - 0.52 * h.object.scale.y, z);
        h.object.rotation.y = ry;
        return h;
    };
    const adult = (kind) => {
        let look;
        do look = outfit(rnd, kind); while (look.kind === 'crianca');
        return look;
    };
    const benches = [...props.benches];
    const chairs = [...props.chairs];
    const seats = [...props.seats];
    const towels = [...props.towels];
    for (let i = Math.min(benches.length, Math.round(quality.people * 0.16)); i > 0; i--) {
        const b = take(benches);
        const side = rnd.sign();
        seat(adult('street'), rnd() < 0.4 ? 'cross' : 'sit', b.x + side * 0.42, b.y, b.z - 0.06, b.ry || 0, 0.56);
        if (rnd() < 0.4) seat(adult('street'), 'sit', b.x - side * 0.36, b.y, b.z - 0.06, (b.ry || 0) + side * 0.25, 0.56);
    }
    for (let i = Math.min(seats.length, Math.round(quality.people * 0.3)); i > 0; i--) {
        const c = take(seats);
        seat(adult(rnd() < 0.7 ? 'street' : 'beach'), rnd() < 0.45 ? 'drink' : 'sit', c.x, LAND_Y, c.z, c.ry, 0.53);
    }
    for (let i = Math.min(chairs.length, Math.round(quality.people * 0.34)); i > 0; i--) {
        const c = take(chairs);
        seat(adult('beach'), 'lounge', c.x, c.y, c.z - 0.05, c.ry || 0, 0.36);
    }
    for (let i = Math.min(towels.length, Math.round(quality.people * 0.16)); i > 0; i--) {
        const c = take(towels);
        const h = spawn(adult('beach'), 'lie');
        h.object.position.set(c.x, c.y + 0.03, c.z);
        h.object.rotation.y = (c.ry || 0) + Math.PI;
    }

    // ---------- banhistas, rodas de conversa e crianças na beira ----------
    const clear = (x) => !CANALS.some((c) => Math.abs(x - c.x) < 8) && !PLATFORMS.some((p) => x > p.x0 - 2 && x < p.x1 + 2);
    const nBath = Math.round(quality.people * 0.3);
    for (let i = 0; i < nBath; i++) {
        const x = -300 + rnd() * 541;
        if (!clear(x)) continue;
        const inWater = rnd() < 0.62;
        const z = inWater ? shoreline(x) + 12 + rnd() * 22 : 55 + rnd() * (shoreline(x) - 62);
        const h = spawn(outfit(rnd, 'beach'), rnd.pick(inWater ? ['idle', 'wave', 'hips', 'idle'] : ['hips', 'phone', 'idle', 'talk']));
        h.object.position.set(x, groundY(x, z), z);
        h.object.rotation.y = inWater ? (rnd() - 0.5) * 2.4 : rnd() * Math.PI * 2;
        h.water = inWater;
    }
    const talks = [[-84, 41.6], [-30, 43.8], [38, 42.4], [118, 41.8], [-156, 43.4], [-20, 74], [62, 80], [-206, 78], [-60, 0.9], [96, 0.8]];
    for (let i = 0; i < Math.round(talks.length * (low ? 0.4 : 1)); i++) {
        const [cx, cz] = talks[i];
        if (!clear(cx)) continue;
        const n = 2 + Math.floor(rnd() * 2);
        const turn = rnd() * 6.28;
        for (let k = 0; k < n; k++) {
            const a = turn + (k / n) * Math.PI * 2;
            const h = spawn(adult(cz > 50 ? 'beach' : 'street'), rnd.pick(['talk', 'hips', 'idle', 'phone']));
            h.object.position.set(cx + Math.cos(a) * 0.62, groundY(cx, cz), cz + Math.sin(a) * 0.62);
            h.object.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a));
        }
    }

    // ---------- surfistas (José Menino) ----------
    const boardGeo = (() => {
        const g = new THREE.SphereGeometry(1, 12, 6);
        g.scale(0.27, 0.035, 1.0);
        return paint(g.toNonIndexed(), 0xffffff);
    })();
    const surfers = [];
    const boardPose = {};
    const nSurf = low ? 2 : 5;
    const boards = new THREE.InstancedMesh(boardGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 }), nSurf);
    boards.frustumCulled = false;
    const bc = new THREE.Color();
    for (let i = 0; i < nSurf; i++) {
        const h = spawn(outfit(rnd, 'surf'), 'sit');
        h.x = -310 + rnd() * 90;
        h.z = 172 + rnd() * 22;
        h.yaw = Math.PI + (rnd() - 0.5) * 0.8;
        boards.setColorAt(i, bc.set(rnd.pick([0xf4f1ea, 0xf2e23a, 0x6ad0e0, 0xf07a5a])));
        surfers.push(h);
    }
    if (boards.instanceColor) boards.instanceColor.needsUpdate = true;
    root.add(boards);

    // ---------- pescadores no deck ----------
    const deck = PLATFORMS[1];
    const rodParts = [];
    const fishers = [];
    for (let i = 0; i < (low ? 2 : 4); i++) {
        const side = i % 2 ? 1 : -1;
        const z = 112 + i * 6.4;
        const x = side > 0 ? deck.x1 - 0.75 : deck.x0 + 0.75;
        const h = spawn(outfit(rnd, 'fish'), 'lean');
        h.object.position.set(x, LAND_Y, z);
        h.object.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
        fishers.push(h);
        rodParts.push(P.tube([[x + side * 0.3, LAND_Y + 1.05, z], [x + side * 1.6, LAND_Y + 2.2, z], [x + side * 3.2, LAND_Y + 2.7, z]], 0.012, 0x3a2a1c, 4));
        rodParts.push(P.box(0.004, 2.9, 0.004, x + side * 3.2, LAND_Y + 1.25, z, 0xdedede));
    }
    if (rodParts.length) root.add(new THREE.Mesh(mergeGeometries(rodParts), propMaterial()));

    // ---------- ciclistas ----------
    const bikeGeo = bikeGeometry();
    const bikes = new THREE.InstancedMesh(bikeGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.5 }), quality.cyclists);
    bikes.castShadow = true;
    bikes.frustumCulled = false;
    const cyclists = [];
    for (let i = 0; i < quality.cyclists; i++) {
        const dir = i % 2 ? 1 : -1;
        const h = spawn(outfit(rnd, 'bike'), 'cycle');
        Object.assign(h, {
            x: -335 + rnd() * 670, dir, z: (ZONES.bike[0] + ZONES.bike[1]) / 2 + dir * 0.7, speed: 4.6 + rnd() * 2.6, index: i
        });
        h.cur = h.speed;
        h.bikeColor = rnd.pick([0xd8283a, 0x1f6fb8, 0xf2c230, 0x15171a, 0x22aa88, 0xf4f1ea]);
        bikes.setColorAt(i, bc.set(h.bikeColor));
        cyclists.push(h);
    }
    if (bikes.instanceColor) bikes.instanceColor.needsUpdate = true;
    root.add(bikes);

    // ---------- aves ----------
    const birdMat = new THREE.MeshStandardMaterial({ vertexColors: false, color: 0xffffff, roughness: 0.8, side: THREE.DoubleSide });
    const uBird = { value: 0 };
    birdMat.onBeforeCompile = (sh) => {
        sh.uniforms.uBirdTime = uBird;
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nattribute float aWing;\nattribute vec2 aFlap;\nuniform float uBirdTime;')
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                float bw = sin(uBirdTime * aFlap.x + aFlap.y);
                transformed.y += aWing * (bw * aFlap.x * 0.055 + 0.12 + aWing * 0.1);`);
    };
    birdMat.customProgramCacheKey = () => 'orlaBird';
    const birdGeo = birdGeometry();
    const nBirds = quality.birds;
    const flap = new Float32Array(nBirds * 2);
    const birdList = [];
    const birdMesh = new THREE.InstancedMesh(birdGeo, birdMat, nBirds);
    birdMesh.frustumCulled = false;
    for (let i = 0; i < nBirds; i++) {
        const vulture = i % 4 === 3;
        flap[i * 2] = vulture ? 0.6 : 7 + rnd() * 4;
        flap[i * 2 + 1] = rnd() * 6.28;
        birdMesh.setColorAt(i, bc.set(vulture ? 0x1a1a1c : 0xf2f2ee));
        birdList.push({
            cx: -320 + rnd() * 640, cz: vulture ? -40 + rnd() * 80 : 70 + rnd() * 120,
            r: vulture ? 40 + rnd() * 50 : 14 + rnd() * 30, h: vulture ? 70 + rnd() * 60 : LAND_Y + 6 + rnd() * 16,
            w: (vulture ? 0.12 : 0.3 + rnd() * 0.25) * rnd.sign(), ph: rnd() * 6.28, scale: vulture ? 2.3 : 1.25
        });
    }
    birdGeo.setAttribute('aFlap', new THREE.InstancedBufferAttribute(flap, 2));
    if (birdMesh.instanceColor) birdMesh.instanceColor.needsUpdate = true;
    root.add(birdMesh);

    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const v = new THREE.Vector3();
    const s = new THREE.Vector3();
    const one = new THREE.Vector3(1, 1, 1);
    const cam = new THREE.Vector3();
    const camFwd = new THREE.Vector3();
    let frame = 0;
    let spread = 1;

    function update(t, dt, ctx) {
        frame++;
        if (ctx?.camera) {
            cam.copy(ctx.camera.position);
            ctx.camera.getWorldDirection(camFwd);
            // meia-diagonal do campo de visão: cone que contém o frustum
            const tan = Math.tan(THREE.MathUtils.degToRad(ctx.camera.fov) / 2) / ctx.camera.zoom;
            spread = tan * Math.hypot(1, ctx.camera.aspect);
        }
        const ocean = ctx?.ocean;

        const player = ctx?.player;
        const px = player ? player.x : 1e9;
        const pz = player ? player.z : 1e9;
        for (let li = 0; li < laneGroups.length; li++) {
            const group = laneGroups[li];
            for (let i = 0; i < group.length; i++) {
                const h = group[i];
                const zl = h.lane.z(h.x) + h.off;
                // visitante à frente no caminho: abre espaço e reduz o passo
                let slow = 1;
                let dodge = 0;
                const ahead = (px - h.x) * h.dir;
                const lat = pz - zl; // relativo ao trilho (sem o desvio) → sem oscilar
                if (ahead > -0.6 && ahead < 3.6 && Math.abs(lat) < 1.15) {
                    dodge = lat > 0 ? -1.2 : 1.2;
                    slow = Math.min(1, Math.max(0.25, (ahead - 0.6) / 2.5));
                }
                // pedestre vindo de frente: cada um à sua direita
                for (let j = 0; j < group.length && !dodge; j++) {
                    const o = group[j];
                    if (o === h || o.dir === h.dir) continue;
                    const d = (o.x - h.x) * h.dir;
                    if (d > 0 && d < 4 && Math.abs(o.off - h.off) < 0.7) dodge = 0.55 * h.dir;
                }
                h.dodge += (dodge - h.dodge) * (1 - Math.exp(-3 * dt));
                h.cur += (h.speed * slow - h.cur) * (1 - Math.exp(-4 * dt));
                h.x += h.dir * h.cur * dt;
                if (h.x > h.b) { h.x = h.b; h.dir = -1; }
                if (h.x < h.a) { h.x = h.a; h.dir = 1; }
                const z = h.lane.z(h.x) + h.off + h.dodge;
                const dz = h.lane.z(h.x + h.dir * 0.5) - h.lane.z(h.x) + (dodge - h.dodge) * 0.36;
                h.object.position.set(h.x, groundY(h.x, z), z);
                const turn = Math.atan2(h.dir * 0.5, dz) - h.object.rotation.y;
                h.object.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (frame === 1 ? 1 : 1 - Math.exp(-7 * dt));
                h.phase += h.cur * dt * Math.PI * 2 / ((h.mode === 'run' ? WALK.cycleRun : WALK.cycleWalk) * h.stride);
            }
        }
        let visibleBikes = 0;
        // Ciclovia reservada durante a tomada de tempo.
        bikes.visible = !player?.onCourse;
        for (let i = 0; i < cyclists.length; i++) {
            const h = cyclists[i];
            let target = h.speed;
            // visitante na ciclovia à frente
            const ahead = (px - h.x) * h.dir;
            if (ahead > 0 && ahead < 14 && Math.abs(pz - h.z) < 1.0) target = Math.min(target, Math.max(0, (ahead - 1.5) * 1.2));
            // ciclista mais lento à frente, mesmo sentido
            for (let j = 0; j < cyclists.length; j++) {
                const o = cyclists[j];
                if (o === h || o.dir !== h.dir) continue;
                const d = (o.x - h.x) * h.dir;
                if (d > 0 && d < 5) target = Math.min(target, o.cur * (d < 2.5 ? 0.8 : 1));
            }
            const a = target > h.cur ? 1.0 : 3.5;
            h.cur += Math.max(-a * dt, Math.min(a * dt, target - h.cur));
            h.x += h.dir * h.cur * dt;
            if (h.x > 346) h.x = -340;
            if (h.x < -340) h.x = 346;
            const yaw = h.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
            h.object.position.set(h.x, LAND_Y - 0.02, h.z);
            h.object.rotation.y = yaw;
            if (h.cur > 0.3) h.phase += h.cur * dt * 1.197;
            q.setFromAxisAngle(v.set(0, 1, 0), yaw);
            m.compose(v.set(h.x, LAND_Y - 0.02, h.z), q, one);
            const range = quality.id === 'low' ? 130 : 220;
            if ((h.x - cam.x) ** 2 + (h.z - cam.z) ** 2 + (h.object.position.y - cam.y) ** 2 * 0.25 < range ** 2) {
                bikes.setMatrixAt(visibleBikes, m);
                bikes.setColorAt(visibleBikes++, bc.set(h.bikeColor));
            }
        }
        bikes.count = visibleBikes;
        bikes.instanceColor.needsUpdate = bikes.instanceMatrix.needsUpdate = true;

        for (let i = 0; i < surfers.length; i++) {
            const h = surfers[i];
            const depth = seaDepth(h.z, h.x);
            const y = ocean.surfaceAt(h.x, h.z, t, depth);
            ocean.floatAt(h.x, h.z, t, h.yaw, 0.88, 0.25, boardPose, Math.min(1, depth * 0.3));
            e.set(boardPose.pitch, h.yaw, boardPose.roll, 'YXZ');
            q.setFromEuler(e);
            // A prancha e o assento compartilham a mesma orientação; o centro
            // de rotação passa pelo assento em vez dos pés submersos.
            h.object.position.set(0, -0.5, 0).applyQuaternion(q);
            h.object.position.add(v.set(h.x, y + 0.02, h.z));
            h.object.quaternion.copy(q);
            m.compose(v, q, one);
            boards.setMatrixAt(i, m);
        }
        boards.instanceMatrix.needsUpdate = true;

        // Fora do campo só importa quem ainda projeta sombra no quadro. Uma pessoa a mais de
        // 140 m tem menos de 5 px; em voo o alcance cresce com a altura.
        const maxDist = (low ? 105 : 140) + Math.max(0, Math.min(75, (cam.y - 12) * 1.4));
        const shadowD2 = (low ? 14 : 24) ** 2;
        crowd.begin();
        for (let i = 0; i < actors.length; i++) {
            const h = actors[i];
            const p = h.object.position;
            const dx = p.x - cam.x;
            const dy = p.y - cam.y;
            const dz = p.z - cam.z;
            const d2 = dx * dx + dz * dz + dy * dy * 0.25;
            const casts = d2 < shadowD2;
            const depth = dx * camFwd.x + (dy + 0.9) * camFwd.y + dz * camFwd.z;
            const off = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - depth * depth));
            if (d2 > maxDist * maxDist || (h.mode === 'cycle' && !bikes.visible)) continue;
            if (!casts && off > depth * spread + 2.5) continue;
            if (h.mode === 'walk' || h.mode === 'run') stride(h, h.phase, h.cur);
            else if (h.mode === 'cycle') ride(h, h.phase);
            else {
                pose(h, h.mode, t + h.t0);
                if (h.water) {
                    const waterY = ocean.surfaceAt(p.x, p.z, t, seaDepth(p.z, p.x));
                    p.y = Math.max(groundY(p.x, p.z), waterY - 1.05 * h.object.scale.y);
                }
            }
            crowd.write(h);
            crowd.show(h, Math.sqrt(d2), casts);
        }
        crowd.end();

        uBird.value = t;
        for (let i = 0; i < birdList.length; i++) {
            const b = birdList[i];
            const a = t * b.w + b.ph;
            const x = b.cx + Math.cos(a) * b.r;
            const z = b.cz + Math.sin(a) * b.r * 0.7;
            const y = b.h + Math.sin(a * 2.3 + b.ph) * 2.2;
            e.set(0, -a + (b.w > 0 ? 0 : Math.PI), (b.w > 0 ? -1 : 1) * 0.28, 'XYZ');
            q.setFromEuler(e);
            m.compose(v.set(x, y, z), q, s.setScalar(b.scale));
            birdMesh.setMatrixAt(i, m);
        }
        birdMesh.instanceMatrix.needsUpdate = true;
    }

    return { root, update, setNight() {}, count: actors.length };
}

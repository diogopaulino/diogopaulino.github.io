/**
 * Trânsito da avenida da praia: carros esculpidos (hatch, sedã, SUV) e ônibus municipais.
 *
 * Carrocerias em cars.js: um material, um desenho por tipo (3 carros + ônibus). A cada
 * quadro só entram no lote os veículos no campo de visão ou perto o bastante para projetar
 * sombra. Sob cada um, sombra de contato suave; à noite, facho dos faróis no asfalto.
 *
 * Dinâmica: Intelligent Driver Model (Treiber, 2000). O obstáculo de cada carro é o mais
 * próximo entre: o da frente; a linha de retenção de semáforo fechado ou de faixa com
 * pedestre (signals.js); o visitante e quem atravessa. O motorista antecipa: conta também quem
 * vai entrar na faixa dele em até 1,8 s, pela velocidade lateral. Freando, acende a luz.
 *
 * Janela: a avenida tem 7,5 km, mas o trânsito só existe a ±R do foco da câmera
 * (R = 480 m no nível alto, 400 no médio, 300 no baixo). Cada faixa é um anel de 2R: quem
 * sai por uma ponta da janela reaparece na outra, a centenas de metros de quem olha.
 *   densidade = a de antes: quality.cars veículos em 4 faixas × 694 m
 *             → um veículo a cada 694·4/cars m por faixa (69 m no alto, 107 no médio, 198 no baixo)
 *   por faixa = 2R ÷ esse intervalo (14 no alto: 56 veículos andando na janela)
 * Os estacionados não andam, então não podem depender da janela: cada vaga de 6,2 m junto
 * ao meio-fio tem endereço fixo (k·6,2 m) e um sorteio próprio decide se há carro nela,
 *   ocupação = quality.parked ÷ (2 · 694 / 6,2)      (23 % no alto, 15 % no médio, 7 % no baixo)
 * fora de canal, faixa de pedestres, boca de rua e ponto de ônibus. Voltar ao mesmo
 * quarteirão encontra os mesmos carros parados.
 *
 * Soltos: um carro que alguém dirige (visitante, viatura) ou que levou uma batida sai do trilho e
 * vira um veículo com física própria (veiculo.js). São FREE vagas; quando faltam, some o mais
 * distante fora de vista. Quem foi tirado da faixa volta ao anel pela ponta, a R m do foco; a vaga
 * de onde saiu um estacionado fica vazia. O trânsito enxerga os soltos como obstáculos, no mesmo
 * IDM; parado atrás de um até a paciência acabar, o motorista troca de faixa se houver 12 m livres nela.
 *
 * Temperamento: cada motorista tem o seu (TEMPERS), sorteado com o carro. Muda a velocidade
 * desejada, a distância que deixa, a paciência antes de buzinar e trocar de faixa e o que faz
 * depois de uma batida (jogo.js): `calmo` 40 %, `apressado` 25 %, `medroso` 20 %, `briguento` 15 %.
 *
 * Coordenadas: a conta é feita no corte canônico (as faixas de ZONES); o desenho, o som e a
 * colisão usam z real = warpZ(x, z da faixa) e o rumo acompanha a pista onde ela desvia:
 *   guinada = atan2(sentido, sentido · warpSlope(x, z da faixa)).
 */
import { sideStreets } from './ruas.js';
import * as THREE from 'three';
import { damp, seeded } from '../../shared/gfx/core.js';
import { ZONES, CANALS, LAND_Y, WORLD_WEST, WORLD_EAST, warpZ, unwarpZ, warpSlope } from './config.js';
import { BUS_STOPS as STOPS } from './props.js';
import { CROSSINGS, MOUTHS } from './terrain.js';
import { CAR_KINDS, carBody, carMaterial } from './cars.js';
import { shadowSubset } from './flora.js';
import { JUNCTIONS, carLight, walkTime } from './signals.js';
import { Vehicle, SPECS, overlap, crash } from './veiculo.js';
import { surfaceAt, driveY, offLimits, LANE_N, LANE_S } from './malha.js';

const ROAD_Y = LAND_Y - 0.14;
const CAST = 38; // m: além disso a sombra do sol fica só na sombra de contato

function carShadowTexture() {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 64, 8, 32, 64, 60);
    gr.addColorStop(0, 'rgba(0,0,0,0.68)');
    gr.addColorStop(0.62, 'rgba(0,0,0,0.42)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 128);
    return new THREE.CanvasTexture(c);
}

function headlightBeamTexture() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 256;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 256, 0, 0);
    gr.addColorStop(0, 'rgba(255,244,214,0.55)');
    gr.addColorStop(0.35, 'rgba(255,238,196,0.24)');
    gr.addColorStop(1, 'rgba(255,232,180,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(42, 252);
    g.lineTo(86, 252);
    g.lineTo(126, 4);
    g.lineTo(2, 4);
    g.closePath();
    g.fill();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
}

function glowTexture() {
    const c = document.createElement('canvas');
    c.width = c.height = 32;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(16, 16, 1, 16, 16, 16);
    gr.addColorStop(0, '#fff');
    gr.addColorStop(0.35, 'rgba(255,255,255,0.55)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 32, 32);
    return new THREE.CanvasTexture(c);
}

const PAINT = [
    0xf4f4f2, 0xeeeeea, 0xd8dce0, 0xb5bcc4, 0x7e858e, 0x30353c, 0x181b20,
    0xa6221c, 0x1d437c, 0x5c7482, 0x783222, 0xcbc3b2, 0x2b5c54
];

/** Sorteio fixo por endereço (vaga, lado, canal): inteiro → [0, 1). */
function hash(k, salt) {
    let h = Math.imul(k | 0, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
    return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

const SLOT = 6.2;            // m por vaga junto ao meio-fio
const OLD_LENGTH = 694;      // m de avenida para os quais quality.cars/parked foram calibrados
const mod = (v, n) => ((v % n) + n) % n;
// pontos de ônibus do mapa: [x, lado] com lado −1 = calçada dos prédios, +1 = calçadão
const BUS_STOPS = STOPS.map((b) => [b.x, b.side]);
const near = (list, x, d) => {
    for (let i = 0; i < list.length; i++) if (Math.abs(list[i] - x) < d) return true;
    return false;
};

export const TEMPERS = {
    calmo: { v: 0.94, head: 1.15, wait: 3.2, side: 0 },
    apressado: { v: 1.16, head: 0.72, wait: 0.9, side: 9 },
    medroso: { v: 0.86, head: 1.45, wait: 5, side: 0 },
    briguento: { v: 1.08, head: 0.8, wait: 0.7, side: 14 }
};
const temperOf = (r) => (r < 0.4 ? 'calmo' : r < 0.65 ? 'apressado' : r < 0.85 ? 'medroso' : 'briguento');

export function createTraffic(quality) {
    const root = new THREE.Group();
    root.name = 'traffic';
    const rnd = seeded(0xca55);

    const kinds = CAR_KINDS.map(carBody);

    const R = quality.id === 'low' ? 300 : quality.id === 'medium' ? 400 : 480;
    const span = 2 * R;
    const laneW = (ZONES.roadN[1] - ZONES.roadN[0]) / 3;
    const lanes = [];
    for (let l = 0; l < 2; l++) {
        lanes.push({ z: ZONES.roadS[0] + laneW * (l + 0.5), dir: 1, v0: l ? 11.6 : 13.4, cars: [] });
        lanes.push({ z: ZONES.roadN[1] - laneW * (l + 0.5), dir: -1, v0: l ? 11.6 : 13.4, cars: [] });
    }
    const cars = [];
    const perLane = Math.max(2, Math.round(span / ((OLD_LENGTH * lanes.length) / quality.cars)));
    lanes.forEach((lane, li) => {
        const gap = span / perLane;
        for (let i = 0; i < perLane; i++) {
            // um ônibus municipal a cada sete veículos das faixas da direita
            const isBus = li >= 2 && i % 7 === 3;
            const kind = isBus ? 3 : Math.floor(rnd() * 3);
            const car = {
                lane, x: -R + gap * i + rnd() * gap * 0.55, z: 0, yaw: 0, kind, dir: lane.dir,
                tint: new THREE.Color(isBus ? 0xf5f5f3 : rnd.pick(PAINT)),
                v0: isBus ? 10.5 : lane.v0 * (0.94 + rnd() * 0.12),
                amax: isBus ? 0.9 : 1.5 + rnd() * 0.4,
                v: 0, brake: 0, crew: 0.08 + rnd() * 0.92, held: null, len: kinds[kind].L, wid: kinds[kind].W, honkT: 0, leader: null, lat: 0, stuck: 0, away: 0, temper: temperOf(hash(cars.length, 40)), bored: 0,
                rect: { x0: 1e9, x1: 1e9, z0: 1e9, z1: 1e9 }
            };
            car.v = car.v0 * 0.9;
            cars.push(car);
            lane.cars.push(car);
        }
        link(lane);
    });
    /** Refaz a fila da faixa (cada um segue o próximo no sentido dela; o último, o primeiro do anel). */
    function link(lane) {
        lane.cars.sort((a, b) => (a.x - b.x) * lane.dir);
        lane.cars.forEach((c, i) => { c.leader = lane.cars[(i + 1) % lane.cars.length]; });
    }

    // ---------- estacionados: vagas com endereço fixo, refeitas quando o foco anda 50 m ----------
    const occupancy = quality.parked / ((2 * OLD_LENGTH) / SLOT);
    const streets = sideStreets().cars.filter((c, i) => quality.id !== 'low' || i % 3 === 0);
    // o trecho com mais vagas de rua lateral dá a folga da lista
    let crowd = 0;
    for (let a = 0, b = 0; b < streets.length; b++) {
        while (streets[b].x - streets[a].x > span) a++;
        crowd = Math.max(crowd, b - a + 1);
    }
    const parked = Array.from({ length: Math.ceil((2 * span / SLOT) * Math.min(1, occupancy * 1.5)) + 8 + crowd }, () => ({
        x: 0, z: 0, yaw: 0, kind: 0, dir: 1, id: 0, gone: false, tint: new THREE.Color(), rect: { x0: 1e9, x1: 1e9, z0: 1e9, z1: 1e9 }
    }));
    let parkedCount = 0;
    let parkedCell = NaN;
    const emptied = new Set();   // vagas de onde o carro já saiu
    const crossings = CROSSINGS;
    const freeSlot = (x, north) => {
        if (x < WORLD_WEST + 40 || x > WORLD_EAST - 40) return false;
        for (const c of CANALS) if (Math.abs(x - c.x) < c.gap / 2 + 13) return false;
        if (near(crossings, x, 6.5)) return false;
        // as ruas desembocam na pista dos prédios; do lado da praia o meio-fio é contínuo
        if (north) for (const q of MOUTHS) if (Math.abs(x - q.x) < q.half + 4.5) return false;
        for (const [bx, side] of BUS_STOPS) if ((side < 0) === north && Math.abs(x - bx) < 14) return false;
        return true;
    };
    function park(fx) {
        parkedCell = Math.floor(fx / 50);
        parkedCount = 0;
        const k0 = Math.ceil((fx - R) / SLOT);
        const k1 = Math.floor((fx + R) / SLOT);
        for (let k = k0; k <= k1 && parkedCount < parked.length; k++) {
            for (let side = 0; side < 2 && parkedCount < parked.length; side++) {
                if (hash(k, side) >= occupancy || emptied.has(k * 2 + side)) continue;
                const north = side === 0;
                const x = k * SLOT + (hash(k, side + 2) - 0.5) * 0.9;
                if (!freeSlot(x, north)) continue;
                const p = parked[parkedCount++];
                const zc = north ? ZONES.roadN[0] + 1.15 : ZONES.roadS[1] - 1.15;
                p.id = k * 2 + side;
                p.gone = false;
                p.kind = Math.floor(hash(k, side + 4) * 3);
                p.dir = north ? -1 : 1;
                p.x = x;
                p.z = warpZ(x, zc);
                p.yaw = Math.atan2(p.dir, p.dir * warpSlope(x, zc));
                p.tint.set(PAINT[Math.floor(hash(k, side + 6) * PAINT.length)]);
                const body = kinds[p.kind];
                p.rect.x0 = x - body.L / 2;
                p.rect.x1 = x + body.L / 2;
                p.rect.z0 = p.z - body.W / 2;
                p.rect.z1 = p.z + body.W / 2;
            }
        }
        for (let i = 0; i < streets.length; i++) {
            const c = streets[i];
            if (Math.abs(c.x - fx) > R || parkedCount >= parked.length || emptied.has(`s${i}`)) continue;
            const p = parked[parkedCount++];
            p.id = `s${i}`;
            p.gone = false;
            p.kind = Math.floor(c.r * 2.999);
            p.dir = 1;
            p.x = c.x;
            p.z = c.z;
            p.yaw = c.yaw;
            p.tint.set(PAINT[Math.floor(((c.r * 7.3) % 1) * PAINT.length)]);
            const body = kinds[p.kind];
            const hx = Math.abs(Math.sin(c.yaw)) * body.L / 2 + Math.abs(Math.cos(c.yaw)) * body.W / 2;
            const hz = Math.abs(Math.cos(c.yaw)) * body.L / 2 + Math.abs(Math.sin(c.yaw)) * body.W / 2;
            p.rect.x0 = c.x - hx;
            p.rect.x1 = c.x + hx;
            p.rect.z0 = c.z - hz;
            p.rect.z1 = c.z + hz;
        }
        for (let i = parkedCount; i < parked.length; i++) parked[i].rect.x0 = parked[i].rect.x1 = parked[i].rect.z0 = parked[i].rect.z1 = 1e9;
    }

    // ---------- soltos: { on, v, kind, tint, crew, skin, role, siren, input, rect } ----------
    const FREE = quality.id === 'low' ? 9 : quality.id === 'medium' ? 13 : 16;
    const free = Array.from({ length: FREE }, () => ({
        on: false, v: new Vehicle(0), kind: 0, tint: new THREE.Color(), crew: 0, skin: 0, role: '', siren: false, lights: true, age: 0,
        input: { throttle: 0, steer: 0, handbrake: false }, x: 0, z: 0, yaw: 0, cz: 0, hx: 0, hz: 0,
        rect: { x0: 1e9, x1: 1e9, z0: 1e9, z1: 1e9, box: { x: 0, z: 0, s: 0, c: 1, hl: 0, hw: 0 } }
    }));
    /** Copia a pose da física para o que os outros leem (desenho, trânsito, colisão a pé). */
    function mirror(f) {
        const { v, rect } = f;
        f.x = v.x;
        f.z = v.z;
        f.yaw = v.yaw;
        f.cz = unwarpZ(v.x, v.z);
        const s = Math.sin(v.yaw);
        const c = Math.cos(v.yaw);
        const hl = v.spec.L / 2;
        const hw = v.spec.W / 2;
        f.hx = Math.abs(s) * hl + Math.abs(c) * hw;
        f.hz = Math.abs(c) * hl + Math.abs(s) * hw;
        rect.x0 = f.x - f.hx;
        rect.x1 = f.x + f.hx;
        rect.z0 = f.z - f.hz;
        rect.z1 = f.z + f.hz;
        const b = rect.box;
        b.x = f.x;
        b.z = f.z;
        b.s = s;
        b.c = c;
        b.hl = hl;
        b.hw = hw;
    }
    function release(f) {
        f.on = false;
        f.role = '';
        f.siren = false;
        f.rect.x0 = f.rect.x1 = f.rect.z0 = f.rect.z1 = 1e9;
    }
    /** Vaga para mais um solto: livre ou a do largado mais distante (`must` aceita até um à vista). */
    function slot(must = false) {
        let best = null;
        let bestD = must ? 14 : 70;
        for (const f of free) {
            if (!f.on) return f;
            if (f.role !== 'idle' && f.role !== 'wreck') continue;
            const d = Math.hypot(f.x - eye.x, f.z - eye.z);
            if (d > bestD) {
                bestD = d;
                best = f;
            }
        }
        if (best) release(best);
        return best;
    }
    function spawn(kind, x, z, yaw, { role = 'idle', tint = 0xf4f4f2, crew = 0, skin = 0, must = false } = {}) {
        const f = slot(must);
        if (!f) return null;
        f.on = true;
        f.kind = kind;
        f.v.reset(kind, x, z, yaw);
        f.v.off = role === 'idle';
        f.tint.set(tint);
        f.crew = crew;
        f.skin = skin;
        f.role = role;
        f.siren = false;
        f.age = f.burnt = 0;
        f.v.tough = 1;
        f.input.throttle = f.input.steer = 0;
        f.input.handbrake = role === 'idle';
        mirror(f);
        return f;
    }
    /** Tira um carro da faixa; ele volta pela ponta do anel daqui a alguns segundos. */
    function leave(c) {
        const { lane } = c;
        lane.cars.splice(lane.cars.indexOf(c), 1);
        link(lane);
        c.away = 4 + Math.random() * 4;
        c.off = true;
        c.lat = c.stuck = 0;
        c.rect.x0 = c.rect.x1 = 1e9;
    }
    /** Carro de trilho ou estacionado vira solto, com a mesma cor, gente e velocidade. */
    function detach(car, role = 'wreck', must = false) {
        const rail = car.lane !== undefined;
        const f = spawn(car.kind, car.x, car.z, car.yaw, { role, tint: car.tint, crew: car.crew || 0, must });
        if (f) f.temper = car.temper || 'calmo';
        if (!f) return null;
        if (rail) {
            f.v.u = car.v;
            f.v.dist = car.x * car.dir;
            f.v.off = false;
            f.input.handbrake = true;
            leave(car);
        } else {
            emptied.add(car.id);
            car.gone = true;
            car.rect.x0 = car.rect.x1 = car.rect.z0 = car.rect.z1 = 1e9;
        }
        return f;
    }
    const eye = new THREE.Vector3();
    const proxy = new Vehicle(0);
    const boxOf = (o, kind) => ({ x: o.x, z: o.z, yaw: o.yaw, hl: SPECS[kind].L / 2, hw: SPECS[kind].W / 2 });
    const field = { surface: surfaceAt, ground: driveY, solid: null };
    let onCrash = null;
    /** Física dos soltos: roda antes da câmera, para o carro do visitante não atrasar um quadro. */
    function simulate(dt, space) {
        field.space = space;
        field.solid ||= (x, z, r) => offLimits(x, z, r) || field.space.solid(x, z, r);
        for (const f of free) {
            if (!f.on) continue;
            f.age += dt;
            const bump = f.v.update(dt, f.input, field);
            if (bump > 1.2) onCrash?.(f, null, bump, f.v.contact);
        }
        for (let i = 0; i < free.length; i++) {
            const a = free[i];
            if (!a.on) continue;
            for (let j = i + 1; j < free.length; j++) {
                const b = free[j];
                if (!b.on || (a.v.asleep && b.v.asleep) || Math.abs(a.v.x - b.v.x) > 16 || Math.abs(a.v.z - b.v.z) > 16) continue;
                const hit = crash(a.v, b.v);
                if (hit > 1.2) onCrash?.(a, b, hit, a.v.contact);
            }
            if (a.v.asleep) continue;
            const box = boxOf(a.v, a.kind);
            const against = (car, v) => {
                if (Math.abs(car.x - a.v.x) > 13 || Math.abs(car.z - a.v.z) > 13) return;
                if (!overlap(box, boxOf(car, car.kind))) return;
                const closing = Math.hypot(a.v.vx - Math.sin(car.yaw) * v, a.v.vz - Math.cos(car.yaw) * v);
                const loose = closing > 1.6 ? detach(car) : null;
                let other = loose?.v;
                if (!other) {
                    other = proxy.reset(car.kind, car.x, car.z, car.yaw);
                    other.mass *= 8;
                    other.inertia *= 8;
                    other.u = v;
                }
                const hit = crash(a.v, other);
                if (hit > 1.2) onCrash?.(a, loose, hit, a.v.contact);
            };
            for (let k = 0; k < cars.length; k++) if (!cars[k].off) against(cars[k], cars[k].v);
            for (let k = 0; k < parkedCount; k++) if (!parked[k].gone) against(parked[k], 0);
        }
        for (const f of free) if (f.on) mirror(f);
    }
    /** Carro mais perto de (x, z) a até `reach` m da lataria: { car, type, d }. */
    function nearest(x, z, reach) {
        let best = null;
        let bestD = reach;
        const offer = (car, type) => {
            const dx = x - car.x;
            const dz = z - car.z;
            if (Math.abs(dx) > 9 || Math.abs(dz) > 9) return;
            const s = Math.sin(car.yaw);
            const c = Math.cos(car.yaw);
            const k = SPECS[car.kind];
            const d = Math.hypot(Math.max(0, Math.abs(dx * s + dz * c) - k.L / 2), Math.max(0, Math.abs(dx * c - dz * s) - k.W / 2));
            if (d < bestD) {
                bestD = d;
                best = { car, type, d };
            }
        };
        for (const c of cars) if (!c.off) offer(c, 'rail');
        for (let i = 0; i < parkedCount; i++) if (!parked[i].gone) offer(parked[i], 'parked');
        for (const f of free) if (f.on && f.role !== 'player') offer(f, 'free');
        return best;
    }

    /** Primeiro carro que a reta (o, d unitário) fura antes de `max` m: { car, type, t }. */
    function ray(o, d, max) {
        let best = null;
        const offer = (car, type) => {
            const dx = o.x - car.x;
            const dz = o.z - car.z;
            if (dx * dx + dz * dz > (max + 8) ** 2) return;
            const s = Math.sin(car.yaw);
            const c = Math.cos(car.yaw);
            const k = SPECS[car.kind];
            const p = [dx * c - dz * s, o.y - (driveY(car.x, car.z) + 0.25), dx * s + dz * c];
            const v = [d.x * c - d.z * s, d.y, d.x * s + d.z * c];
            const lo = [-k.W / 2, 0, -k.L / 2];
            const hi = [k.W / 2, k.H - 0.25, k.L / 2];
            let t0 = 0;
            let t1 = max;
            for (let i = 0; i < 3; i++) {
                const inv = 1 / (Math.abs(v[i]) < 1e-6 ? 1e-6 : v[i]);
                const a = (lo[i] - p[i]) * inv;
                const b = (hi[i] - p[i]) * inv;
                t0 = Math.max(t0, Math.min(a, b));
                t1 = Math.min(t1, Math.max(a, b));
            }
            if (t0 > t1) return;
            max = t0;
            best = { car, type, t: t0 };
        };
        for (const c of cars) if (!c.off) offer(c, 'rail');
        for (let i = 0; i < parkedCount; i++) if (!parked[i].gone) offer(parked[i], 'parked');
        for (const f of free) if (f.on && f.role !== 'player') offer(f, 'free');
        return best;
    }

    const capacity = parked.length + cars.length + FREE;
    const material = carMaterial(quality.id === 'low');
    const meshes = kinds.map((k, ki) => {
        const n = ki === 3 ? cars.length + FREE : capacity;
        const m = new THREE.InstancedMesh(k.geometry, material, n);
        m.name = CAR_KINDS[ki];
        m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        m.instanceColor.setUsage(THREE.DynamicDrawUsage);
        m.geometry.setAttribute('aCrew', new THREE.InstancedBufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage));
        m.geometry.setAttribute('aDrive', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage));
        m.geometry.setAttribute('aSkin', new THREE.InstancedBufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage));
        m.count = 0;
        m.castShadow = true;
        m.receiveShadow = true;
        m.frustumCulled = false;
        shadowSubset(m);
        root.add(m);
        return m;
    });

    // Sombra de contato (AO) sob todos os veículos (estacionados + em movimento) → 1 draw call
    const shadowGeo = new THREE.PlaneGeometry(1, 1);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
        map: carShadowTexture(),
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3
    });
    const contactShadows = new THREE.InstancedMesh(shadowGeo, shadowMat, capacity);
    contactShadows.count = 0;
    contactShadows.frustumCulled = false;
    root.add(contactShadows);

    const mtx = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const pos = new THREE.Vector3();
    const scale = new THREE.Vector3(1, 1, 1);
    const one = new THREE.Vector3(1, 1, 1);

    // retângulos em coordenadas reais; a lista nunca muda de tamanho (world.js guarda as referências)
    const footprints = [...parked.map((p) => p.rect), ...cars.map((c) => c.rect), ...free.map((f) => f.rect)];

    // Facho dos faróis no asfalto (as luzes em si são emissivas no material)
    const beamGeo = new THREE.PlaneGeometry(3.2, 11.5);
    beamGeo.rotateX(-Math.PI / 2);
    beamGeo.translate(0, 0, 5.9);
    const beamMat = new THREE.MeshBasicMaterial({
        map: headlightBeamTexture(),
        color: 0xffe6b0,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4
    });
    const beams = new THREE.InstancedMesh(beamGeo, beamMat, cars.length + FREE);
    beams.frustumCulled = beams.visible = false;
    root.add(beams);

    // Luz de freio: duas lentes na traseira de quem reduz ou está parado
    const lens = new THREE.PlaneGeometry(1, 1);
    const brakes = new THREE.InstancedMesh(lens, new THREE.MeshBasicMaterial({
        color: new THREE.Color(5, 0.28, 0.16), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, map: glowTexture()
    }), (cars.length + FREE) * 2);
    brakes.frustumCulled = false;
    brakes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    root.add(brakes);

    // Giroflex das viaturas: duas lentes que se alternam e o clarão no asfalto
    const siren = new THREE.InstancedMesh(new THREE.BoxGeometry(0.46, 0.13, 0.2), new THREE.MeshBasicMaterial(), FREE * 2);
    const wash = new THREE.InstancedMesh(new THREE.PlaneGeometry(13, 13).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
        map: glowTexture(), transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4
    }), FREE);
    for (const m of [siren, wash]) {
        m.setColorAt(0, new THREE.Color());
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        m.frustumCulled = m.visible = false;
        m.count = 0;
        root.add(m);
    }

    let night = 0;

    const S0_GAP = 2.0;
    const T_HEAD = 1.3;
    const B_COMF = 2.5;
    const B_MAX = 8;
    let onHonk = null;

    const people = [];
    /** Distância até a pessoa se ela está, ou vai entrar, na faixa do carro. */
    function personGap(c, p) {
        const lane = c.lane;
        const d = (p.x - c.x) * lane.dir;
        if (d < c.len * 0.5 - 0.3 || d > 70) return Infinity;
        // a faixa é rígida (não estica): a distância lateral vale igual no corte canônico
        const side = (p.cz ?? p.z) - lane.z - c.lat;
        const wide = laneW / 2 + 0.55;
        if (Math.abs(side) > wide) {
            const then = side + (p.vz || 0) * Math.min(1.8, d / Math.max(2, c.v));
            if (side * then > 0 && Math.abs(then) > wide) return Infinity;
        }
        return d - c.len * 0.5 - 0.9;
    }

    /** Vão até um carro solto que ocupa, ou vai ocupar em 0,8 s, a faixa do carro. */
    function looseGap(c, f) {
        const d = (f.x - c.x) * c.dir;
        if (d < 0 || d > 75) return Infinity;
        const side = f.cz - c.lane.z - c.lat;
        const wide = c.wid / 2 + f.hz + 0.25;
        if (Math.abs(side) > wide) {
            const then = side + f.v.vz * 0.8;
            if (side * then > 0 && Math.abs(then) > wide) return Infinity;
        }
        return d - c.len / 2 - f.hx - 0.6;
    }
    /** Passa para a outra faixa do mesmo sentido se houver espaço; o desvio lateral some aos poucos. */
    function overtake(c) {
        const lane = lanes.find((l) => l.dir === c.dir && l !== c.lane);
        for (const o of lane.cars) {
            const d = (o.x - c.x) * c.dir;
            if (d > -c.len / 2 - o.len / 2 - 7 && d < c.len / 2 + o.len / 2 + 6) return;
        }
        const was = c.lane;
        const lat = c.lat;
        c.lane = lane;
        c.lat = 0;
        const shut = free.some((f) => f.on && looseGap(c, f) < 11);
        c.lane = was;
        c.lat = lat;
        if (shut) return;
        was.cars.splice(was.cars.indexOf(c), 1);
        link(was);
        c.lane = lane;
        c.lat = lat + was.z - lane.z;
        c.stuck = 0;
        lane.cars.push(c);
        link(lane);
    }
    /** Quem saiu do anel volta pela ponta por onde se entra na janela, quando ela está livre. */
    function comeBack(c, fx) {
        const x = fx - c.dir * (R - 3);
        for (const o of c.lane.cars) if (Math.abs(o.x - x) < 16) return;
        c.away = 0;
        c.x = x;
        c.v = c.v0 * 0.8;
        c.temper = temperOf(Math.random());
        c.tint.set(c.kind === 3 ? 0xf5f5f3 : PAINT[Math.floor(Math.random() * PAINT.length)]);
        c.lane.cars.push(c);
        link(c.lane);
    }

    let junctions = [];
    let now = 0;
    const PED_WAIT = 1.2;
    const closed = (j) => (j.signal ? carLight(j, now) > 0 : now - j.asked < PED_WAIT && now >= j.asked);
    /** Metros até a linha de retenção que o carro deve (e ainda consegue) respeitar. */
    function lineGap(c) {
        let best = Infinity;
        c.held = null;
        for (let i = 0; i < junctions.length; i++) {
            const j = junctions[i];
            const gap = (j.x - c.x) * c.dir - c.len * 0.5 - 3.4;
            if (gap < -0.6 || gap > 80 || gap > best || !closed(j)) continue;
            if (gap < (c.v * c.v) / 11 - 0.3) continue;
            best = gap;
            c.held = j;
        }
        return best;
    }
    /** O pedestre pode começar a atravessar a pista `dir` da travessia `j` em `need` segundos? */
    function mayCross(j, dir, need) {
        if (j.signal) {
            if (walkTime(j, now) < need) return false;
        } else j.asked = now;
        for (let i = 0; i < cars.length; i++) {
            const c = cars[i];
            if (c.dir !== dir || c.off) continue;
            const front = (j.x - c.x) * dir - c.len * 0.5 - 1.9;
            if (front < -c.len - 3.8) continue;
            if (front <= 0) return false;
            if (c.held !== j && c.v > 0.6 && front / c.v < need + 1) return false;
        }
        return true;
    }

    let centre = NaN;
    function update(t, dt, ctx) {
        const player = ctx?.player;
        const fx = ctx?.focus ? ctx.focus.x : 0;
        now = t;
        if (fx !== centre) junctions = JUNCTIONS.filter((j) => Math.abs(j.x - fx) < R + 90);
        if (player) {
            // visitante no meio-fio de uma faixa sem semáforo: os carros dão a vez
            const cz = player.cz ?? player.z;
            for (const j of junctions) {
                if (!j.signal && Math.abs(player.x - j.x) < 2.4 && cz < ZONES.roadS[1] + 1.5 && cz > ZONES.roadN[0] - 1.5) j.asked = t;
            }
        }
        // a janela anda com o foco: quem ficou para fora entra pela outra ponta do anel
        if (fx !== centre) {
            centre = fx;
            for (let i = 0; i < cars.length; i++) {
                const c = cars[i];
                if (!c.away && (c.x > fx + R || c.x < fx - R)) c.x = fx - R + mod(c.x - (fx - R), span);
            }
        }
        if (Math.floor(fx / 50) !== parkedCell) park(fx);
        if (dt > 0) {
            for (let i = 0; i < cars.length; i++) {
                const c = cars[i];
                if (c.away > 0) {
                    c.away = Math.max(0.01, c.away - dt);
                    if (c.away <= 0.01) comeBack(c, fx);
                    continue;
                }
                const L = c.leader;
                let gap = Infinity;
                let vl = 0;
                if (L !== c) {
                    let d = (L.x - c.x) * c.lane.dir;
                    if (d < 0) d += span;
                    gap = d - (c.len + L.len) * 0.5;
                    vl = L.v;
                }
                const line = lineGap(c);
                if (line < gap) { gap = line + S0_GAP * 0.6; vl = 0; }
                for (let k = 0; k < people.length; k++) {
                    const pg = personGap(c, people[k]);
                    if (pg < gap) { gap = pg; vl = 0; }
                }
                let jam = false;
                for (let k = 0; k < free.length; k++) {
                    const f = free[k];
                    if (!f.on) continue;
                    const fg = looseGap(c, f) - 2.4;
                    if (fg < gap) {
                        gap = fg;
                        vl = Math.max(0, f.v.vx * c.dir);
                        jam = f;
                    }
                }
                // apressado e briguento ultrapassam quem anda devagar; ônibus não
                const slow = L !== c && c.kind !== 3 && gap < 16 && L.v > 2 && L.v < c.v0 * 0.86;
                c.bored = slow ? c.bored + dt : 0;
                if (c.bored > 1.6 && TEMPERS[c.temper].side && !c.lat) {
                    c.bored = -TEMPERS[c.temper].side;
                    overtake(c);
                }
                c.stuck = jam && c.v < 1.5 ? c.stuck + dt : 0;
                const mood = TEMPERS[c.temper];
                if (jam && c.stuck > mood.wait) {
                    if (c.honkT <= 0) {
                        c.honkT = mood.wait * 1.5 + 2 + (i % 5) * 0.6;
                        onHonk?.(c.x, c.z);
                    }
                    overtake(c);
                }
                const pg = player && !player.car ? personGap(c, player) : Infinity;
                let byPlayer = false;
                if (pg < gap) { gap = pg; vl = Math.max(0, (player.vx || 0) * c.dir); byPlayer = true; }
                let acc;
                if (gap <= 0.05) {
                    acc = -B_MAX * 4;
                } else {
                    const ss = S0_GAP + Math.max(0, c.v * T_HEAD * mood.head + (c.v * (c.v - vl)) / (2 * Math.sqrt(c.amax * B_COMF)));
                    acc = c.amax * (1 - (c.v / (c.v0 * mood.v)) ** 4 - (ss / gap) ** 2);
                }
                // sirene atrás: as duas filas abrem um corredor no meio e aliviam o pé
                const siren = free.some((f) => f.on && f.siren && (c.x - f.x) * c.dir > -5 && (c.x - f.x) * c.dir < 60 && Math.abs(f.z - c.z) < 6.5);
                c.give = damp(c.give || 0, siren ? Math.sign(c.lane.z - (c.dir > 0 ? LANE_S : LANE_N)) * 1.05 : 0, 2.2, dt);
                if (siren) acc = Math.min(acc, c.v > 6 ? -1.6 : acc);
                acc = Math.max(-B_MAX, acc);
                c.v = Math.max(0, c.v + acc * dt);
                c.brake = damp(c.brake, acc < -0.7 || c.v < 0.4 ? 1 : 0, 12, dt);
                const step = Math.min(c.v * dt, Math.max(0, gap));
                if (step < c.v * dt) c.v = step / dt;
                c.x += c.lane.dir * step;
                if (c.lat) c.lat -= Math.sign(c.lat) * Math.min(Math.abs(c.lat), step * 0.3);
                if (c.x > fx + R) c.x -= span;
                if (c.x < fx - R) c.x += span;
                c.honkT = Math.max(0, c.honkT - dt);
                if (byPlayer && acc < -3.5 && c.v > 2 && c.honkT <= 0) {
                    c.honkT = 6;
                    onHonk?.(c.x, c.z);
                }
            }
        }
        for (let i = 0; i < cars.length; i++) {
            const c = cars[i];
            const r = c.rect;
            if (c.away) continue;
            c.z = warpZ(c.x, c.lane.z + c.lat + (c.give || 0));
            c.yaw = Math.atan2(c.dir, c.dir * warpSlope(c.x, c.lane.z) - (c.lat && c.v > 0.5 ? Math.sign(c.lat) * 0.2 : 0));
            // fora da avenida (pontas do mapa) o carro não existe: nem colide nem aparece
            c.off = c.x < WORLD_WEST + 12 || c.x > WORLD_EAST - 12;
            r.x0 = c.off ? 1e9 : c.x - c.len * 0.5;
            r.x1 = c.off ? 1e9 : c.x + c.len * 0.5;
            r.z0 = c.z - c.wid * 0.5;
            r.z1 = c.z + c.wid * 0.5;
        }
        for (const f of free) {
            if (!f.on || (f.role !== 'wreck' && f.role !== 'idle')) continue;
            if (Math.abs(f.x - fx) > R || (f.role === 'wreck' && f.age > 25 && Math.hypot(f.x - eye.x, f.z - eye.z) > 95)) release(f);
        }
        if (ctx?.camera) {
            eye.copy(ctx.camera.position);
            draw(ctx.camera);
        }
    }

    const matrix = new THREE.Matrix4();
    const frustum = new THREE.Frustum();
    const ball = new THREE.Sphere();
    const counts = [0, 0, 0, 0];
    function put(v, lit) {
        const k = kinds[v.kind];
        const mesh = meshes[v.kind];
        const i = counts[v.kind]++;
        const at = mesh.geometry.attributes;
        const b = v.v instanceof Vehicle ? v.v : null;
        const y = b ? b.y ?? ROAD_Y : ROAD_Y;
        if (b) q.setFromEuler(tiltE.set(-b.pitch - b.nose, v.yaw, b.roll + b.bank, 'YXZ'));
        else q.setFromAxisAngle(up, v.yaw);
        mesh.setMatrixAt(i, mtx.compose(pos.set(v.x, y, v.z), q, one));
        mesh.setColorAt(i, v.tint);
        at.aCrew.array[i] = v.crew || 0;
        at.aSkin.array[i] = v.skin || 0;
        const d = at.aDrive.array;
        d[i * 4] = b ? b.dist % 5000 : v.x * v.dir;
        d[i * 4 + 1] = b ? b.steer : 0;
        d[i * 4 + 2] = b ? b.dentF : 0;
        d[i * 4 + 3] = b ? b.dentR : 0;
        if (b) q.setFromEuler(tiltE.set(-b.pitch, v.yaw, b.roll, 'YXZ'));
        contactShadows.setMatrixAt(contactShadows.count++, mtx.compose(pos.set(v.x, y + 0.018, v.z), q, scale.set(k.W * 1.16, 1, k.L * 1.1)));
        if (lit) {
            const f = k.L / 2 - 0.14;
            beams.setMatrixAt(beams.count++, mtx.compose(pos.set(v.x + Math.sin(v.yaw) * f, y + 0.024, v.z + Math.cos(v.yaw) * f), q, one));
        }
    }
    function consider(v, camera, pass, moving) {
        const far = Math.hypot(v.x - camera.position.x, v.z - camera.position.z) - kinds[v.kind].L / 2;
        const casts = far < CAST;
        if (casts !== (pass === 0)) return;
        ball.set(pos.set(v.x, ROAD_Y + 1, v.z), kinds[v.kind].L * 0.56);
        const seen = frustum.intersectsSphere(ball);
        if (!seen && !casts) return;
        put(v, seen && moving && night > 0.05);
    }
    const tiltE = new THREE.Euler();
    function brakeLamps(c, y, power) {
        const k = kinds[c.kind];
        const bus = c.kind === 3;
        q.setFromAxisAngle(up, c.yaw + Math.PI);
        for (const side of [-1, 1]) {
            const lx = side * (k.W / 2 - (bus ? 0.28 : 0.24));
            const back = k.L / 2 + 0.02;
            pos.set(c.x - Math.sin(c.yaw) * back + Math.cos(c.yaw) * lx, y + (bus ? 1.05 : 0.86), c.z - Math.cos(c.yaw) * back - Math.sin(c.yaw) * lx);
            brakes.setMatrixAt(brakes.count++, mtx.compose(pos, q, scale.set(0.42 * power, 0.26, 1)));
        }
    }
    const flash = new THREE.Color();
    /** Freio e giroflex de um solto. */
    function lamps(f) {
        const { v } = f;
        const y = v.y ?? ROAD_Y;
        if (v.brake > 0.05 && !v.off) brakeLamps(f, y, Math.min(1, v.brake * 1.4));
        if (!f.skin) return;
        q.setFromEuler(tiltE.set(-v.pitch - v.nose, v.yaw, v.roll + v.bank, 'YXZ'));
        const beat = f.siren ? Math.floor(now * 7) % 4 : -1;
        for (const side of [1, -1]) {
            const on = beat >= 0 && (beat < 2) === (side > 0) && Math.floor(now * 28) % 2 === 0;
            pos.set(side * 0.27, v.spec.H + 0.07, -0.25).applyQuaternion(q).add(up3.set(v.x, y, v.z));
            siren.setMatrixAt(siren.count, mtx.compose(pos, q, one));
            siren.setColorAt(siren.count++, flash.setRGB(...(side > 0 ? (on ? [9, 0.25, 0.2] : [0.32, 0.02, 0.02]) : (on ? [0.25, 0.7, 11] : [0.02, 0.05, 0.34]))));
        }
        if (beat < 0) return;
        wash.setMatrixAt(wash.count, mtx.compose(pos.set(v.x, y + 0.03, v.z), q.identity(), one));
        wash.setColorAt(wash.count++, flash.setRGB(...(beat < 2 ? [1, 0.06, 0.04] : [0.05, 0.16, 1.3])).multiplyScalar(0.16 + night * 0.84));
    }
    const up3 = new THREE.Vector3();
    function draw(camera) {
        matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        frustum.setFromProjectionMatrix(matrix);
        counts.fill(0);
        contactShadows.count = beams.count = brakes.count = siren.count = wash.count = 0;
        // dois passes: primeiro quem projeta sombra (prefixo do lote), depois o resto visível
        for (let pass = 0; pass < 2; pass++) {
            for (let i = 0; i < parkedCount; i++) if (!parked[i].gone) consider(parked[i], camera, pass, false);
            for (let i = 0; i < free.length; i++) {
                const f = free[i];
                if (!f.on) continue;
                consider(f, camera, pass, !f.v.off && f.lights);
                if (!pass) lamps(f);
            }
            for (let i = 0; i < cars.length; i++) {
                const c = cars[i];
                if (c.off) continue;
                consider(c, camera, pass, true);
                if (pass || c.brake < 0.05) continue;
                brakeLamps(c, ROAD_Y, c.brake);
            }
            if (pass === 0) meshes.forEach((m, i) => { m.userData.casters = counts[i]; });
        }
        meshes.forEach((m, i) => {
            m.count = counts[i];
            m.visible = m.count > 0;
            m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = m.geometry.attributes.aCrew.needsUpdate = m.geometry.attributes.aDrive.needsUpdate = m.geometry.attributes.aSkin.needsUpdate = true;
        });
        contactShadows.visible = contactShadows.count > 0;
        brakes.visible = brakes.count > 0;
        for (const m of [siren, wash]) {
            m.visible = m.count > 0;
            if (m.visible) m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
        }
        contactShadows.instanceMatrix.needsUpdate = brakes.instanceMatrix.needsUpdate = beams.instanceMatrix.needsUpdate = true;
    }

    return {
        root,
        update,
        footprints,
        cars,
        people,
        free,
        spawn,
        release,
        detach,
        simulate,
        nearest, ray,
        mayCross,
        radius: R,
        get parked() { return parkedCount; },
        set onHonk(cb) { onHonk = cb; },
        /** (solto, outro solto ou null, m/s, [x, z, nx, nz]) a cada batida acima de 1,2 m/s. */
        set onCrash(cb) { onCrash = cb; },
        setNight(k) {
            night = k;
            beams.visible = k > 0.05;
            beamMat.opacity = k * 0.42;
            shadowMat.opacity = 0.72 - k * 0.24;
        }
    };
}

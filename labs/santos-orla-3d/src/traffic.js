/**
 * Trânsito da avenida da praia: carros esculpidos (hatch, sedã, SUV) e ônibus municipais.
 *
 * Carrocerias em cars.js: um material, um desenho por tipo (3 carros + ônibus). A cada
 * quadro só entram no lote os veículos no campo de visão ou perto o bastante para projetar
 * sombra. Há sombra de contato sob cada carro e fachos no asfalto à noite ou na chuva.
 *
 * Dinâmica: Intelligent Driver Model (Treiber, 2000). O obstáculo de cada carro é o mais
 * próximo entre: o da frente; a linha de retenção de semáforo fechado ou de faixa com
 * pedestre (signals.js); o visitante e quem atravessa. O motorista antecipa: conta também quem
 * vai entrar na faixa dele em até 1,8 s, pela velocidade lateral. Cada motorista tem
 * seu tempo de reação e distância de segurança. Ao ultrapassar ou ceder à buzina,
 * reserva as duas faixas até a troca terminar, sinalizando a manobra com a seta.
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
 * Coordenadas: a conta é feita no corte canônico (as faixas de ZONES); o desenho, o som e a
 * colisão usam z real = warpZ(x, z da faixa) e o rumo acompanha a pista onde ela desvia:
 *   guinada = atan2(sentido, sentido · warpSlope(x, z da faixa)).
 */
import { canReach } from './space.js';
import { TRAVESSAS, streetAt, project } from './travessas.js';
import { sideStreets } from './ruas.js';
import * as THREE from 'three';
import { damp, seeded } from '../../shared/gfx/core.js';
import { ZONES, CANALS, LAND_Y, WORLD_WEST, WORLD_EAST, WALK_WEST, WALK_EAST, WALK, PLACES, warpZ, warpSlope, unwarpZ } from './config.js';
import { BUS_STOPS as STOPS, signTexture } from './props.js';
import { CROSSINGS, MOUTHS } from './terrain.js';
import { CAR_KINDS, carBody, carMaterial, vehicleSky } from './cars.js';
import {
    atCurb, collide, driver, driveCar, mergeSafe, returnLane, validVehicle, placeInStreet, streetObstacle, trafficConditions
} from './direcao.js';
import { createDispatch, FLEET, laneClear } from './viaturas.js';
import { lightBars } from './giroflex.js';
import { shadowSubset } from './flora.js';
import { JUNCTIONS, carLight, walkTime } from './signals.js';

const ROAD_Y = LAND_Y - 0.14;
const CAST = 38; // m: além disso a sombra do sol fica só na sombra de contato

/** Um único letreiro para todas as corridas. As letras ficam nas faces da
 * frente e de trás. As outras faces usam a margem lisa da mesma textura. */
function taxiSign() {
    const map = signTexture(['TÁXI'], { w: 256, h: 96, bg: '#fff0ae', fg: '#171b21', font: '900 82px Arial' });
    const box = new THREE.BoxGeometry(0.64, 0.22, 0.18);
    const { uv, normal, position } = box.attributes;
    for (let i = 0; i < uv.count; i++) {
        if (normal.getZ(i) === 0) uv.setXY(i, 0.04, 0.5);
        if (position.getY(i) > 0) position.setX(i, position.getX(i) * 0.88);
    }
    const sign = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ map }));
    sign.visible = false;
    return sign;
}

function carShadowTexture() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 256;
    const g = c.getContext('2d');
    // Uma penumbra sob o chassi e quatro núcleos de contato junto aos pneus,
    // já combinados em textura para manter uma única instância por veículo.
    const gr = g.createRadialGradient(0, 0, 0.24, 0, 0, 1);
    gr.addColorStop(0, '#000');
    gr.addColorStop(0.56, '#000d');
    gr.addColorStop(1, '#0000');
    function patch(x, z, w, h, opacity) {
        g.setTransform(w, 0, 0, h, x, z);
        g.fillStyle = gr;
        g.globalAlpha = opacity;
        g.fillRect(-1, -1, 2, 2);
    }
    patch(64, 128, 68, 135, 0.94);
    for (const x of [23, 105]) for (const z of [63, 193]) patch(x, z, 20, 25, 1);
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

export function createTraffic(quality) {
    const root = new THREE.Group();
    root.name = 'traffic';
    const rnd = seeded(0xca55);

    const kinds = CAR_KINDS.map(carBody);
    const taxi = taxiSign();
    root.add(taxi);

    const R = quality.id === 'low' ? 300 : quality.id === 'medium' ? 400 : 480;
    const span = 2 * R;
    const laneW = (ZONES.roadN[1] - ZONES.roadN[0]) / 3;
    const lanes = [];
    for (let l = 0; l < 2; l++) {
        lanes.push({ z: ZONES.roadS[0] + laneW * (l + 0.5), dir: 1, v0: l ? 11.6 : 13.4 });
        lanes.push({ z: ZONES.roadN[1] - laneW * (l + 0.5), dir: -1, v0: l ? 11.6 : 13.4 });
    }
    const cars = [];
    // Vagas da avenida usam 2000 + endereço e as transversais começam em
    // 4000. A frota em circulação leva o código junto ao trocar de dono.
    let nextPlate = 10000;
    const dispatch = createDispatch(cars, lanes, R, () => ({
        tint: new THREE.Color(0x102641), kind: 2, len: kinds[2].L, wid: kinds[2].W, plateId: nextPlate++,
        pace: 1, reaction: 0.32,
        rect: { x0: 1e9, x1: 1e9, z0: 1e9, z1: 1e9 }
    }));
    const perLane = Math.max(2, Math.round(span / ((OLD_LENGTH * lanes.length) / quality.cars)));
    lanes.forEach((lane, li) => {
        lane.other = lanes[li ^ 2];
        const gap = span / perLane;
        for (let i = 0; i < perLane; i++) {
            // um ônibus municipal a cada sete veículos das faixas da direita
            const isBus = li >= 2 && i % 7 === Math.min(3, perLane - 1);
            const kind = isBus ? 3 : Math.floor(rnd() * 3);
            const calm = isBus ? 1 : hash(i, li + 15);
            const car = {
                lane, cz: lane.z, x: -R + gap * i + rnd() * gap * 0.55, z: 0, yaw: 0, kind, dir: lane.dir, movingTarget: true,
                tint: new THREE.Color(isBus ? 0xf5f5f3 : rnd.pick(PAINT)),
                plateId: nextPlate++,
                pace: isBus ? 0.91 : 1.11 - calm * 0.22,
                amax: isBus ? 0.9 : 2.25 - calm * 0.9,
                headway: 1.03 + calm * 0.64, reaction: 0.22 + calm * 0.48,
                v: 0, brake: 0, crew: 0.08 + rnd() * 0.92, held: null, len: kinds[kind].L, wid: kinds[kind].W,
                honkT: 0, replyT: 0, giveWay: 0, from: null, retry: 0, wait: 0, sideSpeed: 0,
                frontDent: 0, rearDent: 0, damage: 0, impact: 0,
                rect: { x0: 1e9, x1: 1e9, z0: 1e9, z1: 1e9 }
            };
            car.v = lane.v0 * car.pace * 0.9;
            cars.push(car);
        }
    });

    // ---------- estacionados: vagas com endereço fixo, refeitas quando o foco anda 50 m ----------
    const occupancy = quality.parked / ((2 * OLD_LENGTH) / SLOT);
    // A chapa usa a posição na lista completa. Mudar a qualidade não pode
    // trocar a vaga que ficou vazia ao salvar um carro da transversal.
    const taken = new Set();
    const streets = [];
    sideStreets().cars.forEach((c, i) => {
        if (quality.id === 'low' && i % 3) return;
        const p = { ...c, plateId: 4000 + i, street: null };
        const street = streetAt(c.x, c.z);
        if (street) {
            const { d, offset } = project(c, street);
            if (d >= 3 && d <= street.length - 4 && Math.abs(offset) <= street.width / 2) {
                Object.assign(p, { street, depth: d, offset, outbound: Math.cos(c.yaw) > 0 });
            }
        }
        streets.push(p);
    });
    // o trecho com mais vagas de rua lateral dá a folga da lista
    let crowd = 0;
    for (let a = 0, b = 0; b < streets.length; b++) {
        while (streets[b].x - streets[a].x > span) a++;
        crowd = Math.max(crowd, b - a + 1);
    }
    // Reservas locais. Reusar a mesma frota de instâncias, inclusive ao
    // estacionar em uma transversal e voltar à rua alguns setores depois.
    const stops = new Map();
    const noCars = [];
    const limit = 12;
    const parked = Array.from({ length: Math.ceil((2 * span / SLOT) * Math.min(1, occupancy * 1.5)) + 8 + crowd + limit }, () => ({
        x: 0, z: 0, yaw: 0, kind: 0, dir: 1, tint: new THREE.Color(), rect: { x0: 1e9, x1: 1e9, z0: 1e9, z1: 1e9 }
    }));
    let parkedCount = 0;
    let parkedCell = NaN;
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
    // As vagas têm endereço estável, mas o lote é reciclado a cada 50 m. Guardar
    // só as mudanças por endereço evita duplicar o carro ao voltar ao quarteirão.
    const moves = new Map();
    const slotX = (k, side) => k * SLOT + (hash(k, side + 2) - 0.5) * 0.9;
    const occupied = (k, side) => moves.has(2 * k + side) ? !!moves.get(2 * k + side) : hash(k, side) < occupancy;
    function closestSlot(x, dir, vacant, plate = null) {
        const side = dir > 0 ? 1 : 0;
        const start = Math.round(x / SLOT);
        for (let d = 0; d < 16; d++) for (const k of [start + d, start - d]) {
            const at = slotX(k, side);
            if (at < WALK_WEST || at > WALK_EAST || !freeSlot(at, side === 0)) continue;
            const key = 2 * k + side;
            if (!vacant || !occupied(k, side) || (moves.get(key)?.plateId ?? 2000 + key) === plate) return key;
        }
        return null;
    }
    // Sempre há um carro acessível junto à Praça das Bandeiras, mesmo no nível baixo.
    const first = closestSlot(PLACES.bandeiras.x + 4, 1, false);
    if (first !== null) moves.set(first, { kind: 1, tint: 0xe39b28, plateId: 0 });

    let avenueCount = 0;
    let parkedFocus = 0;
    function park(fx) {
        parkedFocus = fx;
        parkedCell = Math.floor(fx / 50);
        parkedCount = 0;
        const k0 = Math.ceil((fx - R) / SLOT);
        const k1 = Math.floor((fx + R) / SLOT);
        for (let k = k0; k <= k1 && parkedCount < parked.length; k++) {
            for (let side = 0; side < 2 && parkedCount < parked.length; side++) {
                if (!occupied(k, side)) continue;
                const north = side === 0;
                const x = slotX(k, side);
                if (!freeSlot(x, north)) continue;
                const p = parked[parkedCount++];
                p.street = null;
                p.ground = p.y = ROAD_Y;
                p.slot = 2 * k + side;
                const moved = moves.get(p.slot);
                p.private = !moved && hash(k, side + 8) < 1 / 3;
                p.police = !!moved?.police;
                p.plateId = moved?.plateId ?? 2000 + p.slot;
                p.kind = moved?.kind ?? Math.floor(hash(k, side + 4) * 3);
                p.frontDent = moved?.frontDent ?? 0;
                p.rearDent = moved?.rearDent ?? 0;
                p.damage = Math.min(1, p.frontDent + p.rearDent);
                p.dir = north ? -1 : 1;
                const zc = p.cz = atCurb(p.dir);
                p.x = x;
                p.z = warpZ(x, zc);
                p.yaw = Math.atan2(p.dir, p.dir * warpSlope(x, zc));
                p.tint.set(moved?.tint ?? PAINT[Math.floor(hash(k, side + 6) * PAINT.length)]);
                const body = kinds[p.kind];
                p.len = body.L;
                p.wid = body.W;
                p.rect.x0 = x - body.L / 2;
                p.rect.x1 = x + body.L / 2;
                p.rect.z0 = p.z - body.W / 2;
                p.rect.z1 = p.z + body.W / 2;
            }
        }
        for (const s of stops.values()) {
            if (Math.abs(s.x - fx) > R) continue;
            const p = parked[parkedCount++];
            Object.assign(p, s);
            p.tint = s.tint.clone();
            const hx = Math.abs(Math.sin(p.yaw)) * p.len / 2 + Math.abs(Math.cos(p.yaw)) * p.wid / 2;
            const hz = Math.abs(Math.cos(p.yaw)) * p.len / 2 + Math.abs(Math.sin(p.yaw)) * p.wid / 2;
            Object.assign(p.rect, { x0: p.x - hx, x1: p.x + hx, z0: p.z - hz, z1: p.z + hz });
        }
        avenueCount = parkedCount;
        for (let i = 0; i < streets.length; i++) {
            const c = streets[i];
            if (Math.abs(c.x - fx) > R || parkedCount >= parked.length || taken.has(c.plateId)) continue;
            const p = parked[parkedCount++];
            p.street = c.street;
            p.depth = c.depth;
            p.outbound = c.outbound;
            p.offset = c.offset;
            p.ground = p.y = LAND_Y - 0.012;
            p.cz = unwarpZ(c.x, c.z);
            p.private = c.r < 1 / 3;
            p.police = false;
            p.slot = null;
            p.plateId = c.plateId;
            p.frontDent = p.rearDent = p.damage = 0;
            p.kind = Math.floor(c.r * 2.999);
            p.dir = -1;
            p.x = c.x;
            p.z = c.z;
            p.yaw = c.yaw;
            p.tint.set(PAINT[Math.floor(((c.r * 7.3) % 1) * PAINT.length)]);
            const body = kinds[p.kind];
            p.len = body.L;
            p.wid = body.W;
            // Algumas fachadas reais avançam sobre o espaço calculado
            // para a vaga. Descartar essas vagas ao montar a quadra.
            if (p.street && player?.space && streetObstacle(p, p, noCars, player.space)) {
                parkedCount--;
                continue;
            }
            const hx = Math.abs(Math.sin(c.yaw)) * body.L / 2 + Math.abs(Math.cos(c.yaw)) * body.W / 2;
            const hz = Math.abs(Math.cos(c.yaw)) * body.L / 2 + Math.abs(Math.sin(c.yaw)) * body.W / 2;
            p.rect.x0 = c.x - hx;
            p.rect.x1 = c.x + hx;
            p.rect.z0 = c.z - hz;
            p.rect.z1 = c.z + hz;
        }
        for (let i = parkedCount; i < parked.length; i++) parked[i].rect.x0 = parked[i].rect.x1 = parked[i].rect.z0 = parked[i].rect.z1 = 1e9;
    }

    // ---------- carro do visitante ----------
    let vehicle = null;
    let player = null;
    const reserve = [];
    function canTake(c) {
        return !c.off && !c.deployed && c.v <= 1.2 && c.x >= WALK_WEST && c.x <= WALK_EAST;
    }
    // Um motorista que perdeu o carro sai da simulação. Repor a densidade
    // junto à borda distante, numa brecha, sem duplicar a carroceria no local.
    function refill(fx, dt) {
        for (let i = reserve.length - 1; i >= 0; i--) {
            const c = reserve[i];
            c.replaceIn -= dt;
            if (c.replaceIn > 0) continue;
            const x = fx - (R - 35) * c.dir;
            if (!laneClear(x, c.lane, cars, span)) continue;
            reserve.splice(i, 1);
            c.x = x;
            c.cz = c.lane.z;
            c.v = 9;
            c.tint.set(c.kind === 3 ? 0xf5f5f3 : rnd.pick(PAINT));
            c.plateId = nextPlate++;
            c.from = c.held = null;
            c.frontDent = c.rearDent = c.damage = c.fright = c.wait = c.brake = c.giveWay = c.replyT = 0;
            c.sideSpeed = c.retry = c.honkT = 0;
            c.pass = c.returnRight = false;
            cars.push(c);
        }
    }
    function nearbyCar(x, z, range = 3.5) {
        let best = null;
        for (let i = 0; i < parkedCount; i++) {
            const p = parked[i];
            if ((i >= avenueCount && !p.street) || p.x < WALK_WEST || p.x > WALK_EAST) continue;
            const d = Math.hypot(p.x - x, p.z - z);
            if (d < range && canReach(player?.space, x, z, p.x, p.z)) { range = d; best = p; }
        }
        for (const c of cars) {
            if (!canTake(c)) continue;
            if (c.door?.until > now && Math.hypot(x - c.door.x, z - c.door.z) < 1.15 &&
                canReach(player?.space, x, z, c.door.x, c.z)) return c;
            // No ônibus, a entrada fica a quase cinco metros do centro.
            const at = c.kind === 3 ? Math.max(c.x - 4.9, Math.min(c.x + 4.9, x)) : c.x;
            const d = Math.hypot(at - x, c.z - z);
            if (d < range && canReach(player?.space, x, z, at, c.z)) { range = d; best = c; }
        }
        return best;
    }
    function enterCar(p) {
        if (!p || vehicle || p.x < WALK_WEST || p.x > WALK_EAST) return null;
        const index = parked.indexOf(p);
        if (p.movingTarget ? !cars.includes(p) || !canTake(p) : index < 0 || index >= (p.street ? parkedCount : avenueCount)) return null;
        const { slot, kind, frontDent, rearDent, damage, police } = p;
        vehicle = Object.assign(driver(p.x, p.dir, p.len, p.wid), { slot, kind, tint: p.tint.clone(), frontDent, rearDent, damage, police });
        vehicle.plateId = p.plateId;
        if (p.street) {
            const others = parked.slice(0, parkedCount).filter(o => o !== p);
            if (!placeInStreet(vehicle, p.street, p.depth, p.outbound, p.offset, others, player?.space)) {
                vehicle = null;
                return null;
            }
            if (index >= avenueCount) taken.add(p.plateId);
            stops.delete(p.plateId);
            park(parkedFocus);
        } else if (p.movingTarget) {
            Object.assign(vehicle, { cz: p.cz, z: p.z, yaw: p.yaw, v: p.v, pullingOut: false });
            if (p.police) {
                dispatch.take(p);
                p.plateId = nextPlate++;
            }
            else {
                cars.splice(cars.indexOf(p), 1);
                p.rect.x0 = p.rect.x1 = p.rect.z0 = p.rect.z1 = 1e9;
                if (p.kind === 3) vehicle.busDriver = p;
                else {
                    p.replaceIn = 5;
                    reserve.push(p);
                }
            }
            onHonk?.(p.x, p.z);
        } else {
            moves.set(p.slot, null);
            park(parkedFocus);
        }
        return vehicle;
    }
    function startCar(x, dir = 1) {
        if (vehicle) return null;
        let slot = closestSlot(x, dir, false);
        if (slot === null) return null;
        // O táxi de Dani é o mesmo na Praça e na Concha. Ao repetir a história,
        // retirá-lo da vaga em que o jogador o deixou evita criar outro clone.
        const story = slot === first || Math.abs(x - PLACES.concha.x) < 1;
        if (story) {
            stops.delete(0);
            for (const [key, car] of moves) if (car?.plateId === 0) moves.set(key, null);
            if (moves.get(slot)) slot = closestSlot(x, dir, true) ?? slot;
        }
        if (story || !moves.get(slot)) moves.set(slot, { kind: 1, tint: 0xe39b28, plateId: story ? 0 : nextPlate++ });
        park(x);
        return enterCar(parked.find((p) => p.slot === slot));
    }
    // Ao sair da cena, o carro volta à vaga de origem. Se o jogador desce, a
    // manobra de estacionamento usa uma vaga livre perto de onde ele parou.
    function saveCar(slot, { kind, tint, frontDent, rearDent, police, plateId }) {
        moves.set(slot, { kind, tint: tint.clone(), frontDent, rearDent, police, plateId });
    }

    // Não persistir referências ao motorista, à missão nem à geometria. Na volta
    // a velocidade é zero e o relevo e o rumo são os da pista naquele ponto.
    function saveVehicle() {
        if (!vehicle) return null;
        const { x, z, dir, kind, tint, frontDent, rearDent, plateId, police } = vehicle;
        const info = { x, z, dir, kind, tint: tint.getHex(), frontDent, rearDent, plateId, police: !!police };
        if (vehicle.street) Object.assign(info, { street: vehicle.street.id, depth: vehicle.depth, outbound: vehicle.outbound });
        return info;
    }

    // Ônibus não cabem junto à guia. Reserva também a distância para quem vem
    // atrás frear e verifica carros em troca de faixa, mesmo após um teleporte.
    function freeLane(x, z, dir, bus) {
        update(now, 0, { focus: { x }, player });
        const cz = unwarpZ(x, z);
        const road = lanes.filter(l => l.dir === dir).sort((a, b) => Math.abs(a.z - cz) - Math.abs(b.z - cz));
        const others = cars.filter(c => c !== bus);
        for (let i = 0; i < 75; i++) {
            const at = x + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 4;
            if (at < WALK_WEST || at > WALK_EAST || near(crossings, at, 10)) continue;
            for (const lane of road) if (laneClear(at, lane, others, span)) return { x: at, cz: lane.z };
        }
        return null;
    }

    function restoreVehicle(info) {
        if (vehicle || !validVehicle(info)) return null;
        const { x, z, dir, kind, tint, frontDent, rearDent, plateId, police } = info;
        const slot = kind === 3 ? null : closestSlot(x, dir, true, plateId);
        const buses = kind === 3 ? [...cars, ...reserve].filter(c => c.kind === 3) : [];
        const bus = buses.find(c => c.plateId === plateId) ?? buses[0];
        if (kind === 3 && !bus) return null;
        const lane = slot === null ? freeLane(x, z, dir, bus) : null;
        if (slot === null && !lane) return null;
        const at = lane ? lane.x : slotX(Math.floor(slot / 2), dir > 0 ? 1 : 0);

        // Não duplicar o original na vaga, no trânsito ou na frota de reserva,
        // mesmo se a densidade da cidade mudou entre salvar e continuar.
        stops.delete(plateId);
        if (plateId >= 4000 && plateId < 10000) taken.add(plateId);
        nextPlate = Math.max(nextPlate, plateId + 1);
        for (const c of [...cars, ...dispatch.pool]) if (c.plateId === plateId && c !== bus) c.plateId = nextPlate++;
        for (const [key, saved] of moves) if (saved?.plateId === plateId) moves.set(key, null);
        if (plateId > 0 && plateId < 4000 && !moves.has(plateId - 2000)) moves.set(plateId - 2000, null);
        if (slot !== null) moves.set(slot, null);
        park(at);
        const body = kinds[kind];
        vehicle = Object.assign(driver(at, dir, body.L, body.W), {
            slot, kind, tint: new THREE.Color(tint), frontDent, rearDent,
            damage: Math.min(1, frontDent + rearDent), plateId, police
        });
        if (lane) Object.assign(vehicle, {
            pullingOut: false, cz: lane.cz, z: warpZ(at, lane.cz), yaw: Math.atan2(dir, dir * warpSlope(at, lane.cz))
        });
        const street = info.street && TRAVESSAS.find(s => s.id === info.street);
        if (street && dir === -1 && kind !== 3 && Number.isFinite(info.depth) && streetAt(x, z) === street) {
            const obstacles = parked.slice(0, parkedCount);
            for (let back = 0; back <= 10; back += 2) {
                if (placeInStreet(vehicle, street, info.depth - back, !!info.outbound, 0, obstacles, player?.space)) break;
            }
        }
        if (bus) {
            const source = cars.includes(bus) ? cars : reserve;
            source.splice(source.indexOf(bus), 1);
            bus.rect.x0 = bus.rect.x1 = bus.rect.z0 = bus.rect.z1 = 1e9;
            bus.tint.set(tint);
            bus.plateId = plateId;
            vehicle.busDriver = bus;
        }
        return vehicle;
    }

    // O ônibus não cabe em uma vaga de automóvel. Devolve-se o volante ao
    // motorista, que se alinha na faixa livre mais próxima e retoma a linha.
    function busLane() {
        let best = null;
        const nearby = nearbyObstacles();
        for (const lane of lanes) {
            if (lane.dir !== vehicle.dir || best && Math.abs(best.z - vehicle.cz) < Math.abs(lane.z - vehicle.cz)) continue;
            if (nearby.some(o => !o.struck && Math.abs(o.x - vehicle.x) < (vehicle.len + (o.wid ? o.len : 1)) / 2 + 0.18 &&
                Math.abs(o.cz - lane.z) < (vehicle.wid + (o.wid || 0.8)) / 2 + 0.12)) continue;
            best = lane;
        }
        return best;
    }
    function resumeBus(lane) {
        const c = vehicle.busDriver;
        if (lane) {
            const { x, dir, yaw, damage, frontDent, rearDent } = vehicle;
            Object.assign(c, {
                x, dir, lane, yaw, cz: lane.z, z: warpZ(x, lane.z), off: false, v: 0, wait: 1.5, brake: 1,
                held: null, served: null, depart: null, damage, frontDent, rearDent
            });
            cars.push(c);
        } else {
            c.replaceIn = 1;
            reserve.push(c);
        }
        vehicle = null;
    }
    function leaveCar(slot = vehicle?.slot) {
        if (!vehicle) return;
        if (vehicle.busDriver) return resumeBus(busLane());
        slot ??= closestSlot(vehicle.x, vehicle.dir, true);
        if (slot != null) saveCar(slot, vehicle);
        park(parkedFocus);
        vehicle = null;
    }
    function exitStreet(c) {
        if (c.depth < 3) return null;
        const dx = Math.sin(c.yaw), dz = Math.cos(c.yaw);
        for (const side of [1.65, -1.65, 2.1, -2.1]) for (const step of [0, -0.9, 0.9]) {
            const x = c.x + dx * step + dz * side, z = c.z + dz * step - dx * side;
            const r = WALK.radius;
            if (!streetAt(x, z, r) || player?.space?.solid(x, z, r) || !canReach(player?.space, x, z, c.x, c.z)) continue;
            if (player?.people?.some(p => Math.hypot(p.x - x, p.z - z) < p.r + r) ||
                footprints.some(b => x > b.x0 - r && x < b.x1 + r && z > b.z0 - r && z < b.z1 + r)) continue;
            const { kind, tint, plateId, frontDent, rearDent, damage, len, wid, yaw, cz, street, depth, offset, outbound, police } = c;
            if (stops.size >= limit) stops.delete(stops.keys().next().value);
            stops.set(plateId, { x: c.x, z: c.z, y: c.y, ground: c.y, slot: null, dir: -1, kind, tint, plateId,
                frontDent, rearDent, damage, len, wid, yaw, cz, street, depth, offset, outbound, police, private: false });
            vehicle = null;
            park(c.x);
            return { x, z, yaw };
        }
        return null;
    }

    function exitCar() {
        if (!vehicle || vehicle.onPath || Math.abs(vehicle.v) > 1) return null;
        if (vehicle.street) return exitStreet(vehicle);
        const { dir } = vehicle;
        const bus = vehicle.busDriver;
        const slot = bus ? busLane() : closestSlot(vehicle.x, dir, true);
        if (slot === null) return null;
        const at = bus ? Math.max(WALK_WEST, Math.min(WALK_EAST, vehicle.x + dir * 4.9))
            : slotX(Math.floor(slot / 2), dir > 0 ? 1 : 0);
        const edge = dir > 0 ? ZONES.roadS[1] : ZONES.roadN[0];
        for (const side of [1.1, 1.9, 0.65]) for (const offset of [0, -1, 1]) {
            const x = at + offset;
            const z = warpZ(x, edge + dir * side);
            if (x < WALK_WEST || x > WALK_EAST || player?.space?.solid(x, z, WALK.radius)) continue;
            if (player?.people?.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + WALK.radius)) continue;
            const doorZ = warpZ(at, bus ? slot.z : atCurb(dir));
            if (!canReach(player?.space, x, z, at, doorZ)) continue;
            if (bus) {
                bus.door = { x, z, until: now + 1.5 };
                resumeBus(slot);
            }
            else leaveCar(slot);
            return { x, z, yaw: dir * Math.PI / 2 };
        }
        return null;
    }

    const obstacles = [];
    const actors = [];
    let actorCount = 0;
    let life, units;
    function setCrowd(crowd, reinforcements) {
        life = crowd;
        units = reinforcements;
    }
    // Reaproveita os alvos da cena em vez de manter uma segunda população.
    function addTarget(actor, type) {
        if (actor.fall) return;
        const { x, z } = actor.h.object.position;
        if (Math.abs(x - vehicle.x) > 55 || Math.abs(z - vehicle.z) > 32) return;
        const p = actors[actorCount] ??= {};
        actorCount++;
        p.x = x;
        p.z = z;
        p.cz = unwarpZ(x, z);
        p.vz = actor.vz || 0;
        p.struck = false;
        p.actor = actor;
        p.owner = type === 'officer' ? units : life;
        p.type = type;
        obstacles.push(p);
    }
    function nearbyObstacles() {
        obstacles.length = 0;
        const count = vehicle.street ? parkedCount : avenueCount;
        for (let i = 0; i < count; i++) if (Math.abs(parked[i].x - vehicle.x) < 12 && (!vehicle.street || Math.abs(parked[i].z - vehicle.z) < 16)) obstacles.push(parked[i]);
        for (const c of cars) if (!c.off && Math.abs(c.x - vehicle.x) < 40) obstacles.push(c);
        actorCount = 0;
        if (life?.forEachTarget) life.forEachTarget(addTarget);
        else for (const p of people) if (!p.fall && Math.abs(p.x - vehicle.x) < 55) obstacles.push(p);
        if (units?.hit) for (const o of units.officers) if (o.ready) addTarget(o, 'officer');
        return obstacles;
    }

    /** Um disparo pode atingir qualquer veículo visível. Quem está dirigindo
     * dá um toque no freio e buzina. O dano visual fica no carro atingido. */
    function hit(c, dx, dz, point) {
        const sin = Math.sin(c.yaw);
        const cos = Math.cos(c.yaw);
        const along = point ? (point.x - c.x) * sin + (point.z - c.z) * cos : -dx * sin - dz * cos;
        const side = along > 0 ? 'frontDent' : 'rearDent';
        c[side] = Math.min(1, c[side] + 0.14);
        c.damage = Math.min(1, c.frontDent + c.rearDent);
        if (c.slot != null) saveCar(c.slot, c);
        if (c.lane && !c.responding) {
            c.fright = c.reaction + 0.48;
            if (!c.honkT) onHonk?.(c.x, c.z);
            c.honkT = 4;
        }
    }

    function drive(dt, input) {
        if (!vehicle) return null;
        driveCar(vehicle, dt, input, nearbyObstacles(), player?.space);
        if (vehicle.impact > 1.5) {
            for (const o of obstacles) if (o.slot != null && o.damage) saveCar(o.slot, o);
        }
        return vehicle;
    }

    const capacity = parked.length + cars.length + FLEET + 1;
    const pose = new THREE.Vector4();
    const weather = trafficConditions();
    const lamps = { value: 0 };
    const material = carMaterial(pose, lamps);
    const meshes = kinds.map((k, ki) => {
        const n = ki === 3 ? cars.length : capacity;
        const m = new THREE.InstancedMesh(k.geometry, material, n);
        m.name = CAR_KINDS[ki];
        m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        m.instanceColor.setUsage(THREE.DynamicDrawUsage);
        m.geometry.setAttribute('aCrew', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage));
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
    const footprints = [...parked, ...cars, ...dispatch.pool].map((c) => c.rect);

    // Facho dos faróis no asfalto (as luzes em si são emissivas no material)
    const beamGeo = new THREE.PlaneGeometry(3.2, 11.5);
    beamGeo.rotateX(-Math.PI / 2);
    beamGeo.translate(0, 0, 5.9);
    const beamMat = new THREE.MeshBasicMaterial({
        map: headlightBeamTexture(),
        color: 0xffe6b0,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -4,
        polygonOffsetUnits: -4
    });
    const beams = new THREE.InstancedMesh(beamGeo, beamMat, cars.length + FLEET + 1);
    const beamColor = new THREE.Color();
    beams.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(beams.count * 3), 3).setUsage(THREE.DynamicDrawUsage);
    beams.frustumCulled = beams.visible = false;
    root.add(beams);

    // Luz de freio: duas lentes na traseira de quem reduz ou está parado
    const lens = new THREE.PlaneGeometry(1, 1);
    const brakes = new THREE.InstancedMesh(lens, new THREE.MeshBasicMaterial({
        color: new THREE.Color(5, 0.28, 0.16), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, map: glowTexture()
    }), (cars.length + FLEET + 1) * 2);
    brakes.frustumCulled = false;
    brakes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    root.add(brakes);
    const drawPatrols = lightBars(root, brakes.material.map, ROAD_Y);

    let night = 0;

    const S0_GAP = 2.0;
    const B_COMF = 2.5;
    const B_MAX = 8;
    let onHonk = null;

    // Só o primeiro motorista à frente responde. Antes de sair da faixa,
    // espera o tempo de reação do seu perfil e procura uma brecha segura.
    function honk() {
        if (!vehicle) return;
        let first = null;
        let range = 36;
        for (const c of cars) {
            const d = (c.x - vehicle.x) * vehicle.dir;
            if (c.off || c.dir !== vehicle.dir || d < 0 || d > range || Math.abs(c.cz - vehicle.cz) > 2.2) continue;
            first = c;
            range = d;
        }
        if (!first || first.responding || first.from || first.giveWay > 0) return;
        first.giveWay = 2.6;
        first.replyT = first.reaction + 0.4;
        first.retry = first.reaction;
    }

    function changeLane(c, dt, pass) {
        c.retry -= dt;
        c.giveWay = Math.max(0, c.giveWay - dt);
        c.honkT = Math.max(0, c.honkT - dt);
        const seek = c.responding ? c.aimLane === c.lane.other || pass : pass || c.giveWay || c.returnRight;
        if (!c.from && c.kind !== 3 && !c.deployed && seek && c.retry <= 0 && c.v > 1.2) {
            c.retry = 0.4;
            // Não trocar sobre a travessia nem invadir a fila de quem já parou.
            if (!c.held && !junctions.some(j => Math.abs(j.x - c.x) < c.v + 7) && mergeSafe(c, cars, vehicle, span)) {
                c.from = c.lane;
                c.lane = c.lane.other;
                c.returnRight = c.lane.v0 > c.from.v0;
                c.giveWay = c.replyT = 0;
                c.progress = -0.25;
            }
        }
        if (c.replyT > 0) {
            c.replyT -= dt;
            if (c.replyT <= 0 && c.honkT <= 0) {
                c.honkT = 5;
                onHonk?.(c.x, c.z);
            }
        }
        c.sideSpeed = 0;
        if (!c.from) return;
        // Pisca a seta antes de esterçar. Curva cúbica em 1,7 s a 40 km/h,
        // mais lenta no trânsito. Interrompe se alguém chegar no ponto cego.
        const u = Math.min(1, c.progress + dt * Math.min(0.6, c.v / 12));
        const k = Math.max(0, u);
        const next = c.from.z + (c.lane.z - c.from.z) * k * k * (3 - 2 * k);
        if (vehicle && Math.abs(c.x - vehicle.x) < (c.len + vehicle.len) / 2 + 0.5 &&
            Math.abs(next - vehicle.cz) < (vehicle.wid + c.wid) * 0.5 + 0.2 &&
            Math.abs(next - vehicle.cz) < Math.abs(c.cz - vehicle.cz)) return;
        c.progress = u;
        c.sideSpeed = (next - c.cz) / dt;
        c.cz = next;
        if (u === 1) {
            c.from = null;
            c.retry = c.responding ? 1.5 : 5;
        }
    }

    // A porta dianteira para junto ao abrigo. O ônibus espera de 5 a 8 s,
    // e os carros da fila podem ultrapassar pela esquerda durante o embarque.
    function busGap(c) {
        if (c.served && Math.abs(c.x - c.served[0]) > 20) c.served = null;
        for (const stop of BUS_STOPS) {
            if (stop[1] !== c.dir || c.served === stop) continue;
            const gap = (stop[0] - c.x) * c.dir - c.len * 0.5 + 1.5 + S0_GAP;
            if (gap < 0 || gap > 50) continue;
            if (gap <= S0_GAP + 0.3 && c.v < 0.4) {
                c.depart ??= now + 5 + 3 * c.crew;
                if (now >= c.depart) {
                    c.served = stop;
                    c.depart = null;
                    continue;
                }
                return 0;
            }
            c.depart = null;
            return gap;
        }
        c.depart = null;
        return Infinity;
    }

    const people = [];
    /** Distância até a pessoa se ela está, ou vai entrar, na faixa do carro. */
    function personGap(c, p) {
        const d = (p.x - c.x) * c.dir;
        if (d < c.len * 0.5 - 0.3 || d > 70) return Infinity;
        // a faixa é rígida (não estica): a distância lateral vale igual no corte canônico
        const side = (p.cz ?? p.z) - c.cz;
        const wide = laneW / 2 + 0.55;
        if (Math.abs(side) > wide && (!c.from || Math.abs((p.cz ?? p.z) - c.lane.z) > wide)) {
            const then = side + ((p.vz || 0) - c.sideSpeed) * Math.min(1.8, d / Math.max(2, c.v));
            if (side * then > 0 && Math.abs(then) > wide) return Infinity;
        }
        return d - c.len * 0.5 - 0.9;
    }

    let junctions = [];
    let now = 0;
    const PED_WAIT = 1.2;
    const closed = (j) => (j.signal ? carLight(j, now) > 0 : now - j.asked < PED_WAIT && now >= j.asked);
    /** Metros até a linha de retenção que o carro deve (e ainda consegue) respeitar. */
    function lineGap(c, space, speed) {
        let best = Infinity;
        c.held = null;
        for (let i = 0; i < junctions.length; i++) {
            const j = junctions[i];
            const gap = (j.x - c.x) * c.dir - c.len * 0.5 - 3.4;
            if (gap < -0.6 || gap > 80 || gap > best) continue;
            // Mesmo no verde, só avançar se houver onde parar depois da faixa.
            const queue = speed < 2 && space < gap + 6.8 + c.len + S0_GAP;
            if (!queue && (!closed(j) || c.responding && j.signal)) continue;
            if (gap < (c.v * c.v) / 11 - 0.3) continue;
            best = gap;
            c.held = j;
        }
        return best;
    }
    /** O pedestre pode começar a atravessar a pista `dir` da travessia `j` em `need` segundos? */
    function mayCross(j, dir, need) {
        if (vehicle?.dir === dir) {
            const d = (j.x - vehicle.x) * dir;
            const reach = vehicle.len * 0.5 + 2;
            if (Math.abs(d) < reach || Math.abs(d - vehicle.v * need) < reach || d * (d - vehicle.v * need) < 0) return false;
        }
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
    let junctionCell = NaN;
    function update(t, dt, ctx) {
        player = ctx?.player;
        trafficConditions(ctx?.rain, ctx?.wet, night, weather);
        lamps.value = weather.lamps;
        beams.visible = lamps.value > 0.05;
        const fx = ctx?.focus ? ctx.focus.x : 0;
        now = t;
        // A folga cobre 90 m de antecipação e meia célula de cada lado. Não
        // filtrar o mapa inteiro a cada quadro em movimento.
        const cell = Math.round(fx / 50);
        if (cell !== junctionCell) {
            junctionCell = cell;
            junctions = JUNCTIONS.filter((j) => Math.abs(j.x - cell * 50) < R + 115);
        }
        if (player && !vehicle) {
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
                if (c.x > fx + R || c.x < fx - R) c.x = fx - R + mod(c.x - (fx - R), span);
            }
        }
        if (Math.floor(fx / 50) !== parkedCell) park(fx);
        refill(fx, dt);
        dispatch.update(fx, dt, vehicle?.x ?? player?.x ?? fx, !!vehicle, junctions);
        if (dt > 0) {
            for (let i = 0; i < cars.length; i++) {
                const c = cars[i];
                changeLane(c, dt, c.pass);
                let gap = Infinity;
                let vl = 0;
                let leader = null;
                // O carro da frente muda em uma ultrapassagem. A busca
                // percorre só a janela, sem ordenar ou alocar.
                for (const lead of cars) {
                    if (lead === c || lead.dir !== c.dir) continue;
                    if (lead.lane !== c.lane && lead.from !== c.lane &&
                        (!c.from || lead.lane !== c.from && lead.from !== c.from)) continue;
                    let d = (lead.x - c.x) * c.dir;
                    if (d < 0) d += span;
                    d -= (c.len + lead.len) * 0.5;
                    if (d < gap) { gap = d; vl = lead.v; leader = lead; }
                }
                const leaderGap = gap;
                let pg = Infinity;
                if (vehicle?.dir === c.dir && Math.abs(vehicle.cz - c.cz) < (vehicle.wid + c.wid) / 2 + 0.32) {
                    const ahead = (vehicle.x - c.x) * c.dir;
                    if (ahead > 0) pg = ahead - (vehicle.len + c.len) / 2 - 0.25;
                    if (pg < gap) { gap = pg; vl = Math.max(0, vehicle.v); }
                }
                const normal = c.lane.v0 * c.pace * weather.pace;
                const cruise = c.limit ? c.limit * weather.pace : normal;
                c.pass = c.lane.v0 < c.lane.other.v0 && gap < 8 + c.v * 2.4 && vl < normal - 1.5;
                if (c.responding && leader && gap === leaderGap && gap < 34 && vl < cruise - 2) {
                    // A sirene pede passagem sem forçar quem não tem espaço.
                    if (!leader.police && !leader.from && !leader.giveWay) {
                        leader.giveWay = 2.4;
                        leader.retry = leader.reaction;
                    }
                    c.pass = !leader.responding && gap < 20;
                }
                const line = lineGap(c, gap, vl);
                if (line + S0_GAP * 0.6 < gap) { gap = line + S0_GAP * 0.6; vl = 0; }
                if (c.police && c.stopGap < gap) { gap = c.stopGap; vl = 0; }
                if (c.kind === 3) {
                    const stop = busGap(c);
                    if (stop < gap) { gap = stop; vl = 0; }
                }
                for (let k = 0; k < people.length; k++) {
                    const pg = personGap(c, people[k]);
                    if (pg < gap) { gap = pg; vl = 0; }
                }
                if (!vehicle && player) {
                    pg = personGap(c, player);
                    if (pg < gap) { gap = pg; vl = Math.max(0, (player.vx || 0) * c.dir); }
                }
                const byPlayer = pg < Infinity && pg === gap;
                let acc;
                if (gap <= 0.05) {
                    acc = -B_MAX * 4;
                } else {
                    const ss = S0_GAP + Math.max(0, c.v * c.headway * weather.headway + (c.v * (c.v - vl)) / (2 * Math.sqrt(c.amax * B_COMF)));
                    acc = c.amax * (1 - (c.v / cruise) ** 4 - (ss / gap) ** 2);
                }
                if (c.v < 0.12 && gap < S0_GAP + 0.25 && vl < 0.1) c.wait = c.reaction;
                else if (c.wait > 0) c.wait -= dt;
                if (c.wait > 0) acc = Math.min(0, acc);
                if (c.fright > 0) {
                    c.fright -= dt;
                    acc = Math.min(-4.5, acc);
                }
                acc = Math.max(-B_MAX, acc);
                c.v = Math.max(0, c.v + acc * dt);
                c.brake = damp(c.brake, acc < -0.7 || c.v < 0.4 ? 1 : 0, 12, dt);
                const step = Math.min(c.v * dt, Math.max(0, gap));
                if (step < c.v * dt) {
                    // Uma freada tardia ou empurrão pode propagar o impacto pela fila.
                    if (byPlayer && vehicle && c.v > vehicle.v + 1.5 &&
                        Math.abs(vehicle.cz - c.cz) < (vehicle.wid + c.wid) / 2) collide(vehicle, c);
                    else if (leader && gap === leaderGap && c.v > leader.v + 1.5 && Math.abs(leader.x - c.x) < 16) collide(c, leader);
                    c.v = Math.min(c.v, step / dt);
                }
                c.x += c.dir * step;
                if (c.x > fx + R) c.x -= span;
                if (c.x < fx - R) c.x += span;
                if (byPlayer && !c.responding && acc < -3.5 && c.v > 2 && c.honkT <= 0) {
                    c.honkT = 6;
                    onHonk?.(c.x, c.z);
                }
            }
        }
        for (let i = 0; i < cars.length; i++) {
            const c = cars[i];
            const r = c.rect;
            c.z = warpZ(c.x, c.cz);
            c.yaw = Math.atan2(c.dir, c.dir * warpSlope(c.x, c.cz) + c.sideSpeed / Math.max(6, c.v));
            // fora da avenida (pontas do mapa) o carro não existe: nem colide nem aparece
            c.off = c.x < WORLD_WEST + 12 || c.x > WORLD_EAST - 12;
            r.x0 = c.off ? 1e9 : c.x - c.len * 0.5;
            r.x1 = c.off ? 1e9 : c.x + c.len * 0.5;
            r.z0 = c.z - c.wid * 0.5;
            r.z1 = c.z + c.wid * 0.5;
        }
        if (ctx?.sky) vehicleSky(ctx.sky);
        if (ctx?.camera) draw(ctx.camera);
    }

    const matrix = new THREE.Matrix4();
    const frustum = new THREE.Frustum();
    const ball = new THREE.Sphere();
    const counts = [0, 0, 0, 0];
    const marked = [];
    function put(v, lit) {
        const k = kinds[v.kind];
        const mesh = meshes[v.kind];
        const i = counts[v.kind]++;
        q.setFromAxisAngle(up, v.yaw);
        mesh.setMatrixAt(i, mtx.compose(pos.set(v.x, v.y ?? ROAD_Y, v.z), q, one));
        mesh.setColorAt(i, v.tint);
        let crew = v === vehicle ? (v.passenger ? 3 : 2) : v.crew || 0;
        if (v.police) {
            marked.push(v);
            if (v === vehicle) crew += 2;
            else if (!v.lane) crew = -1;
        }
        const turn = v.from ? Math.sign(v.from.z - v.lane.z) * v.dir : v === vehicle && v.pullingOut && v.v > 0 ? 1 : 0;
        const plateAndTurn = (v.plateId + 1) * 3 + 1 + (now % 0.7 < 0.36 ? turn : 0);
        mesh.geometry.attributes.aCrew.setXYZW(i, crew, v.frontDent, v.rearDent, plateAndTurn);
        const ground = v.ground ?? ROAD_Y;
        contactShadows.setMatrixAt(contactShadows.count++, mtx.compose(pos.set(v.x, ground + 0.018, v.z), q, scale.set(k.W * 1.38, 1, k.L * 1.22)));
        if (lit > 0.05) {
            const f = k.L / 2 - 0.14;
            beams.setColorAt(beams.count, beamColor.setScalar(lit));
            beams.setMatrixAt(beams.count++, mtx.compose(pos.set(v.x + Math.sin(v.yaw) * f, ground + 0.024, v.z + Math.cos(v.yaw) * f), q, one));
        }
    }
    function consider(v, camera, pass, moving) {
        const dx = v.x - camera.position.x;
        const dz = v.z - camera.position.z;
        const reach = CAST + kinds[v.kind].L / 2;
        const casts = dx * dx + dz * dz < reach * reach;
        if (casts !== (pass === 0)) return;
        ball.set(pos.set(v.x, ROAD_Y + 1, v.z), kinds[v.kind].L * 0.56);
        const seen = frustum.intersectsSphere(ball);
        if (!seen && !casts) return;
        put(v, seen && moving ? (v === vehicle ? night : weather.lamps) : 0);
        return seen;
    }
    function draw(camera) {
        taxi.visible = !!vehicle?.taxi;
        if (taxi.visible) {
            taxi.position.set(vehicle.x, vehicle.y + kinds[vehicle.kind].roof + 0.125, vehicle.z);
            taxi.rotation.y = vehicle.yaw;
            taxi.material.color.setScalar(vehicle.passenger ? 0.62 : 1.65);
        }
        if (vehicle) {
            const { v, steer, pitch, roll, brake } = vehicle;
            pose.set(steer * 0.36 / (1 + 0.05 * Math.abs(v)), pitch, roll, v < -0.05 ? -1 : brake);
        }
        matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        frustum.setFromProjectionMatrix(matrix);
        marked.length = 0;
        counts.fill(0);
        contactShadows.count = beams.count = brakes.count = 0;
        // dois passes: primeiro quem projeta sombra (prefixo do lote), depois o resto visível
        for (let pass = 0; pass < 2; pass++) {
            for (let i = 0; i < parkedCount; i++) consider(parked[i], camera, pass, false);
            for (let i = 0; i < cars.length + (vehicle ? 1 : 0); i++) {
                const c = cars[i] ?? vehicle;
                if (c.off) continue;
                if (!consider(c, camera, pass, true) || c.brake < 0.05) continue;
                const k = kinds[c.kind];
                const bus = c.kind === 3;
                q.setFromAxisAngle(up, c.yaw + Math.PI);
                for (const side of [-1, 1]) {
                    const lx = side * (k.W / 2 - (bus ? 0.28 : 0.24));
                    const back = k.L / 2 + 0.02;
                    pos.set(c.x - Math.sin(c.yaw) * back + Math.cos(c.yaw) * lx, (c.y ?? ROAD_Y) + (bus ? 1.05 : 0.86), c.z - Math.cos(c.yaw) * back - Math.sin(c.yaw) * lx);
                    brakes.setMatrixAt(brakes.count++, mtx.compose(pos, q, scale.set(0.42 * c.brake, 0.26, 1)));
                }
            }
            if (pass === 0) meshes.forEach((m, i) => { m.userData.casters = counts[i]; });
        }
        drawPatrols(marked, camera, now, frustum);
        meshes.forEach((m, i) => {
            m.count = counts[i];
            m.visible = m.count > 0;
            m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = m.geometry.attributes.aCrew.needsUpdate = true;
        });
        contactShadows.visible = contactShadows.count > 0;
        brakes.visible = brakes.count > 0;
        contactShadows.instanceMatrix.needsUpdate = brakes.instanceMatrix.needsUpdate = beams.instanceMatrix.needsUpdate = true;
        if (beams.count) beams.instanceColor.needsUpdate = true;
    }

    return {
        root,
        update,
        footprints,
        cars,
        patrols: dispatch.patrols,
        setPursuit: dispatch.setPursuit,
        people,
        mayCross,
        radius: R,
        get parked() { return parkedCount; },
        get vehicle() { return vehicle; },
        nearbyCar, enterCar, startCar, leaveCar, exitCar, saveVehicle, restoreVehicle,
        drive, honk, hit, setCrowd,
        forEachParked(fn) { for (let i = 0; i < parkedCount; i++) fn(parked[i]); },
        turnAround() { return !!vehicle && returnLane(vehicle, nearbyObstacles()); },
        set onHonk(cb) { onHonk = cb; },
        setNight(k) {
            night = k;
            shadowMat.opacity = 0.72 - k * 0.24;
        }
    };
}

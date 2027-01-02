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
 * Batidas: quem leva uma pancada sai da faixa e vira um corpo solto (`wrecks`): desliza, gira,
 * bate no que houver em volta e para onde o atrito mandar. Se sobrou alinhado à pista, o
 * motorista retoma o caminho; senão, abandona o carro ali. Os outros motoristas freiam e
 * contornam o que estiver parado na faixa, em qualquer posição.
 *
 * Coordenadas: a conta é feita no corte canônico (as faixas de ZONES); o desenho, o som e a
 * colisão usam z real = warpZ(x, z da faixa) e o rumo acompanha a pista onde ela desvia:
 *   guinada = atan2(sentido, sentido · warpSlope(x, z da faixa)).
 */
import { canReach, covers, outline } from './space.js';
import { TRAVESSAS, streetAt, project } from './travessas.js';
import { sideStreets } from './ruas.js';
import * as THREE from 'three';
import { liteShadow, reach, split } from './lod.js';
import { damp, seeded } from '../../shared/gfx/core.js';
import { ZONES, CANALS, LAND_Y, MOTO_BOX, hasSignal, WORLD_WEST, WORLD_EAST, WALK_WEST, WALK_EAST, WALK, PLACES, warpZ, warpSlope, unwarpZ } from './config.js';
import { BUS_STOPS as STOPS, signTexture } from './props.js';
import { CROSSINGS, MOUTHS } from './terrain.js';
import { FROTA, PATROL_BIKE, PATROL_CAR, TAXI_PAINT, carriesFare, pickKind, twoWheels } from './frota.js';
import { Motociclistas } from './piloto.js';
import { FRONT, PUNCTURES, crack, occupant, packFront, packRear, puncture, scars, seats, trace } from './tiros.js';
import { Batedores } from './batedores.js';
import { CAR_KINDS, carBody, carMaterial, carSurface, carTop, lamps, vehicleSky } from './cars.js';
import {
    atCurb, collide, driver, mergeSafe, validVehicle, placeInStreet, streetObstacle, trafficConditions
} from './direcao.js';
import { hunt, inReach, pursue, strayed } from './encalco.js';
import { besideCar, driveFree, overlap, release, runOver, separate, settle, slide, sliding, strike, substeps, touches, velocity } from './livre.js';
import { createDispatch, FLEET, isBike, laneClear } from './viaturas.js';
import { lightBars } from './giroflex.js';
import { Porta } from './porta.js';
import { shadowSubset } from './flora.js';
import { JUNCTIONS, carLight, walkTime } from './signals.js';

const ROAD_Y = LAND_Y - 0.14;
const CAST = 38; // m: além disso a sombra do sol fica só na sombra de contato

const silver = new THREE.Color(TAXI_PAINT);
/** Táxi de verdade: a cor é a identidade (frota.js). */
const isTaxi = (v) => carriesFare(v.kind) && v.tint.equals(silver);

/** Um lote para os luminosos de todos os táxis à vista: caixa creme de letras verdes, mais
 * estreita em cima. As letras ficam na frente e atrás; as outras faces usam a margem lisa. */
function taxiSigns(n) {
    const map = signTexture(['TÁXI'], { w: 256, h: 112, bg: '#efe8cf', fg: '#0d7a3c', font: '900 88px Arial' });
    const box = new THREE.BoxGeometry(0.42, 0.17, 0.16);
    const { uv, normal, position } = box.attributes;
    for (let i = 0; i < uv.count; i++) {
        if (normal.getZ(i) === 0) uv.setXY(i, 0.04, 0.5);
        if (position.getY(i) > 0) {
            position.setX(i, position.getX(i) * 0.86);
            position.setZ(i, position.getZ(i) * 0.6);
        }
    }
    const signs = new THREE.InstancedMesh(box, new THREE.MeshBasicMaterial({ map }), n);
    signs.setColorAt(0, silver);
    signs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    signs.instanceColor.setUsage(THREE.DynamicDrawUsage);
    signs.frustumCulled = false;
    signs.count = 0;
    return signs;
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

// Como nas ruas daqui: branco, prata, cinza e preto em três de cada quatro carros.
const PAINT = [
    0xf4f4f2, 0xeeeeea, 0xf4f4f2, 0xeeeeea, 0xf1f2f2, 0xd8dce0, 0xb5bcc4, 0xc6ccd1, 0x7e858e, 0x959ba2, 0x5a6068,
    0x30353c, 0x181b20, 0x181b20, 0x22262b, 0xa6221c, 0x8e1f1d, 0x1d437c, 0x5c7482, 0x783222, 0xcbc3b2, 0x2b5c54
];
const TAXIS = 0.11;      // fração dos carros de passeio que é táxi
const APP_RIDES = 0.34;  // e a que roda por aplicativo: carro comum, sem pintura nem luminoso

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
    const signs = taxiSigns(40);
    root.add(signs);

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
    const dispatch = createDispatch(cars, lanes, R, (unit) => {
        const kind = isBike(unit) ? PATROL_BIKE : PATROL_CAR;
        return {
            tint: new THREE.Color(0xe6e8e9), kind, len: kinds[kind].L, wid: kinds[kind].W, plateId: nextPlate++,
            pace: 1, reaction: 0.32,
            rect: { x0: 1e9, x1: 1e9, z0: 1e9, z1: 1e9 }
        };
    });
    /** Táxi, aplicativo ou particular: sai da placa, então não muda com a qualidade. */
    function assign(c) {
        const u = carriesFare(c.kind) ? hash(c.plateId, 21) : 1;
        if (u < TAXIS) c.tint.copy(silver);
        c.app = u >= TAXIS && u < TAXIS + APP_RIDES;
        c.curb = null;
    }
    const perLane = Math.max(2, Math.round(span / ((OLD_LENGTH * lanes.length) / quality.cars)));
    lanes.forEach((lane, li) => {
        lane.other = lanes[li ^ 2];
        const gap = span / perLane;
        for (let i = 0; i < perLane; i++) {
            // um ônibus municipal a cada sete veículos das faixas da direita
            const isBus = li >= 2 && i % 7 === Math.min(3, perLane - 1);
            const kind = isBus ? 3 : pickKind(rnd());
            const two = !!FROTA[kind].two;
            const calm = isBus ? 1 : hash(i, li + 15);
            const car = {
                lane, cz: lane.z, x: -R + gap * i + rnd() * gap * 0.55, z: 0, yaw: 0, kind, dir: lane.dir, movingTarget: true,
                tint: new THREE.Color(isBus ? 0xf5f5f3 : rnd.pick(PAINT)),
                plateId: nextPlate++,
                pace: isBus ? 0.91 : 1.11 - calm * 0.22,
                amax: isBus ? 0.9 : (two ? 3 : 2.25) - calm * 0.9,
                headway: 1.03 + calm * 0.64, reaction: 0.22 + calm * 0.48,
                v: 0, brake: 0, crew: 0.08 + rnd() * 0.92, held: null, len: kinds[kind].L, wid: kinds[kind].W,
                honkT: 0, replyT: 0, giveWay: 0, from: null, retry: 0, wait: 0, sideSpeed: 0,
                frontDent: 0, rearDent: 0, damage: 0, impact: 0,
                rect: { x0: 1e9, x1: 1e9, z0: 1e9, z1: 1e9 }
            };
            car.v = lane.v0 * car.pace * 0.9;
            assign(car);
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
    const noCars = [];
    // Carros largados em qualquer lugar: os que o jogador deixou e os que uma batida tirou do lugar.
    const wrecks = Array.from({ length: 24 }, () => ({
        active: false, wreck: true, tint: new THREE.Color(), rect: { x0: 1e9, x1: 1e9, z0: 1e9, z1: 1e9 }
    }));
    const parked = Array.from({ length: Math.ceil((2 * span / SLOT) * Math.min(1, occupancy * 1.5)) + 8 + crowd }, () => ({
        x: 0, z: 0, yaw: 0, kind: 0, dir: 1, tint: new THREE.Color(), rect: { x0: 1e9, x1: 1e9, z0: 1e9, z1: 1e9 }
    }));
    let parkedCount = 0;
    let parkedCell = NaN;
    const crossings = CROSSINGS;
    const signaled = CROSSINGS.filter(hasSignal);
    const freeSlot = (x, north) => {
        if (x < WORLD_WEST + 40 || x > WORLD_EAST - 40) return false;
        for (const c of CANALS) if (Math.abs(x - c.x) < c.gap / 2 + 13) return false;
        if (near(crossings, x, 6.5) || near(signaled, x, 6.5 + MOTO_BOX)) return false;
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
    if (first !== null) {
        moves.set(first, { kind: 1, tint: TAXI_PAINT, plateId: 0 });
        // fila do ponto: os táxis da vez atrás do primeiro
        for (const back of [1, 2]) {
            const key = first - 2 * back;
            if (freeSlot(slotX(key >> 1, 1), false)) moves.set(key, { kind: back, tint: TAXI_PAINT, plateId: 2000 + key });
        }
    }

    let parkedFocus = 0;
    const WHOLE = {};
    /** Vidros e perfurações dos carros parados, por placa: a vaga é remontada conforme o jogador anda. */
    const marks = new Map();
    function mark({ plateId, panes, holes, holeOffsets, punctures, faults }) {
        if (!panes && !punctures?.length && !faults) {
            marks.delete(plateId);
            return;
        }
        marks.set(plateId, { panes, holes, holeOffsets, punctures, faults });
        if (marks.size > 120) marks.delete(marks.keys().next().value);
    }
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
                p.gone = false;
                p.v = p.side = p.spin = 0;
                p.ground = p.y = ROAD_Y;
                p.slot = 2 * k + side;
                const moved = moves.get(p.slot);
                p.private = !moved && hash(k, side + 8) < 1 / 3;
                p.police = !!moved?.police;
                p.plateId = moved?.plateId ?? 2000 + p.slot;
                p.kind = moved?.kind ?? pickKind(hash(k, side + 4));
                p.frontDent = moved?.frontDent ?? 0;
                p.rearDent = moved?.rearDent ?? 0;
                p.damage = Math.min(1, p.frontDent + p.rearDent);
                scars(marks.get(p.plateId) ?? WHOLE, p);
                p.dir = north ? -1 : 1;
                const zc = p.cz = atCurb(p.dir);
                p.x = x;
                p.z = warpZ(x, zc);
                p.yaw = Math.atan2(p.dir, p.dir * warpSlope(x, zc));
                p.tint.set(moved?.tint ?? (carriesFare(p.kind) && hash(k, side + 10) < TAXIS ? TAXI_PAINT : PAINT[Math.floor(hash(k, side + 6) * PAINT.length)]));
                const body = kinds[p.kind];
                p.len = body.L;
                p.wid = body.W;
                outline(p.rect, p);
                // Quem parou em cima da vaga chegou primeiro.
                if (wrecks.some(w => w.active && Math.abs(w.x - x) < 7 && overlap(w, p))) parkedCount--;
            }
        }
        for (let i = 0; i < streets.length; i++) {
            const c = streets[i];
            if (Math.abs(c.x - fx) > R || parkedCount >= parked.length || taken.has(c.plateId)) continue;
            const p = parked[parkedCount++];
            p.street = c.street;
            p.gone = false;
            p.v = p.side = p.spin = 0;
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
            scars(marks.get(p.plateId) ?? WHOLE, p);
            p.kind = pickKind((c.r * 3.7) % 1);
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
            outline(p.rect, p);
        }
        for (let i = parkedCount; i < parked.length; i++) hide(parked[i]);
    }
    function hide(p) {
        p.rect.x0 = p.rect.x1 = p.rect.z0 = p.rect.z1 = 1e9;
    }
    /** O carro `p` saiu da vaga de origem: ela não pode criar outro igual. */
    function vacate(p) {
        if (p.slot != null) moves.set(p.slot, null);
        else taken.add(p.plateId);
        p.gone = true;
        hide(p);
    }

    // ---------- carros largados e batidos ----------
    function clear(w) {
        w.active = false;
        w.loose = w.ai = w.hunt = null;
        w.responding = w.deployed = false;
        hide(w);
    }
    /** Põe uma cópia do carro onde ele está. Sem vaga na reserva, some o mais distante do jogador. */
    function abandon(c) {
        const at = vehicle ?? player ?? c;
        let w = null, worst = -1;
        for (const o of wrecks) {
            const d = !o.active ? Infinity : o.loose || o.ai ? -1 : Math.hypot(o.x - at.x, o.z - at.z);
            if (d > worst) { worst = d; w = o; }
        }
        w ??= wrecks[0];
        if (w.active) clear(w);
        w.active = true;
        w.tint.copy(c.tint);
        for (const k of ['x', 'z', 'yaw', 'kind', 'len', 'wid', 'plateId']) w[k] = c[k];
        for (const k of ['frontDent', 'rearDent', 'damage', 'v', 'side', 'spin']) w[k] = c[k] || 0;
        scars(c, w);
        w.was = null;
        w.horn = 0;
        w.police = !!c.police;
        w.private = false;
        w.dir = Math.sign(Math.sin(c.yaw)) || 1;
        w.crew = w.brake = w.smoke = 0;
        w.slot = null;
        w.onStrike = c.onStrike;
        settle(w);
        w.street = streetAt(w.x, w.z);
        // Sem ninguém segurando, a moto tomba; deixada de propósito, fica no descanso.
        w.fallen = 0;
        w.fallSide = 1;
        w.lying = false;
        outline(w.rect, w);
        return w;
    }
    /** Um elétrico da ciclovia passa a existir como veículo solto, onde o dono dele estava. */
    function adopt({ kind, x, z, yaw, tint }) {
        const w = abandon({ kind, x, z, yaw, tint, len: kinds[kind].L, wid: kinds[kind].W, plateId: nextPlate++ });
        w.onStrike = unleash;
        return w;
    }
    const at = {}, bt = {};
    /**
     * Um carro da frota levou uma pancada de `by`. Toque leve de um carro em movimento fica
     * por conta do motorista; o resto solta o carro da faixa ou da vaga.
     */
    function unleash(o, by, hit) {
        velocity(by, at);
        velocity(o, bt);
        const closing = (bt.x - at.x) * hit.nx + (bt.z - at.z) * hit.nz;
        if (o.wreck) {
            // Dois carros parados e encostados não podem se acordar um ao outro para sempre.
            if (!o.loose && Math.abs(closing) < 0.3) return o;
            if (o.hunt && twoWheels(o)) {
                if (closing < 2.4) return o;
                unseat(o, bt, hit, closing);
            }
            o.loose ??= { vx: 0, vz: 0, w: 0, age: 0 };
            if (twoWheels(o)) o.lying = true;
            return o;
        }
        if (o.lane && closing < 2.4) return o;
        const w = abandon(o);
        w.loose = { vx: bt.x, vz: bt.z, w: 0, age: 0 };
        w.v = w.side = w.spin = 0;
        if (o.lane) {
            w.ai = o;
            w.crew = o.crew;
            if (o.police) {
                w.deployed = o.deployed;
                dispatch.take(o);
                o.replaceIn = Infinity;
            } else cars.splice(cars.indexOf(o), 1);
            hide(o);
        } else vacate(o);
        if (twoWheels(w)) {
            w.lying = true;
            unseat(w, bt, hit, closing);
        }
        if (closing > 3) onHonk?.(w.x, w.z);
        return w;
    }
    /** O piloto voa por cima do guidão e a moto não volta para a faixa. */
    function unseat(w, { x, z }, hit, closing) {
        const c = w.ai;
        if (c) {
            const v = Math.hypot(x, z) || 1;
            const dx = x / v - 0.5 * hit.nx, dz = z / v - 0.5 * hit.nz, speed = Math.max(5, closing + 0.4 * v);
            if (!w.police) life?.eject?.(w.plateId, w.x, w.z, w.yaw, dx, dz, speed, 'car', riders.rider(w));
            else if (!w.deployed) units?.eject?.(w, w.x, w.z, dx, dz, speed);
            c.replaceIn = w.police ? 12 : 6;
            if (!w.police) reserve.push(c);
        }
        w.ai = w.hunt = null;
        w.crew = 0;
        w.responding = w.deployed = false;
    }
    // ---------- viaturas fora da faixa (encalco.js) ----------
    let pursuit = { level: 0 };
    const around = [];
    function breakAway() {
        const target = vehicle ? { vehicle } : player;
        if (!target) return;
        for (let i = dispatch.patrols.length - 1; i >= 0; i--) {
            const p = dispatch.patrols[i];
            if (p.wreck || p.deployed || !dispatch.called(p) || !inReach(p, pursuit) || !strayed(pursuit, target, p.dir)) continue;
            const w = abandon(p);
            w.v = p.v;
            for (const k of ['unit', 'crew', 'gen']) w[k] = p[k];
            w.ai = p;
            w.deployed = false;
            hunt(w);
            dispatch.take(p);
            p.replaceIn = Infinity;
            hide(p);
        }
    }
    function tickHunter(w, dt) {
        const target = vehicle ? { vehicle, x: vehicle.x, z: vehicle.z } : player;
        const near = (o) => o !== w && Math.abs(o.x - w.x) < 24 && Math.abs(o.z - w.z) < 24;
        around.length = 0;
        for (let i = 0; i < parkedCount; i++) if (!parked[i].gone && near(parked[i])) around.push(parked[i]);
        for (const o of wrecks) if (o.active && near(o)) around.push(o);
        for (const c of cars) if (!c.off && near(c)) around.push(c);
        if (vehicle && near(vehicle)) {
            vehicle.onCrash ??= (o, closing) => { o.rearImpact = Math.max(o.rearImpact || 0, closing); };
            around.push(vehicle);
        }
        gatherPeople(w);
        for (const p of targets) if (p.type !== 'officer') around.push(p);
        const quit = pursue(w, dt, pursuit, target, player?.space, around);
        w.street = streetAt(w.x, w.z);
        outline(w.rect, w);
        if (!pursuit.level || quit || w.damage > 0.95) {
            w.hunt = null;
            w.responding = w.deployed = false;
            w.v = w.side = w.spin = 0;
            w.wait = 0;
        }
    }

    /** O motorista tenta voltar à faixa mais próxima; senão deixa o carro onde parou. */
    function recover(w) {
        const c = w.ai;
        const lane = lanes.filter(l => l.dir === c.dir).sort((a, b) => Math.abs(a.z - w.cz) - Math.abs(b.z - w.cz))[0];
        const heading = Math.atan2(c.dir, c.dir * warpSlope(w.x, w.cz));
        const off = Math.atan2(Math.sin(w.yaw - heading), Math.cos(w.yaw - heading));
        const able = Math.abs(off) < 0.7 && Math.abs(w.cz - lane.z) < 3 && w.damage < 0.85;
        if (able && !laneClear(w.x, lane, cars, span) && w.wait < 12) return;
        w.ai = null;
        w.crew = 0;
        if (!able || w.wait >= 12) {
            w.was = c;
            c.replaceIn = c.police ? 7 : 5;
            if (!c.police) reserve.push(c);
            return;
        }
        Object.assign(c, {
            x: w.x, cz: w.cz, lane, v: 0, wait: c.reaction, brake: 1, yawOff: off, sideSpeed: 0, held: null, giveWay: 0, pass: false,
            from: { z: w.cz, dir: lane.dir, v0: lane.v0, other: lane }, progress: 0, returnRight: false, retry: 3,
            frontDent: w.frontDent, rearDent: w.rearDent, damage: w.damage
        });
        scars(w, c);
        if (c.police) Object.assign(c, { replaceIn: 0, active: true });
        clear(w);
        cars.push(c);
    }
    function tickWrecks(dt, fx) {
        const near = vehicle?.x ?? player?.x ?? fx;
        for (const w of wrecks) {
            if (!w.active) continue;
            if (w.horn > now && (w.beep = (w.beep || 0) - dt) <= 0) {
                w.beep = 0.3;
                onHonk?.(w.x, w.z);
            }
            // Só bem longe dos olhos o guincho libera a pista; perto, o carro batido fica onde parou.
            const road = w.cz > ZONES.roadN[0] - 1 && w.cz < ZONES.roadS[1] + 1 && Math.abs(w.cz - atCurb(w.dir)) > 0.8;
            if (Math.abs(w.x - near) > (road ? 340 : 2 * R)) {
                if (w.ai) {
                    w.ai.replaceIn = 5;
                    if (!w.ai.police) reserve.push(w.ai);
                }
                clear(w);
                continue;
            }
            if (w.hunt && w.hunt.stall > 0) w.hunt.stall -= dt;
            else if (w.hunt && !w.loose) {
                tickHunter(w, dt);
                dispatch.patrols.push(w);
                continue;
            }
            if (w.hunt) dispatch.patrols.push(w);
            if (w.lying && w.fallen < 1) w.fallen = Math.min(1, w.fallen + dt * (1.2 + 3 * w.fallen));
            if (w.loose) {
                const steps = substeps(w, dt);
                if (life?.forEachTarget && (!vehicle || !origin || Math.abs(origin.x - w.x) > 35 || Math.abs(origin.z - w.z) > 35)) gatherPeople(w);
                for (let i = 0; i < steps; i++) {
                    // Quem ainda consegue reagir pisa no freio depois do susto.
                    if (w.wound & 1 && !(w.dead & 1) && w.loose.age > .55) w.loose.coast = false;
                    slide(w, dt / steps, player?.space);
                    chain(w);
                    if (life?.forEachTarget) runOver(w, targets);
                }
                // Um empurrão no último subpasso pode pôr o carro em movimento de novo.
                if (!sliding(w.loose)) {
                    w.loose = null;
                    w.wait = 0;
                    if ((w.dead | w.wound) & 1 && w.crew) scatter(w);
                    if (w.hunt) {
                        const { hunt: h } = w;
                        hunt(w);
                        w.hunt.stall = 0.7;
                        w.hunt.lost = h.lost;
                    }
                }
                w.street = streetAt(w.x, w.z);
                outline(w.rect, w);
            } else if (w.ai) {
                w.wait += dt;
                if (w.wait > 1.6) recover(w);
            }
        }
    }
    /** O carro solto passa a pancada adiante. */
    function chain(w) {
        const hitOne = (o) => {
            if (o === w || o.gone || o.off || Math.abs(o.x - w.x) > 12 || Math.abs(o.z - w.z) > 12) return;
            const hit = overlap(w, o);
            if (!hit) return;
            if (o === vehicle) {
                const closing = strike(w, o, hit);
                o.rearImpact = Math.max(o.rearImpact || 0, closing);
            } else {
                o = unleash(o, w, hit);
                if (!o.wreck || o.loose) strike(w, o, hit);
            }
            separate(w, o, hit, player?.space);
        };
        if (vehicle) hitOne(vehicle);
        for (let i = cars.length - 1; i >= 0; i--) hitOne(cars[i]);
        for (const o of wrecks) if (o.active) hitOne(o);
        for (let i = 0; i < parkedCount; i++) hitOne(parked[i]);
    }
    for (const c of [...cars, ...dispatch.pool, ...parked]) c.onStrike = unleash;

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
            assign(c);
            c.from = c.held = null;
            c.frontDent = c.rearDent = c.damage = c.fright = c.wait = c.brake = c.giveWay = c.replyT = 0;
            c.sideSpeed = c.retry = c.honkT = 0;
            scars(WHOLE, c);
            c.pass = c.returnRight = false;
            cars.push(c);
        }
    }
    function nearbyCar(x, z, range = 3.5) {
        let best = null;
        for (let i = 0; i < parkedCount + wrecks.length; i++) {
            const p = i < parkedCount ? parked[i] : wrecks[i - parkedCount];
            if (p.gone || p.active === false || p.loose || p.x < WALK_WEST || p.x > WALK_EAST) continue;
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
        if (p.movingTarget ? !cars.includes(p) || !canTake(p) : p.wreck ? !p.active || p.loose : index < 0 || index >= parkedCount || p.gone) return null;
        const { slot, kind, frontDent, rearDent, damage, police, x, z, yaw } = p;
        vehicle = Object.assign(driver(x, p.dir, p.len, p.wid), { slot, kind, tint: p.tint.clone(), frontDent, rearDent, damage, police, x, z, yaw });
        vehicle.plateId = p.plateId;
        scars({ panes: p.panes, holes: p.holes, holeOffsets: p.holeOffsets, punctures: p.punctures, faults: p.faults }, vehicle);
        release(vehicle);
        if (p.wreck) {
            if (p.ai) {
                p.ai.replaceIn = 5;
                if (!p.ai.police) reserve.push(p.ai);
            }
            clear(p);
        } else if (p.movingTarget) {
            vehicle.v = p.v;
            if (p.police) {
                dispatch.take(p);
                p.plateId = nextPlate++;
            }
            else {
                cars.splice(cars.indexOf(p), 1);
                hide(p);
                if (p.kind === 3) vehicle.busDriver = p;
                else {
                    p.replaceIn = 5;
                    reserve.push(p);
                }
            }
            onHonk?.(p.x, p.z);
        } else vacate(p);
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
            for (const w of wrecks) if (w.active && w.plateId === 0) clear(w);
            for (const [key, car] of moves) if (car?.plateId === 0) moves.set(key, null);
            if (moves.get(slot)) slot = closestSlot(x, dir, true) ?? slot;
        }
        if (story || !moves.get(slot)) moves.set(slot, { kind: 1, tint: TAXI_PAINT, plateId: story ? 0 : nextPlate++ });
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
    /**
     * Um carro da avenida vira o fugitivo da missão: fura o sinal, pede passagem e corre a `speed`.
     * Batido, ele se solta e vira carcaça por uns instantes: `body` devolve quem está em cena.
     */
    function runaway(x, dir, speed) {
        const lane = lanes.filter((l) => l.dir === dir).sort((a, b) => b.v0 - a.v0)[0];
        const c = cars.filter((o) => o.kind < 3 && o.kind !== 1 && !o.police && !o.off && !twoWheels(o))
            .sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x))[0];
        if (!c) return null;
        for (let at = x; Math.abs(at - x) < 90; at += dir * 6) {
            if (!laneClear(at, lane, cars.filter((o) => o !== c), span)) continue;
            Object.assign(c, { x: at, dir, lane, from: null, cz: lane.z, v: speed * 0.6, limit: speed, responding: true, wait: 0, fright: 0, held: null, frontDent: 0, rearDent: 0, damage: 0 });
            c.tint.set(0x15181c);
            scars(WHOLE, c);
            const plate = c.plateId;
            return {
                car: c,
                get body() { return wrecks.find(w => w.active && w.plateId === plate && (w.ai === c || w.was === c)) ?? c; },
                get wrecked() { return !cars.includes(c) && !wrecks.some((w) => w.active && w.ai === c); },
                pace(v) { c.limit = v; },
                release() { c.responding = false; c.limit = 0; }
            };
        }
        return null;
    }

    function saveVehicle() {
        if (!vehicle) return null;
        const { x, z, yaw, dir, kind, tint, frontDent, rearDent, plateId, police } = vehicle;
        const info = { x, z, yaw, dir, kind, tint: tint.getHex(), frontDent, rearDent, plateId, police: !!police };
        if (vehicle.faults) info.faults = vehicle.faults;
        if (vehicle.punctures?.length) info.punctures = vehicle.punctures;
        if (vehicle.panes) Object.assign(info, { panes: vehicle.panes, holes: vehicle.holes || 0, holeOffsets: vehicle.holeOffsets || 0 });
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
        for (const w of wrecks) if (w.active && w.plateId === plateId) clear(w);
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
        scars({ panes: info.panes, holes: info.holes, holeOffsets: info.holeOffsets, punctures: info.punctures, faults: info.faults }, vehicle);
        mark(vehicle);
        if (lane) Object.assign(vehicle, {
            pullingOut: false, cz: lane.cz, z: warpZ(at, lane.cz), yaw: Math.atan2(dir, dir * warpSlope(at, lane.cz))
        });
        release(vehicle);
        // Continua de onde parou, em qualquer lugar. Se algo ocupou o espaço, vale a vaga achada acima.
        if (Number.isFinite(info.yaw)) {
            const pose = { ...vehicle, x, z, yaw: info.yaw };
            if (!touches(pose, x, z, info.yaw, player?.space) &&
                ![...cars, ...parked.slice(0, parkedCount), ...wrecks.filter(w => w.active)].some(o => o !== bus && !o.gone && overlap(pose, o))) {
                Object.assign(vehicle, { x, z, yaw: info.yaw });
                release(vehicle);
            }
        }
        const street = !Number.isFinite(info.yaw) && info.street && TRAVESSAS.find(s => s.id === info.street);
        if (street && dir === -1 && kind !== 3 && Number.isFinite(info.depth) && streetAt(x, z) === street) {
            const obstacles = parked.slice(0, parkedCount);
            for (let back = 0; back <= 10; back += 2) {
                if (placeInStreet(vehicle, street, info.depth - back, !!info.outbound, 0, obstacles, player?.space)) break;
            }
        }
        if (bus) {
            const source = cars.includes(bus) ? cars : reserve;
            source.splice(source.indexOf(bus), 1);
            hide(bus);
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
            scars({ panes: vehicle.panes, holes: vehicle.holes, holeOffsets: vehicle.holeOffsets, punctures: vehicle.punctures, faults: vehicle.faults }, c);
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
        mark(vehicle);
        park(parkedFocus);
        vehicle = null;
    }
    /** Desce em qualquer lugar: o carro fica exatamente onde parou. */
    function exitCar(moving = false) {
        if (!vehicle || (!moving && Math.abs(vehicle.v) > 1)) return null;
        const r = WALK.radius;
        const spot = besideCar(vehicle, player?.space, (x, z) => player?.people?.some(p => Math.hypot(p.x - x, p.z - z) < p.r + r) ||
            footprints.some(b => covers(b, x, z, r)));
        if (!spot) return null;
        const c = abandon(vehicle);
        c.v = c.side = c.spin = 0;
        c.onStrike = unleash;
        // Quem salta deixa o carro seguir solto com o embalo que tinha.
        if (moving) {
            c.lying = twoWheels(c);
            velocity(vehicle, at);
            c.loose = { vx: at.x, vz: at.z, w: vehicle.spin || 0, age: 0 };
        }
        const bus = vehicle.busDriver;
        if (bus) {
            bus.replaceIn = 5;
            reserve.push(bus);
        }
        vehicle = null;
        return { ...spot, car: c };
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
        if (Math.abs(x - origin.x) > 50 || Math.abs(z - origin.z) > 50) return;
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
        p.spared = !!life?.spared?.(actor);
        targets.push(p);
    }
    function nearbyObstacles() {
        obstacles.length = 0;
        const near = (o) => Math.abs(o.x - vehicle.x) < 16 && Math.abs(o.z - vehicle.z) < 16;
        for (let i = 0; i < parkedCount; i++) if (!parked[i].gone && near(parked[i])) obstacles.push(parked[i]);
        for (const w of wrecks) if (w.active && near(w)) obstacles.push(w);
        for (const c of cars) if (!c.off && near(c)) obstacles.push(c);
        gatherPeople(vehicle);
        for (const p of targets) obstacles.push(p);
        return obstacles;
    }
    const targets = [];
    let origin = null;
    function gatherPeople(from) {
        origin = from;
        targets.length = actorCount = 0;
        if (life?.forEachTarget) life.forEachTarget(addTarget);
        else for (const p of people) if (!p.fall && Math.abs(p.x - from.x) < 55) targets.push(p);
        if (units?.hit) for (const o of units.officers) if (o.ready) addTarget(o, 'officer');
    }

    /** Sem ninguém ao volante, o carro segue no embalo até parar ou bater (livre.js). */
    function orphan(c, dx, dz) {
        const from = c.wreck ? c.ai : c;
        velocity(c, at);
        let w = c;
        if (!c.wreck) {
            w = abandon(c);
            w.crew = c.crew;
            if (c.police) dispatch.take(c);
            else cars.splice(cars.indexOf(c), 1);
            hide(c);
        }
        if (from) {
            from.replaceIn = w.police ? 12 : 6;
            if (!w.police) reserve.push(from);
        }
        // Sem giro artificial num veículo parado. Em movimento o desvio
        // acompanha o lado atingido e perde intensidade à medida que freia.
        const side = Math.sign(dx * Math.cos(c.yaw) - dz * Math.sin(c.yaw)) || 1;
        const turn = Math.min(.47, Math.hypot(at.x, at.z) * .037) * side;
        w.loose = { vx: at.x, vz: at.z, w: at.w + turn, age: 0, coast: true };
        w.v = w.side = w.spin = 0;
        w.ai = w.hunt = null;
        w.responding = w.deployed = false;
        w.was = from;
        return w;
    }
    /** Quem está vivo sai pela própria porta e corre. */
    function scatter(w) {
        const sn = Math.sin(w.yaw), cs = Math.cos(w.yaw);
        const riders = seats(w), bus = w.kind === 3;
        let released = 0;
        for (let i = 0; i < (bus ? 25 : 4); i++) {
            if (w.dead & (1 << i) || (i && !(riders & (1 << (i - 1))))) continue;
            if (i) w.left |= 1 << (i - 1);
            // A reserva de avatares comporta quatro saídas simultâneas.
            if (released++ >= 4) continue;
            const s = bus || i % 2 ? -1 : 1;
            const u = bus ? (i && (i - 1) % 12 < 9 ? -.5 : 5.05) + .46 * (released - 2) : i > 1 ? -.7 : .2;
            const out = w.wid / 2 + .6;
            const x = w.x + sn * u + cs * s * out, z = w.z + cs * u - sn * s * out;
            if (w.police) units?.eject?.(w, x, z, cs * s, -sn * s, 3);
            else life?.eject?.(w.plateId + i * 7, x, z, w.yaw + s * Math.PI / 2, cs * s, -sn * s, 0);
        }
        if (!(w.dead & 1)) w.crew = 0;
    }
    /** O piloto baleado cai da moto; em movimento, rola com o embalo dela. */
    function shootRider(c, dx, dz, rider) {
        velocity(c, at);
        const v = Math.hypot(at.x, at.z), fast = v > 5;
        const police = c.police, x = fast ? at.x / v + 0.4 * dx : dx, z = fast ? at.z / v + 0.4 * dz : dz;
        const w = orphan(c, dx, dz);
        w.crew = 0;
        w.lying = true;
        w.fallSide = -Math.sign(dx * Math.cos(w.yaw) - dz * Math.sin(w.yaw)) || 1;
        // O piloto e a moto seguem a inércia, mas escorregam separados.
        w.loose.vx += Math.min(.75, v * .15) * w.fallSide * Math.cos(w.yaw);
        w.loose.vz -= Math.min(.75, v * .15) * w.fallSide * Math.sin(w.yaw);
        w.loose.coast = false;
        const speed = Math.max(1, v);
        if (police) units?.eject?.(w, w.x, w.z, x, z, speed, 'rider');
        else return life?.eject?.(w.plateId, w.x, w.z, w.yaw, x, z, speed, 'rider', rider);
    }
    const ALARM = 7;
    const localShot = new THREE.Ray();

    const aligned = new THREE.Ray(), across = new THREE.Ray();
    const adjust = new THREE.Quaternion(), yaw = new THREE.Quaternion();
    const fareOnBoard = c => c.passenger || ((c.wound | c.dead) & 2);
    function crew(c) {
        if (c === vehicle) return c.crewless ? 0 : 2;
        return c.crew && !c.deployed && (!c.wreck || c.ai || c.hunt || c.dead || c.wound) ? c.crew : 0;
    }

    /** A caixa da mira já retirou o rumo. Corrigir também a inclinação do
     * descanso, a suspensão e a queda antes de comparar chapa e ocupante. */
    function shotSurface(c, localRay, limit) {
        const body = kinds[c.kind], bike = twoWheels(c);
        const ray = aligned.copy(localRay);
        if (bike || c.tiltX || c.tiltZ) {
            adjust.copy(attitude(c)).invert().multiply(yaw.setFromAxisAngle(up, c.yaw || 0));
            ray.origin.y -= lift(c);
            ray.origin.applyQuaternion(adjust);
            ray.direction.applyQuaternion(adjust);
        }
        const face = carSurface(body, c.kind, ray, limit, c);
        const seed = crew(c);
        if (!seed) {
            if (face) {
                face.contact = null;
                face.dir = ray.direction.toArray();
            }
            return face;
        }
        const probe = c === vehicle ? { ...c, crew: seed } : c;
        const dir = ray.direction.toArray();
        const passengers = c === vehicle ? (fareOnBoard(c) ? 1 : 0) : seats(c);
        // O segundo raio vem do cano e termina logo depois da chapa.
        // A penetração começa na chapa, além desse limite de aquisição.
        const depth = face ? face.distance + (bike ? 0 : 2.4) : limit;
        let contact = bike && !c.police ? riders.contact(c, ray, depth) : undefined;
        if (contact === undefined) contact = occupant(probe, body, ray.origin.toArray(), dir, passengers, depth);
        if (contact && (!face || contact.distance < face.distance)) {
            const at = ray.at(contact.distance, at3).toArray();
            return { distance: contact.distance, at, pane: 0, open: true, contact, dir };
        }
        if (!face) return null;
        // Só a chapa fina da porta cede. Colunas, teto e cofre do motor
        // continuam sendo cobertura mesmo num disparo em diagonal.
        const door = face.material === 1 && Math.abs(face.at[0]) > body.W * .37 &&
            face.at[1] > .48 && face.at[1] <= body.belt + .06 && Math.abs(face.at[2]) < body.L * (c.kind === 3 ? .48 : .32);
        face.contact = face.pane || door ? contact : null;
        face.dir = dir;
        return face;
    }

    function worldPoint(c, local) {
        const p = at3.fromArray(local).applyQuaternion(attitude(c));
        return { x: c.x + p.x, y: (c.y ?? ROAD_Y) + lift(c) + p.y, z: c.z + p.z };
    }

    /** Origem no lado do motorista, à frente do peito. Em primeira pessoa
     * a câmera fica sobre o capô, mas o projétil ainda parte da cabine. */
    function cabin(c, target) {
        return target.set(.355, 1.13 + FROTA[c.kind].high, .32);
    }
    function gunOrigin(c, target) {
        cabin(c, target).applyQuaternion(attitude(c));
        target.x += c.x;
        target.y += c.y ?? ROAD_Y;
        target.z += c.z;
        return target;
    }

    /** O carro do jogador fica fora da lista de obstáculos da mira. Testar
     * a saída por dentro, sem atingir a pessoa que está atirando nem
     * disparar outra vez contra a janela oposta. */
    function shotExit(c, dir) {
        if (c !== vehicle || c.crewless || c.passenger || twoWheels(c) || c.kind === 3) return null;
        adjust.copy(attitude(c)).invert();
        cabin(c, localShot.origin);
        localShot.direction.copy(dir).applyQuaternion(adjust);
        const face = carSurface(kinds[c.kind], c.kind, localShot, 4, c);
        if (face) face.contact = null;
        return face;
    }

    /**
     * Um disparo (tiros.js) fura a lata, quebra o vidro e pode pegar quem está dentro ou na moto.
     * Sem motorista, o carro segue solto. Quem escapa foge; preso na fila, larga o carro e corre.
     * @returns {{glass: string, hurt: string, victim: number, alarm: boolean}}
     */
    function hit(c, dx, dz, point, dir, surface = null) {
        const out = { glass: '', hurt: '', victim: -1, alarm: false, at: point };
        const bike = twoWheels(c);
        const body = kinds[c.kind];
        const riding = c !== vehicle && crew(c);
        const riders = c === vehicle ? (fareOnBoard(c) ? 1 : 0) : riding ? seats(c) : 0;
        const way = dir ?? { x: dx, y: 0, z: dz };
        const probe = { ...c, y: c.y ?? ROAD_Y, crew: c === vehicle ? (c.crewless ? 0 : 2) : riding ? c.crew : 0 };
        if (!surface && point) {
            // A patrulha entrega a origem do raio em vez do triângulo já testado.
            localShot.direction.copy(way).normalize().applyAxisAngle(up, -c.yaw);
            localShot.origin.set(point.x - c.x, point.y - probe.y, point.z - c.z).applyAxisAngle(up, -c.yaw);
            localShot.origin.addScaledVector(localShot.direction, -.01);
            surface = shotSurface(c, localShot, 36);
            if (!surface) {
                out.open = true;
                return out;
            }
        }
        const shot = point && trace(probe, body, (u) => carTop(c.kind, u), point, way, riders, surface);
        if (shot) {
            out.at = worldPoint(c, shot.at);
            out.pane = shot.pane;
            if (shot.pane) {
                out.glass = crack(c, shot, body);
                // Sem ninguém na trajetória, o projétil pode quebrar também
                // o vidro oposto. O segundo impacto tem sua própria posição.
                if (shot.pane !== FRONT && shot.victim < 0 && surface?.dir) {
                    across.direction.fromArray(surface.dir);
                    across.origin.fromArray(shot.at).addScaledVector(across.direction, .01);
                    const exit = carSurface(body, c.kind, across, 2.8, c);
                    if (exit?.pane && crack(c, exit, body)) out.exit = worldPoint(c, exit.at);
                }
            } else if (!surface?.open) {
                out.material = surface?.material || 1;
                const faults = c.faults || 0;
                out.fresh = puncture(c, surface?.coat ?? shot.at, out.material);
                if (out.material === 2) {
                    out.deflated = faults !== c.faults;
                    if (out.deflated && c.lane) c.fright = 1.1;
                }
                if (out.fresh && out.material === 1) {
                    const dent = shot.at[2] > 0 ? 'frontDent' : 'rearDent';
                    c[dent] = Math.min(1, (c[dent] || 0) + .009);
                    c.damage = Math.min(1, (c.frontDent || 0) + (c.rearDent || 0));
                }
            }
            out.open = !!surface?.open || (!!shot.pane && !out.glass);
        }
        if (c !== vehicle && c.slot != null && !c.lane) saveCar(c.slot, c);
        if (!c.lane) mark(c);
        if (shot && shot.victim >= 0) {
            out.victim = shot.victim;
            if (surface?.contact && surface.dir && !surface.open) {
                const inside = surface.contact.distance - surface.distance;
                const at = shot.at.map((v, i) => v + surface.dir[i] * inside);
                out.interior = worldPoint(c, at);
            }
            const bit = 1 << shot.victim;
            out.hurt = bike || shot.pane || surface?.open || shot.head || body.open || (c.wound || 0) & bit ? 'dead' : 'hurt';
        }
        if (c === vehicle) {
            // A patrulha pode atingir o passageiro do táxi no caminho até
            // o banco de quem dirige. A corrida é encerrada em Luta.struckCar.
            if (out.victim === 1) {
                if (out.hurt === 'dead') c.dead |= 2;
                else c.wound |= 2;
            }
            return out;
        }
        if (bike && out.victim === 0) {
            const rider = surface?.contact;
            const fatal = shootRider(c, dx, dz, rider);
            if (!fatal && (rider?.part === 'arm' || rider?.part === 'leg')) out.hurt = 'hurt';
            return out;
        }
        if (out.hurt === 'dead') {
            c.dead = (c.dead || 0) | 1 << out.victim;
        } else if (out.hurt) c.wound = (c.wound || 0) | 1 << out.victim;
        if (out.victim === 0) {
            const w = c.wreck && !c.ai && !c.hunt ? c : orphan(c, dx, dz);
            if (out.hurt === 'dead' && Math.random() < .45) w.horn = now + 6 + 6 * Math.random();
            return out;
        }
        if (!riding) {
            if (!bike && !c.wreck && !c.police && !(c.alarm > now)) {
                c.alarm = now + ALARM;
                out.alarm = true;
            }
            return out;
        }
        if (c.police || c.dead & 1) return out;
        if (c.lane && !c.responding) {
            if (!c.honkT) onHonk?.(c.x, c.z);
            c.honkT = 4;
            if (c.v < 1.5 && c.kind !== 3 && !bike && Math.random() < 0.55) scatter(orphan(c, dx, dz));
            else {
                c.fear = 9;
                c.held = null;
                c.wait = 0;
            }
        }
        return out;
    }

    function drive(dt, input) {
        if (!vehicle) return null;
        vehicle.wetness = weather.wet;
        driveFree(vehicle, dt, input, nearbyObstacles(), player?.space);
        // Mesmo cancelada a viagem, ninguém desembarca com o carro em movimento.
        if ((vehicle.wound | vehicle.dead) & 2 && Math.abs(vehicle.v) < .45) {
            const spot = besideCar(vehicle, player?.space, null, -1);
            if (spot) {
                if (!(vehicle.dead & 2)) {
                    const yaw = vehicle.yaw + spot.side * Math.PI / 2;
                    life?.eject?.(vehicle.plateId + 7, spot.x, spot.z, yaw, Math.sin(yaw), Math.cos(yaw), 3);
                }
                vehicle.wound &= ~2;
                vehicle.dead &= ~2;
            }
        }
        return vehicle;
    }

    const capacity = parked.length + cars.length + FLEET + wrecks.length + 1;
    const pose = new THREE.Vector4();
    const weather = trafficConditions();

    const odo = { value: 0 };
    const door = new Porta(root, kinds);
    // Uma linha por veículo baleado. Sem materiais por placa, novos
    // draw calls ou upload de textura nos quadros sem alterações.
    const damageData = new Float32Array(PUNCTURES * capacity * 4);
    const damageMap = new THREE.DataTexture(damageData, PUNCTURES, capacity, THREE.RGBAFormat, THREE.FloatType);
    damageMap.needsUpdate = true;
    const rows = [];
    let damageRows = 0;
    function damageRow(v) {
        if (!v.punctures?.length || eye.distanceToSquared(pos) > 32 ** 2) return 0;
        const row = damageRows++;
        if (rows[row] !== v.punctures) {
            const offset = row * PUNCTURES * 4;
            damageData.set(v.punctures, offset);
            damageData.fill(0, offset + v.punctures.length, offset + PUNCTURES * 4);
            damageMap.needsUpdate = true;
            rows[row] = v.punctures;
        }
        return row + 1;
    }
    const material = carMaterial(pose, lamps, odo, door.uniform, damageMap);
    material.addEventListener('dispose', () => damageMap.dispose());
    // as duas rodas têm malha fina: de longe e na sombra usam a versão simplificada
    const lite = kinds.map((k) => (k.geometry.index.count > 12000 ? split(k.geometry, 0.06) : null));
    const make = (k, ki, geometry) => {
        const n = ki === 3 ? cars.length + wrecks.length : capacity;
        const m = new THREE.InstancedMesh(geometry, material, n);
        m.name = CAR_KINDS[ki];
        m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        m.instanceColor.setUsage(THREE.DynamicDrawUsage);
        m.geometry.setAttribute('aCrew', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage));
        m.geometry.setAttribute('aDamage', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage));
        m.geometry.setAttribute('aGlass', new THREE.InstancedBufferAttribute(new Uint16Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage));
        m.count = 0;
        m.castShadow = true;
        m.receiveShadow = true;
        m.frustumCulled = false;
        geometry.userData.lite ? liteShadow(m) : shadowSubset(m);
        root.add(m);
        return m;
    };
    const meshes = [...kinds.map((k, ki) => make(k, ki, k.geometry)), ...kinds.map((k, ki) => lite[ki] && make(k, ki, lite[ki]))];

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
    const at3 = new THREE.Vector3();
    const scale = new THREE.Vector3(1, 1, 1);
    const one = new THREE.Vector3(1, 1, 1);

    // retângulos em coordenadas reais; a lista nunca muda de tamanho (world.js guarda as referências)
    const eye = new THREE.Vector3();
    const footprints = [...parked, ...cars, ...dispatch.pool, ...wrecks].map((c) => c.rect);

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
        c.fear = Math.max(0, (c.fear || 0) - dt);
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

    /**
     * Corrida por aplicativo: a cada 260 a 700 m encosta na faixa da direita, liga o alerta por
     * 5 a 9 s e segue com outra pessoa no banco. Não para em faixa, canal, ponto nem esquina.
     */
    function appGap(c) {
        if (c.from || c.lane.v0 > c.lane.other.v0 || c.responding) {
            c.curb = null;
            return Infinity;
        }
        c.rides ??= 0;
        if (!c.curb || (c.curb.x - c.x) * c.dir < -4 || Math.abs(c.curb.x - c.x) > 720) {
            const x = c.x + c.dir * (c.curb || c.rides ? 260 + 440 * hash(c.plateId, 30 + c.rides) : 60 + 300 * hash(c.plateId, 29));
            c.rides++;
            c.curb = { x, ok: freeSlot(x, c.dir < 0) && freeSlot(x - c.dir * 16, c.dir < 0), until: 0 };
        }
        if (!c.curb.ok) return Infinity;
        const gap = (c.curb.x - c.x) * c.dir + S0_GAP;
        if (gap > 45) return Infinity;
        if (gap > S0_GAP + 0.5 || c.v > 0.4) return Math.max(0, gap);
        c.curb.until ||= now + 5 + 4 * hash(c.plateId, 50 + c.rides);
        if (now < c.curb.until) return 0;
        c.crew = 0.08 + 0.92 * hash(c.plateId, 70 + c.rides);
        c.curb.ok = false;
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
            const line = j.signal && !twoWheels(c) ? 3.4 + MOTO_BOX : 3.4;
            const gap = (j.x - c.x) * c.dir - c.len * 0.5 - line;
            if (gap < -0.6 || gap > 80 || gap > best) continue;
            // Mesmo no verde, só avançar se houver onde parar depois da faixa.
            const queue = speed < 2 && space < gap + line + 3.4 + c.len + S0_GAP;
            if (!queue && (!closed(j) || c.responding && j.signal)) continue;
            if (gap < (c.v * c.v) / 11 - 0.3) continue;
            best = gap;
            c.held = j;
        }
        return best;
    }
    /** O pedestre pode começar a atravessar a pista `dir` da travessia `j` em `need` segundos? */
    function mayCross(j, dir, need) {
        const half = dir > 0 ? ZONES.roadS : ZONES.roadN;
        if (vehicle && vehicle.cz > half[0] - 1.5 && vehicle.cz < half[1] + 1.5) {
            const d = (j.x - vehicle.x) * dir;
            const pace = Math.sin(vehicle.yaw) * vehicle.v * dir;
            const reach = vehicle.len * 0.5 + 2;
            if (Math.abs(d) < reach || Math.abs(d - pace * need) < reach || d * (d - pace * need) < 0) return false;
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

    // O que está na pista fora da ordem das faixas: o jogador, em qualquer rumo, e carros largados.
    const hazards = [];
    function scout() {
        hazards.length = 0;
        const add = (o) => {
            const s = Math.abs(Math.sin(o.yaw)), k = Math.abs(Math.cos(o.yaw));
            if (o.cz < ZONES.roadN[0] - 3 || o.cz > ZONES.roadS[1] + 3) return;
            hazards.push({ o, x: o.x, cz: o.cz, vx: velocity(o, at).x, hx: (s * o.len + k * o.wid) / 2, hz: (k * o.len + s * o.wid) / 2 });
        };
        if (vehicle) add(vehicle);
        for (const w of wrecks) if (w.active) add(w);
        life?.forEachBody?.(onBody);
    }
    // Um corpo na pista segura o trânsito por 25 s; depois os carros passam ao lado.
    function onBody(p) {
        const { x, z } = p.h.object.position;
        const cz = unwarpZ(x, z);
        if (p.fall.age > 25 || cz < ZONES.roadN[0] || cz > ZONES.roadS[1]) return;
        hazards.push({ o: p, x, cz, vx: 0, hx: 0.9, hz: 0.6 });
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
            breakAway();
            tickWrecks(dt, fx);
            scout();
            for (let i = 0; i < cars.length; i++) {
                const c = cars[i];
                c.side = c.spin = 0;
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
                let block = null;
                for (const h of hazards) {
                    if (Math.abs(h.cz - c.cz) >= h.hz + c.wid / 2 + 0.32) continue;
                    const ahead = (h.x - c.x) * c.dir;
                    if (ahead <= 0) continue;
                    const d = ahead - h.hx - c.len / 2 - 0.25;
                    if (d >= gap) continue;
                    gap = pg = d;
                    vl = Math.max(0, h.vx * c.dir);
                    block = h.o;
                }
                const normal = c.lane.v0 * c.pace * weather.pace * (c.fear > 0 ? 1.5 : 1);
                const top = c.limit ? c.limit * weather.pace : normal;
                const cruise = c.faults & 15 ? Math.min(top, twoWheels(c) ? 4.8 : 7) : top;
                c.pass = (c.lane.v0 < c.lane.other.v0 || (block && vl < 0.5)) && gap < 8 + c.v * 2.4 && vl < normal - 1.5;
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
                } else if (c.app) {
                    const stop = appGap(c);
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
                // Contra o jogador não há parede invisível: se não deu para frear, bate (livre.js).
                const step = block && block === vehicle && gap === pg ? c.v * dt : Math.min(c.v * dt, Math.max(0, gap));
                if (step < c.v * dt) {
                    // Uma freada tardia ou empurrão pode propagar o impacto pela fila.
                    if (leader && gap === leaderGap && c.v > leader.v + 1.5 && Math.abs(leader.x - c.x) < 16) collide(c, leader);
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
            c.yawOff = c.yawOff ? damp(c.yawOff, 0, 0.25 * c.v, dt) : 0;
            c.yaw = Math.atan2(c.dir, c.dir * warpSlope(c.x, c.cz) + c.sideSpeed / Math.max(6, c.v)) + c.yawOff;
            // fora da avenida (pontas do mapa) o carro não existe: nem colide nem aparece
            c.off = c.x < WORLD_WEST + 12 || c.x > WORLD_EAST - 12;
            if (c.off) hide(c);
            else outline(r, c);
        }
        if (ctx?.sky) vehicleSky(ctx.sky);
        if (ctx?.camera) draw(ctx.camera);
    }

    const matrix = new THREE.Matrix4();
    const frustum = new THREE.Frustum();
    const ball = new THREE.Sphere();
    const counts = meshes.map(() => 0);
    const riders = new Motociclistas(root, Math.min(24, cars.length));
    const batedores = new Batedores(root);
    const marked = [];
    const tilt = new THREE.Euler();
    /** Rumo, caimento do terreno e suspensão do carro. */
    function attitude(v) {
        if (twoWheels(v)) {
            // Em curva deita com o embalo; parada pende para o descanso; largada, cai de lado.
            const lean = v === vehicle ? v.lean + (v.crewless ? 0.14 : 0.06 * v.foot) : v.lying ? v.fallen * (v.fallSide || 1) * rest(v) : !v.crew || v.deployed ? 0.16 : v.hunt ? v.lean || 0 : 0;
            return q.setFromEuler(tilt.set(v.tiltX || 0, v.yaw || 0, (v.lying ? 0 : v.tiltZ || 0) - lean, 'YXZ'));
        }
        if (!v.tiltX && !v.tiltZ) return q.setFromAxisAngle(up, v.yaw || 0);
        return q.setFromEuler(tilt.set(v.tiltX || 0, v.yaw || 0, v.tiltZ || 0, 'YXZ'));
    }
    // Primeiro ponto do quadro/guia que toca o chão enquanto a moto
    // tomba sobre as rodas. O descanso é recolhido antes da queda.
    function rest(v) {
        const body = kinds[v.kind];
        if (body.rest) return body.rest;
        const { position, aCar } = body.geometry.attributes;
        let angle = 1.42;
        for (let i = 0; i < position.count; i++) {
            const x = Math.abs(position.getX(i));
            if (x < .12 || aCar.getW(i) === 22) continue;
            angle = Math.min(angle, Math.atan2(position.getY(i) + .025, x));
        }
        return body.rest = angle;
    }
    function lift(v) {
        return v.lying ? .025 * v.fallen : 0;
    }
    function put(v, lit) {
        const k = kinds[v.kind];
        const slot = v.kind + (lite[v.kind] && v !== vehicle && eye.distanceToSquared(pos.set(v.x, v.y ?? ROAD_Y, v.z)) > reach(24) ** 2 ? kinds.length : 0);
        const mesh = meshes[slot];
        const i = counts[slot]++;
        attitude(v);
        mesh.setMatrixAt(i, mtx.compose(pos.set(v.x, (v.y ?? ROAD_Y) + lift(v), v.z), q, one));
        mesh.setColorAt(i, v.tint);
        if (v.police && twoWheels(v)) {
            (v.attitude ??= new THREE.Quaternion()).copy(q);
            if (v !== vehicle && v.crew && !v.deployed) batedores.put(v, pos, q);
        } else if (v.lane && v !== vehicle && twoWheels(v)) riders.put(v.kind, v.plateId, v.v < 0.4, mtx);
        let crew = v === vehicle ? (v.crewless ? 0 : fareOnBoard(v) ? 3 : 2) : v.crew || 0;
        if (v.police) {
            marked.push(v);
            if (v === vehicle && !v.crewless) crew += 2;
            else if (v.deployed || (!v.lane && !v.ai && !v.crew)) crew = -1;
        }
        const turn = v.from ? Math.sign(v.from.z - v.lane.z) * v.dir : 0;
        const emergency = v.lane && v.curb?.until || v.wreck && v.wound & 1 && !(v.dead & 1);
        const plateAndTurn = (v.plateId + 1) * 4 + 1 + (now % 0.7 < 0.36 ? emergency ? 2 : turn : 0);
        const passengers = v === vehicle ? (fareOnBoard(v) ? 1 : 0) : v.deployed ? 0 : seats(v);
        mesh.geometry.attributes.aCrew.setXYZW(i, crew, packFront(v, passengers), packRear(v), plateAndTurn);
        const damage = (v.faults || 0) + (v.lying ? 256 : 0) + ((v.wound & 15) << 9);
        mesh.geometry.attributes.aDamage.setXYZW(i, damageRow(v), passengers, v.dead >>> 1, damage);
        mesh.geometry.attributes.aGlass.setXYZW(i, v.holes >>> 16, v.kind === 3 ? v.panes >>> 2 : 0, v.holeOffsets & 65535, v.holeOffsets >>> 16);
        if (isTaxi(v) && signs.count < signs.instanceMatrix.count) {
            // aceso quando livre; apagado com passageiro ou sem ninguém
            const free = v === vehicle ? !fareOnBoard(v) : v.crew > 0 && v.crew < 0.6;
            signs.setColorAt(signs.count, beamColor.setScalar(free ? 0.95 + night * 0.9 : 0.78 - night * 0.5));
            at3.set(0, k.roof + 0.075, 0.05).applyQuaternion(q).add(pos);
            signs.setMatrixAt(signs.count++, mtx.compose(at3, q, one));
        }
        const ground = v.ground ?? ROAD_Y;
        contactShadows.setMatrixAt(contactShadows.count++, mtx.compose(pos.set(v.x, ground + 0.018, v.z), twoWheels(v) ? q.setFromAxisAngle(up, v.yaw) : q, scale.set(k.W * (twoWheels(v) ? 0.95 : 1.38), 1, k.L * 1.22)));
        if (v.faults & 48) lit *= (v.faults & 48) === 48 ? 0 : .5;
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
        if (vehicle) {
            const { v, steer, pitch, roll, brake } = vehicle;
            odo.value = vehicle.odo % 1000;
            pose.set(steer * 0.36 / (1 + 0.05 * Math.abs(v)), pitch, roll, v < -0.05 ? -1 : brake);
        }
        if (door.car) door.update(attitude(door.car));
        else if (door.uniform.value.w) door.update();
        matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        frustum.setFromProjectionMatrix(matrix);
        eye.copy(camera.position);
        marked.length = damageRows = 0;
        counts.fill(0);
        riders.begin();
        batedores.begin();
        contactShadows.count = beams.count = brakes.count = signs.count = 0;
        // dois passes: primeiro quem projeta sombra (prefixo do lote), depois o resto visível
        for (let pass = 0; pass < 2; pass++) {
            for (let i = 0; i < parkedCount; i++) if (!parked[i].gone) consider(parked[i], camera, pass, false);
            for (const w of wrecks) if (w.active) consider(w, camera, pass, false);
            for (let i = 0; i < cars.length + (vehicle ? 1 : 0); i++) {
                const c = cars[i] ?? vehicle;
                if (c.off) continue;
                if (!consider(c, camera, pass, true) || c.brake < 0.05) continue;
                const k = kinds[c.kind];
                const bus = c.kind === 3;
                q.setFromAxisAngle(up, c.yaw + Math.PI);
                for (const side of twoWheels(c) ? [0] : [-1, 1]) {
                    if (c.faults & (side > 0 ? 64 : 128)) continue;
                    const lx = side * (k.W / 2 - (bus ? 0.28 : 0.24));
                    const back = k.L / 2 + 0.02;
                    pos.set(c.x - Math.sin(c.yaw) * back + Math.cos(c.yaw) * lx, (c.y ?? ROAD_Y) + (bus ? 1.05 : kinds[c.kind].belt - 0.03), c.z - Math.cos(c.yaw) * back - Math.sin(c.yaw) * lx);
                    brakes.setMatrixAt(brakes.count++, mtx.compose(pos, q, scale.set((side ? 0.42 : 0.24) * c.brake, side ? 0.26 : 0.18, 1)));
                }
            }
            if (pass === 0) meshes.forEach((m, i) => { if (m) m.userData.casters = counts[i]; });
        }
        riders.end();
        batedores.end();
        drawPatrols(marked, camera, now, frustum);
        meshes.forEach((m, i) => {
            if (!m) return;
            m.count = counts[i];
            m.visible = m.count > 0;
            if (!m.visible) return;
            for (const attr of [m.geometry.attributes.aGlass, m.geometry.attributes.aDamage]) {
                attr.clearUpdateRanges();
                attr.addUpdateRange(0, m.count * 4);
                attr.needsUpdate = true;
            }
            m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = m.geometry.attributes.aCrew.needsUpdate = true;
        });
        contactShadows.visible = contactShadows.count > 0;
        brakes.visible = brakes.count > 0;
        signs.visible = signs.count > 0;
        if (signs.visible) signs.instanceMatrix.needsUpdate = signs.instanceColor.needsUpdate = true;
        contactShadows.instanceMatrix.needsUpdate = brakes.instanceMatrix.needsUpdate = beams.instanceMatrix.needsUpdate = true;
        if (beams.count) beams.instanceColor.needsUpdate = true;
    }

    return {
        root,
        update,
        footprints,
        cars,
        patrols: dispatch.patrols,
        isTaxi,
        setPursuit(next) { pursuit = next; dispatch.setPursuit(next); },
        people,
        mayCross,
        radius: R,
        get parked() { return parkedCount; },
        get vehicle() { return vehicle; },
        door,
        riders,
        batedores,
        /** O motorista escolhido pelo jogador segura o carro até ele chegar à porta. */
        hold(c) { c.fright = Math.max(c.fright || 0, 0.4); },
        /** Tiro em (x, z): quem dirige a até 70 m acelera para sair dali, e parte deles buzina. */
        scare(x, z) {
            for (const c of cars) {
                if (c.police || c.responding || Math.hypot(c.x - x, c.z - z) > 70) continue;
                if (!c.fear && c.honkT <= 0 && Math.random() < 0.25) {
                    c.honkT = 5;
                    onHonk?.(c.x, c.z);
                }
                c.fear = 8;
            }
        },
        nearbyCar, enterCar, adopt, runaway, startCar, leaveCar, exitCar, saveVehicle, restoreVehicle,
        drive, honk, hit, setCrowd,
        surface: shotSurface, gunOrigin, shotExit,
        forEachParked(fn) {
            for (let i = 0; i < parkedCount; i++) if (!parked[i].gone) fn(parked[i]);
            for (const w of wrecks) if (w.active) fn(w);
        },
        wrecks,
        set onHonk(cb) { onHonk = cb; },
        setNight(k) {
            night = k;
            shadowMat.opacity = 0.72 - k * 0.24;
        }
    };
}

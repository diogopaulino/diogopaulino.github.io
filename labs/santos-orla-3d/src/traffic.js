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
 * Coordenadas: a conta é feita no corte canônico (as faixas de ZONES); o desenho, o som e a
 * colisão usam z real = warpZ(x, z da faixa) e o rumo acompanha a pista onde ela desvia:
 *   guinada = atan2(sentido, sentido · warpSlope(x, z da faixa)).
 */
import { sideStreets } from './ruas.js';
import * as THREE from 'three';
import { damp, seeded } from '../../shared/gfx/core.js';
import { ZONES, CANALS, LAND_Y, S0, WORLD_WEST, WORLD_EAST, warpZ, warpSlope } from './config.js';
import { REAL } from './orla-real.js';
import { CROSSINGS, MOUTHS } from './terrain.js';
import { CAR_KINDS, carBody, carMaterial } from './cars.js';
import { shadowSubset } from './flora.js';
import { JUNCTIONS, carLight, walkTime } from './signals.js';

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
const BUS_STOPS = REAL.infra.bus_stop.filter((b) => Math.abs(b[1]) < 30).map((b) => [b[0] - S0, b[1] < 0 ? -1 : 1]);
const near = (list, x, d) => {
    for (let i = 0; i < list.length; i++) if (Math.abs(list[i] - x) < d) return true;
    return false;
};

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
                v: 0, brake: 0, crew: 0.08 + rnd() * 0.92, held: null, len: kinds[kind].L, wid: kinds[kind].W, honkT: 0, leader: null,
                rect: { x0: 1e9, x1: 1e9, z0: 1e9, z1: 1e9 }
            };
            car.v = car.v0 * 0.9;
            cars.push(car);
            lane.cars.push(car);
        }
        lane.cars.sort((a, b) => (a.x - b.x) * lane.dir);
        lane.cars.forEach((c, i) => { c.leader = lane.cars[(i + 1) % lane.cars.length]; });
    });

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
    function park(fx) {
        parkedCell = Math.floor(fx / 50);
        parkedCount = 0;
        const k0 = Math.ceil((fx - R) / SLOT);
        const k1 = Math.floor((fx + R) / SLOT);
        for (let k = k0; k <= k1 && parkedCount < parked.length; k++) {
            for (let side = 0; side < 2 && parkedCount < parked.length; side++) {
                if (hash(k, side) >= occupancy) continue;
                const north = side === 0;
                const x = k * SLOT + (hash(k, side + 2) - 0.5) * 0.9;
                if (!freeSlot(x, north)) continue;
                const p = parked[parkedCount++];
                const zc = north ? ZONES.roadN[0] + 1.15 : ZONES.roadS[1] - 1.15;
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
        for (const c of streets) {
            if (Math.abs(c.x - fx) > R || parkedCount >= parked.length) continue;
            const p = parked[parkedCount++];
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

    const capacity = parked.length + cars.length;
    const material = carMaterial();
    const meshes = kinds.map((k, ki) => {
        const n = ki === 3 ? cars.length : capacity;
        const m = new THREE.InstancedMesh(k.geometry, material, n);
        m.name = CAR_KINDS[ki];
        m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        m.instanceColor.setUsage(THREE.DynamicDrawUsage);
        m.geometry.setAttribute('aCrew', new THREE.InstancedBufferAttribute(new Float32Array(n), 1).setUsage(THREE.DynamicDrawUsage));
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
    const footprints = [...parked.map((p) => p.rect), ...cars.map((c) => c.rect)];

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
    const beams = new THREE.InstancedMesh(beamGeo, beamMat, Math.max(1, cars.length));
    beams.frustumCulled = beams.visible = false;
    root.add(beams);

    // Luz de freio: duas lentes na traseira de quem reduz ou está parado
    const lens = new THREE.PlaneGeometry(1, 1);
    const brakes = new THREE.InstancedMesh(lens, new THREE.MeshBasicMaterial({
        color: new THREE.Color(5, 0.28, 0.16), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, map: glowTexture()
    }), cars.length * 2);
    brakes.frustumCulled = false;
    brakes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    root.add(brakes);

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
        const side = (p.cz ?? p.z) - lane.z;
        const wide = laneW / 2 + 0.55;
        if (Math.abs(side) > wide) {
            const then = side + (p.vz || 0) * Math.min(1.8, d / Math.max(2, c.v));
            if (side * then > 0 && Math.abs(then) > wide) return Infinity;
        }
        return d - c.len * 0.5 - 0.9;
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
                if (c.x > fx + R || c.x < fx - R) c.x = fx - R + mod(c.x - (fx - R), span);
            }
        }
        if (Math.floor(fx / 50) !== parkedCell) park(fx);
        if (dt > 0) {
            for (let i = 0; i < cars.length; i++) {
                const c = cars[i];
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
                const pg = player ? personGap(c, player) : Infinity;
                let byPlayer = false;
                if (pg < gap) { gap = pg; vl = Math.max(0, (player.vx || 0) * c.dir); byPlayer = true; }
                let acc;
                if (gap <= 0.05) {
                    acc = -B_MAX * 4;
                } else {
                    const ss = S0_GAP + Math.max(0, c.v * T_HEAD + (c.v * (c.v - vl)) / (2 * Math.sqrt(c.amax * B_COMF)));
                    acc = c.amax * (1 - (c.v / c.v0) ** 4 - (ss / gap) ** 2);
                }
                acc = Math.max(-B_MAX, acc);
                c.v = Math.max(0, c.v + acc * dt);
                c.brake = damp(c.brake, acc < -0.7 || c.v < 0.4 ? 1 : 0, 12, dt);
                const step = Math.min(c.v * dt, Math.max(0, gap));
                if (step < c.v * dt) c.v = step / dt;
                c.x += c.lane.dir * step;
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
            c.z = warpZ(c.x, c.lane.z);
            c.yaw = Math.atan2(c.dir, c.dir * warpSlope(c.x, c.lane.z));
            // fora da avenida (pontas do mapa) o carro não existe: nem colide nem aparece
            c.off = c.x < WORLD_WEST + 12 || c.x > WORLD_EAST - 12;
            r.x0 = c.off ? 1e9 : c.x - c.len * 0.5;
            r.x1 = c.off ? 1e9 : c.x + c.len * 0.5;
            r.z0 = c.z - c.wid * 0.5;
            r.z1 = c.z + c.wid * 0.5;
        }
        if (ctx?.camera) draw(ctx.camera);
    }

    const matrix = new THREE.Matrix4();
    const frustum = new THREE.Frustum();
    const ball = new THREE.Sphere();
    const counts = [0, 0, 0, 0];
    function put(v, lit) {
        const k = kinds[v.kind];
        const mesh = meshes[v.kind];
        const i = counts[v.kind]++;
        q.setFromAxisAngle(up, v.yaw);
        mesh.setMatrixAt(i, mtx.compose(pos.set(v.x, ROAD_Y, v.z), q, one));
        mesh.setColorAt(i, v.tint);
        mesh.geometry.attributes.aCrew.array[i] = v.crew || 0;
        contactShadows.setMatrixAt(contactShadows.count++, mtx.compose(pos.set(v.x, ROAD_Y + 0.018, v.z), q, scale.set(k.W * 1.16, 1, k.L * 1.1)));
        if (lit) {
            const f = k.L / 2 - 0.14;
            beams.setMatrixAt(beams.count++, mtx.compose(pos.set(v.x + Math.sin(v.yaw) * f, ROAD_Y + 0.024, v.z + Math.cos(v.yaw) * f), q, one));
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
    function draw(camera) {
        matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
        frustum.setFromProjectionMatrix(matrix);
        counts.fill(0);
        contactShadows.count = beams.count = brakes.count = 0;
        // dois passes: primeiro quem projeta sombra (prefixo do lote), depois o resto visível
        for (let pass = 0; pass < 2; pass++) {
            for (let i = 0; i < parkedCount; i++) consider(parked[i], camera, pass, false);
            for (let i = 0; i < cars.length; i++) {
                const c = cars[i];
                if (c.off) continue;
                consider(c, camera, pass, true);
                if (pass || c.brake < 0.05) continue;
                const k = kinds[c.kind];
                const bus = c.kind === 3;
                q.setFromAxisAngle(up, c.yaw + Math.PI);
                for (const side of [-1, 1]) {
                    const lx = side * (k.W / 2 - (bus ? 0.28 : 0.24));
                    const back = k.L / 2 + 0.02;
                    pos.set(c.x - Math.sin(c.yaw) * back + Math.cos(c.yaw) * lx, ROAD_Y + (bus ? 1.05 : 0.86), c.z - Math.cos(c.yaw) * back - Math.sin(c.yaw) * lx);
                    brakes.setMatrixAt(brakes.count++, mtx.compose(pos, q, scale.set(0.42 * c.brake, 0.26, 1)));
                }
            }
            if (pass === 0) meshes.forEach((m, i) => { m.userData.casters = counts[i]; });
        }
        meshes.forEach((m, i) => {
            m.count = counts[i];
            m.visible = m.count > 0;
            m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = m.geometry.attributes.aCrew.needsUpdate = true;
        });
        contactShadows.visible = contactShadows.count > 0;
        brakes.visible = brakes.count > 0;
        contactShadows.instanceMatrix.needsUpdate = brakes.instanceMatrix.needsUpdate = beams.instanceMatrix.needsUpdate = true;
    }

    return {
        root,
        update,
        footprints,
        cars,
        people,
        mayCross,
        radius: R,
        get parked() { return parkedCount; },
        set onHonk(cb) { onHonk = cb; },
        setNight(k) {
            night = k;
            beams.visible = k > 0.05;
            beamMat.opacity = k * 0.42;
            shadowMat.opacity = 0.72 - k * 0.24;
        }
    };
}

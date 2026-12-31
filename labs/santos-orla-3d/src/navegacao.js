/** O exercício acontece ao largo do Gonzaga e do Boqueirão, fora da rota de
 * navios. A faixa navegável começa depois da arrebentação. Metros e segundos. */
import { PLACES, warpZ, unwarpZ, shoreline } from './config.js';

const clamp = (v, a, b) => Math.max(a, Math.min(v, b));
const depth = (x, off) => warpZ(x, shoreline(x) + off);
const spot = (x, off, name) => ({ x, z: depth(x, off), name, water: true });

export const BASE = spot(PLACES.bandeiras.x, 94, 'Boias do Gonzaga');
export const WEST = -1780, EAST = -440;
export const GATES = [
    spot(BASE.x - 11, 94), spot(BASE.x + 11, 94),
    spot(-1245, 179), spot(-1152, 286), spot(-1035, 323), spot(-950, 362), spot(-1075, 178)
];

export function atSea(x, z) {
    return Number.isFinite(x) && Number.isFinite(z) && x >= WEST && x <= EAST &&
        z >= depth(x, 70) && z <= depth(x, 450);
}

export function survivors() {
    return [spot(-1144, 220, 'Bia · colete amarelo'), spot(-910, 340, 'Tião · sinal vermelho')];
}

// Deslocamento acumulado pela corrente. É função do tempo da missão para
// preservar o rumo do alvo em qualquer taxa de quadros e ao carregar o jogo.
export function drift(crew, time) {
    const t = Math.min(200, time);
    for (let i = 0; i < crew.length; i++) {
        const x = (i ? -910 : -1144) + t * (i ? .38 : .21);
        crew[i].x = x;
        crew[i].z = depth(x, (i ? 340 : 220) + Math.sin(t / 13 + i) * 2 + t * .08);
    }
}

export function launch() {
    return { boat: true, kind: 0, x: BASE.x, z: BASE.z, cz: unwarpZ(BASE.x, BASE.z), y: 0,
        yaw: 1.08, vx: 0, vz: 0, v: 0, steer: 0, roll: 0, pitch: 0, brake: 0, edge: false,
        squall: 0, knock: 0, impact: 0 };
}

/** Leme assistido em baixa velocidade, arrasto quadrático e corrente de través.
 * Cada subpasso avança menos de 27 cm. Uma boia desvia o casco pela tangente.
 * O círculo de segurança de cada náufrago força a parada antes da aproximação. */
export function navigate(b, input, dt, t, crew, count) {
    if (dt <= 0) return;
    const { forward = 0, strafe = 0, jump } = input;
    const sub = Math.ceil(dt * 60);
    const h = dt / sub;
    b.impact = 0;
    b.edge = false;
    b.brake = jump || b.v * forward < 0 ? 1 : 0;
    const ox = b.x, oz = b.z;
    for (let k = 0; k < sub; k++) {
        const speed = Math.abs(b.v);
        b.steer += (strafe - b.steer) * (1 - Math.exp(-6 * h));
        b.yaw -= b.steer * (b.v < -.5 ? -1 : 1) * (1.24 - .034 * speed) * h;
        const drag = (.12 + .018 * speed) * b.v;
        if (jump) b.v = Math.sign(b.v) * Math.max(0, speed - (8 + Math.abs(drag)) * h);
        else {
            const thrust = b.v * forward < 0 ? 7 : forward < 0 ? 2.5 : 5.25;
            b.v = clamp(b.v + h * (forward * thrust - drag), -4, 15);
        }
        const tide = (jump ? .06 : .24) * (b.current ?? b.squall);
        let x = b.x + h * (Math.sin(b.yaw) * b.v + tide);
        let z = b.z + h * (Math.cos(b.yaw) * b.v + tide * Math.sin(t * .55));
        for (let i = 0; i < GATES.length + crew.length; i++) {
            const j = i - GATES.length;
            if (j >= 0 && j < count) continue;
            const other = j < 0 ? GATES[i] : crew[j];
            const dx = x - other.x, dz = z - other.z;
            const radius = j < 0 ? 3.12 : 3.5;
            if (dx * dx + dz * dz >= radius * radius) continue;
            const d = Math.hypot(dx, dz);
            if (speed > 2.6 && b.knock <= 0) {
                b.impact = speed;
                b.knock = 1.5;
            }
            x = other.x + (d ? dx * radius / d : radius);
            z = other.z + (d ? dz * radius / d : 0);
            b.v = 0;
        }
        b.knock = Math.max(0, b.knock - h);
        b.x = clamp(x, WEST, EAST);
        b.z = clamp(z, depth(b.x, 70), depth(b.x, 450));
        if (x !== b.x || z !== b.z) {
            b.edge = true;
            b.v *= .94;
        }
    }
    b.cz = unwarpZ(b.x, b.z);
    b.vx = (b.x - ox) / dt;
    b.vz = (b.z - oz) / dt;
}

export function bearing(b, target) {
    const angle = Math.atan2(target.x - b.x, target.z - b.z) - b.yaw;
    const degrees = Math.round(Math.atan2(Math.sin(angle), Math.cos(angle)) * 180 / Math.PI);
    if (Math.abs(degrees) < 8) return 'Em frente';
    return (degrees > 0 ? '← ' : '→ ') + Math.abs(degrees) + '°';
}

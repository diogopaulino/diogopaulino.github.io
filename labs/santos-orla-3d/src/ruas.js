/**
 * Ruas transversais nos primeiros 115 m atrás da avenida: vagas junto ao meio-fio e árvores do
 * passeio, ao longo dos eixos do mapa (REAL.roads). Ocupação das vagas (58 %) e passo das árvores
 * (13 m) são ESTIMATIVA. Coordenadas reais.
 */
import { REAL } from './orla-real.js';
import { S0, N0, ZONES, CANALS, warpZ } from './config.js';

const WIDTH = { primary: 14, secondary: 11, tertiary: 9, residential: 8 };
const DEPTH = 115;
const SLOT = 6.1;
const TREE = 13;

const hash = (a, b) => {
    const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return v - Math.floor(v);
};

let made = null;
/** { cars: [{x, z, yaw, r}], trees: [{x, z, r}] } da orla inteira, em ordem de x. */
export function sideStreets() {
    if (made) return made;
    const cars = [];
    const trees = [];
    const inCanal = (x) => CANALS.some((c) => Math.abs(x - c.x) < c.width / 2 + 2.4);
    for (const [kind, width] of Object.entries(WIDTH)) {
        for (const road of REAL.roads[kind] || []) {
            const line = Array.isArray(road[2]) ? road[2] : road;
            for (let i = 0; i + 3 < line.length; i += 2) {
                const [ax, az, bx, bz] = [line[i] - S0, line[i + 1] - N0, line[i + 2] - S0, line[i + 3] - N0];
                const len = Math.hypot(bx - ax, bz - az);
                // só as que descem para a praia
                if (len < 8 || Math.abs(bz - az) < len * 0.8) continue;
                const dx = (bx - ax) / len;
                const dz = (bz - az) / len;
                const inside = (x, z, m) => {
                    const front = warpZ(x, ZONES.buildFront);
                    return z < front - m && z > front - DEPTH && !inCanal(x);
                };
                for (const side of [-1, 1]) {
                    for (let t = 4, k = 0; t < len - 4; t += SLOT, k++) {
                        const o = width / 2 - 1.05;
                        const x = ax + dx * t - dz * side * o;
                        const z = az + dz * t + dx * side * o;
                        const r = hash(x, z);
                        if (r < 0.58 && inside(x, z, 9)) cars.push({ x, z, yaw: Math.atan2(dx, dz) + (hash(z, x) < 0.5 ? Math.PI : 0) + (r - 0.3) * 0.05, r: hash(k + x, side) });
                    }
                    for (let t = 7; t < len - 4; t += TREE) {
                        const o = width / 2 + 0.9;
                        const x = ax + dx * t - dz * side * o;
                        const z = az + dz * t + dx * side * o;
                        if (hash(z, x + 3) < 0.72 && inside(x, z, 6)) trees.push({ x, z, r: hash(x, z + 9) });
                    }
                }
            }
        }
    }
    const sort = (list) => list.sort((a, b) => a.x - b.x);
    return made = { cars: sort(cars), trees: sort(trees) };
}

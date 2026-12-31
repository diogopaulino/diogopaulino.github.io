/**
 * Ruas transversais nos primeiros 115 m atrás da avenida: vagas junto ao meio-fio e árvores do
 * passeio, ao longo dos eixos do mapa (REAL.roads). Ocupação das vagas (58 %) e passo das árvores
 * (13 m) são ESTIMATIVA. As das margens dos canais vêm da imagem de satélite (canais.js).
 * Coordenadas reais.
 */
import { REAL } from './orla-real.js';
import { S0, N0, ZONES, CANALS, warpZ, sectorOf } from './config.js';
import { bankTrees, canalDistance } from './canais.js';

const WIDTH = { primary: 14, secondary: 11, tertiary: 9, residential: 8 };
const DEPTH = 115;
const SLOT = 6.1;
const TREE = 13;

const hash = (a, b) => {
    const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return v - Math.floor(v);
};

let made = null;
let across;
/** O passeio, as árvores e as vagas são interrompidos em cada cruzamento.
 * Os segmentos quase paralelos à orla são consultados só ao montar o setor. */
export function crossesRoad(x, z, margin) {
    if (!across) {
        across = [];
        for (const [kind, width] of Object.entries({ ...WIDTH, service: 4 })) {
            for (const road of REAL.roads[kind] || []) {
                const line = Array.isArray(road[2]) ? road[2] : road;
                for (let i = 0; i + 3 < line.length; i += 2) {
                    const ax = line[i] - S0, az = line[i + 1] - N0;
                    const dx = line[i + 2] - line[i], dz = line[i + 3] - line[i + 1];
                    const len = Math.hypot(dx, dz);
                    if (len < 1 || Math.abs(dz) > len * 0.7 || Math.max(az, az + dz) < -200) continue;
                    const s = { ax, az, dx, dz, len, half: width / 2 };
                    const pad = s.half + 2.4; // maior folga, na vaga de carro
                    const last = sectorOf(Math.max(ax, ax + dx) + pad);
                    for (let k = sectorOf(Math.min(ax, ax + dx) - pad); k <= last; k++) (across[k] ||= []).push(s);
                }
            }
        }
    }
    for (const s of across[sectorOf(x)] || []) {
        const dx = x - s.ax, dz = z - s.az, r = s.half + margin;
        if (Math.abs(dx) > Math.abs(s.dx) + r || Math.abs(dz) > Math.abs(s.dz) + r) continue;
        const t = Math.max(0, Math.min(1, (dx * s.dx + dz * s.dz) / (s.len * s.len)));
        if ((dx - t * s.dx) ** 2 + (dz - t * s.dz) ** 2 < r * r) return true;
    }
    return false;
}

/** { cars: [{x, z, yaw, r}], trees: [{x, z, r}] } da orla inteira, em ordem de x. */
export function sideStreets() {
    if (made) return made;
    const cars = [];
    const trees = [];
    const inCanal = (x, z) => CANALS.some((c) => canalDistance(c, x, z) < c.inner / 2 + 2.4);
    const onBank = (x, z) => CANALS.some((c) => canalDistance(c, x, z) < c.inner / 2 + 5);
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
                const inside = (x, z, m, clearance) => {
                    const front = warpZ(x, ZONES.buildFront);
                    return z < front - m && z > front - DEPTH && !inCanal(x, z) && !crossesRoad(x, z, clearance);
                };
                for (const side of [-1, 1]) {
                    for (let t = 4, k = 0; t < len - 4; t += SLOT, k++) {
                        const o = width / 2 - 1.05;
                        const x = ax + dx * t - dz * side * o;
                        const z = az + dz * t + dx * side * o;
                        const r = hash(x, z);
                        if (r < 0.58 && inside(x, z, 9, 2.4)) cars.push({ x, z, yaw: Math.atan2(dx, dz) + (hash(z, x) < 0.5 ? Math.PI : 0) + (r - 0.3) * 0.05, r: hash(k + x, side) });
                    }
                    for (let t = 7; t < len - 4; t += TREE) {
                        const o = width / 2 + 0.9;
                        const x = ax + dx * t - dz * side * o;
                        const z = az + dz * t + dx * side * o;
                        if (hash(z, x + 3) < 0.72 && !onBank(x, z) && inside(x, z, 6, 0.8)) trees.push({ x, z, r: hash(x, z + 9) });
                    }
                }
            }
        }
    }
    trees.push(...bankTrees());
    const sort = (list) => list.sort((a, b) => a.x - b.x);
    return made = { cars: sort(cars), trees: sort(trees) };
}

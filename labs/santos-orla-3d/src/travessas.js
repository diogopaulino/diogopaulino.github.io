/**
 * Transversais. A abertura do passeio usa MOUTHS e o asfalto no interior
 * segue as linhas de REAL.roads desenhadas em far.js. Coordenadas reais.
 * Só seguir segmentos contínuos voltados para o interior, sem saltar para
 * a outra pista de uma avenida dividida nem atravessar canais.
 */
import { REAL } from './orla-real.js';
import { CANALS, N0, S0, WALK_WEST, WALK_EAST, ZONES, warpZ } from './config.js';
import { canalDistance } from './canais.js';

const WIDTH = { primary: 14, secondary: 11, tertiary: 9, residential: 8 };
const LIMIT = 100;
export const TURN_LANE = ZONES.roadN[0] + 5.8;
export const TURN_SPEED = 10; // m/s

// Interseção do eixo de uma rua com o paralelo z, perto do último ponto.
function axis(lines, z, prev) {
    let best = 3;
    let x;
    for (const line of lines) for (let i = 0; i + 3 < line.length; i += 2) {
        const a = line[i + 1] - N0, b = line[i + 3] - N0;
        if (a === b || z < Math.min(a, b) || z > Math.max(a, b)) continue;
        const at = line[i] - S0 + (line[i + 2] - line[i]) * (z - a) / (b - a);
        if (Math.abs(at - prev) < best) {
            best = Math.abs(at - prev);
            x = at;
        }
    }
    return x;
}

function trace([s, name, kind, crossing, , , count, north]) {
    if (!name || count !== 1 || !WIDTH[kind] || crossing === 'sea' || north >= -14) return null;
    const x = s - S0;
    if (x < WALK_WEST + 15 || x > WALK_EAST - 15 || CANALS.some(c => Math.abs(c.x - x) < c.gap / 2 + 5)) return null;
    const z = warpZ(x, ZONES.roadN[0]);
    // Na Imperatriz Leopoldina o contorno do Edifício Estuário ocupa
    // parte do eixo do mapa a partir dos 37 m. Encerrar antes do edifício.
    const limit = name === 'Rua Imperatriz Leopoldina' ? 34 : LIMIT;
    const lines = REAL.roads[kind].filter(r => r[0] === name).map(r => r[2]);
    let prev = { x, z, d: 0 };
    const points = [prev];
    // A boca reta atravessa a calçada e se alinha ao eixo em seguida.
    for (let back = 5; back <= LIMIT; back += 2) {
        const pz = z - back;
        const px = axis(lines, pz, prev.x);
        if (px === undefined || Math.abs(px - prev.x) > (back === 5 ? 2.2 : 1.5) ||
            CANALS.some(c => canalDistance(c, px, pz) < c.inner / 2 + 4)) break;
        const d = prev.d + Math.hypot(px - prev.x, pz - prev.z);
        if (d > limit) break;
        prev = { x: px, z: pz, d };
        points.push(prev);
    }
    return prev.d < 30 ? null : { x, z, name, width: WIDTH[kind], length: prev.d, points, id: Math.round(s * 10) };
}

export const TRAVESSAS = REAL.streets.map(trace).filter(Boolean);

/** Verifica o leito e 2 m de passeio de cada lado, descontando o raio do corpo. */
export function streetAt(x, z, r = 0) {
    for (const street of TRAVESSAS) {
        const { points, width } = street;
        const half = width / 2 + 2 - r;
        if (Math.abs(x - street.x) > 70 || z > street.z + 1 || z < points.at(-1).z + r) continue;
        let i = 1;
        while (i < points.length - 1 && points[i].z > z) i++;
        const a = points[i - 1], b = points[i];
        const t = (z - a.z) / (b.z - a.z);
        const gap = Math.abs(x - a.x - t * (b.x - a.x)) * (a.z - b.z) / (b.d - a.d);
        if (gap < half) return street;
    }
    return null;
}

// Projeção no eixo, com a posição fracionária entre dois vértices. Preserva
// todas as curvas ao percorrer apenas parte de uma transversal.
export function project({ x, z }, street) {
    const pts = street.points;
    let best = Infinity, result;
    for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i];
        const dx = b.x - a.x, dz = b.z - a.z;
        const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
        const px = a.x + dx * t, pz = a.z + dz * t;
        const d = (x - px) ** 2 + (z - pz) ** 2;
        if (d < best) {
            best = d;
            const offset = (-(x - px) * dz + (z - pz) * dx) / (b.d - a.d);
            result = { x: px, z: pz, at: i - 1 + t, d: a.d + (b.d - a.d) * t, offset };
        }
    }
    return result;
}

/** Amostra pelo comprimento da rua. O deslocamento positivo é para a
 * direita de quem segue para o interior. A saída reutiliza a mesma linha. */
export function streetPoint(street, depth, offset = 0, out = {}) {
    const { points } = street;
    let i = 1;
    while (i < points.length - 1 && points[i].d < depth) i++;
    const a = points[i - 1], b = points[i];
    const dx = (b.x - a.x) / (b.d - a.d), dz = (b.z - a.z) / (b.d - a.d);
    out.x = a.x + dx * (depth - a.d) - dz * offset;
    out.z = a.z + dz * (depth - a.d) + dx * offset;
    out.yaw = Math.atan2(dx, dz);
    return out;
}

/** Janela de aproximação na faixa junto aos prédios. */
export function nextStreet(car, range = 36) {
    if (car.dir > 0 || car.kind === 3 || car.street) return null;
    let closest = null;
    for (const street of TRAVESSAS) {
        const gap = car.x - street.x;
        if (gap >= 2 && gap <= range) {
            range = gap;
            closest = street;
        }
    }
    return closest;
}

// Curva de 90 graus tangente à avenida. Ao sair de ré refaz a curva
// inicial. Depois de inverter a frente, a saída segue a mão da avenida.
export function corner(street, outward, radius = 4, cz = ZONES.roadN[0] + 1.23) {
    const dx = outward ? -radius : radius;
    const dz = Math.max(0.9, warpZ(street.x + dx, cz) - street.z);
    return { dx, dz, length: Math.PI * (radius + dz) / 4 };
}

export function streetPose(c, depth, offset, out) {
    if (depth >= 0) streetPoint(c.street, depth, offset, out);
    else {
        const turn = c.corner;
        const a = Math.PI * 0.5 * (1 + depth / turn.length);
        out.x = c.street.x + turn.dx * (1 - Math.sin(a));
        out.z = c.street.z + turn.dz * Math.cos(a);
        out.yaw = Math.atan2(-turn.dx * Math.cos(a), -turn.dz * Math.sin(a));
    }
    if (c.outbound) out.yaw += Math.PI;
    return out;
}

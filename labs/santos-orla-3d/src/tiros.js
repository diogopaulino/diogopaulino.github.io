/**
 * Bala em veículo. A mira entrega o triângulo da carroceria e a máscara do atlas (cars.js).
 * Sem malha, a reta segue o perfil em passos de 4 cm. A busca no interior vai até 2,4 m.
 *
 *   vidro lateral e traseiro  temperado: estoura inteiro no primeiro tiro
 *   para-brisa                laminado: fica no lugar, com o furo e a teia de trincas
 *   quem está dentro          a primeira interseção com os volumes de quem está no banco.
 *                             Pelo vidro é fatal; pela porta fere, e a segunda é fatal
 *   moto                      malha de quem pilota, capacete e moto participam do mesmo raio
 *
 * O estado vai para o shader junto ao amassado, que fica abaixo de 1.
 *   aCrew.y  vidros (6 bits) + 64 × passageiros (3 bits) + 512 × sem vida (4 bits)
 *   aCrew.z  até duas marcas no para-brisa, 8 bits cada: 2·coluna (0 a 15) + 32·linha (0 a 7)
 *            + 1 se houver perfuração. Zero significa sem marca.
 *   aGlass   duas marcas anteriores (16 bits), as 16 janelas laterais de ônibus
 *            e 4 pares de deslocamentos de 4 bits para pôr o furo no ponto fino do contato
 */
import { BUS, FROTA, twoWheels } from './frota.js';

export const FRONT = 1, REAR = 2;
/** Lateral: 4 e 8 à esquerda (frente e trás), 16 e 32 à direita. */
export function sidePane(w, u, kind) {
    // Centros das oito seções do ônibus no atlas, de −5,07 m a 5,01 m.
    if (kind === BUS) {
        const bay = Math.min(7, Math.max(0, Math.round((u + 5.07) / 1.44)));
        return 4 << (bay + (w > 0 ? 0 : 8));
    }
    // O esportivo só tem duas portas: a coluna central fica atrás do banco.
    const front = u > (FROTA[kind]?.id === 'esportivo' ? -.46 : 0);
    return (w > 0 ? 4 : 16) * (front ? 1 : 2);
}
export const doorGlass = (c, side) => !twoWheels(c) && FROTA[c.kind]?.id !== 'conversivel' && !(c.panes & sidePane(side, c.kind === BUS ? 4.95 : .3, c.kind));

const STEP = 0.04, DEEP = 2.4;
const frac = (v) => v - Math.floor(v);

/** Passageiros do carro: o da frente em 42% e cada lugar de trás em 14% dos casos. */
export function seats(c) {
    if (!c.crew || twoWheels(c)) return 0;
    const r = (n) => frac(Math.sin(n * 91.7 + c.crew * 437.3) * 4375.85);
    if (c.kind === BUS) {
        // A máscara é calculada só uma vez por tripulação e compartilhada
        // com o shader. Diferenças de precisão do seno não mudam os bancos.
        if (c.busSeed !== c.crew) {
            c.busSeed = c.crew;
            let mask = 0;
            for (let i = 0; i < 24; i++) {
                if (r((i % 12) - 7 + (i < 12 ? 40 : -40)) < .64) mask |= 1 << i;
            }
            c.busSeats = mask;
        }
        return c.busSeats & ~(c.left || 0);
    }
    if (c.kind === 5 || c.kind === 6) return Number(r(2) < .42) & ~(c.left || 0);
    return ((r(2) < 0.42 ? 1 : 0) | (r(7) < 0.14 ? 2 : 0) | (r(8) < 0.14 ? 4 : 0)) & ~(c.left || 0);
}

/** O que muda num carro baleado, para ele continuar igual ao trocar de lista. */
export function scars(from, to) {
    for (const k of ['panes', 'holes', 'holeOffsets', 'faults', 'dead', 'left', 'wound']) to[k] = from[k] || 0;
    to.punctures = from.punctures || null;
    to.burst = 0;
    return to;
}

const dent = (v) => Math.min(0.97, v || 0);
export const packFront = (c, riders) => dent(c.frontDent) + (c.panes & 63) + 64 * (riders & 7) + 512 * (c.dead & 15);
export const packRear = (c) => dent(c.rearDent) + (c.holes & 65535);

// O salão tem duas colunas de doze fileiras, separadas por um corredor.
// O índice zero é reservado ao motorista em todas as carrocerias.
const SALON = [[.64, 1.72, 4.87]];
for (const side of [1, -1]) for (let row = -7; row < 5; row++) SALON.push([side * .86, 1.54, (row + .5) * .8]);

/** Assentos no referencial do carro: [w, y do tronco, u]. O motorista é o primeiro. */
export function places(body, kind) {
    if (kind === 'bus') return SALON;
    const lift = body.belt > 1 ? 0.17 : body.roof < 1.35 ? -0.12 : 0;
    return [[0.355, 0.87 + lift, 0.166], [-0.355, 0.87 + lift, 0.166], [0.355, 0.87 + lift, -0.79], [-0.355, 0.87 + lift, -0.79]];
}

// Distância ao primeiro ponto de um elipsoide. Comparar o ponto de entrada
// (não o centro) evita escolher o banco de trás antes do da frente.
function volume(o, d, x, y, z, w, h, l) {
    const px = (o[0] - x) / w, py = (o[1] - y) / h, pz = (o[2] - z) / l;
    const dx = d[0] / w, dy = d[1] / h, dz = d[2] / l;
    const a = dx * dx + dy * dy + dz * dz;
    const b = px * dx + py * dy + pz * dz;
    const c = px * px + py * py + pz * pz - 1;
    if (c <= 0) return 0;
    const det = b * b - a * c;
    return b < 0 && det >= 0 ? (-b - Math.sqrt(det)) / a : Infinity;
}

export function occupant(c, body, o, d, riders, max = DEEP) {
    let victim = -1, head = false, distance = max;
    if (twoWheels(c)) {
        if (!c.crew || c.deployed || c.dead & 1) return null;
        const [y, u] = body.seat;
        const bend = body.lean || 0;
        const trunk = volume(o, d, 0, y + .36, u + .38 * Math.sin(bend), .205, .295, .17);
        const helmet = volume(o, d, 0, y + .08 + .66 * Math.cos(bend), u + .68 * Math.sin(bend), .17, .175, .185);
        if (Math.min(trunk, helmet) >= max) return null;
        return { victim: 0, head: helmet < trunk, distance: Math.min(trunk, helmet) };
    }
    const spots = places(body, c.kind === BUS ? 'bus' : '');
    for (let i = 0; i < spots.length; i++) {
        const here = i ? riders & (1 << (i - 1)) : c.crew;
        if (!here || c.dead & (1 << i)) continue;
        // Feridos se encolhem no banco (mesmo deslocamento da cabine).
        const [x, height, offset] = spots[i];
        const hurt = c.wound & (1 << i) && (c.kind !== BUS || i === 0);
        const y = height - (hurt ? .08 : 0), z = offset + (hurt ? .07 : 0);
        const torso = volume(o, d, x, y, z, .208, .252, .163);
        const skull = volume(o, d, x, y + .31, z + .04, .112, .142, .122);
        const enter = Math.min(skull, torso);
        if (enter >= distance) continue;
        distance = enter;
        head = skull < torso;
        victim = i;
    }
    return victim < 0 ? null : { victim, head, distance };
}

// Doze marcas independentes, em coordenadas da peça antes da deformação.
// Substituir a lista, em vez de mutá-la, conserva a gravação e permite à GPU
// reaproveitar a mesma linha de textura se a lista não mudou.
export const PUNCTURES = 12;
export function puncture(c, at, material = 1) {
    // Bits 0–3: pneus, 4–7: luzes. Cada grupo começa pela frente,
    // esquerda e direita. O dano funcional permanece mesmo na 13ª marca.
    if (material === 2 || material === 3) {
        const side = twoWheels(c) ? 3 : at[0] > 0 ? 1 : 2;
        c.faults |= side << ((at[2] > 0 ? 0 : 2) + (material === 2 ? 0 : 4));
    }
    const old = c.punctures || [];
    for (let i = 0; i < old.length; i += 4) {
        if ((old[i] - at[0]) ** 2 + (old[i + 1] - at[1]) ** 2 + (old[i + 2] - at[2]) ** 2 < .009 ** 2) return false;
    }
    c.punctures = [at[0], at[1], at[2], material, ...old.slice(0, 4 * (PUNCTURES - 1))];
    return true;
}
export function validPunctures(values) {
    return values === undefined || Array.isArray(values) && values.length <= PUNCTURES * 4 && values.length % 4 === 0 &&
        values.every((v, i) => i % 4 === 3 ? Number.isInteger(v) && v >= 1 && v <= 4 : Number.isFinite(v) && Math.abs(v) < 7);
}

/**
 * @param c veículo · `body` medidas de cars.js · `top(u)` altura da carroceria
 * @returns {{at: number[], pane: number, victim: number, head: boolean} | null}
 */
export function trace(c, body, top, point, dir, riders = seats(c), surface = null) {
    const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw);
    const x = point.x - c.x, z = point.z - c.z;
    const o = [x * cs - z * sn, point.y - (c.y ?? 0), x * sn + z * cs];
    const d = [dir.x * cs - dir.z * sn, dir.y, dir.x * sn + dir.z * cs];
    const magnitude = Math.hypot(...d);
    if (!magnitude) return null;
    for (let i = 0; i < 3; i++) d[i] /= magnitude;
    if (surface || twoWheels(c)) {
        const at = surface?.at ?? o;
        const struck = surface?.contact === undefined
            ? occupant(c, body, at, surface?.dir ?? d, riders, surface ? DEEP : Infinity)
            : surface.contact;
        return { at, pane: surface?.pane ?? 0, victim: struck?.victim ?? -1, head: !!struck?.head };
    }
    const bus = body.L > 9, half = body.W / 2;
    const wide = (y) => half * (y > body.belt ? 1 - (bus ? 0.04 : 0.24) * (y - body.belt) / (body.roof - body.belt) : 1);
    const inside = (p) => p[1] > body.ground && p[1] < top(p[2]) && Math.abs(p[0]) < wide(p[1]) && Math.abs(p[2]) < body.L / 2;
    const p = [...o];
    let gone = 0;
    while (!inside(p) && gone < 7) {
        gone += STEP;
        for (let i = 0; i < 3; i++) p[i] = o[i] + d[i] * gone;
    }
    if (gone >= 7) return null;
    const glassy = p[1] > body.belt + 0.03 && p[1] < (bus ? 2.55 : body.roof - 0.06);
    // Entrou pela lateral se um passo atrás ela já estava fora da largura.
    const side = Math.abs(p[0] - d[0] * STEP) >= wide(p[1]) - 0.005;
    let pane = 0;
    if (glassy && !body.open) {
        if (side) pane = sidePane(p[0], p[2], c.kind);
        else if (bus ? p[2] > 5.8 : p[2] > 0.1 && p[2] < 0.56 * body.L / 2) pane = FRONT;
        else if (p[2] < -0.3 * body.L / 2) pane = REAR;
    } else if (glassy && p[2] > 0 && !side) pane = FRONT;
    if (pane === FRONT && d[2] > 0 || pane === REAR && d[2] < 0) pane = 0;
    const struck = occupant(c, body, p, d, riders);
    return { at: p, pane, victim: struck?.victim ?? -1, head: !!struck?.head };
}

// Quatro centros de fratura por para-brisa em ordem de chegada. Pancada de chapa
// não apaga o furo existente no mesmo ponto e o mesmo vão não estoura duas vezes.
function laminate(c, x, y, pierced) {
    const col = Math.round(x), row = Math.min(7, Math.round(y));
    const cell = 2 * col + 32 * row;
    const code = cell + Number(pierced);
    // Cada desvio vai de −7 a 7. Zero preserva a posição de uma partida antiga.
    const dx = Math.round((x - col) * 14), dy = Math.round((y - row) * 14);
    const offset = (dx & 15) | ((dy & 15) << 4);
    const holes = c.holes || 0, offsets = holes ? c.holeOffsets || 0 : 0;
    for (let shift = 0; shift < 32; shift += 8) {
        const old = (holes >>> shift) & 255;
        if (!old) break;
        if (pierced && (old & 1)) {
            // Só passa livre se tocar o furo, inclusive na divisão entre duas células.
            const extra = offsets >>> shift;
            const cx = 14 * (((old >> 1) & 15) - col) + ((extra << 28) >> 28) - dx;
            const cy = 14 * ((old >> 5) - row) + ((extra << 24) >> 28) - dy;
            if (cx * cx + cy * cy <= 2) return false;
            continue;
        }
        if ((old & 254) !== cell) continue;
        if (!pierced) return false;
        c.holes = (holes | (1 << shift)) >>> 0;
        c.holeOffsets = ((offsets & ~(255 << shift)) | (offset << shift)) >>> 0;
        return true;
    }
    c.holes = ((holes << 8) | code) >>> 0;
    c.holeOffsets = ((offsets << 8) | offset) >>> 0;
    return true;
}

/** Marca o vidro. Devolve 'estoura', 'trinca' ou '' (vão ou furo já aberto). */
export function crack(c, hit, body) {
    if (!hit?.pane) return '';
    const had = (c.panes || 0) & hit.pane;
    c.panes = (c.panes || 0) | hit.pane;
    if (hit.pane !== FRONT) return had ? '' : 'estoura';
    const bus = body.L > 9, tall = bus ? 1.3 : 0.6;
    const col = Math.max(0, Math.min(15, (hit.at[0] / (bus ? 2.52 : 1.82) + 0.5) * 15));
    const row = Math.max(-.5, Math.min(7.5, (hit.at[1] - body.belt) / tall * 7));
    return laminate(c, col, row, true) ? 'trinca' : '';
}

/**
 * Em choque forte a variação de velocidade normal (impulso/massa, m/s) de cada veículo
 * decide o dano. A lateral temperada cede antes do para-brisa laminado. A trinca segue
 * o lado da pancada, sem perfuração nem outro estouro ao bater no mesmo vão.
 */
export function crashGlass(c, dx, dz, delta) {
    if (delta < 6 || twoWheels(c)) return;
    const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw);
    const u = dx * sn + dz * cs, w = dx * cs - dz * sn;
    const side = Math.abs(w) * c.len > Math.abs(u) * c.wid;
    const pane = side ? sidePane(w, u, c.kind) : u > 0 ? FRONT : REAR;
    if ((pane !== FRONT && (c.panes & pane)) || (!side && delta < 8)) return;
    if (pane !== FRONT && FROTA[c.kind]?.id === 'conversivel') return;
    if (pane === FRONT) {
        const col = Math.max(3, Math.min(12, Math.round((w / (c.kind === BUS ? 2.52 : 1.82) + 0.5) * 15)));
        if (!laminate(c, col, delta > 14 ? 4 : 3, false)) return;
    }
    c.panes |= pane;
    c.burst |= pane;
}

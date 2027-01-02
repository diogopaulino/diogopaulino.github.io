/**
 * Bala em veículo. A mira entrega o ponto na caixa que envolve o carro; daqui em diante a reta
 * segue no referencial dele (u à frente, w à esquerda, y do chão), em passos de 4 cm, até tocar a
 * carroceria e depois até 2,4 m dentro dela.
 *
 *   vidro lateral e traseiro  temperado: estoura inteiro no primeiro tiro
 *   para-brisa                laminado: fica no lugar, com o furo e a teia de trincas
 *   quem está dentro          tronco (esfera de 0,23 m) ou cabeça (0,13 m) no caminho da bala.
 *                             Pelo vidro é fatal; pela porta fere, e a segunda é fatal
 *   moto                      sem lataria na frente: qualquer tiro em quem pilota derruba
 *
 * O estado vai para o shader em dois números (cars.js), somados ao amassado, que fica abaixo de 1.
 *   aCrew.y  vidros (6 bits) + 64 × passageiros (3 bits) + 512 × sem vida (4 bits)
 *   aCrew.z  até duas marcas no para-brisa, 8 bits cada: 2·coluna (0 a 15) + 32·linha (0 a 7)
 *            + 1 se houver perfuração. Zero significa sem marca.
 */
import { BUS, FROTA, twoWheels } from './frota.js';

export const FRONT = 1, REAR = 2;
/** Lateral: 4 e 8 à esquerda (frente e trás), 16 e 32 à direita. */
export const sidePane = (w, u) => (w > 0 ? 4 : 16) * (u > 0 ? 1 : 2);
export const doorGlass = (c, side) => !twoWheels(c) && FROTA[c.kind]?.id !== 'conversivel' && !(c.panes & sidePane(side, 1));

const TRUNK = 0.23, SKULL = 0.13, STEP = 0.04, DEEP = 2.4;
const frac = (v) => v - Math.floor(v);

/** Passageiros do carro: o da frente em 42% e cada lugar de trás em 14% dos casos. */
export function seats(c) {
    if (!c.crew || twoWheels(c)) return 0;
    const r = (n) => frac(Math.sin(n * 91.7 + c.crew * 437.3) * 4375.85);
    return ((r(2) < 0.42 ? 1 : 0) | (r(7) < 0.14 ? 2 : 0) | (r(8) < 0.14 ? 4 : 0)) & ~(c.left || 0);
}

/** O que muda num carro baleado, para ele continuar igual ao trocar de lista. */
export function scars(from, to) {
    for (const k of ['panes', 'holes', 'dead', 'left', 'wound']) to[k] = from[k] || 0;
    to.burst = 0;
    return to;
}

const dent = (v) => Math.min(0.97, v || 0);
export const packFront = (c, riders) => dent(c.frontDent) + (c.panes || 0) + 64 * riders + 512 * (c.dead || 0);
export const packRear = (c) => dent(c.rearDent) + (c.holes || 0);

/** Assentos no referencial do carro: [w, y do tronco, u]. O motorista é o primeiro. */
export function places(body, kind) {
    if (kind === 'bus') return [[0.64, 1.72, 4.87]];
    const lift = body.belt > 1 ? 0.17 : body.roof < 1.35 ? -0.12 : 0;
    return [[0.355, 0.87 + lift, 0.166], [-0.355, 0.87 + lift, 0.166], [0.355, 0.87 + lift, -0.79], [-0.355, 0.87 + lift, -0.79]];
}

/** Distância² entre a reta que passa por `o` na direção `d` e o ponto `p`. */
function off(o, d, p) {
    const x = p[0] - o[0], y = p[1] - o[1], z = p[2] - o[2];
    const t = Math.max(0, x * d[0] + y * d[1] + z * d[2]);
    return (x - t * d[0]) ** 2 + (y - t * d[1]) ** 2 + (z - t * d[2]) ** 2;
}

/**
 * @param c veículo · `body` medidas de cars.js · `top(u)` altura da carroceria
 * @returns {{at: number[], pane: number, victim: number, head: boolean} | null}
 */
export function trace(c, body, top, point, dir, riders = seats(c)) {
    const sn = Math.sin(c.yaw), cs = Math.cos(c.yaw);
    const x = point.x - c.x, z = point.z - c.z;
    const o = [x * cs - z * sn, point.y - (c.y ?? 0), x * sn + z * cs];
    const d = [dir.x * cs - dir.z * sn, dir.y, dir.x * sn + dir.z * cs];
    if (twoWheels(c)) {
        const [y, u] = body.seat;
        const trunk = off(o, d, [0, y + 0.38, u + 0.1]), head = off(o, d, [0, y + 0.78, u + 0.22]);
        const hit = c.crew && !c.deployed && (trunk < 0.3 ** 2 || head < 0.17 ** 2);
        return { at: o, pane: 0, victim: hit ? 0 : -1, head: head < 0.17 ** 2 };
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
        if (side) pane = sidePane(p[0], p[2]);
        else if (bus ? p[2] > 5.8 : p[2] > 0.1 && p[2] < 0.56 * body.L / 2) pane = FRONT;
        else if (p[2] < -0.3 * body.L / 2) pane = REAR;
    } else if (glassy && p[2] > 0 && !side) pane = FRONT;
    if (pane === FRONT && d[2] > 0 || pane === REAR && d[2] < 0) pane = 0;
    let victim = -1, head = false, near = DEEP;
    places(body, bus ? 'bus' : '').forEach((s, i) => {
        const here = i ? riders & (1 << (i - 1)) : c.crew;
        if (!here || (c.dead || 0) & (1 << i)) return;
        const skull = off(p, d, [s[0], s[1] + 0.34, s[2] + 0.04]) < SKULL ** 2;
        if (!skull && off(p, d, s) > TRUNK ** 2) return;
        const far = Math.hypot(s[0] - p[0], s[1] - p[1], s[2] - p[2]);
        if (far >= near) return;
        near = far;
        victim = i;
        head = skull;
    });
    return { at: p, pane, victim, head };
}

/** Marca o vidro. Devolve 'estoura', 'trinca' ou '' (já não havia vidro). */
export function crack(c, hit, body) {
    if (!hit?.pane) return '';
    const had = (c.panes || 0) & hit.pane;
    c.panes = (c.panes || 0) | hit.pane;
    if (hit.pane !== FRONT) return had ? '' : 'estoura';
    const bus = body.L > 9, tall = bus ? 1.3 : 0.6;
    const col = Math.max(0, Math.min(15, Math.round((hit.at[0] / (bus ? 2.52 : 1.82) + 0.5) * 15)));
    const row = Math.max(0, Math.min(7, Math.round((hit.at[1] - body.belt) / tall * 7)));
    const hole = 1 + 2 * col + 32 * row;
    c.holes = ((c.holes & 255) << 8) | hole;
    return 'trinca';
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
    const pane = side ? sidePane(w, u) : u > 0 ? FRONT : REAR;
    if (c.panes & pane || (!side && delta < 8)) return;
    if (pane !== FRONT && FROTA[c.kind]?.id === 'conversivel') return;
    if (pane === FRONT) {
        const col = Math.max(3, Math.min(12, Math.round((w / (c.kind === BUS ? 2.52 : 1.82) + 0.5) * 15)));
        c.holes = 2 * col + 32 * 3;
    }
    c.panes |= pane;
    c.burst = pane;
}

/** Coordenadas do balcão em metros reais. A inclinação da orla não estica o passo da fila. */
import { warpZ } from './config.js';

function local(c, x, z) {
    const s = Math.sin(c.ry || 0), k = Math.cos(c.ry || 0);
    return { x: c.x + x * k + z * s, z: warpZ(c.x, c.z) - x * s + z * k };
}

export function vendorAt(c) {
    if (c.sells === 'bebida') return local(c, -.34, -1.06);
    // Fora do cartaz de sabores, da haste central e do botijão do pastel.
    return local(c, c.sells === 'sorvete' ? .35 : -.27, -.87);
}

export function tentAt(t) {
    return local(t, -1.2, -t.len / 2 + 1.62);
}

export const closed = t => t.broken || t.counterDown || t.roofDown || t.freezerDown;

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function clear(a, b, open) {
    const n = Math.ceil(distance(a, b) / .24);
    for (let i = 1; i <= n; i++) {
        if (!open(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n)) return false;
    }
    return true;
}

/**
 * Procura uma fila que caiba entre o cartaz, a mureta e as mesas. Depois de
 * retirar o pedido, cada cliente libera a frente e vai comer ao lado. Os
 * pontos de saída mais distantes são ocupados primeiro para evitar cruzamentos.
 */
export function planLine(cart, seed, open) {
    const pastel = cart.sells === 'pastel';
    if (!pastel && (seed % 5 || cart.sells === 'bebida')) return null;
    const count = pastel ? 3 + seed % 3 : 2;
    const side = seed & 1 ? 1 : -1;
    for (let n = count; n >= 2; n--) {
        for (const slope of [.49 * side, -.49 * side, .86, -.86, 0]) {
            const line = [], exits = [];
            const rise = Math.sqrt(1 - slope ** 2);
            for (let i = 0; i < n; i++) {
                const u = .88 * i, wiggle = i ? .09 * Math.sin(i * 4 + seed) : 0;
                line.push(local(cart, .17 + slope * u + wiggle, .99 + rise * u));
                exits.push(local(cart, 1.28 + (n - i - 1) * .78, .97 - .11 * (n - i - 1)));
            }
            if (!open(line[0].x, line[0].z) || !clear(line[0], exits[0], open)) continue;
            if (line.some((p, i) => i && (!clear(line[i - 1], p, open) || exits.some(e => distance(p, e) < .72)))) continue;
            const people = line.map((p, i) => ({
                ...p, i, target: i, yaw: Math.atan2(cart.x - p.x, warpZ(cart.x, cart.z) - p.z), pace: 0
            }));
            return { cart, line, exits, people, done: 0, wait: 7 + seed % 7 };
        }
    }
    return null;
}

/** Tempo próprio da fila. Uma fila fora da câmera não avança durante uma pausa no atendimento. */
export function advanceLine(q, dt, player) {
    const { people, line, exits } = q;
    if (!(dt > 0)) return;
    const first = people[q.done];
    if (first && distance(first, line[0]) < .01 &&
        (!q.done || distance(people[q.done - 1], exits[q.done - 1]) < .01) && (q.wait -= dt) <= 0) {
        q.wait = 10 + (q.done * 7 + people.length) % 6;
        people[q.done++].target = -1;
    }
    for (const p of people) {
        const out = p.target < 0;
        const next = out ? exits[p.i] : line[p.target];
        const dx = next.x - p.x, dz = next.z - p.z, d = Math.hypot(dx, dz);
        const ahead = people[p.i - 1];
        let yaw = p.yaw;
        p.pace = 0;
        if (d > .001) {
            yaw = Math.atan2(dx, dz);
            const step = Math.min(d, dt * (out ? 1.12 : .83));
            const x = p.x + dx * step / d, z = p.z + dz * step / d;
            // Não empurrar o jogador parado nem atravessar o freguês à frente.
            if ((!player || Math.hypot(player.x - x, player.z - z) >= .57) &&
                (!ahead || Math.hypot(ahead.x - x, ahead.z - z) >= .64)) {
                p.x = x;
                p.z = z;
                p.pace = step / dt;
            }
        } else if (!out && p.target > p.i - q.done && distance(ahead, next) > .73) {
            p.target--;
        } else {
            const look = out ? line[1] : line[Math.max(0, p.target - 1)];
            yaw = out || p.target ? Math.atan2(look.x - p.x, look.z - p.z) : (q.cart.ry || 0) + Math.PI;
        }
        const angle = yaw - p.yaw;
        p.yaw += Math.atan2(Math.sin(angle), Math.cos(angle)) * (1 - Math.exp(-10 * dt));
    }
}

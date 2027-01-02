/**
 * Ocupação estimada de um dia de verão. As tendas de clube e os pontos
 * cadastrados continuam em props.js. Aqui só entram grupos temporários.
 */
import { seeded, smoothstep } from '../../shared/gfx/core.js';
import { bandScale, groundY, hasSand, sandWidth, unwarpZ, warpZ, worldShore } from './config.js';

// Fração de grupos presentes. Um mesmo grupo mantém o seu sorteio para não
// trocar de rosto quando passa uma nuvem. A noite e a chuva reduzem a lotação
// por fatores independentes. Comerciantes seguem o horário de seus carrinhos.
export function beachAttendance(hour, night, rain) {
    const h = ((hour % 24) + 24) % 24;
    const sun = smoothstep(5.3, 10.5, h) * (1 - smoothstep(16.2, 19.4, h));
    return sun * (1 - smoothstep(.04, .6, night)) * (1 - .87 * smoothstep(.12, .94, rain));
}

/**
 * Cada gazebo recebe três cadeiras em leque com a frente livre.
 * Na praia larga as famílias se concentram entre 14 e 78 m da água.
 * Distâncias e afastamento da costa em metros reais, não no corte retificado.
 * A semente é independente da que produz o mobiliário já salvo nas partidas.
 */
export function summerCamps(west, east, room, spots, carts, quality) {
    const rand = seeded(0x3c7b ^ Math.floor(west * 197));
    const result = [];
    const length = east - west;
    const density = quality === 'low' ? .48 : quality === 'medium' ? .64 : .77;
    const target = Math.round(length * density);
    const gazebos = Math.round(length / 21);
    const used = spots.map(p => ({ x: p.x, z: warpZ(p.x, p.z), r: p.r || 1.8 }));
    for (const p of carts) used.push({ x: p.x, z: warpZ(p.x, p.z), r: 2.5 });
    // Células de 8 m permitem consultar só o anel vizinho.
    const grid = new Map(), cell = (x, z) => (x + 2048) * 256 + z;
    const reserve = p => {
        const key = cell(Math.floor(p.x / 8), Math.floor(p.z / 8));
        if (!grid.has(key)) grid.set(key, []);
        grid.get(key).push(p);
    };
    used.forEach(reserve);
    function free(x, z, r) {
        const cx = Math.floor(x / 8), cz = Math.floor(z / 8);
        for (let u = cx - 1; u <= cx + 1; u++) for (let v = cz - 1; v <= cz + 1; v++) {
            const near = grid.get(cell(u, v));
            if (!near) continue;
            for (const p of near) if ((x - p.x) ** 2 + (z - p.z) ** 2 < (r + p.r) ** 2) return false;
        }
        return true;
    }
    for (let attempt = 0; attempt < target * 6 && result.length < target; attempt++) {
        const tent = result.length < gazebos && attempt < gazebos * 9;
        const radius = tent ? 2.68 : 1.72;
        const x = west + 4 + rand() * (length - 8);
        const width = sandWidth(x);
        if (!hasSand(x) || width < (tent ? 55 : 34)) continue;
        const water = worldShore(x);
        const far = Math.min(width - 9, rand() < .16 ? width : 78);
        const zr = water - 14 - (far - 14) * rand() ** 1.45;
        const z = unwarpZ(x, zr);
        if (bandScale(x, z) < .2 || !room(x, z) || !free(x, zr, radius)) continue;
        const valid = (px, pz) => room(px, unwarpZ(px, pz)) && pz < worldShore(px) - 11;
        if (!valid(x - radius, zr) || !valid(x + radius, zr) || !valid(x, zr + radius) || !valid(x, zr - radius)) continue;
        reserve({ x, z: zr, r: radius });
        const ry = (rand() - .5) * .8;
        const pos = (dx, dz) => {
            const px = x + dx * Math.cos(ry) + dz * Math.sin(ry);
            const pz = unwarpZ(px, zr + dz * Math.cos(ry) - dx * Math.sin(ry));
            return { x: px, y: groundY(px, pz), z: pz };
        };
        const n = tent ? 3 : rand() < .52 ? 2 : 1;
        const chairs = [];
        for (let i = 0; i < n; i++) {
            const side = i - (n - 1) / 2;
            const dx = side * .96 + (rand() - .5) * .11;
            const dz = tent ? .2 - .55 * Math.abs(side) : .68 + rand() * .15;
            chairs.push({ ...pos(dx, dz), ry: ry - side * .62 + (rand() - .5) * .34, lead: i === 0 });
        }
        const box = tent || rand() < .3 ? { ...pos(tent ? -.58 : -.62, tent ? .8 : -.28), ry } : null;
        result.push({ x, z, y: groundY(x, z), ry, tent, radius, chairs, box, hue: rand(), style: rand() });
    }
    return result;
}

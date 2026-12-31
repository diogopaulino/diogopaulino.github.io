/**
 * Canais 1–7 dentro da cidade, da avenida da praia até onde vai o levantamento (~500 m).
 *
 * Do mapa (orla-real.js): eixo de cada canal e os trechos cobertos. Onde uma rua do mapa cruza
 * o canal sem trecho coberto registrado, entra uma ponte da largura da rua (+1,3 m por lado).
 * Da imagem de satélite: largura da água (config.js) e lugar das árvores das margens.
 * ESTIMATIVA: nível da água (1,25 m abaixo da rua), espécie das árvores e desenho do
 * guarda-corpo, igual ao do trecho do jardim.
 *
 *   x(z) = c.x·(1 − s) + eixo(z)·s,  s = smoothstep((fundo da calçada − z) / 25 m)
 *
 * A calha sai alinhada à ponte da avenida e encontra o eixo do mapa em 25 m. O piso da cidade
 * (quadras, passeios, ruas e a cidade pintada) é recortado no vão aberto. Aqui só o traçado;
 * o recorte, as paredes, a água e as pontes ficam em calha.js. Coordenadas reais, z crescente para o mar.
 */
import { CANALS, N0, S0, ZONES, warpZ } from './config.js';
import { REAL } from './orla-real.js';

const STEP = 4;
const ROAD_HALF = { primary: 7, secondary: 5.5, tertiary: 4.5, residential: 4, service: 2 };

export const smooth = (t) => (t = Math.min(1, Math.max(0, t))) * t * (3 - 2 * t);
export const frontOf = (c) => warpZ(c.x, ZONES.cityWalk[0]);
export const endOf = (c) => c.line[1] - N0;

/** Eixo do mapa em z, com as quinas do levantamento arredondadas em 10 m. */
function axis(c, z) {
    const at = (n) => {
        const l = c.line;
        let i = 0;
        while (i + 5 < l.length && n > l[i + 3]) i += 2;
        return l[i] - S0 + (l[i + 2] - l[i]) * (n - l[i + 1]) / (l[i + 3] - l[i + 1]);
    };
    let x = 0;
    for (let k = -2; k <= 2; k++) x += at(z + N0 + k * 2.5) / 5;
    return x;
}

/** x do eixo do canal em z. Da avenida para o mar o canal é reto, em c.x. */
export function canalX(c, z) {
    const s = smooth((frontOf(c) - z) / 25);
    return s ? c.x + (axis(c, Math.max(z, endOf(c))) - c.x) * s : c.x;
}

/** Meia largura da água em z; funil de 6 m junto à avenida, até a largura do jardim. */
export const halfAt = (c, z) => (c.inner + (c.width - c.inner) * smooth((z - frontOf(c) + 6) / 6)) / 2;

/** Afastamento perpendicular de (x, z) ao eixo do canal. */
export function canalDistance(c, x, z) {
    const slope = (canalX(c, z + 1) - canalX(c, z - 1)) / 2;
    return Math.abs(x - canalX(c, z)) / Math.hypot(1, slope);
}

const spans = new Map();
/** Trechos a céu aberto do lado da cidade: [[z0, z1], …], z0 < z1, do fundo para a avenida. */
export function openSpans(c) {
    if (spans.has(c.id)) return spans.get(c.id);
    const front = frontOf(c);
    const cover = c.covered.map(([a, b]) => [a - N0, b - N0]);
    for (const [kind, half] of Object.entries(ROAD_HALF)) {
        for (const road of REAL.roads[kind] || []) {
            const line = Array.isArray(road[2]) ? road[2] : road;
            for (let i = 0; i + 3 < line.length; i += 2) {
                const ax = line[i] - S0, az = line[i + 1] - N0, bx = line[i + 2] - S0, bz = line[i + 3] - N0;
                if (Math.max(az, bz) < endOf(c) || Math.min(az, bz) > front || Math.abs(bz - az) > Math.abs(bx - ax)) continue;
                const da = ax - canalX(c, az), db = bx - canalX(c, bz);
                if (da * db > 0) continue;
                const z = az + (bz - az) * da / (da - db || 1);
                const r = (half + 1.3) / Math.max(0.6, Math.abs(bx - ax) / Math.hypot(bx - ax, bz - az));
                cover.push([z - r, z + r]);
            }
        }
    }
    cover.sort((a, b) => a[0] - b[0]);
    const open = [];
    let z = endOf(c);
    for (const [a, b] of [...cover, [front, front]]) {
        // cobertura encostada na avenida é a própria ponte dela, que termina no fundo da calçada
        const end = a > front - 12 ? front : a;
        if (end - z > 6) open.push([z, end]);
        z = Math.max(z, b);
        if (end === front) break;
    }
    spans.set(c.id, open);
    return open;
}

/** Seções { x, z, h, nx, nz } da calha entre z0 e z1; h = meia largura, (nx, nz) aponta para leste. */
export function stations(c, z0, z1) {
    const n = Math.max(1, Math.ceil((z1 - z0) / STEP));
    return Array.from({ length: n + 1 }, (_, i) => {
        const z = z0 + (z1 - z0) * i / n;
        const slope = (canalX(c, z + 0.5) - canalX(c, z - 0.5));
        const l = Math.hypot(1, slope);
        return { x: canalX(c, z), z, h: halfAt(c, z), nx: 1 / l, nz: -slope / l };
    });
}

/** Contorno [x, z, …] do vão aberto com `margin` além da água, para o mapa de ocupação. */
export function canalRings(c, margin) {
    return openSpans(c).map(([z0, z1]) => {
        const list = stations(c, z0, z1);
        const side = (s) => list.map((p) => [p.x + p.nx * (p.h + margin) * s, p.z + p.nz * (p.h + margin) * s]);
        return [...side(-1), ...side(1).reverse()].flat();
    });
}


/**
 * Nenhum prédio cobre o canal nem a avenida dele. O retângulo aproximado do mapa às vezes avança
 * (planta em L, copa de árvore lida como telhado): recorta o lado que invade o recuo `free`.
 *
 *   u = eixo da largura, v = eixo da profundidade; vale o corte que preserva mais área
 *
 * Quando não sobra um prédio (menos de 5 m ou de 40 % da planta) devolve false; se ele está
 * cadastrado no OpenStreetMap, recua inteiro em vez de sumir.
 */
export function clearCanal(b) {
    const cs = Math.cos(b.ry), sn = Math.sin(b.ry);
    const reach = Math.hypot(b.w, b.d) / 2;
    for (const c of CANALS) {
        if (b.z - reach > frontOf(c) || b.z + reach < endOf(c) || Math.abs(b.x - canalX(c, b.z)) > reach + 45) continue;
        const inside = (u, v) => {
            const x = b.x + cs * u + sn * v, z = b.z - sn * u + cs * v;
            return z < frontOf(c) && z > endOf(c) && canalDistance(c, x, z) < c.free[x < canalX(c, z) ? 0 : 1];
        };
        const cut = [[-b.w / 2, b.w / 2], [-b.d / 2, b.d / 2]];
        const best = { area: 0 };
        const N = 24;
        const at = (range, k) => range[0] + (range[1] - range[0]) * k / N;
        for (const axis of [0, 1]) for (const side of [0, 1]) {
            let keep = 0;
            scan: for (; keep <= N; keep++) {
                const k = side ? keep : N - keep;
                for (let j = 0; j <= N; j++) {
                    const p = at(cut[axis], k), q = at(cut[1 - axis], j);
                    if (axis ? inside(q, p) : inside(p, q)) break scan;
                }
            }
            if (keep > N) return true;
            const size = (cut[axis][1] - cut[axis][0]) * Math.max(0, keep - 1) / N;
            const area = size * (cut[1 - axis][1] - cut[1 - axis][0]);
            if (area > best.area) Object.assign(best, { area, axis, side, size });
        }
        if (best.area < b.w * b.d * 0.4 || best.size < 5) {
            if (!b.osm) return false;
            const away = Math.sign(b.x - canalX(c, b.z)) || 1;
            const touching = () => {
                for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) if (inside(at(cut[0], i), at(cut[1], j))) return true;
                return false;
            };
            for (let k = 0; k < 40 && touching(); k++) b.x += away * 0.5;
            continue;
        }
        const shift = (best.side ? -1 : 1) * ((best.axis ? b.d : b.w) - best.size) / 2;
        if (best.axis) {
            b.d = best.size;
            b.x += sn * shift;
            b.z += cs * shift;
        } else {
            b.w = best.size;
            b.x += cs * shift;
            b.z -= sn * shift;
        }
    }
    return true;
}

/** Árvores das margens, por canal: z das copas vistas na imagem de satélite, [oeste, leste]. */
const MARGENS = [
    [[-34, -41, -66, -74, -105, -115, -126, -140, -153, -164, -173, -180, -190, -239, -259, -266, -274, -283, -299, -306, -314, -345, -375, -386, -398, -448], [-52, -90, -125, -149, -157, -164, -186, -240, -250, -262, -274, -291, -327, -334, -341, -348, -386, -444, -451, -460]],
    [[-68, -112, -137, -144, -233, -244, -257, -266, -275, -365, -373, -385, -396, -403, -430], [-125, -134]],
    [[-96, -110, -117, -129, -142, -149, -159, -178, -189, -198, -219, -231, -247, -254, -265, -273, -289, -300, -368, -381, -395, -416], [-100, -109, -296]],
    [[-235, -246, -255, -266, -280, -287, -295, -302, -312, -323, -331, -338, -349, -358], [-54, -190, -249, -294, -301, -310, -350, -360]],
    [[-174, -257, -296, -317, -324, -333, -340, -373, -388], [-79, -102, -174, -260, -298]],
    [[-40, -47, -54, -71, -80, -90, -102, -144, -164, -172, -183, -190, -202, -216, -292, -299, -380, -387, -396], [-39, -46, -61, -71, -78, -93, -101, -107, -115, -132, -145, -152, -159, -166, -178, -185, -192, -200, -265, -280, -288, -298, -307, -315, -327, -337, -351, -362, -372, -380, -390]],
    [[-106, -190, -216, -241, -299, -493, -500, -533], [-106, -164, -179, -205, -334, -342, -414, -430, -436, -460, -504, -530, -539]]
];

/** { x, z, r } de cada árvore, 1,3 m atrás da mureta; r < 0,8 sorteia só espécies verdes (city.js). */
export const bankTrees = () => CANALS.flatMap((c, i) => MARGENS[i].flatMap((zs, k) => zs
    .filter((z) => z < frontOf(c) - 4 && openSpans(c).some(([a, b]) => z > a + 1 && z < b - 1))
    .map((z) => {
        const o = (k ? 1 : -1) * (c.inner / 2 + 1.75);
        const [p] = stations(c, z, z + 0.01);
        return { x: p.x + p.nx * o, z: z + p.nz * o, r: (((i * 7 + zs.indexOf(z)) * 0.618) % 1) * 0.79 };
    })));

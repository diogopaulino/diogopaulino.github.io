/**
 * Navegação em metros da orla. A malha é uma avenida com duas pistas de
 * sentidos opostos e transversais sem saída. Cada rua tem uma única entrada
 * pela pista de José Menino, então basta ligar as duas bocas pela avenida.
 */
import {
    ZONES, avenueAt, DECK_BAR, PLATFORMS, BEACHES, CROSSINGS, WALK_EAST, WALK_WEST, CANALS,
    BEACH_BRIDGES, FOOTBRIDGE_Z, canalEnd, warpZ, unwarpZ, shoreline, hasSand, onIsland, platformAt, beachBridgeAt
} from './config.js';
import { TRAVESSAS, streetAt, project, corner, streetPose } from './travessas.js';
import { STOP_RADIUS } from './taxi.js';
import { WEST, EAST } from './navegacao.js';

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const middle = band => (band[0] + band[1]) / 2;
const city = middle(ZONES.cityWalk);
const along = (x, cz) => ({ x, z: warpZ(x, cz) });
const lane = dir => middle(dir === 1 ? ZONES.roadS : ZONES.roadN);
export const metric = m => m < 1000 ? Math.round(m) + ' m' : (m / 1000).toFixed(1).replace('.', ',') + ' km';
export const district = (x, z) => onIsland(z) ? 'Ilha das Palmas' : BEACHES.find(b => x >= b.x0 && x <= b.x1)?.name || 'Santos';

// Nas duas pistas e na calçada, o mapa usa o mesmo nome das placas da avenida.
export function placeAt(x, z) {
    const cz = unwarpZ(x, z);
    if (platformAt(x, cz)?.id === 'deck') return 'Deck do Pescador';
    if (cz >= ZONES.roadN[0] && cz <= ZONES.walk[1]) return avenueAt(x) + ' · ' + district(x, z);
    return streetAt(x, z)?.name || district(x, z);
}

// Toque dentro da área livre preserva a coordenada exata. Fora dela, usa a
// rua aberta mais próxima ou o limite da faixa costeira, e sinaliza o ajuste.
export function waypoint(px, pz, boat = false) {
    let x = clamp(px, WALK_WEST, WALK_EAST), z;
    if (boat) {
        x = clamp(px, WEST, EAST);
        z = clamp(pz, warpZ(x, shoreline(x) + 70), warpZ(x, shoreline(x) + 450));
    } else {
        const cz = unwarpZ(x, pz);
        const platform = platformAt(x, cz);
        if (onIsland(pz) && !platform) return null;
        const max = hasSand(x) ? shoreline(x) + ZONES.walkMax - ZONES.waterline : ZONES.wall - 1;
        const min = ZONES.buildFront + 1;
        z = pz;
        if (!platform && cz < min && !streetAt(x, z, .4)) {
            z = warpZ(x, min);
            let best = Math.abs(z - pz);
            for (const street of TRAVESSAS) {
                const point = project({ x: px, z: pz }, street);
                const d = Math.hypot(point.x - px, point.z - pz);
                if (d < best) {
                    best = d;
                    x = point.x;
                    z = point.z;
                }
            }
        } else if (!platform && cz > max) z = warpZ(x, max);
        if (cz > ZONES.garden[0] && (cz < FOOTBRIDGE_Z[0] || cz > FOOTBRIDGE_Z[1]) && !beachBridgeAt(x, cz)) {
            const canal = CANALS.find(c => Math.abs(x - c.x) < c.width / 2 + .6);
            if (canal && cz < canalEnd(canal)) x = canal.x + Math.sign(x - canal.x || 1) * (canal.width / 2 + .7);
        }
    }
    const name = boat ? 'Baía de Santos' : placeAt(x, z);
    return { id: 'destino-livre', name, x, z, water: boat, adjusted: Math.hypot(x - px, z - pz) > 1 };
}

function nearestCrossing(a, b) {
    // Menor desvio total. Em empate, cruza perto da entrada da transversal.
    let at = b, best = Infinity;
    for (const x of CROSSINGS) {
        if (x < WALK_WEST || x > WALK_EAST) continue;
        const cost = Math.abs(x - a) + Math.abs(x - b) * 1.01;
        if (cost < best) { best = cost; at = x; }
    }
    return at;
}

export function route(player, goal) {
    if (!goal) return null;
    const points = [{ x: player.x, z: player.z }];
    const path = { points, length: 0, turn: null, foot: -1 };
    const add = p => {
        const d = distance(points.at(-1), p);
        if (d < .01) return;
        path.length += d;
        points.push(p);
    };
    const hint = (kind, label, at = path.length) => {
        path.turn ??= { kind, label, at };
    };
    // No píer em T, ligar os pontos em linha reta atravessaria o guarda-corpo.
    // A ponta da barra se liga ao corredor pelo centro. Quem vem da avenida
    // passa pelo vão entre os dois módulos da entrada.
    const deck = PLATFORMS[1];
    const cx = (deck.x0 + deck.x1) / 2;
    const entry = along(cx, ZONES.walk[1]);
    const elbow = { x: cx, z: (DECK_BAR.z0 + DECK_BAR.z1) / 2 };
    const onDeck = p => p.z > entry.z && p.z <= DECK_BAR.z1 && (
        Math.abs(p.x - cx) < 2.4 || platformAt(p.x, unwarpZ(p.x, p.z)) === deck
    );
    const onWing = p => p.x < deck.x0 || p.x > deck.x1;
    const land = !player.vehicle?.boat && !goal.water && !onIsland(player.z) && !onIsland(goal.z);
    const fromDeck = land && onDeck(player), toDeck = land && onDeck(goal);
    const finish = () => {
        if (toDeck && !fromDeck) {
            add(entry);
            if (onWing(goal)) add(elbow);
        }
        add({ x: goal.x, z: goal.z });
        hint('goal', goal.name || 'Destino');
        return path;
    };
    const car = player.vehicle;
    if (!land) return finish();
    if (fromDeck && toDeck) {
        if ((onWing(player) || onWing(goal)) && Math.min(player.z, goal.z) < DECK_BAR.z0) add(elbow);
        return finish();
    }
    if (fromDeck) {
        if (onWing(player)) add(elbow);
        add(entry);
    }
    const start = car ? car.street : streetAt(player.x, player.z);
    const end = streetAt(goal.x, goal.z);
    const a = start && project(player, start);
    const b = end && project(goal, end);
    const mouth = { at: 0 };
    const streetLeg = (street, from, to) => {
        const dir = to.at >= from.at ? 1 : -1;
        add(from === mouth ? street.points[0] : from);
        const next = dir > 0 ? Math.floor(from.at) + 1 : Math.ceil(from.at) - 1;
        for (let i = next; (to.at - i) * dir > 0; i += dir) add(street.points[i]);
        add(to === mouth ? street.points[0] : to);
    };
    if (start && start === end) {
        if (car && (b.at < a.at) !== !!car.outbound && distance(player, goal) > 5) hint('return', 'Retorno');
        streetLeg(start, a, b);
        return finish();
    }
    if (start) {
        if (car && !car.outbound) hint('return', 'Retorno');
        streetLeg(start, a, mouth);
        if (car) hint('right', 'Orla');
    }
    let x = fromDeck ? cx : start ? start.points[0].x : player.x;
    const dest = toDeck ? cx : end ? end.points[0].x : goal.x;
    const dx = dest - x;
    // Amostra a deformação da avenida a cada 16 metros para acompanhar curvas,
    // refúgios e praças. Cada curva da transversal já vem do levantamento.
    const follow = (to, cz) => {
        const dir = Math.sign(to - x);
        for (; Math.abs(to - x) > 16; x += 16 * dir) add(along(x, cz));
        add(along(x, cz));
        add(along(to, cz));
        x = to;
    };
    const gz = unwarpZ(goal.x, goal.z);
    if (car) {
        let dir = start ? -1 : car.dir || 1;
        // O passageiro aguarda em uma pista específica. Se o carro passar
        // do ponto, mostre a mesma marcha a ré pedida pelo taxímetro.
        if (!end && goal.dir) {
            if (dir !== goal.dir) hint('return', 'Retorno');
            else if (dx * dir < -STOP_RADIUS) hint('reverse', 'Dê ré');
            follow(dest, lane(goal.dir));
            return finish();
        }
        if (end && car.kind !== 3) {
            // As mesmas janelas indicadas pelo painel de direção. Na mão
            // oposta é possível fazer o retorno onde o carro parar.
            const gap = x - dest;
            if (dir > 0 || gap < -28) {
                if (dir < 0) hint('return', 'Retorno');
                if (gap < 10) follow(dest + 14, lane(1));
                hint('return', 'Retorno');
            } else if (gap < 2) {
                hint('reverse', 'Dê ré');
                follow(dest + 9, lane(-1));
            }
            const radius = Math.min(x - dest, 4);
            follow(dest + radius, lane(-1));
            hint('right', end.name, path.length + radius);
            const curve = corner(end, false, radius, lane(-1));
            const turn = { street: end, corner: curve };
            for (let n = 3; n > 0; n--) add(streetPose(turn, -n * curve.length / 4, 0, {}));
        } else {
            if (Math.abs(dx) > 28 && dx * dir < 0) {
                hint('return', 'Retorno');
                dir = -dir;
            }
            follow(dest, lane(dir));
            if (end || gz > ZONES.walk[0] + 2 || gz < ZONES.cityWalk[1] - 2) {
                hint('walk', 'Siga a pé');
                path.foot = points.length - 1;
            }
        }
    } else {
        const pz = unwarpZ(player.x, player.z);
        // Duas posições na areia se ligam pela praia e pelas passarelas,
        // sem exigir um desvio de volta até a avenida.
        if (pz >= ZONES.sandTop && gz >= ZONES.sandTop && hasSand(x) && hasSand(dest)) {
            const dir = Math.sign(dx);
            for (let i = 0; i < BEACH_BRIDGES.length; i++) {
                const bridge = BEACH_BRIDGES[dir < 0 ? BEACH_BRIDGES.length - 1 - i : i];
                if ((x - bridge.x) * (dest - bridge.x) >= 0) continue;
                add({ x: bridge.x - dir * bridge.half, z: bridge.zr });
                hint('cross', 'Passarela');
                add({ x: bridge.x + dir * bridge.half, z: bridge.zr });
            }
            return finish();
        }
        const north = !!start || pz < middle(ZONES.median);
        const toNorth = !!end || gz < middle(ZONES.median);
        const south = player.riding ? middle(ZONES.bike) : middle(ZONES.walk);
        if (north !== toNorth) {
            const cross = north ? nearestCrossing(dest, x) : nearestCrossing(x, dest);
            follow(cross, north ? city : south);
            hint('cross', 'Faixa');
            follow(dest, toNorth ? city : south);
        } else if (Math.abs(dx) > 45 || start || end ||
                CANALS.some(c => (x - c.x) * (dest - c.x) < 0)) {
            follow(dest, north ? city : south);
        }
        if (end) hint(dx < 0 ? 'right' : 'left', end.name);
    }
    if (end) streetLeg(end, mouth, b);
    return finish();
}

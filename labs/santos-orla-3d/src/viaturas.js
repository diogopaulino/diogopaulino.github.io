/**
 * Duas rondas da Patrulha da Orla, uma em cada sentido. As motos respondem primeiro: com uma
 * estrela vem só a dupla de motos. Os carros, rondas inclusive, entram a partir de duas
 * estrelas e LEAD segundos depois das motos, um a mais por estrela. A central conhece o último avistamento, nunca a
 * posição secreta do jogador. A posição atual só serve para não criar um carro
 * junto a ele. As viaturas usam as mesmas pistas, colisões e freios do trânsito.
 *
 * RITMO (m/s, L = estrelas)
 *   ronda até a saída    a equipe só responde quando `state.reply` zera (ocorrencia.js)
 *   busca                12 + 0,5·L, ou 14 + 0,5·L com o suspeito à vista e a pé
 *   perseguição          ritmo do suspeito + 2,5 + 0,4·L, entre 13 + L e 18 + 1,9·L
 *   moto                 3 m/s acima do carro em busca e perseguição
 *   Um reforço entra por vez, a cada 7 − L segundos.
 */
import { WORLD_EAST, WORLD_WEST, unwarpZ, warpSlope, warpZ } from './config.js';

/**
 * `from`: estrelas a partir das quais a unidade responde · `at`: m à frente (ou atrás) do chamado
 * na entrada · `far`: entra pela faixa mais longe do suspeito · `block`: corta a frente e retém a faixa
 */
const UNITS = [
    { from: 2, at: 150 }, { from: 2, at: 185 },
    { from: 1, at: -120, bike: true }, { from: 1, at: -140, bike: true, far: true },
    { from: 2, at: -170 }, { from: 3, at: 165, far: true, block: true },
    { from: 4, at: -225, far: true }, { from: 5, at: 215, far: true, block: true }
];
export const FLEET = UNITS.length;
export const isBike = (unit) => !!UNITS[unit].bike;
const LEAD = 6;
const GAP = 90;
/** A central já despachou as equipes? */
export const dispatched = (state) => state.level > 0 && !(state.reply > 0);
const parkOutside = (p) => {
    const r = p.rect;
    r.x0 = r.x1 = r.z0 = r.z1 = 1e9;
};

/** Procura uma brecha inclusive na emenda do anel de trânsito. A reserva
 * inclui o caminho de frenagem de quem vem de trás e as trocas em curso. */
export function laneClear(x, lane, cars, span) {
    for (const c of cars) {
        if (lane !== c.lane && lane !== c.from) continue;
        let d = (c.x - x) * lane.dir;
        if (Math.abs(d) > span / 2) d -= Math.sign(d) * span;
        if (Math.abs(d) < 0.5 * c.len + 6 + (d < 0 ? c.v * 1.15 : 7)) return false;
    }
    return true;
}

/** Posição inicial relativa à chamada. Interceptores entram à frente, em
 * pontos diferentes, para deixar uma rota livre pela faixa vizinha. */
function dispatch(p, state, cars, lanes, fx, radius, playerX, junctions) {
    const i = p.unit;
    const response = i >= 2;
    const dir = response ? state.dir : i ? -1 : 1;
    const center = response ? state.x : fx;
    const at = center + UNITS[i].at * (response ? dir : 1);
    const left = dir === 1 ? 0 : 1;
    const wide = response && Math.abs(unwarpZ(state.x, state.z) - lanes[left].z) > 1.7;
    const outer = !response || (UNITS[i].far ? !wide : wide);
    for (let j = 0; j < 32; j++) {
        const lane = lanes[left + ((j < 16) === outer ? 2 : 0)];
        const k = j % 16;
        const x = at + (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 8;
        if (x < WORLD_WEST + 18 || x > WORLD_EAST - 18 || Math.abs(fx - x) > radius - 12) continue;
        if (Math.abs(x - playerX) < GAP || Math.abs(x - center) < GAP || junctions.some(q => Math.abs(q.x - x) < 8)) continue;
        if (!laneClear(x, lane, cars, 2 * radius)) continue;
        Object.assign(p, {
            lane, dir, x, cz: lane.z, z: warpZ(x, lane.z), yaw: Math.atan2(dir, dir * warpSlope(x, lane.z)), v: 9,
            gen: p.gen + 1, active: true, from: null, sideSpeed: 0, wait: 0, brake: 0,
            deployed: false, held: null, returnRight: false, retry: 0, pass: false, off: false,
            damage: 0, frontDent: 0, rearDent: 0, panes: 0, holes: 0, holeOffsets: 0, punctures: null, faults: 0, dead: 0, left: 0, wound: 0, impact: 0, blockAt: null, giveWay: 0,
            replyT: 0, honkT: 0, responding: false, role: 'patrol'
        });
        cars.push(p);
        return true;
    }
    return false;
}

function standDown(p, cars) {
    p.responding = p.active = false;
    parkOutside(p);
    cars.splice(cars.indexOf(p), 1);
}

/** Estratégia longitudinal. Um ponto virtual na frente da viatura entra
 * no mesmo cálculo de distância segura que um carro parado. */
function strategy(p, state, driving, junctions, called) {
    const d = (state.x - p.x) * p.dir;
    const follows = p.dir === state.dir;
    const { bike, block: intercept } = UNITS[p.unit];
    const extra = bike ? 3 : 0;
    const task = called &&
        (driving ? follows && (d > -20 || (intercept && state.seen)) : d > -18);
    p.responding = task || !!(state.level && p.deployed);
    p.amax = task ? 2.7 + state.level * 0.35 + extra * 0.4 : 1.8;
    p.headway = task ? 0.78 : 1.32;
    p.stopGap = Infinity;
    p.aimLane = null;
    p.limit = 0;
    if (p.deployed) {
        p.role = 'foot';
        p.stopGap = 0;
        p.v = 0;
        return;
    }
    if (!task) {
        p.role = 'patrol';
        p.blockAt = null;
        return;
    }
    const z = unwarpZ(state.x, state.z);
    const lane = Math.abs(p.lane.z - z) < Math.abs(p.lane.other.z - z) ? p.lane : p.lane.other;
    p.aimLane = lane;
    if (!state.seen || !driving) {
        p.role = 'search';
        p.limit = (state.seen ? 14 : 12) + state.level * 0.5 + extra;
        p.stopGap = Math.max(0, d - 2);
        p.blockAt = null;
    } else if (intercept && (d < -10 || (p.blockAt != null && d < 4))) {
        // A duas estrelas, reduz o ritmo. A partir de três, retém uma faixa,
        // longe da travessia e com passagem livre pela outra.
        p.role = state.level >= 3 ? 'block' : 'intercept';
        p.limit = 7;
        if (p.role === 'block' && d > -125 && p.blockAt == null) {
            let x = p.x + p.dir * (p.v * p.v / 6 + 6);
            for (let i = 0; i < 4 && junctions.some(j => Math.abs(x - j.x) < 9); i++) x += p.dir * 10;
            if (!junctions.some(j => Math.abs(x - j.x) < 9)) p.blockAt = x;
        }
        if (p.blockAt != null) p.stopGap = Math.max(0, (p.blockAt - p.x) * p.dir);
    } else {
        p.role = 'chase';
        p.blockAt = null;
        p.limit = extra + Math.min(18 + state.level * 1.9, Math.max(13 + state.level, (state.pace || 0) + 2.5 + state.level * 0.4));
        // Não ultrapassar o suspeito parado ou na faixa de estacionamento.
        if (d < 30 && Math.abs(z - p.cz) > 2) p.stopGap = Math.max(0, d - 2);
    }
}

export function createDispatch(cars, lanes, radius, make) {
    const pool = Array.from({ length: FLEET }, (_, unit) => Object.assign(make(unit), {
        // A casa decimal escolhe o prefixo pintado no teto dos carros.
        unit, gen: 0, police: true, crew: 1.1 + 0.1 * (unit < 4 ? unit % 2 : unit - 2), active: false, movingTarget: true
    }));
    const patrols = [];
    let state = { level: 0 };
    let cooldown = 0;
    let lead = 0;
    /** A unidade já foi chamada para esta busca? */
    const called = (p) => dispatched(state) && state.level >= UNITS[p.unit].from && (isBike(p.unit) || lead >= LEAD);
    return {
        pool, patrols, called,
        take(p) {
            standDown(p, cars);
            patrols.splice(patrols.indexOf(p), 1);
            p.replaceIn = 7;
        },
        setPursuit(next) { state = next; },
        update(fx, dt, playerX, driving, junctions) {
            cooldown = Math.max(0, cooldown - dt);
            lead = dispatched(state) ? lead + dt : 0;
            patrols.length = 0;
            for (const p of pool) {
                if (p.replaceIn > 0) {
                    p.replaceIn -= dt;
                    continue;
                }
                const wanted = p.unit < 2 || called(p);
                if (p.active) {
                    p.release = p.deployed && !state.level ? (p.release || 0) + dt : 0;
                    if (p.release > 10) p.deployed = false;
                    const far = Math.abs(p.x - playerX);
                    const displaced = p.unit >= 2 && p.dir !== state.dir && far > 145;
                    if (p.off || (!p.deployed && (!wanted && far > 105 || displaced))) standDown(p, cars);
                }
                if (!p.active && wanted && (p.unit < 2 || !cooldown)) {
                    if (dispatch(p, state, cars, lanes, fx, radius, playerX, junctions) && p.unit >= 2) cooldown = 7 - state.level;
                }
                if (!p.active) continue;
                patrols.push(p);
                strategy(p, state, driving, junctions, called(p));
            }
        }
    };
}

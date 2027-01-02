/** Corridas locais. O endereço pertence à pista (x, sentido) e nunca à célula de
 * trânsito que a câmera mantém carregada. Todas as distâncias estão em metros. */
import { CANALS, CROSSINGS, LANDMARKS, MOUTHS, PLACES, WALK_EAST, WALK_WEST, ZONES, warpZ } from './config.js';

const DESTINATIONS = [
    ...LANDMARKS.filter((s) => s.id !== 'urubuquecaba'),
    { x: PLACES.surfista.x, name: 'Monumento ao Surfista' },
    { x: PLACES.concha.x, name: 'Concha Acústica' },
    { x: PLACES.museuPesca.x, name: 'Museu de Pesca' },
    { x: PLACES.perdigao.x, name: 'Ponte Edgard Perdigão' },
    { x: PLACES.balsa.x, name: 'Balsa para o Guarujá' },
    ...CANALS
];

export const STOP_RADIUS = 8;
const WAIT = 0.8;

function stop(x, dir, name) {
    const curb = dir > 0 ? ZONES.roadS[1] : ZONES.roadN[0];
    return { x, dir, name, z: warpZ(x, curb - dir * 4.7), sidewalk: warpZ(x, curb + dir * 0.8) };
}

function clear(x, dir) {
    // Não chamar o carro em cima da faixa, da ponte ou da entrada de uma rua.
    return x > WALK_WEST + 24 && x < WALK_EAST - 24
        && !CROSSINGS.some((c) => Math.abs(x - c) < STOP_RADIUS + 3)
        && !CANALS.some((c) => Math.abs(x - c.x) < c.gap / 2 + STOP_RADIUS)
        && (dir > 0 || !MOUTHS.some((m) => Math.abs(x - m.x) < m.half + 5));
}

function findStop(x, dir, name, space) {
    for (let d = 0; d < 75; d++) {
        for (const at of [x + d, x - d]) {
            if (!clear(at, dir)) continue;
            const p = stop(at, dir, name);
            if (!space?.solid(at, p.sidewalk, 0.42)) return p;
        }
    }
    return null;
}

/** Chamada à frente, dando tempo de frear. Só oferece um percurso alcançável
 * no sentido atual. O valor usa o trajeto combinado para não premiar desvios. */
export function requestFare(car, number, space) {
    const dir = car.dir;
    const x = car.x + dir * (70 + 3 * Math.abs(car.v));
    const pickup = findStop(x, dir, 'Embarque', space);
    if (!pickup || (pickup.x - car.x) * dir < 20) return null;
    const ahead = (s) => (s.x - pickup.x) * dir;
    const choices = DESTINATIONS.filter((s) => ahead(s) > 230).sort((a, b) => ahead(a) - ahead(b));
    if (!choices.length) return null;
    const skip = number % Math.min(choices.length, 3);
    for (let i = 0; i < choices.length; i++) {
        const site = choices[(skip + i) % choices.length];
        const drop = findStop(site.x, dir, site.name);
        if (drop) return new Fare(pickup, drop);
    }
    return null;
}

export class Fare {
    constructor(pickup, drop) {
        this.pickup = this.target = pickup;
        this.drop = drop;
        this.fare = 6 + Math.round(Math.abs(drop.x - pickup.x) * 0.012);
        this.bonus = 4;
        this.wait = 0;
    }

    /** Acumula só o tempo parado na pista certa. O passageiro muda de estado
     * uma única vez por parada, inclusive se o jogador continuar freando. */
    update(car, dt, red) {
        if (!this.target) return;
        const lost = this.bonus && (red || car.impact > 1.5);
        if (lost) this.bonus = 0;
        const at = car.dir === this.target.dir && Math.abs(this.target.x - car.x) <= STOP_RADIUS;
        this.wait = at && Math.abs(car.v) < 0.45 ? this.wait + dt : 0;
        if (this.wait >= WAIT) {
            this.wait = 0;
            car.passenger = this.target === this.pickup;
            this.target = car.passenger ? this.drop : null;
            return car.passenger ? 'pickup' : 'paid';
        }
        if (lost) return red ? 'red' : 'impact';
    }
}

/**
 * Trânsito e fitas VHS, em coordenadas da pista (s, x). Módulo puro: não conhece three.js.
 *
 * REGRAS
 *   • Mão da moto: faixas 2 e 3 (x > 0). Contramão: faixas 0 e 1, com faróis de frente.
 *   • Seguir o carro da frente: gap_desejado = 6 m + 1,4 s · v. Vão menor freia até a velocidade
 *     do líder (≤ 4 m/s²); vão maior retoma o cruzeiro (≤ 1,5 m/s²). A moto também conta como
 *     líder: nenhum carro acerta a moto por trás.
 *   • Troca de faixa só na mão da moto, entre 45 e 150 m à frente, com seta 0,9 s antes e manobra
 *     de 2,4 s em perfil cosseno. Nunca para uma faixa com carro a menos de 14 m.
 *   • Entre dois carros lado a lado sobra o corredor: 3,5 m de faixa − 1,75 m de carro = 1,75 m,
 *     e a moto tem 0,8 m. Sempre existe passagem.
 *   • Rebobinar: a posição de todos é gravada a cada 1/20 s, por 3 s. A batida volta no tempo
 *     o trânsito inteiro, não só a moto.
 *   • Colisão por caixas alinhadas ao eixo da pista.
 *
 * `z` = −s existe porque overtake.js mede a passagem no sentido decrescente.
 */

import { passedClose } from './overtake.js';
import { BIKE, ROAD } from './config.js?v=30';
import { KMH } from './physics.js?v=30';

export const FLEET = {
    seda: { w: 1.76, l: 4.6, share: 5 },
    hatch: { w: 1.62, l: 3.85, share: 5 },
    taxi: { w: 1.76, l: 4.6, share: 3 },
    perua: { w: 1.74, l: 4.5, share: 2.4 },
    esportivo: { w: 1.82, l: 4.35, share: 1.6 },
    onibus: { w: 2.52, l: 10.7, share: 1.8, heavy: true },
    caminhao: { w: 2.22, l: 6.8, share: 1.5, heavy: true }
};
/** Cores de época, em sRGB. O táxi é sempre branco. */
export const PAINTS = [0xb8bcc2, 0x7d1a1f, 0x1f3f73, 0xc9b68c, 0x2d5a45, 0xd9d6cc, 0x6b3a22, 0xc77a22, 0x3c4149, 0x8d9aa6, 0xa5282a, 0x24454f];

const AHEAD = 380;
const BEHIND = 45;
const SHIFT_TIME = 2.4;
const SIGNAL_TIME = 0.9;
const STRIDE = 7;
const REC_STEP = 1 / 20;
const REC_MAX = 60;
const kinds = Object.keys(FLEET);
const totalShare = kinds.reduce((sum, k) => sum + FLEET[k].share, 0);

export class Traffic {
    constructor(size = 26, random = Math.random) {
        this.random = random;
        this.cars = Array.from({ length: size }, (_, i) => ({
            i, kind: 'seda', paint: 0, w: 1.76, l: 4.6, dir: 1, lane: 2, live: false,
            s: 0, x: 0, z: 0, ps: 0, px: 0, v: 0, cruise: 0,
            fromX: 0, toX: 0, shiftT: -1, signalT: 0, turn: 0, nextLane: 0, brakeT: 0,
            passed: false, closest: Infinity, contact: false
        }));
        this.tapes = [];
        this.bounds = { x: 0, z: 0, w: BIKE.width, l: BIKE.length };
        this.record = Array.from({ length: REC_MAX }, () => new Float32Array(size * STRIDE));
        this.recHead = 0;
        this.recCount = 0;
        this.recT = 0;
        this.clock = 0;
    }

    reset(diff, s, goal, offset = 60) {
        this.diff = diff;
        this.goal = goal;
        const span = AHEAD + BEHIND;
        const want = Math.min(this.cars.length, Math.round(diff.density * span / 100));
        this.active = want;
        this.oncoming = Math.round(want * 0.45);
        for (const car of this.cars) car.live = false;
        for (let i = 0; i < want; i++) {
            const dir = i < this.oncoming ? -1 : 1;
            const n = dir < 0 ? this.oncoming : want - this.oncoming;
            const k = dir < 0 ? i : i - this.oncoming;
            this.place(this.cars[i], s + offset + (k + this.random() * 0.6) * (AHEAD - offset) / n, dir);
        }
        // Fitas: posições fixas na pista; uma em cada três fica na contramão.
        this.tapes.length = 0;
        for (let t = 150, i = 0; t < goal - 60; t += diff.tapeEvery * (0.75 + this.random() * 0.5), i++) {
            const against = i % 3 === 2;
            const lane = (against ? 0 : 2) + (this.random() < 0.5 ? 0 : 1);
            this.tapes.push({ s: t, x: ROAD.lanes[lane], taken: false });
        }
        this.recCount = this.recHead = 0;
        this.recT = 0;
    }

    /** Há carro vivo na faixa a menos de `span` de s? A seta já reserva o destino. */
    busy(lane, s, span, skip) {
        for (const o of this.cars) {
            if (!o.live || o === skip || Math.abs(o.s - s) >= span + (o.l - 4) / 2) continue;
            if (o.lane === lane || (o.signalT > 0 && o.nextLane === lane) || (o.shiftT >= 0 && o.lane - o.turn === lane)) return true;
        }
        return false;
    }

    place(car, s, dir) {
        const r = this.random;
        let pickAt = r() * totalShare;
        let kind = kinds[0];
        for (const k of kinds) {
            pickAt -= FLEET[k].share;
            if (pickAt <= 0) { kind = k; break; }
        }
        const f = FLEET[kind];
        const inner = dir > 0 ? 2 : 1;
        const outer = dir > 0 ? 3 : 0;
        let lane = f.heavy || r() < 0.5 ? outer : inner;
        for (let tries = 0; tries < 8; tries++) {
            if (!this.busy(lane, s, 13 + f.l / 2, car)) break;
            const other = lane === inner ? outer : inner;
            if (!f.heavy && !this.busy(other, s, 13 + f.l / 2, car)) { lane = other; break; }
            s += 15;
        }
        const [lo, hi] = this.diff.kmh;
        car.kind = kind;
        car.w = f.w;
        car.l = f.l;
        car.paint = kind === 'taxi' ? 0xe9e6dc : PAINTS[Math.floor(r() * PAINTS.length)];
        car.dir = dir;
        car.lane = lane;
        car.x = car.px = car.toX = car.fromX = ROAD.lanes[lane] + (r() - 0.5) * 0.3;
        car.s = car.ps = s;
        car.z = -s;
        car.cruise = (lo + r() * (hi - lo)) / KMH * (lane === inner ? 1.12 : 0.88) * (f.heavy ? 0.9 : 1);
        car.v = car.cruise;
        car.brakeT = 0;
        car.shiftT = -1;
        car.signalT = 0;
        car.turn = 0;
        car.live = true;
        this.forget(car);
    }

    forget(car) {
        car.passed = false;
        car.closest = Infinity;
        car.contact = false;
    }

    step(h, bike) {
        this.clock += h;
        for (const car of this.cars) {
            car.ps = car.s;
            car.px = car.x;
            if (!car.live) continue;

            // Líder: quem está na frente, no sentido em que o carro anda.
            let gap = Infinity, lead = car.cruise, bikeLeads = false;
            for (const o of this.cars) {
                if (o === car || !o.live || o.dir !== car.dir || Math.abs(o.x - car.x) > 2.1) continue;
                const g = (o.s - car.s) * car.dir - (o.l + car.l) / 2;
                if (g > -0.5 && g < gap) { gap = g; lead = o.v; }
            }
            if (car.dir > 0 && Math.abs(bike.x - car.x) < 1.7) {
                const g = bike.s - car.s - (car.l + BIKE.length) / 2;
                if (g > -0.5 && g < gap) { gap = g; lead = bike.v; bikeLeads = true; }
            }
            const safe = 6 + 1.4 * car.v;
            const target = gap < safe ? Math.min(car.cruise, lead * Math.max(0, gap / safe)) : car.cruise;
            const dv = target - car.v;
            car.brakeT = dv < -0.05 ? 0.2 : Math.max(0, car.brakeT - h);
            const decel = bikeLeads && gap < safe * 0.6 ? 8 : 4;
            car.v = Math.max(0, car.v + Math.max(-decel * h, Math.min(1.5 * h, dv)));
            car.s += car.v * car.dir * h;

            this.changeLane(car, bike, h);
            car.z = -car.s;

            const d = car.s - bike.s;
            if (d < -BEHIND || d > AHEAD + 70) {
                if (car.i < this.active) this.place(car, bike.s + AHEAD - 40 + this.random() * 60, car.dir);
            }
        }
        this.recT -= h;
        if (this.recT <= 0) {
            this.recT += REC_STEP;
            this.snapshot();
        }
    }

    changeLane(car, bike, h) {
        if (car.dir > 0 && car.shiftT < 0 && car.signalT <= 0) {
            const d = car.s - bike.s;
            if (d > 45 && d < 150 && !FLEET[car.kind].heavy && this.random() < this.diff.shift * h) {
                const lane = car.lane === 2 ? 3 : 2;
                if (!this.busy(lane, car.s, 14, car)) {
                    car.turn = lane - car.lane;
                    car.nextLane = lane;
                    car.signalT = SIGNAL_TIME;
                }
            }
        }
        if (car.signalT > 0) {
            car.signalT -= h;
            if (car.signalT <= 0) {
                if (this.busy(car.nextLane, car.s, 14, car)) car.turn = 0;
                else {
                    car.lane = car.nextLane;
                    car.fromX = car.x;
                    car.toX = ROAD.lanes[car.lane];
                    car.shiftT = 0;
                }
            }
        }
        if (car.shiftT >= 0) {
            car.shiftT += h;
            const k = Math.min(1, car.shiftT / SHIFT_TIME);
            car.x = car.fromX + (car.toX - car.fromX) * (0.5 - 0.5 * Math.cos(Math.PI * k));
            if (k >= 1) {
                car.shiftT = -1;
                car.turn = 0;
            }
        }
    }

    /** Desvio do bico durante a troca (rad), derivada do perfil cosseno. */
    yaw(car) {
        if (car.shiftT < 0 || car.v < 1) return 0;
        const k = Math.min(1, car.shiftT / SHIFT_TIME);
        return Math.atan2((car.toX - car.fromX) * 0.5 * Math.PI * Math.sin(Math.PI * k) / SHIFT_TIME, car.v);
    }

    hit(bike) {
        for (const car of this.cars) {
            if (!car.live) continue;
            if (Math.abs(car.x - bike.x) < (car.w + BIKE.width) / 2 && Math.abs(car.s - bike.s) < (car.l + BIKE.length) / 2) return car;
        }
        return null;
    }

    nearMisses(bike, invuln) {
        this.bounds.x = bike.x;
        this.bounds.z = -bike.s;
        let count = 0;
        for (const car of this.cars) if (car.live && passedClose(car, this.bounds, bike.v, invuln)) count++;
        return count;
    }

    collect(bike) {
        for (const tape of this.tapes) {
            if (tape.taken || Math.abs(tape.s - bike.s) > 1.8 || Math.abs(tape.x - bike.x) > 1.25) continue;
            tape.taken = true;
            return tape;
        }
        return null;
    }

    snapshot() {
        const buf = this.record[this.recHead];
        this.cars.forEach((c, i) => {
            const o = i * STRIDE;
            buf[o] = c.s; buf[o + 1] = c.x; buf[o + 2] = c.v; buf[o + 3] = c.shiftT;
            buf[o + 4] = c.live ? kinds.indexOf(c.kind) + 1 : 0; buf[o + 5] = c.lane; buf[o + 6] = c.turn;
        });
        this.recHead = (this.recHead + 1) % REC_MAX;
        this.recCount = Math.min(REC_MAX, this.recCount + 1);
    }

    /** Leva todos à posição de `ago` segundos atrás. Quem foi reciclado nesse meio-tempo some. */
    rewind(ago) {
        if (!this.recCount) return;
        const back = Math.min(this.recCount - 1, ago / REC_STEP);
        const i0 = Math.floor(back), i1 = Math.min(this.recCount - 1, i0 + 1), t = back - i0;
        const at = i => this.record[(this.recHead - 1 - i + REC_MAX * 2) % REC_MAX];
        const a = at(i0), b = at(i1);
        this.cars.forEach((c, i) => {
            const o = i * STRIDE;
            c.ps = c.s; c.px = c.x;
            const jump = Math.abs(a[o] - b[o]) > 20;
            c.s = jump ? b[o] : a[o] + (b[o] - a[o]) * t;
            c.x = jump ? b[o + 1] : a[o + 1] + (b[o + 1] - a[o + 1]) * t;
            c.v = b[o + 2];
            if (jump || Math.abs(c.s - c.ps) > 20) { c.ps = c.s; c.px = c.x; }
            c.z = -c.s;
        });
    }

    /** Fim do rebobinado: o estado restaurado vira o presente. */
    settle() {
        const steps = this.recCount;
        for (const c of this.cars) {
            this.forget(c);
            if (c.shiftT >= 0 || c.signalT > 0) {
                // Conclui a manobra interrompida na faixa mais próxima.
                let best = 0;
                ROAD.lanes.forEach((x, i) => { if (Math.abs(x - c.x) < Math.abs(ROAD.lanes[best] - c.x)) best = i; });
                c.lane = best;
                c.fromX = c.x;
                c.toX = ROAD.lanes[best];
                c.shiftT = Math.abs(c.x - c.toX) > 0.2 ? 0 : -1;
                c.signalT = 0;
                c.turn = 0;
            }
        }
        this.recCount = steps ? 1 : 0;
        if (steps) {
            this.recHead = 0;
            this.recCount = 0;
            this.snapshot();
        }
    }

    /**
     * Piloto automático (menu e teste de equilíbrio). Para cada posição lateral possível, soma o
     * risco de cada carro da mão: quanto menor o tempo até alcançá-lo, mais caro ficar atrás dele.
     */
    autoPilot(bike, out) {
        let best = bike.x, cost = Infinity, danger = 0;
        for (let x = 0.8; x <= 6.3; x += 0.25) {
            let sum = Math.abs(x - bike.x) * 0.12 + Math.abs(x - (this.aim ?? x)) * 0.25, risk = 0;
            const reach = 0.15 + Math.abs(x - bike.x) / 4;
            for (const c of this.cars) {
                if (!c.live) continue;
                const length = (c.l + BIKE.length) / 2, gap = c.s - bike.s;
                const closing = bike.v - c.v * c.dir;
                if (gap < -length - 1 || (gap > length && closing < 0.5)) continue;
                const t = Math.max(0, gap - length - 1) / Math.max(closing, 0.5);
                if (t > 3.4) continue;
                const leave = (gap + length + 1) / Math.max(closing, 0.5);
                const half = (c.w + BIKE.width) / 2 + 0.22;
                const cx = c.x + (c.turn ? c.turn * 3.5 * Math.min(1, t) : 0);
                // Onde a moto estará ao alcançar o carro, indo de bike.x para x.
                const at = q => bike.x + (x - bike.x) * Math.min(1, q / reach);
                const near = Math.min(Math.abs(at(t) - cx), Math.abs(at(Math.min(leave, 3.4)) - cx));
                if (near < half) risk += (3.6 - t) * (1.2 - near / half);
            }
            sum += risk * 6;
            if (sum < cost) { cost = sum; best = x; danger = risk; }
        }
        this.aim = best;
        out.steer = Math.max(-1, Math.min(1, (best - bike.x - bike.vy * 0.3) * 0.75));
        out.brake = danger > 1 ? Math.min(1, danger * 0.3) : 0;
        return out;
    }
}

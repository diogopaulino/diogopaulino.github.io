/**
 * Regras da corrida. Módulo puro (sem three.js e sem DOM): o teste joga no Node.
 *
 * RELÓGIO
 *   Três setores. Cada um entrega comprimento / pace segundos (config.js#DIFFICULTY) e o que
 *   sobra acumula para o próximo. Relógio em zero = fim de jogo.
 *
 * FITA = SEGUNDA CHANCE
 *   Batida: a moto cai e desliza 0,9 s com o relógio correndo. Se houver fita, ela é gasta e o
 *   mundo volta no tempo (moto e trânsito) até 2 s antes do choque; o relógio não volta junto.
 *   Na retomada a moto fica 1,6 s intocável. Sem fita = fim de jogo.
 *
 * TOQUE
 *   sobreposição lateral < 38 cm ou Δv < 3 m/s → raspão: empurra e tira 12 % da velocidade
 *   o resto                                    → batida
 *
 * PONTOS
 *   1 por metro + 300 por fita + 150 · sequência (até ×5) por passada a menos de 90 cm acima de
 *   80 km/h. Na contramão (x < 0) metro e passada valem o dobro.
 *
 * Fases: largada → pista → (queda → rebobina → pista)* → fim
 */

import { BIKE, DIFFICULTY, MAX_TAPES, ROAD, SCORE } from './config.js?v=30';
import { Course } from './course.js?v=30';
import { BIKES, BikePhysics, KMH } from './physics.js?v=30';
import { passStreak } from './overtake.js';
import { Traffic } from './traffic.js?v=30';

export const COUNTDOWN = 2.4;
export const SLIDE = 0.9;
export const REWIND = 1.1;
export const BACK = 2;
const GHOST = 1.6;
/** Até onde o guidão chega: 40 cm do meio-fio. */
const EDGE = ROAD.half - BIKE.width / 2;

/** Histórico da moto: 60 amostras por segundo, o bastante para queda + volta. */
const KEYS = ['s', 'x', 'v', 'vy', 'lean', 'pitch', 'rpm', 'gear', 'nitro', 'down'];
const HZ = 60;
const SAMPLES = Math.ceil((SLIDE + BACK + 0.3) * HZ);

const smooth = t => t * t * (3 - 2 * t);

export class Run {
    constructor(random = Math.random) {
        this.traffic = new Traffic(26, random);
        this.bike = new BikePhysics();
        this.random = random;
        this.log = Array.from({ length: SAMPLES }, () => new Float64Array(KEYS.length));
        /** Fila de acontecimentos do passo: quem desenha e toca som lê e esvazia. */
        this.events = [];
        this.courses = new Map();
        this.prev = { s: 0, x: 0, lean: 0, pitch: 0 };
        this.pose = { s: 0, x: 0, v: 0, vy: 0, lean: 0, pitch: 0, nitro: false, brake: 0, down: 0, side: 1 };
        this.auto = { steer: 0, brake: 0, throttle: 1, nitro: false };
        this.start(DIFFICULTY.cruise, true);
    }

    start(diff, attract = false) {
        this.diff = diff;
        if (!this.courses.has(diff.id)) this.courses.set(diff.id, new Course(diff));
        this.course = this.courses.get(diff.id);
        this.attract = attract;
        this.bike.setBike(BIKES[diff.bike]);
        this.bike.reset(attract ? 26 : 0);
        this.bike.s = attract ? 150 : 0;
        this.traffic.reset(diff, this.bike.s, this.course.goal, attract ? 40 : 70);
        Object.assign(this, {
            phase: attract ? 'pista' : 'largada', result: null, count: attract ? 0 : COUNTDOWN,
            time: 0, clock: this.course.sectors[0].limit, sector: 0, splits: [], splitAt: 0,
            tapes: diff.tapes, tapesTaken: 0, crashes: 0, score: 0, contra: 0, against: false,
            chain: 0, bestChain: 0, lastPass: -Infinity, nearMisses: 0,
            ghost: 0, cool: 0, down: 0, side: 1, slide: 0, tape: 0, topSpeed: 0, maxLean: 0,
            head: 0, stored: 0, tick: 0
        });
        this.events.length = 0;
        this.remember();
    }

    get distance() { return Math.min(this.course.goal, Math.max(0, this.bike.s)); }
    /** 0 → 1 durante o rebobinado. */
    get rewinding() { return this.phase === 'rebobina' ? Math.min(1, this.tape / REWIND) : 0; }

    emit(type, data) { this.events.push({ type, data }); }

    remember() {
        const { bike, prev } = this;
        prev.s = bike.s; prev.x = bike.x; prev.lean = bike.lean; prev.pitch = bike.pitch;
    }

    record() {
        const row = this.log[this.head], { bike } = this;
        KEYS.forEach((k, i) => { row[i] = k === 'down' ? this.down : bike[k]; });
        this.head = (this.head + 1) % SAMPLES;
        this.stored = Math.min(SAMPLES, this.stored + 1);
    }

    /** Põe a moto onde ela estava `ago` segundos atrás. */
    recall(ago) {
        const at = Math.min(this.stored - 1, ago * HZ), i = Math.floor(at), t = at - i;
        const row = k => this.log[(this.head - 1 - Math.min(this.stored - 1, k) + SAMPLES * 2) % SAMPLES];
        const a = row(i), b = row(i + 1), { bike } = this;
        KEYS.forEach((k, j) => {
            const v = k === 'gear' ? b[j] : a[j] + (b[j] - a[j]) * t;
            if (k === 'down') this.down = v;
            else bike[k] = v;
        });
    }

    step(h, c) {
        const { bike, traffic, course } = this;
        this.remember();
        this.cool = Math.max(0, this.cool - h);

        if (this.phase === 'largada') {
            const before = Math.ceil(this.count / COUNTDOWN * 3);
            this.count -= h;
            // Embreagem apertada: o giro sobe, a moto não anda.
            const want = bike.bike.idle + (bike.bike.launch - bike.bike.idle) * c.throttle;
            bike.rpm += (want - bike.rpm) * Math.min(1, h * 6);
            traffic.step(h, bike);
            const now = Math.ceil(this.count / COUNTDOWN * 3);
            if (this.count <= 0) {
                this.phase = 'pista';
                this.emit('vai');
            } else if (now < before) this.emit('conta', now);
            return;
        }

        if (this.phase === 'rebobina') {
            this.tape += h;
            const ago = this.span * smooth(Math.min(1, this.tape / REWIND));
            this.recall(ago);
            traffic.rewind(ago);
            if (this.tape >= REWIND) this.resume();
            return;
        }

        if (this.phase === 'fim') {
            bike.step(h, { throttle: 0, brake: this.result === 'chegada' ? 0.25 : 0.5, steer: 0, nitro: false }, EDGE, course.curvature(bike.s));
            if (this.result === 'fitas') this.down = Math.min(1, this.down + h * 4);
            traffic.step(h, bike);
            return;
        }

        this.time += h;
        this.clock -= h;
        this.ghost = Math.max(0, this.ghost - h);

        if (this.phase === 'queda') {
            this.slide += h;
            this.down = Math.min(1, this.slide / 0.22);
            bike.v = Math.max(0, bike.v - 11 * h);
            bike.s += bike.v * h;
            bike.x = Math.max(-EDGE, Math.min(EDGE, bike.x + this.side * 2.4 * (1 - this.slide / SLIDE) * h));
            bike.vy = 0;
            traffic.step(h, bike);
            this.keep();
            if (this.slide >= SLIDE) {
                if (this.tapes > 0) this.rewind();
                else this.finish('fitas');
            }
            return;
        }

        // ---------- pista ----------
        const s0 = bike.s;
        if (this.attract) c = this.pilot();
        bike.step(h, c, EDGE, course.curvature(bike.s));
        if (bike.shifted) this.emit('marcha', bike.shifted);
        traffic.step(h, bike);
        this.keep();

        const against = bike.x < -0.4 && bike.v > 5;
        const twice = against ? 2 : 1;
        this.against = against;
        const meters = bike.s - s0;
        this.score += meters * twice;
        if (against) this.contra += meters;
        this.topSpeed = Math.max(this.topSpeed, bike.v);
        this.maxLean = Math.max(this.maxLean, Math.abs(bike.lean));

        if (this.attract) {
            if (bike.s > course.goal - 200) this.start(this.diff, true);
            return;
        }

        const car = this.ghost > 0 || this.cool > 0 ? null : traffic.hit(bike);
        if (car) this.touch(car);
        if (this.phase !== 'pista') return;
        if (bike.scrape > 0 && this.cool <= 0) {
            this.cool = 0.12;
            this.emit('guia', Math.sign(bike.x));
        }

        const close = traffic.nearMisses(bike, this.ghost);
        if (close) {
            bike.nitro = Math.min(1, bike.nitro + passStreak(this, close) / 100);
            this.nearMisses += close;
            const points = SCORE.nearMiss * Math.min(this.chain, SCORE.maxChain) * twice * close;
            this.score += points;
            this.emit('triz', { chain: this.chain, points, against });
        }
        if (traffic.collect(bike)) {
            this.tapes = Math.min(MAX_TAPES, this.tapes + 1);
            this.tapesTaken++;
            this.score += SCORE.tape;
            bike.nitro = Math.min(1, bike.nitro + 0.25);
            this.emit('fita');
        }

        const sector = course.sectors[this.sector];
        if (sector && bike.s >= sector.end) {
            const lap = this.time - this.splitAt;
            this.splits.push(lap);
            this.splitAt = this.time;
            this.sector++;
            const next = course.sectors[this.sector];
            if (next) {
                this.clock += next.limit;
                this.emit('setor', { name: next.name, bonus: next.limit, lap });
            } else this.finish('chegada');
        }
        if (this.phase === 'pista' && this.clock <= 0) {
            this.clock = 0;
            this.finish('tempo');
        }
    }

    keep() {
        this.tick++;
        if (this.tick % 2 === 0) this.record();
    }

    touch(car) {
        const { bike } = this;
        const side = Math.sign(bike.x - car.x) || 1;
        const half = (car.w + BIKE.width) / 2;
        const overlap = half - Math.abs(bike.x - car.x);
        const closing = car.dir > 0 ? Math.abs(bike.v - car.v) : bike.v + car.v;
        this.side = side;
        car.contact = true;
        this.chain = 0;
        if (overlap < 0.38 || closing < 3) {
            bike.x = Math.max(-EDGE, Math.min(EDGE, car.x + side * (half + 0.03)));
            bike.impact(bike.v * 0.88, side * 2.2);
            this.cool = 0.35;
            this.emit('raspao', side);
            return;
        }
        this.crashes++;
        this.phase = 'queda';
        this.slide = 0;
        bike.v *= 0.62;
        bike.vy = 0;
        bike.nitroOn = false;
        this.emit('batida', { side, speed: closing });
    }

    rewind() {
        this.tapes--;
        this.phase = 'rebobina';
        this.tape = 0;
        this.span = Math.min(SLIDE + BACK, (this.stored - 1) / HZ);
        this.emit('rebobina');
    }

    resume() {
        const { bike } = this;
        this.phase = 'pista';
        this.traffic.settle();
        this.down = 0;
        this.ghost = GHOST;
        bike.v = Math.max(bike.v, 12);
        bike.gear = bike.bestGear(bike.v);
        bike.pitchRate = 0;
        this.stored = 0;
        this.remember();
        this.emit('volta');
    }

    finish(result) {
        this.phase = 'fim';
        this.result = result;
        this.against = false;
        this.emit('fim', result);
    }

    /** Piloto do menu: anda no ritmo do trânsito com folga e respeita a curva. */
    pilot() {
        const { bike, auto } = this;
        this.traffic.autoPilot(bike, auto);
        const bend = this.course.warning(bike.s, 90, 4.5).speed;
        const limit = Math.min(32, bend);
        auto.throttle = bike.v < limit && !auto.brake ? 0.55 : 0;
        if (bike.v > limit + 3) auto.brake = Math.max(auto.brake, 0.25);
        return auto;
    }

    /** Pose interpolada entre dois passos: alpha = sobra do acumulador / passo. */
    sample(alpha, c) {
        const { bike, prev, pose } = this, k = alpha;
        const jump = Math.abs(bike.s - prev.s) > 30;
        const lerp = key => jump ? bike[key] : prev[key] + (bike[key] - prev[key]) * k;
        pose.s = lerp('s');
        pose.x = lerp('x');
        pose.lean = lerp('lean');
        pose.pitch = lerp('pitch');
        pose.v = bike.v;
        pose.vy = bike.vy;
        pose.nitro = bike.nitroOn;
        pose.brake = this.phase === 'pista' ? c.brake : this.phase === 'fim' ? 0.4 : 0;
        pose.down = this.down;
        pose.side = this.side;
        return pose;
    }

    speedKmh() { return this.bike.v * KMH; }
}

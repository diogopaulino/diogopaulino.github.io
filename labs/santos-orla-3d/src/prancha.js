/**
 * Surfe, stand up e caiaque do jogador: física na água, manobras, nota da onda e pose.
 *
 * Remada   velocidade de cruzeiro e de força por embarcação (SPECS); soltar desliza até parar.
 * Espuma   a crista empurra para a areia até 2,6 m/s por metro de onda; de prancha, furar
 *          corta 85 % do empurrão. Onda quebrada acima de 0,5 m vira stand up e caiaque de lado.
 * Entrar   com o bico para a praia e a crista a menos de 6 m: ficar em pé entra na onda.
 * Na onda  θ = rumo medido da reta para a praia (+ = lado da parede), V = velocidade no rumo,
 *          c = velocidade da crista, f = lugar na parede (0 = crista, 1 = pé):
 *            dV/dt = g·sen(inclinação)·cos θ − 0,052·V²         a onda empurra, a água freia
 *            df/dt = (V·cos θ − c) ÷ largura da frente           desce se for mais rápido que ela
 *          A linha se sustenta sozinha em cos θ = c ÷ V. Sem comando, o corpo busca essa linha.
 *          f < 0 passa para trás da onda. Atravessado na espuma por 0,9 s derruba.
 * Nota     0 a 10 por onda: tempo de parede 0,16/s, curva de base 0,4, rasgada 1,1, cutback 1,3,
 *          batida 1,6, no bolso 1,1/s (parede limpa colada na espuma), aéreo 2, aéreo 360 3,4. Repetir vale 60 % da anterior; onda maior
 *          vale mais (0,7 + 0,25 por metro); terminar em pé soma 0,6. É a lógica da bateria: duas
 *          melhores ondas somadas, de 0 a 20.
 */
import * as THREE from 'three';
import { P } from './props.js';
import { limb } from './bike.js';
import { glide } from './skate.js';
import { hull } from './watersports.js';
import { crestDepth, nextCrest, offAt, waveAt } from './surf.js';
import { PLATFORMS, seaDepth, shoreline, unwarpZ, warpZ } from './config.js';
import { clamp, damp, lerp, smoothstep } from '../../shared/gfx/core.js';

const TAU = Math.PI * 2, G = 9.81;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** m/s da crista e m entre cristas no fundo da arrebentação (surf.js). */
export const CELERITY = 3.9;
const WAVELENGTH = 29.8;
const WEST = PLATFORMS[0].x1 + 9, EAST = 1972;
const NEAR = 36, FAR = 330;

export const SPECS = {
    surf: { name: 'Prancha de surfe', of: 'a prancha', v: 2.5, force: 3.3, back: 0.8, turn: 1.5, accel: 1.8, glide: 0.9, rate: 0.95, half: 0.75, deck: 0.085, launch: 62 },
    standup: { name: 'Stand up', of: 'o stand up', v: 2.1, force: 2.9, back: 0.9, turn: 1.05, accel: 1.1, glide: 0.5, rate: 0.72, half: 1.2, deck: 0.13, launch: 44 },
    caiaque: { name: 'Caiaque', of: 'o caiaque', v: 2.7, force: 3.8, back: 1.3, turn: 1.1, accel: 1.3, glide: 0.38, rate: 0.62, half: 1.4, deck: 0.2, launch: 44 }
};
const MOVES = { 'Curva de base': 0.4, Rasgada: 1.1, Cutback: 1.3, Batida: 1.6, 'Aéreo': 2, 'Aéreo 360': 3.4 };

function surfboard() {
    const fin = (x, z, h) => P.box(0.012, h, 0.1, x, -h / 2 + 0.01, z, 0x1b2b36, 0.25);
    return P.merge([
        hull(1.95, 0.53, 0.075, 0.045, 0xf6f1e4, 0.1, 18),
        hull(1.7, 0.36, 0.05, 0.061, 0xff8a3c, 0.085, 14),
        hull(1.66, 0.27, 0.05, 0.065, 0xf6f1e4, 0.085, 14),
        P.box(0.012, 0.006, 1.5, 0, 0.088, 0, 0x6b4a2c),
        P.box(0.27, 0.012, 0.28, 0, 0.088, -0.62, 0x22313b),
        fin(0, -0.86, 0.12), fin(0.13, -0.74, 0.1), fin(-0.13, -0.74, 0.1)
    ]);
}
function supBoard() {
    return P.merge([
        hull(3.2, 0.82, 0.14, 0.06, 0xf4f6f4, 0.12, 18), hull(3, 0.62, 0.1, 0.082, 0x1aa79a, 0.11, 14),
        P.box(0.5, 0.014, 1.7, 0, 0.13, -0.1, 0x2c3338), P.box(0.014, 0.18, 0.2, 0, -0.06, -1.2, 0x1b2b36, 0.3)
    ]);
}
function kayakHull() {
    return P.merge([
        hull(3.7, 0.76, 0.36, 0.06, 0xf2b01e, 0.13, 18), hull(3.3, 0.54, 0.14, 0.19, 0xe8891a, 0.11, 14),
        P.box(0.44, 0.05, 1.1, 0, 0.235, 0.35, 0x23282d), P.box(0.42, 0.32, 0.07, 0, 0.4, -0.36, 0x23282d, 0, 0.2),
        P.cyl(0.13, 0.13, 0.04, 0, 0.27, 1.15, 0x23282d, 14), P.box(0.34, 0.02, 0.4, 0, 0.27, -0.95, 0x23282d)
    ]);
}
/** Remo de stand up: nasce na mão de cima e desce por −y. */
const blade = (x, y, sx, sy) => P.sphere(1, x, y, 0, 0xf2c230, sx, sy, 0.018, 12, 8);
const supPaddle = () => P.merge([P.cyl(0.015, 0.015, 1.7, 0, -0.85, 0, 0x20262b, 8), P.box(0.1, 0.03, 0.03, 0, 0, 0, 0x20262b), blade(0, -1.86, 0.1, 0.22)]);
const kayakPaddle = () => P.merge([P.cyl(0.017, 0.017, 1.9, 0, 0, 0, 0x20262b, 8, 0, Math.PI / 2), blade(1.08, 0, 0.23, 0.09), blade(-1.08, 0, 0.23, 0.09)]);
const SHAPES = { surf: [surfboard], standup: [supBoard, supPaddle], caiaque: [kayakHull, kayakPaddle] };
let paint = null;
const meshes = {};
/** Embarcação e remo, montados na primeira vez; `craftGeometry` serve também ao cavalete. */
export const craftGeometry = (kind) => (meshes[kind] ??= SHAPES[kind].map((f) => f()))[0];
export const craftMaterial = () => (paint ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34 }));

export class Prancha {
    constructor(player) {
        this.player = player;
        this.active = false;
        this.kind = 'surf';
        this.onEvent = null;
        /** { time(), faceAt(x, z, t) }: o mar em que se anda. */
        this.water = { time: () => 0, faceAt: () => 0 };
        this.face = {};
        this.craft = new THREE.Group();
        this.craft.name = 'embarcação';
        this.craft.visible = false;
        this.clear();
    }

    get on() { return this.active && this.player.riding; }
    get surfing() { return this.mode === 'onda' || this.mode === 'voo'; }
    get spec() { return SPECS[this.kind]; }
    get depth() { return seaDepth(this.player.cz, this.player.x); }

    clear() {
        this.mode = 'rema';
        this.wave = this.ready = this.spin = this.move = null;
        this.phase = this.stroke = this.turning = this.duck = this.idle = this.pop = 0;
        this.pitch = this.roll = this.lift = this.vy = this.down = this.pocket = this.foam = this.gaze = this.lookT = 0;
        this.side = 1;
        this.strokes = 0;
        this.crouch = 0.3;
        this.jumped = this.tricked = false;
        this.cue = '';
        this.missed = -1;
    }

    emit(type, data = {}) { this.onEvent?.(type, data); }

    mount(kind, x, off = SPECS[kind].launch) {
        const p = this.player;
        this.clear();
        this.kind = kind;
        this.active = p.riding = true;
        p.seat = p.climb = p.down = p.relief = null;
        p.air = false;
        p.seated = p.bv = p.steer = p.foot = p.effort = p.lean = p.vy = p.vx = p.vz = 0;
        craftGeometry(kind);
        this.craft.clear();
        for (const g of meshes[kind]) {
            const mesh = new THREE.Mesh(g, craftMaterial());
            mesh.castShadow = true;
            this.craft.add(mesh);
        }
        p.tilt.add(this.craft);
        this.craft.visible = true;
        this.place(x, shoreline(x) + off);
        p.yaw = p.look = this.seen = 0;
        this.settle(0);
        p.sync(0);
    }

    /** Deixa a embarcação. Quem chama decide onde o jogador fica. */
    quit() {
        const p = this.player;
        this.active = false;
        this.clear();
        this.craft.visible = false;
        this.craft.removeFromParent();
        p.riding = p.air = false;
        p.bv = p.vx = p.vz = p.vy = p.pitch = p.lean = p.speed = 0;
        p.mesh.position.set(0, 0, 0);
        p.mesh.rotation.set(0, 0, 0);
        p.tilt.rotation.set(0, 0, 0);
        p.human.bones.hips.position.x = p.human.bones.hips.position.z = 0;
        p.yaw = p.look;
    }

    place(x, zc) {
        const p = this.player;
        p.x = clamp(x, WEST, EAST);
        const shore = shoreline(p.x);
        p.cz = clamp(zc, shore + NEAR, shore + FAR);
        p.z = warpZ(p.x, p.cz);
    }

    /** Desloca em metros do mundo; devolve o que andou. */
    shift(dx, dz) {
        const p = this.player, x0 = p.x, z0 = p.z;
        this.place(p.x + dx, unwarpZ(p.x + dx, p.z + dz));
        return Math.hypot(p.x - x0, p.z - z0);
    }

    update(dt, input) {
        const p = this.player;
        const jump = !!input.jump && !this.jumped, trick = !!input.trick && !this.tricked;
        this.jumped = !!input.jump;
        this.tricked = !!input.trick;
        const x0 = p.x, z0 = p.z;
        if (this.mode === 'onda') this.ride(dt, input, jump, trick);
        else if (this.mode === 'voo') this.fly(dt, input, trick);
        else if (this.mode === 'vaca') this.tumble(dt);
        else this.paddle(dt, input, jump);
        p.vx = (p.x - x0) / dt;
        p.vz = (p.z - z0) / dt;
        p.speed = Math.hypot(p.vx, p.vz);
        p.travelled += p.speed * dt;
        this.settle(dt);
        this.watch(dt);
    }

    /** A vista vai atrás do rumo; quem arrasta a tela olha em volta por 1,4 s. */
    watch(dt) {
        const p = this.player;
        if (Math.abs(wrap(p.look - this.seen)) > 1e-4) this.lookT = 1.4;
        this.lookT -= dt;
        if (this.lookT <= 0) {
            const goal = this.surfing ? Math.PI - this.wave.dir * clamp(this.theta * 0.72, -0.5, 1.02) : p.yaw;
            p.look += wrap(goal - p.look) * (1 - Math.exp(-(this.surfing ? 3.2 : 2.4) * dt));
        }
        this.seen = p.look;
    }

    paddle(dt, input, jump) {
        const p = this.player, S = this.spec, t = this.water.time();
        const { forward } = input;
        const want = forward > 0.08 ? forward * (input.run ? S.force : S.v) : forward < -0.08 ? forward * S.back : 0;
        const rate = Math.abs(want) > Math.abs(p.bv) || want * p.bv < 0 ? S.accel : S.glide;
        p.bv += clamp(want - p.bv, -rate * dt, rate * dt);
        if (Math.abs(input.strafe) > 0.2) this.spin = null;
        const wheel = this.spin === null ? -input.strafe * S.turn : clamp(wrap(this.spin - p.yaw) * 4, -2, 2);
        if (this.spin !== null && Math.abs(wrap(this.spin - p.yaw)) < 0.05) this.spin = null;
        this.turning = damp(this.turning, wheel, 5, dt);
        p.yaw = wrap(p.yaw + this.turning * dt);
        const effort = Math.max(Math.abs(want) / S.v, Math.min(0.8, Math.abs(wheel) * 0.6));
        this.stroke = damp(this.stroke, Math.min(1, effort), 6, dt);
        this.idle = effort > 0.05 ? 0 : this.idle + dt;
        const before = Math.floor(this.phase * 2);
        this.phase += effort * S.rate * (input.run ? 1.25 : 1) * dt;
        if (Math.floor(this.phase * 2) !== before) {
            if (this.kind === 'standup' && ++this.strokes % 8 === 0) this.side = -this.side;
            if (this.kind === 'standup' && Math.abs(wheel) > 0.3) this.side = wheel > 0 ? -1 : 1;
            this.emit('stroke', { x: p.x, z: p.z });
        }

        const depth = this.depth, w = waveAt(p.x, depth, t, this.face);
        const shore = -Math.cos(p.yaw);
        const near = Math.exp(-((w.ahead * WAVELENGTH / 2.6) ** 2));
        this.duck = Math.max(0, this.duck - dt);
        let drag = 0;
        if (w.size > 0.18) drag = near * w.size * lerp(0.35, 2.6, w.broken) * (this.duck ? 0.15 : 1);

        this.cue = '';
        this.ready = null;
        if (this.kind === 'surf') this.hunt(dt, input, jump, w, shore, t);
        else if (near > 0.5 && w.broken > 0.6 && w.size > 0.5 && (Math.abs(Math.sin(p.yaw)) > 0.5 || w.size > 0.95)) return this.wipe('A onda virou ' + S.of);
        if (this.mode !== 'rema') return;
        this.shift(Math.sin(p.yaw) * p.bv * dt, (Math.cos(p.yaw) * p.bv - drag) * dt);
    }

    /** Deitado na prancha: furar a espuma, virar e entrar na onda. */
    hunt(dt, input, jump, w, shore, t) {
        const p = this.player, { x } = p, depth = this.depth;
        const id = nextCrest(x, depth, t);
        const crest = crestDepth(x, id, t);
        const gap = crest === null ? 99 : offAt(crest) - offAt(depth);
        const size = crest === null ? 0 : waveAt(x, Math.max(crest - 0.02, 0.1), t, this.face).size;
        const late = w.ahead < 0 && w.ahead > -0.035;
        const target = late ? w.id : id;
        const distance = late ? w.ahead * WAVELENGTH : gap;
        const good = (late ? w.size : size) > 0.5 && depth > 1 && target !== this.missed;
        if (shore > 0.45) {
            if (good && distance < 13) this.cue = distance < 6.5 ? 'pe' : 'rema';
            if (good && distance < 6.5) this.ready = target;
            // o pé da onda já carrega quem vem remando
            if (good && distance < 3.2 && distance > -0.8 && (input.forward > 0.1 || p.bv > 1)) p.bv = Math.min(CELERITY + 0.2, p.bv + 5 * dt);
            if (late && distance < -0.9) this.missed = target;
        } else if (distance < 9 && distance > -1 && (late ? w.size : size) > 0.4 && shore < 0) this.cue = 'fura';
        if (!jump) return;
        if (this.ready !== null) return this.rise(this.ready, distance);
        if (this.cue === 'fura') {
            this.duck = 1.5;
            this.emit('duck', { x, z: p.z });
        } else this.spin = shore > 0 ? 0 : Math.PI;
    }

    rise(id, distance) {
        const p = this.player;
        const w = waveAt(p.x, this.depth, this.water.time(), this.face);
        this.mode = 'onda';
        this.wave = { id, dir: w.open, score: 0, time: 0, moves: [], count: {}, size: w.size, clean: distance > 0.8 && distance < 4.5 };
        this.theta = clamp(wrap(Math.PI - p.yaw) * w.open, -0.4, 0.6);
        this.v = Math.max(CELERITY + 1.3, p.bv);
        this.pop = this.foam = this.pocket = 0;
        this.move = null;
        this.spin = null;
        this.top = this.low = this.back = 0;
        this.lag = clamp(distance, 1, 7);
        this.cue = '';
        this.emit('rise', { clean: this.wave.clean });
    }

    ride(dt, input, jump, trick) {
        const p = this.player, w = this.wave, t = this.water.time();
        const crest = crestDepth(p.x, w.id, t);
        if (crest === null || crest < 0.75) return this.leave(true);
        const q = waveAt(p.x, crest - 0.004, t, this.face);
        const width = Math.max(2.4, q.fw * WAVELENGTH);
        const ahead = offAt(crest) - offAt(this.depth);
        const f = this.f = ahead / width;
        w.size = Math.max(w.size, q.size);
        w.time += dt;
        this.pop = Math.min(1, this.pop + dt / 0.65);
        if (q.size < 0.32) return this.leave(true);

        // rumo
        const before = this.theta;
        const hand = input.strafe * w.dir; // direita de quem olha para a praia
        if (trick && !this.move) this.move = { step: f < 0.42 || input.forward < -0.5 ? 'volta' : 'sobe', t: 0 };
        if (this.move) this.script(dt, f);
        else if (Math.abs(input.strafe) > 0.15 && this.pop > 0.3) this.theta += hand * (2 + 0.16 * this.v) * dt;
        else {
            const line = Math.acos(clamp(CELERITY / Math.max(this.v, 0.1), 0.12, 1)) + (f - 0.48) * 1.5;
            this.theta += clamp(clamp(line, 0.05, 1.3) - this.theta, -1.7 * dt, 1.7 * dt);
        }
        this.theta = clamp(this.theta, -1.5, 1.75);
        const turn = (this.theta - before) / dt;

        // a onda empurra pela inclinação da parede; fora dela a água freia
        const s = clamp(f, 0, 1);
        const slope = (q.size * 6 * s * (1 - s)) / width;
        const push = G * slope / Math.hypot(1, slope) * Math.cos(this.theta);
        const pump = input.forward > 0.2 ? 0.7 : input.forward < -0.2 ? -2.2 : 0;
        const white = smoothstep(0.55, 0.85, q.broken);
        const carried = f < 1.25 && f > -0.1 ? white * 2.4 * (CELERITY * 1.08 - this.v * Math.cos(this.theta)) : 0;
        this.v = clamp(this.v + (push + pump + carried - 0.052 * this.v * this.v - 0.35 * Math.abs(turn)) * dt, 0.6, 9.5);

        const side = Math.sin(this.theta) * this.v * w.dir;
        this.shift(side * dt, -Math.cos(this.theta) * this.v * dt);
        p.yaw = wrap(Math.PI - w.dir * this.theta);
        p.bv = this.v;
        this.turning = -turn * w.dir;
        this.crouch = damp(this.crouch, clamp(0.3 + 0.35 * (input.forward < -0.2) + 0.5 * s * smoothstep(0.6, 2, Math.abs(turn)) + 0.3 * (this.pocket > 0), 0, 1), 8, dt);

        this.judge(dt, q, f, turn, white);
        if (this.mode !== 'onda') return;
        if (jump && f < 0.5 && this.theta > 0.35 && this.v > 3.3 && this.pop >= 1) return this.launch();
        this.cue = this.pop >= 1 && f < 0.5 && this.theta > 0.35 ? 'voo' : 'linha';
        if (f < -0.12) return this.leave(false);
        if (f > 3.2) return this.leave(false);
    }

    /** Botão Manobra: sobe até a crista e vira na batida, ou volta para a espuma no cutback. */
    script(dt, f) {
        const m = this.move;
        m.t += dt;
        const go = (goal, rate) => { this.theta += clamp(goal - this.theta, -rate * dt, rate * dt); return Math.abs(goal - this.theta) < 0.06; };
        if (m.step === 'sobe') {
            go(1.42, 3.4);
            if (f < 0.24 || m.t > 1.8) { m.step = 'bate'; m.t = 0; }
        } else if (m.step === 'bate') {
            if (go(0.1, 5.2) || m.t > 0.9) this.move = null;
        } else if (m.step === 'volta') {
            if (this.theta > 1.15 || f < 0.16) m.step = 'bate';
            else if (go(-0.85, 3.8) || f > 1.1) m.step = 'abre';
        } else if (go(0.7, 3.2) || m.t > 1.9) this.move = null;
    }

    judge(dt, q, f, turn, white) {
        const w = this.wave, p = this.player;
        if (white > 0.5 && f < 1.1) {
            this.foam += dt * (this.theta > 0.95 ? 1 : 0.1);
            if (this.foam > 0.9) return this.wipe('A espuma derrubou');
        } else {
            this.foam = Math.max(0, this.foam - dt * 2);
            if (f > -0.05 && f < 1.2) w.score += 0.16 * dt * (0.7 + 0.25 * q.size);
        }
        for (const k of ['top', 'low', 'back']) this[k] = Math.max(0, this[k] - dt);
        if (this.theta > 1.02 && f < 0.45) { this.top = 0.85; this.peak = Math.min(f, this.top > 0 ? this.peak ?? 1 : 1); }
        if (this.top && this.theta < 0.55) {
            this.add(this.peak < 0.27 ? 'Batida' : 'Rasgada');
            this.emit('splash', { x: p.x, y: p.alt + 0.3, z: p.z, n: 26, up: 3.4 });
            this.top = 0;
            this.peak = 1;
        }
        if (this.theta < 0.3 && f > 0.72) this.low = 1.1;
        if (this.low && this.theta > 0.95) { this.add('Curva de base'); this.low = 0; }
        if (this.theta < -0.6) this.back = 1.6;
        if (this.back && this.theta > 0.35) { this.add('Cutback'); this.back = 0; }
        const inside = q.broken > 0.06 && q.broken < 0.62 && f > 0.05 && f < 0.75 && this.theta > 0.5 && q.size > 0.85;
        if (inside) {
            this.pocket += dt;
            if (this.pocket > 0.45) {
                w.score += 1.1 * dt;
                this.emit('pocket', { time: this.pocket });
            }
        } else if (this.pocket) {
            if (this.pocket > 0.6) { w.moves.push('No bolso'); this.emit('move', { name: `No bolso por ${this.pocket.toFixed(1).replace('.', ',')} s`, points: this.pocket * 1.1, score: this.score }); }
            this.pocket = 0;
        }
        if (Math.abs(turn) > 1.6 && this.v > 3.8) this.emit('splash', { x: p.x, y: p.alt + 0.1, z: p.z, n: 2, up: 1.2 + 0.25 * this.v });
    }

    get score() { return this.wave ? Math.min(10, this.wave.score) : 0; }

    add(name) {
        const w = this.wave, n = w.count[name] = (w.count[name] || 0) + 1;
        const points = MOVES[name] * 0.6 ** (n - 1) * (0.7 + 0.25 * w.size) * clamp(this.v / 5, 0.7, 1.35);
        w.score += points;
        w.moves.push(name);
        this.emit('move', { name, points, score: this.score });
    }

    launch() {
        this.mode = 'voo';
        this.vy = 2.3 + 0.3 * this.v;
        this.lift = 0;
        this.spun = 0;
        this.whirl = 0;
        this.move = null;
        this.pocket = 0;
        this.emit('splash', { x: this.player.x, y: this.player.alt + 0.2, z: this.player.z, n: 30, up: 3 });
    }

    /** No ar a crista continua andando embaixo: o pouso é de volta na parede. */
    fly(dt, input, trick) {
        const p = this.player, w = this.wave, t = this.water.time();
        const crest = crestDepth(p.x, w.id, t);
        if (crest === null) return this.leave(false);
        this.vy -= G * dt;
        this.lift += this.vy * dt;
        if (trick && !this.whirl) this.whirl = TAU;
        let turn = input.strafe * w.dir * 6.5 * dt;
        if (this.whirl > 0) { turn = Math.min(this.whirl, 8.4 * dt); this.whirl -= turn; }
        else if (Math.abs(input.strafe) < 0.2) turn = clamp(wrap(0.3 - this.theta), -2.4 * dt, 2.4 * dt);
        this.theta += turn;
        this.spun += turn;
        const ahead = offAt(crest) - offAt(this.depth);
        this.shift(w.dir * 3.4 * dt, -(CELERITY + clamp(1.5 - ahead, -2, 2)) * dt);
        p.yaw = wrap(Math.PI - w.dir * this.theta);
        this.cue = 'ar';
        if (this.lift > 0 || this.vy > 0) return;
        this.lift = 0;
        const off = Math.abs(wrap(this.theta));
        if (off > 1.25) return this.wipe('A prancha caiu atravessada');
        this.theta = wrap(this.theta);
        this.mode = 'onda';
        this.v = Math.max(4.4, this.v * 0.9);
        this.top = this.low = this.back = 0;
        this.crouch = 1;
        this.add(Math.abs(this.spun) > 5 ? 'Aéreo 360' : 'Aéreo');
        this.emit('land', { x: p.x, y: p.alt, z: p.z });
    }

    /** Fim da onda: no raso ou por cima dela. */
    leave(whole) {
        const w = this.wave;
        const shown = w.time > 1.2;
        if (whole && shown) w.score += 0.6;
        const data = { score: Math.round(this.score * 10) / 10, moves: w.moves, time: w.time, size: w.size, whole };
        this.mode = 'rema';
        this.missed = w.id;
        this.wave = this.move = null;
        this.player.bv = 1.6;
        this.cue = '';
        this.lift = this.pocket = this.foam = 0;
        if (shown) this.emit('wave', data);
    }

    wipe(reason) {
        const w = this.wave;
        const p = this.player;
        const data = w && { score: Math.round(this.score * 10) / 10, moves: w.moves, time: w.time, size: w.size, whole: false };
        this.mode = 'vaca';
        this.down = 0;
        this.missed = w?.id ?? this.missed;
        this.wave = this.move = this.ready = null;
        this.lift = this.pocket = this.foam = 0;
        this.cue = '';
        p.bv = 0;
        this.emit('splash', { x: p.x, y: p.alt + 0.3, z: p.z, n: 40, up: 3 });
        this.emit('wipe', { reason, wave: data });
    }

    /** Debaixo da espuma: a onda leva o corpo por 1 s, ele volta à tona e sobe de novo. */
    tumble(dt) {
        this.down += dt;
        this.shift(0, -2.4 * Math.exp(-1.6 * this.down) * dt);
        if (this.down < 2.3) return;
        this.mode = 'rema';
        this.player.yaw = wrap(this.player.yaw);
    }

    /** Cota e inclinação na água sob o casco. */
    settle(dt) {
        const p = this.player, t = this.water.time(), { half } = this.spec;
        const h = this.surfing ? 0.55 : half;
        const s = Math.sin(p.yaw), c = Math.cos(p.yaw);
        const at = (u, v) => this.water.faceAt(p.x + s * u + c * v, p.z + c * u - s * v, t);
        const bow = at(h, 0), stern = at(-h, 0), left = at(0, 0.3), right = at(0, -0.3), mid = at(0, 0);
        const k = dt ? 1 - Math.exp(-(this.surfing ? 14 : 7) * dt) : 1;
        const soft = this.surfing ? 1 : 0.75;
        this.pitch += (clamp(Math.atan2(bow - stern, 2 * h), -0.75, 0.75) * soft - this.pitch) * k;
        const carve = this.surfing ? clamp(this.turning * 0.24, -0.62, 0.62) : this.kind === 'caiaque' ? 0.04 * Math.sin(this.phase * TAU) : 0;
        this.roll += (clamp(Math.atan2(left - right, 0.6), -0.6, 0.6) * (this.surfing ? 0.55 : 0.8) - carve - this.roll) * k;
        const y = (this.surfing ? mid : (bow + stern + 2 * mid) / 4) - 0.45 * Math.sin(Math.PI * clamp((1.5 - this.duck) / 1.2, 0, 1)) * (this.duck > 0);
        p.alt = (dt ? lerp(p.alt, y, this.mode === 'voo' ? k * 0.6 : Math.min(1, k * 2)) : y);
        p.lean = p.pitch = 0;
    }

    /** Corpo, casco e remo deste quadro. */
    pose(dt) {
        const p = this.player;
        const h = p.human;
        const lost = this.mode === 'vaca';
        p.root.position.y = p.alt + this.lift + (this.surfing ? 0.1 : 0);
        p.tilt.rotation.order = 'YXZ';
        p.tilt.rotation.set(-this.pitch, 0, this.roll);
        const [craft, paddle] = this.craft.children;
        craft.rotation.set(lost ? 0.25 * Math.sin(this.down * 5) : 0, lost ? this.down * 1.1 : 0, lost ? Math.min(Math.PI, this.down * 4) * (this.down < 1.7) : 0);
        craft.position.set(lost ? 0.9 : 0, 0, lost ? 0.5 : 0);
        remember(h);
        h.object.position.set(0, 0, 0);
        h.object.rotation.set(0, 0, 0);
        this.gaze = damp(this.gaze, clamp(wrap(p.look - p.yaw), -1, 1), 6, dt);
        if (lost) drown(h, this.down, this.roll, this.pitch);
        else if (this.surfing) {
            glide(h, {
                push: 0, phase: 0, nose: 0, hop: 0, crouch: this.pop < 1 ? 1 - 0.6 * this.pop : this.crouch, stance: 1.75,
                grab: this.mode === 'voo' ? smoothstep(0.05, 0.3, this.lift) : 0, grip: 'Indy',
                air: this.mode === 'voo' ? 1 : 0.35, lean: clamp(-this.turning * 0.3, -1, 1), sway: 0, slide: 0, grind: 0, manual: 0, gaze: this.gaze
            }, dt);
            h.object.position.y = this.spec.deck - 0.1;
        } else if (this.kind === 'surf') {
            if (this.idle > 2.2 && !this.duck) straddle(h, this.spec.deck, this.gaze, this.water.time());
            else prone(h, this.spec.deck, this.phase, this.stroke, this.gaze);
        } else if (this.kind === 'standup') standing(h, paddle, this.spec.deck, this.phase, this.stroke, this.side, this.gaze, this.water.time());
        else seated(h, paddle, this.spec.deck, this.phase, this.stroke, this.gaze);
        blend(h, dt ? 1 - Math.exp(-(this.surfing ? 17 : 13) * dt) : 1);
    }
}

// ---------- poses: +z é a proa, +x o lado esquerdo do corpo ----------
const hip = new THREE.Matrix4(), trunk = new THREE.Matrix4();
const goal = new THREE.Vector3(), pole = new THREE.Vector3(), a = new THREE.Vector3(), b2 = new THREE.Vector3(), dir = new THREE.Vector3();
const DOWN = new THREE.Vector3(0, -1, 0);
const sole = new THREE.Quaternion(), tip = new THREE.Quaternion();
const old = { h: null, list: [], hips: new THREE.Vector3(), root: new THREE.Quaternion(), y: 0 };

function remember(h) {
    if (old.h !== h) {
        old.h = h;
        old.bones = Object.values(h.bones);
        old.list = old.bones.map(() => new THREE.Quaternion());
    }
    old.bones.forEach((o, i) => old.list[i].copy(o.quaternion));
    old.hips.copy(h.bones.hips.position);
    old.root.copy(h.object.quaternion);
    old.y = h.object.position.y;
}
function blend(h, k) {
    if (k >= 1) return;
    old.bones.forEach((o, i) => o.quaternion.copy(old.list[i].slerp(o.quaternion, k)));
    h.bones.hips.position.copy(old.hips.lerp(h.bones.hips.position, k));
    h.object.quaternion.copy(old.root.slerp(h.object.quaternion, k));
    h.object.position.y = lerp(old.y, h.object.position.y, k);
}

function torso(h, y, z, pitch, { spine = 0, chest = 0, twist = 0, neck = 0, gaze = 0 } = {}) {
    const b = h.bones, k = 1 / h.object.scale.y;
    b.hips.position.set(0, y * k, z * k);
    b.hips.rotation.set(pitch, 0, 0);
    b.spine.rotation.set(spine, twist * 0.5, 0);
    b.chest.rotation.set(chest, twist * 0.5, 0);
    b.neck.rotation.set(neck, gaze * 0.4, 0);
    b.head.rotation.set(neck * 0.8, gaze * 0.5, 0);
    for (const o of [b.hips, b.spine, b.chest]) o.updateMatrix();
    hip.copy(b.hips.matrix);
    trunk.multiplyMatrices(hip, b.spine.matrix).multiply(b.chest.matrix);
    return k;
}
function leg(h, s, x, y, z, k, px, py, pz, toe = 0) {
    const b = h.bones, L = s > 0;
    const foot = L ? b.footL : b.footR;
    limb(hip, L ? b.thighL : b.thighR, L ? b.shinL : b.shinR, foot, goal.set(x, y, z).multiplyScalar(k), pole.set(px, py, pz), 0, tip);
    foot.quaternion.copy(tip).invert().multiply(sole.setFromAxisAngle(a.set(1, 0, 0), toe));
}
function arm(h, s, at, k) {
    const b = h.bones, L = s > 0;
    limb(trunk, L ? b.armL : b.armR, L ? b.foreL : b.foreR, L ? b.handL : b.handR, goal.copy(at).multiplyScalar(k), pole.set(s * 0.8, -0.9, -0.35));
    (L ? b.handL : b.handR).rotation.set(-0.35, 0, 0);
}

/** Deitado, peito erguido, braçadas alternadas. */
function prone(h, deck, phase, k0, gaze) {
    const b = h.bones;
    torso(h, deck + 0.12, -0.12, Math.PI / 2, { spine: -0.16, chest: -0.3, twist: 0.1 * k0 * Math.sin(phase * TAU), neck: -0.42, gaze });
    for (const s of [1, -1]) {
        const L = s > 0;
        const u = (phase + (L ? 0 : 0.5)) % 1;
        const pull = smoothstep(0, 0.58, u), back = smoothstep(0.58, 1, u);
        const reach = lerp(-2.75, -0.15, u < 0.58 ? pull : 1 - back);
        const out = u < 0.58 ? 0.2 : 0.2 + 0.85 * Math.sin(Math.PI * back);
        (L ? b.armL : b.armR).rotation.set(lerp(-2.3, reach, k0), 0, s * lerp(0.35, out, k0));
        (L ? b.foreL : b.foreR).rotation.set(lerp(-0.5, u < 0.58 ? -0.25 - 0.35 * Math.sin(Math.PI * pull) : -0.9 * Math.sin(Math.PI * back), k0), 0, 0);
        (L ? b.handL : b.handR).rotation.set(0.1, 0, 0);
        (L ? b.thighL : b.thighR).rotation.set(-0.04, 0, s * 0.045);
        (L ? b.shinL : b.shinR).rotation.set(0.1, 0, 0);
        (L ? b.footL : b.footR).rotation.set(0.95, 0, 0);
    }
}

/** Sentado na prancha, pernas na água, esperando a série. */
function straddle(h, deck, gaze, t) {
    const k = torso(h, deck + 0.1, -0.2, 0.02, { spine: 0.16, chest: 0.08 + 0.02 * Math.sin(t * 1.3), neck: -0.08, gaze });
    for (const s of [1, -1]) {
        leg(h, s, s * 0.33, deck - 0.52, 0.14 + 0.05 * Math.sin(t * 1.1 + s), k, s * 0.6, 0.5, 1, 0.35);
        arm(h, s, b2.set(s * 0.17, deck + 0.17, 0.16), k);
    }
}

/** Em pé, pés paralelos, remo de um lado só. */
function standing(h, paddle, deck, phase, k0, s, gaze, t) {
    const u = (phase * 2) % 1;
    const pull = smoothstep(0.08, 0.56, u), back = smoothstep(0.56, 1, u);
    const drive = (u < 0.56 ? Math.sin(Math.PI * pull) : 0) * k0;
    const sweep = u < 0.56 ? pull : 1 - back;
    const k = torso(h, deck + 0.84 - 0.05 * drive + 0.008 * Math.sin(t * 1.7), -0.06, 0.1 + 0.16 * drive, { spine: 0.1 + 0.14 * drive, chest: 0.06, twist: s * 0.24 * k0 * (sweep - 0.5), neck: -0.12, gaze });
    for (const q of [1, -1]) leg(h, q, q * 0.19, deck + 0.085, 0.02, k, q * 0.3, 0.1, 1);
    a.set(s * 0.16, deck + 1.42 - 0.12 * drive, 0.36 - 0.06 * sweep);
    b2.set(s * lerp(0.5, 0.62, back * (1 - back) * 4 * k0), lerp(0.05, u < 0.56 ? -0.2 : -0.2 + 0.5 * Math.sin(Math.PI * back), k0), lerp(0.5, lerp(0.98, -0.12, sweep), k0));
    dir.subVectors(b2, a).normalize();
    paddle.position.copy(a);
    paddle.quaternion.setFromUnitVectors(DOWN, dir);
    arm(h, -s, a, k);
    arm(h, s, b2.copy(a).addScaledVector(dir, 0.78), k);
}

/** Sentado no caiaque: o remo de duas pás gira na altura do peito. */
function seated(h, paddle, deck, phase, k0, gaze) {
    const tilt = Math.sin(phase * TAU) * 0.62 * k0 + 0.12 * (1 - k0);
    const swing = -0.62 * Math.cos(phase * TAU) * k0;
    const k = torso(h, deck + 0.13, -0.12, 0.04, { spine: 0.08, chest: 0.05, twist: swing * 0.5, neck: -0.05, gaze });
    for (const s of [1, -1]) leg(h, s, s * 0.14, deck + 0.13, 0.78, k, s * 0.35, 1, 0.3, -0.55);
    paddle.position.set(0, deck + 0.45, 0.36);
    paddle.rotation.set(0, swing, -tilt, 'YZX');
    for (const s of [1, -1]) arm(h, s, a.set(s * 0.34, 0, 0).applyQuaternion(paddle.quaternion).add(paddle.position), k);
}

/** Caldo: cambalhota sob a espuma e volta à tona de peito. */
function drown(h, t, roll, pitch) {
    const b = h.bones, k = 1 / h.object.scale.y;
    const out = smoothstep(1.2, 2, t);
    b.hips.position.set(0, lerp(-0.45, -0.1, out) * k, 0);
    b.hips.rotation.set(lerp(1.57 + t * 5.2, 1.57 + TAU, out) + pitch, 0, lerp(Math.sin(t * 3) * 0.9, 0, out) - roll);
    b.spine.rotation.set(0.5 * (1 - out) - 0.2 * out, 0, 0);
    b.chest.rotation.set(0.3 * (1 - out) - 0.3 * out, 0, 0);
    b.neck.rotation.set(-0.5 * out, 0, 0);
    b.head.rotation.set(-0.4 * out, 0, 0);
    for (const s of [1, -1]) {
        const L = s > 0, w = t * 9 + s * 1.3;
        (L ? b.armL : b.armR).rotation.set(-1.9 + 0.7 * Math.sin(w), 0, s * (0.7 + 0.3 * Math.cos(w)));
        (L ? b.foreL : b.foreR).rotation.set(-0.7, 0, 0);
        (L ? b.thighL : b.thighR).rotation.set(-0.5 + 0.5 * Math.sin(w * 0.8), 0, s * 0.15);
        (L ? b.shinL : b.shinR).rotation.set(0.8 + 0.3 * Math.cos(w * 0.8), 0, 0);
        (L ? b.footL : b.footR).rotation.set(0.6, 0, 0);
    }
}

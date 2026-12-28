/**
 * O laço da partida: junta regra, física, IA, câmera e som. Não conhece o HTML; fala com `ui`.
 *
 * A física anda em passos de 1 ms e o que aparece é uma pose copiada dela. Quando a regra muda as
 * peças de lugar (cobrança, saída), a pose caminha até lá como se uma mão levasse cada botão.
 */
import * as THREE from 'three';
import {
    BALL, BUTTON, FIELD, GOAL, H, VMAX,
    aim, clearPath, cloneWorld, contactSpeed, copyWorld, flick, powerFor, step, throwBall
} from './physics.js?v=1';
import { Match, clampKeeper } from './match.js?v=1';
import { DrillMatch } from './drills.js?v=1';
import { LEVELS, finish, keeperSpot, rng, shake, snapshot, think } from './ai.js?v=1';
import { INK } from './view.js?v=1';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = t => t * t * (3 - 2 * t);
/** Tremor da mão de quem joga: existe, mas é bem menor que o da IA fácil. */
const HAND = { hand: 0.14, force: 0.03 };
const KEEPER_TIME = 8;
const FRAME = 20 * 3 + 7 + 6;

const freshPose = () => ({
    d: Array.from({ length: 20 }, () => ({ x: 0, y: 0, a: 0, z: 0 })),
    b: { x: 0, y: 0, z: BALL.r, q: new THREE.Quaternion() }, k: [{ x: 0, y: 0, a: 0, z: 0 }, { x: 0, y: 0, a: 0, z: 0 }]
});

/** IA num worker; se o navegador recusar, o mesmo cálculo roda aos pedaços entre os quadros. */
class Brain {
    constructor() {
        this.job = 0;
        this.wait = new Map();
        try {
            this.worker = new Worker(new URL('./ai-worker.js?v=1', import.meta.url), { type: 'module' });
            this.worker.onmessage = ({ data }) => {
                this.wait.get(data.job)?.(data.act);
                this.wait.delete(data.job);
            };
            this.worker.onerror = () => {
                this.worker?.terminate();
                this.worker = null;
                for (const [, go] of this.wait) go(null);
                this.wait.clear();
            };
        } catch { this.worker = null; }
    }

    async ask(state, level, seed) {
        if (this.worker) {
            const job = ++this.job;
            const act = await new Promise(resolve => {
                this.wait.set(job, resolve);
                this.worker.postMessage({ job, state, level, seed });
                setTimeout(() => { if (this.wait.delete(job)) resolve(null); }, 7000);
            });
            if (act) return act;
        }
        const gen = think(state, level, seed);
        for (;;) {
            const end = performance.now() + 6;
            while (performance.now() < end) {
                const r = gen.next();
                if (r.done) return r.value;
            }
            await new Promise(r => setTimeout(r));
        }
    }

    dispose() {
        this.worker?.terminate();
    }
}

export class Game {
    constructor({ view, sound, ui, settings }) {
        Object.assign(this, { view, sound, ui, settings });
        this.brain = new Brain();
        this.pose = freshPose();
        this.sim = null;
        this.active = false;
        this.paused = false;
        this.frames = [];
        this.spin = new THREE.Quaternion();
        this.random = rng(Date.now() % 1e9);
        this.reset();
    }

    reset() {
        this.token = (this.token ?? 0) + 1;
        this.pick = -1;
        this.chip = false;
        this.pull = null;
        this.keys = { angle: null, power: 0.4 };
        this.move = null;
        this.hold = 0;
        this.replay = null;
        this.asked = false;
        this.act = null;
        this.acc = 0;
        this.keeperLeft = 0;
        this.guess = null;
        this.slide = 0;
    }

    /** o: { kind: 'ia' | 'dois' | 'copa' | 'treino', level, minutes, teams, drill } */
    start(o) {
        this.reset();
        this.conf = o;
        this.human = [true, o.kind === 'dois'];
        this.match = o.kind === 'treino' ? new DrillMatch(o.drill) : new Match({ minutes: o.minutes, patience: o.kind === 'dois' ? 45 : 40, kickoff: 0 });
        this.sim = cloneWorld(this.match.w);
        this.match.w.sounds = [];
        this.view.pieces.setTeams(o.teams);
        this.snap();
        this.active = true;
        this.paused = false;
        this.view.zoom = 0;
        this.ui.begin(this);
        this.flushNews();
        this.ui.sync(this);
    }

    stop() {
        this.active = false;
        this.reset();
        this.view.clearMarks();
        this.view.flushMarks();
        this.view.pieces.setPick(null);
    }

    get drill() {
        return this.conf?.kind === 'treino';
    }

    /** É hora de alguém de carne e osso jogar? */
    get yours() {
        const m = this.match;
        return this.active && !this.paused && !this.busy && m.phase === 'ready' && this.human[m.turn];
    }

    get keeping() {
        const m = this.match;
        return this.active && !this.paused && !this.busy && m.phase === 'keeper' && this.human[1 - m.turn];
    }

    get busy() {
        return Boolean(this.move || this.replay || this.hold > 0);
    }

    // ---------- pose ----------

    snap() {
        const { w } = this.match, { pose } = this;
        w.d.forEach((d, i) => Object.assign(pose.d[i], { x: d.x, y: d.y, a: d.a, z: 0 }));
        Object.assign(pose.b, { x: w.b.x, y: w.b.y, z: w.b.z });
        w.k.forEach((k, i) => Object.assign(pose.k[i], { x: k.x, y: k.y, a: k.a, z: 0 }));
        this.dirty = true;
    }

    /** Leva a pose até onde a regra pôs as peças. Quem andou pouco só desliza; o resto é levantado. */
    glide(time = 0.6) {
        const { w } = this.match, { pose } = this, list = [];
        const add = (p, q, big) => {
            const l = Math.hypot(p.x - q.x, p.y - q.y), turn = q.a === undefined ? 0 : Math.atan2(Math.sin(q.a - p.a), Math.cos(q.a - p.a));
            if (l > 0.4 || Math.abs(turn) > 0.01 || Math.abs((p.z ?? 0) - (q.z ?? 0)) > 0.3) {
                list.push({ p, x0: p.x, y0: p.y, z0: p.z ?? 0, a0: p.a, x1: q.x, y1: q.y, z1: q.z ?? 0, turn, lift: l > 12 ? Math.min(46, 14 + l * 0.05) * big : 0, wait: Math.min(0.35, l / 4200) });
            }
        };
        w.d.forEach((d, i) => add(pose.d[i], { x: d.x, y: d.y, a: d.a, z: 0 }, 1));
        w.k.forEach((k, i) => add(pose.k[i], { x: k.x, y: k.y, a: k.a, z: 0 }, 0.7));
        add(pose.b, { x: w.b.x, y: w.b.y, z: w.b.z }, 0.7);
        if (list.length) this.move = { t: 0, time, list };
    }

    advanceMove(dt) {
        const m = this.move;
        m.t += dt / m.time;
        for (const o of m.list) {
            const t = ease(clamp((m.t * 1.35 - o.wait), 0, 1));
            o.p.x = o.x0 + (o.x1 - o.x0) * t;
            o.p.y = o.y0 + (o.y1 - o.y0) * t;
            o.p.z = o.z0 + (o.z1 - o.z0) * t + Math.sin(Math.PI * t) * o.lift;
            if (o.a0 !== undefined) o.p.a = o.a0 + o.turn * t;
        }
        this.dirty = true;
        if (m.t >= 1) {
            this.move = null;
            this.snap();
        }
    }

    // ---------- mira ----------

    /**
     * Que botão manda a bola em (dx, dy)? Com um botão travado pelo toque, só ele. Senão ganha o de
     * caminho mais curto e corte mais cheio; caminho bloqueado só entra se não houver outro.
     */
    choose(dx, dy, power) {
        const { match, pick, chip } = this, { w } = match, legal = match.legal();
        let best = null;
        for (const id of pick >= 0 && legal.includes(pick) ? [pick] : legal) {
            let a = aim(w.d[id], w.b, dx, dy, power, chip);
            if (!a) continue;
            // batida de lado passa só v·cos θ para a bola: compensa, para a força puxada valer o mesmo em qualquer corte
            if (a.cos < 0.97) a = aim(w.d[id], w.b, dx, dy, powerFor(Math.min(contactSpeed(power) / Math.max(a.cos, 0.35), VMAX)), chip) ?? a;
            const clear = clearPath(w, id, a.cx, a.cy);
            const cost = a.L + (1 - a.cos) * 420 + (clear ? 0 : 5000) + (a.ok ? 0 : 900) - (this.guess?.id === id ? 40 : 0);
            if (!best || cost < best.cost) best = { id, cost, clear, ...a };
        }
        return best;
    }

    /** Mira livre: o botão sai direto no sentido oposto ao puxão, sem ajuda para achar a bola. */
    raw(dx, dy, power) {
        const { match, pick } = this, legal = match.legal(), { b, d } = match.w;
        let id = legal.includes(pick) ? pick : -1, near = Infinity;
        if (id < 0) for (const i of legal) {
            const ex = b.x - d[i].x, ey = b.y - d[i].y, l = Math.hypot(ex, ey), q = l * (2 - (ex * dx + ey * dy) / (l || 1));
            if (q < near) { near = q; id = i; }
        }
        const v0 = 260 + (VMAX - 260) * power ** 1.6;
        return { id, vx: dx * v0, vy: dy * v0, v0, ux: dx, uy: dy, clear: true, ok: true, free: true };
    }

    /** Ensaia o lance na mesma física e guarda o começo do caminho da bola. */
    preview(shot) {
        const { sim, match } = this;
        copyWorld(sim, match.w);
        const path = [], side = match.turn === 0 ? 1 : 0;
        if (shot.id < 0) throwBall(sim, match.turn, shot.vx, shot.vy, shot.vz);
        else flick(sim, shot.id, shot.vx, shot.vy, this.chip);
        const { x, y } = sim.b;
        let run = 0, px = x, py = y, last = -99, foul = false;
        while (sim.t < 1.8) {
            step(sim);
            if (sim.log.foul >= 0) { foul = true; break; }
            const l = Math.hypot(sim.b.x - px, sim.b.y - py);
            run += l;
            px = sim.b.x;
            py = sim.b.y;
            if (run < 290 && run - last > 14) { path.push([px, py, sim.b.z]); last = run; }
            if (sim.log.goal >= 0 || !sim.b.live || (sim.log.ball && Math.hypot(sim.b.vx, sim.b.vy) < 12)) break;
        }
        return { path, foul, goal: sim.log.goal === side, hits: sim.log.ball };
    }

    /** Puxão atual: sentido da bola no campo e força de 0 a 1. */
    setPull(dx, dy, power) {
        if (!this.yours) return;
        this.pull = { dx, dy, power };
        const m = this.match;
        if (m.restart && m.restart.id < 0) {
            const v = 260 + 1500 * power, up = this.chip ? 0.55 : 0.12;
            this.guess = { id: -1, vx: dx * v, vy: dy * v, vz: v * up, ux: dx, uy: dy, clear: true, ok: true };
        } else this.guess = this.settings.free ? this.raw(dx, dy, power) : this.choose(dx, dy, power);
        if (this.guess) Object.assign(this.guess, this.preview(this.guess));
    }

    cancelPull() {
        this.pull = null;
        this.guess = null;
    }

    release() {
        const { guess, match, pull } = this;
        this.pull = null;
        this.guess = null;
        if (!this.yours || !guess || !pull) return false;
        if (!guess.ok) {
            this.ui.say('Longe demais para essa força. Solte mais perto ou escolha outro botão.', 'dica');
            return false;
        }
        if (guess.goal && !match.shot && match.canShoot()) {
            this.announce();
            return true;
        }
        this.fire(guess, pull.power, HAND);
        return true;
    }

    announce() {
        if (!this.yours || !this.match.announce()) return;
        this.flushNews();
        this.toKeeper();
        this.ui.sync(this);
    }

    fire(shot, power, hand) {
        const m = this.match;
        this.recordFrom();
        if (shot.id < 0) m.throwIn(shot.vx, shot.vy, shot.vz);
        else {
            const [vx, vy] = hand ? shake(shot.vx, shot.vy, hand, this.random) : [shot.vx, shot.vy];
            if (!m.play(shot.id, vx, vy, shot.chip ?? this.chip)) return;
            const d = m.w.d[shot.id];
            this.sound.flick(power, d.x);
            this.stroke = { d: { x: d.x, y: d.y }, ux: shot.ux ?? vx / Math.hypot(vx, vy), uy: shot.uy ?? vy / Math.hypot(vx, vy), t: 0, power };
            if (this.settings.haptics && this.human[m.turn]) navigator.vibrate?.(8 + power * 14);
        }
        this.pick = -1;
        this.keys.angle = null;
        this.acc = 0;
        this.ui.played(this);
        this.ui.sync(this);
    }

    /** Toque curto: escolhe o botão mais perto do dedo, ou solta a escolha. */
    tapAt(px, py) {
        if (!this.yours) return;
        const legal = this.match.legal();
        let best = -1, near = 38;
        for (const id of legal) {
            const d = this.pose.d[id], s = this.view.screen(d.x, d.y, BUTTON.h), l = Math.hypot(s.x - px, s.y - py);
            if (l < near) { near = l; best = id; }
        }
        this.pick = best === this.pick ? -1 : best;
        if (best >= 0) this.sound.ui();
        this.ui.sync(this);
    }

    cycle(dir) {
        if (!this.yours) return;
        const { b, d } = this.match.w, legal = this.match.legal().sort((p, q) => Math.hypot(d[p].x - b.x, d[p].y - b.y) - Math.hypot(d[q].x - b.x, d[q].y - b.y));
        if (!legal.length) return;
        const i = legal.indexOf(this.pick);
        this.pick = legal[(i + dir + legal.length) % legal.length];
        this.keyAim(0, 0);
    }

    keyAim(turn, push) {
        if (!this.yours) return;
        const k = this.keys, { b } = this.match.w, s = this.match.turn ? -1 : 1;
        k.angle ??= Math.atan2(-b.y, s * FIELD.x - b.x);
        k.angle += turn;
        k.power = clamp(k.power + push, 0.04, 1);
        this.setPull(Math.cos(k.angle), Math.sin(k.angle), k.power);
        if (this.pull) this.pull.keyboard = true;
    }

    toggleChip(v = !this.chip) {
        this.chip = v;
        if (this.pull) this.setPull(this.pull.dx, this.pull.dy, this.pull.power);
        this.ui.sync(this);
    }

    // ---------- goleiro ----------

    toKeeper() {
        const m = this.match, t = 1 - m.turn, line = m.restart?.type === 'penalti';
        this.keeperLeft = KEEPER_TIME;
        if (this.human[t]) {
            const s = keeperSpot(m.w, t, { out: line ? 8 : 26, err: 14 }, this.random, line);
            m.placeKeeper(s.x, s.y, 0);
            this.ui.keeper(true, this);
        }
        this.glide(0.45);
    }

    moveKeeper(x, y) {
        if (!this.keeping) return;
        const m = this.match, t = 1 - m.turn, { b } = m.w, line = m.restart?.type === 'penalti';
        // o rótulo acompanha a bola, como quem gira a caixa com os dedos
        const yaw = line ? 0 : clamp(Math.atan2(b.y - y, Math.abs(b.x - x)) * (t ? -1 : 1), -0.5, 0.5);
        const q = clampKeeper(m.w, t, x, y, yaw, line);
        m.placeKeeper(q.x, q.y, yaw);
        this.snap();
    }

    keeperDone() {
        if (this.match?.phase !== 'keeper') return;
        this.match.keeperReady();
        this.ui.keeper(false, this);
        this.glide(0.3);
        this.flushNews();
        this.ui.sync(this);
    }

    // ---------- gravação e replay ----------

    recordFrom() {
        this.frames.length = 0;
        this.contact = 0;
        this.shooter = null;
    }

    record() {
        const { w } = this.match, f = new Float32Array(FRAME), { q } = this.pose.b;
        w.d.forEach((d, i) => { f[i * 3] = d.x; f[i * 3 + 1] = d.y; f[i * 3 + 2] = d.a; });
        f.set([w.b.x, w.b.y, w.b.z, q.x, q.y, q.z, q.w], 60);
        w.k.forEach((k, i) => f.set([k.x, k.y, k.a], 67 + i * 3));
        this.frames.push({ t: w.t, f });
        if (!this.contact && w.log.ball) this.contact = w.t;
    }

    playFrame(t) {
        const { frames, pose } = this;
        let i = 1;
        while (i < frames.length - 1 && frames[i].t < t) i++;
        const a = frames[i - 1], b = frames[i], k = clamp((t - a.t) / Math.max(1e-4, b.t - a.t), 0, 1), mix = j => a.f[j] + (b.f[j] - a.f[j]) * k;
        pose.d.forEach((d, j) => Object.assign(d, { x: mix(j * 3), y: mix(j * 3 + 1), a: mix(j * 3 + 2), z: 0 }));
        Object.assign(pose.b, { x: mix(60), y: mix(61), z: mix(62) });
        pose.b.q.fromArray(a.f, 63).slerp(this.spin.fromArray(b.f, 63), k);
        pose.k.forEach((o, j) => Object.assign(o, { x: mix(67 + j * 3), y: mix(68 + j * 3), a: mix(69 + j * 3), z: 0 }));
        this.dirty = true;
    }

    startReplay() {
        const { frames, view } = this;
        if (frames.length < 8 || view.calm) return this.afterGoal();
        const last = frames.at(-1), id = this.match.last.id, start = Math.max(0, this.contact - 0.32);
        const b0 = frames[0].f, s = last.f[60] < 0 ? -1 : 1;
        const kick = id >= 0 ? { x: b0[id * 3], y: b0[id * 3 + 1] } : { x: b0[60], y: b0[61] };
        this.replay = { t: start, end: last.t - 0.05, wait: 0.7, s, kick, side: this.random() < 0.5 ? 1 : -1, net: this.random() < 0.6, cut: -1 };
        this.ui.replay(true);
        return undefined;
    }

    advanceReplay(dt) {
        const r = this.replay, { view, pose } = this;
        const close = this.contact + 0.10, slow = r.t < close ? 0.42 : 0.3 + 0.25 * clamp((r.t - close) * 2.4, 0, 1);
        r.t = Math.min(r.end, r.t + dt * slow);
        this.playFrame(r.t);
        const { b } = pose, scene = r.t < close ? 0 : 1;
        if (scene === 0) {
            const dx = b.x - r.kick.x, dy = b.y - r.kick.y, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l;
            const px = b.x - ux * 120 - uy * 150 * r.side, py = b.y - uy * 120 + ux * 150 * r.side;
            view.set({ pos: [px / 1000, 0.062, -py / 1000], look: [(b.x + ux * 20) / 1000, 0.006, -(b.y + uy * 20) / 1000], fov: view.portrait ? 58 : 36, aperture: 1.5 });
        } else if (r.net) {
            view.set({ pos: [r.s * (FIELD.x + 215) / 1000, 0.13, r.side * 0.1], look: [b.x / 1000 - r.s * 0.02, 0.012 + b.z / 2400, -b.y / 1000], fov: view.portrait ? 60 : 38, aperture: 1.3 });
        } else {
            view.set({ pos: [r.s * (FIELD.x - 190) / 1000, 0.075, r.side * 0.235], look: [(b.x * 0.5 + r.s * FIELD.x * 0.5) / 1000, 0.02, -b.y / 2000], fov: view.portrait ? 62 : 40, aperture: 1.3 });
        }
        if (scene !== r.cut) {
            r.cut = scene;
            view.cut();
        }
        if (r.net && scene === 1 && !r.netted && Math.abs(b.x) > FIELD.x + 30 && this.lastNet) {
            r.netted = true;
            view.table.netHit(this.lastNet);
            this.sound.hit({ type: 'net', force: 700, x: b.x });
        }
        if (r.t >= r.end) r.wait -= dt;
        if (r.wait <= 0) this.endReplay();
    }

    endReplay() {
        if (!this.replay) return;
        this.replay = null;
        this.ui.replay(false);
        this.afterGoal();
        this.view.aimCamera(this.settings.camera === 'cima' ? 'cima' : 'mesa', { x: 0, y: 0, wide: true }, 9);
        this.view.cut();
    }

    afterGoal() {
        if (this.match.phase === 'end') return this.over();
        this.glide(0.9);
        this.flushNews();
        this.ui.sync(this);
        return undefined;
    }

    // ---------- laço ----------

    flushNews() {
        for (const n of this.match.news.splice(0)) this.ui.news(n, this);
    }

    over() {
        if (this.ended) return;
        this.ended = true;
        this.sound.whistle(this.drill ? 1 : 3);
        this.ui.finish(this);
    }

    update(dt) {
        const m = this.match, { view, sound } = this;
        this.ended = m.phase === 'end' ? this.ended : false;
        if (this.stroke) {
            this.stroke.t += dt * 5.5;
            if (this.stroke.t > 1) this.stroke = null;
        }
        if (this.replay) return this.advanceReplay(dt);
        if (this.hold > 0) {
            this.hold -= dt;
            if (this.hold <= 0) this.startReplay();
            return undefined;
        }
        if (this.move) {
            this.advanceMove(dt);
            return undefined;
        }
        if (m.phase === 'moving') return this.simulate(dt);
        if (m.phase === 'half') {
            if (!this.resting) {
                this.resting = true;
                sound.whistle(2);
                this.ui.half(this);
            }
            return undefined;
        }
        if (m.phase === 'end') return this.over();
        if (m.phase === 'keeper') {
            this.keeperLeft -= dt;
            this.ui.keeperClock(this.keeperLeft / KEEPER_TIME);
            if (this.human[1 - m.turn]) {
                if (this.keeperLeft <= 0) this.keeperDone();
            } else if (this.keeperLeft < KEEPER_TIME - 0.55) {
                const t = 1 - m.turn, k = keeperSpot(m.w, t, LEVELS[this.conf.level].keeper, this.random, m.restart?.type === 'penalti');
                m.placeKeeper(k.x, k.y, k.a);
                this.keeperDone();
            }
            return undefined;
        }
        const human = this.human[m.turn], teach = this.ui.teaching;
        const before = m.phase;
        // com a dica do primeiro lance aberta o relógio espera
        if (!teach) m.time(dt, human);
        if (m.news.length) {
            this.cancelPull();
            this.flushNews();
            this.glide();
            this.ui.sync(this);
        }
        if (m.phase !== before) return undefined;
        if (!human) this.think(dt);
        this.ui.clock(this);
        return undefined;
    }

    kickSecondHalf() {
        this.resting = false;
        this.match.secondHalf();
        this.glide(0.9);
        this.flushNews();
        this.ui.sync(this);
    }

    think(dt) {
        const m = this.match;
        if (!this.asked) {
            this.asked = true;
            this.act = null;
            this.poise = 0;
            const { token } = this;
            this.brain.ask(snapshot(m), this.conf.level, (this.random() * 1e9) | 0).then(act => {
                if (token === this.token) this.act = act;
            }, () => {
                if (token === this.token) this.act = finish(think(snapshot(m), 'facil', 1));
            });
        }
        if (!this.act) return;
        // encosta a palheta e respira antes de jogar: dá para ler a jogada
        this.poise += dt;
        const { act } = this;
        if (act.announce) {
            if (this.poise < 0.35) return;
            this.asked = false;
            this.act = null;
            if (m.announce()) {
                this.flushNews();
                this.toKeeper();
                this.ui.sync(this);
            }
            return;
        }
        if (this.poise < (m.shot ? 0.95 : 0.62)) return;
        this.asked = false;
        this.act = null;
        if (act.id >= 0 && !m.legal().includes(act.id)) return;
        this.fire(act, clamp(Math.hypot(act.vx, act.vy) / VMAX, 0.1, 1), LEVELS[this.conf.level]);
    }

    simulate(dt) {
        const m = this.match, { w } = m, { pose, sound } = this;
        this.acc += Math.min(dt, 0.05);
        let done = false, live = 0;
        while (this.acc >= H) {
            this.acc -= H;
            live += H;
            // giro da bola: ω do campo (x, y, z) vira (x, z, −y) no three
            const { b } = w, r = Math.hypot(b.wx, b.wy, b.wz);
            if (r > 0.2) {
                const s = Math.sin(r * H / 2) / r;
                pose.b.q.premultiply(this.spin.set(b.wx * s, b.wz * s, -b.wy * s, Math.cos(r * H / 2)));
            }
            const t = w.t, goal = w.log.goal;
            if (Math.floor(t / 0.008) !== Math.floor((t + H) / 0.008)) this.record();
            if (m.tick()) { done = true; break; }
            if (w.log.goal >= 0 && goal < 0) this.crossed();
        }
        for (const s of w.sounds.splice(0)) sound.hit(s);
        if (w.net) {
            this.view.table.netHit(w.net);
            this.lastNet = w.net;
            w.net = null;
        }
        if (!this.drill) m.clock = Math.max(0, m.clock - live);
        this.ui.clock(this);
        if (!done) {
            this.snap();
            return undefined;
        }
        pose.b.q.normalize();
        this.asked = false;
        this.act = null;
        if (m.last.goal) {
            this.flushGoal();
            this.hold = 1.15;
        } else {
            this.glide();
            this.flushNews();
            if (m.phase === 'end') this.over();
        }
        this.ui.sync(this);
        return undefined;
    }

    /** A bola acabou de cruzar a linha: a festa não espera a bola parar. */
    crossed() {
        const m = this.match, own = m.w.log.goal === m.turn;
        if (own || (m.shot && m.w.log.foul < 0 && !m.w.log.ownBefore)) {
            this.sound.roar(true);
            this.view.shake = 0.5;
            if (this.settings.haptics) navigator.vibrate?.([30, 40, 90]);
        }
    }

    /** Só a notícia do gol sai agora; a da nova saída espera o replay. */
    flushGoal() {
        const { news } = this.match, i = news.findIndex(n => n.type === 'gol');
        const later = news.splice(i + 1);
        this.flushNews();
        news.push(...later);
    }

    /** Desenha guias e escolhe a câmera. Roda todo quadro, inclusive em pausa. */
    dress(dt) {
        const { view, match: m, pose, guess, pull } = this;
        view.clearMarks();
        const { b } = pose, px = 1 / Math.max(0.05, view.density(b.x, b.y));
        const idle = m.phase === 'ready' && !this.busy;
        if (!this.replay && !(this.hold > 0)) {
            // aro da bola em tamanho de tela: acha a bola até na mesa inteira do celular
            const pulse = view.calm ? 0.5 : 0.5 + 0.5 * Math.sin(view.time * 3.4), r = Math.max(BALL.r * view.grow + 3, 8 * px) + pulse * 1.6 * px;
            if (idle && !pull) view.dot(b.x, b.y, r, INK.cream, 0.34 + pulse * 0.2, 1 - 1.7 * px / r);
            else if (m.phase === 'moving') view.dot(b.x, b.y, r, INK.cream, 0.16, 1 - 1.4 * px / r);
        }
        if (idle && this.human[m.turn] && !this.paused) {
            for (const id of m.legal()) {
                const d = pose.d[id], mine = id === this.pick || id === guess?.id;
                view.dot(d.x, d.y, BUTTON.r + (mine ? 3.2 : 1.6) + px * (mine ? 1.6 : 0.8), mine ? INK.amber : INK.cream, mine ? 0.95 : 0.30, (BUTTON.r + (mine ? 0.8 : 0.6)) / (BUTTON.r + (mine ? 3.2 : 1.6) + px * (mine ? 1.6 : 0.8)));
            }
        }
        if (guess && pull) this.drawAim(px);
        let press = null;
        if (guess && pull && guess.id >= 0) press = [pose.d[guess.id], guess.ux, guess.uy, pull.power, 0];
        else if (this.act && !this.act.announce && this.act.id >= 0 && idle) {
            const l = Math.hypot(this.act.vx, this.act.vy) || 1;
            press = [pose.d[this.act.id], this.act.vx / l, this.act.vy / l, clamp(this.poise * 1.3, 0, 0.8), 0];
        } else if (this.stroke) press = [this.stroke.d, this.stroke.ux, this.stroke.uy, this.stroke.power * (1 - this.stroke.t), this.stroke.t];
        view.pieces.setPick(...(press ?? [null]));
        view.flushMarks();
        if (this.replay) return;
        this.camera(dt);
    }

    drawAim(px) {
        const { view, guess, pull, match: m, pose } = this;
        const good = guess.clear && guess.ok && !guess.foul, ink = good ? (guess.goal ? INK.green : INK.cream) : INK.red;
        if (guess.id >= 0) {
            const d = pose.d[guess.id];
            if (!guess.free) {
                view.bar(d.x + guess.ux * (BUTTON.r + 2), d.y + guess.uy * (BUTTON.r + 2), guess.cx, guess.cy, Math.max(0.8, px * 0.8), good ? INK.amber : INK.red, 0.75);
                if (guess.L > 6) view.dot(guess.cx, guess.cy, BUTTON.r, good ? INK.amber : INK.red, 0.6, 1 - Math.max(1, px * 1.2) / BUTTON.r);
            } else view.bar(d.x + guess.ux * 26, d.y + guess.uy * 26, d.x + guess.ux * (40 + 130 * pull.power), d.y + guess.uy * (40 + 130 * pull.power), Math.max(0.9, px), INK.amber, 0.85);
        }
        guess.path.forEach(([x, y, z], i) => {
            // cavada: a sombra segue no tampo e o ponto cresce com a altura
            const k = 1 - i / 24;
            view.dot(x, y, Math.max(1.6, 2 * px) * (1 + Math.min(1.4, z / 45)), ink, 0.92 * Math.max(0.12, k));
        });
        if (m.shot || guess.goal) {
            const s = m.turn ? -1 : 1;
            view.bar(s * (FIELD.x + 3), -GOAL.half, s * (FIELD.x + 3), GOAL.half, Math.max(1.4, px * 1.4), guess.goal ? INK.green : INK.cream, guess.goal ? 0.95 : 0.35);
        }
    }

    camera(dt) {
        const { view, match: m, pose, settings, guess, pull } = this, { b } = pose, human = this.human[m.turn];
        if (pull && !pull.keyboard) return;
        const s = m.turn ? -1 : 1;
        if (m.phase === 'keeper' || (m.shot && !this.drill && m.phase !== 'moving')) {
            const wide = Math.abs(b.x) < 300;
            view.aimCamera(settings.camera === 'cima' ? 'cima' : 'mesa', { x: wide ? 0 : s * 430, y: b.y * 0.3, wide }, dt);
            return;
        }
        if (settings.camera === 'botao' && human && m.phase === 'ready' && !this.busy) {
            const id = guess?.id ?? this.pick, d = pose.d[id >= 0 ? id : this.nearest()] ?? b;
            const tx = guess ? guess.ux : b.x - d.x, ty = guess ? guess.uy : b.y - d.y, l = Math.hypot(tx, ty) || 1;
            view.aimCamera('botao', { bx: d.x, by: d.y, ux: tx / l, uy: ty / l }, dt);
            return;
        }
        view.aimCamera(settings.camera === 'cima' ? 'cima' : 'mesa', { x: b.x + s * 110, y: b.y * 0.9, wide: this.move?.time > 0.8 || m.restart?.type === 'saida' }, dt);
    }

    nearest() {
        const { b, d } = this.match.w;
        let best = -1, near = Infinity;
        for (const id of this.match.legal()) {
            const l = Math.hypot(d[id].x - b.x, d[id].y - b.y);
            if (l < near) { near = l; best = id; }
        }
        return best;
    }

    frame(dt) {
        if (!this.active) return;
        if (!this.paused) this.update(dt);
        this.dress(dt);
        this.view.place(this.pose, this.dirty || this.view.time < 1);
        this.dirty = false;
    }
}


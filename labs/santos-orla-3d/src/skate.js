/**
 * Skate do jogador: anda em qualquer piso duro, sobe rampa e entra no bowl.
 *
 * Regras (y para cima, θ = inclinação do piso no rumo, v = velocidade no rumo, − = de ré):
 *   chão      a = −g·sen θ − atrito(piso) ; remada a cada 0,95 s até 5,6 m/s (8,2 com corrida)
 *   rampa     sem remar: no embalo, segurar para a frente bombeia 1,9 m/s² até 9,5 m/s
 *   voo       sai do chão quando a parábola passa acima do piso seguinte; g = 11 no ar
 *   ollie     vy += 4,2 m/s · no ar o lado gira o corpo a 6 rad/s
 *   vert      saiu de parede com θ > 0,85: volta para dentro da pista e vira 180° no ar
 *   pouso     tábua atravessada (> 52° do rumo), giro de tábua incompleto ou pancada > 8,8 m/s = tombo
 *   grind     a menos de 45 cm de um corrimão ou da mureta da praia, descendo, a tábua encaixa
 *   linha     manobras seguidas somam; a cada uma o multiplicador sobe 1. Fecha 1,1 s depois da última
 *   prêmio    na pista do emissário, R$ 1 a cada 100 pontos da linha, até R$ 80
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { P } from './props.js';
import { limb } from './bike.js';
import { surfaceAt } from './livre.js';
import { RAILS, inSkatepark, smoothWall } from './emissario.js';
import { LAND_Y, WALK, WALK_EAST, WALK_WEST, ZONES, groundY, hasSand, platformAt, seaDepth, unwarpZ, warpZ } from './config.js';
import { wallGap } from './player.js';
import { clamp, damp, lerp, smoothstep } from '../../shared/gfx/core.js';

const G = 9.81, AIR = 11, POP = 4.2;
const BASE = 0.22;           // m do centro a cada eixo
const RADIUS = 0.27;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const TAU = Math.PI * 2;

/** Skate de 80 cm ao longo de x: shape com pontas erguidas, trucks e rodas; topo a 10,5 cm. */
export function skateboardGeometry() {
    const g = new THREE.BoxGeometry(0.8, 0.012, 0.2, 14, 1, 4);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
        const x = p.getX(i);
        const end = Math.max(0, Math.abs(x) - 0.27) / 0.13;
        p.setY(i, p.getY(i) + 0.098 + end * end * 0.045);
        p.setZ(i, p.getZ(i) * Math.sqrt(Math.max(0.12, 1 - end * end * 0.8)));
    }
    g.computeVertexNormals();
    const parts = [P.geo(g, 0x23211f)];
    for (const x of [-0.2, 0.2]) {
        parts.push(P.box(0.05, 0.035, 0.1, x, 0.072, 0, 0x9aa0a3), P.box(0.02, 0.02, 0.2, x, 0.05, 0, 0x9aa0a3));
        for (const z of [-0.095, 0.095]) parts.push(P.geo(new THREE.CylinderGeometry(0.027, 0.027, 0.032, 14).rotateX(Math.PI / 2).translate(x, 0.028, z), 0xf1ede0));
    }
    return mergeGeometries(parts.map((q2) => q2.index ? q2.toNonIndexed() : q2));
}

/** O skate do jogador tem o fundo pintado, que aparece no giro da tábua. */
function heroBoard() {
    const under = new THREE.BoxGeometry(0.56, 0.004, 0.176).translate(0, 0.0905, 0);
    const wave = [];
    for (let i = 0; i < 5; i++) wave.push(P.box(0.07, 0.003, 0.05, -0.2 + i * 0.1, 0.0875, i % 2 ? 0.03 : -0.03, i % 2 ? 0xf4f1e6 : 0x16405c));
    const g = mergeGeometries([skateboardGeometry(), ...[P.geo(under, 0xd9a432), ...wave].map((q) => q.index ? q.toNonIndexed() : q)]);
    return g.rotateY(-Math.PI / 2);
}

/** roll e yaw em voltas da tábua; a direção do analógico escolhe. */
const FLIPS = {
    neutral: { name: 'Kickflip', roll: 1, yaw: 0, points: 100 },
    left: { name: 'Heelflip', roll: -1, yaw: 0, points: 110 },
    right: { name: 'Varial flip', roll: 1, yaw: 0.5, points: 150 },
    back: { name: 'Pop shove-it', roll: 0, yaw: 0.5, points: 80 },
    front: { name: 'Kickflip', roll: 1, yaw: 0, points: 100 }
};
/** Segundo toque durante o giro: a tábua dá mais uma volta. */
const TWICE = { Kickflip: { name: '360 flip', yaw: 1, points: 240 }, Heelflip: { name: 'Laser flip', yaw: -1, points: 260 }, 'Varial flip': { name: 'Hardflip', roll: 1, yaw: -0.5, points: 230 }, 'Pop shove-it': { name: '360 shove-it', yaw: 1, points: 170 } };
const GRABS = { neutral: 'Indy', left: 'Melon', right: 'Mute', back: 'Tail grab', front: 'Nose grab' };
const FLIP_TIME = 0.42;
const stick = (input) => {
    const { forward: f, strafe: s } = input;
    if (Math.max(Math.abs(f), Math.abs(s)) < 0.45) return 'neutral';
    return Math.abs(s) > Math.abs(f) ? (s < 0 ? 'left' : 'right') : f > 0 ? 'front' : 'back';
};

export class Skate {
    constructor(player) {
        this.player = player;
        this.active = false;
        this.deck = new THREE.Mesh(heroBoard(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.15 }));
        this.deck.name = 'skate';
        this.deck.castShadow = true;
        this.deck.visible = false;
        this.onEvent = null;          // (tipo, dados) para som, texto e dinheiro
        this.carried = 0;             // s que a tábua ainda aparece debaixo do braço
        this.loose = null;            // tábua correndo sozinha depois do tombo
        this.clear();
    }

    get on() { return this.active && this.player.riding; }

    clear() {
        this.air = null;
        this.grind = null;
        this.flip = null;
        this.grab = '';
        this.grabbed = 0;
        this.manual = 0;
        this.push = 0;
        this.pushing = 0;
        this.crouch = 0.2;
        this.roll = 0;
        this.slip = 0;
        this.normal = { gx: 0, gz: 0 };
        this.pitch = this.bank = 0;
        this.combo = [];
        this.points = 0;
        this.calm = 0;
        this.landT = 9;
        this.held = this.jumped = false;
        this.lookT = 0;
        this.airborne = 0;
    }

    canUse() {
        const { x, cz } = this.player;
        if (platformAt(x, cz)) return true;
        return cz < ZONES.wall;
    }

    mount() {
        const p = this.player;
        this.clear();
        this.active = true;
        this.loose = null;
        p.riding = true;
        p.steerBy = 'look';
        p.steer = p.foot = p.effort = 0;
        p.bv = clamp(p.vx * Math.sin(p.yaw) + p.vz * Math.cos(p.yaw), 0, 4.5);
        this.entry = 0;
        this.hold();
        return 'Skate · ↑ rema · espaço dá ollie · C faz manobra · Z desce';
    }

    dismount() {
        const p = this.player;
        this.active = false;
        this.clear();
        p.riding = p.air = false;
        const v = Math.hypot(p.vx, p.vz), k = v > WALK.speed ? WALK.speed / v : 1;
        p.vx *= k;
        p.vz *= k;
        p.vy = p.lean = p.pitch = p.bv = p.steer = 0;
        p.mesh.rotation.set(0, wrap(p.yaw - p.look), 0);
        p.human.bones.hips.position.x = 0;
        p.yaw = p.look;
        this.carried = 22;
        return 'Skate debaixo do braço';
    }

    /** Prende a tábua sob os pés. */
    hold() {
        const { deck, player } = this;
        player.tilt.add(deck);
        deck.position.set(0, 0, 0);
        deck.rotation.set(0, 0, 0);
        deck.visible = true;
    }

    /** Tombo: o corpo vai para um lado e a tábua segue rodando. */
    bail(speed = Math.hypot(this.player.vx, this.player.vz)) {
        const p = this.player;
        const { x, z, yaw } = p;
        const vx = p.vx, vz = p.vz;
        const lost = this.points;
        this.active = false;
        p.riding = p.air = false;
        p.lean = p.pitch = p.bv = p.steer = p.vy = 0;
        p.human.bones.hips.position.x = 0;
        p.mesh.rotation.set(0, 0, 0);
        (p.root.parent ?? p.root).add(this.deck);
        this.loose = { x, z, yaw: yaw + (Math.random() - 0.5), v: clamp(speed * 0.8, 0.6, 5), side: Math.random() < 0.5 ? 1 : -1, t: 0, over: Math.random() < 0.4 };
        p.tumble(vx * 0.8, vz * 0.8);
        this.clear();
        this.emit('bail', { lost });
    }

    emit(type, data) { this.onEvent?.(type, data); }

    /** Cota do piso sob (x, z): terreno, rampa ou o objeto em cima do qual a tábua está. */
    height(x, z) {
        const p = this.player;
        const y = groundY(x, unwarpZ(x, z));
        return p.relief || p.air ? Math.max(y, p.standing(x, z)) : y;
    }

    slope() {
        const p = this.player;
        const s = Math.sin(p.yaw), c = Math.cos(p.yaw);
        const f = this.height(p.x + s * BASE, p.z + c * BASE), r = this.height(p.x - s * BASE, p.z - c * BASE);
        const a = this.height(p.x + c * 0.16, p.z - s * 0.16), b = this.height(p.x - c * 0.16, p.z + s * 0.16);
        const mid = this.height(p.x, p.z);
        const u = (f - r) / (2 * BASE), w = (a - b) / 0.32;
        this.normal.gx = u * s + w * c;
        this.normal.gz = u * c - w * s;
        return { y: Math.max(mid, (f + r) / 2), pitch: Math.atan(u), bank: Math.atan(w) };
    }

    add(name, points) {
        this.combo.push(name);
        this.points += Math.round(points);
        this.calm = 0;
        this.emit('trick', { name, points: Math.round(this.points), count: this.combo.length });
    }

    settle(dt) {
        if (!this.combo.length) return;
        if (this.air || this.grind || this.manual > 0.05) { this.calm = 0; return; }
        this.calm += dt;
        if (this.calm < 1.1) return;
        const { combo, points } = this;
        const score = Math.round(points) * combo.length;
        const park = inSkatepark(this.player.x, this.player.z);
        this.combo = [];
        this.points = 0;
        this.emit('line', { combo, score, park, cash: park ? Math.min(80, Math.floor(score / 100)) : 0 });
    }

    launch(vy, vert = false) {
        const p = this.player;
        const s = Math.sin(p.yaw), c = Math.cos(p.yaw);
        const vh = p.bv * Math.cos(this.pitch);
        p.air = true;
        p.vy = vy;
        this.air = { vx: s * vh, vz: c * vh, t: 0, spin: 0, turn: 0, vert, from: p.alt, top: p.alt };
        if (vert) {
            const g = this.normal;
            const l = Math.hypot(g.gx, g.gz) || 1;
            const nx = g.gx / l, nz = g.gz / l;      // para fora da pista
            const out = this.air.vx * nx + this.air.vz * nz;
            this.air.vx -= (out + 0.55) * nx;
            this.air.vz -= (out + 0.55) * nz;
            // O rumo que chega de volta à parede é o reflexo do que saiu.
            const hx = s * Math.sign(p.bv || 1), hz = c * Math.sign(p.bv || 1);
            const k = hx * nx + hz * nz;
            const back = Math.atan2(hx - 2 * k * nx, hz - 2 * k * nz);
            const now = Math.atan2(hx, hz);
            this.air.turn = wrap(back - now) || Math.PI;
            this.air.time = Math.max(0.35, 2 * vy / AIR);
        }
        p.survey();
    }

    startFlip(input) {
        const kind = FLIPS[stick(input)];
        this.flip = { ...kind, t: 0 };
        this.emit('flip');
    }

    update(dt, input) {
        const p = this.player;
        this.entry = Math.min(1, this.entry + dt / 0.28);
        this.landT += dt;
        const jump = input.jump && !this.jumped;
        const trick = input.trick && !this.held;
        this.jumped = !!input.jump;
        this.held = !!input.trick;
        if (this.flip) {
            this.flip.t += dt / FLIP_TIME;
            if (this.flip.t >= 1) {
                this.add(this.flip.name, this.flip.points);
                this.flip = null;
                this.emit('catch');
            }
        }
        const x0 = p.x, z0 = p.z;
        if (this.grind || this.air) {
            this.push = 0;
            this.pushing = damp(this.pushing, 0, 26, dt);
        }
        if (this.grind) this._grind(dt, input, jump);
        else if (this.air) this._air(dt, input, trick);
        else this._ground(dt, input, jump);
        if (!this.active) return;
        if (dt > 0 && !this.air) {
            p.vx = (p.x - x0) / dt;
            p.vz = (p.z - z0) / dt;
        }
        p.speed = Math.hypot(p.x - x0, p.z - z0) / dt;
        this.roll = (this.roll + p.bv * dt / 0.027) % TAU;
        this.follow(dt, input);
        this.settle(dt);
    }

    /** A vista vem atrás do deslocamento; quem arrasta a tela manda por 1,2 s. */
    follow(dt, input) {
        const p = this.player;
        const hand = Math.abs(input.strafe) > 0.02;
        p.byHand = hand;
        if (p.steerBy === 'look') this.lookT = 1.2;
        if (hand) this.lookT = 0;
        p.steerBy = 'hand';
        this.lookT -= dt;
        if (this.lookT > 0 || p.speed < 0.8) return;
        const way = this.air ? Math.atan2(this.air.vx, this.air.vz) : p.bv >= 0 ? p.yaw : p.yaw + Math.PI;
        if (this.air?.vert) return;
        p.look += wrap(way - p.look) * (1 - Math.exp(-(this.pitch * Math.sign(p.bv) > 0.5 ? 1.2 : 3.4) * dt));
    }

    _ground(dt, input, jump) {
        const p = this.player;
        const at = this.slope();
        const steep = Math.hypot(at.pitch, at.bank);
        const ramp = steep > 0.12;
        const floor = surfaceAt(p.x, p.cz);
        const raised = p.relief && at.y > groundY(p.x, p.cz) + 0.12;
        const rough = raised || floor.id === undefined ? 0 : { grama: 3.4, areia: 6, 'areia-firme': 4, água: 6 }[floor.id] ?? 0;
        let v = p.bv;
        // Areia: a rodinha de 54 mm afunda e trava. Devagar a tábua para e ele desce; embalado, tropeça.
        if (rough >= 4) {
            if (Math.abs(v) > 2.6) return this.bail(Math.abs(v));
            v -= Math.sign(v) * Math.min(Math.abs(v), 14 * dt);
            p.bv = v;
            p.x += Math.sin(p.yaw) * v * dt;
            p.z += Math.cos(p.yaw) * v * dt;
            p.cz = unwarpZ(p.x, p.z);
            p.alt = at.y;
            this.push = 0;
            this.stuck = (this.stuck || 0) + dt;
            if (this.stuck > 0.3) {
                this.stuck = 0;
                this.dismount();
                this.emit('stuck');
            }
            return;
        }
        this.stuck = 0;

        const go = Math.max(0, input.forward), stop = input.forward < -0.1;
        const top = (input.run ? 8.2 : 5.6) * (rough ? 0.3 : 1);
        // Remada: um pé no chão empurra durante um terço do ciclo.
        const want = go > 0.2 && !ramp && v > -0.4 && v < top && !this.manual;
        if (want || this.push > 0) {
            const before = this.push;
            this.push += dt / (input.run ? 0.8 : 0.95);
            if (before < 0.3 && this.push >= 0.3) this.emit('push');
            if (this.push >= 1) this.push = want ? 0 : -1;
        }
        if (this.push < 0) this.push = 0;
        this.pushing = damp(this.pushing, want || this.push > 0 ? 1 : 0, 10, dt);
        if (this.push > 0.3 && this.push < 0.66 && want) v += 12 * go * (1 - v / (top * 1.08)) * dt;
        if (ramp && go > 0.2 && Math.abs(v) > 0.8 && Math.abs(v) < 9.5) v += Math.sign(v) * 1.9 * dt;
        if (ramp && go > 0.2 && Math.abs(v) <= 0.8 && Math.abs(at.pitch) < 0.5) v += 3 * dt;

        v -= G * Math.sin(at.pitch) * dt;
        const drag = 0.2 + rough + 0.012 * v * v + (floor.id === 'piso' ? 0.12 : 0) + (stop && !ramp ? 5.4 : 0);
        v = Math.abs(v) <= drag * dt && Math.abs(at.pitch) < 0.03 ? 0 : v - Math.sign(v) * Math.min(Math.abs(v), drag * dt);
        this.slip = damp(this.slip, stop && Math.abs(v) > 2.2 && !ramp ? 1 : 0, 9, dt);
        if (stop && Math.abs(v) > 2.6 && !ramp) this.emit('slide');

        // curva: aponta com o lado; sem lado e remando, vai para onde se olha
        const hand = -input.strafe;
        const rate = Math.abs(v) < 0.8 ? 2.8 : 1.2 + 6 / (2 + Math.abs(v));
        let omega = hand * rate;
        if (Math.abs(hand) < 0.02 && this.lookT > 0 && go > 0.2 && !ramp) omega = clamp(3 * wrap(p.look - p.yaw), -rate, rate);
        // De ré a curva também acompanha o lado apertado na tela.
        p.yaw += omega * dt;
        this.bank = at.bank;
        const lean = clamp(Math.atan(Math.abs(v) * omega / G), -0.42, 0.42);
        p.lean = damp(p.lean, lean, 7, dt);

        // manual: equilíbrio nas rodas de trás por até 3,2 s
        if (input.trick && Math.abs(v) > 1 && !ramp && this.landT > 0.02) {
            const first = !this.manual;
            this.manual += dt;
            if (first && this.combo.at(-1) !== 'Manual') this.add('Manual', 40);
            this.points += 90 * dt;
            this.calm = 0;
            if (this.manual > 3.2) return this.bail();
        } else this.manual = 0;

        const s = Math.sin(p.yaw), c = Math.cos(p.yaw);
        const flat = v * Math.cos(at.pitch) * dt;
        const nx = p.x + s * flat, nz = p.z + c * flat;
        const here = at.y;
        // Degrau seco à frente: meio-fio passa com tranco, o resto derruba quem vem rápido.
        if (Math.abs(v) > 0.05 && !smoothWall(nx, nz)) {
            const d = Math.sign(v) * (Math.abs(flat) + 0.12);
            const rise = this.height(p.x + s * d, p.z + c * d) - this.height(p.x + s * (d - Math.sign(v) * 0.07), p.z + c * (d - Math.sign(v) * 0.07));
            if (rise > 0.2) {
                if (Math.abs(v) > 5) { p.bv = v; return this.bail(); }
                p.bv = -v * 0.15;
                this.emit('land', { hard: 0.5 });
                p.alt = damp(p.alt, here, 24, dt);
                return;
            }
            if (rise > 0.08) {
                v *= 0.55;
                this.landT = 0;
                this.emit('land', { hard: 0.35 });
            }
        }
        this.pitch = damp(this.pitch, at.pitch, 26, dt);
        p.bv = v;
        if (jump) {
            p.alt = here;
            this.launch(POP * Math.cos(at.pitch) + Math.max(0, v * Math.sin(at.pitch)), at.pitch * Math.sign(v) > 0.85 && smoothWall(p.x, p.z));
            this.air.pop = true;
            return this.emit('pop');
        }
        const moved = p._move(nx, nz, RADIUS);
        if (Math.abs(flat) > 1e-4 && moved < Math.abs(flat) * 0.4) {
            if (Math.abs(v) > 5.2) return this.bail();
            p.bv = v * 0.2;
        }
        const next = this.height(p.x, p.z);
        const vy = v * Math.sin(this.pitch);
        const fly = p.alt + vy * dt - 0.5 * AIR * dt * dt;
        const leave = Math.abs(at.pitch) > 0.85 && at.pitch * Math.sign(v) > 0;
        if (fly > next + 0.02 && (vy > 0.7 || p.alt - next > 0.12)) {
            this.launch(vy, leave);
            return;
        }
        // Na parede, a beirada: o piso acabou e ainda há velocidade para cima.
        if (leave && !smoothWall(p.x, p.z) && vy > 0.7) {
            p.x -= s * flat;
            p.z -= c * flat;
            p.cz = unwarpZ(p.x, p.z);
            this.launch(vy, true);
            return;
        }
        const target = Math.max(next, this.slope().y);
        p.alt = Math.max(target - 0.03, damp(p.alt, target, 40, dt));
        if (p.relief && next - groundY(p.x, p.cz) < 0.1) p.relief = null;
        this.crouch = damp(this.crouch, (ramp ? 0.35 + 0.4 * Math.max(0, -at.pitch * Math.sign(v)) : 0.18) + 0.45 * (1 - smoothstep(0, 0.35, this.landT)) + 0.15 * this.slip, 11, dt);
    }

    _air(dt, input, trick) {
        const p = this.player;
        const a = this.air;
        a.t += dt;
        p.vy -= AIR * dt;
        let spin = -input.strafe * (this.flip && stick(input) !== 'neutral' && this.flip.t < 0.3 ? 0 : 6) * dt;
        if (a.vert && a.t < a.time) {
            // A meia-volta do vert sai sozinha; o lado acrescenta giro.
            const k = smoothstep(0, 1, a.t / a.time) - smoothstep(0, 1, (a.t - dt) / a.time);
            spin += a.turn * k;
        } else if (!input.strafe && p.vy < 0 && !a.vert) {
            const way = Math.atan2(a.vx, a.vz);
            const off = Math.hypot(a.vx, a.vz) > 1 ? wrap(way - p.yaw) : 0;
            const near = Math.abs(off) < Math.PI / 2 ? off : wrap(off + Math.PI);
            spin += near * (1 - Math.exp(-5 * dt));
        }
        p.yaw += spin;
        a.spin += spin;

        if (trick && !this.flip && a.t > 0.04) this.startFlip(input);
        else if (trick && this.flip?.t < 0.6 && TWICE[this.flip.name]) {
            Object.assign(this.flip, TWICE[this.flip.name]);
            this.flip.t *= 0.75;
        }
        // Segurando depois do giro (ou num voo alto), a mão vai à tábua.
        this.grabbed = input.trick && !this.flip && a.t > 0.3 && p.alt - this.height(p.x, p.z) > 0.55 ? this.grabbed + dt : 0;
        if (this.grabbed > 0.12 && !this.grab) {
            this.grab = GRABS[stick(input)];
            this.add(this.grab, 90);
        }
        if (this.grab) {
            this.points += 160 * dt;
            if (!this.grabbed) this.grab = '';
        }

        const x = p.x + a.vx * dt, z = p.z + a.vz * dt;
        const want = Math.hypot(a.vx, a.vz) * dt;
        const moved = p._move(x, z, RADIUS);
        if (want > 1e-4 && moved < want * 0.4) {
            if (want / dt > 5.5) { p.vx = a.vx; p.vz = a.vz; return this.bail(); }
            a.vx *= 0.3;
            a.vz *= 0.3;
        }
        p.vx = a.vx;
        p.vz = a.vz;
        p.alt += p.vy * dt;
        a.top = Math.max(a.top, p.alt);
        this.pitch = damp(this.pitch, a.vert ? clamp(-this.pitchAt(a), -1.2, 1.2) : 0, a.vert ? 7 : 6, dt);
        this.bank = damp(this.bank, 0, 5, dt);
        p.lean = damp(p.lean, 0, 5, dt);
        this.crouch = damp(this.crouch, this.grab ? 0.95 : 0.25 + 0.55 * smoothstep(1.5, -2.5, Math.abs(p.vy) - 2), 10, dt);
        if (p.vy < 1 && this.catchRail()) return;
        const floor = this.height(p.x, p.z);
        if (p.alt > floor || p.vy > 0) {
            if (p.relief && !p.relief.covers(p.x, p.z)) p.survey();
            return;
        }
        this.land(floor);
    }

    /** No vert a frente aponta para cima na subida e para baixo na descida. */
    pitchAt(a) {
        return lerp(-1.1, 1.1, smoothstep(0.15, 0.85, a.t / a.time)) * (Math.cos(this.air.turn) < 0 ? 1 : 0.6);
    }

    land(floor) {
        const p = this.player;
        const a = this.air;
        const at = this.slope();
        const vy = p.vy;
        p.alt = floor;
        const s = Math.sin(p.yaw), c = Math.cos(p.yaw);
        const vh = Math.hypot(a.vx, a.vz);
        const along = a.vx * s + a.vz * c;
        const steep = Math.hypot(this.normal.gx, this.normal.gz);
        // Pancada = componente da velocidade contra o piso.
        const k = 1 / Math.sqrt(1 + steep * steep);
        const hit = Math.abs(vy - a.vx * this.normal.gx - a.vz * this.normal.gz) * k;
        const cross = vh > 2.2 && Math.abs(along) < vh * 0.62;
        const loose = this.flip && this.flip.t < 0.8;
        if (seaDepth(p.cz, p.x) > 0.1 && !platformAt(p.x, p.cz) || hit > 8.8 || cross || loose) return this.bail(vh);
        let v = along * Math.cos(at.pitch) + vy * Math.sin(at.pitch);
        if (Math.abs(at.pitch) < 0.25) v = along * 0.97;
        if (this.flip) {
            this.add(this.flip.name, this.flip.points);
            this.flip = null;
        }
        const turns = Math.round(Math.abs(a.spin - (a.vert ? a.turn : 0)) / Math.PI);
        const high = a.top - Math.max(a.from, floor);
        if (turns) this.add(`${turns * 180}`, turns * 120);
        else if (a.vert && high > 0.35) this.add('Aéreo', 80 + high * 160);
        else if (a.pop && !this.combo.length && a.t > 0.3) this.add('Ollie', 30);
        if (p.relief && floor > groundY(p.x, p.cz) + 0.25) this.add('Em cima', 90);
        p.bv = v;
        p.air = false;
        p.vy = 0;
        this.air = null;
        this.grab = '';
        this.grabbed = 0;
        this.landT = 0;
        this.pitch = at.pitch;
        this.emit('land', { hard: clamp(hit / 7, 0.2, 1) });
    }

    /** Corrimão ou mureta ao alcance da tábua. */
    catchRail() {
        const p = this.player;
        const a = this.air;
        const vh = Math.hypot(a.vx, a.vz);
        if (vh < 1.2) return false;
        const hold = (r) => {
            const q = r.at(p.x, p.z);
            if (!q || Math.abs(q.d) > 0.45 || p.alt < q.y - 0.16 || p.alt > q.y + 0.22) return false;
            const along = (a.vx * q.tx + a.vz * q.tz) / vh;
            if (Math.abs(along) < 0.5) return false;
            this.grind = { r, dir: Math.sign(along), v: vh * (0.35 + 0.65 * Math.abs(along)), t: 0, name: '', off: 0 };
            const turn = wrap(p.yaw - Math.atan2(q.tx, q.tz));
            this.grind.off = Math.abs(Math.sin(turn)) > 0.6 ? Math.sign(Math.sin(turn)) * Math.PI / 2 : Math.cos(turn) > 0 ? 0 : Math.PI;
            return true;
        };
        if (!RAILS.some((r) => hold(rail(r))) && !hold(WALL)) return false;
        if (this.flip && this.flip.t < 0.7) { this.grind = null; return false; }
        if (this.flip) { this.add(this.flip.name, this.flip.points); this.flip = null; }
        this.air = null;
        this.grab = '';
        p.air = false;
        p.vy = 0;
        this.emit('grind', { start: true });
        return true;
    }

    _grind(dt, input, jump) {
        const p = this.player;
        const g = this.grind;
        g.t += dt;
        if (!g.name && g.t > 0.08) {
            const side = Math.abs(Math.sin(g.off)) > 0.6;
            g.name = side ? 'Boardslide' : input.forward < -0.5 ? '5-0' : '50-50';
            this.add(g.name, 120);
        }
        this.points += 190 * dt;
        this.calm = 0;
        const q = g.r.at(p.x, p.z);
        const heading = q ? Math.atan2(q.tx * g.dir, q.tz * g.dir) : 0;
        if (q) {
            g.v += (-G * q.slope * g.dir - 0.55) * dt;
            p.x = q.x + q.tx * g.dir * g.v * dt;
            p.z = q.z + q.tz * g.dir * g.v * dt;
            p.cz = unwarpZ(p.x, p.z);
            p.alt = damp(p.alt, q.y, 30, dt);
            p.yaw += wrap(Math.atan2(q.tx, q.tz) + g.off - p.yaw) * (1 - Math.exp(-14 * dt));
            this.pitch = damp(this.pitch, Math.atan(q.slope) * Math.cos(g.off) + (g.name === '5-0' ? 0.3 : 0), 10, dt);
        }
        this.bank = 0;
        p.bv = g.v * (Math.cos(g.off) >= 0 ? g.dir : -g.dir);
        p.lean = 0.05 * Math.sin(g.t * 7);
        this.crouch = damp(this.crouch, 0.55, 10, dt);
        const blocked = q && p.space?.solid(p.x + q.tx * g.dir * 0.3, p.z + q.tz * g.dir * 0.3, 0.1) && g.r !== WALL && !RAILS.some((r) => rail(r) === g.r);
        const over = !g.r.at(p.x, p.z) || g.v < 0.5 || blocked;
        if (!jump && !over) return;
        this.grind = null;
        // Sai no rumo da barra; de lado, volta a apontar para a frente no ar.
        const v = Math.max(1, g.v);
        p.bv = 0;
        this.launch(jump ? POP * 0.9 : 0.6);
        this.air.vx = Math.sin(heading) * v - Math.cos(heading) * input.strafe * (jump ? 1.6 : 0.6);
        this.air.vz = Math.cos(heading) * v + Math.sin(heading) * input.strafe * (jump ? 1.6 : 0.6);
        this.emit(jump ? 'pop' : 'land', { hard: 0.2 });
    }

    /** Tábua solta depois do tombo. */
    drift(dt) {
        const l = this.loose;
        const { deck, player } = this;
        l.t += dt;
        l.v = Math.max(0, l.v - (l.over ? 5 : 1.1) * dt);
        const x = l.x + Math.sin(l.yaw) * l.v * dt, z = l.z + Math.cos(l.yaw) * l.v * dt;
        if (player.space?.solid(x, z, 0.2)) {
            l.yaw += Math.PI * 0.8;
            l.v *= 0.35;
        } else {
            l.x = x;
            l.z = z;
        }
        const y = groundY(l.x, unwarpZ(l.x, l.z));
        const k = smoothstep(0, 0.3, l.t);
        deck.position.set(l.x, y + (l.over ? 0.12 * k : 0) + 0.3 * Math.sin(Math.PI * Math.min(1, l.t / 0.4)), l.z);
        deck.rotation.set(0, l.yaw, l.over ? l.side * Math.PI * k : l.side * TAU * k * (l.t < 0.3 ? 1 : 0), 'YXZ');
        deck.visible = true;
        // De pé outra vez, ele recolhe a tábua.
        if (!player.down && l.t > 1 && Math.hypot(player.x - l.x, player.z - l.z) < 1.4 || l.t > 14) {
            this.loose = null;
            this.carried = 22;
        }
    }

    /** Fora do skate: tábua no chão, debaixo do braço ou guardada. */
    idle(dt) {
        const p = this.player;
        if (this.loose) return this.drift(dt);
        this.carried = Math.max(0, this.carried - dt);
        const show = this.carried > 0 && !p.vehicle && !p.riding && !p.seat && !p.seated && !p.down && !p.climb && !p.bather && !p.armed;
        this.deck.visible = show;
        if (!show) return;
        const { chest, armL, foreL } = p.human.bones;
        const k = 1 / p.mesh.scale.y;
        if (this.deck.parent !== chest) chest.add(this.deck);
        this.deck.position.set(0.225 * k, -0.2 * k, 0.02 * k);
        this.deck.rotation.set(0.12, 0.05, 1.5, 'YXZ');
        this.deck.scale.setScalar(k);
        armL.rotation.set(0.05, 0, 0.36);
        foreL.rotation.set(-0.85, 0, -0.2);
    }

    /** Corpo e tábua deste quadro. */
    pose(dt) {
        const p = this.player;
        const { deck } = this;
        if (deck.parent !== p.tilt) this.hold();
        deck.scale.setScalar(1);
        p.tilt.rotation.order = 'YXZ';
        const slide = this.slip * 1.25;
        p.tilt.rotation.set(-this.pitch, slide, this.bank - p.lean * (this.air ? 0.3 : 0.45));
        const f = this.flip;
        const pop = this.air?.pop ? smoothstep(0, 0.07, this.air.t) * (1 - smoothstep(0.1, 0.26, this.air.t)) : 0;
        const wheelie = this.manual ? 0.2 * smoothstep(0, 0.2, this.manual) + 0.03 * Math.sin(this.manual * 6) : 0;
        const nose = -0.6 * pop - wheelie;
        const spun = f ? smoothstep(0, 1, f.t) : 0;
        deck.rotation.set(nose, f ? f.yaw * TAU * spun : 0, f ? f.roll * TAU * spun : 0, 'YXZ');
        const hop = f ? 0.13 * Math.sin(Math.PI * Math.min(1, f.t)) : 0;
        deck.position.set(0, 0.07 * (f ? Math.sin(Math.PI * f.t) : 0) + Math.sin(-nose) * 0.2, 0);
        glide(p.human, {
            push: this.pushing * (1 - Math.min(1, Math.abs(this.pitch) * 4)), phase: this.push, crouch: clamp(this.crouch + 0.35 * (1 - this.entry), 0, 1),
            nose, hop, grab: this.grab ? smoothstep(0.12, 0.26, this.grabbed) : 0, grip: this.grab,
            air: this.air ? smoothstep(0, 0.12, this.air.t) : 0, lean: p.lean, sway: Math.sin(this.roll * 0.02), slide: this.slip,
            grind: this.grind ? 1 : 0, manual: wheelie, gaze: clamp(wrap(p.look - p.yaw), -1, 1), back: p.bv < -0.3
        }, dt);
    }
}

// ---------- barras: posição mais próxima, tangente, cota e caimento ----------
const cache = new Map();
/** Segmento reto de corrimão → objeto com a mesma leitura da mureta. */
function rail(r) {
    let o = cache.get(r);
    if (o) return o;
    const [a, b] = r;
    const dx = b[0] - a[0], dz = b[2] - a[2];
    const l = Math.hypot(dx, dz);
    const tx = dx / l, tz = dz / l;
    o = {
        at(x, z) {
            const u = (x - a[0]) * tx + (z - a[2]) * tz;
            if (u < -0.02 || u > l + 0.02) return null;
            return { x: a[0] + tx * u, z: a[2] + tz * u, y: a[1] + (b[1] - a[1]) * u / l + 0.03, d: (x - a[0]) * tz - (z - a[2]) * tx, tx, tz, slope: (b[1] - a[1]) / l };
        }
    };
    cache.set(r, o);
    return o;
}
/** A mureta entre o calçadão e a areia: 70 cm, com as aberturas dos acessos. */
const WALL = {
    at(x, z) {
        if (x < WALK_WEST + 2 || x > WALK_EAST - 2 || !hasSand(x) || wallGap(x) || platformAt(x, ZONES.wall)) return null;
        const line = warpZ(x, ZONES.wall);
        const slope = (warpZ(x + 0.5, ZONES.wall) - warpZ(x - 0.5, ZONES.wall));
        const l = Math.hypot(1, slope);
        const d = (z - line) / l;
        if (Math.abs(d) > 0.5) return null;
        return { x, z: line, y: LAND_Y + 0.7, d, tx: 1 / l, tz: slope / l, slope: 0 };
    }
};

// ---------- pose ----------
const hipM = new THREE.Matrix4(), trunk = new THREE.Matrix4();
const goal = new THREE.Vector3(), pole = new THREE.Vector3();
const tip = new THREE.Quaternion(), sole = new THREE.Quaternion(), face = new THREE.Quaternion();
const e = new THREE.Euler();
const UP = new THREE.Vector3(0, 1, 0);
const soft = { turn: -1.35, hip: 0.9, lead: 0 };

/**
 * Base regular (pé esquerdo na frente), no referencial da tábua: +z é o rumo.
 * Pernas e mãos por cinemática inversa: os pés acompanham a tábua, menos na remada e no giro.
 */
export function glide(h, o, dt = 0) {
    const b = h.bones;
    const k = 1 / h.object.scale.y;
    const { push, phase, crouch, nose, hop } = o;
    // Remando, o quadril vira para a frente; em pé na tábua, o corpo fica de lado.
    const turn = lerp(-1.32, -0.42, push);
    soft.turn = dt ? damp(soft.turn, turn, 11, dt) : turn;
    const drive = push * smoothstep(0.22, 0.4, phase) * (1 - smoothstep(0.6, 0.8, phase));
    h.object.rotation.set(0, soft.turn, 0);
    face.setFromAxisAngle(UP, -soft.turn);
    const hip = 0.12 + lerp(0.86, 0.5, crouch) - 0.09 * drive + 0.35 * hop;
    soft.hip = dt ? damp(soft.hip, hip, 20, dt) : hip;
    const shift = 0.07 * push - 0.16 * o.manual * 4 * 0.25;
    goal.set(o.lean * -0.12, soft.hip, shift + 0.02).applyQuaternion(face).multiplyScalar(k);
    b.hips.position.copy(goal);
    const bend = 0.12 + 0.5 * crouch + 0.24 * drive + 0.3 * o.grab;
    b.hips.rotation.set(bend * 0.45, 0, 0);
    b.spine.rotation.set(bend * 0.55, 0.22 * (1 - push), o.sway * 0.04 + 0.1 * o.lean);
    b.chest.rotation.set(bend * 0.45, 0.28 * (1 - push), -o.sway * 0.03);
    // O rosto procura o rumo (ou de onde se vem, de ré).
    const head = clamp(-soft.turn - 0.5 * (1 - push) + o.gaze * 0.5 - (o.back ? 2.1 : 0), -1.25, 1.25);
    b.neck.rotation.set(-bend * 0.5, head * 0.42, 0);
    b.head.rotation.set(-bend * 0.42, head * 0.5, 0);
    for (const bone of [b.hips, b.spine, b.chest]) bone.updateMatrix();
    hipM.copy(b.hips.matrix);
    trunk.multiplyMatrices(hipM, b.spine.matrix).multiply(b.chest.matrix);

    for (const s of [1, -1]) {
        const L = s > 0;
        const spot = L ? 0.17 : -0.23;
        let x = 0.005, y = 0.112 + Math.sin(-nose) * (spot + 0.2), z = spot * Math.cos(nose), yaw = L ? lerp(-1.15, -0.25, push) : -1.5, tilt = -nose * 0;
        y += hop * (L ? 1.15 : 1);
        if (!L && push > 0.01) {
            // O pé de trás desce ao lado, empurra e volta por cima da tábua.
            const down = smoothstep(0.1, 0.3, phase) * (1 - smoothstep(0.66, 0.86, phase));
            const reach = lerp(0.24, -0.62, smoothstep(0.28, 0.68, phase));
            const lift = 0.16 * Math.sin(Math.PI * smoothstep(0.62, 0.98, phase)) + 0.06 * Math.sin(Math.PI * smoothstep(0, 0.26, phase));
            const w = down * push;
            x = lerp(x, -0.2, w);
            y = lerp(y, 0.0, w) + lift * push;
            z = lerp(z, reach, w);
            yaw = lerp(yaw, -0.12, w);
            tilt = 0.75 * smoothstep(0.5, 0.72, phase) * w;
        }
        goal.set(x, y + 0.085, z).applyQuaternion(face).multiplyScalar(k);
        pole.set(s * 0.1, 0.1, 1);
        if (L || push < 0.5) pole.set(L ? -0.2 : -0.7, 0.2, L ? 0.9 : 0.1).applyQuaternion(face);
        pole.lerp(new THREE.Vector3(s * 0.45, 0.2, 1), 1 - push * 0.6);
        limb(hipM, L ? b.thighL : b.thighR, L ? b.shinL : b.shinR, L ? b.footL : b.footR, goal, pole, 0, tip);
        sole.setFromEuler(e.set(tilt - nose * Math.cos(yaw) * 0.6, yaw - soft.turn, 0, 'YXZ'));
        (L ? b.footL : b.footR).quaternion.copy(tip).invert().multiply(sole);

        // Braços: abertos no equilíbrio, balançando na remada, e a mão que segura a tábua.
        const arm = L ? b.armL : b.armR, fore = L ? b.foreL : b.foreR, hand = L ? b.handL : b.handR;
        const open = 0.42 + 0.5 * o.air + 0.3 * crouch + 0.35 * o.grind + 0.3 * o.slide + 1.2 * o.manual;
        const swing = push * Math.sin((phase - 0.2) * TAU) * 0.6 * s;
        arm.rotation.set(-0.18 - 0.35 * crouch + swing - 0.3 * o.air * (L ? 1 : -0.4), 0, s * open * (1 - 0.6 * push) + o.sway * 0.1);
        fore.rotation.set(-0.42 - 0.3 * crouch - 0.25 * push, 0, s * 0.1);
        hand.rotation.set(-0.12, 0, 0);
        const back = o.grip === 'Indy' || o.grip === 'Tail grab';
        if (o.grab > 0 && L !== back) {
            const q0 = arm.quaternion.clone(), q1 = fore.quaternion.clone();
            const at = { Indy: [-0.12, 0.02], Melon: [0.12, 0.02], Mute: [-0.12, 0.14], 'Tail grab': [0, -0.38], 'Nose grab': [0, 0.38] }[o.grip] ?? [0, 0];
            goal.set(at[0], 0.13, at[1]).applyQuaternion(face).multiplyScalar(k);
            limb(trunk, arm, fore, hand, goal, pole.set(s, -0.2, 0.3), 0);
            arm.quaternion.copy(q0.slerp(arm.quaternion, o.grab));
            fore.quaternion.copy(q1.slerp(fore.quaternion, o.grab));
        }
    }
}

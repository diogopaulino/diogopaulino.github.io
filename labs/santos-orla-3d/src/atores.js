/**
 * Atores: quem sai da rotina. A multidão de life.js anda em trilhos; quando algo acontece com
 * alguém (carro vindo, batida perto, conversa com o visitante), a pessoa vira um ator com o mesmo
 * corpo e a mesma roupa, decide o que fazer e, longe da vista, volta a ser multidão.
 *
 * O que cada um percebe (`threat`), no referencial do carro, com f = à frente e l = ao lado:
 *   atingido   |l| < meia largura + 0,3 e |f| < meio comprimento + 0,3, acima de 2,5 m/s
 *   em perigo  f < meio comprimento + 1 + 1,1·v (o que o carro anda em 1,1 s) e |l| < meia largura + 0,9
 * Em perigo a pessoa salta para o lado em que já está. Atingida, é jogada com 70 % da velocidade do
 * carro, cai e perde 6 de vida por m/s (de 100). Com vida, levanta e foge; sem, fica no chão até sair
 * da vista. Criança (`minor`) nunca é alvo nem é atingida: sempre salta a tempo e corre.
 *
 * Temperamento, fixo pela pessoa (`who`): `calmo` se afasta, `medroso` percebe antes e corre longe,
 *   `briguento` vai tirar satisfação, `curioso` para, olha e filma com o celular.
 *
 * Estados: dodge → angry → leave · down → rise → flee · flee → leave · chat → leave ·
 *   reel (levou um soco) → fight (persegue `prey` e soca a cada 1,1 s) ou flee · rob (mãos ao alto) → flee ·
 *   stand (espera no lugar) · go (vai até um ponto e chama `arrive`) · chase (persegue `prey`).
 * Rumo: o desejado ou o desvio livre mais próximo entre ±35°, ±70°, ±110° e ±150°, olhando 0,9 m
 *   adiante no mapa de ocupação e nas regras de lugar (malha.js).
 */
import * as THREE from 'three';
import { pose } from './people.js';
import { clipOf, locomotion, motionReady, play, strideLength } from './motion.js';
import { footBlocked, driveY } from './malha.js';

const TURNS = [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, 2.6, -2.6];
const DROP = 0.38;
const RISE = 1.1;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** 2 = atingido, 1 ou −1 = em perigo (lado para onde saltar), 0 = tranquilo. */
export function threat(x, z, cars) {
    for (const c of cars) {
        const dx = x - c.x;
        const dz = z - c.z;
        if (Math.abs(dx) > 32 || Math.abs(dz) > 32) continue;
        const v = Math.hypot(c.vx, c.vz);
        if (v < 2.5) continue;
        const f = (dx * c.vx + dz * c.vz) / v;
        const l = (dx * c.vz - dz * c.vx) / v;
        const s = Math.abs((c.vx * Math.sin(c.yaw) + c.vz * Math.cos(c.yaw)) / v);
        const hl = c.hl * s + c.hw * (1 - s);
        const hw = c.hw * s + c.hl * (1 - s);
        if (Math.abs(l) < hw + 0.3 && Math.abs(f) < hl + 0.3) return 2;
        if (f > 0 && f < hl + 1 + v * 1.1 && Math.abs(l) < hw + 0.9) return l >= 0 ? 1 : -1;
    }
    return 0;
}

export const temperOf = (who) => ['calmo', 'medroso', 'briguento', 'curioso', 'calmo', 'medroso', 'curioso'][(Math.imul(who | 0, 0x9e3779b1) >>> 8) % 7];

export function createActors({ n, crowd, identify, dress, sight, show }) {
    const list = Array.from({ length: n }, (_, id) => ({
        id, h: crowd.add(), on: false, x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, cur: 0, phase: 0, state: '', t: 0, wait: 0, keep: false,
        kind: '', who: 0, ready: false, scale: 1, sex: 'm', mode: 'idle', role: '', tx: 0, tz: 0, pace: 1.3, arrive: null, prey: null, face: null, far: 0, hp: 100, dead: false, swing: 0, gun: false, hold: 0, minor: false, fallen: 0
    }));
    /** Para de correr e olha de longe, com o celular na mão. */
    const film = (a) => set(a, 'chat', { wait: 7 + (a.id % 5), mode: 'phone', at: { x: a.tx, z: a.tz } });
    const saved = new Map();
    let onState = null;

    function claim(must) {
        let best = null;
        let far = must ? 0 : 1600;
        for (const a of list) {
            if (!a.on) return a;
            if (!a.keep && (a.state === 'leave' || a.state === 'flee' || (must && a.dead)) && a.far > far) {
                far = a.far;
                best = a;
            }
        }
        return best;
    }
    function set(a, state, extra) {
        a.state = state;
        a.t = 0;
        Object.assign(a, extra);
        onState?.(a, state);
        return a;
    }
    /** Tira `p` (kind, who) da multidão, ou cria alguém do elenco `roster`. */
    function cast(p, x, z, yaw, state, extra = {}, must = false) {
        const a = claim(must);
        if (!a) return null;
        if (p.roster) identify(a, p.who, p.roster);
        else {
            a.kind = p.kind;
            a.who = p.who;
            a.ready = false;
        }
        Object.assign(a, { on: true, x, z, y: driveY(x, z), yaw, vx: 0, vz: 0, cur: p.cur || 0, phase: p.phase || 0, keep: false, role: '', arrive: null, prey: null, face: null, after: null, pace: 1.3, mode: 'idle', far: 0, at: null, uniform: false, hp: 100, dead: false, swing: 0, gun: false, armed: false, full: 0, hold: 0, minor: !!p.minor, temper: temperOf(p.who) });
        return set(a, state, extra);
    }
    function release(a) {
        a.on = a.keep = false;
        a.role = '';
        a.arrive = a.prey = a.face = null;
    }

    const free = (space, x, z) => !footBlocked(x, z) && !space.solid(x, z, 0.28);
    /** Anda a `v` m/s no rumo `to`, com desvio; devolve se conseguiu. */
    function walk(a, to, v, dt, space) {
        a.cur += (v - a.cur) * (1 - Math.exp(-6 * dt));
        const stuck = !free(space, a.x, a.z);
        for (const d of TURNS) {
            const w = to + d * (a.id % 2 ? 1 : -1);
            const ok = stuck ? !footBlocked(a.x + Math.sin(w) * 0.4, a.z + Math.cos(w) * 0.4) : free(space, a.x + Math.sin(w) * 0.9, a.z + Math.cos(w) * 0.9);
            if (!ok) continue;
            a.yaw += wrap(w - a.yaw) * (1 - Math.exp(-9 * dt));
            const s = a.cur * dt * Math.max(0.25, Math.cos(wrap(w - a.yaw)));
            const x = a.x + Math.sin(a.yaw) * s;
            const z = a.z + Math.cos(a.yaw) * s;
            if (!stuck && !free(space, x, z)) {
                a.x += Math.sin(w) * s * 0.6;
                a.z += Math.cos(w) * s * 0.6;
            } else {
                a.x = x;
                a.z = z;
            }
            return true;
        }
        a.cur = 0;
        return false;
    }
    const turn = (a, x, z, dt) => { a.yaw += wrap(Math.atan2(x - a.x, z - a.z) - a.yaw) * (1 - Math.exp(-7 * dt)); };

    /** Reação ao carro: pulo ou queda. `car` = { x, z, vx, vz }. */
    function react(a, level, car) {
        const v = Math.hypot(car.vx, car.vz) || 1;
        if (a.minor && level === 2) level = Math.sign((a.x - car.x) * car.vz - (a.z - car.z) * car.vx) || 1;
        if (level === 2) {
            wound(a, v * 6);
            const side = Math.sign((a.x - car.x) * car.vz - (a.z - car.z) * car.vx) || 1;
            const push = Math.min(11, v * 0.7);
            // de costas para o empurrão, o corpo cai para trás; acima de 9 m/s ele gira no ar
            a.yaw = Math.atan2(-car.vx, -car.vz) + side * 0.5;
            a.roll = v > 9 ? 6.283 : 0;
            return set(a, 'down', {
                vx: (car.vx / v) * push + (car.vz / v) * side * 1.6, vz: (car.vz / v) * push - (car.vx / v) * side * 1.6,
                vy: Math.min(3.4, v * 0.22), wait: 2.6 + Math.random() * 2.4, tx: car.x, tz: car.z, cur: 0
            });
        }
        return set(a, 'dodge', { vx: (car.vz / v) * level * 4.6, vz: (-car.vx / v) * level * 4.6, tx: car.x, tz: car.z });
    }

    /** Tira vida; no zero, não levanta mais. */
    function wound(a, n) {
        a.hp -= n;
        if (a.hp <= 0) a.dead = true;
    }
    /** Derruba com o empurrão (vx, vz) em m/s. */
    function fell(a, vx, vz, wait = 3.5) {
        a.yaw = Math.atan2(-vx, -vz);
        a.roll = 0;
        return set(a, 'down', { vx, vz, vy: 0.6, wait, tx: a.x - vx, tz: a.z - vz, cur: 0 });
    }

    const STATES = {
        dodge(a, dt, { space }) {
            const x = a.x + a.vx * dt;
            const z = a.z + a.vz * dt;
            if (free(space, x, z)) {
                a.x = x;
                a.z = z;
            }
            a.cur = 4.4;
            a.yaw += wrap(Math.atan2(a.vx, a.vz) - a.yaw) * (1 - Math.exp(-14 * dt));
            if (a.t > 0.42) set(a, { calmo: 'leave', medroso: 'flee', briguento: 'angry', curioso: 'angry' }[a.temper], { wait: a.temper === 'briguento' ? 5 : 2.2 });
        },
        angry(a, dt) {
            a.cur = 0;
            turn(a, a.tx, a.tz, dt);
            if (a.t > a.wait) set(a, 'leave');
        },
        flee(a, dt, { space }) {
            walk(a, Math.atan2(a.x - a.tx, a.z - a.tz) + Math.sin(a.t * 1.3 + a.id) * 0.3, 5.4 + (a.id % 3) * 0.5, dt, space);
            if (a.temper === 'curioso' && a.t > 1.8) film(a);
            else if (a.t > (a.temper === 'medroso' ? 9 : 3.5) + (a.id % 4)) set(a, 'leave');
        },
        leave(a, dt, { space }) {
            a.heading ??= Math.sin(a.yaw) >= 0 ? Math.PI / 2 : -Math.PI / 2;
            if (!walk(a, a.heading, 1.35, dt, space)) a.heading *= -1;
        },
        down(a, dt, { space }) {
            a.vy -= 9.8 * dt;
            const x = a.x + a.vx * dt;
            const z = a.z + a.vz * dt;
            if (!footBlocked(x, z, 0.1) && !space.solid(x, z, 0.2)) {
                a.x = x;
                a.z = z;
            } else a.vx = a.vz = 0;
            const drag = a.y > driveY(a.x, a.z) + 0.05 ? 0.3 : 4.6;
            a.vx *= Math.exp(-drag * dt);
            a.vz *= Math.exp(-drag * dt);
            if (a.t > a.wait && !a.dead) set(a, 'rise');
        },
        rise(a) {
            if (a.t > RISE) set(a, a.after || 'flee');
        },
        reel(a, dt, { space }) {
            const k = Math.exp(-5 * a.t) * dt;
            if (free(space, a.x + a.vx * k, a.z + a.vz * k)) {
                a.x += a.vx * k;
                a.z += a.vz * k;
            }
            a.cur = 0;
            if (a.t > 0.5) set(a, a.temper === 'briguento' || a.role === 'cop' || a.role === 'crew' ? 'fight' : 'flee');
        },
        fight(a, dt, { space }) {
            const { prey } = a;
            const d = prey ? Math.hypot(prey.x - a.x, prey.z - a.z) : 99;
            if (d > 26 || prey.car || a.t > 25) {
                set(a, 'angry', { wait: 3 });
                return;
            }
            a.swing = Math.max(0, a.swing - dt);
            if (d > 1.05) walk(a, Math.atan2(prey.x - a.x, prey.z - a.z), d < 2 ? 2 : 4.6, dt, space);
            else {
                a.cur = 0;
                turn(a, prey.x, prey.z, dt);
                if (!a.swing) {
                    a.swing = 1.1;
                    onPunch?.(a);
                }
            }
        },
        rob(a, dt) {
            a.cur = 0;
            turn(a, a.tx, a.tz, dt);
            if (a.t > 1.5) set(a, 'flee');
        },
        chat(a, dt, { player }) {
            a.cur = 0;
            const at = a.at || player;
            if (at) turn(a, at.x, at.z, dt);
            if (a.t > a.wait) set(a, 'leave');
        },
        stand(a, dt) {
            a.cur = 0;
            if (a.face) turn(a, a.face.x, a.face.z, dt);
        },
        go(a, dt, { space }) {
            const d = Math.hypot(a.tx - a.x, a.tz - a.z);
            if (d < 0.9 || a.t > 14) {
                const { arrive } = a;
                a.arrive = null;
                set(a, 'stand');
                arrive?.(a);
                return;
            }
            walk(a, Math.atan2(a.tx - a.x, a.tz - a.z), d < 1.6 ? 1.1 : a.pace, dt, space);
        },
        chase(a, dt, { space }) {
            const d = Math.hypot(a.prey.x - a.x, a.prey.z - a.z);
            if (d < Math.max(0.95, a.hold)) {
                a.cur = 0;
                turn(a, a.prey.x, a.prey.z, dt);
            } else walk(a, Math.atan2(a.prey.x - a.x, a.prey.z - a.z), a.pace, dt, space);
        }
    };

    function lieDown(a, k, t) {
        const { bones } = a.h;
        saved.clear();
        for (const name in bones) saved.set(name, bones[name].quaternion.clone());
        const y = bones.hips.position.y;
        pose(a.h, 'lie', t, a.sex, a.who >>> 0);
        for (const name in bones) {
            const from = saved.get(name);
            if (from) bones[name].quaternion.slerpQuaternions(from, bones[name].quaternion.clone(), k);
        }
        bones.hips.position.y = y + (bones.hips.position.y - y) * k;
        if (k >= 1) return;
        // no meio da queda a bacia desce antes de as pernas dobrarem: o corpo sobe o que o pé afundaria
        const { object } = a.h;
        crowd.write(a.h);
        let low = 0;
        for (const { bone, world } of crowd.joints) if (bone.name === 'footL' || bone.name === 'footR') low = Math.min(low, world.elements[13] - 0.07 - object.position.y);
        object.position.y -= low;
    }

    let onPunch = null;
    const env = { space: null, player: null };
    const v0 = new THREE.Vector3();
    /** `cars`: { x, z, vx, vz, yaw, hl, hw } dos carros que assustam. */
    function update(t, dt, { space, player, cars, maxDist, cam }) {
        env.space = space;
        env.player = player;
        for (const a of list) {
            if (!a.on) continue;
            a.t += dt;
            a.far = (a.x - cam.x) ** 2 + (a.z - cam.z) ** 2;
            if (a.state !== 'down' && a.state !== 'rise' && a.state !== 'dodge' && a.state !== 'reel') {
                const level = threat(a.x, a.z, cars);
                if (level === 2 || (level && a.state !== 'go')) {
                    const near = cars.reduce((b, c) => (!b || Math.hypot(c.x - a.x, c.z - a.z) < Math.hypot(b.x - a.x, b.z - a.z) ? c : b), null);
                    const kept = a.keep ? a.state : null;
                    react(a, level, near);
                    a.after = kept && kept !== 'flee' ? kept : null;
                }
            }
            STATES[a.state]?.(a, dt, env);
            if (!a.on) continue;
            if (a.state !== 'leave') a.heading = undefined;
            const ground = driveY(a.x, a.z);
            if (a.state === 'down' && (a.y > ground || a.vy > 0)) a.y = Math.max(ground, a.y + a.vy * dt);
            else a.y += (ground - a.y) * (1 - Math.exp(-14 * dt));
            if (!a.keep && a.far > (a.state === 'leave' ? 1500 : 6400)) {
                v0.set(a.x, a.y, a.z);
                if (a.far > 8100 || sight(v0) < 0) {
                    release(a);
                    continue;
                }
            }
            if (a.far > maxDist * maxDist || (!a.ready && !dress(a))) continue;
            const o = a.h.object;
            o.position.set(a.x, a.y, a.z);
            const air = a.state === 'down' && a.roll ? Math.min(1, a.t / 0.75) : 0;
            o.rotation.set(air ? -a.roll * air * (2 - air) : 0, a.yaw, 0, 'YXZ');
            if (air) o.position.y += Math.sin(air * Math.PI) * 0.75;
            const distance = sight(o.position);
            if (distance < 0) continue;
            if (a.cur > 0.15 && motionReady()) {
                const pace = a.cur / a.scale;
                a.phase += (a.cur * dt) / (strideLength(a.sex, pace) * a.scale);
                const rest = clipOf(a.sex, 'idle1');
                locomotion(a.h, a.sex, a.phase, pace, { clip: rest, u: t / rest.dur });
            } else if (a.state === 'angry' && motionReady()) {
                const clip = clipOf(a.sex, a.id % 2 ? 'talk3' : 'talk2');
                play(a.h, clip, (t * 1.35) / clip.dur);
            } else pose(a.h, a.state === 'chat' && !a.at ? 'talk' : a.mode, t + a.id * 3.7, a.sex, a.who >>> 0);
            if (a.state === 'down') lieDown(a, Math.min(1, a.t / DROP), t);
            else if (a.state === 'rise') lieDown(a, 1 - Math.min(1, a.t / RISE) ** 1.6, t);
            else {
                const { armL, armR, foreL, foreR } = a.h.bones;
                if (a.state === 'rob') {
                    armL.rotation.set(-2.5, 0, 0.25);
                    armR.rotation.set(-2.5, 0, -0.25);
                    foreL.rotation.set(-0.5, 0, 0);
                    foreR.rotation.set(-0.5, 0, 0);
                } else if (a.gun) {
                    armR.rotation.set(-1.52, 0, 0.05);
                    foreR.rotation.set(-0.02, 0, 0);
                    armL.rotation.set(-1.38, 0, -0.5);
                    foreL.rotation.set(-0.12, 0, 0);
                } else if (a.state === 'fight') {
                    const k = Math.max(0, 1 - Math.abs(a.swing - 0.92) / 0.18);
                    armR.rotation.set(-0.75 - 0.8 * k, 0, 0);
                    foreR.rotation.set(-1.7 * (1 - k), 0, 0);
                    armL.rotation.set(-0.8, 0, 0);
                    foreL.rotation.set(-1.8, 0, 0);
                } else if (a.state === 'reel') {
                    // tronco cede para o lado do empurrão, braços abrem e a cabeça vai atrás
                    const k = Math.sin(Math.min(1, a.t / 0.5) ** 0.6 * Math.PI);
                    const back = -Math.cos(Math.atan2(a.vx, a.vz) - a.yaw);
                    const { spine, chest, neck, head } = a.h.bones;
                    if (spine) spine.rotation.x -= 0.3 * back * k;
                    if (chest) chest.rotation.x -= 0.22 * back * k;
                    if (neck) neck.rotation.x += 0.28 * back * k;
                    if (head) head.rotation.y += 0.45 * k * (a.id % 2 ? 1 : -1);
                    armL.rotation.set(-0.7 * k, 0, 0.55 * k);
                    armR.rotation.set(-0.5 * k, 0, -0.6 * k);
                    foreL.rotation.set(-0.9 * k, 0, 0);
                    foreR.rotation.set(-1.1 * k, 0, 0);
                } else if (a.state === 'chase' && a.cuff) armR.rotation.x = -1.2;
            }
            show(a, distance);
        }
    }

    return {
        list, cast, release, set, react, update, wound, fell,
        set onState(cb) { onState = cb; },
        /** (ator) a cada soco que chega. */
        set onPunch(cb) { onPunch = cb; }
    };
}

/**
 * Briga de rua: a vida do jogador, quem revida, quem entra na briga e quem só assiste.
 *
 * VIDA DO JOGADOR (0 a 100)
 *   soco levado     6 a 13, conforme o corpo de quem bate; 9% deles derrubam
 *   carro           (v − 3)·6      bike contra parede  (v − 5)·4      queda  (v − 9,8)·14
 *   tiro da polícia 11, só com três estrelas ou mais
 *   Seis segundos sem apanhar e ela volta 5 por segundo, até 50. O resto vem de comida e bebida.
 *   No zero ele apaga e acorda no posto de salvamento mais próximo. O atendimento é do SUS, de
 *   graça, mas somem até R$ 60 da carteira.
 *
 * VIDA DOS OUTROS (100)
 *   golpe = (17 a 25)·(1 + 0,8·força)·(1 no 1º e 2º, 1,6 no 3º da sequência)
 *   O 3º golpe seguido derruba; no zero a pessoa desmaia por uns 16 s.
 *
 * TEMPERAMENTO: coragem = sorteio fixo da pessoa + 0,18 se forte − 0,28 se idosa.
 *   Quem apanha      > 0,45 revida; os outros correm.
 *   Quem está junto  > 0,38 entra na briga (até 3,2 m de quem apanhou, ou o par dela).
 *   Quem vê          > 0,80 entra; de 0,55 a 0,80 para e filma; o resto se afasta.
 *   No máximo quatro brigam. Só dois batem ao mesmo tempo: os outros cercam.
 *   Arma na mão do jogador, vida abaixo de 25 ou 25 m de distância encerram a briga.
 *   Crianças e personagens da história nunca brigam nem apanham.
 *
 * Quem começou importa: revidar não rende estrela. Agredir na frente de alguém, sim, 4 s depois,
 * o tempo de a pessoa ligar.
 */
import * as THREE from 'three';
import { clamp, damp, smoothstep } from '../../shared/gfx/core.js';
import { canReach } from './space.js';
import { openSight } from './ocorrencia.js';
import { clipOf, locomotion, motionReady, strideLength } from './motion.js';
import { ZONES, warpZ, worldGroundY } from './config.js';
import { postoSpots } from './props.js';
import { transact } from './caderno.js';

const FIGHTERS = 4;
const SWING = 0.52;           // s do golpe: armar, bater em 45% e recolher
const TAU = Math.PI * 2;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const roll = (who, salt) => { const s = Math.sin((who % 9973) * 12.9898 + salt * 78.233) * 43758.5453; return s - Math.floor(s); };

const LINES = {
    revida: ['Tá maluco, meu?', 'Agora você vai ver!', 'Folgado! Vem então!'],
    junta: ['Ô, larga ele!', 'Mexeu com um, mexeu com todos!', 'Covardia, não!'],
    filma: ['Grava, grava!', 'Vou chamar a polícia!', 'Que é isso, gente!']
};

export const courage = (p) => roll(p.who, 61) + (p.body?.muscle > 0.4 ? 0.18 : 0) - (p.body?.old ? 0.28 : 0);

export class Luta {
    constructor(app) {
        this.app = app;
        this.life = app.world.parts.life;
        this.life.setBrawl(this);
        this.foes = new Set();
        this.hud = document.createElement('div');
        this.hud.className = 'vital';
        this.hud.setAttribute('role', 'meter');
        this.hud.setAttribute('aria-label', 'Saúde');
        this.hud.setAttribute('aria-valuemin', 0);
        this.hud.setAttribute('aria-valuemax', 100);
        this.hud.innerHTML = '<i></i>';
        app.ui.els.hud.append(this.hud);
        this.veil = document.createElement('div');
        this.veil.className = 'hurt-veil';
        this.veil.setAttribute('aria-hidden', 'true');
        app.ui.els.hud.before(this.veil);
        this.tracer = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.004, 1, 5),
            new THREE.MeshBasicMaterial({ color: 0xffdf8c, transparent: true, opacity: 0.8, depthWrite: false }));
        this.tracer.visible = false;
        app.scene.add(this.tracer);
        this.line = new THREE.Vector3();
        app.player.onHurt = (v) => this.hurt((v - 9.8) * 14, 0, 0);
        this.hp = 100;
        this.calm = 9;
        this.combo = this.comboT = this.call = this.quiet = this.pain = this.flash = 0;
        this.side = 1;
        this.out = null;
        this.show();
    }

    reset() {
        for (const p of this.foes) if (p.flee) p.flee.foe = null;
        this.foes.clear();
        this.combo = this.call = this.pain = 0;
        this.out = null;
    }

    show() {
        const n = Math.round(this.hp);
        if (n === this.shown) return;
        this.shown = n;
        this.hud.style.setProperty('--hp', n / 100);
        this.hud.dataset.state = n < 26 ? 'low' : n < 60 ? 'mid' : 'ok';
        this.hud.setAttribute('aria-valuenow', n);
    }

    heal(n) {
        this.hp = Math.min(100, this.hp + n);
        this.show();
    }

    say(kind) {
        if (this.quiet > 0) return;
        this.quiet = 6;
        const l = LINES[kind];
        this.app.ui.toast('“' + l[Math.floor(Math.random() * l.length)] + '”', 1900);
    }

    // ---------- o jogador apanha ----------
    /** `dx, dz`: para onde o golpe empurra. */
    hurt(amount, dx, dz, down = false) {
        const { player, rig, audio } = this.app;
        if (!(amount > 0) || this.out || this.app.state !== 'playing') return;
        this.hp = Math.max(0, this.hp - amount);
        this.calm = 0;
        this.pain = 0.42;
        this.painSide = Math.random() < 0.5 ? -1 : 1;
        this.veil.style.setProperty('--hurt', clamp(0.35 + amount / 40, 0, 1));
        this.flash = 0.5;
        this.show();
        if (!rig.reducedMotion) {
            rig.tilt((Math.random() - 0.35) * 0.05);
            player.turnLook(this.painSide * 0.035);
        }
        audio.bump(3 + amount * 0.3);
        if (this.hp <= 0) return this.collapse(dx, dz);
        if (down && !player.vehicle) player.tumble(dx * 2.6, dz * 2.6);
        else if (!player.vehicle) {
            player.vx += dx * 1.4;
            player.vz += dz * 1.4;
        }
    }

    collapse(dx, dz) {
        const { player } = this.app;
        this.out = { t: 0 };
        this.app.actionKit.reset();
        if (player.vehicle) return;
        player.tumble(dx * 2 || 0.01, dz * 2);
        if (player.down) Object.assign(player.down.body.fall, { duration: 1e9, dead: true });
    }

    /** Acorda no posto de salvamento mais próximo. */
    wake() {
        const { app } = this;
        const { player, driver } = app;
        const x = player.x;
        const posto = postoSpots().reduce((a, b) => (Math.abs(a.x - x) < Math.abs(b.x - x) ? a : b));
        const lost = Math.min(60, Math.floor(driver.cash * 0.1));
        app.cancelTask();
        app.patrol.clear();
        app.patrol.units.reset();
        this.reset();
        app.goTo(posto.x + 14, warpZ(posto.x + 14, (ZONES.promenade[0] + ZONES.promenade[1]) / 2), -Math.PI / 2);
        this.hp = 100;
        this.show();
        if (lost) transact(app, 'Sumiu da carteira enquanto você estava apagado', -lost);
        app.ui.toast(`Você acordou no Posto ${posto.id}. O atendimento é do SUS, de graça${lost ? ', mas sumiram R$ ' + lost : ''}.`, 5200);
    }

    // ---------- o jogador bate ----------
    /** Golpe do jogador numa pessoa. Devolve true se pegou. */
    strike(p, type, dx, dz) {
        const { life } = this;
        const { player } = this.app;
        if (life.spared(p)) return false;
        this.combo = this.comboT > 0 ? this.combo % 3 + 1 : 1;
        this.comboT = 1.25;
        const heavy = this.combo === 3;
        if (type === 'bike') {
            life.hit(p, type, dx, dz, 4, 'punch');
            return true;
        }
        p.hp ??= 100;
        p.hp -= (17 + Math.random() * 8) * (1 + 0.8 * (player.power || 0)) * (heavy ? 1.6 : 1);
        const first = !p.flee?.foe;
        const brave = courage(p);
        const pos = p.h.object.position;
        this.app.effects.puffAt(pos.x - dx * 0.15, pos.y + 1.5 * p.scale, pos.z - dz * 0.15, { vx: dx * 0.4, vy: 0.2, vz: dz * 0.4, life: 0.3, size: 0.05, grow: 0.35, tone: [0.8, 0.76, 0.7], alpha: 0.28 });
        if (p.hp <= 0) {
            life.hit(p, type, dx, dz, 7, 'punch');
            if (p.fall) p.fall.duration = 16;
            p.hp = 35;
            this.drop(p, 'foge');
        } else {
            if (life.engage(p)) {
                if (brave > 0.45 && !this.app.actionKit.armed) this.enlist(p, 'briga', 0.5);
                else this.drop(p, 'foge');
                if (first && p.flee.foe) this.say('revida');
            }
            if (heavy) life.hit(p, type, dx, dz, 5, 'punch');
            else {
                p.stagger = { t: 0, side: this.side *= -1, dx, dz };
                if (p.flee) {
                    p.flee.x += dx * 0.16;
                    p.flee.z += dz * 0.16;
                }
            }
        }
        // Cada golpe novo pode trazer mais alguém, no máximo a cada 3 s.
        if (first || this.app.time > (this.nextAlert || 0)) {
            this.nextAlert = this.app.time + 3;
            this.alert(p, pos.x, pos.z);
        }
        return true;
    }

    enlist(p, role, delay) {
        const f = p.flee;
        if (!f) return;
        f.foe ??= { orbit: roll(p.who, 63) < 0.5 ? -1 : 1, swing: null, wait: 0.7 + roll(p.who, 64), far: 0, t: -delay };
        f.foe.role = role;
        this.foes.add(p);
    }

    /** Larga a briga: corre ou só vai embora andando. */
    drop(p, how) {
        const f = p.flee;
        this.foes.delete(p);
        if (!f) return;
        const { player } = this.app;
        f.foe = null;
        f.t = 0.2;
        f.dx = player.x;
        f.dz = player.z;
        f.speed = how === 'foge' ? 4.4 : 1.25;
    }

    /** A vizinhança reage a uma agressão em (x, z). */
    alert(victim, x, z) {
        const { player, patrol } = this.app;
        const count = (role) => [...this.foes].filter((o) => o.flee?.foe?.role === role).length;
        let seen = 0, films = count('filma'), fight = count('briga');
        this.life.forEachTarget((o, type) => {
            if (o === victim || type !== 'person' || o.water || o.fall || o.threat || this.life.spared(o)) return;
            const at = o.h.object.position;
            const d = Math.hypot(at.x - x, at.z - z);
            if (d > 17 || !openSight(at, { x, z }, player.space, d)) return;
            seen++;
            if (o.flee?.foe) return;
            const near = d < 3.2 || o.mate === victim || victim.mate === o;
            const c = courage(o);
            const late = 0.35 + d * 0.06 + 0.5 * o.caution;
            if (!this.app.actionKit.armed && c > (near ? 0.38 : 0.8) && fight < FIGHTERS && this.life.engage(o)) {
                fight++;
                this.enlist(o, 'briga', late);
                this.say('junta');
            } else if (c > 0.55 && films < 3 && !o.dog && this.life.engage(o)) {
                films++;
                this.enlist(o, 'filma', late);
                this.say('filma');
            } else if (d < 9) this.life.scare(o, x, z, late);
        });
        if (seen && !this.call && !patrol.active) this.call = 4;
        this.reason = 'Agressão';
    }

    /** O jogador sacou, morreu ou sumiu: a roda se desfaz. */
    disperse(how) {
        for (const p of [...this.foes]) this.drop(p, how);
    }

    // ---------- cada pessoa na briga ----------
    /** Passo de quem está na roda; `open(x, z)` diz se o piso está livre. */
    move(p, dt, open) {
        const f = p.flee, a = f.foe;
        const { player } = this.app;
        const dx = player.x - f.x, dz = player.z - f.z;
        const d = Math.hypot(dx, dz) || 1;
        const ux = dx / d, uz = dz / d;
        a.t += dt;
        f.yaw += wrap(Math.atan2(dx, dz) - f.yaw) * (1 - Math.exp(-9 * dt));
        if (a.t < 0) return this.settle(f, a, 0, 0, dt, open);
        if (this.app.actionKit.armed || player.vehicle && a.role === 'briga' && Math.abs(player.vehicle.v) > 3) return this.drop(p, this.app.actionKit.armed ? 'foge' : 'anda');
        a.far = d > 25 ? a.far + dt : 0;
        if (a.far > 2 || this.out && this.out.t > 1.2 || (a.role === 'filma' && a.t > 16)) return this.drop(p, 'anda');
        if (a.role === 'briga' && p.hp < 25 && courage(p) < 0.85) return this.drop(p, 'foge');
        let fwd = 0, strafe = 0;
        if (a.role === 'filma') {
            fwd = d < 4.6 ? -1.5 : d > 9 ? 1.6 : 0;
        } else if (p.stagger) fwd = 0;
        else {
            const turn = this.turns.has(p);
            const reach = turn ? 0.95 : 2.3 + 0.5 * roll(p.who, 66);
            fwd = clamp((d - reach) * 3, -1.4, 4.9);
            if (Math.abs(d - reach) < 0.5) strafe = a.orbit * (turn ? 0.35 : 0.8);
            if (a.swing) {
                fwd = Math.max(fwd, 0) * 0.5;
                strafe = 0;
                a.swing.t += dt;
                if (!a.swing.done && a.swing.t > SWING * 0.45) {
                    a.swing.done = true;
                    if (d < 1.4 && !player.air && !player.down && !this.out) {
                        const m = p.body?.muscle ?? 0;
                        const power = (6 + 7 * Math.random() * (0.6 + 0.4 * m)) * (p.body?.old ? 0.6 : 1) * (this.guarding ? 0.35 : 1);
                        this.hurt(power, ux, uz, !this.guarding && Math.random() < 0.09);
                    } else this.app.audio.board?.('flip');
                }
                if (a.swing.t > SWING) {
                    a.swing = null;
                    a.wait = 0.55 + 1.1 * Math.random();
                }
            } else if (turn && d < 1.25 && !player.down && (a.wait -= dt) < 0) a.swing = { t: 0, left: a.left = !a.left, hook: Math.random() < 0.35, done: false };
        }
        // quem cerca não se amontoa
        let px = 0, pz = 0;
        for (const o of this.foes) {
            if (o === p || !o.flee) continue;
            const ox = f.x - o.flee.x, oz = f.z - o.flee.z, l = Math.hypot(ox, oz);
            if (l < 1.1 && l > 0.01) {
                px += ox / l * (1.1 - l) * 3;
                pz += oz / l * (1.1 - l) * 3;
            }
        }
        this.settle(f, a, ux * fwd + uz * strafe + px, uz * fwd - ux * strafe + pz, dt, open);
    }

    settle(f, a, vx, vz, dt, open) {
        const k = 1 - Math.exp(-8 * dt);
        a.vx = (a.vx || 0) + (vx - (a.vx || 0)) * k;
        a.vz = (a.vz || 0) + (vz - (a.vz || 0)) * k;
        const x = f.x + a.vx * dt, z = f.z + a.vz * dt;
        if (open(x, z)) { f.x = x; f.z = z; }
        else if (open(x, f.z)) f.x = x;
        else if (open(f.x, z)) f.z = z;
        else a.orbit *= -1;
        f.v = Math.hypot(a.vx, a.vz);
    }

    pose(p, dt, t) {
        const f = p.flee, a = f.foe, b = p.h.bones;
        const rest = clipOf(p.sex, 'idle1');
        const back = a.vx * Math.sin(f.yaw) + a.vz * Math.cos(f.yaw) < -0.1 ? -1 : 1;
        if (rest && motionReady()) {
            const v = f.v / p.scale;
            f.phase = (f.phase + back * f.v * dt / (strideLength(p.sex, Math.max(0.4, v)) * p.scale) + 1000) % 1000;
            locomotion(p.h, p.sex, f.phase, v, { clip: rest, u: (t + p.who % 7) / rest.dur });
        }
        if (a.t < 0) return;
        const k = smoothstep(0, 0.3, a.t) * (f.exit ? 0 : 1);
        if (a.role === 'filma') return film(b, k, t + p.who);
        const close = k * smoothstep(9, 4, Math.hypot(f.x - this.app.player.x, f.z - this.app.player.z));
        guard(b, close, t * 5 + p.who);
        if (a.swing) punch(b, a.swing.t / SWING, a.swing.left ? 1 : -1, a.swing.hook ? 1 : 0);
    }

    /** Recuo do rosto e do tronco de quem levou um soco. Vale para qualquer pose. */
    flinch(p, dt) {
        const s = p.stagger;
        s.t += dt;
        if (s.t > 0.5) { p.stagger = null; return; }
        recoil(p.h.bones, Math.sin(Math.PI * Math.min(1, s.t / 0.5) ** 0.6), s.side);
    }

    // ---------- por quadro ----------
    /** Depois de o jogador ser posado: guarda, reação à dor e tontura. */
    body(dt) {
        const { player, actionKit } = this.app;
        if (player.vehicle || player.down || player.riding || player.seat) return;
        const b = player.human.bones;
        const ready = [...this.foes].some((p) => p.flee?.foe?.role === 'briga' && p.flee.foe.t > 0 && Math.hypot(p.flee.x - player.x, p.flee.z - player.z) < 5);
        this.stance = damp(this.stance || 0, ready && !actionKit.armed && player.speed < 3.4 ? 1 : 0, 9, dt);
        if (this.stance > 0.02 && !(actionKit.jab > 0)) guard(b, this.stance * 0.9, this.app.time * 5);
        if (this.pain > 0) {
            this.pain = Math.max(0, this.pain - dt);
            recoil(b, Math.sin(Math.PI * this.pain / 0.42), this.painSide);
        }
    }

    update(dt) {
        if (dt <= 0) return;
        const { app } = this;
        const { player, patrol } = app;
        this.comboT -= dt;
        this.quiet -= dt;
        this.flash = Math.max(0, this.flash - dt);
        this.veil.classList.toggle('on', this.flash > 0 || (this.hp < 26 && !this.out));
        if (this.out) {
            this.out.t += dt;
            app.canvas.closest('.game-shell').classList.toggle('is-out', this.out.t > 0.8);
            if (this.out.t > 3.4 && !this.out.gone) {
                this.out.gone = true;
                app.cut(() => {
                    app.canvas.closest('.game-shell').classList.remove('is-out');
                    this.wake();
                });
            }
            return;
        }
        this.calm += dt;
        if (this.calm > 6 && this.hp < 50) this.heal(Math.min(5 * dt, 50 - this.hp));
        // Recuar sem bater é defender: o golpe pega nos braços.
        this.guarding = this.stance > 0.5 && !(app.actionKit.jab > 0) && player.vx * Math.sin(player.look) + player.vz * Math.cos(player.look) < -0.4;
        // Os dois mais próximos batem; a vez passa quando alguém cai ou se afasta.
        const line = [...this.foes].filter((p) => p.flee?.foe?.role === 'briga' && !p.fall && !p.gone)
            .sort((a, b) => dist2(a.flee, player) - dist2(b.flee, player));
        this.turns = new Set(line.slice(0, 2));
        for (const p of this.foes) if (p.gone || !p.flee?.foe) this.foes.delete(p);
        if (this.call > 0 && (this.call -= dt) <= 0) {
            this.call = 0;
            if (!patrol.active) patrol.state.report(player, this.reason, 1, 'Testemunha');
        }
        this.police(dt);
        if (this.tracer.visible && (this.tracerT -= dt) < 0) this.tracer.visible = false;
    }

    /** Com três estrelas a polícia atira de 4 a 30 m, com linha livre. Correr atrapalha a mira. */
    police(dt) {
        const { player, patrol, effects, audio } = this.app;
        const { state } = patrol;
        for (const o of state.officers) {
            const d = Math.hypot(o.x - player.x, o.z - player.z);
            const free = state.level >= 3 && state.seen && o.ready && d > 4 && d < 30 && !player.down;
            o.aim = damp(o.aim || 0, free ? 1 : 0, 7, dt);
            if (!free) { o.trigger = 1.2 + Math.random(); continue; }
            if ((o.trigger -= dt) > 0) continue;
            o.trigger = 0.9 + Math.random() * 1.5;
            if (!canReach(player.space, o.x, o.z, player.x, player.z, 0.08)) continue;
            const speed = player.vehicle ? Math.abs(player.vehicle.v) * 0.6 : player.speed;
            const hit = Math.random() < clamp(0.72 - d * 0.017 - speed * 0.05, 0.08, 0.7);
            const ux = (player.x - o.x) / d, uz = (player.z - o.z) / d;
            const y = worldGroundY(o.x, o.z) + 1.42;
            const miss = hit ? 0 : (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random());
            const tx = player.x + uz * miss, tz = player.z - ux * miss, ty = player.y + 1.15;
            audio.shot();
            effects.muzzle(o.x + ux * 0.7, y, o.z + uz * 0.7, ux, 0, uz);
            this.line.set(tx - o.x - ux * 0.7, ty - y, tz - o.z - uz * 0.7);
            const len = this.line.length();
            this.tracer.position.set(o.x + ux * 0.7, y, o.z + uz * 0.7).addScaledVector(this.line, 0.5);
            this.tracer.scale.set(1, len, 1);
            this.tracer.quaternion.setFromUnitVectors(UP, this.line.normalize());
            this.tracer.visible = true;
            this.tracerT = 0.045;
            if (hit) this.hurt(player.vehicle ? 5 : 11, ux * 0.4, uz * 0.4);
            else if (player.vehicle) audio.clank();
        }
    }
}

const UP = new THREE.Vector3(0, 1, 0);
const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
const to = (bone, axis, v, k) => { bone.rotation[axis] += (v - bone.rotation[axis]) * k; };

/** Punhos no queixo, um pé atrás e o corpo balançando. */
export function guard(b, k, t) {
    const sway = Math.sin(t);
    to(b.armL, 'x', -0.98 + 0.05 * sway, k);
    to(b.armR, 'x', -0.86 - 0.05 * sway, k);
    to(b.armL, 'z', 0.1, k);
    to(b.armR, 'z', -0.12, k);
    to(b.foreL, 'x', -2.05 + 0.07 * sway, k);
    to(b.foreR, 'x', -2.2 - 0.07 * sway, k);
    to(b.foreL, 'z', -0.2, k);
    to(b.foreR, 'z', 0.2, k);
    b.chest.rotation.y += -0.22 * k;
    b.spine.rotation.x += 0.13 * k;
    b.head.rotation.y += 0.2 * k;
    b.head.rotation.x += 0.07 * k;
}

/** u de 0 a 1. `hook`: golpe em arco, com o cotovelo aberto. */
export function punch(b, u, side, hook = 0) {
    const reach = u < 0.45 ? smoothstep(0.16, 0.45, u) : 1 - smoothstep(0.45, 1, u);
    const wind = smoothstep(0, 0.16, u) * (1 - smoothstep(0.16, 0.34, u));
    const arm = side > 0 ? b.armL : b.armR, fore = side > 0 ? b.foreL : b.foreR;
    b.hips.rotation.y -= side * (0.2 * reach - 0.12 * wind);
    b.spine.rotation.y -= side * (0.26 * reach - 0.16 * wind);
    b.chest.rotation.y -= side * (0.42 * reach - 0.24 * wind);
    b.spine.rotation.x += 0.15 * reach;
    to(arm, 'x', -1.5 + 0.12 * hook, reach);
    to(arm, 'z', side * (hook ? 0.75 : -0.08), reach);
    to(fore, 'x', hook ? -1.35 : -0.12, reach);
    to(arm, 'x', -0.55, wind * 0.7);
    (side > 0 ? b.thighL : b.thighR).rotation.x -= 0.3 * reach;
}

function recoil(b, k, side) {
    b.head.rotation.y += side * 0.75 * k;
    b.head.rotation.x -= 0.34 * k;
    b.chest.rotation.y += side * 0.34 * k;
    b.spine.rotation.x -= 0.24 * k;
    b.spine.rotation.z += side * 0.08 * k;
}

/** Celular na altura dos olhos, com as duas mãos. */
function film(b, k, t) {
    const drift = 0.03 * Math.sin(t * 1.3);
    to(b.armR, 'x', -1.32 + drift, k);
    to(b.armR, 'z', 0.12, k);
    to(b.foreR, 'x', -0.95, k);
    to(b.armL, 'x', -1.22 + drift, k);
    to(b.armL, 'z', -0.2, k);
    to(b.foreL, 'x', -1.12, k);
    b.head.rotation.x += 0.05 * k;
}

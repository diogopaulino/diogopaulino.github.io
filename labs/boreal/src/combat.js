/** Pulsos de aurora (teleguiados) e gotas de plasma. Mira e campo seguem LOCK e as regras de config.js. */
import * as THREE from 'three';
import { AURORA, SOLAR, halo, plasmaBall } from './effects.js';
import { LOCK, HEALTH, BRAWL, ENERGY } from './config.js';

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const EMBER = new THREE.Color(1.3, 0.5, 0.1);

export class Combat {
    constructor(game) {
        this.g = game;
        this.bolts = [];
        this.drops = [];
        this.pool = [];
        this.cool = 0;
        this.lock = null;
        this.rush = null;
        this.combo = 0;
        this.comboT = 0;
        this.boltGeo = new THREE.OctahedronGeometry(0.42, 0);
        this.boltGeo.scale(0.6, 0.6, 2.6);
        this.boltMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 3.4, 2.3) });
    }

    clear() {
        for (const b of this.bolts) b.mesh.removeFromParent();
        for (const d of this.drops) this.retire(d);
        this.bolts.length = this.drops.length = 0;
        this.rush = null;
        this.combo = 0;
        this.lock = null;
    }

    /** Alvo com maior alinhamento; a distância só desempata. */
    aim() {
        const { flight } = this.g;
        let best = null, score = -1;
        const test = (t) => {
            _a.subVectors(t.p, flight.p);
            const d = _a.length();
            if (d > (t.range || LOCK.range) || d < 1) return;
            const c = _a.dot(flight.fwd) / d;
            if (c < LOCK.cone && d > 26) return;
            const s = c + (1 - d / LOCK.range) * 0.22 + (t === this.lock ? 0.02 : 0);
            if (s > score) { score = s; best = t; }
        };
        for (const t of this.g.mission?.targets || []) if (!t.dead && !t.immune) test(t);
        for (const d of this.drops) if (d.threat && !d.reflected) test(d);
        this.lock = best;
    }

    fire() {
        const { flight, scene, audio, boreal } = this.g;
        const mesh = new THREE.Mesh(this.boltGeo, this.boltMat);
        mesh.add(halo(0x52ffc0, 5, 0.8));
        mesh.position.copy(flight.p).addScaledVector(flight.fwd, 1.6);
        scene.add(mesh);
        this.bolts.push({ mesh, v: flight.fwd.clone().multiplyScalar(flight.speed + 190), target: this.lock, life: 3 });
        boreal.push = 1;
        audio.play('pulse');
    }

    /**
     * Gota de plasma. homing: rad/s de correção · threat: pode ser travada pelo pulso.
     * onGround(d) dispara ao tocar o chão ou um telhado.
     */
    drop(p, v, { radius = 1.5, homing = 0, life = 12, threat = true, hp = 1, onGround = null, owner = null, damage = HEALTH.plasma, range = 0, ash = false } = {}) {
        const size = Math.round(radius * 4) * (ash ? -1 : 1);
        const i = this.pool.findIndex((m) => m.userData.size === size);
        const mesh = i >= 0 ? this.pool.splice(i, 1)[0] : plasmaBall(radius, { gain: 1.1, detail: radius > 4 ? 4 : 2 });
        mesh.userData.size = size;
        mesh.userData.u.uDark.value = ash ? 0.8 : 0;
        mesh.position.copy(p);
        this.g.scene.add(mesh);
        const d = { mesh, p: mesh.position, v: v.clone(), radius, homing, life, threat, hp, max: hp, onGround, owner, damage, range, trail: 0 };
        this.drops.push(d);
        return d;
    }

    retire(d) {
        if (d.dead) return;
        d.mesh.removeFromParent();
        this.pool.push(d.mesh);
        d.dead = true;
    }

    pop(d, reward = true) {
        const { sparks, shocks, audio, flight } = this.g;
        sparks.burst(d.p, 34, 20 + d.radius * 5, SOLAR, { size: 0.8 + d.radius * 0.25, life: 0.9, drag: 2.4 });
        sparks.burst(d.p, 14, 26, AURORA.a, { size: 0.9, life: 0.7, drag: 2 });
        shocks.fire(d.p, SOLAR, 7 + d.radius * 6, 0.6);
        audio.play('explode', Math.min(1, 0.35 + d.radius * 0.1));
        if (reward) flight.energy = Math.min(100, flight.energy + 7);
        this.retire(d);
    }

    /** Golpe: investida até o adversário. Sem alvo ao alcance, só o gesto. */
    strike() {
        const { flight, boreal, audio, mission } = this.g;
        const foe = mission?.brawler;
        boreal.punch(this.combo);
        flight.energy -= ENERGY.strike;
        audio.play('swing');
        if (foe && !foe.dead && foe.p.distanceTo(flight.p) < BRAWL.range + foe.radius) this.rush = { foe, t: 0 };
    }

    dodge(input) {
        const { flight, audio, sparks, mission } = this.g;
        const s = input.x < -0.15 ? 1 : -1;
        flight.knock.add(_a.set(Math.cos(flight.yaw) * s, 0, -Math.sin(flight.yaw) * s).multiplyScalar(BRAWL.dodge));
        flight.ghost = BRAWL.ghost;
        flight.spin = 1;
        flight.spinDir = s;
        flight.energy -= ENERGY.dodge;
        this.rush = null;
        audio.play('dodge');
        sparks.burst(flight.p, 16, 12, AURORA.b, { size: 0.7, life: 0.5 });
        mission?.dodged?.();
    }

    stepRush(dt) {
        const { flight, sparks, shocks, audio, boreal, city } = this.g;
        const { foe } = this.rush;
        this.rush.t += dt;
        _a.subVectors(foe.p, flight.p);
        const d = _a.length();
        if (foe.dead || this.rush.t > 0.8) { this.rush = null; return; }
        if (d > foe.radius + BRAWL.reach) {
            flight.p.addScaledVector(_a, Math.min(1, BRAWL.rush * dt / d));
            city?.resolve(flight.p, 1.4, _b);
            flight.yaw = Math.atan2(_a.x, _a.z);
            flight.pitch = Math.asin(Math.max(-0.95, Math.min(0.95, _a.y / d)));
            sparks.emit(flight.p, _b.set(0, 0, 0), AURORA.b, { size: 1, life: 0.4 });
            return;
        }
        this.rush = null;
        this.combo = this.comboT > 0 ? (this.combo + 1) % 3 : 0;
        this.comboT = BRAWL.chain;
        const heavy = this.combo === 2;
        _b.copy(foe.p).addScaledVector(_a, -foe.radius / d);
        shocks.fire(_b, AURORA.b, heavy ? 34 : 15, heavy ? 0.7 : 0.35);
        sparks.burst(_b, heavy ? 40 : 18, heavy ? 52 : 34, AURORA.a, { size: heavy ? 0.7 : 0.5, life: 0.55 });
        audio.play('hit', heavy ? 1.3 : 0.8);
        flight.shake = Math.min(1, flight.shake + (heavy ? 0.7 : 0.35));
        flight.speed *= 0.25;
        flight.knock.addScaledVector(_a, -16 / d);
        this.g.hold(heavy ? 0.11 : 0.05);
        boreal.punch(this.combo);
        foe.strike(heavy ? 12 : 6, heavy, _a.divideScalar(d));
    }

    update(dt, input) {
        this.comboT -= dt;
        this.brawlT = (this.brawlT ?? 0) - dt;
        if (input.tap('strike') && this.brawlT <= 0 && !this.rush && this.g.flight.energy > ENERGY.strike) {
            this.brawlT = 0.42;
            this.strike();
        }
        if (input.tap('dodge') && this.g.flight.energy > ENERGY.dodge && this.g.flight.ghost <= 0) this.dodge(input);
        if (this.rush) this.stepRush(dt);
        const { flight, sparks } = this.g;
        this.aim();
        this.cool -= dt;
        if (input.pulse && this.cool <= 0 && flight.energy > 5) {
            this.cool = 0.2;
            flight.energy -= 5;
            this.fire();
        }
        for (let i = this.bolts.length - 1; i >= 0; i--) {
            const b = this.bolts[i];
            // um acerto pode encerrar a missão e esvaziar as listas
            if (!b) break;
            if (this.stepBolt(b, dt)) {
                sparks.burst(b.mesh.position, 6, 10, AURORA.c, { life: 0.4 });
                b.mesh.removeFromParent();
                this.bolts.splice(i, 1);
            }
        }
        for (let i = this.drops.length - 1; i >= 0; i--) {
            const d = this.drops[i];
            if (!d) break;
            if (d.dead || this.stepDrop(d, dt)) {
                this.retire(d);
                const k = this.drops.indexOf(d);
                if (k >= 0) this.drops.splice(k, 1);
            }
        }
    }

    stepBolt(b, dt) {
        const { sparks, shocks, audio, city } = this.g;
        b.life -= dt;
        const t = b.target && !b.target.dead ? b.target : null;
        const at = b.mesh.position;
        if (t) {
            const sp = b.v.length();
            _a.subVectors(t.p, at).normalize().multiplyScalar(sp);
            b.v.lerp(_a, 1 - Math.exp(-9 * dt)).setLength(sp + 120 * dt);
        }
        _b.copy(at);
        at.addScaledVector(b.v, dt);
        b.mesh.lookAt(_a.copy(at).add(b.v));
        sparks.emit(_b, _a.copy(b.v).multiplyScalar(0.08), AURORA.a, { size: 0.9, life: 0.32 });
        if (t) {
            // distância do alvo ao segmento percorrido: não atravessa em alta velocidade
            _a.subVectors(at, _b);
            const k = Math.max(0, Math.min(1, (t.p.x - _b.x) * _a.x + (t.p.y - _b.y) * _a.y + (t.p.z - _b.z) * _a.z) / (_a.lengthSq() || 1));
            _b.addScaledVector(_a, Math.min(1, k));
            if (_b.distanceTo(t.p) < (t.radius || 1.5) + 1.6) {
                if (t.hit) t.hit(b);
                else if (--t.hp <= 0) this.pop(t);
                else {
                    shocks.fire(t.p, AURORA.b, t.radius * 2.2, 0.3);
                    audio.play('hit', 0.4);
                }
                return true;
            }
        } else if (city?.inside(at.x, at.y, at.z)) {
            sparks.burst(at, 10, 12, AURORA.b, { life: 0.5 });
            return true;
        }
        return b.life <= 0;
    }

    stepDrop(d, dt) {
        const { flight, sparks, shocks, audio, boreal, city } = this.g;
        d.life -= dt;
        const aim = d.reflected ? d.owner : d.homing ? flight : null;
        if (aim && !aim.dead) {
            const sp = d.v.length();
            _a.subVectors(aim.p, d.p).normalize().multiplyScalar(sp);
            d.v.lerp(_a, 1 - Math.exp(-(d.reflected ? 7 : d.homing) * dt)).setLength(sp);
        }
        d.p.addScaledVector(d.v, dt);
        d.mesh.userData.u.uTime.value += dt * 2;
        d.trail += dt * 34;
        while (d.trail > 1) {
            d.trail--;
            _a.randomDirection().multiplyScalar(d.radius * 0.7).add(d.p);
            sparks.emit(_a, _b.randomDirection().multiplyScalar(1.5), d.reflected ? AURORA.a : EMBER, { size: d.radius * 0.9, life: 0.7, drag: 1 });
        }
        if (d.reflected) {
            if (!d.owner.dead && d.p.distanceTo(d.owner.p) < d.owner.radius + d.radius + 2) {
                d.owner.hit(d);
                this.pop(d, false);
                return true;
            }
            return d.life <= 0;
        }
        const dist = d.p.distanceTo(flight.p);
        if (flight.fieldOn && dist < 7 + d.radius) {
            boreal.fieldU.uHit.value = 1;
            shocks.fire(d.p, AURORA.a, 12, 0.45);
            audio.play('reflect');
            if (d.owner && !d.owner.dead) {
                d.reflected = true;
                d.life = 6;
                d.v.subVectors(d.owner.p, d.p).setLength(Math.max(90, d.v.length() * 1.7));
                return false;
            }
            this.pop(d);
            return true;
        }
        if (dist < d.radius + 1.5) {
            flight.damage(d.damage);
            flight.knock.add(_a.subVectors(flight.p, d.p).setLength(26));
            this.g.hud.flash();
            audio.play('hit');
            this.pop(d, false);
            return true;
        }
        if (city && d.onGround && city.inside(d.p.x, d.p.y, d.p.z, 0.5)) {
            d.onGround(d);
            this.pop(d, false);
            return true;
        }
        return d.life <= 0;
    }
}

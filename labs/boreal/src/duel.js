/**
 * Estação polar: duelo com Cinza.
 *
 * Estados: ronda → anúncio (0,95 s; 0,7 s na segunda metade) → ataque → aberto (1,8 s, dano dobrado)
 *   lança   investida a 125 m/s; o campo ligado no choque a quebra
 *   lascas  5 estilhaços teleguiados; devolvidos pelo campo, ferem 7
 *   sede    pousa num módulo e suga 5 % do calor por segundo até levar 26 de dano ou passarem 9 s
 * Aprendizado: guarda os 6 últimos acertos. Se 5 forem do mesmo tipo, a casca endurece contra ele (dano ×0,25)
 * até levar 3 acertos do outro. A escolha do ataque também muda: quem paira recebe lança, quem foge recebe lascas.
 * O arremesso da série abre a guarda no máximo a cada 9 s; fora isso, ele recua e responde.
 * Vida 520. Em zero ele cai; o capítulo termina aquecendo o núcleo com o campo por 3 s.
 */
import * as THREE from 'three';
import { clamp, damp } from '../../shared/gfx/core.js';
import { AURORA, pillar } from './effects.js';
import { Aru } from './characters.js';
import { Cinza } from './cinza.js';
import { Mission } from './mission.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _a = V();
const _b = V();
const LIFE = 520;
const DULL = new THREE.Color(0.8, 0.45, 1.3);

export class DuelMission extends Mission {
    start() {
        const { flight, scene, sparks, city, curtains, audio } = this.g;
        flight.reset(V(-30, 34, 190), Math.PI);
        this.spawn = [flight.p.clone(), flight.yaw];
        curtains.level = 0.75;
        this.cinza = new Cinza(scene, sparks);
        this.cinza.position.set(40, 44, 20);
        this.aru = new Aru(scene, sparks, 1.3);
        this.aru.position.copy(city.modules[1].p).add(V(0, 1.2, 0));
        const p = this.cinza.position;
        this.brawler = { p, radius: 5, dead: false, strike: (n, heavy, dir) => this.hurt(n, 'golpe', heavy, dir) };
        this.targets = [{ p, radius: 5, range: 260, hit: (b) => (b.reflected ? this.hurt(7, 'campo') : this.hurt(2.4, 'pulso')) }];
        this.owner = { p, radius: 5, dead: false, hit: () => this.hurt(7, 'campo') };
        this.life = LIFE;
        this.heat = 100;
        this.log = [];
        this.guard = null;
        this.other = 0;
        this.set('ronda', 3);
        this.turns = 0;
        this.openAt = 0;
        this.warm = 0;
        this.goal = { text: 'Enfrente Cinza no ar', value: 0, total: 0 };
        this.g.say([['Dora', `Use ${this.g.hint('strike')} para avançar nele e ${this.g.hint('dodge')} para esquivar quando a coroa abrir.`]]);
        audio.intensity = 0.7;
    }

    set(state, time) {
        this.state = state;
        this.left = time;
        this.age = 0;
        const s = this.cinza.shape;
        s.raise = state === 'anuncio' ? 1 : state === 'lanca' ? 0.35 : 0;
        s.rage = state === 'anuncio' || state === 'sede' ? 1 : 0.3;
        s.spread = state === 'aberto' ? 0.8 : 0;
    }

    /** Esquiva a tempo: o golpe seguinte sai com ele aberto. */
    dodged() {
        const soon = this.state === 'anuncio' && this.left < 0.4;
        const close = this.state === 'lanca' && this.cinza.position.distanceTo(this.g.flight.p) < 55;
        if (!soon && !close) return;
        this.perfect = true;
        this.g.hold(0.3);
        this.g.audio.play('reflect');
    }

    hurt(n, kind, heavy = false, dir = null) {
        if (this.state === 'frio' || this.done) return;
        const { sparks, shocks, audio, combat } = this.g;
        const c = this.cinza;
        const blocked = this.guard === kind;
        const dmg = n * (blocked ? 0.25 : 1) * (this.state === 'aberto' ? 2 : 1);
        this.life = Math.max(0, this.life - dmg);
        c.u.uHit.value = blocked ? 0.25 : 1;
        this.log.push(kind);
        if (this.log.length > 6) this.log.shift();
        if (blocked) audio.play('warn');
        else {
            if (kind !== 'pulso') sparks.burst(c.position, 14, 34, DULL, { size: 0.55, life: 0.6 });
            if (this.guard && ++this.other >= 3) this.shield(null);
        }
        if (!this.guard && kind !== 'campo' && this.log.length === 6 && this.log.filter((k) => k === kind).length >= 5) this.shield(kind);
        if (this.state === 'sede') {
            this.sip -= dmg;
            if (this.sip <= 0) this.stagger();
        }
        if (heavy && dir && !blocked) {
            this.push = dir.clone().multiplyScalar(58);
            if (this.state === 'ronda') {
                if (this.t > this.openAt) {
                    this.openAt = this.t + 9;
                    this.stagger(1);
                } else this.left = Math.min(this.left, 0.6);
            }
        }
        if (this.life < LIFE / 2 && !this.half) {
            this.half = true;
            this.g.say([['Aru', 'Ele está mais bravo. Isso é medo.']]);
            audio.intensity = 0.95;
        }
        if (this.life <= 0) {
            this.set('frio', 0);
            this.brawler.dead = this.owner.dead = this.targets[0].dead = true;
            combat.clear();
            shocks.fire(c.position, AURORA.c, 90, 1.4);
            audio.play('explode');
            audio.intensity = 0.35;
            this.g.say([['Boreal', 'Chega. Você só está com frio.']]);
            this.beam = this.add(pillar(0x52ffc0, 9, 130));
            this.beam.visible = false;
        }
    }

    shield(kind) {
        this.guard = kind;
        this.other = 0;
        this.log.length = 0;
        this.cinza.u.uGuard.value.setRGB(...(kind === 'pulso' ? [0.1, 1.1, 0.8] : kind === 'golpe' ? [0.6, 0.25, 1.4] : [0, 0, 0]));
        if (kind && !this.told) {
            this.told = true;
            this.g.say([['Dora', 'Ele aprendeu o seu ataque! A casca mudou de cor. Varie.']]);
        }
    }

    stagger(time = 1.8) {
        this.set('aberto', time);
        this.g.audio.play('hit', 0.7);
    }

    choose() {
        const { flight, city } = this.g;
        const d = this.cinza.position.distanceTo(flight.p);
        this.turns++;
        if (this.turns % 4 === 3) {
            this.next = 'sede';
            this.module = city.modules[Math.floor(Math.random() * 3)];
        } else this.next = d > 110 ? 'lascas' : flight.v.length() < 18 ? 'lanca' : Math.random() < 0.55 ? 'lanca' : 'lascas';
        this.set('anuncio', this.half ? 0.7 : 0.95);
        this.g.audio.play('warn');
    }

    attack() {
        const { flight, combat, audio } = this.g;
        const c = this.cinza;
        if (this.next === 'lanca') {
            this.dir = V().subVectors(flight.p, c.position).addScaledVector(flight.v, 0.2).normalize();
            this.touched = false;
            this.set('lanca', 1.05);
            audio.play('boost');
        } else if (this.next === 'lascas') {
            for (let k = 0; k < (this.half ? 7 : 5); k++) {
                const a = k / 5 * 6.283;
                _a.subVectors(flight.p, c.position).normalize().multiplyScalar(48);
                _a.x += Math.cos(a) * 20;
                _a.y += Math.sin(a) * 16 + 8;
                combat.drop(_b.copy(c.position).addScaledVector(_a, 0.12), _a, { radius: 1.1, homing: 1.3, life: 5, owner: this.owner, damage: 9, threat: false, ash: true });
            }
            audio.play('pulse');
            this.set('ronda', 2.6);
        } else {
            this.sip = 26;
            this.set('sede', 9);
        }
    }

    move(dt) {
        const { flight, city, shocks, audio, sparks, hud } = this.g;
        const c = this.cinza, p = c.position;
        if (this.push) {
            p.addScaledVector(this.push, dt);
            this.push.multiplyScalar(Math.exp(-2.6 * dt));
            if (this.push.lengthSq() < 4) this.push = null;
        }
        if (this.state === 'ronda' || this.state === 'anuncio') {
            const r = this.state === 'anuncio' ? 38 : 46, a = this.t * 0.45;
            _a.set(flight.p.x + Math.cos(a) * r, Math.max(18, flight.p.y + 5 + Math.sin(this.t * 0.9) * 7), flight.p.z + Math.sin(a) * r);
            const far = Math.hypot(_a.x, _a.z);
            if (far > 420) { _a.x *= 420 / far; _a.z *= 420 / far; }
            p.lerp(_a, 1 - Math.exp(-(this.state === 'anuncio' ? 1.1 : 1.7) * dt));
        } else if (this.state === 'lanca') {
            p.addScaledVector(this.dir, 125 * dt);
            sparks.emit(p, _b.set(0, 0, 0), DULL, { size: 3, life: 0.6 });
            const d = p.distanceTo(flight.p);
            if (!this.touched && d < 7.5) {
                this.touched = true;
                if (flight.ghost > 0) {
                    this.perfect = true;
                } else if (flight.fieldOn) {
                    shocks.fire(flight.p, AURORA.a, 34, 0.7);
                    audio.play('reflect');
                    this.g.hold(0.12);
                    this.hurt(6, 'campo');
                    if (this.state === 'lanca') this.stagger();
                } else {
                    flight.damage(20);
                    flight.knock.addScaledVector(this.dir, 55);
                    hud.flash();
                    audio.play('hit');
                }
            }
        } else if (this.state === 'sede') {
            _a.copy(this.module.p).setY(this.module.p.y + 9);
            p.lerp(_a, 1 - Math.exp(-2.2 * dt));
            if (p.distanceTo(_a) < 9) {
                this.heat = Math.max(0, this.heat - 5 * dt);
                this.life = Math.min(LIFE, this.life + 1.4 * dt);
                if (Math.random() < dt * 40) {
                    _b.set((Math.random() - 0.5) * 22, -4, (Math.random() - 0.5) * 9).add(this.module.p);
                    sparks.emit(_b, _a.subVectors(p, _b).multiplyScalar(0.9), new THREE.Color(1.6, 0.8, 0.25), { size: 1.1, life: 1, drag: 0 });
                }
            }
        } else if (this.state === 'aberto') p.y = damp(p.y, Math.max(12, p.y - 6), 1, dt);
        city.resolve(p, 5, _b);
    }

    update(dt) {
        this.t += dt;
        const { flight, city, hud } = this.g;
        const c = this.cinza;
        this.aru.face(_a.subVectors(c.position, this.aru.position));
        this.aru.update(dt, this.t, { heat: 0.8, mode: 'idle' });
        this.age += dt;
        city.modules.forEach((m) => {
            const k = this.state === 'sede' && m === this.module ? 0.25 + 0.2 * Math.sin(this.t * 23) : 1;
            m.light.intensity = damp(m.light.intensity, 260 * k * (0.25 + 0.75 * this.heat / 100), 5, dt);
        });
        city.panes.material.emissiveIntensity = 0.6 + 2.6 * this.heat / 100;
        if (this.state === 'frio') return this.cold(dt);
        this.left -= dt;
        this.move(dt);
        c.u.uHeat.value = damp(c.u.uHeat.value, this.state === 'anuncio' ? 2.4 : this.state === 'sede' ? 1.8 : 0.55, 5, dt);
        c.update(dt, this.t, this.state === 'lanca' ? _b.copy(c.position).add(this.dir) : flight.p);
        if (this.left <= 0) {
            if (this.state === 'ronda') this.choose();
            else if (this.state === 'anuncio') this.attack();
            else if (this.state === 'lanca') this.perfect ? this.stagger(2.2) : this.set('ronda', 1.6);
            else this.set('ronda', this.half ? 1.7 : 2.4);
            if (this.state !== 'lanca') this.perfect = false;
        }
        const alert = this.state === 'anuncio' || this.state === 'sede' || this.state === 'lanca';
        this.marks = [{ p: c.position, label: this.state === 'aberto' ? 'Aberto!' : this.state === 'sede' ? 'Sugando o calor' : 'Cinza', kind: this.state === 'aberto' ? 'aurora' : alert ? 'danger' : 'sun' }];
        this.goal.text = this.state === 'anuncio' ? 'Ele vai atacar: esquive' : this.state === 'sede' ? 'Tire Cinza de cima do módulo' : this.state === 'aberto' ? 'Agora! Ele está aberto'
            : this.guard ? `Casca dura contra ${this.guard}. Varie o ataque` : 'Enfrente Cinza no ar';
        this.goal.bar = { label: 'Cinza', value: this.life / LIFE };
        this.goal.extra = { label: 'Calor da base', value: this.heat / 100 };
        if (this.heat <= 0) this.g.fail('A base congelou.', 'Quando ele pousar num módulo, largue tudo e golpeie até ele cair.');
        else if (this.heat < 35 && !this.alarm) {
            this.alarm = true;
            hud.flash(0.4);
            this.g.say([['Dora', 'Estou vendo meu hálito aqui dentro!']]);
        }
    }

    /** Sem força, ele pousa. O campo devolve o calor e a casca vira geada. */
    cold(dt) {
        const { flight, sparks, shocks, audio } = this.g;
        const c = this.cinza, p = c.position;
        this.rest ??= V(clamp(p.x, -300, 300), 9, clamp(p.z, 40, 300));
        p.lerp(this.rest, 1 - Math.exp(-1.1 * dt));
        c.shape.raise = 0;
        c.shape.rage = 0;
        c.shape.spread = 0.12;
        const near = p.distanceTo(flight.p) < 26;
        if (near) flight.energy = Math.max(flight.energy, 30);
        if (near && flight.fieldOn) {
            this.warm += dt;
            if (Math.random() < dt * 60) {
                _a.randomDirection().multiplyScalar(6).add(p);
                sparks.emit(_a, _b.subVectors(p, _a).multiplyScalar(0.8), AURORA.a, { size: 1, life: 1, drag: 0 });
            }
        }
        const k = clamp(this.warm / 3, 0, 1);
        c.u.uHeat.value = damp(c.u.uHeat.value, 0.15 + k * 0.8, 2, dt);
        c.u.uFrost.value = k;
        c.u.uGuard.value.setRGB(0, 0, 0);
        c.update(dt, this.t, flight.p);
        this.beam.visible = !near;
        this.beam.position.set(p.x, 0, p.z);
        this.beam.userData.u.uTime.value += dt;
        this.marks = [{ p, label: 'Cinza', kind: 'aurora' }];
        this.goal.text = near ? 'Segure o campo para aquecê-lo' : 'Chegue perto de Cinza';
        this.goal.bar = { label: 'Calor', value: k };
        this.goal.extra = null;
        if (k >= 1 && !this.done) {
            this.done = true;
            shocks.fire(p, AURORA.a, 120, 1.8);
            sparks.burst(p, 160, 26, new THREE.Color(0.8, 0.95, 1.1), { size: 1.3, life: 3, drag: 1.2 });
            audio.play('power');
            this.g.win();
        }
    }

    dispose() {
        super.dispose();
        this.cinza.dispose();
        this.g.city?.modules?.forEach((m) => { m.light.intensity = 260; });
        if (this.g.city?.panes) this.g.city.panes.material.emissiveIntensity = 3.2;
    }
}

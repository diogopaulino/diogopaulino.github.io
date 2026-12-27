/**
 * Regras de cada missão (contrato em mission.js; tempestade em storm.js; duelo em duel.js).
 *
 *   sparks   8 anéis; depois 7 fagulhas em 150 s (o pulso só alcança 190 m)
 *   relight  5 bairros; a carga dura 60 s (28 s em turbo) e cada entrega gasta 34 %
 *   rain     3 ondas; cada gota no chão tira 8 pontos da cidade, a gigante tira 30
 *   chase    confiança +1,5 a +2,4/s a menos de 95 m de Aru ou sobre o rastro, −1,2/s longe; termina em 100
 *   orbit    5 manchas; cada uma fecha com 2 plasmas devolvidos pelo campo; depois 7 anéis até o Sol
 */
import * as THREE from 'three';
import { seeded, clamp, damp, lerp } from '../../shared/gfx/core.js';
import { AURORA, SOLAR, pillar, plasmaBall, halo } from './effects.js';
import { Mission } from './mission.js';
import { StormMission } from './storm.js';
import { DuelMission } from './duel.js';
import { Aru } from './characters.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();

class SparksMission extends Mission {
    start() {
        const { flight, city } = this.g;
        const px = city.px;
        flight.reset(V(-6 * px - 40, 70, 0), Math.PI / 2);
        this.spawn = [flight.p.clone(), Math.PI / 2];
        const ys = [66, 52, 40, 34, 46, 74, 110, 128];
        this.makeRings(ys.map((y, i) => V((-5 + i * 1.35) * px, y, i > 4 ? (i - 4) * 26 : Math.sin(i * 1.1) * 3)));
        this.goal = { text: 'Atravesse os anéis de aurora', value: 0, total: 8 };
        this.g.say([['Dora', 'Aqueça os sentidos: siga os anéis pela avenida.']]);
        this.g.audio.intensity = 0.5;
    }

    ringPassed() {
        if (this.ring === 3) this.g.say([['Dora', 'Agora o turbo. O campo magnético empurra, você só se inclina.']]);
    }

    begin() {
        const { city, flight } = this.g;
        const rnd = seeded(77);
        const roofs = city.roofs.filter((r) => (r.tall || r.y > 55) && Math.hypot(r.x, r.z) < 720);
        const pick = roofs.filter((r) => r.tall);
        for (let guard = 0; pick.length < 7 && guard < 900; guard++) {
            const r = rnd.pick(roofs);
            if (pick.every((q) => Math.hypot(q.x - r.x, q.z - r.z) > 210)) pick.push(r);
        }
        this.targets = pick.slice(0, 7).map((r) => {
            const mesh = this.add(plasmaBall(2.3, { gain: 1.15 }));
            mesh.position.set(r.x, r.y + 4, r.z);
            const beam = this.add(pillar(0xff8a2a, 2.6, 150));
            beam.position.set(r.x, r.y + 2, r.z);
            const t = { p: mesh.position, radius: 3, range: 190, mesh, beam };
            t.hit = () => this.free(t);
            return t;
        });
        this.goal = { text: 'Solte as fagulhas do alto dos prédios', value: 0, total: this.targets.length, time: 150 };
        this.stage = 1;
        this.spawn = [flight.p.clone(), flight.yaw];
        this.g.say([['Dora', 'Sete fagulhas nas torres. Toque nelas ou use o pulso.']]);
        this.g.audio.intensity = 0.8;
    }

    free(t) {
        if (t.dead) return;
        t.dead = true;
        const { sparks, shocks, audio } = this.g;
        sparks.burst(t.p, 70, 34, SOLAR, { size: 1.2, life: 1.4, drag: 1.6 });
        sparks.burst(t.p, 30, 22, AURORA.a, { size: 1, life: 1.2 });
        shocks.fire(t.p, SOLAR, 34, 0.9);
        audio.play('spark');
        t.mesh.visible = t.beam.visible = false;
        this.goal.value++;
        this.g.flight.energy = 100;
        // cada fagulha solta devolve alguns minutos à noite
        this.g.shiftHour(17.35 + 0.95 * this.goal.value / this.goal.total);
        if (this.goal.value === 4) this.g.say([['Dora', 'O sol começou a descer. Continua!']]);
    }

    update(dt) {
        this.t += dt;
        if (this.stage === 0) {
            const done = this.runRings(dt);
            this.goal.value = this.ring;
            if (done) this.begin();
            return;
        }
        this.rings.forEach((r) => !r.dead && r.update(dt, false));
        this.goal.time -= dt;
        this.marks = [];
        for (const t of this.targets) {
            if (t.dead) continue;
            t.mesh.userData.u.uTime.value += dt;
            t.beam.userData.u.uTime.value += dt;
            this.marks.push({ p: t.p, label: 'Fagulha', kind: 'sun' });
            if (t.p.distanceTo(this.g.flight.p) < 7) this.free(t);
        }
        if (this.goal.value === this.goal.total) this.g.win();
        else if (this.goal.time <= 0) this.g.fail('A tarde ficou presa.', 'As fagulhas esquentaram demais. Use o turbo entre as torres.');
    }
}

class RelightMission extends Mission {
    start() {
        const { flight, city } = this.g;
        const top = city.summit;
        this.source = V(top.x, top.y + 16, top.z);
        this.beam = this.add(pillar(0x3cffb0, 10, 480));
        this.beam.position.copy(this.source).setY(top.y);
        flight.reset(V(1080, 350, 1120), Math.atan2(top.x - 1080, top.z - 1120));
        this.spawn = [flight.p.clone(), flight.yaw];
        const names = ['Zona oeste', 'Laranjeiras', 'Centro', 'Zona norte', 'Costeira'];
        const depth = [40, 190, -170, -20, 120];
        const R = city.cfg.radius * city.scale;
        this.zones = names.map((name, i) => {
            const x = clamp((i + 0.5) / 5 * 2 * city.cfg.radius - city.cfg.radius, -R * 0.78, R * 0.78);
            let best = null, score = -Infinity;
            for (const r of city.roofs) {
                if (city.district(r.x) !== i) continue;
                const s = r.y - Math.hypot(r.x - x, r.z - depth[i]) * 0.35;
                if (s > score) { score = s; best = r; }
            }
            const p = V(best.x, best.y + 7, best.z);
            const lamp = this.add(halo(0x7fb0ff, 16, 0.5));
            lamp.position.copy(p);
            const beam = this.add(pillar(0x6f8cff, 5, 260));
            beam.position.copy(p).setY(best.y);
            return { i, name, p, lamp, beam, on: false };
        });
        this.charge = 0;
        this.goal = { text: 'Busque a aurora no alto do morro', value: 0, total: 5 };
        this.g.say([['Dora', 'A coluna de luz no morro é aurora pura. Atravesse para carregar.']]);
        this.g.audio.intensity = 0.4;
    }

    load() {
        const { flight, sparks, shocks, audio } = this.g;
        if (this.charge < 0.5) {
            audio.play('power');
            shocks.fire(flight.p, AURORA.a, 30, 0.8);
            sparks.burst(flight.p, 80, 26, AURORA.a, { size: 1.1, life: 1.3 });
            if (this.goal.value === 0) this.g.say([['Dora', 'Carregada! Leve até um bairro. O turbo gasta mais rápido.']]);
        }
        this.charge = 1;
        flight.energy = 100;
    }

    light(z) {
        const { city, sparks, shocks, audio } = this.g;
        z.on = true;
        this.charge = Math.max(0, this.charge - 0.34);
        this.goal.value++;
        city.setPower(z.i, 1);
        audio.play('power');
        shocks.fire(z.p, AURORA.b, 160, 1.8);
        shocks.fire(z.p, AURORA.a, 60, 1);
        sparks.burst(z.p, 120, 60, AURORA.a, { size: 1.6, life: 2, drag: 1.1 });
        z.lamp.material.color.setRGB(1.4, 1, 0.6);
        audio.intensity = Math.min(1, 0.4 + this.goal.value * 0.13);
        if (this.goal.value === 1) this.g.say([['Dora', `${z.name} no ar! Cada entrega usa um terço da carga.`]]);
        if (this.goal.value === 3) this.g.say([['Dora', 'Ouviu? Estão batendo panela na janela. De alegria.']]);
    }

    update(dt) {
        this.t += dt;
        const { flight, sparks, boreal } = this.g;
        this.beam.userData.u.uTime.value += dt;
        const near = Math.hypot(flight.p.x - this.source.x, flight.p.z - this.source.z) < 24 && flight.p.y > this.source.y - 22;
        if (near) this.load();
        else if (this.charge > 0) {
            this.charge = Math.max(0, this.charge - dt * (flight.boosting ? 1 / 28 : 1 / 60));
            if (Math.random() < dt * 40) {
                _a.randomDirection().multiplyScalar(1.6).add(flight.p);
                sparks.emit(_a, _b.set(0, 1, 0), AURORA.a, { size: 0.8 * this.charge + 0.2, life: 1.2 });
            }
            if (this.charge === 0) this.g.say([['Dora', 'A carga acabou. Volte ao morro.']]);
        }
        boreal.glow.intensity += this.charge * 26;
        const loaded = this.charge > 0.02;
        this.marks = loaded ? [] : [{ p: this.source, label: 'Aurora', kind: 'aurora' }];
        for (const z of this.zones) {
            const u = z.beam.userData.u;
            u.uTime.value += dt;
            if (z.on) { u.uA.value = damp(u.uA.value, 0, 1, dt); continue; }
            u.uA.value = loaded ? 1 : 0.25;
            z.lamp.material.opacity = 0.5 + 0.4 * Math.sin(this.t * 3 + z.i);
            if (!loaded) continue;
            this.marks.push({ p: z.p, label: z.name, kind: 'aurora' });
            if (z.p.distanceTo(flight.p) < 20) this.light(z);
        }
        this.goal.text = loaded ? 'Leve a luz aos bairros' : 'Busque a aurora no alto do morro';
        this.goal.bar = { label: 'Carga', value: this.charge };
        if (this.goal.value === 5) {
            for (const z of this.zones) z.beam.visible = z.lamp.visible = false;
            this.g.win();
        }
    }
}

class RainMission extends Mission {
    start() {
        const { flight, city } = this.g;
        flight.reset(V(-city.px, 150, 420), Math.PI);
        this.spawn = [flight.p.clone(), flight.yaw];
        this.rnd = seeded(5);
        this.city = 100;
        this.wave = 0;
        this.left = 0;
        this.wait = 3;
        this.waves = [{ n: 10, gap: 2.5, v: 17 }, { n: 15, gap: 1.9, v: 21 }, { n: 12, gap: 2.1, v: 23, big: true }];
        this.goal = { text: '', value: 0, total: 3 };
        this.aru = new Aru(this.g.scene, this.g.sparks, 5);
        this.aru.position.set(city.tower.x, 365, city.tower.z);
        this.g.say([['Dora', this.g.touch ? 'O botão Pulso dispara. A mira trava sozinha.' : 'Espaço dispara o pulso. A mira trava sozinha.']]);
        this.g.audio.intensity = 0.5;
    }

    spawnDrop(v, big) {
        const rnd = this.rnd;
        // cai perto do rumo da heroína: a defesa tem de ser possível
        const f = this.g.flight;
        const a = rnd() * 6.28, r = big ? 0 : 60 + rnd() * 250;
        const from = this.aru.position.clone();
        const tx = clamp(f.p.x * 0.45 + Math.cos(a) * r, -520, 520), tz = clamp(f.p.z * 0.45 + Math.sin(a) * r - 60, -560, 380);
        const time = Math.max((from.y - 20) / v, Math.hypot(tx - from.x, tz - from.z) / 60);
        const vel = V(tx - from.x, 10 - from.y, tz - from.z).divideScalar(time);
        this.g.combat.drop(from, vel, {
            radius: big ? 9 : 2.4 + rnd() * 1.4, life: 60, range: 300, hp: big ? 14 : rnd() < 0.25 ? 2 : 1, damage: big ? 40 : 16,
            onGround: (d) => this.impact(d, big)
        });
    }

    impact(d, big) {
        this.city = Math.max(0, this.city - (big ? 30 : 8));
        const { shocks, sparks, flight, audio, hud } = this.g;
        shocks.fire(d.p, SOLAR, big ? 160 : 60, 1.2);
        sparks.burst(d.p, 90, 55, SOLAR, { size: 2.2, life: 1.8, drag: 1.4, gravity: 12 });
        flight.shake = Math.min(1, flight.shake + clamp(1 - d.p.distanceTo(flight.p) / 400, 0.1, 0.8));
        audio.play('warn');
        hud.flash(0.4);
    }

    nextWave() {
        this.wave++;
        this.goal.value = this.wave;
        this.opened = false;
        this.wait = 3;
        if (this.wave < 3) {
            this.city = Math.min(100, this.city + 12);
            this.g.say([['Boreal', this.wave === 1 ? 'Ei! Eu não vou te machucar!' : 'Pode chorar. Eu fico aqui embaixo.']]);
        }
    }

    update(dt) {
        this.t += dt;
        const { combat, audio, city, flight } = this.g;
        const a = this.aru;
        a.position.set(city.tower.x + Math.sin(this.t * 0.13) * 190, 360 + Math.sin(this.t * 0.6) * 12, city.tower.z + Math.cos(this.t * 0.11) * 120);
        a.face(_a.subVectors(flight.p, a.position));
        a.update(dt, this.t, { heat: 1.1, mode: 'sit' });
        this.wait -= dt;
        const w = this.waves[this.wave];
        if (this.wait <= 0 && this.left > 0) {
            this.wait = w.gap * (0.75 + this.rnd() * 0.5);
            const big = w.big && this.left === 1;
            this.spawnDrop(big ? 11 : w.v, big);
            if (big) this.g.say([['Dora', 'Essa é enorme! Descarrega tudo nela!']]);
            this.left--;
        } else if (this.wait <= 0 && !combat.drops.length) {
            if (this.opened) this.nextWave();
            else if (w) {
                this.opened = true;
                this.left = w.n;
                this.wait = 0.4;
                audio.intensity = 0.65 + this.wave * 0.17;
            }
        }
        this.marks = combat.drops.map((d) => ({ p: d.p, label: d.max > 5 ? 'Gigante' : '', kind: d.p.y < 130 ? 'danger' : 'sun' }));
        this.goal.text = `Onda ${Math.min(3, this.wave + 1)}: derrube o plasma antes do chão`;
        this.goal.bar = { label: 'Cidade', value: this.city / 100 };
        if (this.city <= 0) this.g.fail('Tóquio não aguentou.', 'Priorize as gotas mais baixas. O turbo encurta a distância.');
        else if (this.wave >= 3) this.g.win();
    }
}

class ChaseMission extends Mission {
    start() {
        const { flight, city, scene, sparks } = this.g;
        const { px, pz } = city;
        // esquinas em coordenadas de rua [i, j, altura]; sobe acima dos telhados nas curvas
        const way = [
            [-7, 0, 30], [-4, 0, 13], [-1, 0, 11], [1.6, 0, 13], [3, 0, 12], [4.6, 0, 20], [6, 0.4, 44], [6.4, 1.6, 50], [5, 2, 40], [3, 2, 24],
            [0.6, 2, 26], [-0.6, 1.95, 30], [-2, 1.92, 26], [-3.4, 1.95, 34], [-5, 2.4, 46], [-6, 1.4, 48], [-6, -0.4, 40], [-6, -2, 16], [-6, -4, 14], [-5.4, -5, 38],
            [-4, -5, 26], [-1, -5, 13], [2, -5, 13], [4, -5, 34], [5, -4, 40], [5, -2, 14], [4.4, -0.8, 40], [2.5, -1, 34], [-1, -1, 13], [-4.5, -1, 16], [-7, -0.8, 36]
        ];
        const pts = way.map(([i, j, y]) => V(i * px, y, j * pz));
        // passa entre os pés da torre
        const tw = city.tower;
        pts[11].set(tw.x + 110, 34, tw.z);
        pts[12].set(tw.x, 27, tw.z);
        pts[13].set(tw.x - 120, 38, tw.z);
        this.path = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
        this.path.arcLengthDivisions = 1500;
        this.len = this.path.getLength();
        this.s = 90;
        this.trust = 0;
        this.mile = 0;
        this.pace = 60;
        this.throwT = 6;
        this.dropped = 0;
        this.trail = [];
        const p0 = this.path.getPointAt(0), p1 = this.path.getPointAt(20 / this.len);
        flight.reset(p0, Math.atan2(p1.x - p0.x, p1.z - p0.z));
        flight.speed = 50;
        this.aru = new Aru(scene, sparks, 2.2);
        this.path.getPointAt(this.s / this.len, this.aru.position);
        this.goal = { text: '', value: 0, total: 0 };
        this.g.say([['Dora', 'Fique perto do rastro. O campo segura o que ele soltar.']]);
        this.g.audio.intensity = 0.8;
    }

    /** Volta ao rastro, não ao começo. */
    get spawn() {
        const s = ((this.s - 90) % this.len + this.len) % this.len;
        const p = this.path.getPointAt(s / this.len), q = this.path.getTangentAt(s / this.len);
        return [p, Math.atan2(q.x, q.z)];
    }

    update(dt) {
        this.t += dt;
        const { flight, combat, sparks } = this.g;
        const a = this.aru;
        const dist = a.position.distanceTo(flight.p);
        // elástico: acelera quando você cola, espera quando você fica
        this.pace = damp(this.pace, clamp(66 + (62 - dist) * 0.75, 26, 118), 2, dt);
        this.s = (this.s + this.pace * dt) % this.len;
        this.path.getPointAt(this.s / this.len, a.position);
        this.path.getTangentAt(this.s / this.len, _a);
        a.face(_a);
        a.update(dt, this.t, { fly: 1 });

        this.dropped += this.pace * dt;
        if (this.dropped > 7) {
            this.dropped = 0;
            this.trail.push(a.position.clone());
            if (this.trail.length > 26) this.trail.shift();
        }
        let close = dist;
        for (const p of this.trail) {
            close = Math.min(close, p.distanceTo(flight.p));
            if (Math.random() < dt * 9) {
                _b.randomDirection().multiplyScalar(1.1);
                sparks.emit(_a.copy(p).add(_b), _b, SOLAR, { size: 1, life: 0.8 });
            }
        }
        const inside = dist < 95 || close < 14;
        const gain = inside ? 1.5 + 0.9 * clamp(1 - dist / 95, 0, 1) : -1.2;
        this.trust = clamp(this.trust + gain * dt, 0, 100);
        this.throwT -= dt;
        if (this.throwT <= 0 && dist < 150 && this.trust < 92) {
            this.throwT = lerp(2.9, 1.7, this.trust / 100);
            _a.subVectors(flight.p, a.position).normalize().multiplyScalar(26);
            _a.x += (Math.random() - 0.5) * 9;
            _a.y += Math.random() * 5;
            combat.drop(a.position, _a, { radius: 1.7, homing: 0.35, life: 5, damage: 12 });
        }
        const m = Math.floor(this.trust / 34);
        if (m > this.mile) {
            this.mile = m;
            this.g.say(m === 1 ? [['Aru', 'Por que você não desiste?']] : [['Boreal', 'Porque eu também já me perdi. Olha para mim.']]);
        }
        this.marks = [{ p: a.position, label: 'Aru', kind: inside ? 'aurora' : 'sun' }];
        this.goal.text = inside ? 'Em sintonia. Continue perto' : 'Volte ao rastro de Aru';
        this.goal.bar = { label: 'Confiança', value: this.trust / 100 };
        if (this.trust >= 100) this.g.win();
    }
}

class OrbitMission extends Mission {
    start() {
        const { flight, scene, sparks } = this.g;
        flight.reset(V(-40, 10, 260), Math.PI);
        this.spawn = [flight.p.clone(), flight.yaw];
        this.aru = new Aru(scene, sparks, 26);
        this.crown = this.add(halo(0xff8a2a, 210, 0.5));
        this.spots = this.targets = Array.from({ length: 5 }, (_, i) => {
            const mesh = this.add(plasmaBall(6.5, { gain: 0.8 }));
            mesh.userData.u.uDark.value = 0.9;
            mesh.userData.halo.material.opacity = 0.35;
            const s = { i, p: mesh.position, radius: 7, hp: 2, mesh, dead: false, immune: true };
            s.hit = (d) => d.reflected && (--s.hp > 0 ? this.calm(s) : this.close(s));
            return s;
        });
        this.volley = 4;
        this.goal = { text: '', value: 0, total: 5 };
        this.sun = this.g.sunDir.clone();
        this.g.say([['Dora', 'As manchas são feridas. Segure o campo quando o plasma chegar: ele volta e fecha.']]);
        this.g.audio.intensity = 0.7;
    }

    /** Primeiro acerto: a mancha clareia e encolhe. */
    calm(s) {
        s.mesh.userData.u.uDark.value = 0.35;
        s.mesh.scale.setScalar(0.72);
        this.g.shocks.fire(s.p, AURORA.b, 46, 0.8);
        this.g.audio.play('hit', 0.5);
    }

    close(s) {
        if (s.dead) return;
        s.dead = true;
        const { shocks, sparks, audio, flight } = this.g;
        shocks.fire(s.p, AURORA.a, 90, 1.3);
        shocks.fire(s.p, SOLAR, 60, 0.9);
        sparks.burst(s.p, 160, 60, AURORA.a, { size: 2.6, life: 2, drag: 1 });
        audio.play('explode');
        audio.play('spark');
        s.mesh.visible = false;
        flight.health = Math.min(100, flight.health + 20);
        this.goal.value++;
        audio.intensity = Math.min(1, 0.7 + this.goal.value * 0.06);
        if (this.goal.value === 2) this.g.say([['Aru', 'Essa… essa parou de doer.']]);
        if (this.goal.value === 5) this.stage = 1;
    }

    /** Aru volta ao tamanho de criança; os anéis abrem o caminho até o Sol. */
    road() {
        const { flight, combat, world } = this.g;
        this.stage = 2;
        combat.clear();
        const start = flight.p.clone().addScaledVector(this.sun, 160);
        const side = V(0, 1, 0).cross(this.sun).normalize();
        this.makeRings(Array.from({ length: 7 }, (_, i) => start.clone().addScaledVector(this.sun, i * 190)
            .addScaledVector(side, Math.sin(i * 1.2) * 46).add(V(0, Math.sin(i * 0.9) * 26, 0))), 24);
        this.spawn = [flight.p.clone(), Math.atan2(this.sun.x, this.sun.z)];
        this.goal = { text: 'Abra a estrada até o Sol', value: 0, total: 7 };
        world.sphere = 0;
        world.boost = 210;
        this.g.say([['Boreal', 'Vem comigo, Aru. É por aqui.']]);
    }

    update(dt) {
        this.t += dt;
        if (this.stage === 1) this.road();
        if (this.stage === 2) this.follow(dt);
        else this.duel(dt);
    }

    follow(dt) {
        const { flight } = this.g;
        const a = this.aru;
        a.root.scale.setScalar(damp(a.root.scale.x, 2.4, 1.1, dt));
        this.crown.position.copy(a.position);
        this.crown.material.opacity = damp(this.crown.material.opacity, 0, 1, dt);
        _a.copy(flight.p).addScaledVector(flight.fwd, 5);
        _a.x += 6;
        _a.y += 2;
        a.position.lerp(_a, 1 - Math.exp(-1.6 * dt));
        a.face(flight.fwd);
        a.update(dt, this.t, { fly: 1 });
        const done = this.runRings(dt);
        this.goal.value = this.ring;
        if (done) this.g.win();
    }

    duel(dt) {
        const { flight, combat, audio } = this.g;
        const a = this.aru;
        a.face(_a.subVectors(flight.p, a.position));
        a.update(dt, this.t, { heat: 1.15, mode: 'idle' });
        this.crown.scale.setScalar(200 + 18 * Math.sin(this.t * 1.7));
        // não atravessa o corpo
        if (flight.p.length() < 34) {
            flight.p.setLength(34);
            flight.knock.copy(flight.p).setLength(40);
        }
        this.marks = [];
        const alive = this.spots.filter((s) => !s.dead);
        for (const s of alive) {
            const an = this.t * 0.22 + s.i * Math.PI * 0.4;
            s.p.set(Math.cos(an) * 58, Math.sin(an * 1.7 + s.i) * 30, Math.sin(an) * 58);
            s.mesh.userData.u.uTime.value += dt;
            this.marks.push({ p: s.p, label: 'Mancha', kind: 'danger' });
        }
        this.volley -= dt;
        if (this.volley <= 0 && alive.length) {
            const n = Math.min(3, 1 + Math.floor((5 - alive.length) / 2));
            for (let k = 0; k < n; k++) {
                const s = alive[Math.floor(Math.random() * alive.length)];
                _a.subVectors(flight.p, s.p).normalize().multiplyScalar(62);
                _a.x += (Math.random() - 0.5) * 26 * k;
                _a.y += (Math.random() - 0.5) * 26 * k;
                combat.drop(s.p, _a, { radius: 3, homing: 0.95, life: 9, owner: s, damage: 14, threat: false });
            }
            this.volley = 3.1 - this.goal.value * 0.22;
            audio.play('warn');
        }
        let near = Infinity;
        for (const d of combat.drops) if (!d.reflected) near = Math.min(near, d.p.distanceTo(flight.p));
        this.goal.text = near < 90 ? 'Agora! Segure o campo' : 'Devolva o plasma às manchas com o campo';
    }
}

/** Voo livre: sem relógio. A cada 18 s cai um balão-sonda da Dora; quem quiser, pega no ar. */
class FreeMission extends Mission {
    start() {
        const { flight, city, curtains } = this.g;
        const wild = city.cfg.wild;
        flight.reset(V(-3 * city.px, 110, wild ? 420 : city.land(0, 560) > 0 ? 560 : city.land(0, 300) > 0 ? 300 : 160), Math.PI);
        this.spawn = [flight.p.clone(), flight.yaw];
        for (let i = 0; i < 5; i++) city.setPower(i, 1);
        if (wild) curtains.level = 0.9;
        this.goal = { text: 'Voo livre', value: 0, total: 0 };
        this.g.audio.intensity = 0.45;
        this.wait = 8;
        this.caught = 0;
        const skin = new THREE.MeshPhysicalMaterial({ color: 0xf3efe6, roughness: 0.45, transmission: 0, clearcoat: 0.4 });
        this.balloon = this.add(new THREE.Group());
        const bag = new THREE.Mesh(new THREE.SphereGeometry(2.2, 32, 24).scale(1, 1.18, 1), skin);
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.55, 0.7).translate(0, -5.2, 0), new THREE.MeshStandardMaterial({ color: 0xd8562a, roughness: 0.6 }));
        const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.6, 6).translate(0, -3.8, 0), box.material);
        this.balloon.add(bag, box, cord, halo(0xffa24a, 9, 0.35));
        this.balloon.visible = false;
    }

    update(dt) {
        this.t += dt;
        const { flight, city, audio, sparks } = this.g;
        const b = this.balloon;
        if (!b.visible) {
            this.marks = [];
            this.wait -= dt;
            if (this.wait > 0) return;
            const a = flight.yaw + (Math.random() - 0.5) * 1.6;
            b.position.set(flight.p.x + Math.sin(a) * 260, Math.max(flight.p.y + 90, 190), flight.p.z + Math.cos(a) * 260);
            b.visible = true;
            return;
        }
        b.position.y -= 7 * dt;
        b.position.x += Math.sin(this.t * 0.6) * 2 * dt;
        b.rotation.z = Math.sin(this.t * 1.4) * 0.12;
        this.marks = [{ p: b.position, label: 'Balão da Dora', kind: 'sun' }];
        if (b.position.distanceTo(flight.p) < 7) {
            this.caught++;
            this.goal.text = `Voo livre · ${this.caught} ${this.caught === 1 ? 'balão' : 'balões'}`;
            audio.play('ring');
            sparks.burst(b.position, 40, 20, AURORA.b, { size: 0.8, life: 1 });
            b.visible = false;
            this.wait = 18;
        } else if (city.inside(b.position.x, b.position.y - 5, b.position.z)) {
            b.visible = false;
            this.wait = 18;
        }
    }
}

export const MISSIONS = { sparks: SparksMission, relight: RelightMission, rain: RainMission, chase: ChaseMission, orbit: OrbitMission, haul: StormMission, duel: DuelMission, free: FreeMission };

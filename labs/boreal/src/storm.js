/**
 * Santos: reboque de embarcações na tempestade.
 *
 * A carga pende de um cabo magnético de comprimento L. O afastamento horizontal d (m) segue um pêndulo
 * amortecido, empurrado pela aceleração da heroína e pelas rajadas:
 *   d″ = −(g/L)·d − 0,14·a − 0,55·d′ + rajada        inclinação = |d| / L
 * Acima de 0,34 de inclinação a carga perde firmeza (até 26/s); abaixo de 0,2 ela recupera 9/s.
 * Nos 2,5 s depois de prender, o cabo recolhe a folga e nada se perde.
 * Firmeza zero ou soltar em terra: a embarcação volta para o canal.
 * Atracou: a menos de 13 m da vaga, casco a menos de 3,5 m da água e abaixo de 12 m/s.
 */
import * as THREE from 'three';
import { clamp, damp } from '../../shared/gfx/core.js';
import { AURORA, Lightning, pillar } from './effects.js';
import { buildShip } from './ships.js';
import { Mission } from './mission.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
const _a = V(0, 0, 0);
const _b = V(0, 0, 0);
const _q = new THREE.Quaternion();
const _r = new THREE.Quaternion();
const SEA = -1.2;

export class StormMission extends Mission {
    start() {
        const { flight, scene } = this.g;
        flight.reset(V(-330, 70, 180), 0.35);
        this.spawn = [flight.p.clone(), flight.yaw];
        this.ships = [
            ['pesqueiro', V(-250, SEA, 480), 0.7, V(-315, SEA, 266)],
            ['balsa', V(60, SEA, 520), -0.5, V(-40, SEA, 268)],
            ['cargueiro', V(330, SEA, 500), 1.1, V(235, SEA, 275)]
        ].map(([kind, p, yaw, berth]) => {
            const mesh = this.add(buildShip(kind));
            mesh.position.copy(p);
            mesh.rotation.y = yaw;
            const beam = this.add(pillar(0x52ffc0, kind === 'cargueiro' ? 9 : 6, 150));
            beam.position.copy(berth);
            beam.visible = false;
            return { ...mesh.userData, kind, mesh, p: mesh.position, home: p.clone(), yaw, berth, beam, state: 'float', quat: new THREE.Quaternion() };
        });
        this.firm = 100;
        this.off = V(0, 0, 0);
        this.offV = V(0, 0, 0);
        this.acc = V(0, 0, 0);
        this.prevV = V(0, 0, 0);
        this.gust = V(0, 0, 0);
        this.gustT = 3;
        this.bolt = new Lightning(scene);
        this.boltT = 4;
        this.exposure = this.g.stage.pipeline.params.exposure;
        // cabo: quatro linhas de campo da heroína até o convés
        const g = new THREE.BufferGeometry();
        this.ropeN = 16;
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(4 * this.ropeN * 6), 3).setUsage(THREE.DynamicDrawUsage));
        this.rope = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: new THREE.Color(0.5, 3.2, 2.2), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
        this.rope.frustumCulled = false;
        this.rope.visible = false;
        scene.add(this.rope);
        this.goal = { text: '', value: 0, total: 3, time: 300 };
        this.g.say([['Dora', `Chegue perto do barco e aperte ${this.g.hint('field')} para prender. De novo, solta.`]]);
        this.g.audio.intensity = 0.6;
    }

    grab(s) {
        const { flight, audio, shocks, world, chase } = this.g;
        s.state = 'held';
        this.load = s;
        this.held = 0;
        this.firm = 100;
        s.fromYaw = s.mesh.rotation.y;
        s.mesh.quaternion.identity();
        this.off.set(s.p.x - flight.p.x, 0, s.p.z - flight.p.z);
        this.offV.set(0, 0, 0);
        this.prevV.copy(flight.v);
        this.hang = Math.max(s.top + 3, flight.p.y - s.p.y);
        world.tow = { cruise: s.cruise };
        chase.backTo = s.kind === 'cargueiro' ? 5.6 : s.kind === 'balsa' ? 3.6 : 2.2;
        s.beam.visible = true;
        audio.play('power');
        shocks.fire(s.p, AURORA.a, s.L * 0.5, 0.6);
        if (!this.taught) {
            this.taught = true;
            this.g.say([['Dora', `Curvas largas. Na vaga, segure ${this.g.hint('hover')} e desça.`]]);
        }
    }

    release(back) {
        const s = this.load;
        this.load = null;
        this.rope.visible = false;
        this.g.world.tow = null;
        this.g.chase.backTo = 1;
        s.beam.visible = false;
        s.state = 'float';
        s.yaw = s.mesh.rotation.y;
        const onLand = this.g.city.land(s.p.x, s.p.z) > -s.L * 0.12;
        if (back || onLand) {
            s.p.copy(s.home);
            s.yaw = s.fromYaw;
            this.g.stats.falls++;
            this.g.audio.play('explode', 0.5);
            this.g.hud.flash(0.5);
            this.g.say([['Dora', back ? 'Balançou demais e escapou! A corrente levou de volta ao canal.' : 'Aí é asfalto! Puxei de volta para o canal.']]);
        } else this.g.audio.play('hit', 0.6);
    }

    moor(s) {
        const { audio, shocks, sparks, flight } = this.g;
        this.load = null;
        this.rope.visible = false;
        this.g.world.tow = null;
        this.g.chase.backTo = 1;
        s.beam.visible = false;
        s.state = 'done';
        s.yaw = Math.PI / 2;
        this.goal.value++;
        flight.energy = 100;
        audio.play('power');
        shocks.fire(s.p, AURORA.b, s.L * 1.1, 1.2);
        sparks.burst(s.p, 90, 34, AURORA.a, { size: 1.4, life: 1.6 });
        audio.intensity = 0.6 + this.goal.value * 0.13;
        this.spawn = [flight.p.clone().setY(60), flight.yaw];
        if (this.goal.value === 1) this.g.say([['Dora', 'Pesqueiro salvo. A balsa tem gente a bordo. Com carinho.']]);
        if (this.goal.value === 2) this.g.say([['Dora', 'Falta o cargueiro. Doze mil toneladas. Respira fundo.']]);
    }

    tow(dt) {
        const { flight } = this.g;
        const s = this.load;
        const L = s.rope;
        this.hang = damp(this.hang, s.top + 7, 1.4, dt);
        this.acc.subVectors(flight.v, this.prevV).divideScalar(Math.max(dt, 1e-3)).clampLength(0, 70);
        this.prevV.copy(flight.v);
        this.gustT -= dt;
        if (this.gustT <= 0) {
            this.gustT = 3.5 + Math.random() * 3;
            this.gust.set(0.8 + Math.random(), 0, (Math.random() - 0.3) * 1.4).multiplyScalar(2.2);
        }
        this.gust.multiplyScalar(Math.exp(-0.9 * dt));
        this.held += dt;
        const settling = this.held < 2.5;
        for (const k of ['x', 'z']) {
            this.offV[k] += (-(9.81 / L) * this.off[k] - 0.14 * this.acc[k] - (settling ? 2.4 : 0.55) * this.offV[k] + this.gust[k]) * dt;
            this.off[k] += this.offV[k] * dt;
        }
        const tilt = Math.hypot(this.off.x, this.off.z) / L;
        this.tilt = tilt;
        if (tilt > 0.34) this.firm -= settling ? 0 : Math.min(1, (tilt - 0.34) * 3) * 26 * dt;
        else if (tilt < 0.2) this.firm = Math.min(100, this.firm + 9 * dt);
        if (tilt > 0.95) { this.off.multiplyScalar(0.95 / tilt); this.offV.multiplyScalar(0.8); }

        s.p.set(flight.p.x + this.off.x, flight.p.y - this.hang, flight.p.z + this.off.z);
        // o casco não entra no cais nem afunda: quem sobe é ela
        const floor = this.g.city.land(s.p.x, s.p.z) > -4 ? s.draft + 0.6 : SEA;
        if (s.p.y < floor) {
            s.p.y = floor;
            flight.p.y = Math.max(flight.p.y, floor + Math.min(this.hang, s.top + 4));
        }
        s.yawNow = s.yawNow === undefined ? s.fromYaw : s.yawNow;
        const near = Math.hypot(s.p.x - s.berth.x, s.p.z - s.berth.z);
        // perto da vaga a proa se alinha ao cais
        const want = near < 70 ? Math.PI / 2 : flight.yaw + Math.PI / 2;
        let d = want - s.yawNow;
        d -= Math.round(d / Math.PI) * Math.PI;
        s.yawNow += clamp(d, -0.5, 0.5) * dt;
        _a.set(-this.off.x / L, 1.4, -this.off.z / L).normalize();
        s.quat.setFromUnitVectors(UP, _a).multiply(_r.setFromAxisAngle(UP, s.yawNow));
        s.mesh.quaternion.slerp(s.quat, 1 - Math.exp(-6 * dt));

        this.drawRope(s);
        const speed = Math.hypot(flight.v.x, flight.v.z);
        if (near < 13 && s.p.y - SEA < 3.5 && speed < 12) return this.moor(s);
        if (this.firm <= 0) return this.release(true);
        if (this.g.input.tap('field')) this.release(false);
    }

    drawRope(s) {
        const p = this.rope.geometry.attributes.position, { flight } = this.g;
        const N = this.ropeN;
        let o = 0;
        for (let k = 0; k < 4; k++) {
            _b.set((k % 2 ? 1 : -1) * s.L * 0.07, s.top * 0.55, (k < 2 ? 1 : -1) * s.L * 0.3).applyQuaternion(s.mesh.quaternion).add(s.p);
            for (let i = 0; i < N; i++) for (const j of [i, i + 1]) {
                const u = j / N, bow = Math.sin(u * Math.PI) * 1.6;
                _a.lerpVectors(flight.p, _b, u);
                _a.x += Math.sin(this.t * 9 + k * 1.7 + u * 7) * 0.12 * bow + (k % 2 ? 1 : -1) * bow * 0.6;
                p.setXYZ(o++, _a.x, _a.y, _a.z);
            }
        }
        p.needsUpdate = true;
        this.rope.visible = true;
    }

    storm(dt) {
        const { stage, camera, audio } = this.g;
        this.boltT -= dt;
        if (this.boltT <= 0) {
            this.boltT = 5 + Math.random() * 9;
            const a = Math.atan2(camera.getWorldDirection(_a).x, _a.z) + (Math.random() - 0.5) * 1.5;
            const d = 620 + Math.random() * 700;
            this.bolt.fire(_b.set(camera.position.x + Math.sin(a) * d, 0, camera.position.z + Math.cos(a) * d), camera);
            // o som viaja a 340 m/s
            this.thunder = d / 340;
        }
        if (this.thunder > 0 && (this.thunder -= dt) <= 0) audio.play('thunder');
        this.bolt.update(dt);
        stage.pipeline.params.exposure = this.exposure * (1 + this.bolt.level * (this.g.calmFlash ? 0.15 : 0.8));
    }

    update(dt) {
        this.t += dt;
        const { flight } = this.g;
        this.storm(dt);
        this.goal.time -= dt;
        this.marks = [];
        let near = null, best = Infinity;
        for (const s of this.ships) {
            s.beam.userData.u.uTime.value += dt;
            if (s.state === 'held') continue;
            // ondulação: a amplitude cai com o comprimento
            const k = 1 / (1 + s.L * 0.03), rest = s.state === 'done' ? s.berth : null;
            if (rest) s.p.lerp(rest, 1 - Math.exp(-1.5 * dt));
            s.p.y = SEA + Math.sin(this.t * 1.1 + s.L) * 1.1 * k;
            _q.setFromAxisAngle(UP, s.yaw).multiply(_r.setFromEuler(new THREE.Euler(Math.sin(this.t * 0.9 + s.L) * 0.13 * k, 0, Math.sin(this.t * 1.3 + s.L * 2) * (rest ? 0.04 : 0.24) * k)));
            s.mesh.quaternion.slerp(_q, 1 - Math.exp(-3 * dt));
            if (rest) continue;
            _a.copy(s.p).setY(s.p.y + s.top);
            const d = _a.distanceTo(flight.p) - s.L * 0.3;
            this.marks.push({ p: s.p, label: s.name, kind: 'danger' });
            if (d < best) { best = d; near = s; }
        }
        if (this.load) {
            this.tow(dt);
            const s = this.load;
            if (s) {
                this.marks = [{ p: s.berth, label: 'Vaga', kind: 'aurora' }];
                const n = Math.hypot(s.p.x - s.berth.x, s.p.z - s.berth.z);
                this.goal.text = this.tilt > 0.34 && this.held > 2.5 ? 'Está balançando: alivie a curva' : n < 40 ? 'Paire e desça na vaga' : `Leve ${s.kind === 'balsa' ? 'a balsa' : `o ${s.name.toLowerCase()}`} até a vaga`;
                this.goal.bar = { label: 'Firmeza', value: this.firm / 100 };
            }
        } else {
            const can = near && best < 24;
            this.goal.text = can ? `Aperte ${this.g.hint('field')} para prender` : 'Alcance uma embarcação à deriva';
            this.goal.bar = null;
            const tap = this.g.input.tap('field');
            if (can && tap) this.grab(near);
        }
        if (this.goal.value === 3) this.g.win();
        else if (this.goal.time <= 0) this.g.fail('A maré venceu.', 'Comece a frear antes da vaga e desça pairando. Curvas largas seguram a carga.');
    }

    dispose() {
        super.dispose();
        this.bolt.dispose();
        this.rope.removeFromParent();
        this.rope.geometry.dispose();
        this.rope.material.dispose();
        this.g.world.tow = null;
        this.g.chase.backTo = this.g.chase.back = 1;
        this.g.stage.pipeline.params.exposure = this.exposure;
    }
}

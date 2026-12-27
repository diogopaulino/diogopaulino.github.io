/** Física do voo, câmera de perseguição e colisão. Constantes e fórmulas em config.js. */
import * as THREE from 'three';
import { clamp, damp, lerp } from '../../shared/gfx/core.js';
import { FLIGHT, ENERGY, HEALTH } from './config.js';

const _n = new THREE.Vector3();
const _t = new THREE.Vector3();
const _u = new THREE.Vector3();
const _off = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export class Flight {
    constructor() {
        this.p = new THREE.Vector3();
        this.prev = new THREE.Vector3();
        this.v = new THREE.Vector3();
        this.fwd = new THREE.Vector3(0, 0, 1);
        this.reset({ x: 0, y: 60, z: 0 }, 0);
    }

    reset(p, yaw = 0) {
        this.p.set(p.x, p.y, p.z);
        this.prev.copy(this.p);
        this.yaw = yaw;
        this.pitch = 0;
        this.roll = 0;
        this.speed = 0;
        this.turbo = 0;
        this.energy = 100;
        this.health = 100;
        this.calm = 9;
        this.shake = 0;
        this.fieldOn = false;
        this.ghost = 0;
        this.spin = 0;
        this.knock = _off.clone().set(0, 0, 0);
        this.aim();
        this.v.set(0, 0, 0);
    }

    aim() {
        const c = Math.cos(this.pitch);
        this.fwd.set(Math.sin(this.yaw) * c, Math.sin(this.pitch), Math.cos(this.yaw) * c);
    }

    update(dt, input, world) {
        this.prev.copy(this.p);
        const tow = world.tow;
        const wantBoost = !tow && input.boost && this.energy > (this.boosting ? 0.5 : 8);
        this.started = wantBoost && !this.boosting;
        this.boosting = wantBoost;
        this.turbo = damp(this.turbo, wantBoost ? 1 : 0, 4, dt);
        this.fieldOn = !tow && input.field && this.energy > (this.fieldOn ? 0.5 : 8);

        const top = world.boost ?? FLIGHT.boost;
        const target = input.hover ? 0 : wantBoost ? top : tow ? tow.cruise : FLIGHT.cruise;
        this.speed = damp(this.speed, target, tow ? (input.hover ? 1.1 : 0.7) : input.hover ? 3.4 : wantBoost ? 2.4 : 1.7, dt);

        const agile = lerp(1, 0.62, this.turbo) * (tow ? 0.5 : 1) * (input.sens ?? 1);
        this.ghost = Math.max(0, this.ghost - dt);
        this.spin = Math.max(0, this.spin - dt * 2.2);
        this.yaw -= input.x * FLIGHT.yaw * agile * dt;
        this.pitch += input.y * FLIGHT.pitch * agile * dt;
        this.pitch = clamp(this.pitch, -FLIGHT.maxPitch, FLIGHT.maxPitch);
        if (!input.y || (tow && input.hover)) this.pitch = damp(this.pitch, 0, tow ? 2 : world.level ?? 0.9, dt);
        this.roll = damp(this.roll, input.x * 0.62 * Math.min(1, this.speed / 30), 5, dt);

        // teto e bordas: a curva é suave, sem parede invisível
        if (world.radius) {
            const r = Math.hypot(this.p.x, this.p.z);
            if (r > world.radius) {
                const home = Math.atan2(-this.p.x, -this.p.z);
                let d = home - this.yaw;
                d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2;
                this.yaw += clamp(d, -1, 1) * dt * clamp((r - world.radius) / 90, 0, 1) * 3.2;
            }
            if (this.p.y > FLIGHT.ceiling) this.pitch = damp(this.pitch, -0.25, 2.5, dt);
        }
        if (world.sphere && this.p.length() > world.sphere) {
            _t.copy(this.p).negate().normalize();
            const home = Math.atan2(_t.x, _t.z);
            let d = home - this.yaw;
            d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2;
            const k = clamp((this.p.length() - world.sphere) / 80, 0, 1);
            this.yaw += clamp(d, -1, 1) * dt * k * 3.2;
            this.pitch = damp(this.pitch, Math.asin(clamp(_t.y, -0.9, 0.9)), 2.4 * k, dt);
        }
        this.aim();
        this.v.copy(this.fwd).multiplyScalar(this.speed).add(this.knock);
        // carregando e pairando, subir e descer vira elevador: é assim que se pousa uma carga
        if (tow && input.hover) this.v.y = damp(this.lift ?? 0, input.y * 13, 3, dt);
        this.lift = this.v.y;
        this.knock.multiplyScalar(Math.exp(-3 * dt));

        this.crash = 0;
        // passos de no máximo 1 m: em turbo o quadro anda mais que a espessura de uma parede
        const steps = Math.max(1, Math.ceil(this.v.length() * dt));
        for (let i = 0; i < steps; i++) {
            this.p.addScaledVector(this.v, dt / steps);
            const n = world.city?.resolve(this.p, FLIGHT.radius, _n);
            if (!n) continue;
            const into = -this.v.dot(n);
            if (into <= 0) continue;
            this.v.addScaledVector(n, into);
            if (into > 22) this.crash = Math.max(this.crash, into);
            // desliza: o rumo acompanha a parede
            _t.copy(this.v);
            if (_t.lengthSq() > 4) {
                _t.normalize();
                this.yaw += this.wrap(Math.atan2(_t.x, _t.z) - this.yaw) * Math.min(1, dt * 7);
                if (Math.abs(n.y) > 0.5) this.pitch = lerp(this.pitch, Math.max(0.05, Math.asin(clamp(_t.y, -1, 1))), Math.min(1, dt * 9));
            }
            this.speed *= 1 - Math.min(0.5, into * 0.004);
            this.contact = n;
        }
        if (this.crash) {
            this.shake = Math.min(1, this.shake + this.crash / 110);
            if (this.crash > 50 && !this.fieldOn) this.damage(HEALTH.crash);
        }

        const use = (wantBoost ? ENERGY.boost : 0) + (this.fieldOn ? ENERGY.shield : 0);
        this.energy = clamp(this.energy + (use ? -use : ENERGY.regen) * dt, 0, 100);
        this.calm += dt;
        if (this.calm > HEALTH.delay) this.health = Math.min(100, this.health + HEALTH.regen * dt);
        this.shake = Math.max(0, this.shake - dt * 1.6);
    }

    wrap(a) { return a - Math.round(a / (Math.PI * 2)) * Math.PI * 2; }

    damage(n) {
        if (this.ghost > 0) return;
        this.health = Math.max(0, this.health - n);
        this.calm = 0;
        this.shake = Math.min(1, this.shake + 0.5);
    }
}

export class ChaseCamera {
    constructor(camera) {
        this.cam = camera;
        this.pos = new THREE.Vector3();
        this.look = new THREE.Vector3();
        this.dir = new THREE.Vector3(0, 0, 1);
        this.mode = 0;
        this.fov = 62;
        this.shake = 1;
        this.back = 1;
        this.t = 0;
    }

    snap(f) {
        this.dir.copy(f.fwd);
        this.place(f, 1);
        this.pos.copy(this.want);
        this.apply(f, 0);
    }

    place(f, speedK) {
        const [d, h] = [[5.4, 1.5], [10, 2.6], [3.1, 0.85]][this.mode];
        const portrait = this.cam.aspect < 0.8 ? 1.3 : 1;
        const dist = d * portrait * (1 + 0.22 * speedK) * this.back;
        this.want ??= new THREE.Vector3();
        this.want.copy(f.p).addScaledVector(this.dir, -dist);
        this.want.y += h * this.back;
        return this.want;
    }

    update(dt, f, city) {
        this.t += dt;
        this.dir.lerp(f.fwd, 1 - Math.exp(-5.2 * dt)).normalize();
        this.place(f, f.turbo);
        // aproxima se houver parede entre a câmera e a heroína
        if (city) {
            _t.subVectors(this.want, f.p);
            let k = 1;
            for (let i = 1; i <= 8; i++) {
                const s = i / 8;
                _u.copy(f.p).addScaledVector(_t, s);
                if (city.inside(_u.x, _u.y, _u.z, 0.5)) { k = Math.max(0.24, s - 0.16); break; }
            }
            this.reach = damp(this.reach ?? 1, k, k < (this.reach ?? 1) ? 18 : 3, dt);
            this.want.copy(f.p).addScaledVector(_t, this.reach);
        }
        // atraso só no eixo do voo: a distância cresce no turbo sem a mira tremer
        this.pos.copy(this.want);
        this.fov = damp(this.fov, 62 + 20 * f.turbo, 4, dt);
        this.apply(f, dt);
    }

    apply(f) {
        const c = this.cam;
        c.position.copy(this.pos);
        const s = (f.shake * f.shake * 0.35 + f.turbo * 0.012) * this.shake;
        c.position.x += Math.sin(this.t * 47) * s;
        c.position.y += Math.sin(this.t * 53 + 1) * s;
        this.look.copy(f.p).addScaledVector(f.fwd, 16).addScaledVector(UP, 0.9);
        c.up.set(0, 1, 0);
        c.lookAt(this.look);
        c.rotateZ(-f.roll * 0.2);
        if (Math.abs(c.fov - this.fov) > 0.01) {
            c.fov = this.fov;
            c.updateProjectionMatrix();
        }
    }
}

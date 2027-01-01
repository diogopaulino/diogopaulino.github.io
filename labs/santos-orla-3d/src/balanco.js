/**
 * Balanços dos parquinhos: crianças que vão e vêm e o jogador que senta, pega impulso e salta.
 *
 *   θ" = −(g / L)·sen θ − 0,10·θ' + impulso      L = 1,95 m, θ > 0 para a frente (mar)
 *   impulso   1,5 rad/s² no sentido em que já vai, só entre −30° e 30°; o ângulo para em 66°
 *   salto     sai com a velocidade do assento: L·θ' na tangente
 * As crianças seguem θ = A·sen(ω t + φ), ω = √(g / L)·(1 − A² / 16), que é a mesma física sem perda.
 */
import * as THREE from 'three';
import { BEAM_Y, ROPE, SWINGS, swingGeometry } from './parquinho.js';
import { YARD_SPOTS } from './props.js';
import { groundY, unwarpZ, warpZ, WALK } from './config.js';
import { limb } from './bike.js';
import { clamp, lerp, smoothstep } from '../../shared/gfx/core.js';

const G = 9.81;
const BLEND = 0.45;
/** Todos os assentos do mapa: { x, z, y } com a travessa em cima deles. */
export const SEATS = YARD_SPOTS.flatMap((g) => {
    const y = groundY(g.x, g.z), z = warpZ(g.x, g.z);
    return SWINGS.map(([dx, dz]) => ({ x: g.x + dx, z: z + dz, y }));
});
const hash = (n) => { const v = Math.sin(n * 12.9898) * 43758.5453; return v - Math.floor(v); };
export function kidAngle(id, t) {
    const a = 0.42 + 0.3 * hash(id + 1);
    return a * Math.sin(Math.sqrt(G / ROPE) * (1 - a * a / 16) * t + hash(id) * 6.28);
}
export function kidSpeed(id, t) { return (kidAngle(id, t + 0.02) - kidAngle(id, t - 0.02)) / 0.04; }

const trunk = new THREE.Matrix4(), hipM = new THREE.Matrix4(), goal = new THREE.Vector3(), pole = new THREE.Vector3();
/** Corpo no assento: a origem da pessoa fica no chão, embaixo da travessa. */
export function swingPose(h, a, w) {
    const b = h.bones, k = 1 / h.object.scale.y, s = h.object.scale.y;
    const sin = Math.sin(a), cos = Math.cos(a);
    const lift = ROPE - 0.02 - 0.1 * s;
    const push = clamp(w / 1.6, -1, 1);
    for (const name of ['handL', 'handR', 'footL', 'footR']) b[name].rotation.set(0, 0, 0);
    b.hips.position.set(0, (BEAM_Y - lift * cos) * k, (lift * sin - 0.02) * k);
    b.hips.rotation.set(-a - 0.1 - 0.16 * push, 0, 0);
    b.spine.rotation.set(0.12 + 0.05 * push, 0, 0);
    b.chest.rotation.set(0.08, 0, 0);
    b.neck.rotation.set(0.05 + 0.1 * push, 0, 0);
    b.head.rotation.set(0.05 + a * 0.45, 0, 0);
    b.hips.updateMatrix(); b.spine.updateMatrix(); b.chest.updateMatrix();
    hipM.copy(b.hips.matrix);
    trunk.copy(hipM).multiply(b.spine.matrix).multiply(b.chest.matrix);
    // ponto preso ao balanço: `down` ao longo da corrente, `out` à frente dela
    const rig = (x, down, out) => goal.set(x, BEAM_Y - down * cos + out * sin, down * sin + out * cos).multiplyScalar(k);
    for (const side of [1, -1]) {
        limb(trunk, side > 0 ? b.armL : b.armR, side > 0 ? b.foreL : b.foreR, side > 0 ? b.handL : b.handR,
            rig(side * 0.245, ROPE - 0.1 - 0.52 * s, 0.03), pole.set(side * 0.7, -1, -0.5));
        // estica as pernas indo, dobra voltando
        const reach = 0.5 + 0.3 * push;
        const drop = 0.36 - 0.26 * push;
        rig(side * 0.1, ROPE - 0.05 + drop * s, reach * s);
        goal.y = Math.max(goal.y, 0.09 * k);
        limb(hipM, side > 0 ? b.thighL : b.thighR, side > 0 ? b.shinL : b.shinR, side > 0 ? b.footL : b.footR, goal, pole.set(side * 0.1, 0.9, 0.5));
    }
}

/** Assentos desenhados: só os dos parquinhos por perto. */
export class SwingSet {
    constructor() {
        this.live = new Map();
        this.player = null;
        const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.25 });
        this.mesh = new THREE.InstancedMesh(swingGeometry(), mat, 12);
        this.mesh.name = 'balancos';
        this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.mesh.frustumCulled = false;
        this.mesh.castShadow = this.mesh.receiveShadow = true;
        this.mesh.count = 0;
        this.m = new THREE.Matrix4();
    }

    draw(x, t) {
        let n = 0;
        for (let i = 0; i < SEATS.length && n < 12; i++) {
            const s = SEATS[i];
            if (Math.abs(s.x - x) > 95) continue;
            const a = this.player?.id === i ? this.player.a : this.live.get(i) ?? 0.03 * Math.sin(t * 1.3 + i * 2);
            this.mesh.setMatrixAt(n++, this.m.makeRotationX(-a).setPosition(s.x, s.y + BEAM_Y, s.z));
        }
        this.mesh.count = n;
        if (n) this.mesh.instanceMatrix.needsUpdate = true;
        this.live.clear();
    }
}
export const swingSet = { current: null };

/** O jogador no balanço; ocupa o mesmo lugar do treino em `player.workout`. */
export class Balanco {
    constructor(app) {
        this.app = app;
        this.now = null;
        this.label = 'No balanço';
    }

    get active() { return !!this.now; }

    find() {
        const { player } = this.app;
        if (this.now || player.riding || player.seat || player.vehicle || player.air || player.workout) return null;
        for (let id = 0; id < SEATS.length; id++) {
            const s = SEATS[id];
            if (Math.abs(s.x - player.x) < 0.75 && Math.abs(s.z - player.z) < 1.3 && !swingSet.current?.live.has(id) && !this.taken?.has(id)) return { id, ...s };
        }
        return null;
    }

    start(at) {
        const { player, input } = this.app;
        this.now = { ...at, a: 0, w: 0, t: 0, from: { x: player.x, z: player.z } };
        const { bones } = player.human;
        this.from = { q: Object.values(bones).map((b) => b.quaternion.clone()), hips: bones.hips.position.clone() };
        player.vx = player.vz = player.speed = 0;
        player.workout = this;
        input.touch.jumpAt = -1e9;
        this.held = true;
        swingSet.current.player = this.now;
        if (this.app.actionKit.armed) this.app.actionKit.toggle();
        this.app.ui.setHint(matchMedia('(pointer: coarse)').matches ? 'Empurre para a frente para pegar impulso. Pular salta do balanço' : 'W pega impulso. Espaço salta do balanço', 3600);
        this.app.syncBikeUi();
    }

    release() {
        this.now = null;
        swingSet.current.player = null;
        this.app.player.workout = null;
        this.app.syncBikeUi();
    }

    stop(jump = false) {
        const s = this.now;
        if (!s) return;
        const { player } = this.app;
        this.release();
        const v = ROPE * s.w;
        const z = s.z + ROPE * Math.sin(s.a) + (jump ? 0.15 : 0.35);
        const spot = player.space?.nearest(s.x, z, 0.3, 3) ?? [s.x, z];
        player.x = spot[0];
        player.z = spot[1];
        player.cz = unwarpZ(player.x, player.z);
        player.alt = s.y;
        if (!jump) return;
        player.alt = s.y + BEAM_Y - ROPE * Math.cos(s.a) - 0.45;
        player.vz = v * Math.cos(s.a);
        player.vy = Math.max(1.6, v * Math.sin(s.a) + 1.4);
        player.air = true;
        if (v > 3.2) this.app.ui.toast(`Salto a ${Math.round(v * 3.6)} km/h`, 1500);
    }

    abort() { this.release(); }

    update(dt, input) {
        const s = this.now;
        const { player } = this.app;
        s.t += dt;
        const k = smoothstep(0, BLEND, s.t);
        player.x = lerp(s.from.x, s.x, k);
        player.z = lerp(s.from.z, s.z, k);
        player.cz = unwarpZ(player.x, player.z);
        player.alt = s.y;
        player.speed = 0;
        player.turnLook(input.turn * WALK.turnSpeed * dt);
        const pump = Math.max(0, input.forward);
        for (let n = 0; n < 4; n++) {
            const h = dt / 4;
            let acc = -(G / ROPE) * Math.sin(s.a) - 0.1 * s.w;
            if (pump > 0.2 && Math.abs(s.a) < 0.53) acc += 1.5 * pump * (Math.abs(s.w) < 0.05 ? 1 : Math.sign(s.w));
            if (input.forward < -0.3) acc -= 1.4 * s.w;
            s.w += acc * h;
            s.a += s.w * h;
            if (Math.abs(s.a) > 1.15) { s.a = Math.sign(s.a) * 1.15; s.w = 0; }
        }
        const jump = input.jump && !this.held;
        this.held = !!input.jump;
        if (jump && s.t > BLEND) return this.stop(true);
        player.sync(dt);
    }

    pose(dt) {
        const s = this.now;
        const { player } = this.app;
        const h = player.human;
        h.object.rotation.set(0, 0, 0);
        player.root.position.set(player.x, player.alt, player.z);
        player.yaw += Math.atan2(Math.sin(-player.yaw), Math.cos(-player.yaw)) * (1 - Math.exp(-10 * dt));
        player.root.rotation.y = player.yaw;
        swingPose(h, s.a, s.w);
        const k = smoothstep(0, BLEND, s.t);
        if (k < 1) {
            Object.values(h.bones).forEach((b, i) => b.quaternion.copy(this.from.q[i].clone().slerp(b.quaternion, k)));
            h.bones.hips.position.lerpVectors(this.from.hips, h.bones.hips.position.clone(), k);
        }
    }
}

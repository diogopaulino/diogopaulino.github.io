/**
 * Câmera da abertura: um plano-sequência, sem cortes.
 *
 * Posição, alvo, lente e foco são interpolados por Hermite cúbico com tangentes
 * de Catmull-Rom para tempos não uniformes (contínuo em velocidade nos quadros-chave):
 *   m_i = (p_{i+1} − p_{i−1}) / (t_{i+1} − t_{i−1})
 *   p(u) = h00·p_i + h10·Δt·m_i + h01·p_{i+1} + h11·Δt·m_{i+1},  u = (t − t_i)/Δt
 * As pontas têm tangente nula: a câmera parte e pousa em repouso (ease in/out).
 *
 * Roteiro (s): 0–8 rasante sobre o lago · 8–14 subida e revelação · 14–23 a fada
 * sobe em hélice · 23 a estrela acende · 24–34 fogos, recuo baixo com reflexo ·
 * 34–38 pouso na órbita livre.
 */

import * as THREE from 'three';
import { freeReach } from '../../shared/camera-collision.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export const INTRO_DURATION = 38;
/** Intervalo do voo da fada e instante em que o castelo começa a acender. */
export const FAIRY = [13.2, 23];

//            t     posição              alvo             fov  foco(0 = alvo)
const KEYS = [
    [0.0, [-18, 1.5, 212], [-8, 25, 60], 38],
    [4.5, [-4, 1.9, 164], [-4, 31, 30], 42],
    [8.5, [10, 4.5, 130], [0, 42, 4], 46],
    [12.0, [24, 18, 112], [0, 49, 0], 44],
    [15.5, [32, 34, 94], [1, 52, -3], 37],
    [19.5, [14, 50, 82], [2, 64, -5], 37],
    [23.0, [-16, 54, 74], [1, 72, -6], 38],
    [27.5, [-40, 13, 132], [2, 56, -10], 46],
    [31.5, [-24, 6, 184], [2, 46, -8], 45],
    [35.0, [8, 9, 166], [2, 43, 0], 42],
    [38.0, [32, 13, 138], [1, 44, 0], 43]
].map(([t, pos, look, fov]) => ({ t, v: [...pos, ...look, fov] }));

const ORBIT_FOV = KEYS.at(-1).v[6];
const out = new Float64Array(7);

function sample(time) {
    const t = Math.min(INTRO_DURATION, Math.max(0, time));
    let i = 0;
    while (i < KEYS.length - 2 && KEYS[i + 1].t <= t) i++;
    const a = KEYS[i];
    const b = KEYS[i + 1];
    const dt = b.t - a.t;
    const u = (t - a.t) / dt;
    const u2 = u * u;
    const u3 = u2 * u;
    const h00 = 2 * u3 - 3 * u2 + 1;
    const h10 = u3 - 2 * u2 + u;
    const h01 = -2 * u3 + 3 * u2;
    const h11 = u3 - u2;
    const p = KEYS[i - 1];
    const n = KEYS[i + 2];
    for (let k = 0; k < 7; k++) {
        const m0 = p ? (b.v[k] - p.v[k]) / (b.t - p.t) : 0;
        const m1 = n ? (n.v[k] - a.v[k]) / (n.t - a.t) : 0;
        out[k] = h00 * a.v[k] + h10 * dt * m0 + h01 * b.v[k] + h11 * dt * m1;
    }
    return out;
}

export class CineCamera {
    constructor(camera, canvas, groundAt) {
        this.camera = camera;
        this.groundAt = groundAt;
        this.mode = 'intro';
        this.t = 0;
        this.focus = 100;
        this.look = new THREE.Vector3();
        this.controls = new OrbitControls(camera, canvas);
        const c = this.controls;
        c.enableDamping = true;
        c.dampingFactor = 0.06;
        c.minDistance = 42;
        c.maxDistance = 190;
        c.maxPolarAngle = Math.PI * 0.6;
        c.minPolarAngle = 0.5;
        c.enablePan = false;
        c.autoRotate = true;
        c.autoRotateSpeed = 0.35;
        c.enabled = false;
        // qualquer gesto do usuário desliga o giro automático
        c.addEventListener('start', () => { c.autoRotate = false; });
    }

    playIntro() {
        this.mode = 'intro';
        this.t = 0;
        this.controls.enabled = false;
        this.apply(0);
    }

    skip() {
        this.t = INTRO_DURATION;
        this.enterOrbit();
    }

    enterOrbit() {
        this.mode = 'orbit';
        this.apply(INTRO_DURATION);
        this.controls.target.copy(this.look);
        this.controls.autoRotate = true;
        this.controls.enabled = true;
        this.controls.update();
    }

    apply(time) {
        const k = sample(time);
        this.camera.position.set(k[0], k[1], k[2]);
        this.look.set(k[3], k[4], k[5]);
        this.camera.up.set(0, 1, 0);
        this.camera.lookAt(this.look);
        if (Math.abs(this.camera.fov - k[6]) > 0.01) {
            this.camera.fov = k[6];
            this.camera.updateProjectionMatrix();
        }
        this.focus = this.camera.position.distanceTo(this.look);
    }

    /** Em retrato o castelo não cabe na lente da abertura: abre o campo. */
    fitAspect() {
        const a = this.camera.aspect;
        this.fovBoost = a < 1 ? 1.75 : a < 1.5 ? 1.25 : 1;
    }

    tick(dt) {
        if (this.mode === 'intro') {
            this.t += dt;
            this.apply(this.t);
            if (this.t >= INTRO_DURATION) this.enterOrbit();
        } else {
            this.controls.update();
            // nunca atravessa o chão nem a água
            const p = this.camera.position;
            const floor = Math.max(0, this.groundAt(p.x, p.z)) + 1.6;
            if (p.y < floor) p.y = floor;
            this.focus = p.distanceTo(this.controls.target);
        }
        if (this.fovBoost) {
            const base = this.mode === 'intro' ? sample(this.t)[6] : ORBIT_FOV;
            const f = Math.min(78, base * this.fovBoost);
            if (Math.abs(this.camera.fov - f) > 0.01) {
                this.camera.fov = f;
                this.camera.updateProjectionMatrix();
            }
        }
    }
}

/**
 * Câmera de terceira pessoa da corrida (órbita em volta do ombro).
 *
 *   alvo      a = pé + (0; 1,55; 0), suavizado: a ← damp(a, alvo, 14)   (tira o tranco dos degraus)
 *   posição   c = a + d·(sin ψ·cos θ; sin θ; cos ψ·cos θ)              ψ = guinada, θ = arfagem
 *   colisão   passos de até 0,6 m em a→c contra chão, casas, muralha e troncos.
 *             O raio encolhe na hora e volta devagar (λ = 3), sem "pulos".
 *   recentra  parado o mouse/dedo por 0,5 s e andando, ψ desliza para trás do herói:
 *             ψ ← ψ + Δψ·(1 − e^(−λ·dt)),  λ = 2,4·min(1, v / 8,4 m/s)
 *   lente     fov 54° (paisagem) · 66° (retrato), +1,1° por m/s acima de 5 m/s (até +12°)
 *   tranco    tropeço: deslocamento 0,28·k·sin(ωt), k cai com e^(−7·dt)
 */
export class FollowCamera {
    constructor(camera, groundAt, blocked = null) {
        this.blocked = blocked;
        this.camera = camera;
        this.groundAt = groundAt;
        this.yaw = 0;
        this.pitch = 0.2;
        this.dist = 6.8;
        this.free = 6.8;
        this.kick = 0; // abertura de lente pela velocidade (graus)
        this.shake = 0;
        this.t = 0;
        this.target = new THREE.Vector3();
        this.idle = 0;
        this.override = null; // { pos, look, k } para o final
        this._look = new THREE.Vector3();
        this._pos = new THREE.Vector3();
    }

    /** Posiciona atrás do herói sem suavização (começo da corrida / volta à trilha). */
    snap(x, y, z, heading) {
        this.yaw = heading + Math.PI;
        this.pitch = 0.2;
        this.kick = this.shake = 0;
        this.target.set(x, y + 1.55, z);
        this.free = this.dist;
        this.idle = 2;
        this.override = null;
        this.place(1);
    }

    /** dx, dy em pixels arrastados; zoom em "cliques" de rolagem. */
    look(dx, dy, zoom) {
        if (dx || dy) {
            this.yaw -= dx * 0.0052;
            this.pitch = Math.min(1.05, Math.max(-0.12, this.pitch + dy * 0.0042));
            this.idle = 0;
        }
        if (zoom) this.dist = Math.min(13, Math.max(2.8, this.dist * (1 + zoom * 0.12)));
    }

    /** heading = direção do herói (rad, 0 = +Z); speed em m/s. */
    update(dt, x, y, z, heading, speed) {
        this.idle += dt;
        this.t += dt;
        this.shake *= Math.exp(-7 * dt);
        this.kick += (Math.min(12, Math.max(0, speed - 5) * 1.1) - this.kick) * (1 - Math.exp(-5 * dt));
        const k = 1 - Math.exp(-14 * dt);
        this.target.x += (x - this.target.x) * k;
        this.target.y += (y + 1.55 - this.target.y) * k;
        this.target.z += (z - this.target.z) * k;
        if (this.idle > 0.5 && speed > 0.6) {
            let d = heading + Math.PI - this.yaw;
            d = Math.atan2(Math.sin(d), Math.cos(d));
            // Recuar ou andar de lado não deve virar a câmera junto com a personagem.
            if (Math.abs(d) < 1.45) this.yaw += d * (1 - Math.exp(-2.4 * Math.min(1, speed / 8.4) * dt));
        }
        this.place(dt);
    }

    _blocked(rig, x, y, z) {
        return y < rig.groundAt(x, z) + 0.45 || rig.blocked?.(x, y, z);
    }

    place(dt) {
        const t = this.target;
        const cp = Math.cos(this.pitch);
        const dx = Math.sin(this.yaw) * cp;
        const dy = Math.sin(this.pitch);
        const dz = Math.cos(this.yaw) * cp;
        const reach = freeReach(t, dx, dy, dz, this.dist, Math.ceil(this.dist / 0.6), this, this._blocked);
        const free = Math.max(0.85, reach);
        this.free = free <= this.free || dt >= 1 ? free : this.free + (free - this.free) * (1 - Math.exp(-3 * dt));
        const dist = this.free;
        const pos = this._pos.set(t.x + dx * dist, t.y + dy * dist, t.z + dz * dist);
        const g = this.groundAt(pos.x, pos.z) + 0.9;
        if (pos.y < g) pos.y = g;
        const look = this._look.copy(t);
        look.y += 0.85; // a princesa fica no terço de baixo e o castelo entra no quadro
        const o = this.override;
        if (o) {
            // final: voa até um ponto de vista fixo e olha a menagem (k sobe de 0 a 1)
            pos.lerp(o.pos, o.k);
            look.lerp(o.look, o.k);
        }
        this.camera.position.copy(pos);
        if (this.shake > 0.01) {
            this.camera.position.x += Math.sin(this.t * 71) * 0.28 * this.shake;
            this.camera.position.y += Math.sin(this.t * 93) * 0.2 * this.shake;
        }
        this.camera.up.set(0, 1, 0);
        this.camera.lookAt(look);
        const a = this.camera.aspect;
        const fov = (a < 0.8 ? 66 : a < 1.3 ? 60 : 54) + (o ? 0 : this.kick);
        if (Math.abs(this.camera.fov - fov) > 0.01) {
            this.camera.fov = fov;
            this.camera.updateProjectionMatrix();
        }
    }

    /** Distância da câmera ao alvo (foco do DOF). */
    get focus() {
        return this.camera.position.distanceTo(this.override ? this._look : this.target);
    }
}

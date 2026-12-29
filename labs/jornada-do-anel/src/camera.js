/**
 * Câmera de terceira pessoa do portador — órbita com pivô suavizado,
 * recentralização automática e colisão com o cenário (crítica nas minas).
 *
 * Pivô (o ponto que a câmera segue, na cabeça do halfling):
 *   p.xz ← damp(p.xz, portador.xz, 19/s)
 *   p.y  ← damp(p.y,  portador.y + 1,12, 10/s no chão | 3/s no ar)  → o pulo não sacode a tela
 *   saltos de > 4 m (respawn, teleporte) encaixam na hora.
 *
 * Órbita: câmera = p + d·(sin(yaw)·cos(pitch), sin(pitch), cos(yaw)·cos(pitch)).
 *   Mouse travado (não invertido): yaw −= Δx·0,0022 · pitch += Δy·0,0022, pitch ∈ [−0,35; 0,95].
 *
 * Permite deslocar lateralmente e recuar sem girar o mundo ao redor
 * do jogador. Só alinha desvios pequenos ao correr para frente.
 *
 * Colisão: do pivô até a posição desejada, 18 amostras; a primeira dentro de
 * chão, colisor, teto ou parede (`world.solidAt`, que inclui `camBounds` dos
 * ambientes fechados) é refinada por bisseção e recebe 0,12 m de folga. A distância
 * encolhe NA HORA (a câmera nunca atravessa parede) e volta a 5 m/s.
 * Por fim a câmera fica ≥ 0,3 m acima do chão e abaixo do teto.
 */

import * as THREE from 'three';
import { freeReach } from '../../shared/camera-collision.js';
import { CAMERA } from './config.js?v=43';
import { clamp, damp } from '../../shared/gfx/core.js';

const TAU = Math.PI * 2;
const blocked = (world, x, y, z) => world.solidAt(x, y, z, CAMERA.skin);
const POS = new THREE.Vector3();

const wrap = (a) => {
    a %= TAU;
    if (a > Math.PI) a -= TAU;
    if (a < -Math.PI) a += TAU;
    return a;
};

export class CameraRig {
    constructor(camera) {
        this.camera = camera;
        this.pivot = new THREE.Vector3();
        this.free = CAMERA.distance;
        this.manualAt = -1e9;
        this.extra = 0;
    }

    /** Encaixa pivô e distância (início de capítulo, respawn). */
    snap(player) {
        this.pivot.set(player.x, player.y + (player.cameraHeight ?? CAMERA.pivotY), player.z);
        this.free = player.camDist;
        this.extra = 0;
    }

    /** Mouse/toque → yaw/pitch/zoom do portador. `now` em s. */
    look(player, input, now) {
        const l = input.consumeLook();
        if (l.x || l.y) this.manualAt = now;
        player.camYaw -= l.x * CAMERA.mouseSens;
        player.camPitch = clamp(player.camPitch + l.y * CAMERA.mouseSens, CAMERA.pitchMin, CAMERA.pitchMax);
        const z = input.consumeZoom();
        if (z) player.camDist = clamp(player.camDist + z * 0.55, CAMERA.minDistance, CAMERA.maxDistance);
    }

    /** Recentraliza atrás do portador enquanto ele anda (sem mexida manual recente). */
    recenter(player, dt, now, duel) {
        if (now - this.manualAt < CAMERA.recenterDelay) return;
        // No salão, mantenha o martelo no quadro mesmo ao recuar. Mouse e
        // toque continuam tendo preferência por 1,1 s após o último gesto.
        if (duel?.active && !player.sprinting && Math.hypot(duel.x - player.x, duel.z - player.z) > 0.4) {
            const aim = Math.atan2(player.x - duel.x, player.z - duel.z);
            player.camYaw += wrap(aim - player.camYaw) * (1 - Math.exp(-4 * dt));
            player.camPitch = damp(player.camPitch, 0.39, 3, dt);
            return;
        }
        // Inimigo gigante: câmera baixa e de frente para o mar, para ele caber no quadro.
        if (player.lowView != null) {
            player.camYaw += wrap(Math.PI - player.camYaw) * (1 - Math.exp(-2.2 * dt));
            player.camPitch = damp(player.camPitch, player.lowView, 3, dt);
            return;
        }
        // Plano mais alto nas arenas deixa visível até quem chega por trás.
        if (player.inCombat && !player.sprinting) {
            player.camPitch = damp(player.camPitch, .5, 4, dt);
            return;
        }
        if (player.speed < 0.6 || player.attackT > 0 || player.dodgeT || player.inCombat) return;
        const behind = player.yaw + Math.PI;
        const d = wrap(behind - player.camYaw);
        if (Math.abs(d) > .56) return;
        const rate = CAMERA.recenterRate * clamp(player.speed / 4.5, 0.4, 1.5);
        player.camYaw += d * (1 - Math.exp(-rate * dt));
        player.camPitch = damp(player.camPitch, CAMERA.defaultPitch, 0.8, dt);
    }

    /** Maior distância livre do pivô até a posição desejada. */
    freeDistance(player, world, want) {
        player.cameraPosition(POS, 1, this.pivot).sub(this.pivot);
        const free = freeReach(this.pivot, POS.x, POS.y, POS.z, want, 18, world, blocked);
        if (free < want) return Math.max(0.7, free - 0.12);
        return want;
    }

    update(dt, player, world, pullback = 0) {
        dt = dt || 1 / 60;
        const p = this.pivot;
        const tx = player.x;
        // Reserve espaço para o martelo acima do orc em telas baixas.
        const lift = world.duel?.active ? clamp(this.camera.aspect * .45, .25, .8) : 0;
        const ty = player.y + (player.cameraHeight ?? CAMERA.pivotY) + (world.pilotCameraLift || 0) + lift;
        const tz = player.z;
        if (Math.abs(tx - p.x) + Math.abs(ty - p.y) + Math.abs(tz - p.z) > 4) p.set(tx, ty, tz);
        else {
            p.x = damp(p.x, tx, CAMERA.followXZ, dt);
            p.z = damp(p.z, tz, CAMERA.followXZ, dt);
            p.y = damp(p.y, ty, player.grounded ? 10 : 3, dt);
        }
        // Abre a visão durante a corrida e o combate. A distância extra é
        // aplicada antes da colisão, portanto não atravessa o cenário.
        const combat = player.inCombat || world.duel?.active;
        const extra = combat ? 1.2 : player.sprinting ? .7 : 0;
        this.extra = damp(this.extra || 0, extra, 4, dt);
        const distance = world.pilot ? world.pilotDistance ?? 6.7 : player.camDist + this.extra;
        const free = this.freeDistance(player, world, distance + pullback * 2.8);
        // encolhe na hora (nunca atravessa parede); volta devagar
        this.free = free < this.free ? free : Math.min(free, this.free + CAMERA.regrow * dt);
        player.cameraPosition(POS, this.free, p);
        const floor = world.heightAt(POS.x, POS.z) + CAMERA.skin;
        if (POS.y < floor) POS.y = floor;
        const cb = world.camBounds;
        if (cb && POS.y > cb.maxY) POS.y = cb.maxY;
        this.camera.position.copy(POS);
        this.camera.lookAt(p);
        // Tranco do golpe: até 7 cm, some em ~0,2 s.
        if (this.kick > 0.002) {
            this.shakeT = (this.shakeT || 0) + dt;
            this.camera.position.x += Math.sin(this.shakeT * 71) * this.kick;
            this.camera.position.y += Math.cos(this.shakeT * 83) * this.kick;
            this.kick *= Math.exp(-14 * dt);
        }
    }
}
